// LBHT MDS BETA-11 Package A: traced CPU selection simulation (offline, deterministic).
//
// Replays a 7-round all-CPU draft through the same decision path the Draft Room uses for a CPU pick
// (registerMarketInventory -> buildDraftableProspectPool -> filterP27B2PendingIdentities ->
// resolveSportsDraftDecision, governedRecommendation null as in production). No trades.
// Every selection records the score breakdown, so a result can be explained rather than guessed.
//
// Usage (from frontend/):
//   node scripts/runBeta11CpuSelectionSimulation.mjs <report.json> [--players file] [--label text]
// Defaults: production player snapshot 2026-12-03, BETA-10 reference teams and picks.
// Prospects are joined by id, never by name (BETA-10's name join mis-ranked Carter Smith).
import { readFileSync, writeFileSync } from "node:fs";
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

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const { resolveSportsDraftDecision } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { prospectPositionGroup } = await load("engines/draftRuntime/ProspectPositionGroups.js");

const args = process.argv.slice(2);
const option = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const reportPath = args.find((arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"));
if (!reportPath) { console.error("usage: <report.json> [--players file] [--label text]"); process.exit(2); }
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const players = readJson(option("--players", path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json")));
const teams = readJson(path.join(root, "data", "research-beta10", "reference_teams_2026.json"));
const referencePicks = readJson(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json"));
const teamById = new Map(teams.map((team) => [team.id, team]));
const picks = referencePicks
  .filter((pick) => pick.round <= 7)
  .sort((a, b) => a.pick_number - b.pick_number)
  .map((pick) => ({ id: pick.id, draft_pick: { pick_number: pick.pick_number, round: pick.round }, team: teamById.get(pick.current_team_id), player: null }));

const groupOf = (position) => prospectPositionGroup(position) || "OTHER";
const NEED_KEY = { QB: "qb", RB: "rb", WR: "wr", TE: "te", OT: "ot", IOL: "iol", EDGE: "de", DT: "dt", LB: "lb", CB: "cb", S: "s" };
const needOf = (team, group) => (NEED_KEY[group] ? Number(team?.[NEED_KEY[group]]) : null);
const round1 = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);

registerMarketInventory(players);
const ordinalById = new Map(players.map((player) => [player.id, getMarketOrdinal(player)]));
const selections = [];
const failures = [];
const taken = new Set();

for (const pick of picks) {
  const available = players.filter((player) => !taken.has(player.id));
  const pool = filterP27B2PendingIdentities(buildDraftableProspectPool(available, { draftYear: 2027 }));
  const teamPicks = picks.filter((entry) => entry.team?.id === pick.team?.id);
  const decision = resolveSportsDraftDecision({ players: pool, team: pick.team, pick, teamPicks, governedRecommendation: null });
  const player = decision?.execution?.player;
  if (!player) { failures.push({ pick: pick.draft_pick.pick_number, team: pick.team?.name }); continue; }
  taken.add(player.id);
  pick.player = player;
  const boardTop = decision.recommendation?.player || null;
  const scored = boardTop && boardTop.id === player.id ? boardTop : null;
  const c = scored?.decisionContributions || {};
  const fit = scored?.draftFit || {};
  const group = groupOf(player.position);
  // Best available by market at this pick (what a pure consensus mock would take).
  const bestAvailable = pool.reduce((best, row) => (ordinalById.get(row.id) < (ordinalById.get(best?.id) ?? Infinity) ? row : best), null);
  selections.push({
    pick: pick.draft_pick.pick_number, round: pick.draft_pick.round, team: pick.team?.name,
    playerId: player.id, player: player.name, ref: player.application_prospect_ref || null, position: player.position, group,
    marketOrdinal: ordinalById.get(player.id) ?? null,
    bestAvailableOrdinal: ordinalById.get(bestAvailable?.id) ?? null,
    teamNeed: needOf(pick.team, group),
    classification: decision.execution.classification || null,
    executedBoardTop: Boolean(scored),
    score: {
      final: round1(scored?.teamDraftScore), decision: round1(scored?.decisionScore), intelligence: c.intelligenceScore ?? null,
      teamFit: c.teamFitScore ?? null, fitShare: c.fitShare ?? null, market: c.marketValue ?? null, reachPenalty: c.reachPenalty ?? null,
      fitCore: c.fitCore ?? null, fitCoreBounded: c.fitCoreBounded ?? null, variance: round1((scored?.varianceFactor ?? NaN) * 100) / 100,
      positionValue: fit.positionValue ?? null, needMultiplier: fit.combinedNeedMultiplier ?? fit.needMultiplier ?? null,
      roundMultiplier: fit.roundMultiplier ?? null, duplicatePositionMultiplier: fit.duplicatePositionMultiplier ?? null,
    },
    alternatives: (decision.rankedCandidates || []).slice(1, 4).map((row) => ({ player: row.name ?? row.player?.name ?? null, position: row.position ?? null, score: round1(row.decisionScore ?? row.score ?? null) })),
  });
}

// ---- metrics -------------------------------------------------------------------------------------
const count = (rows, key) => rows.reduce((acc, row) => { acc[row[key]] = (acc[row[key]] || 0) + 1; return acc; }, {});
const r1 = selections.filter((row) => row.round === 1);
const deviations = selections.filter((row) => Number.isFinite(row.marketOrdinal)).map((row) => row.marketOrdinal - row.pick);
const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; };
const byRound = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((round) => {
  const rows = selections.filter((row) => row.round === round && Number.isFinite(row.marketOrdinal));
  const reach = rows.map((row) => row.marketOrdinal - row.pick);
  return [round, { picks: rows.length, medianReach: median(reach), maxReach: Math.max(...reach), steals: reach.filter((value) => value < -15).length, groups: count(rows, "group") }];
}));
const needAligned = selections.filter((row) => Number.isFinite(row.teamNeed));
const report = {
  contract: "Beta11CpuSelectionSimulation", label: option("--label", null), generatedAt: new Date().toISOString(),
  picksSimulated: selections.length, failures,
  metrics: {
    round1Groups: count(r1, "group"),
    round1Qbs: r1.filter((row) => row.group === "QB").map((row) => `${row.pick} ${row.team}: ${row.player} (market ${row.marketOrdinal}, QB need ${row.teamNeed})`),
    specialists: selections.filter((row) => ["K", "P", "LS"].includes(row.group)).map((row) => `${row.pick} ${row.team}: ${row.player} ${row.position} (market ${row.marketOrdinal})`),
    reachByRound: byRound,
    overallMedianDeviation: median(deviations),
    extremeReaches: selections.filter((row) => Number.isFinite(row.marketOrdinal) && row.marketOrdinal - row.pick > Math.max(40, row.pick)).map((row) => `${row.pick} ${row.team}: ${row.player} ${row.position} market ${row.marketOrdinal}`),
    needAlignment: { picksWithNeed: needAligned.length, highNeed7plus: needAligned.filter((row) => row.teamNeed >= 7).length, lowNeed3orLess: needAligned.filter((row) => row.teamNeed <= 3).length, meanNeed: round1(needAligned.reduce((sum, row) => sum + row.teamNeed, 0) / (needAligned.length || 1)) },
    classifications: count(selections, "classification"),
  },
  selections,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ label: report.label, picks: selections.length, failures: failures.length, ...report.metrics, reachByRound: Object.fromEntries(Object.entries(byRound).map(([r, v]) => [r, `median ${v.medianReach}, max ${v.maxReach}, steals ${v.steals}`])) }, null, 1));
process.exit(failures.length ? 1 : 0);
