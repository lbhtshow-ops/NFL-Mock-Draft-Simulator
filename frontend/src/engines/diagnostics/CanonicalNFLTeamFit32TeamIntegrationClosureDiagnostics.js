import assert from "node:assert/strict";

import {
  CANONICAL_NFL_TEAM_CODES,
  validateCanonicalNFLTeamFit32TeamIntegrationResult,
} from "../teamFit/CanonicalNFLTeamFit32TeamIntegrationContract.js";
import {
  evaluateCanonicalNFLTeamFit32TeamIntegration,
} from "../teamFit/CanonicalNFLTeamFit32TeamIntegrationService.js";

const AS_OF = "2026-09-09";
const cases = [];

function test(name, fn) {
  try {
    fn();
    cases.push({ name, passed: true, error: null });
  } catch (error) {
    cases.push({ name, passed: false, error: error?.message || String(error) });
  }
}

/*
 * Controlled diagnostic evidence only.
 * These fixtures prove the INT-7 composition path without claiming that
 * production prospect evidence is populated. They are not exported or
 * persisted as canonical football knowledge.
 */
const candidate = Object.freeze({
  playerRef: "INT7E_DIAGNOSTIC_PLAYER",
  playerId: "INT7E_DIAGNOSTIC_PLAYER",
  position: "QB",
});

const playerQualityProvider = () => Object.freeze({
  contract: "CanonicalPlayerCaliberResult",
  supported: true,
  readiness: "AVAILABLE",
  available: true,
});

const schemeFitProvider = () => Object.freeze({
  domain: "schemeFit",
  available: true,
  score: 1,
});

const result = evaluateCanonicalNFLTeamFit32TeamIntegration({
  season: 2026,
  asOf: AS_OF,
  asOfYear: 2026,
  candidates: [candidate],
  playerQualityProvider,
  schemeFitProvider,
});

const teams = result.teams;

test("integration_contract_valid", () => {
  assert.equal(validateCanonicalNFLTeamFit32TeamIntegrationResult(result).valid, true);
});

test("expected_team_count_is_32", () => {
  assert.equal(CANONICAL_NFL_TEAM_CODES.length, 32);
});

test("expected_team_codes_are_unique", () => {
  assert.equal(new Set(CANONICAL_NFL_TEAM_CODES).size, 32);
});

test("all_32_team_results_created", () => {
  assert.equal(Object.keys(teams).length, 32);
});

test("all_32_teams_supported_by_canonical_context", () => {
  assert.ok(CANONICAL_NFL_TEAM_CODES.every((team) => teams[team]?.supported === true));
});

test("all_32_preserve_team_identity", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.teamAbbreviation === team &&
        teams[team]?.teamContext?.team === team,
    ),
  );
});

test("all_32_preserve_roster_integration_boundary", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.rosterIntelligence?.contract ===
        "CanonicalNFLRosterIntelligenceIntegrationResult",
    ),
  );
});

test("all_32_preserve_organizational_integration_boundary", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.organizationalIntelligence?.contract ===
        "CanonicalNFLOrganizationalIntelligenceIntegrationResult",
    ),
  );
});

test("all_32_create_one_team_specific_valuation", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every((team) => teams[team]?.valuations?.length === 1),
  );
});

test("all_32_valuations_preserve_team_identity", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => teams[team]?.valuations?.[0]?.teamAbbreviation === team,
    ),
  );
});

test("all_32_valuations_use_canonical_contract", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.valuations?.[0]?.contract ===
        "CanonicalNFLTeamSpecificPlayerValuationResult",
    ),
  );
});

test("all_32_create_canonical_team_board", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => teams[team]?.board?.contract === "CanonicalNFLTeamBoardResult",
    ),
  );
});

test("all_32_boards_preserve_team_identity", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => teams[team]?.board?.teamAbbreviation === team,
    ),
  );
});

test("all_32_boards_preserve_single_input_entry", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.board?.composition?.inputCount === 1 &&
        teams[team]?.board?.entries?.length === 1,
    ),
  );
});

test("team_fit_contract_preserved_through_valuation", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.valuations?.[0]?.teamFit?.contract ===
        "CanonicalNFLTeamFitResult",
    ),
  );
});

test("player_quality_preserved_read_only", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.valuations?.[0]?.playerQuality?.contract ===
        "CanonicalPlayerCaliberResult",
    ),
  );
});

test("team_fit_dimensions_projected_read_only", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.valuations?.[0]?.provenance
          ?.teamFitDimensionsProjectedReadOnly === true,
    ),
  );
});

