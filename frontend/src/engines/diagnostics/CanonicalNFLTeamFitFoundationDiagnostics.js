import assert from "node:assert/strict";
import {
  CANONICAL_NFL_TEAM_FIT_READINESS,
  evaluateCanonicalNFLTeamFit,
  validateCanonicalNFLTeamFitResult,
} from "../teamFit/index.js";

function completeFixture(overrides = {}) {
  return {
    playerRef: "person-player-1",
    playerId: "player-1",
    position: "WR",
    teamAbbreviation: "BAL",
    season: 2026,
    asOf: "2026-09-08T10:00:00Z",
    playerQuality: {
      contract: "CanonicalPlayerCaliberResult",
      available: true,
      overallGrade: 88,
    },
    schemeFit: {
      domain: "schemeFit",
      available: true,
      score: 84,
      confidence: 0.8,
      sources: ["diagnostic-scheme-source"],
    },
    teamContext: {
      teamAbbreviation: "BAL",
      supported: true,
      identity: { label: "diagnostic" },
    },
    rosterIntelligence: {
      contract: "CanonicalNFLRosterIntelligenceIntegrationResult",
      teamAbbreviation: "BAL",
      supported: true,
      readiness: "AVAILABLE",
      positions: { WR: { readiness: "AVAILABLE" } },
    },
    dynamicTeamNeed: {
      contract: "CanonicalDynamicTeamNeedsResult",
      teamAbbreviation: "BAL",
      position: "WR",
      readiness: "EVIDENCE_AVAILABLE",
      currentNeed: { candidate: true, score: null },
      futureNeed: { candidate: false, score: null },
    },
    planningContext: {
      contract: "CanonicalCompetitiveWindowPriorityResult",
      readiness: "AVAILABLE",
      currentWindow: "CONTENDING",
    },
    organizationalIntelligence: {
      contract: "CanonicalNFLOrganizationalIntelligenceIntegrationResult",
      team: "BAL",
      supported: true,
      readiness: "AVAILABLE",
      layers: { coachIntelligenceReady: true },
      coachIntelligence: [{ personRef: "coach-1" }],
    },
    ...overrides,
  };
}

