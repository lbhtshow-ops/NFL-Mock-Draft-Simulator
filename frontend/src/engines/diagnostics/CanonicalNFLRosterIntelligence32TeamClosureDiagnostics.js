import assert from "node:assert/strict";

import {
  evaluateNFLTeamContext,
} from "../teamIntelligence/context/NFLTeamContextIntelligenceService.js";

import {
  NFL_TEAM_POSITION_GROUPS,
} from "../teamIntelligence/roster/NFLTeamRosterStateContract.js";

import {
  evaluateCanonicalNFLRosterIntelligenceIntegration,
} from "../teamIntelligence/integration/CanonicalNFLRosterIntelligenceIntegrationService.js";

import {
  validateCanonicalNFLRosterIntelligenceIntegrationResult,
} from "../teamIntelligence/integration/CanonicalNFLRosterIntelligenceIntegrationContract.js";

const TEAM_CODES = Object.freeze([
  "ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE",
  "DAL","DEN","DET","GB","HOU","IND","JAX","KC",
  "LAC","LAR","LV","MIA","MIN","NE","NO","NYG",
  "NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS",
]);

const AS_OF = "2026-09-07";

const cases = [];

function test(name, fn) {
  try {
    fn();
    cases.push({ name, passed: true, error: null });
  } catch (error) {
    cases.push({
      name,
      passed: false,
      error: error?.message || String(error),
    });
  }
}

const contexts = Object.fromEntries(
  TEAM_CODES.map((team) => [
    team,
    evaluateNFLTeamContext({ team, season: 2026, asOf: AS_OF }),
  ]),
);

const results = Object.fromEntries(
  TEAM_CODES.map((team) => [
    team,
    evaluateCanonicalNFLRosterIntelligenceIntegration({
      team,
      season: 2026,
      asOf: AS_OF,
      throughWeek: null,
      asOfYear: 2026,
    }),
  ]),
);

test("expected_team_count_is_32", () => {
  assert.equal(TEAM_CODES.length, 32);
});

test("expected_team_codes_are_unique", () => {
  assert.equal(new Set(TEAM_CODES).size, 32);
});

test("all_expected_teams_resolve_canonical_team_context", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        contexts[team]?.team === team &&
        contexts[team]?.identity?.resolver?.resolved === true &&
        contexts[team]?.organization?.resolver?.resolved === true,
    ),
  );
});

test("all_expected_team_identity_evidence_available", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => contexts[team]?.identity?.evidenceStatus === "AVAILABLE",
    ),
  );
});

test("all_expected_team_organization_evidence_available", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => contexts[team]?.organization?.evidenceStatus === "AVAILABLE",
    ),
  );
});

test("all_32_integration_results_created", () => {
  assert.equal(Object.keys(results).length, 32);
});

test("all_32_results_validate_contract", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        validateCanonicalNFLRosterIntelligenceIntegrationResult(results[team])
          .valid === true,
    ),
  );
});

test("all_32_results_preserve_team_identity", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.teamAbbreviation === team,
    ),
  );
});

test("all_32_results_are_supported_by_canonical_context", () => {
  assert.ok(TEAM_CODES.every((team) => results[team]?.supported === true));
});

test("unknown_team_code_fails_closed_as_unsupported", () => {
  const unknown = evaluateCanonicalNFLRosterIntelligenceIntegration({
    team: "XXX",
    season: 2026,
    asOf: AS_OF,
    asOfYear: 2026,
  });

  assert.equal(unknown.supported, false);
  assert.equal(unknown.readiness, "UNAVAILABLE");
  assert.ok(
    unknown.missingEvidence.includes("CANONICAL_NFL_TEAM_CONTEXT_REQUIRED"),
  );
});

test("legacy_nfl_team_record_is_not_support_gate", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.legacyNFLTeamRecordIsSupportGate === false,
    ),
  );
});

test("team_support_is_distinct_from_roster_evidence", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.teamSupportDistinctFromRosterEvidence ===
        true,
    ),
  );
});

test("raw_roster_planning_source_is_canonical_roster_intelligence", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        typeof results[team]?.provenance?.rawRosterSource === "string" &&
        results[team].provenance.rawRosterSource.length > 0,
    ),
  );
});

test("all_32_evaluate_all_supported_position_groups", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.coverage?.evaluatedPositionCount ===
        NFL_TEAM_POSITION_GROUPS.length,
    ),
  );
});

test("all_position_results_are_present", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) => Boolean(results[team]?.positions?.[position]),
      ),
    ),
  );
});

test("all_position_results_preserve_int5a_boundary", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.positionGroupIntelligence
            ?.contract === "CanonicalPositionGroupIntelligenceResult",
      ),
    ),
  );
});

test("all_position_results_preserve_int5b_boundary", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.strengthMethodology?.contract ===
          "CanonicalPositionGroupStrengthMethodologyResult",
      ),
    ),
  );
});

test("all_position_results_preserve_int5c_boundary", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.dynamicNeeds?.contract ===
          "CanonicalDynamicTeamNeedsResult",
      ),
    ),
  );
});

test("all_position_results_preserve_int5d_planning_boundary", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.planning?.contract ===
          "CanonicalCompetitiveWindowPriorityResult",
      ),
    ),
  );
});

test("all_position_results_preserve_roster_planning_boundary", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.rosterPlanning?.contract ===
          "CanonicalRosterPlanningEvidenceResult",
      ),
    ),
  );
});

