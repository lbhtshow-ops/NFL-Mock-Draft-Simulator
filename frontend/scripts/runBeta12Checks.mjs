// LBHT MDS BETA-12 offline acceptance checks (Windows PowerShell 5.1 friendly: plain node, exit 1 on failure).
// Usage (from frontend/): node scripts/runBeta12Checks.mjs
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); } catch (error) {
      if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error?.code) || !/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
      try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); }
    }
  },
});

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (relative) => readFileSync(path.join(root, "src", relative), "utf8");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
let passed = 0;
let failed = 0;
const check = (ok, label) => { if (ok) { passed += 1; console.log(`PASS  ${label}`); } else { failed += 1; console.log(`FAIL  ${label}`); } };

// ---- Package A: CPU selection robustness ---------------------------------------------------------
const { fitPositionValue } = await load("engines/DraftBoardEngine.js");
const { getPositionValue } = await load("engines/PositionValues.js");
const { getTeamFitMultiplier } = await load("engines/TeamFitEngine.js");
check(["RB", "LB", "S", "TE"].every((p) => fitPositionValue(getPositionValue(p)) === 1), "A: RB/LB/S/TE positional discount is carried by the market, not counted again in fit");
check(["QB", "OT", "EDGE", "WR", "CB", "DT", "IOL"].every((p) => fitPositionValue(getPositionValue(p)) === getPositionValue(p)), "A: premium and neutral position values unchanged in fit");
check(["K", "P", "LS"].every((p) => fitPositionValue(getPositionValue(p)) === getPositionValue(p) && getPositionValue(p) < 0.75), "A: specialists keep the full BETA-11 discount");

const teams = JSON.parse(readFileSync(path.join(root, "data", "research-beta10", "reference_teams_2026.json"), "utf8"));
const fitFor = (teamName, position) => getTeamFitMultiplier({
  evaluatedPlayer: { name: "Check DB", position, tier: 2 },
  team: teams.find((team) => team.name === teamName),
  teamAIProfile: null,
  pick: { id: 1, draft_pick: { pick_number: 20, round: 1 } },
  positionsDrafted: new Set(),
});
const rams = fitFor("Rams", "DB");
const commanders = fitFor("Commanders", "DB");
check(rams.resolvedNeedPosition === "CB" && rams.combinedNeedMultiplier > 1, "A: a DB prospect reads the club's CB need (Rams CB need 10)");
check(commanders.resolvedNeedPosition === "S" && commanders.combinedNeedMultiplier > 1, "A: a DB prospect reads the club's S need when it is higher (Commanders S need 9)");
check(rams.positionValue === getPositionValue("DB"), "A: DB keeps its own position value");
check(fitFor("Rams", "CB").resolvedNeedPosition === undefined, "A: non-DB positions are untouched by the DB resolution");

const engineSources = src("engines/DraftBoardEngine.js") + src("engines/TeamFitEngine.js");
check(!/forceSelection|maxPerRound|positionCap|roundQuota/.test(engineSources), "A: no positional quotas or forced selections");

const robustness = path.join(root, "data", "research-beta12", "cpu_selection_robustness_after.json");
if (existsSync(robustness)) {
  const after = JSON.parse(readFileSync(robustness, "utf8"));
  const before = JSON.parse(readFileSync(path.join(root, "data", "research-beta12", "cpu_selection_robustness_before.json"), "utf8"));
  const configs = Object.keys(after.results);
  check(after.seeds >= 24 && configs.length === 4, `A: ${after.seeds} seeds x ${configs.length} user-club configurations evaluated`);
  check(after.invariantFailures.length === 0, "A: no failed picks, no specialist in rounds 1-3, no draft with more than 6 round-1 QBs");
  check(configs.every((key) => after.results[key].distinctRound1Boards === after.seeds), "A: every seed produces a distinct round 1 (team-specific variety preserved)");
  check(configs.every((key) => after.results[key].reachesAndSteals.extremeStealPerDraft <= before.results[key].reachesAndSteals.extremeStealPerDraft), "A: extreme steals do not increase in any configuration");
  check(configs.every((key) => after.results[key].needAlignment.meanNeed >= before.results[key].needAlignment.meanNeed), "A: need alignment does not decrease in any configuration");
  check(after.results["all-cpu"].round1GroupMeanPerDraft.RB > 0.5 && after.results["all-cpu"].round1GroupMeanPerDraft.LB > 0, "A: a consensus top-10 RB and top-20 LB can be drafted in round 1 (was 0 RB/LB in 96 drafts)");
} else {
  console.log("SKIP  A: research outputs absent (release tree)");
}

