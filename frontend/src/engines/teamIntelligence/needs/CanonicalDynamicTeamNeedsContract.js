export const DYNAMIC_TEAM_NEED_STATES = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  EVIDENCE_AVAILABLE: "EVIDENCE_AVAILABLE",
  CANDIDATE: "CANDIDATE",
  UNRESOLVED: "UNRESOLVED",
});

export const DYNAMIC_TEAM_NEED_TIME_HORIZONS = Object.freeze({
  CURRENT: "CURRENT",
  FUTURE: "FUTURE",
});

export const CANONICAL_DYNAMIC_TEAM_NEEDS_METHODOLOGY = Object.freeze({
  contractVersion: "FIE-NFL-DYNAMIC-TEAM-NEEDS-METHODOLOGY-1.0.0",
  status: "FOUNDATION_DEFINED_NUMERIC_PRIORITY_UNAUTHORIZED",
  policies: Object.freeze({
    teamNeedEqualsPlayerQuality: false,
    teamNeedEqualsPositionGroupStrength: false,
    missingEvidenceMeansNeed: false,
    injuryAloneCreatesPermanentNeed: false,
    staticApplicationNeedsAreCanonicalTruth: false,
    transitionalNeedMultiplierIsCanonicalTruth: false,
    legacyRosterValueAuthorized: false,
    legacyDepthScoreAuthorized: false,
    currentAndFutureNeedAreDistinct: true,
    temporaryAvailabilityConstraintIsStructuralNeed: false,
    futureNeedRequiresExplicitFutureEvidence: true,
    needUrgencyRequiresDownstreamPriorityContext: true,
    numericNeedScoreAuthorized: false,
    numericNeedMultiplierAuthorized: false,
    numericNeedUrgencyAuthorized: false,
    competitiveWindowInferenceAuthorized: false,
    draftDecisionInferenceAuthorized: false,
    teamFitInferenceAuthorized: false,
  }),
});

function frozenArray(value) {
  return Object.freeze(Array.isArray(value) ? [...value] : []);
}

export function createCanonicalDynamicTeamNeedsResult(input = {}) {
  return Object.freeze({
    contract: "CanonicalDynamicTeamNeedsResult",
    contractVersion: "FIE-NFL-DYNAMIC-TEAM-NEEDS-RESULT-1.0.0",
    teamAbbreviation: input.teamAbbreviation ?? null,
    position: input.position ?? null,
    currentNeed: Object.freeze({
      state: input.currentNeed?.state ?? DYNAMIC_TEAM_NEED_STATES.UNAVAILABLE,
      candidate: input.currentNeed?.candidate === true,
      score: null,
      priority: null,
      evidence: frozenArray(input.currentNeed?.evidence),
      rationale: frozenArray(input.currentNeed?.rationale),
    }),
    futureNeed: Object.freeze({
      state: input.futureNeed?.state ?? DYNAMIC_TEAM_NEED_STATES.UNAVAILABLE,
      candidate: input.futureNeed?.candidate === true,
      score: null,
      priority: null,
      evidence: frozenArray(input.futureNeed?.evidence),
      rationale: frozenArray(input.futureNeed?.rationale),
    }),
    temporaryAvailabilityConstraint: Object.freeze({
      present: input.temporaryAvailabilityConstraint?.present === true,
      evidence: frozenArray(input.temporaryAvailabilityConstraint?.evidence),
      permanentNeedInferred: false,
    }),
    needUrgency: Object.freeze({
      state: "UNMODELED_PENDING_INT5D_POSITIONAL_PRIORITY_CONTEXT",
      value: null,
      score: null,
    }),
    readiness: input.readiness ?? "UNAVAILABLE",
    completeness: input.completeness ?? null,
    missingEvidence: frozenArray(input.missingEvidence),
    provenance: Object.freeze({
      ...(input.provenance || {}),
    }),
    methodology: CANONICAL_DYNAMIC_TEAM_NEEDS_METHODOLOGY,
    governance: Object.freeze({
      staticNeedsPromotedToCanonical: false,
      legacyNeedMultiplierUsed: false,
      legacyRosterValueUsed: false,
      legacyDepthScoreUsed: false,
      positionGroupStrengthScoreInvented: false,
      missingEvidenceTreatedAsNeed: false,
      injuryPromotedToPermanentNeed: false,
      competitiveWindowDerived: false,
      teamFitDerived: false,
      draftDecisionDerived: false,
      numericNeedAuthorized: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalDynamicTeamNeedsResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["DYNAMIC_TEAM_NEEDS_RESULT_REQUIRED"] };
  }

  if (value.currentNeed?.score !== null || value.futureNeed?.score !== null) {
    errors.push("NUMERIC_NEED_SCORE_MUST_REMAIN_NULL");
  }

  if (value.currentNeed?.priority !== null || value.futureNeed?.priority !== null) {
    errors.push("NUMERIC_NEED_PRIORITY_MUST_REMAIN_NULL");
  }

  if (value.needUrgency?.value !== null || value.needUrgency?.score !== null) {
    errors.push("NEED_URGENCY_MUST_REMAIN_UNMODELED");
  }

  if (value.temporaryAvailabilityConstraint?.permanentNeedInferred !== false) {
    errors.push("INJURY_OR_AVAILABILITY_MUST_NOT_CREATE_PERMANENT_NEED");
  }

  if (value.governance?.staticNeedsPromotedToCanonical !== false) {
    errors.push("STATIC_NEEDS_MUST_NOT_BE_CANONICAL");
  }

  if (value.governance?.legacyRosterValueUsed !== false) {
    errors.push("LEGACY_ROSTER_VALUE_MUST_NOT_BE_USED");
  }

  if (value.governance?.legacyDepthScoreUsed !== false) {
    errors.push("LEGACY_DEPTH_SCORE_MUST_NOT_BE_USED");
  }

  if (value.governance?.numericNeedAuthorized !== false) {
    errors.push("NUMERIC_NEED_MUST_REMAIN_UNAUTHORIZED");
  }

  return { valid: errors.length === 0, errors };
}
