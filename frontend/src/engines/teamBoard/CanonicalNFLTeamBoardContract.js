export const CANONICAL_NFL_TEAM_BOARD_CONTRACT = "CanonicalNFLTeamBoardResult";
export const CANONICAL_NFL_TEAM_BOARD_VERSION = "FIE-NFL-TEAM-BOARD-1.0.0";

export const CANONICAL_NFL_TEAM_BOARD_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

export const CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS = Object.freeze({
  EVIDENCE_BACKED_CANDIDATE: "EVIDENCE_BACKED_CANDIDATE",
  UNRESOLVED: "UNRESOLVED",
});

export const CANONICAL_NFL_TEAM_BOARD_METHODOLOGY = Object.freeze({
  contractVersion: "FIE-NFL-TEAM-BOARD-METHODOLOGY-1.0.0",
  status: "COMPOSITION_FOUNDATION_DEFINED_RANKING_UNAUTHORIZED",
  policies: Object.freeze({
    teamSpecificValuationRequired: true,
    playerQualityRecomputed: false,
    teamFitRecomputed: false,
    teamSpecificValuationRecomputed: false,
    missingEvidenceMeansLowBoardValue: false,
    numericBoardScoreAuthorized: false,
    exactBoardRankAuthorized: false,
    consensusAuthorized: false,
    draftRangeAuthorized: false,
    expectedAvailabilityAuthorized: false,
    pickContextAuthorized: false,
    draftDecisionInferenceAuthorized: false,
    tradeDecisionInferenceAuthorized: false,
    cpuBehaviorInferenceAuthorized: false,
  }),
});

const array = (value) => Object.freeze(Array.isArray(value) ? [...value] : []);
const object = (value) => Object.freeze({ ...(value || {}) });

export function createCanonicalNFLTeamBoardEntry(input = {}) {
  return Object.freeze({
    playerRef: input.playerRef ?? null,
    playerId: input.playerId ?? null,
    position: input.position ?? null,
    teamAbbreviation: input.teamAbbreviation ?? null,
    supported: input.supported === true,
    readiness: input.readiness ?? CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE,
    classification:
      input.classification ?? CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS.UNRESOLVED,
    boardScore: null,
    boardRank: null,
    teamSpecificValuation: input.teamSpecificValuation ?? null,
    missingEvidence: array(input.missingEvidence),
    provenance: object(input.provenance),
  });
}

export function createCanonicalNFLTeamBoardResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_TEAM_BOARD_CONTRACT,
    contractVersion: CANONICAL_NFL_TEAM_BOARD_VERSION,
    teamAbbreviation: input.teamAbbreviation ?? null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: input.asOf ?? null,
    supported: input.supported === true,
    readiness: input.readiness ?? CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE,
    entries: array(input.entries),
    composition: Object.freeze({
      inputCount: Number.isInteger(input.composition?.inputCount) ? input.composition.inputCount : 0,
      candidateCount: Number.isInteger(input.composition?.candidateCount) ? input.composition.candidateCount : 0,
      availableCount: Number.isInteger(input.composition?.availableCount) ? input.composition.availableCount : 0,
      partialCount: Number.isInteger(input.composition?.partialCount) ? input.composition.partialCount : 0,
      unavailableCount: Number.isInteger(input.composition?.unavailableCount) ? input.composition.unavailableCount : 0,
      exactOrderingAuthorized: false,
    }),
    missingEvidence: array(input.missingEvidence),
    provenance: object(input.provenance),
    methodology: CANONICAL_NFL_TEAM_BOARD_METHODOLOGY,
    governance: Object.freeze({
      playerQualityRecomputed: false,
      teamFitRecomputed: false,
      teamSpecificValuationRecomputed: false,
      missingEvidenceTreatedAsLowBoardValue: false,
      numericBoardScoreAuthorized: false,
      exactBoardRankAuthorized: false,
      legacyDraftBoardConsumed: false,
      legacyTeamFitEngineConsumed: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
      pickContextConsumed: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
      consumerMigrationIncluded: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalNFLTeamBoardResult(value) {
  const errors = [];
  if (!value || typeof value !== "object") return { valid: false, errors: ["TEAM_BOARD_RESULT_REQUIRED"] };
  if (value.contract !== CANONICAL_NFL_TEAM_BOARD_CONTRACT) errors.push("INVALID_CONTRACT");
  if (value.contractVersion !== CANONICAL_NFL_TEAM_BOARD_VERSION) errors.push("INVALID_CONTRACT_VERSION");
  if (!Array.isArray(value.entries)) errors.push("TEAM_BOARD_ENTRIES_REQUIRED");
  if ((value.entries || []).some((entry) => entry.boardScore !== null || entry.boardRank !== null)) {
    errors.push("NUMERIC_BOARD_SCORE_AND_EXACT_RANK_MUST_REMAIN_NULL");
  }
  if (value.governance?.teamSpecificValuationRecomputed !== false) errors.push("TEAM_SPECIFIC_VALUATION_MUST_NOT_BE_RECOMPUTED");
  if (value.governance?.missingEvidenceTreatedAsLowBoardValue !== false) errors.push("MISSING_EVIDENCE_MUST_NOT_BE_LOW_BOARD_VALUE");
  if (value.governance?.numericBoardScoreAuthorized !== false || value.governance?.exactBoardRankAuthorized !== false) {
    errors.push("BOARD_SCORING_AND_RANKING_MUST_REMAIN_UNAUTHORIZED");
  }
  if (value.governance?.consensusConsumed !== false || value.governance?.draftRangeConsumed !== false || value.governance?.expectedAvailabilityConsumed !== false) {
    errors.push("INT8_MARKET_INTELLIGENCE_MUST_REMAIN_OUT_OF_SCOPE");
  }
  if (value.governance?.pickContextConsumed !== false || value.governance?.draftDecisionDerived !== false || value.governance?.tradeDecisionDerived !== false || value.governance?.cpuBehaviorDerived !== false) {
    errors.push("DOWNSTREAM_DECISION_DOMAINS_MUST_REMAIN_UNAUTHORIZED");
  }
  return { valid: errors.length === 0, errors };
}
