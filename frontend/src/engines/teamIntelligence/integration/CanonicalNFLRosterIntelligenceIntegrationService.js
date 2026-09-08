import {
  createNFLTeamIntelligenceInput,
} from "../NFLTeamIntelligenceInputProjection.js";

import {
  evaluateNFLTeamContext,
} from "../context/NFLTeamContextIntelligenceService.js";

import {
  buildNFLRosterIntelligence,
} from "../../NFLRosterIntelligenceEngine.js";

import {
  NFL_TEAM_POSITION_GROUPS,
} from "../roster/NFLTeamRosterStateContract.js";

import {
  getCanonicalPositionGroupIntelligence,
} from "../roster/CanonicalPositionGroupIntelligenceService.js";

import {
  evaluateCanonicalPositionGroupStrengthMethodology,
} from "../strength/CanonicalPositionGroupStrengthMethodologyService.js";

import {
  evaluateCanonicalDynamicTeamNeeds,
} from "../needs/CanonicalDynamicTeamNeedsService.js";

import {
  projectCanonicalRosterPlanningEvidence,
} from "../planning/CanonicalRosterPlanningEvidenceService.js";

import {
  evaluateCanonicalCompetitiveWindowPriority,
} from "../planning/CanonicalCompetitiveWindowPriorityService.js";

import {
  CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS,
  createCanonicalNFLRosterIntelligenceIntegrationResult,
} from "./CanonicalNFLRosterIntelligenceIntegrationContract.js";

function normalizeTeam(team) {
  if (typeof team === "string" && team.trim()) {
    return team.trim().toUpperCase();
  }

  if (team && typeof team === "object") {
    const value =
      team.abbreviation ||
      team.teamAbbreviation ||
      team.team ||
      team.code ||
      team.id;

    if (typeof value === "string" && value.trim()) {
      return value.trim().toUpperCase();
    }
  }

  return null;
}

function resolvePositionEvidence(source, teamAbbreviation, position) {
  if (typeof source === "function") {
    return source({ teamAbbreviation, position }) ?? null;
  }

  if (source && typeof source === "object") {
    return source[position] ?? null;
  }

  return null;
}

function positionReadiness({
  positionGroupIntelligence,
  dynamicNeeds,
  planning,
}) {
  const states = [
    positionGroupIntelligence?.readiness,
    dynamicNeeds?.readiness,
    planning?.readiness,
  ];

  if (states.every((state) => state === "AVAILABLE")) {
    return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.AVAILABLE;
  }

  if (states.every((state) => state === "UNAVAILABLE")) {
    return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE;
  }

  return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.PARTIAL;
}

function integrationReadiness(positionResults) {
  const values = Object.values(positionResults);

  if (!values.length) {
    return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE;
  }

  if (
    values.every(
      (value) =>
        value.readiness ===
        CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE,
    )
  ) {
    return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE;
  }

  if (
    values.every(
      (value) =>
        value.readiness ===
        CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.AVAILABLE,
    )
  ) {
    return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.AVAILABLE;
  }

  return CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.PARTIAL;
}

function contextSupportsTeam(teamContext, teamAbbreviation) {
  return Boolean(
    teamContext &&
      teamContext.team === teamAbbreviation &&
      teamContext.identity?.resolver?.resolved === true &&
      teamContext.organization?.resolver?.resolved === true,
  );
}