test("team_board_valuation_projected_read_only", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) =>
        teams[team]?.board?.provenance?.sourceValuationsProjectedReadOnly === true,
    ),
  );
});

test("missing_evidence_does_not_break_32_team_support", () => {
  assert.equal(result.supported, true);
  assert.ok(["AVAILABLE", "PARTIAL"].includes(result.readiness));
});

test("organizational_partial_is_preserved_not_fabricated", () => {
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every((team) =>
      ["AVAILABLE", "PARTIAL"].includes(
        teams[team]?.organizationalIntelligence?.readiness,
      ),
    ),
  );
});

test("numeric_team_fit_remains_unauthorized", () => {
  assert.equal(result.governance.numericTeamFitAuthorized, false);
});

test("numeric_valuation_remains_unauthorized", () => {
  assert.equal(result.governance.numericValuationAuthorized, false);
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => teams[team]?.valuations?.[0]?.valuation?.score == null,
    ),
  );
});

test("numeric_board_ordering_remains_unauthorized", () => {
  assert.equal(result.governance.numericBoardOrderingAuthorized, false);
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => teams[team]?.board?.provenance?.exactOrderingAuthorized === false,
    ),
  );
});

test("market_intelligence_remains_out_of_scope", () => {
  assert.equal(result.governance.consensusConsumed, false);
  assert.equal(result.governance.draftRangeConsumed, false);
  assert.equal(result.governance.expectedAvailabilityConsumed, false);
});

test("pick_context_remains_out_of_scope", () => {
  assert.equal(result.governance.pickContextConsumed, false);
});

test("draft_trade_cpu_domains_remain_out_of_scope", () => {
  assert.equal(result.governance.draftDecisionDerived, false);
  assert.equal(result.governance.tradeDecisionDerived, false);
  assert.equal(result.governance.cpuBehaviorDerived, false);
});

test("consumer_migration_not_included", () => {
  assert.equal(result.governance.consumerMigrationIncluded, false);
});

test("empty_candidate_set_fails_closed_for_board_composition", () => {
  const empty = evaluateCanonicalNFLTeamFit32TeamIntegration({
    season: 2026,
    asOf: AS_OF,
    asOfYear: 2026,
  });
  assert.equal(empty.coverage.evaluatedTeamCount, 32);
  assert.ok(
    empty.missingEvidence.includes(
      "CANONICAL_PLAYER_CANDIDATES_REQUIRED_FOR_TEAM_BOARD_COMPOSITION",
    ),
  );
  assert.ok(
    CANONICAL_NFL_TEAM_CODES.every(
      (team) => empty.teams[team]?.board?.readiness === "UNAVAILABLE",
    ),
  );
});

const failed = cases.filter((item) => !item.passed);

console.log(
  JSON.stringify(
    {
      suite: "INT-7E 32-Team Team Fit / Valuation / Team Board Integration & Closure",
      version: "FIE-INT7E-32-TEAM-INTEGRATION-CLOSURE-DIAGNOSTICS-1.0.0",
      status: failed.length === 0 ? "PASS" : "FAIL",
      total: cases.length,
      passed: cases.length - failed.length,
      failed: failed.length,
      coverage: result.coverage,
      cases,
      architecture: {
        canonicalTeamSupportBoundary: "NFLTeamContextIntelligence",
        rosterIntegrationComposed: true,
        organizationalIntegrationComposed: true,
        teamFitComposed: true,
        teamSpecificValuationComposed: true,
        teamBoardComposed: true,
        teamSupportDistinctFromEvidenceCompleteness: true,
        diagnosticPlayerEvidenceIsEphemeralFixtureOnly: true,
        numericTeamFitAuthorized: false,
        numericValuationAuthorized: false,
        numericBoardOrderingAuthorized: false,
        marketIntelligenceConsumed: false,
        pickContextConsumed: false,
        draftDecisionDerived: false,
        tradeDecisionDerived: false,
        cpuBehaviorDerived: false,
        consumerMigrationIncluded: false,
      },
      handoff: {
        int7:
          failed.length === 0
            ? "INT7_TEAM_FIT_TEAM_VALUATION_TEAM_BOARD_READY_TO_CLOSE"
            : "INT7E_VALIDATION_FAILED",
        next: "CONTROLLED_USER_BETA_GATE",
      },
    },
    null,
    2,
  ),
);

if (failed.length > 0) process.exitCode = 1;
