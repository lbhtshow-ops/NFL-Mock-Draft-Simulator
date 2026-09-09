import { composeCanonicalNFLTeamBoard } from "../teamBoard/CanonicalNFLTeamBoardService.js";
import {
  CANONICAL_NFL_TEAM_BOARD_READINESS,
  validateCanonicalNFLTeamBoardResult,
} from "../teamBoard/CanonicalNFLTeamBoardContract.js";
import {
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT,
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_VERSION,
} from "../teamFit/CanonicalNFLTeamSpecificPlayerValuationContract.js";

const quality = Object.freeze({ contract: "CanonicalPlayerCaliberResult", readiness: "AVAILABLE", available: true });
const fit = Object.freeze({ contract: "CanonicalNFLTeamFitResult", readiness: "AVAILABLE", supported: true });
const valuation = (id, readiness = "AVAILABLE", team = "BAL") => Object.freeze({
  contract: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT,
  contractVersion: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_VERSION,
  playerRef: id,
  playerId: id,
  position: "OT",
  teamAbbreviation: team,
  supported: true,
  readiness,
  playerQuality: quality,
  teamFit: fit,
  valuation: Object.freeze({ classification: readiness === "AVAILABLE" ? "EVIDENCE_BACKED_CANDIDATE" : "UNRESOLVED", score: null, grade: null, multiplier: null }),
  missingEvidence: readiness === "PARTIAL" ? Object.freeze(["CANONICAL_TEAM_FIT_AVAILABLE_REQUIRED"]) : Object.freeze([]),
});

function check(name, fn) {
  try { return { name, passed: Boolean(fn()), error: null }; }
  catch (error) { return { name, passed: false, error: error?.message || String(error) }; }
}

export function runCanonicalNFLTeamBoardCompositionDiagnostics() {
  const a = valuation("p1");
  const b = valuation("p2");
  const complete = composeCanonicalNFLTeamBoard({ teamAbbreviation: "BAL", season: 2027, teamSpecificValuations: [a, b] });
  const partial = composeCanonicalNFLTeamBoard({ teamAbbreviation: "BAL", teamSpecificValuations: [a, valuation("p3", "PARTIAL")] });
  const mismatch = composeCanonicalNFLTeamBoard({ teamAbbreviation: "BAL", teamSpecificValuations: [valuation("p4", "AVAILABLE", "PIT")] });
  const missingTeam = composeCanonicalNFLTeamBoard({ teamSpecificValuations: [a] });
  const empty = composeCanonicalNFLTeamBoard({ teamAbbreviation: "BAL", teamSpecificValuations: [] });

  const checks = [
    check("complete_contract_valid", () => validateCanonicalNFLTeamBoardResult(complete).valid),
    check("complete_board_is_available", () => complete.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.AVAILABLE),
    check("complete_board_preserves_two_candidates", () => complete.composition.candidateCount === 2 && complete.entries.length === 2),
    check("input_order_is_preserved", () => complete.entries[0].playerId === "p1" && complete.entries[1].playerId === "p2"),
    check("source_valuation_is_preserved_by_reference", () => complete.entries[0].teamSpecificValuation === a),
    check("source_valuation_is_not_mutated", () => a.valuation.score === null && a.valuation.multiplier === null),
    check("player_quality_is_not_recomputed", () => complete.governance.playerQualityRecomputed === false),
    check("team_fit_is_not_recomputed", () => complete.governance.teamFitRecomputed === false),
    check("team_specific_valuation_is_not_recomputed", () => complete.governance.teamSpecificValuationRecomputed === false),
    check("numeric_board_score_remains_null", () => complete.entries.every((entry) => entry.boardScore === null)),
    check("exact_board_rank_remains_null", () => complete.entries.every((entry) => entry.boardRank === null)),
    check("numeric_board_scoring_remains_unauthorized", () => complete.governance.numericBoardScoreAuthorized === false),
    check("exact_board_ranking_remains_unauthorized", () => complete.governance.exactBoardRankAuthorized === false),
    check("partial_valuation_produces_partial_board", () => partial.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.PARTIAL),
    check("partial_valuation_does_not_imply_low_board_value", () => partial.entries[1].boardScore === null && partial.entries[1].classification === "UNRESOLVED"),
    check("team_mismatch_fails_closed", () => mismatch.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE && mismatch.entries[0].supported === false),
    check("missing_team_identity_fails_closed", () => missingTeam.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE),
    check("empty_candidate_set_fails_closed", () => empty.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE),
    check("legacy_draft_board_is_not_consumed", () => complete.governance.legacyDraftBoardConsumed === false),
    check("legacy_team_fit_engine_is_not_consumed", () => complete.governance.legacyTeamFitEngineConsumed === false),
    check("consensus_is_out_of_scope", () => complete.governance.consensusConsumed === false),
    check("draft_range_is_out_of_scope", () => complete.governance.draftRangeConsumed === false),
    check("expected_availability_is_out_of_scope", () => complete.governance.expectedAvailabilityConsumed === false),
    check("pick_context_is_out_of_scope", () => complete.governance.pickContextConsumed === false),
    check("draft_trade_cpu_domains_remain_out_of_scope", () => !complete.governance.draftDecisionDerived && !complete.governance.tradeDecisionDerived && !complete.governance.cpuBehaviorDerived),
    check("consumer_migration_not_included", () => complete.governance.consumerMigrationIncluded === false),
  ];

  return {
    suite: "INT-7D Canonical Team Board Composition Foundation",
    version: "FIE-INT7D-TEAM-BOARD-COMPOSITION-DIAGNOSTICS-1.0.0",
    status: checks.every((item) => item.passed) ? "PASS" : "FAIL",
    total: checks.length,
    passed: checks.filter((item) => item.passed).length,
    failed: checks.filter((item) => !item.passed).length,
    checks,
    architecture: {
      teamSpecificValuationRequired: true,
      sourceValuationProjectedReadOnly: true,
      inputOrderPreserved: true,
      numericBoardScoreAuthorized: false,
      exactBoardRankingAuthorized: false,
      marketIntelligenceConsumed: false,
      pickContextConsumed: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
    },
    handoff: { int7d: "INT7D_TEAM_BOARD_COMPOSITION_FOUNDATION_READY", next: "INT7E_32_TEAM_INTEGRATION_CLOSURE" },
  };
}

export default { runCanonicalNFLTeamBoardCompositionDiagnostics };
