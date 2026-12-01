import rosterRows from "../../../data/footballIntelligence/nfl/rosters/sources/generatedNFLVerseRosterSource.json" with { type: "json" };
import { createLazyRuntimeJson } from "../../../data/runtime/lazyRuntimeJson.js";
// Loaded on demand (not read by the Draft Room during normal play); see lazyRuntimeJson.js.
const usageProjectionData = createLazyRuntimeJson({
  load: () => import("../../../data/runtime/P28RuntimePlayerUsageSeasonProjection.json"),
  relativePath: "../../../data/runtime/P28RuntimePlayerUsageSeasonProjection.json",
  baseUrl: import.meta.url,
  empty: { profiles: {} },
});
const usageProjection = () => usageProjectionData.get();
export const loadUsageProjection = usageProjectionData.load;

import { evaluateCanonicalNFLPlayer } from "../../playerEvaluation/nfl/CanonicalNFLPlayerEvaluationService.js";
import { resolveCanonicalPlayerCaliber } from "../../playerEvaluation/caliber/CanonicalPlayerCaliberService.js";
import { PLAYER_CALIBER_SUBJECT_KINDS } from "../../playerEvaluation/caliber/CanonicalPlayerCaliberContract.js";
import { TEAM_DEPENDENCY_LEVELS } from "../contracts/PlayerAvailabilityImpactContextContract.js";
import { resolveNFLPlayerAvailabilityImpactContext } from "../context/NFLPlayerAvailabilityImpactContextResolver.js";
import {
  NFL_TEAM_DEPENDENCY_STATES,
} from "../../teamIntelligence/dependency/NFLTeamDependencyEvidenceContract.js";
import {
  resolveNFLPlayerTeamDependencyEvidence,
} from "../../teamIntelligence/dependency/NFLPlayerTeamDependencyIntelligence.js";

export const NFL_PLAYER_IMPACT_INPUT_INTEGRATION_VERSION =
  "FIE-NFL-PLAYER-IMPACT-INPUT-INTEGRATION-1.1.0";

const normalizeName = (value = "") =>
  String(value)
    .toLowerCase()
    .replaceAll(".", "")
    .replaceAll("'", "")
    .replaceAll("-", " ")
    .replace(/\s+/g, " ")
    .trim();

const upper = (value) =>
  typeof value === "string" && value.trim()
    ? value.trim().toUpperCase()
    : null;

function toEvaluationPlayer(row) {
  if (!row) return null;
  return {
    id: row.player_id || null,
    playerId: row.player_id || null,
    name: row.player_name || null,
    playerName: row.player_name || null,
    position: row.position || null,
    team: row.team || null,
    years_exp: row.years_exp ?? null,
    status: row.status || null,
    identity: {
      playerId: row.player_id || null,
      playerName: row.player_name || null,
      position: row.position || null,
      team: row.team || null,
      experience: row.years_exp ?? null,
    },
    roster: {
      status: row.status || null,
      experience: row.years_exp ?? null,
    },
  };
}

function findRosterRow({ playerName, team }) {
  const name = normalizeName(playerName);
  const code = upper(team);
  return rosterRows.find((row) =>
    normalizeName(row?.player_name) === name &&
    upper(row?.team) === code
  ) || null;
}

function resolveCaliber({ playerName, team }) {
  const row = findRosterRow({ playerName, team });
  if (!row) return { rosterRow: null, evaluation: null, caliber: null };
  const player = toEvaluationPlayer(row);
  const evaluation = evaluateCanonicalNFLPlayer(player);
  const caliber = resolveCanonicalPlayerCaliber({
    subjectKind: PLAYER_CALIBER_SUBJECT_KINDS.NFL_PLAYER,
    player,
    nflEvaluation: evaluation,
  });
  return { rosterRow: row, evaluation, caliber };
}

