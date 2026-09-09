export const CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT =
  "CanonicalNFLTeamSpecificPlayerValuationResult";

export const CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_VERSION =
  "FIE-NFL-TEAM-SPECIFIC-PLAYER-VALUATION-1.0.0";

export const CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

export const CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS = Object.freeze({
  UNRESOLVED: "UNRESOLVED",
  EVIDENCE_BACKED_CANDIDATE: "EVIDENCE_BACKED_CANDIDATE",
});

export const CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_METHODOLOGY = Object.freeze({
  contractVersion: "FIE-NFL-TEAM-SPECIFIC-PLAYER-VALUATION-METHODOLOGY-1.0.0",
  status: "FOUNDATION_DEFINED_NUMERIC_VALUATION_UNAUTHORIZED",
  policies: Object.freeze({
    playerQualityEqualsTeamSpecificValue: false,
    teamFitEqualsTeamSpecificValue: false,
    teamSpecificValueMutatesPlayerQuality: false,
    teamSpecificValueMutatesTeamFit: false,
    teamFitDimensionsMayBeRecomputedHere: false,
    missingEvidenceMeansLowValue: false,
    numericValuationAuthorized: false,
    numericValuationMultiplierAuthorized: false,
    consensusAuthorized: false,
    draftRangeAuthorized: false,
    expectedAvailabilityAuthorized: false,
    teamBoardInferenceAuthorized: false,
    draftValueInferenceAuthorized: false,
    draftDecisionInferenceAuthorized: false,
    tradeDecisionInferenceAuthorized: false,
    cpuBehaviorInferenceAuthorized: false,
  }),
});

const array = (value) => Object.freeze(Array.isArray(value) ? [...value] : []);
const object = (value) => Object.freeze({ ...(value || {}) });

export function createCanonicalNFLTeamSpecificPlayerValuationResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT,
    contractVersion: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_VERSION,
    playerRef: input.playerRef ?? null,
    playerId: input.playerId ?? null,
    position: input.position ?? null,
    teamAbbreviation: input.teamAbbreviation ?? null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: input.asOf ?? null,
    supported: input.supported === true,
    readiness:
      input.readiness ??
      CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE,
    playerQuality: input.playerQuality ?? null,
    teamFit: input.teamFit ?? null,
    valuation: Object.freeze({
      classification:
        input.valuation?.classification ??
        CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.UNRESOLVED,
      score: null,
      grade: null,
      multiplier: null,
    }),
    context: Object.freeze({
      playerQualityReady: input.context?.playerQualityReady === true,
      teamFitReady: input.context?.teamFitReady === true,
      schemeRoleCompatibility: input.context?.schemeRoleCompatibility ?? null,
      rosterOpportunity: input.context?.rosterOpportunity ?? null,
      positionalNeedAlignment: input.context?.positionalNeedAlignment ?? null,
      developmentEnvironment: input.context?.developmentEnvironment ?? null,
      competitiveWindowAlignment: input.context?.competitiveWindowAlignment ?? null,
      organizationalContext: input.context?.organizationalContext ?? null,
    }),
    missingEvidence: array(input.missingEvidence),
    provenance: object(input.provenance),
    methodology: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_METHODOLOGY,
    governance: Object.freeze({
      playerQualityMutated: false,
      teamFitMutated: false,
      teamFitDimensionsRecomputed: false,
      missingEvidenceTreatedAsLowValue: false,
      numericValuationAuthorized: false,
      numericValuationMultiplierAuthorized: false,
      legacyTeamFitEngineConsumed: false,
      legacyTeamNeedsConsumed: false,
      legacyDraftBoardConsumed: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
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

export function validateCanonicalNFLTeamSpecificPlayerValuationResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["TEAM_SPECIFIC_PLAYER_VALUATION_RESULT_REQUIRED"] };
  }

  if (value.contract !== CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (value.contractVersion !== CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (
    value.valuation?.score !== null ||
    value.valuation?.grade !== null ||
    value.valuation?.multiplier !== null
  ) {
    errors.push("NUMERIC_TEAM_SPECIFIC_VALUATION_MUST_REMAIN_NULL");
  }

  if (value.governance?.playerQualityMutated !== false) {
    errors.push("PLAYER_QUALITY_MUST_NOT_BE_MUTATED");
  }
  if (value.governance?.teamFitMutated !== false) {
    errors.push("TEAM_FIT_MUST_NOT_BE_MUTATED");
  }
  if (value.governance?.teamFitDimensionsRecomputed !== false) {
    errors.push("TEAM_FIT_DIMENSIONS_MUST_NOT_BE_RECOMPUTED");
  }
  if (value.governance?.missingEvidenceTreatedAsLowValue !== false) {
    errors.push("MISSING_EVIDENCE_MUST_NOT_BE_LOW_VALUE");
  }
  if (value.governance?.numericValuationAuthorized !== false) {
    errors.push("NUMERIC_VALUATION_MUST_REMAIN_UNAUTHORIZED");
  }
  if (value.governance?.numericValuationMultiplierAuthorized !== false) {
    errors.push("NUMERIC_VALUATION_MULTIPLIER_MUST_REMAIN_UNAUTHORIZED");
  }
  if (
    value.governance?.consensusConsumed !== false ||
    value.governance?.draftRangeConsumed !== false ||
    value.governance?.expectedAvailabilityConsumed !== false
  ) {
    errors.push("INT8_MARKET_INTELLIGENCE_MUST_REMAIN_OUT_OF_SCOPE");
  }
  if (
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
