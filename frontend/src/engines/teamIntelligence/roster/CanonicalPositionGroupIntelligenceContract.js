export const CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT =
  "CanonicalPositionGroupIntelligenceResult";

export const CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT_VERSION =
  "FIE-CANONICAL-POSITION-GROUP-INTELLIGENCE-1.0.0";

export const POSITION_GROUP_INTELLIGENCE_READINESS = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  PARTIAL: "PARTIAL",
  AVAILABLE: "AVAILABLE",
});

const finiteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const numberOrNull = (value) => (finiteNumber(value) ? value : null);

const stringOrNull = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const array = (value) => (Array.isArray(value) ? value : []);

function normalizePlayer(player = {}) {
  return Object.freeze({
    playerId: player.playerId ?? null,
    displayName: player.displayName ?? null,
    position: player.position ?? null,
    starter: typeof player.starter === "boolean" ? player.starter : null,
    depthChartRole: player.depthChartRole ?? null,
    depthChartRank: numberOrNull(player.depthChartRank),
    caliberGrade: numberOrNull(player.caliberGrade),
    availabilityStatus: player.availabilityStatus ?? null,
    impactModelState: player.impactModelState ?? "UNMODELED",
    overallImpact: numberOrNull(player.overallImpact),
  });
}

export function createCanonicalPositionGroupIntelligenceResult({
  teamAbbreviation = null,
  position = null,
  baseline = null,
  current = null,
  players = [],
  readiness = POSITION_GROUP_INTELLIGENCE_READINESS.UNAVAILABLE,
  completeness = null,
  missingEvidence = [],
  provenance = null,
} = {}) {
  return Object.freeze({
    contract: CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT,
    contractVersion: CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT_VERSION,
    teamAbbreviation: stringOrNull(teamAbbreviation)?.toUpperCase() || null,
    position: stringOrNull(position)?.toUpperCase() || null,
    baseline: Object.freeze({
      rosterPlayerCount: numberOrNull(baseline?.rosterPlayerCount),
      knownStarterCount: numberOrNull(baseline?.knownStarterCount),
      starterStateObservedCount: numberOrNull(baseline?.starterStateObservedCount),
      caliberObservedCount: numberOrNull(baseline?.caliberObservedCount),
      caliberCoverage: numberOrNull(baseline?.caliberCoverage),
      depthChartObservedCount: numberOrNull(baseline?.depthChartObservedCount),
      depthChartCoverage: numberOrNull(baseline?.depthChartCoverage),
      state: baseline?.state ?? "UNMODELED",
    }),
    current: Object.freeze({
      trackedAvailabilityPlayerCount: numberOrNull(current?.trackedAvailabilityPlayerCount),
      availabilityCoverage: numberOrNull(current?.availabilityCoverage),
      modeledImpactCount: numberOrNull(current?.modeledImpactCount),
      statusCounts: Object.freeze({ ...(current?.statusCounts || {}) }),
      state: current?.state ?? "UNMODELED",
    }),
    players: Object.freeze(array(players).map(normalizePlayer)),
    readiness: Object.values(POSITION_GROUP_INTELLIGENCE_READINESS).includes(readiness)
      ? readiness
      : POSITION_GROUP_INTELLIGENCE_READINESS.UNAVAILABLE,
    completeness: numberOrNull(completeness),
    missingEvidence: Object.freeze([...array(missingEvidence)]),
    provenance: provenance ?? null,
    strength: Object.freeze({
      baselineScore: null,
      currentScore: null,
      depthScore: null,
      scoringAuthorized: false,
      state: "UNMODELED",
    }),
    governance: Object.freeze({
      playerCaliberIsRosterValue: false,
      missingCaliberMeansReplacementLevel: false,
      missingPositionGroupMeansZeroStrength: false,
      availabilityRegradesPlayerCaliber: false,
      rosterCountEqualsDepthQuality: false,
      completenessEqualsFootballQuality: false,
      confidenceEqualsStrength: false,
      numericPositionGroupStrengthAuthorized: false,
    }),
  });
}

export function validateCanonicalPositionGroupIntelligenceResult(value) {
  const errors = [];
  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["POSITION_GROUP_INTELLIGENCE_REQUIRED"] };
  }
  if (value.contract !== CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT) errors.push("INVALID_CONTRACT");
  if (value.contractVersion !== CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT_VERSION) errors.push("INVALID_CONTRACT_VERSION");
  if (!value.position) errors.push("POSITION_REQUIRED");
  if (!Object.values(POSITION_GROUP_INTELLIGENCE_READINESS).includes(value.readiness)) errors.push("INVALID_READINESS");
  if (value.strength?.baselineScore !== null) errors.push("BASELINE_STRENGTH_MUST_REMAIN_UNMODELED");
  if (value.strength?.currentScore !== null) errors.push("CURRENT_STRENGTH_MUST_REMAIN_UNMODELED");
  if (value.strength?.depthScore !== null) errors.push("DEPTH_STRENGTH_MUST_REMAIN_UNMODELED");
  if (value.strength?.scoringAuthorized !== false) errors.push("POSITION_GROUP_SCORING_MUST_REMAIN_UNAUTHORIZED");
  if (value.governance?.playerCaliberIsRosterValue !== false) errors.push("PLAYER_CALIBER_MUST_REMAIN_DISTINCT_FROM_ROSTER_VALUE");
  if (value.governance?.missingCaliberMeansReplacementLevel !== false) errors.push("MISSING_CALIBER_MUST_NOT_MEAN_REPLACEMENT_LEVEL");
  return { valid: errors.length === 0, errors };
}

export default {
  CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT,
  CANONICAL_POSITION_GROUP_INTELLIGENCE_CONTRACT_VERSION,
  POSITION_GROUP_INTELLIGENCE_READINESS,
  createCanonicalPositionGroupIntelligenceResult,
  validateCanonicalPositionGroupIntelligenceResult,
};
