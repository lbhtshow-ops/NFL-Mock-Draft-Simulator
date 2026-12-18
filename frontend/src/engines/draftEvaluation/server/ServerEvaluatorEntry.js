// V25.7 server grader entry point. Bundled into one self-contained file (scripts/v257/buildServerEvaluator.mjs) and run
// by the backend's grading worker. It repeats the Results page's grading steps exactly (pages/Results.jsx:
// loadBoardRanks and computeAndRemember), with one difference: model 2.2's team needs come from the release-time table
// (generated/GradingTeamNeeds22.json) instead of the War Room engine, which is too large to run on the server.
// scripts/v257/buildGradingTeamNeeds.mjs --check proves the table equals the browser's needs for all 32 teams, and
// scripts/v257/runServerEvaluatorGolden.mjs proves this entry grades exactly like the browser path.
import teamNeedTable from "../generated/GradingTeamNeeds22.json" with { type: "json" };
import { evaluateDraft, DRAFT_EVALUATION_VERSION } from "../CanonicalDraftEvaluationEngine.js";
import { registerMarketInventory } from "../../../data/footballIntelligence/market/MarketOrdering.js";
import { buildDraftableProspectPool } from "../../../data/footballIntelligence/prospectCatalog/DraftableProspectPool.js";
import { filterP27B2PendingIdentities } from "../../../data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js";
import { buildBoardRankMap } from "../../../utils/boardRanks.js";
import { applicableDraftTransactions } from "../../../utils/draftTransactions.js";

export const SERVER_EVALUATOR_CONTRACT = "LBHT_SERVER_EVALUATOR_1";
export const SERVER_EVALUATOR_MODEL = DRAFT_EVALUATION_VERSION;

const EMPTY_NEEDS = (code) => ({ code: code || null, rows: [] });

export function teamNeedsFromTable(team) {
  const code = teamNeedTable.nameToCode?.[team?.name] || null;
  const needs = code ? teamNeedTable.teams?.[code] : null;
  return needs ? { code: needs.code, rows: needs.rows.map((row) => ({ ...row })) } : EMPTY_NEEDS(code);
}

// inputs: { inventoryRows, draft: { year }, picks, controlledTeams, transactions }, as captured at completion.
// picks, controlledTeams and transactions have the shapes the Results page receives from the API.
export function gradeCompletedDraft({ inventoryRows = [], draft = {}, picks = [], controlledTeams = [], transactions = [] } = {}) {
  const year = draft?.year;
  const ordered = [...picks].sort((a, b) => Number(a.draft_pick?.pick_number) - Number(b.draft_pick?.pick_number));
  registerMarketInventory(inventoryRows);
  const pickedIds = new Set(ordered.filter((pick) => pick.player).map((pick) => pick.player.id));
  const available = filterP27B2PendingIdentities(buildDraftableProspectPool(inventoryRows.filter((player) => !pickedIds.has(player.id)), { draftYear: year }));
  const ranks = buildBoardRankMap(available, ordered);
  const prospectPool = [...available, ...ordered.map((pick) => pick.player).filter(Boolean)];
  const boardRank = (player) => (player?.id != null && ranks.get(String(player.id))) || "";
  return evaluateDraft({
    picks: ordered, controlledTeams, getBoardRank: boardRank, transactions: applicableDraftTransactions(transactions),
    draftYear: year, prospectPool, getTeamNeeds: teamNeedsFromTable,
  });
}