// ---- Package B: trade intelligence and notification pacing --------------------------------------
const tradeEngine = await load("engines/tradeIntelligence/MDSTradeIntelligenceEngine.js");
const pacingModule = await load("engines/tradeIntelligence/MDSTradeMarketPacing.js");
const draftSource = src("pages/Draft.jsx");
// V25.5: the chart moved unchanged to engines/tradeIntelligence/MDSTradeValueChart.js; Draft.jsx imports it.
const { MDS_TRADE_VALUE_CHART: chart } = await import("../src/engines/tradeIntelligence/MDSTradeValueChart.js");
if (!/const tradeValueChart = MDS_TRADE_VALUE_CHART;/.test(draftSource)) throw new Error("Draft.jsx no longer uses the shared trade value chart");
const layout = tradeEngine.TYPICAL_ROUND_LAYOUT;
const futureRatio = (round) => {
  const [start, end] = layout[round - 1];
  let sum = 0;
  for (let n = start; n <= end; n += 1) sum += tradeEngine.getMDSTradePickValue({ id: n, draft_pick: { round, pick_number: n } }, chart);
  return tradeEngine.getMDSTradePickValue({ id: `f${round}`, isFuturePick: true, draft_pick: { round, pick_number: null } }, chart) / (sum / (end - start + 1));
};
check([1, 2, 3, 4, 5, 6, 7].every((round) => Math.abs(futureRatio(round) - 0.75) < 0.03), "B: every future round is worth 0.75x its current round (future 7th was 3.17x, 6th 1.30x)");
check(tradeEngine.getMDSTradePickValue({ id: "f1", isFuturePick: true, draft_pick: { round: 1, pick_number: null } }, chart) === 868.7 && tradeEngine.getMDSTradePickValue({ id: "f2", isFuturePick: true, draft_pick: { round: 2, pick_number: null } }, chart) === 312, "B: future 1st and 2nd values unchanged");
check(layout.length === 7 && layout[0][0] === 1 && layout[6][1] === 257 && layout.every((r, i) => i === 0 || r[0] === layout[i - 1][1] + 1), "B: round layout is contiguous 1-257");
check(/shapes\.push\(\[extras\[i\], extras\[j\]\]\)/.test(draftSource) && /spread > 12/.test(draftSource.slice(draftSource.indexOf("const findAutonomousCpuTrade"))), "B: CPU-to-CPU search tries anchor + two assets; the 12% spread limit is unchanged");
check(/!sellerEvaluation\.acceptedByCpu \|\|\s*!buyerEvaluation\.acceptedByCpu/.test(draftSource), "B: both clubs must still accept a CPU-to-CPU trade");
check(pacingModule.offerAnnouncementMinGap("standard") === 3 && pacingModule.offerAnnouncementMinGap("express") === 6 && pacingModule.offerAnnouncementMinGap("broadcast") === 3, "B: popup spacing 3 selections (Standard), 6 (Express)");
check(draftSource.includes("minGapPicks: offerAnnouncementMinGap(draftMode)"), "B: the Draft Room applies the mode spacing");
const gapProbe = pacingModule.selectOfferAnnouncement({ offers: [{ id: "o", fromTeam: { id: 1 }, anchorAssetId: 9 }], announcedFamilies: new Set(), dismissedIds: new Set(), currentPickNumber: 14, lastAnnouncementPick: 10, minGapPicks: 6 });
check(gapProbe.offer === null && gapProbe.waiting === 1, "B: an offer inside the Express gap waits (still listed in the Trade Center)");
check(draftSource.includes('tradeOfferPreferenceRef.current !== "show"') && draftSource.includes('if (tradeOfferPreference === "disabled") setActiveIncomingOfferId(null);'), "B: Show/Silent/Disable preference handling preserved");
check(/nextUserTradeTeamId/.test(draftSource) && /explicitTradeTeamRef\.current = Boolean\(selectedTeam\)/.test(draftSource), "B: multi-club users: offers follow the club picking soonest unless the user chose a club");
const tradeReport = path.join(root, "data", "research-beta12", "trade_simulation_after.json");
if (existsSync(tradeReport)) {
  const after = JSON.parse(readFileSync(tradeReport, "utf8"));
  const before = JSON.parse(readFileSync(path.join(root, "data", "research-beta11", "trade_simulation_after.json"), "utf8"));
  const share = (r, k) => r.incomingOffers.byLabel[k] / r.incomingOffers.offers;
  check(after.incomingOffers.statesWithNoOffer === 0 && ["FAIR", "FAVORS_CPU", "FAVORS_USER"].every((k) => Math.abs(share(after, k) - share(before, k)) < 0.04), "B: BETA-11 offer balance preserved (each label within 4 points)");
  const bandRates = (r) => Object.values(r.userProposals.USER_MOVES_DOWN).map((b) => b.rate ?? 0);
  check(bandRates(after).every((rate, i) => Math.abs(rate - bandRates(before)[i]) <= 6), "B: user proposal acceptance by fairness band unchanged (within 6 points)");
  check(after.cpuToCpu.tradesPerDraftByRound[1] > before.cpuToCpu.tradesPerDraftByRound[1], `B: round-1 CPU-to-CPU trades ${before.cpuToCpu.tradesPerDraftByRound[1]} -> ${after.cpuToCpu.tradesPerDraftByRound[1]} per draft`);
  const multi = after.multiTeamAnnouncements;
  check(Object.keys(multi["next-standard"].popupsByClub).length === 4 && Object.keys(multi["first-standard"].popupsByClub).length === 1, "B: all four controlled clubs receive offers (was one)");
  check(multi["next-express"].popups < multi["next-standard"].popups && after.announcements.afterExpress.popups <= after.announcements.after.popups, "B: Express interrupts less than Standard");
  check(after.announcements.after.sameClubRepeats === 0, "B: no club repeats inside the rejection cooldown");
} else {
  console.log("SKIP  B: research outputs absent (release tree)");
}

console.log(`BETA-12 checks: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
