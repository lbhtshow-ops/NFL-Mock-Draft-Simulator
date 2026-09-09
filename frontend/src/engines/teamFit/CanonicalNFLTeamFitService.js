import {
  CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS,
  CANONICAL_NFL_TEAM_FIT_READINESS,
  createCanonicalNFLTeamFitResult,
} from "./CanonicalNFLTeamFitContract.js";

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const array = (value) => (Array.isArray(value) ? value : []);

function normalizeTeam(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return normalized || null;
}

function readTeam(value) {
  return normalizeTeam(
    value?.teamAbbreviation ??
      value?.team ??
      value?.abbreviation ??
      value?.teamContext?.teamAbbreviation ??
      value?.teamContext?.abbreviation ??
      null,
  );
}

function canonicalPlayerQualityReady(playerQuality) {
  if (!playerQuality || typeof playerQuality !== "object") return false;
  if (playerQuality.available === true) return true;
  if (playerQuality.supported === true && playerQuality.readiness === "AVAILABLE") {
    return true;
  }
  if (playerQuality.readiness === "AVAILABLE") return true;
  return finite(playerQuality.overallGrade) || finite(playerQuality.score);
}

function schemeContextReady(schemeFit) {
  return Boolean(
    schemeFit &&
      schemeFit.domain === "schemeFit" &&
      schemeFit.available === true &&
      finite(schemeFit.score),
  );
}

function rosterContextReady(rosterIntelligence, teamAbbreviation) {
  if (!rosterIntelligence || typeof rosterIntelligence !== "object") return false;
  if (rosterIntelligence.supported !== true) return false;
  const rosterTeam = readTeam(rosterIntelligence);
  return !rosterTeam || rosterTeam === teamAbbreviation;
}

function needContextReady(dynamicTeamNeed, teamAbbreviation, position) {
  if (!dynamicTeamNeed || typeof dynamicTeamNeed !== "object") return false;
  const needTeam = readTeam(dynamicTeamNeed);
  if (needTeam && needTeam !== teamAbbreviation) return false;
  if (position && dynamicTeamNeed.position && dynamicTeamNeed.position !== position) {
    return false;
  }
  return dynamicTeamNeed.readiness !== "UNAVAILABLE";
}

function planningContextReady(planningContext) {
  if (!planningContext || typeof planningContext !== "object") return false;
  if (planningContext.readiness === "UNAVAILABLE") return false;
  return Boolean(
    planningContext.available === true ||
      planningContext.readiness === "AVAILABLE" ||
      planningContext.readiness === "PARTIAL" ||
      planningContext.state ||
      planningContext.currentWindow ||
      planningContext.window,
  );
}

function organizationalContextReady(organizationalIntelligence, teamAbbreviation) {
  if (!organizationalIntelligence || typeof organizationalIntelligence !== "object") {
    return false;
  }
  if (organizationalIntelligence.supported !== true) return false;
  const orgTeam = readTeam(organizationalIntelligence);
  return !orgTeam || orgTeam === teamAbbreviation;
}

function teamContextReady(teamContext, teamAbbreviation) {
  if (!teamContext || typeof teamContext !== "object") return false;
  const contextTeam = readTeam(teamContext);
  if (contextTeam && contextTeam !== teamAbbreviation) return false;
  return Boolean(
    teamContext.supported === true ||
      teamContext.available === true ||
      teamContext.evidenceStatus ||
      teamContext.identity ||
      teamContext.offensiveScheme ||
      teamContext.defensiveScheme,
  );
}

function dimension(readiness, sourceResult, rationale = [], evidence = []) {
  const available = readiness === CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS.AVAILABLE;
  return {
    readiness,
    available,
    sourceResult,
    rationale,
    evidence,
  };
}

function readyState(ready, partial = false) {
  if (ready) return CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS.AVAILABLE;
  if (partial) return CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS.PARTIAL;
  return CANONICAL_NFL_TEAM_FIT_DIMENSION_READINESS.UNAVAILABLE;
}

function collectTeamMismatches(teamAbbreviation, inputs = []) {
  return inputs
    .map(({ label, value }) => ({ label, team: readTeam(value) }))
    .filter(({ team }) => team && team !== teamAbbreviation)
    .map(({ label, team }) => `${label}:${team}`);
}

