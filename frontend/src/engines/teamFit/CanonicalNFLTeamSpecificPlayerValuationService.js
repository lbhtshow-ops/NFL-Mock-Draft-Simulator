import {
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS,
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS,
  createCanonicalNFLTeamSpecificPlayerValuationResult,
} from "./CanonicalNFLTeamSpecificPlayerValuationContract.js";
import {
  CANONICAL_NFL_TEAM_FIT_CONTRACT,
  CANONICAL_NFL_TEAM_FIT_READINESS,
} from "./CanonicalNFLTeamFitContract.js";

const finite = (value) => typeof value === "number" && Number.isFinite(value);

function normalizeTeam(value) {
  return typeof value === "string" && value.trim()
    ? value.trim().toUpperCase()
    : null;
}

function readTeam(value) {
  return normalizeTeam(
    value?.teamAbbreviation ??
      value?.team?.abbreviation ??
      value?.team?.abbr ??
      value?.team,
  );
}

function readPlayerId(value) {
  return value?.playerId ?? value?.playerRef ?? value?.player?.playerId ?? value?.player?.id ?? null;
}

function canonicalPlayerQualityReady(playerQuality) {
  if (!playerQuality || typeof playerQuality !== "object") return false;
  if (playerQuality.available === true) return true;
  if (playerQuality.supported === true && playerQuality.readiness === "AVAILABLE") return true;
  if (playerQuality.readiness === "AVAILABLE") return true;
  return finite(playerQuality.overallGrade) || finite(playerQuality.score);
}

function canonicalTeamFitReady(teamFit, teamAbbreviation) {
  if (!teamFit || typeof teamFit !== "object") return false;
  if (teamFit.contract !== CANONICAL_NFL_TEAM_FIT_CONTRACT) return false;
  if (teamFit.supported !== true) return false;
  if (teamFit.readiness !== CANONICAL_NFL_TEAM_FIT_READINESS.AVAILABLE) return false;
  const fitTeam = readTeam(teamFit);
  return !fitTeam || fitTeam === teamAbbreviation;
}

function teamFitDimension(teamFit, key) {
  return teamFit?.dimensions?.[key] ?? null;
}

export function evaluateCanonicalNFLTeamSpecificPlayerValuation(input = {}) {
  const teamFit = input.teamFit ?? null;
  const playerQuality = input.playerQuality ?? teamFit?.inputs?.playerQuality ?? null;

  const teamAbbreviation = normalizeTeam(
    input.teamAbbreviation ?? readTeam(teamFit),
  );

  const playerRef = input.playerRef ?? teamFit?.playerRef ?? input.playerId ?? null;
  const playerId = input.playerId ?? teamFit?.playerId ?? readPlayerId(playerQuality);
  const position = input.position ?? teamFit?.position ?? input.player?.position ?? null;

  const playerIdentityReady = Boolean(playerRef || playerId);
  const playerQualityReady = canonicalPlayerQualityReady(playerQuality);
  const teamFitReady = Boolean(teamAbbreviation) && canonicalTeamFitReady(teamFit, teamAbbreviation);

  const mismatches = [];
  const fitTeam = readTeam(teamFit);
  if (teamAbbreviation && fitTeam && fitTeam !== teamAbbreviation) {
    mismatches.push(`TEAM_FIT:${fitTeam}`);
  }

  const fitPlayerId = readPlayerId(teamFit);
  if (playerId && fitPlayerId && String(playerId) !== String(fitPlayerId)) {
    mismatches.push(`TEAM_FIT_PLAYER:${fitPlayerId}`);
  }

  const supported =
    playerIdentityReady &&
    Boolean(teamAbbreviation) &&
    Boolean(teamFit) &&
    mismatches.length === 0;

  const valuationReady = supported && playerQualityReady && teamFitReady;

  const readiness = !supported
    ? CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.UNAVAILABLE
    : valuationReady
      ? CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.AVAILABLE
      : CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.PARTIAL;

  const classification = valuationReady
    ? CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.EVIDENCE_BACKED_CANDIDATE
    : CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.UNRESOLVED;

  const missingEvidence = [];
  if (!playerIdentityReady) missingEvidence.push("CANONICAL_PLAYER_IDENTITY_REQUIRED");
  if (!teamAbbreviation) missingEvidence.push("CANONICAL_TEAM_IDENTITY_REQUIRED");
  if (!playerQualityReady) missingEvidence.push("CANONICAL_PLAYER_QUALITY_REQUIRED");
  if (!teamFit) missingEvidence.push("CANONICAL_TEAM_FIT_REQUIRED");
  else if (!teamFitReady) missingEvidence.push("CANONICAL_TEAM_FIT_AVAILABLE_REQUIRED");
  mismatches.forEach((value) => missingEvidence.push(`CONTEXT_MISMATCH:${value}`));

  return createCanonicalNFLTeamSpecificPlayerValuationResult({
    playerRef,
    playerId,
    position,
    teamAbbreviation,
    season: Number.isInteger(input.season) ? input.season : teamFit?.season,
    asOf: input.asOf ?? teamFit?.asOf ?? null,
    supported,
    readiness,
    playerQuality,
    teamFit,
    valuation: { classification },
    context: {
      playerQualityReady,
      teamFitReady,
      schemeRoleCompatibility: teamFitDimension(teamFit, "schemeRoleCompatibility"),
      rosterOpportunity: teamFitDimension(teamFit, "rosterOpportunity"),
      positionalNeedAlignment: teamFitDimension(teamFit, "positionalNeedAlignment"),
      developmentEnvironment: teamFitDimension(teamFit, "developmentEnvironment"),
      competitiveWindowAlignment: teamFitDimension(teamFit, "competitiveWindowAlignment"),
      organizationalContext: teamFitDimension(teamFit, "organizationalContext"),
    },
    missingEvidence,
    provenance: {
      playerQualityContract: playerQuality?.contract ?? null,
      teamFitContract: teamFit?.contract ?? null,
      teamFitContractVersion: teamFit?.contractVersion ?? null,
      teamFitDimensionsProjectedReadOnly: true,
      legacyTeamFitEngineConsumed: false,
      legacyTeamNeedsConsumed: false,
      legacyDraftBoardConsumed: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
    },
  });
}

export default {
  evaluateCanonicalNFLTeamSpecificPlayerValuation,
};
