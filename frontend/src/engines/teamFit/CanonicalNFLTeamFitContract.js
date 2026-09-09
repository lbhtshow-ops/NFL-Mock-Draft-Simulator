export const CANONICAL_NFL_TEAM_FIT_CONTRACT =
  "CanonicalNFLTeamFitResult";

export const CANONICAL_NFL_TEAM_FIT_VERSION =
  "FIE-NFL-TEAM-FIT-1.0.0";

export const CANONICAL_NFL_TEAM_FIT_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

export const CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

export const CANONICAL_NFL_TEAM_FIT_METHODOLOGY = Object.freeze({
  contractVersion: "FIE-NFL-TEAM-FIT-METHODOLOGY-1.0.0",
  status: "FOUNDATION_DEFINED_NUMERIC_SCORING_UNAUTHORIZED",
  policies: Object.freeze({
    playerQualityEqualsTeamFit: false,
    schemeFitEqualsTeamFit: false,
    teamNeedEqualsTeamFit: false,
    rosterOpportunityEqualsTeamFit: false,
    organizationalContextEqualsTeamFit: false,
    missingEvidenceMeansPoorFit: false,
    staticTeamNeedsAreCanonicalTruth: false,
    legacyTeamFitMultiplierIsCanonicalTruth: false,
    legacyDraftBoardScoreIsCanonicalTeamFit: false,
    defaultSchemeFitFallbackIsPositiveEvidence: false,
    numericTeamFitScoreAuthorized: false,
    numericTeamFitMultiplierAuthorized: false,
    playerCaliberMutationAuthorized: false,
    teamSpecificPlayerValueInferenceAuthorized: false,
    teamBoardInferenceAuthorized: false,
    draftValueInferenceAuthorized: false,
    draftDecisionInferenceAuthorized: false,
    tradeDecisionInferenceAuthorized: false,
    cpuBehaviorInferenceAuthorized: false,
  }),
});

const array = (value) => Object.freeze(Array.isArray(value) ? [...value] : []);
const object = (value) => Object.freeze({ ...(value || {}) });

function createDimension(input = {}) {
  return Object.freeze({
    readiness:
      input.readiness ??
      CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS.UNAVAILABLE,
    available: input.available === true,
    score: null,
    multiplier: null,
    evidence: array(input.evidence),
    rationale: array(input.rationale),
    sourceResult: input.sourceResult ?? null,
  });
}

export function createCanonicalNFLTeamFitResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_TEAM_FIT_CONTRACT,
    contractVersion: CANONICAL_NFL_TEAM_FIT_VERSION,
    playerRef: input.playerRef ?? null,
    playerId: input.playerId ?? null,
    position: input.position ?? null,
    teamAbbreviation: input.teamAbbreviation ?? null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: input.asOf ?? null,
    supported: input.supported === true,
    readiness:
      input.readiness ?? CANONICAL_NFL_TEAM_FIT_READINESS.UNAVAILABLE,
    score: null,
    multiplier: null,
    dimensions: Object.freeze({
      schemeRoleCompatibility: createDimension(
        input.dimensions?.schemeRoleCompatibility,
      ),
      rosterOpportunity: createDimension(input.dimensions?.rosterOpportunity),
      positionalNeedAlignment: createDimension(
        input.dimensions?.positionalNeedAlignment,
      ),
      developmentEnvironment: createDimension(
        input.dimensions?.developmentEnvironment,
      ),
      competitiveWindowAlignment: createDimension(
        input.dimensions?.competitiveWindowAlignment,
      ),
      organizationalContext: createDimension(
        input.dimensions?.organizationalContext,
      ),
    }),
    readinessDetail: Object.freeze({
      playerIdentityReady: input.readinessDetail?.playerIdentityReady === true,
      playerQualityReady: input.readinessDetail?.playerQualityReady === true,
      schemeContextReady: input.readinessDetail?.schemeContextReady === true,
      teamContextReady: input.readinessDetail?.teamContextReady === true,
      rosterContextReady: input.readinessDetail?.rosterContextReady === true,
      needContextReady: input.readinessDetail?.needContextReady === true,
      planningContextReady: input.readinessDetail?.planningContextReady === true,
      organizationalContextReady:
        input.readinessDetail?.organizationalContextReady === true,
      teamFitReady: input.readinessDetail?.teamFitReady === true,
    }),
    inputs: Object.freeze({
      playerQuality: input.inputs?.playerQuality ?? null,
      schemeFit: input.inputs?.schemeFit ?? null,
      teamContext: input.inputs?.teamContext ?? null,
      rosterIntelligence: input.inputs?.rosterIntelligence ?? null,
      dynamicTeamNeed: input.inputs?.dynamicTeamNeed ?? null,
      planningContext: input.inputs?.planningContext ?? null,
      organizationalIntelligence:
        input.inputs?.organizationalIntelligence ?? null,
    }),
    missingEvidence: array(input.missingEvidence),
    provenance: object(input.provenance),
    methodology: CANONICAL_NFL_TEAM_FIT_METHODOLOGY,
    governance: Object.freeze({
      playerQualityMutated: false,
      schemeFitPromotedToPlayerQuality: false,
      teamNeedPromotedToPlayerQuality: false,
      staticNeedsPromotedToCanonical: false,
      legacyTeamFitMultiplierUsed: false,
      legacyDraftBoardScoreUsed: false,
      missingEvidenceTreatedAsPoorFit: false,
      numericTeamFitScoreAuthorized: false,
      numericTeamFitMultiplierAuthorized: false,
      teamSpecificPlayerValueDerived: false,
      teamBoardDerived: false,
      draftValueDerived: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
      consumerMigrationIncluded: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalNFLTeamFitResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["TEAM_FIT_RESULT_REQUIRED"] };
  }

  if (value.contract !== CANONICAL_NFL_TEAM_FIT_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (value.contractVersion !== CANONICAL_NFL_TEAM_FIT_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (value.score !== null || value.multiplier !== null) {
    errors.push("NUMERIC_TEAM_FIT_MUST_REMAIN_NULL");
  }

  const dimensions = Object.values(value.dimensions || {});
  if (dimensions.some((dimension) => dimension?.score !== null)) {
    errors.push("NUMERIC_DIMENSION_SCORE_MUST_REMAIN_NULL");
  }
  if (dimensions.some((dimension) => dimension?.multiplier !== null)) {
    errors.push("NUMERIC_DIMENSION_MULTIPLIER_MUST_REMAIN_NULL");
  }

  if (value.governance?.playerQualityMutated !== false) {
    errors.push("PLAYER_QUALITY_MUST_NOT_BE_MUTATED");
  }
  if (value.governance?.legacyTeamFitMultiplierUsed !== false) {
    errors.push("LEGACY_TEAM_FIT_MULTIPLIER_MUST_NOT_BE_USED");
  }
  if (value.governance?.legacyDraftBoardScoreUsed !== false) {
    errors.push("LEGACY_DRAFT_BOARD_SCORE_MUST_NOT_BE_USED");
  }
  if (value.governance?.missingEvidenceTreatedAsPoorFit !== false) {
    errors.push("MISSING_EVIDENCE_MUST_NOT_BE_POOR_FIT");
  }
  if (value.governance?.numericTeamFitScoreAuthorized !== false) {
    errors.push("NUMERIC_TEAM_FIT_SCORE_MUST_REMAIN_UNAUTHORIZED");
  }
  if (value.governance?.numericTeamFitMultiplierAuthorized !== false) {
    errors.push("NUMERIC_TEAM_FIT_MULTIPLIER_MUST_REMAIN_UNAUTHORIZED");
  }
  if (
    value.governance?.teamSpecificPlayerValueDerived !== false ||
    value.governance?.teamBoardDerived !== false ||
    value.governance?.draftValueDerived !== false ||
    value.governance?.draftDecisionDerived !== false ||
    value.governance?.tradeDecisionDerived !== false ||
    value.governance?.cpuBehaviorDerived !== false
  ) {
    errors.push("DOWNSTREAM_DECISION_DOMAINS_MUST_REMAIN_UNAUTHORIZED");
  }

  return { valid: errors.length === 0, errors };
}
