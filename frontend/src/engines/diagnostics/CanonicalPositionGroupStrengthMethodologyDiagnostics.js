import assert from "node:assert/strict";

import {
  createCanonicalPositionGroupIntelligenceResult,
} from "../teamIntelligence/roster/CanonicalPositionGroupIntelligenceContract.js";

import {
  evaluateCanonicalPositionGroupStrengthMethodology,
  validateCanonicalPositionGroupStrengthMethodologyResult,
} from "../teamIntelligence/strength/CanonicalPositionGroupStrengthMethodologyService.js";

const tests = [];

function check(name, fn) {
  try {
    fn();
    tests.push({ name, passed: true, error: null });
  } catch (error) {
    tests.push({
      name,
      passed: false,
      error: error?.message || String(error),
    });
  }
}

const group = createCanonicalPositionGroupIntelligenceResult({
  teamAbbreviation: "BAL",
  position: "QB",
  baseline: {
    rosterPlayerCount: 2,
    knownStarterCount: 1,
    starterStateObservedCount: 2,
    caliberObservedCount: 2,
    caliberCoverage: 1,
    depthChartObservedCount: 2,
    depthChartCoverage: 1,
    state: "OBSERVED",
  },
  current: {
    trackedAvailabilityPlayerCount: 2,
    availabilityCoverage: 1,
    modeledImpactCount: 1,
    statusCounts: {
      QUESTIONABLE: 1,
      AVAILABLE: 1,
    },
    state: "OBSERVED",
  },
  players: [
    {
      playerId: "qb1",
      displayName: "QB One",
      position: "QB",
      starter: true,
      depthChartRole: "QB1",
      depthChartRank: 1,
      caliberGrade: 92,
      availabilityStatus: "QUESTIONABLE",
      impactModelState: "MODELED",
      overallImpact: 0.42,
    },
    {
      playerId: "qb2",
      displayName: "QB Two",
      position: "QB",
      starter: false,
      depthChartRole: "QB2",
      depthChartRank: 2,
      caliberGrade: 70,
      availabilityStatus: "AVAILABLE",
      impactModelState: "UNMODELED",
      overallImpact: null,
    },
  ],
  readiness: "AVAILABLE",
  completeness: 1,
});

const complete = evaluateCanonicalPositionGroupStrengthMethodology({
  positionGroupIntelligence: group,
  replacementEvidence: {
    replacementPlayerId: "qb2",
    affectedPlayerCaliberGrade: 92,
    replacementCaliberGrade: 70,
    replacementCaliberGap: 22,
  },
});

const withoutReplacement =
  evaluateCanonicalPositionGroupStrengthMethodology({
    positionGroupIntelligence: group,
  });

check("methodology_result_valid", () => {
  assert.equal(
    validateCanonicalPositionGroupStrengthMethodologyResult(complete).valid,
    true,
  );
});

check("baseline_and_current_dimensions_are_distinct", () => {
  assert.notEqual(complete.baseline, complete.current);
  assert.equal(complete.baseline.score, null);
  assert.equal(complete.current.score, null);
});

check("depth_score_remains_null", () => {
  assert.equal(complete.depth.score, null);
});

check("scoring_remains_unauthorized", () => {
  assert.equal(complete.status, "SCORING_UNAUTHORIZED");
  assert.equal(complete.governance.numericStrengthAuthorized, false);
});

check("canonical_player_caliber_is_preserved_not_regraded", () => {
  const grades =
    complete.calibrationEvidence.baseline.playerCaliber.grades;
  assert.equal(grades[0].caliberGrade, 92);
  assert.equal(grades[1].caliberGrade, 70);
  assert.equal(complete.governance.playerCaliberRegraded, false);
});

check("starter_structure_is_evidence_not_strength", () => {
  assert.equal(
    complete.calibrationEvidence.baseline.starterStructure.starterCount,
    1,
  );
  assert.equal(complete.baseline.score, null);
});

check("depth_structure_is_evidence_not_depth_score", () => {
  assert.equal(
    complete.calibrationEvidence.baseline.depthStructure.observedCount,
    2,
  );
  assert.equal(complete.depth.score, null);
});

check("availability_is_current_state_only", () => {
  assert.equal(
    complete.calibrationEvidence.current.availability.available,
    true,
  );
  assert.equal(
    complete.methodology.policies.availabilityRewritesBaselineStrength,
    false,
  );
});

check("player_impact_is_not_strength_points", () => {
  assert.equal(
    complete.calibrationEvidence.current.playerImpact.modeledImpactCount,
    1,
  );
  assert.equal(
    complete.governance.playerImpactTreatedAsStrengthPoints,
    false,
  );
});

