import {
  createCanonicalRosterPlanningEvidence,
} from "./CanonicalRosterPlanningEvidenceContract.js";

function normalizePosition(value) {
  const position =
    typeof value === "string" && value.trim()
      ? value.trim().toUpperCase()
      : "UNKNOWN";

  if (position === "DE") return "EDGE";
  if (position === "DT") return "DL";
  if (["C", "G", "OG"].includes(position)) return "IOL";
  if (["T", "LT", "RT"].includes(position)) return "OT";
  return position;
}

function numberOrNull(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function playerProjection(player = {}) {
  return {
    playerId: player.playerId ?? player?.identity?.playerId ?? null,
    displayName:
      player?.identity?.playerName ??
      player.displayName ??
      player.name ??
      null,
    position: normalizePosition(player?.identity?.position ?? player.position),
    age: numberOrNull(player?.identity?.age ?? player.age),
    experience: numberOrNull(player?.identity?.experience ?? player.experience),
    contractStatus:
      player?.contract?.contractStatus ??
      player.contractStatus ??
      null,
    yearsRemaining: numberOrNull(
      player?.contract?.yearsRemaining ?? player.yearsRemaining,
    ),
    freeAgencyYear: numberOrNull(
      player?.contract?.freeAgencyYear ?? player.freeAgencyYear,
    ),
    starter:
      typeof player?.roster?.starter === "boolean"
        ? player.roster.starter
        : typeof player.starter === "boolean"
          ? player.starter
          : null,
    depthChartRole:
      player?.roster?.depthChartRole ??
      player.depthChartRole ??
      null,
    depthChartRank: numberOrNull(
      player?.roster?.depthChartRank ?? player.depthChartRank,
    ),
    evidenceSource:
      player?.metadata?.source ??
      player.evidenceSource ??
      null,
    evidenceConfidence: numberOrNull(
      player?.metadata?.confidence ?? player.evidenceConfidence,
    ),
    lastUpdated:
      player?.metadata?.lastUpdated ??
      player.lastUpdated ??
      null,
  };
}

function readiness(players) {
  if (!players.length) return "UNAVAILABLE";

  const planningObserved = players.some(
    (player) =>
      player.age !== null ||
      player.experience !== null ||
      player.contractStatus !== null ||
      player.yearsRemaining !== null ||
      player.freeAgencyYear !== null,
  );

  return planningObserved ? "AVAILABLE" : "PARTIAL";
}

export function projectCanonicalRosterPlanningEvidence({
  teamAbbreviation = null,
  position = null,
  roster = [],
} = {}) {
  const normalizedPosition = normalizePosition(position);
  const allPlayers = Array.isArray(roster) ? roster.map(playerProjection) : [];

  const players =
    normalizedPosition && normalizedPosition !== "UNKNOWN"
      ? allPlayers.filter((player) => player.position === normalizedPosition)
      : allPlayers;

  const missingEvidence = [];

  if (!players.length) {
    missingEvidence.push("ROSTER_PLAYERS_REQUIRED");
  }

  if (players.length && !players.some((player) => player.age !== null)) {
    missingEvidence.push("AGE_EVIDENCE_UNAVAILABLE");
  }

  if (players.length && !players.some((player) => player.experience !== null)) {
    missingEvidence.push("EXPERIENCE_EVIDENCE_UNAVAILABLE");
  }

  if (
    players.length &&
    !players.some(
      (player) =>
        player.contractStatus !== null ||
        player.yearsRemaining !== null ||
        player.freeAgencyYear !== null,
    )
  ) {
    missingEvidence.push("CONTRACT_CONTROL_EVIDENCE_UNAVAILABLE");
  }

  return createCanonicalRosterPlanningEvidence({
    teamAbbreviation,
    position: normalizedPosition,
    players,
    readiness: readiness(players),
    missingEvidence,
    provenance: {
      inputBoundary: "NFLPlayerRecord",
      sourceShape:
        "identity.age|identity.experience|contract.contractStatus|contract.yearsRemaining|contract.freeAgencyYear",
      canonicalRecordProjectionOnly: true,
    },
  });
}

export default {
  projectCanonicalRosterPlanningEvidence,
};
