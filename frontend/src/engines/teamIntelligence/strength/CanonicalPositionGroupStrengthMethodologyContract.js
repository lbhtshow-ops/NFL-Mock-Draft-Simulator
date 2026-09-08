export const POSITION_GROUP_STRENGTH_DIMENSIONS = Object.freeze({
  BASELINE: "BASELINE",
  CURRENT: "CURRENT",
});

export const POSITION_GROUP_STRENGTH_DOMAIN_ROLES = Object.freeze({
  PLAYER_CALIBER: "STRUCTURAL_BASELINE_EVIDENCE",
  STARTER_STRUCTURE: "STRUCTURAL_BASELINE_EVIDENCE",
  DEPTH_STRUCTURE: "STRUCTURAL_AND_REPLACEMENT_CONTEXT",
  REPLACEMENT_CALIBER: "REPLACEMENT_SENSITIVITY_EVIDENCE",
  AVAILABILITY: "CURRENT_STATE_MODIFIER_EVIDENCE",
  PLAYER_IMPACT: "CURRENT_STATE_MODIFIER_EVIDENCE",
});

export const POSITION_GROUP_STRENGTH_METHODOLOGY = Object.freeze({
  contractVersion: "FIE-NFL-POSITION-GROUP-STRENGTH-METHODOLOGY-1.0.0",
  status: "METHODOLOGY_DEFINED_SCORING_UNAUTHORIZED",
  dimensions: POSITION_GROUP_STRENGTH_DIMENSIONS,
  domainRoles: POSITION_GROUP_STRENGTH_DOMAIN_ROLES,
  policies: Object.freeze({
    canonicalPositionGroupIntelligenceRequired: true,
    playerCaliberRegraded: false,
    playerCaliberEqualsRosterValue: false,
    missingPlayerCaliberMeansReplacementLevel: false,
    rosterCountEqualsDepthQuality: false,
    missingPositionGroupMeansZeroStrength: false,
    completenessEqualsFootballQuality: false,
    confidenceEqualsStrength: false,
    availabilityRegradesPlayerCaliber: false,
    availabilityRewritesBaselineStrength: false,
    playerImpactEqualsStrengthPoints: false,
    replacementIdentityMayBeInferredFromRosterOrder: false,
    replacementCaliberMayBeInvented: false,
    replacementSensitivityRequiredBeforeCurrentStrengthScoring: true,
    baselineCurrentSeparationRequired: true,
    numericWeightsAuthorized: false,
    baselineStrengthScoreAuthorized: false,
    currentStrengthScoreAuthorized: false,
    depthStrengthScoreAuthorized: false,
    teamNeedInferenceAuthorized: false,
    competitiveWindowInferenceAuthorized: false,
    calibrationRequiredBeforeNumericScoring: true,
  }),
});

export function getCanonicalPositionGroupStrengthMethodology() {
  return POSITION_GROUP_STRENGTH_METHODOLOGY;
}
