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

// V25.7 end-to-end reference: grade a captured completion record the way the Results page does, from frontend SOURCE
// (War Room team needs, not the release-time table), for a draft it has just completed.
// Usage: node scripts/v257/browserGradeRecord.mjs <record.json> <inventory.json>  -> JSON on stdout
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const { evaluateDraft } = await load("engines/draftEvaluation/CanonicalDraftEvaluationEngine.js");
const { resolveTeamNeedEvidence } = await load("engines/draftEvaluation/TeamNeedEvidence.js");
const { evaluationFingerprint } = await load("engines/draftEvaluation/DraftEvaluationSnapshotStore.js");
const { registerMarketInventory } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { buildBoardRankMap } = await load("utils/boardRanks.js");
const { applicableDraftTransactions, tradeInputsFingerprint } = await load("utils/draftTransactions.js");
const record = JSON.parse(readFileSync(process.argv[2], "utf8"));
const playersData = JSON.parse(readFileSync(process.argv[3], "utf8"));
// pages/Results.jsx: data loading
const picks = [...record.picks].sort((a, b) => Number(a.draft_pick?.pick_number) - Number(b.draft_pick?.pick_number));
const ids = record.user_controlled_teams.map((entry) => entry.team_id);
const controlledTeams = [...new Map(picks.filter((pick) => ids.includes(pick.team?.id)).map((pick) => [pick.team.id, { team: pick.team }])).values()];
const transactions = record.transactions;
const applicable = applicableDraftTransactions(transactions);
// pages/Results.jsx: loadBoardRanks
registerMarketInventory(playersData);
const pickedIds = new Set(picks.filter((pick) => pick.player).map((pick) => pick.player.id));
const available = filterP27B2PendingIdentities(buildDraftableProspectPool(playersData.filter((player) => !pickedIds.has(player.id)), { draftYear: record.draft.year }));
const ranks = buildBoardRankMap(available, picks);
const prospectPool = [...available, ...picks.map((pick) => pick.player).filter(Boolean)];
const boardRank = (player) => (player?.id != null && ranks.get(String(player.id))) || "";
// pages/Results.jsx: computeAndRemember for a draft completed in session
const evaluations = evaluateDraft({ picks, controlledTeams, getBoardRank: boardRank, transactions: applicable, draftYear: record.draft?.year, prospectPool, getTeamNeeds: resolveTeamNeedEvidence })
  .map((evaluation) => ({ ...evaluation, historicalBasis: "COMPLETED_IN_SESSION" }));
const teamIds = controlledTeams.map((entry) => entry.team?.id).filter((id) => id != null);
process.stdout.write(JSON.stringify({ evaluations, selectionFingerprint: evaluationFingerprint(picks), tradeInputs: tradeInputsFingerprint(applicable, teamIds) }));
