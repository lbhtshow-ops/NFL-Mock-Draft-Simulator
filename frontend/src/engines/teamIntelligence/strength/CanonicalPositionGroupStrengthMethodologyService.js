import {
  getCanonicalPositionGroupStrengthMethodology,
} from "./CanonicalPositionGroupStrengthMethodologyContract.js";

import {
  projectCanonicalPositionGroupStrengthCalibrationEvidence,
} from "./CanonicalPositionGroupStrengthCalibrationEvidence.js";

import {
  getNFLTeamStrengthCalibrationContract,
} from "./NFLTeamStrengthCalibrationContract.js";

function missingEvidence(calibrationEvidence) {
  const missing = [];

  if (!calibrationEvidence?.baseline?.rosterComposition?.available) {
    missing.push("ROSTER_COMPOSITION_REQUIRED");
  }

  if (!calibrationEvidence?.baseline?.starterStructure?.available) {
    missing.push("STARTER_STRUCTURE_REQUIRED");
  }

  if (!calibrationEvidence?.baseline?.depthStructure?.available) {
    missing.push("DEPTH_STRUCTURE_REQUIRED");
  }

  if (!calibrationEvidence?.baseline?.playerCaliber?.available) {
    missing.push("PLAYER_CALIBER_REQUIRED");
  }

  if (!calibrationEvidence?.baseline?.replacementSensitivity?.available) {
    missing.push("REPLACEMENT_SENSITIVITY_EVIDENCE_REQUIRED");
  }

  if (!calibrationEvidence?.current?.availability?.available) {
    missing.push("CURRENT_AVAILABILITY_EVIDENCE_REQUIRED");
  }

  return Object.freeze(missing);
}

export function evaluateCanonicalPositionGroupStrengthMethodology({
  positionGroupIntelligence = null,
  replacementEvidence = null,
} = {}) {
  const methodology = getCanonicalPositionGroupStrengthMethodology();
  const teamCalibration = getNFLTeamStrengthCalibrationContract();

  const calibrationEvidence =
    projectCanonicalPositionGroupStrengthCalibrationEvidence({
      positionGroupIntelligence,
      replacementEvidence,
    });

  const missing = missingEvidence(calibrationEvidence);

  return Object.freeze({
    contract: "CanonicalPositionGroupStrengthMethodologyResult",
    contractVersion:
      "FIE-NFL-POSITION-GROUP-STRENGTH-METHODOLOGY-RESULT-1.0.0",
    status: "SCORING_UNAUTHORIZED",
    teamAbbreviation:
      calibrationEvidence?.teamAbbreviation ??
      positionGroupIntelligence?.teamAbbreviation ??
      null,
    position:
      calibrationEvidence?.position ??
      positionGroupIntelligence?.position ??
      null,

    baseline: Object.freeze({
      score: null,
      status:
        calibrationEvidence?.baseline?.rosterComposition?.available
          ? "EVIDENCE_PROJECTED_SCORING_BLOCKED"
          : "UNAVAILABLE_INSUFFICIENT_ROSTER_EVIDENCE",
    }),

    current: Object.freeze({
      score: null,
      status:
        calibrationEvidence?.current?.availability?.available
          ? "EVIDENCE_PROJECTED_SCORING_BLOCKED"
          : "UNAVAILABLE_INSUFFICIENT_CURRENT_STATE_EVIDENCE",
    }),

    depth: Object.freeze({
      score: null,
      status:
        calibrationEvidence?.baseline?.depthStructure?.available
          ? "EVIDENCE_PROJECTED_SCORING_BLOCKED"
          : "UNAVAILABLE_INSUFFICIENT_DEPTH_EVIDENCE",
    }),

    confidence: null,
    calibrationEvidence,
    missingEvidence: missing,
    methodology,

    calibration: Object.freeze({
      inheritedTeamStrengthCalibrationContractVersion:
        teamCalibration?.contractVersion ?? null,
      inheritedStatus: teamCalibration?.status ?? null,
      historicalBacktestRequired:
        teamCalibration?.requirements?.historicalBacktestRequired === true,
      holdoutValidationRequired:
        teamCalibration?.requirements?.holdoutValidationRequired === true,
      positionAndReplacementSensitivityValidationRequired:
        teamCalibration?.requirements
          ?.positionAndReplacementSensitivityValidationRequired === true,
      injuryAvailabilityCalibrationRequired:
        teamCalibration?.requirements?.injuryAvailabilityCalibrationRequired ===
        true,
      baselineStrengthAuthorized: false,
      currentStrengthAuthorized: false,
      depthStrengthAuthorized: false,
      learnedWeightsAuthorized: false,
    }),

    governance: Object.freeze({
      numericStrengthAuthorized: false,
      arbitraryWeightsIntroduced: false,
      legacyRosterValueDepthScoreUsed: false,
      playerImpactTreatedAsStrengthPoints: false,
      missingEvidenceTreatedAsWeakness: false,
      currentAvailabilityRewritesBaseline: false,
      playerCaliberRegraded: false,
      teamNeedDerived: false,
      competitiveWindowDerived: false,
    }),
  });
}

export function validateCanonicalPositionGroupStrengthMethodologyResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return {
      valid: false,
      errors: ["POSITION_GROUP_STRENGTH_METHODOLOGY_RESULT_REQUIRED"],
    };
  }

  if (value.status !== "SCORING_UNAUTHORIZED") {
    errors.push("SCORING_MUST_REMAIN_UNAUTHORIZED");
  }

  if (value.baseline?.score !== null) {
    errors.push("BASELINE_SCORE_MUST_REMAIN_NULL");
  }

  if (value.current?.score !== null) {
    errors.push("CURRENT_SCORE_MUST_REMAIN_NULL");
  }

  if (value.depth?.score !== null) {
    errors.push("DEPTH_SCORE_MUST_REMAIN_NULL");
  }

  if (value.calibration?.learnedWeightsAuthorized !== false) {
    errors.push("LEARNED_WEIGHTS_MUST_REMAIN_UNAUTHORIZED");
  }

  if (value.governance?.legacyRosterValueDepthScoreUsed !== false) {
    errors.push("LEGACY_ROSTER_VALUE_DEPTH_SCORE_MUST_NOT_BE_USED");
  }

  if (value.governance?.playerImpactTreatedAsStrengthPoints !== false) {
    errors.push("PLAYER_IMPACT_MUST_NOT_BE_TREATED_AS_STRENGTH_POINTS");
  }

  if (value.governance?.missingEvidenceTreatedAsWeakness !== false) {
    errors.push("MISSING_EVIDENCE_MUST_NOT_BE_TREATED_AS_WEAKNESS");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