export function evaluateCanonicalNFLRosterIntelligenceIntegration({
  team = null,
  season = 2026,
  asOf = null,
  throughWeek = null,
  performanceProvider = undefined,
  availabilityProvider = undefined,
  replacementEvidence = null,
  futureNeedEvidence = null,
  competitiveWindowEvidence = null,
  transitionalContext = null,
  asOfYear = null,
} = {}) {
  const teamAbbreviation = normalizeTeam(team);

  if (!teamAbbreviation) {
    return createCanonicalNFLRosterIntelligenceIntegrationResult({
      teamAbbreviation: null,
      supported: false,
      readiness: CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE,
      positions: {},
      coverage: {
        supportedPositionCount: NFL_TEAM_POSITION_GROUPS.length,
        evaluatedPositionCount: 0,
        availablePositionCount: 0,
        partialPositionCount: 0,
        unavailablePositionCount: NFL_TEAM_POSITION_GROUPS.length,
      },
      missingEvidence: ["TEAM_ABBREVIATION_REQUIRED"],
    });
  }

  const teamContext = evaluateNFLTeamContext({
    team: teamAbbreviation,
    season,
    asOf,
  });

  if (!contextSupportsTeam(teamContext, teamAbbreviation)) {
    return createCanonicalNFLRosterIntelligenceIntegrationResult({
      teamAbbreviation,
      supported: false,
      readiness: CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE,
      teamContext,
      positions: {},
      coverage: {
        supportedPositionCount: NFL_TEAM_POSITION_GROUPS.length,
        evaluatedPositionCount: 0,
        availablePositionCount: 0,
        partialPositionCount: 0,
        unavailablePositionCount: NFL_TEAM_POSITION_GROUPS.length,
      },
      missingEvidence: ["CANONICAL_NFL_TEAM_CONTEXT_REQUIRED"],
      provenance: {
        teamContextVersion: teamContext?.contextVersion ?? null,
        teamContextEvidenceStatus: teamContext?.evidenceStatus ?? null,
        teamContextProvenance: teamContext?.provenance ?? null,
      },
    });
  }

  const inputOptions = { season, throughWeek };

  if (performanceProvider !== undefined) {
    inputOptions.performanceProvider = performanceProvider;
  }

  if (availabilityProvider !== undefined) {
    inputOptions.availabilityProvider = availabilityProvider;
  }

  const input = createNFLTeamIntelligenceInput(teamAbbreviation, inputOptions);
  const rosterState = input?.rosterState ?? null;
  const rosterIntelligence = buildNFLRosterIntelligence(teamAbbreviation);
  const rawRoster = Array.isArray(rosterIntelligence?.roster)
    ? rosterIntelligence.roster
    : [];

  const positions = {};

  for (const position of NFL_TEAM_POSITION_GROUPS) {
    const positionGroupIntelligence =
      getCanonicalPositionGroupIntelligence({
        teamAbbreviation,
        position,
        rosterState,
      });

    const positionReplacementEvidence = resolvePositionEvidence(
      replacementEvidence,
      teamAbbreviation,
      position,
    );

    const strengthMethodology =
      evaluateCanonicalPositionGroupStrengthMethodology({
        positionGroupIntelligence,
        replacementEvidence: positionReplacementEvidence,
      });

    const positionFutureNeedEvidence = resolvePositionEvidence(
      futureNeedEvidence,
      teamAbbreviation,
      position,
    );

    const dynamicNeeds = evaluateCanonicalDynamicTeamNeeds({
      positionGroupIntelligence,
      positionGroupStrengthMethodology: strengthMethodology,
      futureEvidence: positionFutureNeedEvidence,
      transitionalContext,
    });

    const rosterPlanning = projectCanonicalRosterPlanningEvidence({
      teamAbbreviation,
      position,
      roster: rawRoster,
    });

    const planning = evaluateCanonicalCompetitiveWindowPriority({
      teamAbbreviation,
      position,
      rosterPlanning,
      dynamicNeeds,
      competitiveWindowEvidence,
      transitionalContext,
      asOfYear,
    });

    positions[position] = Object.freeze({
      position,
      readiness: positionReadiness({
        positionGroupIntelligence,
        dynamicNeeds,
        planning,
      }),
      positionGroupIntelligence,
      strengthMethodology,
      dynamicNeeds,
      rosterPlanning,
      planning,
    });
  }

  const values = Object.values(positions);

  const missingEvidence = Array.from(
    new Set(
      values.flatMap((value) => [
        ...(value.positionGroupIntelligence?.missingEvidence || []),
        ...(value.strengthMethodology?.missingEvidence || []),
        ...(value.dynamicNeeds?.missingEvidence || []),
        ...(value.rosterPlanning?.missingEvidence || []),
        ...(value.planning?.missingEvidence || []),
      ]),
    ),
  );

  return createCanonicalNFLRosterIntelligenceIntegrationResult({
    teamAbbreviation,
    supported: true,
    readiness: integrationReadiness(positions),
    teamContext,
    rosterState,
    positions,
    coverage: {
      supportedPositionCount: NFL_TEAM_POSITION_GROUPS.length,
      evaluatedPositionCount: values.length,
      availablePositionCount: values.filter(
        (value) =>
          value.readiness ===
          CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.AVAILABLE,
      ).length,
      partialPositionCount: values.filter(
        (value) =>
          value.readiness ===
          CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.PARTIAL,
      ).length,
      unavailablePositionCount: values.filter(
        (value) =>
          value.readiness ===
          CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE,
      ).length,
    },
    missingEvidence,
    provenance: {
      teamContextVersion: teamContext?.contextVersion ?? null,
      teamContextEvidenceStatus: teamContext?.evidenceStatus ?? null,
      teamContextProvenance: teamContext?.provenance ?? null,
      inputContract: input?.contract ?? null,
      inputVersion: input?.version ?? null,
      rosterStateContract: rosterState?.contract ?? null,
      rosterStateContractVersion: rosterState?.contractVersion ?? null,
      rawRosterSource:
        rosterIntelligence?.metadata?.source || "LBHT NFL Roster Intelligence",
    },
  });
}

export default {
  evaluateCanonicalNFLRosterIntelligenceIntegration,
};
