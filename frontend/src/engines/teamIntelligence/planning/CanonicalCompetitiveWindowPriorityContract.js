export const COMPETITIVE_WINDOW_STATES = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  UNRESOLVED: "UNRESOLVED",
  EVIDENCE_BACKED: "EVIDENCE_BACKED",
});

export const COMPETITIVE_WINDOW_CLASSIFICATIONS = Object.freeze({
  BUILDING: "BUILDING",
  ASCENDING: "ASCENDING",
  COMPETING: "COMPETING",
  CONTENDING: "CONTENDING",
  RETOOLING: "RETOOLING",
  TRANSITIONING: "TRANSITIONING",
  UNKNOWN: "UNKNOWN",
});

export const POSITIONAL_PRIORITY_STATES = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  UNRESOLVED: "UNRESOLVED",
  EVIDENCE_BACKED_CANDIDATE: "EVIDENCE_BACKED_CANDIDATE",
});

export const CANONICAL_COMPETITIVE_WINDOW_PRIORITY_METHODOLOGY =
  Object.freeze({
    contractVersion:
      "FIE-NFL-COMPETITIVE-WINDOW-POSITIONAL-PRIORITY-METHODOLOGY-1.0.0",
    status: "FOUNDATION_DEFINED_NUMERIC_PRIORITY_UNAUTHORIZED",
    policies: Object.freeze({
      staticWindowLabelIsCanonical: false,
      staticPriorityPositionsAreCanonical: false,
      teamNeedEqualsPositionalPriority: false,
      rosterAgeEqualsCompetitiveWindow: false,
      expiringContractEqualsFutureNeed: false,
      missingContractEqualsExpiringContract: false,
      missingAgeEqualsAgingRoster: false,
      competitiveWindowRequiresGovernedEvidence: true,
      positionalPriorityRequiresCanonicalNeedOrPlanningEvidence: true,
      numericPriorityAuthorized: false,
      draftBoardMultiplierAuthorized: false,
      tradePriorityAuthorized: false,
      teamFitMultiplierAuthorized: false,
    }),
  });

function list(value) {
  return Object.freeze(Array.isArray(value) ? [...value] : []);
}

export function createCanonicalCompetitiveWindowPriorityResult(input = {}) {
  return Object.freeze({
    contract: "CanonicalCompetitiveWindowPriorityResult",
    contractVersion:
      "FIE-NFL-COMPETITIVE-WINDOW-POSITIONAL-PRIORITY-RESULT-1.0.0",
    teamAbbreviation: input.teamAbbreviation ?? null,
    position: input.position ?? null,
    competitiveWindow: Object.freeze({
      state:
        input.competitiveWindow?.state ??
        COMPETITIVE_WINDOW_STATES.UNAVAILABLE,
      classification:
        input.competitiveWindow?.classification ??
        COMPETITIVE_WINDOW_CLASSIFICATIONS.UNKNOWN,
      score: null,
      evidence: list(input.competitiveWindow?.evidence),
      rationale: list(input.competitiveWindow?.rationale),
    }),
    positionalPriority: Object.freeze({
      state:
        input.positionalPriority?.state ??
        POSITIONAL_PRIORITY_STATES.UNAVAILABLE,
      candidate: input.positionalPriority?.candidate === true,
      score: null,
      rank: null,
      evidence: list(input.positionalPriority?.evidence),
      rationale: list(input.positionalPriority?.rationale),
    }),
    rosterPlanning: input.rosterPlanning ?? null,
    dynamicNeeds: input.dynamicNeeds ?? null,
    readiness: input.readiness ?? "UNAVAILABLE",
    missingEvidence: list(input.missingEvidence),
    provenance: Object.freeze({ ...(input.provenance || {}) }),
    methodology: CANONICAL_COMPETITIVE_WINDOW_PRIORITY_METHODOLOGY,
    governance: Object.freeze({
      transitionalWindowPromotedToCanonical: false,
      staticPriorityPositionsPromotedToCanonical: false,
      legacyDraftBoardPriorityMultiplierUsed: false,
      legacyTradePriorityUsed: false,
      numericPriorityAuthorized: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalCompetitiveWindowPriorityResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["COMPETITIVE_WINDOW_PRIORITY_RESULT_REQUIRED"] };
  }

  if (value.competitiveWindow?.score !== null) {
    errors.push("COMPETITIVE_WINDOW_SCORE_MUST_REMAIN_NULL");
  }

  if (
    value.positionalPriority?.score !== null ||
    value.positionalPriority?.rank !== null
  ) {
    errors.push("NUMERIC_POSITIONAL_PRIORITY_MUST_REMAIN_NULL");
  }

  if (value.governance?.transitionalWindowPromotedToCanonical !== false) {
    errors.push("TRANSITIONAL_WINDOW_MUST_NOT_BE_CANONICAL");
  }

  if (value.governance?.staticPriorityPositionsPromotedToCanonical !== false) {
    errors.push("STATIC_PRIORITY_POSITIONS_MUST_NOT_BE_CANONICAL");
  }

  return { valid: errors.length === 0, errors };
}
