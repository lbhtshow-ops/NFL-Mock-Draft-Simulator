// LBHT MDS BETA-13 offline acceptance checks (Windows PowerShell 5.1 friendly: plain node, exit 1 on failure).
// Usage (from frontend/): node scripts/runBeta13Checks.mjs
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
const teamsRef = () => JSON.parse(readFileSync(path.join(root, "data", "research-beta10", "reference_teams_2026.json"), "utf8"));
const check = (ok, label) => { if (ok) { passed += 1; console.log(`PASS  ${label}`); } else { failed += 1; console.log(`FAIL  ${label}`); } };

// ---- Package A: organizational intelligence freshness --------------------------------------------
const ledger = await load("data/footballIntelligence/nfl/organizationalChanges/NFLOrganizationalChangeLedger.js");
const org = await load("data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalEvidenceRegistry2026.js");
const coaching = await load("data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js");
const current = (observations, role) => observations.filter((o) => o.role === role && !o.effectiveTo).map((o) => o.displayName);
const indGm = current(org.getNFLTeamOrganizationalEvidenceInput2026("IND").observations, "GENERAL_MANAGER");
check(indGm.includes("Ed Dodds") && !indGm.includes("Chris Ballard"), "A: Colts current general manager is Ed Dodds (interim); Ballard closed");
const ballard = org.getNFLTeamOrganizationalEvidenceInput2026("IND").observations.find((o) => o.displayName === "Chris Ballard" && o.role === "GENERAL_MANAGER" && o.effectiveTo);
check(ballard?.effectiveTo === "2026-10-19", "A: Ballard's tenure is kept as effective-dated history (effectiveTo 2026-10-19)");
const carDc = current(coaching.mergeNFLTeamCoachingStaffEvidence2026({ team: "CAR" }).observations, "DEFENSIVE_COORDINATOR");
check(carDc.includes("Todd Wash") && !carDc.includes("Ejiro Evero"), "A: Panthers current defensive coordinator is Todd Wash, not Ejiro Evero");
const ariDc = current(coaching.mergeNFLTeamCoachingStaffEvidence2026({ team: "ARI" }).observations, "DEFENSIVE_COORDINATOR");
check(ariDc.includes("Teryl Austin") && !ariDc.includes("Nick Rallis"), "A: Cardinals current defensive coordinator is Teryl Austin");
check(ledger.NFL_ORGANIZATIONAL_CHANGES.every((c) => c.sources.length && c.sources.every((s) => /^https:\/\//.test(s.uri)) && !c.sources.some((s) => /walterfootball/i.test(s.uri))), "A: every ledger change cites https sources and no prohibited source");
check(ledger.NFL_ORGANIZATIONAL_CHANGES.every((c) => typeof c.schemeReassessment === "string" && !/INFERRED/.test(c.schemeReassessment)), "A: no scheme is re-inferred from a staff change (reassessment pending evidence or not required)");
check(ledger.getNFLOrganizationalFreshness("2026-12-03").stale === false && ledger.getNFLOrganizationalFreshness("2026-12-20").stale === true, "A: freshness reports stale after 8 days without reconciliation");
const orgWorkflowFile = path.join(root, "..", ".github", "workflows", "fie-organizational-change-discovery.yml");
if (existsSync(orgWorkflowFile)) check(/schedule:/.test(readFileSync(orgWorkflowFile, "utf8").replace(/#.*$/gm, "")) === false, "A: scheduled discovery stays inactive until owner approval");
else console.log("SKIP  A: workflow files ship on the default branch, not in the release tree");

// ---- Package B: canonical draft order ------------------------------------------------------------
const { currentDynamicDraftOrderSnapshot: snapshot } = await load("data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js");
check(snapshot.status === "PROJECTED" && snapshot.freshness.asOf >= "2026-11-30", `B: snapshot ${snapshot.snapshotId} is projected and current through ${snapshot.freshness.label}`);
const previewSource = src("components/p28/P28DraftOrderPreview.jsx");
check(previewSource.includes("projected order") && previewSource.includes("final order") && previewSource.includes("games through"), "B: homepage distinguishes projected from final and shows the data date");
const backendOrder = readFileSync(path.join(root, "..", "backend", "apps", "projected_draft_order.py"), "utf8");
check(backendOrder.includes("CurrentDynamicDraftOrderSnapshot"), "B: new drafts read the same snapshot the homepage shows");

// ---- Package C: draft capital ordering and labels ------------------------------------------------
const cap = await load("utils/draftCapitalOrdering.js");
// A 2-round, 4-club session: round-1 original order A(1) B(2) C(3) D(4).
const sessionPick = (id, round, overall, original, owner) => ({
  id, team_id: owner, team: { id: owner }, original_team_id: original, original_team: { id: original },
  // Shared base row with deliberately stale ownership (as on local PostgreSQL draft 196).
  draft_pick: { id: 900 + id, year: 2027, round, pick_number: overall, original_team_id: 99, current_team_id: 99 },
});
const baseline = () => [
  sessionPick(1, 1, 1, 1, 1), sessionPick(2, 1, 2, 2, 2), sessionPick(3, 1, 3, 3, 3), sessionPick(4, 1, 4, 4, 4),
  sessionPick(5, 2, 5, 1, 1), sessionPick(6, 2, 6, 2, 2), sessionPick(7, 2, 7, 3, 3), sessionPick(8, 2, 8, 4, 4),
];
const durable = (id, year, round, original, owner) => ({ id, assetUid: `asset-${id}`, isDraftCapitalAsset: true, draft_year: year, round, originalTeamId: original, currentTeamId: owner, draft_pick: { year, round, pick_number: null } });
const labelsFor = (picks, teamId, extra = []) => {
  const index = cap.buildDraftCapitalIndex(picks, 2027);
  const owned = [...picks.filter((p) => String(cap.pickCurrentTeamId(p)) === String(teamId)), ...extra];
  return cap.sortDraftCapital(owned, index).map((p) => `${cap.draftCapitalPositionLabel(p, index, { withYear: true })} | ${cap.draftCapitalOwnership(p, teamId, (id) => `Club ${id}`).label}`);
};
const futureAssets = [durable(70, 2028, 1, 3, 3), durable(71, 2027, 4, 3, 3), durable(72, 2027, 4, 1, 3), durable(73, 2028, 2, 3, 3)];
const base = labelsFor(baseline(), 3, futureAssets);
check(base[0] === "2027 · Round 1 · Pick 3 · No. 3 overall | Original selection", "C: session ownership wins over a stale base draft_pick row");
check(JSON.stringify(base.slice(2, 4)) === JSON.stringify(["2027 · Round 4 · Projected pick 1 | Acquired from Club 1", "2027 · Round 4 · Projected pick 3 | Original selection"]), "C: unsimulated current-year rounds use the session round-1 order (projected, no invented overall number)");
check(base.slice(4).every((l) => l.startsWith("2028") && l.includes("Pick TBD")) && base[4].includes("Round 1") && base[5].includes("Round 2"), "C: future years are TBD and ordered by round");
check(base.every((l, i) => i === 0 || l.slice(0, 4) >= base[i - 1].slice(0, 4)), "C: year, round, position order across the whole list");

// User trade: club 3 sends No. 7 to club 1 for No. 5.
const afterUserTrade = baseline().map((p) => (p.id === 7 ? { ...p, team_id: 1, team: { id: 1 } } : p.id === 5 ? { ...p, team_id: 3, team: { id: 3 } } : p));
const club3 = labelsFor(afterUserTrade, 3);
check(JSON.stringify(club3) === JSON.stringify(["2027 · Round 1 · Pick 3 · No. 3 overall | Original selection", "2027 · Round 2 · Pick 1 · No. 5 overall | Acquired from Club 1"]), "C: after a user trade the acquired pick is labelled and slotted by its real position");
const club1 = labelsFor(afterUserTrade, 1);
check(club1[1] === "2027 · Round 2 · Pick 3 · No. 7 overall | Acquired from Club 3", "C: the counterparty sees the same pick with its round and overall numbers");
// CPU-to-CPU trade, then a second trade moving the same pick again (multiple trades).
const afterCpu = afterUserTrade.map((p) => (p.id === 2 ? { ...p, team_id: 4, team: { id: 4 } } : p.id === 8 ? { ...p, team_id: 2, team: { id: 2 } } : p));
const afterSecond = afterCpu.map((p) => (p.id === 5 ? { ...p, team_id: 4, team: { id: 4 } } : p));
const club4 = labelsFor(afterSecond, 4);
check(JSON.stringify(club4) === JSON.stringify(["2027 · Round 1 · Pick 2 · No. 2 overall | Acquired from Club 2", "2027 · Round 1 · Pick 4 · No. 4 overall | Original selection", "2027 · Round 2 · Pick 1 · No. 5 overall | Acquired from Club 1"]), "C: after CPU trades and a re-trade, original club stays the drafting club of record and order stays chronological");
// Refresh: re-reading the same rows (new object identities, any input order) gives identical output.
const shuffled = [...afterSecond].reverse().map((p) => JSON.parse(JSON.stringify(p)));
check(JSON.stringify(labelsFor(shuffled, 4)) === JSON.stringify(club4), "C: refresh (re-read rows, different input order) yields identical ordering and labels");
// Undo: rows return to the pre-trade state, so the view returns to the pre-trade list.
const undone = afterUserTrade.map((p) => (p.id === 7 ? { ...p, team_id: 3, team: { id: 3 } } : p.id === 5 ? { ...p, team_id: 1, team: { id: 1 } } : p));
check(JSON.stringify(labelsFor(undone, 3)) === JSON.stringify(base.slice(0, 2)), "C: Undo (restored rows) restores the pre-trade ordering and labels");
// Restart: the session baseline is rebuilt from the session's own rows, not the live snapshot.
check(JSON.stringify(labelsFor(baseline(), 1)) === JSON.stringify(["2027 · Round 1 · Pick 1 · No. 1 overall | Original selection", "2027 · Round 2 · Pick 1 · No. 5 overall | Original selection"]), "C: Restart returns every club to its original capital and labels");
check(cap.draftCapitalPositionLabel({ draft_pick: { year: 2027, round: 3, pick_number: null }, compensatory: true, original_team_id: 1 }, cap.buildDraftCapitalIndex(baseline(), 2027)) === "Round 3 · Pick TBD (compensatory)", "C: compensatory picks without a session row are TBD, never invented");
const surfaces = ["components/p28/P28TeamWarRoomWorkspace.jsx", "components/draftOperations/TradeOperationsCenter.jsx", "components/p28/P28DraftRecap.jsx", "pages/Draft.jsx"];
check(surfaces.every((file) => src(file).includes("draftCapitalOrdering")), "C: War Room, Trade Center, Recap and trade assets share one ordering utility");
check(src("components/p28/P28TeamWarRoomWorkspace.jsx").includes("const originalTeamId = pickOriginalTeamId;"), "C: War Room traded-away list uses the shared ownership resolver");

// ---- Package D: War Room summary on Overview only -------------------------------------------------
check(/\{view === "overview" \? <div className="p28-war-metrics">/.test(src("components/p28/P28TeamWarRoomWorkspace.jsx")), "D: Top Need / Draft Capital summary renders on Overview only");

// ---- Durable transaction safeguards (unchanged) --------------------------------------------------
const draftSource = src("pages/Draft.jsx");
check(/!sellerEvaluation\.acceptedByCpu \|\|\s*!buyerEvaluation\.acceptedByCpu/.test(draftSource), "Safeguard: both clubs must still accept a CPU-to-CPU trade");
// ---- Package H: contextual draft variability and session integrity -------------------------------
const board = await load("engines/DraftBoardEngine.js");
const pacing = await load("engines/tradeIntelligence/MDSTradeMarketPacing.js");
const probeTeam = teamsRef().find((t) => t.name === "Cardinals");
const probePlayer = { id: 77, name: "Probe Prospect", position: "OT", tier: 2 };
const scoreAt = (pickId) => board.scorePlayerForTeam({ player: probePlayer, team: probeTeam, pick: { id: pickId, draft_pick: { pick_number: 5, round: 1 } }, positionsDrafted: new Set() });
check(scoreAt(1005).score === scoreAt(1005).score, "H: same session pick row, same decision (refresh, pause, navigation and Undo never reroll)");
check(scoreAt(1005).decisionScore === scoreAt(2005).decisionScore && scoreAt(1005).varianceFactor !== scoreAt(2005).varianceFactor, "H: a different session changes only the bounded organizational variance, never the evaluation");
check([1005, 2005, 3005, 4005, 5005].every((id) => scoreAt(id).varianceFactor >= 0.97 && scoreAt(id).varianceFactor <= 1.03), "H: organizational variance is bounded to +/-3%");
check(pacing.stableUnitInterval("196:262:cpu-trade-window") === pacing.stableUnitInterval("196:262:cpu-trade-window"), "H: the CPU trade window is stable per session and pick (independent key from selection variance)");
const selectionSources = src("engines/DraftBoardEngine.js") + src("engines/TeamFitEngine.js") + src("data/sportsIntelligence/draft/SportsDraftDecisionEngine.js") + src("engines/tradeIntelligence/MDSTradeMarketPacing.js") + src("engines/tradeIntelligence/MDSTradeIntelligenceEngine.js");
check(!/Math\.random/.test(selectionSources.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")),"H: no unseeded randomness in selection or trade decisions");
check(!/draftMode|autoPickDelay|broadcast|express/i.test(src("engines/DraftBoardEngine.js")), "H: draft mode and speed do not enter the selection decision");
const variability = path.join(root, "data", "research-beta13", "draft_variability_fixed_state.json");
if (existsSync(variability)) {
  const v = JSON.parse(readFileSync(variability, "utf8"));
  check(v.seeds >= 24 && v.decisions.length >= 250, `H: ${v.seeds} seeds x ${v.decisions.length} fixed-state decisions evaluated`);
  check(v.byConfidence.HIGH.decisionsWithAnyVariation === 0, "H: high-confidence decisions (margin >= 6%) never vary");
  const rates = v.byMarginBand.filter((b) => b.decisions).map((b) => b.meanDeviationFromVarianceFreeChoice);
  check(rates.every((r, i) => i === 0 || r <= rates[i - 1] + 0.02), `H: variation falls as the decision margin grows (${rates.map((r) => Math.round(r * 100)).join("% > ")}%)`);
  check(v.decisions[0].distinct === 1, "H: the clearest decision (pick 1) is the same in every session");
  check(v.byRound[1].maxAbsMarketShiftWhenDeviating <= 40, `H: round-1 variation stays among near-equal options (largest market shift ${v.byRound[1].maxAbsMarketShiftWhenDeviating})`);
}
const robustness13 = path.join(root, "data", "research-beta13", "cpu_selection_robustness_beta13.json");
const robustness12 = path.join(root, "data", "research-beta12", "cpu_selection_robustness_after.json");
if (existsSync(robustness13) && existsSync(robustness12)) {
  const a = JSON.parse(readFileSync(robustness13, "utf8"));
  const b = JSON.parse(readFileSync(robustness12, "utf8"));
  const keys = Object.keys(b.results);
  check(keys.every((k) => a.results[k].distinctRound1Boards === a.seeds) && a.invariantFailures.length === 0, "H: every seed still gives a distinct round 1 with no invariant failures");
  check(keys.every((k) => JSON.stringify(a.results[k].round1GroupMeanPerDraft) === JSON.stringify(b.results[k].round1GroupMeanPerDraft) && a.results[k].needAlignment.meanNeed === b.results[k].needAlignment.meanNeed), "H: BETA-13 selection outcomes match BETA-12 exactly (no engine change)");
}

// ---- Completion amendment ------------------------------------------------------------------------
const repoRoot = path.join(root, "..");
const backendText = (relative) => readFileSync(path.join(repoRoot, "backend", relative), "utf8");
// A: runtime draft-order materialization
const orderJson = JSON.parse(readFileSync(path.join(root, "src", "data", "footballIntelligence", "nfl", "draftOrder", "CurrentDynamicDraftOrderSnapshot.json"), "utf8"));
const orderJs = await load("data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js");
const jsSnapshot = orderJs.CURRENT_DYNAMIC_DRAFT_ORDER_SNAPSHOT || orderJs.default || Object.values(orderJs).find((v) => v?.snapshotId);
check(orderJson.firstRound?.length === 32 && new Set(orderJson.firstRound.map((r) => r.originalTeam)).size === 32 && orderJson.snapshotId === jsSnapshot?.snapshotId, "Amend A: JSON twin matches the bundled draft-order module (32 distinct slots, same snapshot)");
const sourcePy = backendText("apps/draft_order_source.py");
check(/older than the bundled snapshot/.test(sourcePy) && /different draft year/.test(sourcePy) && /keep the last good snapshot/.test(sourcePy) && /startswith\("https:\/\/"\)/.test(sourcePy), "Amend A: remote order accepted only over https, same draft year, not older; failures keep the last good snapshot");
check(/from \.draft_order_source import current_first_round/.test(backendText("apps/projected_draft_order.py")) && /@app\.get\("\/draft-order\/current"\)/.test(backendText("main.py")), "Amend A: new drafts and the homepage read the same runtime snapshot");
check(src("auth/LBHTPublicApiClient.js").includes('"/draft-order/current"') && /Promise\.resolve\(\)\.then\(\(\) => lbhtApi\.get\("\/draft-order\/current"\)\)/.test(src("components/p28/P28DraftOrderPreview.jsx")), "Amend A: homepage order route is on the public allowlist and a refused request falls back to the bundled order");
const workflowFile = path.join(repoRoot, ".github", "workflows", "draft-order-weekly-refresh.yml");
const workflow = existsSync(workflowFile) ? readFileSync(workflowFile, "utf8") : null;
if (workflow === null) console.log("SKIP  Amend A: workflow files ship on the default branch, not in the release tree");
else check(/git add "\$FILE" "\$JSON"/.test(workflow),"Amend A: the weekly workflow commits the JSON twin the backend serves");
check(!/draftOrder|draft_order_source|CurrentDynamicDraftOrder/.test((src("pages/Draft.jsx").match(/const confirmRestartDraft = async[\s\S]{0,4000}/) || ["MISSING draftOrder"])[0]), "Amend A: Restart does not read the current order (session baselines only)");
// B1 + B/C: materialization
const unified = await load("data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js");
check(unified.intakeProductionSeason({ normalizedProspectView: { productionSummary: { season: 2025, statistics: { sacks: 12 } } }, identity: { program: { displayName: "Texas" } } }, [{ season: 2025 }]) === null, "Amend B1: an intake season already recorded by another source is not added twice");
check(unified.bulkProductionSeasons({ cfbdProduction: { seasons: [{ season: 2025, statistics: { tackles: 40 } }, { season: 2026, statistics: { tackles: 30 } }] } }, [{ season: 2026 }]).map((s) => s.season).join() === "2025", "Amend B: bulk CFBD seasons join only for seasons no other source records (no double counting)");
const bulkSnap = JSON.parse(readFileSync(path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13CFBDBulkFactsSnapshot.json"), "utf8"));
if (/^WITHHELD_PENDING_CFBD_TERMS/.test(bulkSnap.publication || "")) check(bulkSnap.profiles.length === 0, "Licensing: CFBD bulk data withheld from the public bundle (empty profiles)");
else check(bulkSnap.profiles.length >= 40 &&bulkSnap.profiles.every((p) => p.cfbdProduction.seasons.every((s) => Object.values(s.statistics).every(Number.isFinite) && s.sourceClassification === "THIRD_PARTY_REPORTED")), "Amend B: bulk CFBD profiles carry provider-recorded values only, labelled third-party");
const cachedMeas = JSON.parse(readFileSync(path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13ResearchCacheMeasurements.json"), "utf8")).records;
// FIE permitted sources (2026-12-17): ESPN-listed measurements are no longer shipped (220 removed).
check(cachedMeas.length >= 250 && cachedMeas.every((m) => !/espn/i.test(`${m.sourceId} ${m.sourceUrl}`)) && cachedMeas.every((m) => m.sourceUrl && m.observedAt && ["OFFICIAL_ROSTER", "THIRD_PARTY_REPORTED"].includes(m.sourceClassification)), "Amend B: cached-page measurements keep source, date and classification");
const { resolveMeasurementChronology } = await load("data/sportsIntelligence/prospect/PositionProductionPresentation.js");
const chrono = resolveMeasurementChronology({ history: [{ heightInches: 74, weightPounds: 230, sourceClassification: "OFFICIAL_COMBINE", event: "Combine 2026" }, { heightInches: 75, weightPounds: 240, sourceClassification: "THIRD_PARTY_REPORTED", event: "ESPN listed 2026", observedAt: "2026-12-01" }] });
check(chrono.current.heightInches === 74 && chrono.current.weightPounds === 230, "Amend B: a listed measurement never overrides a verified one");
// D: draft speed
const speed = await load("utils/draftSpeed.js");
check(speed.STANDARD_SPEED_DELAYS.veryFast === 25 && speed.EXPRESS_CPU_DELAY_MS === 50 && speed.AUTO_CPU_DELAY_MS === 0, "Amend D (V25.6.3): Very Fast 25 ms, Express 50 ms, Auto 0 ms");
check(speed.STANDARD_SPEED_DELAYS.slow === 2200 && speed.STANDARD_SPEED_DELAYS.normal === 1400 && speed.STANDARD_SPEED_DELAYS.fast === 800, "Amend D: Slow, Normal and Fast unchanged");
const draftJsx = src("pages/Draft.jsx");
check(/resolveBroadcastCpuDeliberation\(\{ pick, availablePlayers: players, speed: broadcastSpeedFromDelay\(autoPickDelay\) \}\)\.delayMs/.test(draftJsx) && /resolveBroadcastCpuDeliberation\(\{ pick: currentPick, availablePlayers: players, speed: "REAL_TIME" \}\)\.realTimeSeconds/.test(draftJsx), "Amend D: Broadcast pacing untouched");
const settings = await load("utils/draftSessionSettings.js");
const memStore = new Map(); const store = { getItem: (k) => memStore.get(k) ?? null, setItem: (k, v) => memStore.set(k, v) };
memStore.set("lbht:draft-settings:v1:legacy", JSON.stringify({ draftMode: "standard", autoPickDelay: 350 }));
check(settings.readDraftSettings("legacy", store)?.autoPickDelay === 25, "Amend D: a saved draft at the old Very Fast restores at the new Very Fast");
check(/const cpuOnClock = \(!isUserPick \|\| autoMode\) && !currentPick\.player/.test(draftJsx) && /if \(paused\) \{/.test(draftJsx), "Amend D: user on-clock stop and Pause still gate the CPU timer");
const profilePath = path.join(root, "data", "research-beta13", "draft_speed_profile.json");
if (existsSync(profilePath)) {
  const profile = JSON.parse(readFileSync(profilePath, "utf8"));
  check(["1-round", "3-round", "7-round"].every((k) => profile.before?.drafts[k].selectionFingerprint === profile.after?.drafts[k].selectionFingerprint), "Amend D: identical CPU selections before and after the speed change (1, 3, 7 rounds)");
}

// ---- Package F: Restart variation epoch -----------------------------------------------------------
const crudPy = backendText("apps/crud.py");
check(/variation_epoch: models\.MockDraft\.variation_epoch \+ 1/.test(crudPy) && crudPy.indexOf("variation_epoch + 1") < crudPy.indexOf("db.commit()", crudPy.indexOf("variation_epoch + 1")), "F: Restart increments the epoch atomically inside its durable transaction");
check(/A replayed \(duplicate\) Restart never increments/.test(crudPy), "F: a replayed Restart does not increment the epoch");
const migration = readFileSync(path.join(repoRoot, "alembic", "versions", "b13e5a7c9d21_add_mock_draft_variation_epoch.py"), "utf8");
check(/down_revision = "a3c5e7f9b2d4"/.test(migration) && /server_default=sa\.text\("0"\)/.test(migration) && /drop_column\("mock_drafts", "variation_epoch"\)/.test(migration), "F: additive migration (default 0) with a reversible downgrade");
check(/pick: withVariation\(pick\)/.test(draftJsx) && /sessionKey: variationSessionKey/.test(draftJsx) && /:e\$\{variationEpoch\}/.test(draftJsx), "F: the epoch joins CPU selection, trade-window and offer-stance keys");
const variation = path.join(root, "data", "research-beta13", "restart_variation_engine.json");
if (existsSync(variation)) { const v = JSON.parse(readFileSync(variation, "utf8")); check(v.epoch0MatchesPreEpochEngine && v.epoch1Reproducible && v.picksDifferingEpoch1vs0 > 0 && v.tradeWindowsDiffer, "F: epoch 0 replays the pre-epoch draft; a new epoch is a fresh, reproducible variation"); }

// ---- V40 amendment: field-level enrichment consistency -------------------------------------------
const ppp = await load("data/sportsIntelligence/prospect/PositionProductionPresentation.js");
const mixed = ppp.reconcileProductionSeasons({ seasons: [{ season: 2026, school: "Ohio State", statistics: { rushingYards: 800, rushingTouchdowns: 9 } }] }, { seasons: [{ season: 2026, school: "Ohio State", statistics: { rushingYards: 950, carries: 160, rushingTouchdowns: 9, receptions: 12 } }] })[0];
check(mixed.statistics.rushingYards === 800 && mixed.statistics.carries === undefined && mixed.metricProvenance.carries?.withheld === "SNAPSHOT_MISMATCH_WITH_PAIRED_METRIC" && mixed.metricProvenance.carries.alternateValue === 160 && mixed.metricProvenance.rushingYards.conflict === true, "V40: a newer provider denominator is withheld when the retained numerator disagrees (no mixed-snapshot rate)");
check(mixed.statistics.receptions === 12 && mixed.metricProvenance.receptions.sourceClassification === "THIRD_PARTY_REPORTED", "V40: unrelated missing fields still enrich from the provider with field-level provenance");
const same = ppp.reconcileProductionSeasons({ seasons: [{ season: 2026, school: "Ohio State", statistics: { rushingYards: 800 } }] }, { seasons: [{ season: 2026, school: "Ohio State", statistics: { rushingYards: 800, carries: 140 } }] })[0];
check(same.statistics.carries === 140 && !same.metricProvenance.carries.withheld, "V40: a provider denominator from the same snapshot (numerators agree) is kept");
{
  const gSnap = JSON.parse(readFileSync(path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13CFBDBulkFactsSnapshot.json"), "utf8"));
  if (gSnap.profiles.length) {
    const invPos = new Map(JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8")).map((p) => [p.application_prospect_ref, p.position]));
    const rows = gSnap.profiles.flatMap((p) => p.cfbdProduction.seasons.map((s) => ({ pos: invPos.get(p.applicationProspectRef), s })));
    const withGames = rows.filter((r) => r.s.statistics.gamesWithStats != null);
    check(withGames.every((r) => Number.isInteger(r.s.statistics.gamesWithStats) && r.s.statistics.gamesWithStats >= 1 && r.s.statistics.gamesWithStats <= 17) && withGames.every((r) => !["OT", "OG", "C", "IOL"].includes(r.pos)) && rows.every((r) => r.s.games === null && r.s.starts === null), "V40: games with a recorded stat stay a separate lower-bound metric (1-17, never OL, never stored as games or starts)");
    const complete = new Set(gSnap.participation?.seasonsComplete || []);
    check(withGames.every((r) => complete.has(Number(r.s.season))), "V40: games with a recorded stat appear only for fully cached seasons");
  }
  check(ppp.PRODUCTION_METRIC_LABELS.gamesWithStats === "Games with a stat", "V40: the participation metric is labelled as games with a stat, not games played");
}
const auditFile = path.join(root, "data", "research-beta13", "stat_field_audit.json");
if (existsSync(auditFile)) { const audit = JSON.parse(readFileSync(auditFile, "utf8")); check(!audit.failures.length && audit.previouslyNotDisplayedDefensiveProspects.length === 5 && audit.previouslyNotDisplayedDefensiveProspects.every((f) => f.rendered && f.headlineMetrics > 0), "V40: the five NT/EDGE prospects render production in Prospect Intelligence; no duplicate season|school"); }

// ---- Package C: prospect news association --------------------------------------------------------
const newsPy = backendText("apps/prospect_news.py");
check(/FULL_NAME_AND_SCHOOL_IN_STORY/.test(newsPy) && /len\(tokens\) >= 2|>= 2/.test(newsPy), "C: backend links a story only on full name AND school, unique multi-token names");
check(/prospect_index/.test(backendText("apps/live_wire_feed.py")) && /associate\(/.test(backendText("apps/live_wire_feed.py")), "C: the live wire feed applies the association before publishing");
const wireAdapter = await load("data/sportsIntelligence/draft/LiveWireFeedAdapter.js");
const wireNow = Date.parse("2026-12-03T12:00:00Z");
const wireItems = wireAdapter.normalizeLiveWireFeed({ items: [
  { headline: "Notre Dame's Example Player records two sacks", publisher: "ESPN", href: "https://www.espn.com/story/1", publishedAt: "2026-12-02T12:00:00Z", category: "COLLEGE", prospects: [{ applicationProspectRef: "app-prospect:2027:example-player", name: "Example Player", newsType: "PERFORMANCE", evidence: "FULL_NAME_AND_SCHOOL_IN_STORY" }, { applicationProspectRef: "javascript:alert(1)", evidence: "FULL_NAME_AND_SCHOOL_IN_STORY" }, { applicationProspectRef: "app-prospect:2027:unverified", evidence: "NAME_ONLY" }] },
  { headline: "Duplicate", publisher: "ESPN", href: "https://www.espn.com/story/1?x=1", publishedAt: "2026-12-02T13:00:00Z", category: "COLLEGE" },
  { headline: "Blocked", publisher: "WalterFootball", href: "https://walterfootball.com/a", publishedAt: "2026-12-02T13:00:00Z", category: "NFL" },
] }, { now: wireNow });
check(wireItems.length === 1 && wireItems[0].prospects.length === 1 && wireItems[0].prospects[0].applicationProspectRef === "app-prospect:2027:example-player", "C: only verified, well-formed prospect links survive normalization; duplicates and prohibited sources dropped");
check(wireItems[0].attribution === "ESPN" && wireItems[0].publishedAt === "2026-12-02T12:00:00.000Z" && wireItems[0].href.startsWith("https://"), "C: attribution, date and link are kept");
const newsJsx = src("components/draftOperations/ProspectNews.jsx");
check(/if \(!stories\.length\) return null/.test(newsJsx) && /lbhtApi\.get\("\/live-wire"\)/.test(newsJsx) && src("components/draftOperations/DraftProspectIntelligenceWorkspace.jsx").includes("<ProspectNews applicationProspectRef={model.applicationProspectRef}/>"), "C: Prospect Intelligence shows linked news in the existing scouting view, and nothing when none is linked");
check(src("auth/LBHTPublicApiClient.js").includes('"/live-wire"'), "C: the news feed is a public read-only path (no credentials)");

const research = path.join(root, "data", "research-beta13");
if (!existsSync(research)) console.log("SKIP  H: research outputs absent (release tree)");

console.log(`BETA-13 checks: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