export function runCanonicalNFLTeamFitFoundationDiagnostics() {
  const checks = [];
  const test = (name, fn) => {
    try {
      fn();
      checks.push({ name, passed: true, error: null });
    } catch (error) {
      checks.push({ name, passed: false, error: error?.message || String(error) });
    }
  };

  const completeInput = completeFixture();
  const complete = evaluateCanonicalNFLTeamFit(completeInput);

  test("complete_contract_valid", () => {
    assert.equal(validateCanonicalNFLTeamFitResult(complete).valid, true);
  });

  test("complete_fixture_is_available", () => {
    assert.equal(complete.readiness, CANONICAL_NFL_TEAM_FIT_READINESS.AVAILABLE);
    assert.equal(complete.supported, true);
    assert.equal(complete.readinessDetail.teamFitReady, true);
  });

  test("player_quality_is_preserved_not_mutated", () => {
    assert.equal(complete.inputs.playerQuality, completeInput.playerQuality);
    assert.equal(complete.governance.playerQualityMutated, false);
  });

  test("scheme_fit_is_context_not_player_quality", () => {
    assert.equal(complete.inputs.schemeFit, completeInput.schemeFit);
    assert.equal(complete.governance.schemeFitPromotedToPlayerQuality, false);
  });

  test("numeric_team_fit_score_remains_unauthorized", () => {
    assert.equal(complete.score, null);
    assert.equal(complete.governance.numericTeamFitScoreAuthorized, false);
  });

  test("numeric_team_fit_multiplier_remains_unauthorized", () => {
    assert.equal(complete.multiplier, null);
    assert.equal(complete.governance.numericTeamFitMultiplierAuthorized, false);
  });

  test("all_dimension_scores_and_multipliers_remain_null", () => {
    Object.values(complete.dimensions).forEach((dimension) => {
      assert.equal(dimension.score, null);
      assert.equal(dimension.multiplier, null);
    });
  });

  test("legacy_team_fit_engine_is_not_consumed", () => {
    assert.equal(complete.provenance.legacyTeamFitEngineConsumed, false);
    assert.equal(complete.governance.legacyTeamFitMultiplierUsed, false);
  });

  test("legacy_team_needs_are_not_consumed", () => {
    assert.equal(complete.provenance.legacyTeamNeedsConsumed, false);
    assert.equal(complete.governance.staticNeedsPromotedToCanonical, false);
  });

  test("legacy_draft_board_is_not_consumed", () => {
    assert.equal(complete.provenance.legacyDraftBoardConsumed, false);
    assert.equal(complete.governance.legacyDraftBoardScoreUsed, false);
  });

  test("missing_scheme_evidence_produces_partial_not_bad_fit", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ schemeFit: null }),
    );
    assert.equal(result.readiness, CANONICAL_NFL_TEAM_FIT_READINESS.PARTIAL);
    assert.equal(result.dimensions.schemeRoleCompatibility.available, false);
    assert.equal(result.governance.missingEvidenceTreatedAsPoorFit, false);
  });

  test("default_or_unavailable_scheme_profile_is_not_positive_evidence", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ schemeFit: { domain: "schemeFit", available: false, score: null } }),
    );
    assert.equal(result.readinessDetail.schemeContextReady, false);
    assert.equal(result.readiness, CANONICAL_NFL_TEAM_FIT_READINESS.PARTIAL);
  });

  test("missing_roster_evidence_does_not_become_zero_strength", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ rosterIntelligence: null }),
    );
    assert.equal(result.readinessDetail.rosterContextReady, false);
    assert.equal(result.dimensions.rosterOpportunity.available, false);
  });

  test("missing_need_evidence_does_not_become_no_need", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ dynamicTeamNeed: null }),
    );
    assert.equal(result.readinessDetail.needContextReady, false);
    assert.equal(result.dimensions.positionalNeedAlignment.available, false);
  });

  test("organizational_partial_evidence_is_explicit", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({
        organizationalIntelligence: {
          contract: "CanonicalNFLOrganizationalIntelligenceIntegrationResult",
          team: "BAL",
          supported: true,
          readiness: "PARTIAL",
          layers: { coachIntelligenceReady: false },
          coachIntelligence: [],
        },
      }),
    );
    assert.equal(result.readinessDetail.organizationalContextReady, true);
    assert.equal(result.dimensions.developmentEnvironment.available, false);
  });

  test("team_context_mismatch_fails_closed", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ rosterIntelligence: { supported: true, teamAbbreviation: "PIT" } }),
    );
    assert.equal(result.supported, false);
    assert.equal(result.readiness, CANONICAL_NFL_TEAM_FIT_READINESS.UNAVAILABLE);
    assert(result.missingEvidence.some((value) => value.includes("TEAM_CONTEXT_MISMATCH")));
  });

  test("missing_player_identity_fails_closed", () => {
    const result = evaluateCanonicalNFLTeamFit(
      completeFixture({ playerRef: null, playerId: null, player: null }),
    );
    assert.equal(result.supported, false);
    assert.equal(result.readiness, CANONICAL_NFL_TEAM_FIT_READINESS.UNAVAILABLE);
  });

  test("downstream_team_specific_value_remains_out_of_scope", () => {
    assert.equal(complete.governance.teamSpecificPlayerValueDerived, false);
  });

  test("team_board_remains_out_of_scope", () => {
    assert.equal(complete.governance.teamBoardDerived, false);
  });

  test("draft_trade_cpu_domains_remain_out_of_scope", () => {
    assert.equal(complete.governance.draftValueDerived, false);
    assert.equal(complete.governance.draftDecisionDerived, false);
    assert.equal(complete.governance.tradeDecisionDerived, false);
    assert.equal(complete.governance.cpuBehaviorDerived, false);
  });

  test("consumer_migration_not_included", () => {
    assert.equal(complete.governance.consumerMigrationIncluded, false);
  });

  const passed = checks.filter((check) => check.passed).length;
  const failed = checks.length - passed;

  return Object.freeze({
    suite: "INT-7B Canonical Team Fit Foundation",
    version: "FIE-INT7B-TEAM-FIT-FOUNDATION-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed,
    failed,
    checks: Object.freeze(checks),
    architecture: Object.freeze({
      playerQualityBoundaryPreserved: true,
      schemeFitContextOnly: true,
      canonicalRosterIntelligenceBoundaryRequired: true,
      canonicalDynamicTeamNeedsBoundaryRequired: true,
      canonicalOrganizationalIntelligenceBoundaryRequired: true,
      legacyTeamFitEnginePromoted: false,
      legacyTeamNeedsPromoted: false,
      legacyDraftBoardPromoted: false,
      numericTeamFitAuthorized: false,
      teamSpecificPlayerValueDerived: false,
      teamBoardDerived: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
    }),
    handoff: Object.freeze({
      int7b: "INT7B_CANONICAL_TEAM_FIT_FOUNDATION_READY",
      next: "INT7C_TEAM_SPECIFIC_PLAYER_VALUATION",
    }),
  });
}

export default runCanonicalNFLTeamFitFoundationDiagnostics;
