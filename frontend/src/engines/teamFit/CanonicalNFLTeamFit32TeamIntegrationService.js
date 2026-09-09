import {
  evaluateCanonicalNFLRosterIntelligenceIntegration,
} from "../teamIntelligence/integration/CanonicalNFLRosterIntelligenceIntegrationService.js";
import {
  evaluateCanonicalNFLOrganizationalIntelligenceIntegration,
} from "../teamIntelligence/organizational/CanonicalNFLOrganizationalIntelligenceIntegrationService.js";
import {
  evaluateCanonicalNFLTeamFit,
} from "./CanonicalNFLTeamFitService.js";
import {
  evaluateCanonicalNFLTeamSpecificPlayerValuation,
} from "./CanonicalNFLTeamSpecificPlayerValuationService.js";
import {
  composeCanonicalNFLTeamBoard,
} from "../teamBoard/CanonicalNFLTeamBoardService.js";
import {
  CANONICAL_NFL_TEAM_CODES,
  createCanonicalNFLTeamFit32TeamIntegrationResult,
} from "./CanonicalNFLTeamFit32TeamIntegrationContract.js";

function resolveProvider(provider, context) {
  if (typeof provider === "function") return provider(context) ?? null;
  if (!provider || typeof provider !== "object") return null;

  const playerKey = context.playerRef ?? context.playerId ?? null;
  const teamValue = provider[context.teamAbbreviation];

  if (teamValue && typeof teamValue === "object" && playerKey) {
    return teamValue[playerKey] ?? teamValue.default ?? null;
  }

  if (playerKey && provider[playerKey] !== undefined) return provider[playerKey];
  return teamValue ?? provider.default ?? null;
}

function normalizeCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") return null;
  const playerRef = candidate.playerRef ?? candidate.playerId ?? candidate.id ?? null;
  const playerId = candidate.playerId ?? candidate.id ?? null;
  const position = candidate.position ?? null;
  if (!playerRef && !playerId) return null;
  return Object.freeze({ ...candidate, playerRef, playerId, position });
}

function teamReadiness({ rosterIntelligence, organizationalIntelligence, board }) {
  if (
    rosterIntelligence?.supported !== true ||
    organizationalIntelligence?.supported !== true
  ) {
    return "UNAVAILABLE";
  }

  if (board?.readiness === "AVAILABLE") return "AVAILABLE";
  return "PARTIAL";
}

export function evaluateCanonicalNFLTeamFit32TeamIntegration({
  season = 2026,
  asOf = null,
  throughWeek = null,
  asOfYear = null,
  candidates = [],
  playerQualityProvider = null,
  schemeFitProvider = null,
  executiveProfileProvider = null,
  coachProfileProvider = null,
  relationshipProvider = null,
} = {}) {
  const normalizedCandidates = candidates.map(normalizeCandidate).filter(Boolean);
  const teams = {};

  for (const teamAbbreviation of CANONICAL_NFL_TEAM_CODES) {
    const rosterIntelligence = evaluateCanonicalNFLRosterIntelligenceIntegration({
      team: teamAbbreviation,
      season,
      asOf,
      throughWeek,
      asOfYear,
    });

    const organizationalIntelligence =
      evaluateCanonicalNFLOrganizationalIntelligenceIntegration({
        team: teamAbbreviation,
        season,
        asOf,
        executiveProfileProvider,
        coachProfileProvider,
        relationshipProvider,
      });

    const teamContext =
      rosterIntelligence?.teamContext ??
      organizationalIntelligence?.teamContext ??
      null;

    const valuations = normalizedCandidates.map((candidate) => {
      const positionContext =
        candidate.position && rosterIntelligence?.positions
          ? rosterIntelligence.positions[candidate.position] ?? null
          : null;

      const providerContext = {
        teamAbbreviation,
        season,
        asOf,
        candidate,
        playerRef: candidate.playerRef,
        playerId: candidate.playerId,
        position: candidate.position,
      };

      const playerQuality =
        candidate.playerQuality ??
        resolveProvider(playerQualityProvider, providerContext);

      const schemeFit =
        candidate.schemeFit ??
        resolveProvider(schemeFitProvider, providerContext);

      const teamFit = evaluateCanonicalNFLTeamFit({
        playerRef: candidate.playerRef,
        playerId: candidate.playerId,
        player: candidate,
        position: candidate.position,
        teamAbbreviation,
        season,
        asOf,
        playerQuality,
        schemeFit,
        teamContext,
        rosterIntelligence,
        dynamicTeamNeed: positionContext?.dynamicNeeds ?? null,
        planningContext: positionContext?.planning ?? null,
        organizationalIntelligence,
      });

      return evaluateCanonicalNFLTeamSpecificPlayerValuation({
        playerRef: candidate.playerRef,
        playerId: candidate.playerId,
        player: candidate,
        position: candidate.position,
        teamAbbreviation,
        season,
        asOf,
        playerQuality,
        teamFit,
      });
    });

    const board = composeCanonicalNFLTeamBoard({
      teamAbbreviation,
      season,
      asOf,
      teamSpecificValuations: valuations,
    });

    const supported =
      rosterIntelligence?.supported === true &&
      organizationalIntelligence?.supported === true;

    teams[teamAbbreviation] = Object.freeze({
      teamAbbreviation,
      supported,
      readiness: teamReadiness({
        rosterIntelligence,
        organizationalIntelligence,
        board,
      }),
      teamContext,
      rosterIntelligence,
      organizationalIntelligence,
      valuations: Object.freeze(valuations),
      board,
      missingEvidence: Object.freeze([
        ...(rosterIntelligence?.missingEvidence || []),
        ...(organizationalIntelligence?.missingEvidence || []),
        ...(board?.missingEvidence || []),
      ]),
    });
  }

  const values = Object.values(teams);
  const supported = values.length === 32 && values.every((value) => value.supported);
  const readiness = !supported
    ? "UNAVAILABLE"
    : values.every((value) => value.readiness === "AVAILABLE")
      ? "AVAILABLE"
      : "PARTIAL";

  return createCanonicalNFLTeamFit32TeamIntegrationResult({
    season,
    asOf,
    supported,
    readiness,
    teams,
    missingEvidence:
      normalizedCandidates.length > 0
        ? []
        : ["CANONICAL_PLAYER_CANDIDATES_REQUIRED_FOR_TEAM_BOARD_COMPOSITION"],
  });
}

export default Object.freeze({
  evaluateCanonicalNFLTeamFit32TeamIntegration,
});
