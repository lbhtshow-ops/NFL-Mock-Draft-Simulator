import assert from "node:assert/strict";

import {
  createCanonicalPositionGroupIntelligenceResult,
} from "../teamIntelligence/roster/CanonicalPositionGroupIntelligenceContract.js";

import {
  evaluateCanonicalPositionGroupStrengthMethodology,
} from "../teamIntelligence/strength/CanonicalPositionGroupStrengthMethodologyService.js";

import {
  evaluateCanonicalDynamicTeamNeeds,
} from "../teamIntelligence/needs/CanonicalDynamicTeamNeedsService.js";

import {
  validateCanonicalDynamicTeamNeedsResult,
} from "../teamIntelligence/needs/CanonicalDynamicTeamNeedsContract.js";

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

function groupFixture({
  knownStarterCount = 1,
  starterStateObservedCount = 2,
  caliberCoverage = 1,
  depthChartCoverage = 1,
  statusCounts = {},
  modeledImpactCount = 0,
} = {}) {
  return createCanonicalPositionGroupIntelligenceResult({
    teamAbbreviation: "BAL",
    position: "OT",
    baseline: {
      rosterPlayerCount: 3,
      knownStarterCount,
      starterStateObservedCount,
      caliberObservedCount: caliberCoverage === 1 ? 3 : 1,
      caliberCoverage,
      depthChartObservedCount: depthChartCoverage === 1 ? 3 : 1,
      depthChartCoverage,
      state: "OBSERVED",
    },
    current: {
      trackedAvailabilityPlayerCount: 3,
      availabilityCoverage: 1,
      modeledImpactCount,
      statusCounts,
      state: "OBSERVED",
    },
    players: [
      {
        playerId: "ot1",
        displayName: "OT One",
        position: "OT",
        starter: knownStarterCount > 0,
        depthChartRole: "LT1",
        depthChartRank: 1,
        caliberGrade: 84,
        availabilityStatus: statusCounts.OUT ? "OUT" : "AVAILABLE",
        impactModelState: modeledImpactCount > 0 ? "MODELED" : "UNMODELED",
        overallImpact: modeledImpactCount > 0 ? 0.2 : null,
      },
    ],
    readiness: "AVAILABLE",
    completeness: 1,
  });
}

const healthyGroup = groupFixture();

const strength = evaluateCanonicalPositionGroupStrengthMethodology({
  positionGroupIntelligence: healthyGroup,
});

const currentCandidateGroup = groupFixture({
  knownStarterCount: 0,
  starterStateObservedCount: 2,
});

const currentCandidate = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: currentCandidateGroup,
  positionGroupStrengthMethodology: strength,
});

const healthy = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: healthyGroup,
  positionGroupStrengthMethodology: strength,
});

const futureCandidate = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: healthyGroup,
  positionGroupStrengthMethodology: strength,
  futureEvidence: {
    authorized: true,
    teamAbbreviation: "BAL",
    position: "OT",
    candidate: true,
    rationale: "Governed succession evidence indicates a future roster opening.",
    source: "TEST_GOVERNED_FUTURE_EVIDENCE",
  },
});

const availabilityOnly = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: groupFixture({
    statusCounts: { OUT: 1 },
    modeledImpactCount: 1,
  }),
  positionGroupStrengthMethodology: strength,
});

const missingCoverage = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: groupFixture({
    caliberCoverage: 0.33,
    depthChartCoverage: 0.33,
  }),
  positionGroupStrengthMethodology: strength,
});

const transitionalOnly = evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence: healthyGroup,
  positionGroupStrengthMethodology: strength,
  transitionalContext: {
    source: "TeamNeeds.js",
    urgentNeeds: [{ position: "OT", priority: 10 }],
    futureNeeds: [{ position: "OT", priority: 9 }],
  },
});

test("result_contract_validates", () => {
  assert.equal(validateCanonicalDynamicTeamNeedsResult(healthy).valid, true);
});

test("current_and_future_need_are_distinct", () => {
  assert.notEqual(healthy.currentNeed, healthy.futureNeed);
});

test("numeric_current_need_score_is_unauthorized", () => {
  assert.equal(healthy.currentNeed.score, null);
  assert.equal(healthy.currentNeed.priority, null);
});

test("numeric_future_need_score_is_unauthorized", () => {
  assert.equal(healthy.futureNeed.score, null);
  assert.equal(healthy.futureNeed.priority, null);
});

test("need_urgency_is_deferred_to_int5d", () => {
  assert.equal(healthy.needUrgency.value, null);
  assert.equal(
    healthy.needUrgency.state,
    "UNMODELED_PENDING_INT5D_POSITIONAL_PRIORITY_CONTEXT",
  );
});

test("observed_no_starter_can_create_structural_candidate", () => {
  assert.equal(currentCandidate.currentNeed.candidate, true);
  assert.equal(currentCandidate.currentNeed.state, "CANDIDATE");
});

test("missing_starter_evidence_does_not_create_need", () => {
  const result = evaluateCanonicalDynamicTeamNeeds({
    positionGroupIntelligence: groupFixture({
      knownStarterCount: 0,
      starterStateObservedCount: 0,
    }),
    positionGroupStrengthMethodology: strength,
  });

  assert.equal(result.currentNeed.candidate, false);
  assert.ok(result.missingEvidence.includes("STARTER_STATE_EVIDENCE_REQUIRED"));
});