function usageForPlayer({ playerName, team, season }) {
  const name = normalizeName(playerName);
  const code = upper(team);
  const eligible = Object.values(usageProjection().profiles || {}).filter((profile) =>
    profile.normalizedName === name &&
    upper(profile.team) === code &&
    Number.isInteger(Number(profile.season)) &&
    Number(profile.season) <= Number(season)
  );
  if (!eligible.length) return null;
  const latestSeason = Math.max(...eligible.map((profile) => Number(profile.season)));
  const profile = eligible.find((candidate) => Number(candidate.season) === latestSeason);
  return {
    contract: "NFLPlayerUsageEvidence",
    version: "FIE-NFL-PLAYER-USAGE-EVIDENCE-1.0.0",
    season: latestSeason,
    gamesTracked: profile.gamesTracked,
    usage: {
      offenseSnapPct: profile.offenseSnapPct,
      defenseSnapPct: profile.defenseSnapPct,
      specialTeamsSnapPct: profile.specialTeamsSnapPct,
    },
    provenance: {
      source: "generatedNFLVerseSnapCountsSource",
      basis: "MOST_RECENT_AVAILABLE_SEASON_AVERAGE",
      targetSeason: Number(season),
    },
  };
}

function dependencyLevel(evidence) {
  const value = evidence?.dependency || NFL_TEAM_DEPENDENCY_STATES.UNKNOWN;
  return TEAM_DEPENDENCY_LEVELS[value] || TEAM_DEPENDENCY_LEVELS.UNKNOWN;
}

export function resolveNFLPlayerImpactIntegratedInputs({
  canonicalAvailabilityPlayer,
  canonicalAvailabilityRoster = [],
  season,
  week,
  team,
  teamDependencyEvidence = null,
} = {}) {
  const playerName = canonicalAvailabilityPlayer?.player?.playerName || null;

  const preliminary = resolveNFLPlayerAvailabilityImpactContext({
    canonicalAvailabilityPlayer,
    canonicalAvailabilityRoster,
  });

  const replacementPlayerName =
    preliminary?.replacement?.playerName || null;

  const affected = resolveCaliber({ playerName, team });
  const replacementResolved = replacementPlayerName
    ? resolveCaliber({ playerName: replacementPlayerName, team })
    : { rosterRow: null, evaluation: null, caliber: null };

  const usage = usageForPlayer({ playerName, team, season });

  const dependency =
    teamDependencyEvidence ||
    resolveNFLPlayerTeamDependencyEvidence({
      targetSeason: season,
      week,
      team,
      playerId:
        affected?.caliber?.playerId ||
        affected?.rosterRow?.player_id ||
        null,
      playerName,
      position:
        canonicalAvailabilityPlayer?.role?.depthPosition ||
        canonicalAvailabilityPlayer?.player?.position ||
        affected?.rosterRow?.position ||
        null,
      usageEvidence: usage,
    });

  const contextResolution = resolveNFLPlayerAvailabilityImpactContext({
    canonicalAvailabilityPlayer,
    canonicalAvailabilityRoster,
    canonicalCaliber: affected.caliber,
    replacementCaliber: replacementResolved.caliber,
    roleEvidence: usage,
    teamDependency: dependencyLevel(dependency),
  });

  return {
    contract: "NFLPlayerImpactIntegratedInputs",
    version: NFL_PLAYER_IMPACT_INPUT_INTEGRATION_VERSION,
    player: {
      playerId: canonicalAvailabilityPlayer?.player?.playerId || null,
      playerName,
      team: upper(team),
    },
    canonicalCaliber: affected.caliber,
    replacement: contextResolution?.replacement || null,
    replacementCaliber: replacementResolved.caliber,
    usageEvidence: usage,
    teamDependencyEvidence: dependency,
    contextResolution,
    readiness: contextResolution?.readiness || "UNAVAILABLE",
    missingDimensions: contextResolution?.missingDimensions || [],
    safeguards: {
      caliberInvented: false,
      usageInvented: false,
      teamDependencyInvented: false,
      directImpactScoringInvoked: false,
      predictionScoringInvoked: false,
    },
  };
}

export default {
  NFL_PLAYER_IMPACT_INPUT_INTEGRATION_VERSION,
  resolveNFLPlayerImpactIntegratedInputs,
};
