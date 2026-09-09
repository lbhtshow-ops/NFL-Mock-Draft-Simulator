import {
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS,
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS,
  validateCanonicalNFLTeamSpecificPlayerValuationResult,
} from "../teamFit/CanonicalNFLTeamSpecificPlayerValuationContract.js";
import { evaluateCanonicalNFLTeamSpecificPlayerValuation } from "../teamFit/CanonicalNFLTeamSpecificPlayerValuationService.js";
import { createCanonicalNFLTeamFitResult } from "../teamFit/CanonicalNFLTeamFitContract.js";

function check(name, condition, error = null) {
  return Object.freeze({ name, passed: Boolean(condition), error: condition ? null : error ?? name });
}

function dimension(label) {
  return {
    readiness: "AVAILABLE",
    available: true,
    evidence: [`${label}:evidence`],
    rationale: [`${label}:rationale`],
    sourceResult: { contract: `${label}Result` },
  };
}

function completeTeamFit() {
  return createCanonicalNFLTeamFitResult({
    playerRef: "player:test-1",
    playerId: "test-1",
    position: "QB",
    teamAbbreviation: "BAL",
    season: 2027,
    asOf: "2026-09-09",
    supported: true,
    readiness: "AVAILABLE",
    dimensions: {
      schemeRoleCompatibility: dimension("schemeRoleCompatibility"),
      rosterOpportunity: dimension("rosterOpportunity"),
      positionalNeedAlignment: dimension("positionalNeedAlignment"),
      developmentEnvironment: dimension("developmentEnvironment"),
      competitiveWindowAlignment: dimension("competitiveWindowAlignment"),
      organizationalContext: dimension("organizationalContext"),
    },
    readinessDetail: {
      playerIdentityReady: true,
      playerQualityReady: true,
      schemeContextReady: true,
      teamContextReady: true,
      rosterContextReady: true,
      needContextReady: true,
      planningContextReady: true,
      organizationalContextReady: true,
      teamFitReady: true,
    },
    inputs: {
      playerQuality: {
        contract: "CanonicalPlayerCaliberResult",
        playerId: "test-1",
        available: true,
        overallGrade: 87,
      },
    },
  });
}