test("missing_caliber_coverage_is_readiness_gap_not_need", () => {
  assert.equal(missingCoverage.currentNeed.candidate, false);
  assert.ok(
    missingCoverage.missingEvidence.includes(
      "PLAYER_CALIBER_COVERAGE_INCOMPLETE",
    ),
  );
});

test("missing_depth_coverage_is_readiness_gap_not_need", () => {
  assert.equal(missingCoverage.currentNeed.candidate, false);
  assert.ok(
    missingCoverage.missingEvidence.includes(
      "DEPTH_CHART_COVERAGE_INCOMPLETE",
    ),
  );
});

test("availability_constraint_is_separate_from_structural_need", () => {
  assert.equal(availabilityOnly.temporaryAvailabilityConstraint.present, true);
  assert.equal(availabilityOnly.currentNeed.candidate, false);
});

test("availability_does_not_create_permanent_need", () => {
  assert.equal(
    availabilityOnly.temporaryAvailabilityConstraint.permanentNeedInferred,
    false,
  );
  assert.equal(availabilityOnly.governance.injuryPromotedToPermanentNeed, false);
});

test("future_need_requires_explicit_governed_evidence", () => {
  assert.equal(healthy.futureNeed.candidate, false);
  assert.ok(
    healthy.missingEvidence.includes("GOVERNED_FUTURE_EVIDENCE_REQUIRED"),
  );
});

test("authorized_future_evidence_can_create_future_candidate", () => {
  assert.equal(futureCandidate.futureNeed.candidate, true);
  assert.equal(futureCandidate.futureNeed.state, "CANDIDATE");
});

test("unauthorized_future_evidence_is_ignored", () => {
  const result = evaluateCanonicalDynamicTeamNeeds({
    positionGroupIntelligence: healthyGroup,
    positionGroupStrengthMethodology: strength,
    futureEvidence: {
      authorized: false,
      teamAbbreviation: "BAL",
      position: "OT",
      candidate: true,
    },
  });

  assert.equal(result.futureNeed.candidate, false);
});

test("transitional_static_context_is_not_canonical_evidence", () => {
  assert.equal(transitionalOnly.currentNeed.candidate, false);
  assert.equal(transitionalOnly.futureNeed.candidate, false);
  assert.equal(transitionalOnly.governance.staticNeedsPromotedToCanonical, false);
});

test("legacy_need_multiplier_is_not_used", () => {
  assert.equal(healthy.governance.legacyNeedMultiplierUsed, false);
});

test("legacy_roster_value_is_not_used", () => {
  assert.equal(healthy.governance.legacyRosterValueUsed, false);
});

test("legacy_depth_score_is_not_used", () => {
  assert.equal(healthy.governance.legacyDepthScoreUsed, false);
});

test("position_group_strength_score_is_not_invented", () => {
  assert.equal(healthy.governance.positionGroupStrengthScoreInvented, false);
});

test("missing_evidence_is_not_treated_as_need", () => {
  assert.equal(healthy.governance.missingEvidenceTreatedAsNeed, false);
});

test("competitive_window_is_not_derived", () => {
  assert.equal(healthy.governance.competitiveWindowDerived, false);
});

test("team_fit_is_not_derived", () => {
  assert.equal(healthy.governance.teamFitDerived, false);
});

test("draft_decision_is_not_derived", () => {
  assert.equal(healthy.governance.draftDecisionDerived, false);
});

test("canonical_input_boundary_is_int5a", () => {
  assert.equal(
    healthy.provenance.inputBoundary,
    "CanonicalPositionGroupIntelligenceResult",
  );
});

test("strength_boundary_is_reused_not_reimplemented", () => {
  assert.equal(
    healthy.provenance.strengthBoundary,
    "CanonicalPositionGroupStrengthMethodologyResult",
  );
});

const failed = cases.filter((item) => !item.passed);

console.log(
  JSON.stringify(
    {
      suite: "INT-5C Canonical Dynamic Team Needs Foundation",
      version: "FIE-INT5C-DYNAMIC-TEAM-NEEDS-DIAGNOSTICS-1.0.0",
      status: failed.length === 0 ? "PASS" : "FAIL",
      total: cases.length,
      passed: cases.length - failed.length,
      failed: failed.length,
      cases,
      architecture: {
        canonicalInputBoundary: "CanonicalPositionGroupIntelligenceResult",
        strengthMethodologyReused: true,
        currentFutureNeedSeparated: true,
        temporaryAvailabilitySeparated: true,
        staticNeedsCanonical: false,
        transitionalNeedMultipliersCanonical: false,
        legacyRosterValueUsed: false,
        legacyDepthScoreUsed: false,
        numericNeedScoreAuthorized: false,
        numericNeedUrgencyAuthorized: false,
        competitiveWindowDerived: false,
        teamFitDerived: false,
        draftDecisionDerived: false,
      },
      handoff: {
        int5c:
          failed.length === 0
            ? "INT5C_CANONICAL_DYNAMIC_TEAM_NEEDS_FOUNDATION_READY"
            : "INT5C_VALIDATION_FAILED",
        next: "INT5D_COMPETITIVE_WINDOW_POSITIONAL_PRIORITIES",
      },
    },
    null,
    2,
  ),
);

if (failed.length > 0) {
  process.exitCode = 1;
}
