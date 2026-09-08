import { NFL_TEAM_POSITION_GROUPS } from "./NFLTeamRosterStateContract.js";
import {
  POSITION_GROUP_INTELLIGENCE_READINESS,
  createCanonicalPositionGroupIntelligenceResult,
} from "./CanonicalPositionGroupIntelligenceContract.js";

const finiteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const array = (value) => (Array.isArray(value) ? value : []);

const ratioOrNull = (numerator, denominator) =>
  finiteNumber(numerator) && finiteNumber(denominator) && denominator > 0
    ? numerator / denominator
    : null;

function normalizePosition(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const position = value.trim().toUpperCase();
  if (position === "DE") return "EDGE";
  if (position === "DT") return "DL";
  if (["C", "G", "OG"].includes(position)) return "IOL";
  if (["T", "LT", "RT"].includes(position)) return "OT";
  return position;
}

function buildMissingEvidence(group) {
  const missing = [];
  const rosterPlayerCount = group?.rosterPlayerCount ?? 0;

  if (rosterPlayerCount === 0) {
    missing.push("ROSTER_PLAYERS_NOT_OBSERVED");
    return missing;
  }

  if ((group?.starterStateObservedCount ?? 0) < rosterPlayerCount) {
    missing.push("STARTER_STATE_INCOMPLETE");
  }

  const depthChartObservedCount = array(group?.players).filter(
    (player) =>
      player?.depthChartRole ||
      (finiteNumber(player?.depthChartRank) && player.depthChartRank > 0),
  ).length;

  if (depthChartObservedCount < rosterPlayerCount) {
    missing.push("DEPTH_CHART_INCOMPLETE");
  }

  if ((group?.caliberObservedCount ?? 0) < rosterPlayerCount) {
    missing.push("PLAYER_CALIBER_INCOMPLETE");
  }

  if ((group?.trackedAvailabilityPlayerCount ?? 0) < rosterPlayerCount) {
    missing.push("PLAYER_AVAILABILITY_INCOMPLETE");
  }

  return missing;
}

function deriveReadiness(group, missingEvidence) {
  if (!group || (group.rosterPlayerCount ?? 0) === 0) {
    return POSITION_GROUP_INTELLIGENCE_READINESS.UNAVAILABLE;
  }

  return missingEvidence.length === 0
    ? POSITION_GROUP_INTELLIGENCE_READINESS.AVAILABLE
    : POSITION_GROUP_INTELLIGENCE_READINESS.PARTIAL;
}

export function getCanonicalPositionGroupIntelligence({
  teamAbbreviation = null,
  position = null,
  rosterState = null,
} = {}) {
  const normalizedPosition = normalizePosition(position);

  if (!normalizedPosition || !NFL_TEAM_POSITION_GROUPS.includes(normalizedPosition)) {
    return createCanonicalPositionGroupIntelligenceResult({
      teamAbbreviation,
      position: normalizedPosition,
      readiness: POSITION_GROUP_INTELLIGENCE_READINESS.UNAVAILABLE,
      missingEvidence: ["SUPPORTED_POSITION_GROUP_REQUIRED"],
      provenance: {
        sourceContract: rosterState?.contract ?? null,
        sourceContractVersion: rosterState?.contractVersion ?? null,
      },
    });
  }

  const group = rosterState?.positionGroups?.[normalizedPosition] ?? null;
  const rosterPlayerCount = group?.rosterPlayerCount ?? 0;

  const depthChartObservedCount = array(group?.players).filter(
    (player) =>
      player?.depthChartRole ||
      (finiteNumber(player?.depthChartRank) && player.depthChartRank > 0),
  ).length;

  const missingEvidence = buildMissingEvidence(group);

  return createCanonicalPositionGroupIntelligenceResult({
    teamAbbreviation: teamAbbreviation ?? rosterState?.teamAbbreviation ?? null,
    position: normalizedPosition,
    baseline: {
      rosterPlayerCount,
      knownStarterCount: group?.knownStarterCount ?? 0,
      starterStateObservedCount: group?.starterStateObservedCount ?? 0,
      caliberObservedCount: group?.caliberObservedCount ?? 0,
      caliberCoverage:
        rosterPlayerCount > 0
          ? ratioOrNull(group?.caliberObservedCount ?? 0, rosterPlayerCount)
          : null,
      depthChartObservedCount,
      depthChartCoverage:
        rosterPlayerCount > 0
          ? ratioOrNull(depthChartObservedCount, rosterPlayerCount)
          : null,
      state: rosterPlayerCount > 0 ? "OBSERVED" : "UNAVAILABLE",
    },
    current: {
      trackedAvailabilityPlayerCount: group?.trackedAvailabilityPlayerCount ?? 0,
      availabilityCoverage:
        rosterPlayerCount > 0
          ? ratioOrNull(group?.trackedAvailabilityPlayerCount ?? 0, rosterPlayerCount)
          : null,
      modeledImpactCount: group?.modeledImpactCount ?? 0,
      statusCounts: group?.statusCounts ?? {},
      state:
        rosterPlayerCount > 0 &&
        (group?.trackedAvailabilityPlayerCount ?? 0) > 0
          ? "OBSERVED"
          : "UNAVAILABLE",
    },
    players: group?.players ?? [],
    readiness: deriveReadiness(group, missingEvidence),
    completeness: group?.completeness ?? null,
    missingEvidence,
    provenance: {
      sourceContract: rosterState?.contract ?? null,
      sourceContractVersion: rosterState?.contractVersion ?? null,
      source: rosterState?.source ?? null,
      sourcePositionGroup: normalizedPosition,
      interpretation:
        "STRUCTURAL_POSITION_GROUP_INTELLIGENCE_ONLY_NO_NUMERIC_STRENGTH",
    },
  });
}

export function getCanonicalTeamPositionGroupIntelligence({
  teamAbbreviation = null,
  rosterState = null,
} = {}) {
  return Object.freeze(
    Object.fromEntries(
      NFL_TEAM_POSITION_GROUPS.map((position) => [
        position,
        getCanonicalPositionGroupIntelligence({
          teamAbbreviation,
          position,
          rosterState,
        }),
      ]),
    ),
  );
}

export default {
  getCanonicalPositionGroupIntelligence,
  getCanonicalTeamPositionGroupIntelligence,
};
