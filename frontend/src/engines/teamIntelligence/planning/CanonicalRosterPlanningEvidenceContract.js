export const CANONICAL_ROSTER_PLANNING_EVIDENCE_CONTRACT =
  "CanonicalRosterPlanningEvidenceResult";

export const CANONICAL_ROSTER_PLANNING_EVIDENCE_VERSION =
  "FIE-NFL-ROSTER-PLANNING-EVIDENCE-1.0.0";

function array(value) {
  return Array.isArray(value) ? value : [];
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringOrNull(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function createCanonicalRosterPlanningEvidence(input = {}) {
  const players = array(input.players).map((player) =>
    Object.freeze({
      playerId: player?.playerId ?? null,
      displayName: player?.displayName ?? null,
      position: player?.position ?? null,
      age: numberOrNull(player?.age),
      experience: numberOrNull(player?.experience),
      contractStatus: stringOrNull(player?.contractStatus),
      yearsRemaining: numberOrNull(player?.yearsRemaining),
      freeAgencyYear: numberOrNull(player?.freeAgencyYear),
      starter: typeof player?.starter === "boolean" ? player.starter : null,
      depthChartRole: stringOrNull(player?.depthChartRole),
      depthChartRank: numberOrNull(player?.depthChartRank),
      evidenceSource: stringOrNull(player?.evidenceSource),
      evidenceConfidence: numberOrNull(player?.evidenceConfidence),
      lastUpdated: stringOrNull(player?.lastUpdated),
    }),
  );

  return Object.freeze({
    contract: CANONICAL_ROSTER_PLANNING_EVIDENCE_CONTRACT,
    contractVersion: CANONICAL_ROSTER_PLANNING_EVIDENCE_VERSION,
    teamAbbreviation: input.teamAbbreviation ?? null,
    position: input.position ?? null,
    players: Object.freeze(players),
    coverage: Object.freeze({
      playerCount: players.length,
      ageObservedCount: players.filter((p) => p.age !== null).length,
      experienceObservedCount: players.filter((p) => p.experience !== null).length,
      contractStatusObservedCount: players.filter((p) => p.contractStatus !== null).length,
      yearsRemainingObservedCount: players.filter((p) => p.yearsRemaining !== null).length,
      freeAgencyYearObservedCount: players.filter((p) => p.freeAgencyYear !== null).length,
    }),
    readiness: input.readiness ?? "UNAVAILABLE",
    missingEvidence: Object.freeze(array(input.missingEvidence)),
    provenance: Object.freeze({ ...(input.provenance || {}) }),
    governance: Object.freeze({
      rawApplicationNeedsUsed: false,
      legacyRosterValueUsed: false,
      legacyDevelopmentTrajectoryUsed: false,
      missingContractMeansExpiring: false,
      missingAgeMeansOld: false,
      missingExperienceMeansVeteran: false,
      contractExposureIsPlayerQuality: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalRosterPlanningEvidence(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["ROSTER_PLANNING_EVIDENCE_REQUIRED"] };
  }

  if (value.contract !== CANONICAL_ROSTER_PLANNING_EVIDENCE_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (value.contractVersion !== CANONICAL_ROSTER_PLANNING_EVIDENCE_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (value.governance?.legacyRosterValueUsed !== false) {
    errors.push("LEGACY_ROSTER_VALUE_MUST_NOT_BE_USED");
  }

  if (value.governance?.legacyDevelopmentTrajectoryUsed !== false) {
    errors.push("LEGACY_DEVELOPMENT_TRAJECTORY_MUST_NOT_BE_USED");
  }

  return { valid: errors.length === 0, errors };
}
