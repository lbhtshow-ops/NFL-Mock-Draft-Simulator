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

// LBHT grading model 2.3 calibration (offline). Grades the same classes with live model 2.2 and candidate 2.3 for
// several teams on the real 2027 consensus board. Each scenario is defined by its football premise; acceptance is the
// expected ORDER between scenarios, not target grades. The Ravens-style class is a holdout check, not a tuning target.

// V25.7 golden test: the server grader (one bundled file) must grade completed drafts byte for byte like the browser.
// Browser path = the Results page's steps with the War Room team needs (resolveTeamNeedEvidence).
// Server path = the bundled ServerEvaluatorEntry.gradeCompletedDraft with the release-time team-needs table.
// Drafts: full 7-round drafts on the real 2027 inventory, one per team for all 32 teams, with controlled-team picks
// made by different strategies (best available, need-first, reaches).
// Usage (from frontend/): node scripts/v257/runServerEvaluatorGolden.mjs <bundle.mjs>
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const bundlePath = process.argv[2];
if (!bundlePath) { console.error("usage: runServerEvaluatorGolden.mjs <bundle.mjs>"); process.exit(2); }
const server = await import(pathToFileURL(path.resolve(bundlePath)).href);
const { evaluateDraft } = await load("engines/draftEvaluation/CanonicalDraftEvaluationEngine.js");
const { resolveTeamNeedEvidence } = await load("engines/draftEvaluation/TeamNeedEvidence.js");
const { registerMarketInventory } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { buildBoardRankMap } = await load("utils/boardRanks.js");
const { applicableDraftTransactions } = await load("utils/draftTransactions.js");
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
const inventory = readJson("data/research-beta09b3e/production_players_2027_snapshot_20261203.json");
const teams = readJson("data/research-beta10/reference_teams_2026.json");
const refPicks = readJson("data/research-beta10/reference_draft_picks_2026.json").filter((p) => p.round <= 7).sort((a, b) => a.pick_number - b.pick_number);
const teamById = new Map(teams.map((t) => [t.id, t]));

// The Results page's own steps (pages/Results.jsx loadBoardRanks + computeAndRemember), browser team needs.
function browserGrade({ inventoryRows, draft, picks, controlledTeams, transactions }) {
  registerMarketInventory(inventoryRows);
  const pickedIds = new Set(picks.filter((pick) => pick.player).map((pick) => pick.player.id));
  const available = filterP27B2PendingIdentities(buildDraftableProspectPool(inventoryRows.filter((player) => !pickedIds.has(player.id)), { draftYear: draft.year }));
  const ranks = buildBoardRankMap(available, picks);
  const prospectPool = [...available, ...picks.map((pick) => pick.player).filter(Boolean)];
  const boardRank = (player) => (player?.id != null && ranks.get(String(player.id))) || "";
  return evaluateDraft({ picks, controlledTeams, getBoardRank: boardRank, transactions: applicableDraftTransactions(transactions), draftYear: draft.year, prospectPool, getTeamNeeds: resolveTeamNeedEvidence });
}

// A full draft: CPU teams take the inventory in rank order; the controlled team uses `strategy`.
const pool = inventory.filter((p) => p.draftable !== false).slice().sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
function buildDraft(team, strategy) {
  const taken = new Set();
  return refPicks.map((ref, i) => {
    const owner = teamById.get(ref.current_team_id);
    const free = pool.filter((p) => !taken.has(p.id));
    const player = owner.id === team.id ? strategy(free, ref) : free[0];
    taken.add(player.id);
    return { id: 10000 + i, draft_pick: { round: ref.round, pick_number: ref.pick_number, year: 2027 }, team: { id: owner.id, name: owner.name }, original_team: teamById.get(ref.original_team_id) ? { id: ref.original_team_id, name: teamById.get(ref.original_team_id).name } : null, player: { ...player } };
  });
}
const STRATEGIES = [
  ["best available", (free) => free[0]],
  ["first QB/EDGE/OT, else best", (free) => free.find((p) => ["QB", "EDGE", "DE", "OT", "T"].includes(p.position)) || free[0]],
  ["reach 20 spots", (free) => free[Math.min(20, free.length - 1)]],
  ["skill players", (free) => free.find((p) => ["WR", "RB", "TE"].includes(p.position)) || free[0]],
];
let checked = 0; const failures = [];
for (const [index, team] of teams.slice().sort((a, b) => a.id - b.id).entries()) {
  const [label, strategy] = STRATEGIES[index % STRATEGIES.length];
  const picks = buildDraft(team, strategy);
  const inputs = { inventoryRows: inventory, draft: { year: 2027 }, picks, controlledTeams: [{ team: { id: team.id, name: team.name } }], transactions: [] };
  const a = JSON.stringify(browserGrade(structuredClone(inputs)));
  const b = JSON.stringify(server.gradeCompletedDraft(structuredClone(inputs)));
  checked += 1;
  if (a !== b) failures.push(`${team.name} (${label})`);
}
console.log(`Server evaluator golden test: ${checked - failures.length}/${checked} drafts graded identically (${server.SERVER_EVALUATOR_MODEL})`);
for (const f of failures) console.log(`FAIL ${f}`);
process.exitCode = failures.length ? 1 : 0;