export function runCanonicalNFLTeamSpecificPlayerValuationDiagnostics() {
  const teamFit = completeTeamFit();
  const playerQuality = teamFit.inputs.playerQuality;
  const complete = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "BAL",
    playerId: "test-1",
    position: "QB",
    playerQuality,
    teamFit,
  });

  const partialFit = createCanonicalNFLTeamFitResult({
    playerId: "test-1",
    position: "QB",
    teamAbbreviation: "BAL",
    supported: true,
    readiness: "PARTIAL",
    inputs: { playerQuality },
  });
  const partial = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "BAL",
    playerId: "test-1",
    playerQuality,
    teamFit: partialFit,
  });

  const mismatch = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "CAR",
    playerId: "test-1",
    playerQuality,
    teamFit,
  });

  const playerMismatch = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "BAL",
    playerId: "different-player",
    playerQuality: { ...playerQuality, playerId: "different-player" },
    teamFit,
  });

  const noIdentity = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "BAL",
    playerQuality: { available: true },
    teamFit: createCanonicalNFLTeamFitResult({
      teamAbbreviation: "BAL",
      supported: true,
      readiness: "AVAILABLE",
    }),
  });

  const missingFit = evaluateCanonicalNFLTeamSpecificPlayerValuation({
    teamAbbreviation: "BAL",
    playerId: "test-1",
    playerQuality,
  });

  const completeValidation = validateCanonicalNFLTeamSpecificPlayerValuationResult(complete);

  const checks = [
    check("complete_contract_valid", completeValidation.valid, completeValidation.errors.join(",")),
    check("complete_fixture_is_available", complete.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.AVAILABLE),
    check("complete_fixture_is_evidence_backed_candidate", complete.valuation.classification === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.EVIDENCE_BACKED_CANDIDATE),
    check("player_quality_is_preserved_by_reference", complete.playerQuality === playerQuality),
    check("team_fit_is_preserved_by_reference", complete.teamFit === teamFit),
    check("player_quality_is_not_mutated", complete.governance.playerQualityMutated === false),
    check("team_fit_is_not_mutated", complete.governance.teamFitMutated === false),
    check("team_fit_dimensions_are_not_recomputed", complete.governance.teamFitDimensionsRecomputed === false),
    check("team_fit_dimensions_project_read_only", complete.context.rosterOpportunity === teamFit.dimensions.rosterOpportunity && complete.context.organizationalContext === teamFit.dimensions.organizationalContext),
    check("numeric_valuation_remains_null", complete.valuation.score === null && complete.valuation.grade === null && complete.valuation.multiplier === null),
    check("numeric_valuation_remains_unauthorized", complete.governance.numericValuationAuthorized === false && complete.governance.numericValuationMultiplierAuthorized === false),
    check("partial_team_fit_produces_partial_valuation", partial.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.PARTIAL),
    check("partial_team_fit_does_not_imply_low_value", partial.valuation.classification === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.UNRESOLVED && partial.governance.missingEvidenceTreatedAsLowValue === false),
    check("team_mismatch_fails_closed", mismatch.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE && mismatch.supported === false),
    check("player_mismatch_fails_closed", playerMismatch.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE && playerMismatch.supported === false),
    check("missing_player_identity_fails_closed", noIdentity.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE),
    check("missing_team_fit_is_not_fabricated", missingFit.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE && missingFit.missingEvidence.includes("CANONICAL_TEAM_FIT_REQUIRED")),
    check("legacy_team_fit_engine_is_not_consumed", complete.governance.legacyTeamFitEngineConsumed === false && complete.provenance.legacyTeamFitEngineConsumed === false),
    check("legacy_team_needs_are_not_consumed", complete.governance.legacyTeamNeedsConsumed === false && complete.provenance.legacyTeamNeedsConsumed === false),
    check("legacy_draft_board_is_not_consumed", complete.governance.legacyDraftBoardConsumed === false && complete.provenance.legacyDraftBoardConsumed === false),
    check("int8_market_intelligence_is_out_of_scope", complete.governance.consensusConsumed === false && complete.governance.draftRangeConsumed === false && complete.governance.expectedAvailabilityConsumed === false),
    check("team_board_remains_out_of_scope", complete.governance.teamBoardDerived === false),
    check("draft_trade_cpu_domains_remain_out_of_scope", complete.governance.draftValueDerived === false && complete.governance.draftDecisionDerived === false && complete.governance.tradeDecisionDerived === false && complete.governance.cpuBehaviorDerived === false),
    check("consumer_migration_not_included", complete.governance.consumerMigrationIncluded === false),
  ];

  const failed = checks.filter((item) => !item.passed);

  return Object.freeze({
    suite: "INT-7C Canonical Team-Specific Player Valuation Foundation",
    version: "FIE-INT7C-TEAM-SPECIFIC-PLAYER-VALUATION-DIAGNOSTICS-1.0.0",
    status: failed.length === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed: checks.length - failed.length,
    failed: failed.length,
    checks,
    architecture: Object.freeze({
      playerQualityBoundaryPreserved: true,
      canonicalTeamFitRequired: true,
      teamFitDimensionsProjectedReadOnly: true,
      teamFitDimensionsRecomputed: false,
      numericValuationAuthorized: false,
      marketIntelligenceConsumed: false,
      teamBoardDerived: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
    }),
    handoff: Object.freeze({
      int7c: "INT7C_TEAM_SPECIFIC_PLAYER_VALUATION_FOUNDATION_READY",
      next: "INT7D_TEAM_BOARD_COMPOSITION",
    }),
  });
}

export default {
  runCanonicalNFLTeamSpecificPlayerValuationDiagnostics,
};