check("replacement_sensitivity_requires_explicit_evidence", () => {
  assert.equal(
    complete.calibrationEvidence.baseline.replacementSensitivity.available,
    true,
  );
  assert.equal(
    complete.calibrationEvidence.baseline.replacementSensitivity.inferred,
    false,
  );
});

check("missing_replacement_evidence_fails_closed", () => {
  assert.equal(
    withoutReplacement.calibrationEvidence.baseline.replacementSensitivity
      .available,
    false,
  );
  assert.ok(
    withoutReplacement.missingEvidence.includes(
      "REPLACEMENT_SENSITIVITY_EVIDENCE_REQUIRED",
    ),
  );
});

check("replacement_identity_is_not_inferred_from_roster_order", () => {
  assert.equal(
    withoutReplacement.calibrationEvidence.baseline.replacementSensitivity
      .replacementPlayerId,
    null,
  );
  assert.equal(
    withoutReplacement.methodology.policies
      .replacementIdentityMayBeInferredFromRosterOrder,
    false,
  );
});

check("replacement_caliber_is_not_invented", () => {
  assert.equal(
    withoutReplacement.calibrationEvidence.baseline.replacementSensitivity
      .replacementCaliberGrade,
    null,
  );
  assert.equal(
    withoutReplacement.methodology.policies.replacementCaliberMayBeInvented,
    false,
  );
});

check("missing_evidence_is_not_weakness", () => {
  assert.equal(
    withoutReplacement.governance.missingEvidenceTreatedAsWeakness,
    false,
  );
  assert.equal(withoutReplacement.baseline.score, null);
});

check("completeness_is_evidence_coverage_not_quality", () => {
  assert.equal(
    complete.calibrationEvidence.completeness.meaning,
    "EVIDENCE_COVERAGE_NOT_POSITION_GROUP_QUALITY",
  );
});

check("legacy_roster_value_depth_score_is_not_used", () => {
  assert.equal(
    complete.governance.legacyRosterValueDepthScoreUsed,
    false,
  );
});

check("arbitrary_weights_are_not_introduced", () => {
  assert.equal(complete.governance.arbitraryWeightsIntroduced, false);
  assert.equal(complete.methodology.policies.numericWeightsAuthorized, false);
});

check("team_strength_calibration_requirements_are_inherited", () => {
  assert.equal(complete.calibration.historicalBacktestRequired, true);
  assert.equal(complete.calibration.holdoutValidationRequired, true);
  assert.equal(
    complete.calibration.positionAndReplacementSensitivityValidationRequired,
    true,
  );
  assert.equal(complete.calibration.injuryAvailabilityCalibrationRequired, true);
});

check("team_strength_outputs_remain_unauthorized", () => {
  assert.equal(complete.calibration.baselineStrengthAuthorized, false);
  assert.equal(complete.calibration.currentStrengthAuthorized, false);
  assert.equal(complete.calibration.depthStrengthAuthorized, false);
  assert.equal(complete.calibration.learnedWeightsAuthorized, false);
});

check("team_needs_are_not_derived", () => {
  assert.equal(complete.governance.teamNeedDerived, false);
  assert.equal(Object.prototype.hasOwnProperty.call(complete, "teamNeed"), false);
});

check("competitive_window_is_not_derived", () => {
  assert.equal(complete.governance.competitiveWindowDerived, false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(complete, "competitiveWindow"),
    false,
  );
});

const failed = tests.filter((test) => !test.passed);

console.log(
  JSON.stringify(
    {
      suite: "INT-5B Canonical Position Group Strength Methodology & Calibration",
      version:
        "FIE-INT5B-POSITION-GROUP-STRENGTH-METHODOLOGY-DIAGNOSTICS-1.0.0",
      status: failed.length === 0 ? "PASS" : "FAIL",
      total: tests.length,
      passed: tests.length - failed.length,
      failed: failed.length,
      cases: tests,
      architecture: {
        inputBoundary: "CanonicalPositionGroupIntelligenceResult",
        baselineCurrentSeparated: true,
        explicitReplacementEvidenceRequired: true,
        playerCaliberRegraded: false,
        playerImpactTreatedAsStrengthPoints: false,
        legacyRosterValueDepthScoreUsed: false,
        numericWeightsAuthorized: false,
        numericPositionGroupStrengthAuthorized: false,
        teamStrengthCalibrationInherited: true,
        teamNeedsDerived: false,
        competitiveWindowDerived: false,
      },
      handoff: {
        int5bDecision:
          failed.length === 0
            ? "INT5B_POSITION_GROUP_STRENGTH_METHODOLOGY_READY_FOR_CALIBRATION_WORK"
            : "INT5B_VALIDATION_FAILED",
        next: "INT5C_DYNAMIC_TEAM_NEEDS_AFTER_INT5B_CLOSURE",
      },
    },
    null,
    2,
  ),
);

if (failed.length > 0) {
  process.exitCode = 1;
}
