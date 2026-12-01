import {
  createNFLTeamIntelligenceInput,
} from "./NFLTeamIntelligenceInputProjection.js";

import {
  createNFLTeamIntelligenceResult,
  NFL_TEAM_INTELLIGENCE_MODEL_VERSION,
  NFL_TEAM_INTELLIGENCE_STATES,
} from "./NFLTeamIntelligenceResultContract.js";

function rosterEvidence(input) {
  const coverage = input?.roster?.coverage;

  if (!coverage?.available) return null;

  return {
    type: "NFL_ROSTER_COVERAGE",
    playerCount: coverage.playerCount,
    coveredPositionCount: coverage.coveredPositionCount,
    expectedPositionCount: coverage.expectedPositionCount,
    coveragePercent: coverage.coveragePercent,
  };
}

function teamContextEvidence(input) {
  if (!input?.teamContext) return null;

  return {
    type: "TEAM_CONTEXT",
    competitiveWindow: input.teamContext.competitiveWindow || null,
    teamDirection: input.teamContext.teamDirection || null,
    rosterStrengths: input.teamContext.rosterStrengths || [],
    rosterWeaknesses: input.teamContext.rosterWeaknesses || [],
    urgentNeeds: input.teamContext.urgentNeeds || [],
  };
}

function performanceEvidence(input) {
  const performance = input?.performance;
  if (!performance?.available) return null;

  return {
    type: "NFL_TEAM_PERFORMANCE",
    season: performance.season,
    throughWeek: performance.throughWeek,
    sample: performance.sample,
    offense: performance.offense,
    defense: performance.defense,
    specialTeams: performance.specialTeams,
    strengthOfSchedule: performance.strengthOfSchedule,
    opponentAdjustedRating: performance.opponentAdjustedRating,
    recentForm: performance.recentForm,
    confidence: performance.confidence,
    confidenceKnown: performance.confidenceKnown,
    evidenceLevel: performance.evidenceLevel,
    freshness: performance.freshness,
    provenance: performance.provenance,
  };
}

function availabilityEvidence(input) {
  const availability = input?.availability;
  if (!availability?.available) return null;
  return {
    type: "NFL_PLAYER_AVAILABILITY_IMPACT",
    playerCount: availability.playerCount,
    quarterbackState: availability.quarterbackState,
    statusCounts: availability.statusCounts,
    modeledImpactCount: availability.modeledImpactCount,
    unmodeledImpactCount: availability.unmodeledImpactCount,
    players: availability.players,
    freshness: availability.freshness,
    provenance: availability.provenance,
    sourceRefs: availability.sourceRefs,
  };
}

function teamProfileEvidence(input) {
  if (!input?.teamProfile?.available) return null;
  return {
    type: "NFL_TEAM_PROFILE",
    contract: input.teamProfile.contract,
    contractVersion: input.teamProfile.contractVersion,
    rosterState: input.teamProfile.rosterState,
    units: input.teamProfile.units,
    positionGroups: input.teamProfile.positionGroups,
    scoring: input.teamProfile.scoring,
  };
}

function currentOrganizationalContextEvidence(input) {
  const context = input?.currentContext;
  if (!context?.team || context?.evidenceStatus !== "AVAILABLE") return null;
  return {
    type: "NFL_CURRENT_ORGANIZATIONAL_CONTEXT",
    team: context.team,
    season: context.season,
    asOf: context.asOf,
    identity: context.identity,
    organization: context.organization,
    coaching: context.coaching,
    scheme: context.scheme,
    provenance: context.provenance,
  };
}

function determineState(input) {
  if (!input?.teamAbbreviation) {
    return NFL_TEAM_INTELLIGENCE_STATES.UNAVAILABLE;
  }

  if (!input.available) {
    return NFL_TEAM_INTELLIGENCE_STATES.UNKNOWN;
  }

  return input.missingEvidence.length > 0
    ? NFL_TEAM_INTELLIGENCE_STATES.PARTIAL
    : NFL_TEAM_INTELLIGENCE_STATES.AVAILABLE;
}