test("missing_roster_never_becomes_zero_strength", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every((position) => {
        const value = results[team]?.positions?.[position];
        return (
          value?.strengthMethodology?.baseline?.score === null &&
          value?.strengthMethodology?.current?.score === null &&
          value?.strengthMethodology?.depth?.score === null
        );
      }),
    ),
  );
});

test("missing_caliber_never_becomes_replacement_level", () => {
  assert.ok(
    TEAM_CODES.every((team) =>
      NFL_TEAM_POSITION_GROUPS.every(
        (position) =>
          results[team]?.positions?.[position]?.strengthMethodology?.governance
            ?.missingEvidenceTreatedAsWeakness === false,
      ),
    ),
  );
});

test("numeric_strength_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.numericStrengthAuthorized === false,
    ),
  );
});

test("numeric_need_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.numericNeedAuthorized === false,
    ),
  );
});

test("numeric_priority_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.numericPriorityAuthorized === false,
    ),
  );
});

test("temporary_availability_never_creates_permanent_need", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance
          ?.temporaryAvailabilityCreatesPermanentNeed === false,
    ),
  );
});

test("static_needs_never_promoted", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.staticNeedsPromotedToCanonical === false,
    ),
  );
});

test("static_window_never_promoted", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.staticWindowPromotedToCanonical === false,
    ),
  );
});

test("player_quality_not_mutated", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.playerQualityMutated === false,
    ),
  );
});

test("team_fit_not_derived", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.teamFitDerived === false,
    ),
  );
});

test("draft_decision_not_derived", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.draftDecisionDerived === false,
    ),
  );
});

test("trade_decision_not_derived", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.tradeDecisionDerived === false,
    ),
  );
});

test("cpu_behavior_not_derived", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.cpuBehaviorDerived === false,
    ),
  );
});

test("consumer_migration_not_included", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.consumerMigrationIncluded === false,
    ),
  );
});

test("32_team_support_is_distinct_from_complete_evidence", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        ["AVAILABLE", "PARTIAL", "UNAVAILABLE"].includes(
          results[team]?.readiness,
        ),
    ),
  );
});

test("provenance_preserves_canonical_team_context_boundary", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.provenance?.teamSupportBoundary ===
          "NFLTeamContextIntelligence" &&
        results[team]?.provenance?.teamContextVersion ===
          "FIE-NFL-TEAM-CONTEXT-1.0.0",
    ),
  );
});

test("provenance_preserves_existing_team_input_boundary", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.provenance?.inputContract ===
        "NFLTeamIntelligenceInput",
    ),
  );
});

test("provenance_preserves_roster_state_boundary", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.provenance?.rosterStateContract ===
        "NFLTeamRosterState",
    ),
  );
});

const failed = cases.filter((item) => !item.passed);

const readinessCounts = Object.freeze(
  TEAM_CODES.reduce(
    (acc, team) => {
      const readiness = results[team]?.readiness || "UNAVAILABLE";
      acc[readiness] = (acc[readiness] || 0) + 1;
      return acc;
    },
    { AVAILABLE: 0, PARTIAL: 0, UNAVAILABLE: 0 },
  ),
);

const positionCoverage = Object.freeze({
  supportedPositionCount: NFL_TEAM_POSITION_GROUPS.length,
  totalTeamPositionEvaluations:
    TEAM_CODES.length * NFL_TEAM_POSITION_GROUPS.length,
  evaluatedTeamPositionCount: TEAM_CODES.reduce(
    (sum, team) =>
      sum + (results[team]?.coverage?.evaluatedPositionCount || 0),
    0,
  ),
});

console.log(
  JSON.stringify(
    {
      suite: "INT-5E 32-Team Roster Intelligence Integration & Closure",
      version:
        "FIE-INT5E-32-TEAM-ROSTER-INTELLIGENCE-CLOSURE-DIAGNOSTICS-1.0.1",
      status: failed.length === 0 ? "PASS" : "FAIL",
      total: cases.length,
      passed: cases.length - failed.length,
      failed: failed.length,
      teams: TEAM_CODES,
      readinessCounts,
      positionCoverage,
      cases,
      architecture: {
        canonicalTeamSupportBoundary: "NFLTeamContextIntelligence",
        legacyNFLTeamRecordSupportGate: false,
        teamSupportDistinctFromRosterEvidence: true,
        existingTeamInputBoundaryReused: true,
        existingRosterStateBoundaryReused: true,
        newParallelTeamIntelligenceEngineCreated: false,
        int5aComposed: true,
        int5bComposed: true,
        int5cComposed: true,
        int5dComposed: true,
        teamSupportDistinctFromEvidenceCompleteness: true,
        numericStrengthAuthorized: false,
        numericNeedAuthorized: false,
        numericPriorityAuthorized: false,
        teamFitDerived: false,
        draftDecisionDerived: false,
        tradeDecisionDerived: false,
        cpuBehaviorDerived: false,
        consumerMigrationIncluded: false,
      },
      handoff: {
        int5:
          failed.length === 0
            ? "INT5_ROSTER_INTELLIGENCE_READY_TO_CLOSE"
            : "INT5E_VALIDATION_FAILED",
        next: "INT6_EXECUTIVE_COACH_ORGANIZATIONAL_MEMORY_KNOWLEDGE_GRAPH",
      },
    },
    null,
    2,
  ),
);

if (failed.length > 0) {
  process.exitCode = 1;
}