export function evaluateCanonicalNFLTeamFit(input = {}) {
  const teamAbbreviation = normalizeTeam(input.teamAbbreviation ?? readTeam(input.teamContext));
  const playerRef = input.playerRef ?? input.playerId ?? input.player?.playerRef ?? null;
  const playerId = input.playerId ?? input.player?.playerId ?? input.player?.id ?? null;
  const position = input.position ?? input.player?.position ?? input.dynamicTeamNeed?.position ?? null;

  const mismatches = teamAbbreviation
    ? collectTeamMismatches(teamAbbreviation, [
        { label: "teamContext", value: input.teamContext },
        { label: "rosterIntelligence", value: input.rosterIntelligence },
        { label: "dynamicTeamNeed", value: input.dynamicTeamNeed },
        { label: "organizationalIntelligence", value: input.organizationalIntelligence },
      ])
    : [];

  const playerIdentityReady = Boolean(playerRef || playerId);
  const playerQualityReady = canonicalPlayerQualityReady(input.playerQuality);
  const schemeReady = schemeContextReady(input.schemeFit);
  const teamReady = Boolean(teamAbbreviation) && teamContextReady(input.teamContext, teamAbbreviation);
  const rosterReady = Boolean(teamAbbreviation) && rosterContextReady(input.rosterIntelligence, teamAbbreviation);
  const needReady = Boolean(teamAbbreviation) && needContextReady(input.dynamicTeamNeed, teamAbbreviation, position);
  const planningReady = planningContextReady(input.planningContext);
  const orgReady = Boolean(teamAbbreviation) && organizationalContextReady(input.organizationalIntelligence, teamAbbreviation);

  const supported = playerIdentityReady && teamReady && mismatches.length === 0;

  const teamFitReady =
    supported &&
    playerQualityReady &&
    schemeReady &&
    rosterReady &&
    needReady &&
    planningReady &&
    orgReady;

  const readiness = !supported
    ? CANONICAL_NFL_TEAM_FIT_READINESS.UNAVAILABLE
    : teamFitReady
      ? CANONICAL_NFL_TEAM_FIT_READINESS.AVAILABLE
      : CANONICAL_NFL_TEAM_FIT_READINESS.PARTIAL;

  const missingEvidence = [];
  if (!playerIdentityReady) missingEvidence.push("CANONICAL_PLAYER_IDENTITY_REQUIRED");
  if (!playerQualityReady) missingEvidence.push("CANONICAL_PLAYER_QUALITY_REQUIRED");
  if (!schemeReady) missingEvidence.push("CANONICAL_SCHEME_CONTEXT_REQUIRED");
  if (!teamReady) missingEvidence.push("CANONICAL_TEAM_CONTEXT_REQUIRED");
  if (!rosterReady) missingEvidence.push("CANONICAL_ROSTER_CONTEXT_REQUIRED");
  if (!needReady) missingEvidence.push("CANONICAL_DYNAMIC_TEAM_NEED_CONTEXT_REQUIRED");
  if (!planningReady) missingEvidence.push("CANONICAL_COMPETITIVE_WINDOW_CONTEXT_REQUIRED");
  if (!orgReady) missingEvidence.push("CANONICAL_ORGANIZATIONAL_CONTEXT_REQUIRED");
  mismatches.forEach((value) => missingEvidence.push(`TEAM_CONTEXT_MISMATCH:${value}`));

  const schemeState = readyState(schemeReady, Boolean(input.schemeFit));
  const rosterState = readyState(rosterReady, Boolean(input.rosterIntelligence));
  const needState = readyState(needReady, Boolean(input.dynamicTeamNeed));
  const planningState = readyState(planningReady, Boolean(input.planningContext));
  const orgState = readyState(orgReady, Boolean(input.organizationalIntelligence));

  const coachContextAvailable = Boolean(
    input.organizationalIntelligence?.layers?.coachIntelligenceReady ||
      array(input.organizationalIntelligence?.coachIntelligence).length,
  );

  return createCanonicalNFLTeamFitResult({
    playerRef,
    playerId,
    position,
    teamAbbreviation,
    season: input.season,
    asOf: input.asOf,
    supported,
    readiness,
    dimensions: {
      schemeRoleCompatibility: dimension(
        schemeState,
        input.schemeFit ?? null,
        schemeReady
          ? ["Canonical scheme context is available for contextual fit assessment."]
          : ["Scheme context is incomplete; no fit conclusion is inferred."],
      ),
      rosterOpportunity: dimension(
        rosterState,
        input.rosterIntelligence ?? null,
        rosterReady
          ? ["Canonical roster intelligence is available for the target team."]
          : ["Roster evidence is incomplete; absence is not treated as poor fit."],
      ),
      positionalNeedAlignment: dimension(
        needState,
        input.dynamicTeamNeed ?? null,
        needReady
          ? ["Canonical dynamic need context is available without converting need to a numeric multiplier."]
          : ["Need context is incomplete; static or legacy need multipliers are not substituted."],
      ),
      developmentEnvironment: dimension(
        readyState(orgReady && coachContextAvailable, Boolean(input.organizationalIntelligence)),
        input.organizationalIntelligence ?? null,
        orgReady && coachContextAvailable
          ? ["Canonical organizational and coach context is available."]
          : ["Coach/development evidence is incomplete; no neutral or positive environment is invented."],
      ),
      competitiveWindowAlignment: dimension(
        planningState,
        input.planningContext ?? null,
        planningReady
          ? ["Canonical planning/window context is available."]
          : ["Competitive-window context is incomplete; no downstream valuation is inferred."],
      ),
      organizationalContext: dimension(
        orgState,
        input.organizationalIntelligence ?? null,
        orgReady
          ? ["Canonical organizational intelligence supports contextual interpretation."]
          : ["Organizational evidence is incomplete; legacy tendencies are not substituted."],
      ),
    },
    readinessDetail: {
      playerIdentityReady,
      playerQualityReady,
      schemeContextReady: schemeReady,
      teamContextReady: teamReady,
      rosterContextReady: rosterReady,
      needContextReady: needReady,
      planningContextReady: planningReady,
      organizationalContextReady: orgReady,
      teamFitReady,
    },
    inputs: {
      playerQuality: input.playerQuality ?? null,
      schemeFit: input.schemeFit ?? null,
      teamContext: input.teamContext ?? null,
      rosterIntelligence: input.rosterIntelligence ?? null,
      dynamicTeamNeed: input.dynamicTeamNeed ?? null,
      planningContext: input.planningContext ?? null,
      organizationalIntelligence: input.organizationalIntelligence ?? null,
    },
    missingEvidence,
    provenance: {
      playerQualityContract: input.playerQuality?.contract ?? null,
      schemeFitDomain: input.schemeFit?.domain ?? null,
      rosterIntelligenceContract: input.rosterIntelligence?.contract ?? null,
      dynamicTeamNeedContract: input.dynamicTeamNeed?.contract ?? null,
      organizationalIntelligenceContract:
        input.organizationalIntelligence?.contract ?? null,
      legacyTeamFitEngineConsumed: false,
      legacyTeamNeedsConsumed: false,
      legacyDraftBoardConsumed: false,
    },
  });
}

export default {
  evaluateCanonicalNFLTeamFit,
};