function calculateEvidenceCompleteness(input) {
  const checks = [
    Boolean(input?.identity?.name),
    Boolean(input?.roster?.coverage?.available),
    Boolean(input?.teamContext),
    typeof input?.performance?.offense?.epaPerPlay === "number",
    typeof input?.performance?.defense?.epaPerPlay === "number",
    typeof input?.performance?.offense?.successRate === "number",
    typeof input?.performance?.defense?.successRate === "number",
    typeof input?.performance?.opponentAdjustedRating === "number",
    Boolean(input?.availability?.quarterbackState),
    Array.isArray(input?.availability?.playerImpact) &&
      input.availability.playerImpact.length > 0,
    input?.currentContext?.identity?.evidenceStatus === "AVAILABLE",
    input?.currentContext?.organization?.evidenceStatus === "AVAILABLE",
    input?.currentContext?.coaching?.status === "AVAILABLE",
    Boolean(input?.currentContext?.scheme?.offense && input?.currentContext?.scheme?.defense),
  ];

  return checks.filter(Boolean).length / checks.length;
}

export function getNFLTeamIntelligenceResult(team, options = {}) {
  const input = createNFLTeamIntelligenceInput(team, options);

  const evidence = [
    rosterEvidence(input),
    teamContextEvidence(input),
    performanceEvidence(input),
    availabilityEvidence(input),
    teamProfileEvidence(input),
    currentOrganizationalContextEvidence(input),
  ].filter(Boolean);

  const completeness = calculateEvidenceCompleteness(input);
  const state = determineState(input);
  const contextualFactors = [];

  if (input?.roster?.coverage?.available) {
    contextualFactors.push(
      `NFL roster coverage is available for ${input.teamAbbreviation}.`
    );
  }

  if (input?.teamContext) {
    contextualFactors.push(
      "Draft-oriented team context is available as contextual evidence but is not promoted to a canonical team-strength score."
    );
  }

  if (input?.performance?.available) {
    contextualFactors.push(
      "Governed NFL team-performance evidence is connected and available to downstream scoring models."
    );
  }

  if (input?.teamProfile?.available) {
    contextualFactors.push(
      "Canonical roster-state, position-group, and unit synthesis is available; team-strength scoring remains unmodeled."
    );
  }

  if (input?.currentContext?.evidenceStatus === "AVAILABLE") {
    contextualFactors.push(
      "Current canonical identity, organization, coaching, and scheme intelligence is connected to this team evaluation.",
    );
  }

  if (input?.availability?.available) {
    contextualFactors.push(
      `Canonical player availability evidence is connected for ${input.availability.playerCount} player(s); team-strength scoring remains unmodeled.`
    );
  }

  if (
    input?.missingEvidence?.includes(
      "availability.quarterbackState"
    )
  ) {
    contextualFactors.push(
      "Canonical quarterback availability/impact intelligence has not yet been established."
    );
  }

  return createNFLTeamIntelligenceResult({
    teamAbbreviation: input.teamAbbreviation || "UNKNOWN",
    state,

    // Sprint 2 establishes governed performance evidence, not the
    // predictive scoring model. Raw evidence must not be silently
    // converted into canonical team-strength scores.
    overallStrength: null,

    components: {
      offense: null,
      defense: null,
      specialTeams: null,
      roster: null,
      quarterback: null,
      availability: null,
      recentForm: null,
      opponentAdjusted: null,
    },

    teamProfile: input.teamProfile || null,

    confidence: null,
    confidenceKnown: false,
    evidenceCompleteness: completeness,

    summary:
      state === NFL_TEAM_INTELLIGENCE_STATES.UNAVAILABLE
        ? "NFL Team Intelligence cannot resolve a team identifier."
        : input?.performance?.available
          ? `NFL Team Intelligence performance evidence is available for ${input.teamAbbreviation}; canonical team-strength scoring remains intentionally unmodeled until a governed scoring model is authorized.`
          : `NFL Team Intelligence foundation is available for ${input.teamAbbreviation}, but governed team-performance evidence has not been supplied to the service boundary.`,

    explanation: {
      positiveFactors: [],
      limitingFactors: [
        "No approved canonical NFL team-strength scoring model is active.",
        ...(input?.availability?.available
          ? []
          : ["No canonical quarterback/player availability impact provider is active."]),
      ],
      contextualFactors,
    },

    evidence,
    missingEvidence: input.missingEvidence,
    sources: input.sources,

    evaluatedAt: null,
    modelVersion: NFL_TEAM_INTELLIGENCE_MODEL_VERSION,
    inputVersion: input.version,
  });
}

export default {
  getNFLTeamIntelligenceResult,
};
