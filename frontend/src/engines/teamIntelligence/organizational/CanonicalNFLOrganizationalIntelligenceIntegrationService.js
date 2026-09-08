import {
  evaluateNFLTeamContext,
} from "../context/NFLTeamContextIntelligenceService.js";

import {
  evaluateCanonicalNFLRegimeAttribution,
} from "../regime/CanonicalNFLRegimeAttributionService.js";

import {
  evaluateCanonicalNFLExecutiveIntelligence,
} from "../executive/CanonicalNFLExecutiveIntelligenceService.js";

import {
  evaluateCanonicalNFLCoachIntelligence,
} from "../coach/CanonicalNFLCoachIntelligenceService.js";

import {
  evaluateCanonicalNFLOrganizationalMemory,
} from "../organizationalMemory/CanonicalNFLOrganizationalMemoryService.js";

import {
  projectCanonicalNFLKnowledgeGraph,
} from "../organizationalMemory/CanonicalNFLKnowledgeGraphProjection.js";

import {
  CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS,
  createCanonicalNFLOrganizationalIntelligenceIntegrationResult,
} from "./CanonicalNFLOrganizationalIntelligenceIntegrationContract.js";

const array = (value) => (Array.isArray(value) ? value : []);

function clean(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeTeam(value) {
  return clean(value)?.toUpperCase() || null;
}

function resolveByPersonRef(provider, personRef, context = {}) {
  if (!personRef) return null;
  if (typeof provider === "function") {
    return provider({ personRef, ...context }) ?? null;
  }
  if (provider && typeof provider === "object") {
    return provider[personRef] ?? null;
  }
  return null;
}

function resolveRelationships(provider, context = {}) {
  if (typeof provider === "function") {
    const value = provider(context);
    return array(value);
  }
  if (Array.isArray(provider)) return provider;
  if (provider && typeof provider === "object") {
    return array(provider[context.team]);
  }
  return [];
}

function isCanonicalExecutiveProfile(value) {
  return Boolean(
    value &&
      value.contract === "ExecutiveProfile" &&
      typeof value.personRef === "string" &&
      value.personRef.trim() &&
      value.validation?.valid === true,
  );
}

function isCanonicalCoachProfile(value) {
  return Boolean(
    value &&
      value.contract === "CoachProfile" &&
      typeof value.personRef === "string" &&
      value.personRef.trim() &&
      value.validation?.valid === true,
  );
}

function isCanonicalRelationship(value) {
  return Boolean(
    value &&
      value.contract === "FootballRelationship" &&
      value.contractVersion === "FOOTBALL-RELATIONSHIP-CONTRACT-1.0.0" &&
      value.schemaVersion === "FOOTBALL-RELATIONSHIP-SCHEMA-1.0.0" &&
      value.validation?.valid === true,
  );
}

function supportReady(teamContext, team) {
  return Boolean(
    teamContext &&
      teamContext.team === team &&
      teamContext.identity?.resolver?.resolved === true &&
      teamContext.organization?.resolver?.resolved === true,
  );
}

export function evaluateCanonicalNFLOrganizationalIntelligenceIntegration({
  team = null,
  season = 2026,
  asOf = null,
  executiveProfileProvider = null,
  coachProfileProvider = null,
  relationshipProvider = null,
  organizationRef = null,
  teamRef = null,
} = {}) {
  const normalizedTeam = normalizeTeam(team);

  if (!normalizedTeam) {
    return createCanonicalNFLOrganizationalIntelligenceIntegrationResult({
      team: null,
      season,
      asOf,
      supported: false,
      readiness:
        CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS.UNAVAILABLE,
      missingEvidence: ["TEAM_ABBREVIATION_REQUIRED"],
    });
  }

  const teamContext = evaluateNFLTeamContext({
    team: normalizedTeam,
    season,
    asOf,
  });

  if (!supportReady(teamContext, normalizedTeam)) {
    return createCanonicalNFLOrganizationalIntelligenceIntegrationResult({
      team: normalizedTeam,
      season,
      asOf,
      supported: false,
      readiness:
        CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS.UNAVAILABLE,
      teamContext,
      missingEvidence: ["CANONICAL_NFL_TEAM_CONTEXT_REQUIRED"],
      provenance: {
        teamContextContract: teamContext?.contextVersion ?? null,
      },
    });
  }

  const regimeAttribution = evaluateCanonicalNFLRegimeAttribution({
    team: normalizedTeam,
    season,
    asOf,
    teamContext,
    organizationRef,
    teamRef,
  });

  const members = array(regimeAttribution?.regime?.members);
  const resolvedMembers = members.filter((item) => clean(item?.personRef));
  const unresolvedMembers = members.filter((item) => !clean(item?.personRef));

  const executiveMembers = resolvedMembers.filter((item) =>
    ["EXECUTIVE", "OWNERSHIP", "PERSONNEL"].includes(item?.roleFamily),
  );
  const coachMembers = resolvedMembers.filter(
    (item) => item?.roleFamily === "COACHING",
  );

  const executiveProfiles = executiveMembers
    .map((item) =>
      resolveByPersonRef(executiveProfileProvider, item.personRef, {
        team: normalizedTeam,
        season,
        asOf,
        member: item,
      }),
    )
    .filter(isCanonicalExecutiveProfile);

  const coachProfiles = coachMembers
    .map((item) =>
      resolveByPersonRef(coachProfileProvider, item.personRef, {
        team: normalizedTeam,
        season,
        asOf,
        member: item,
      }),
    )
    .filter(isCanonicalCoachProfile);

  const executiveIntelligence = executiveProfiles.map((executiveProfile) =>
    evaluateCanonicalNFLExecutiveIntelligence({
      team: normalizedTeam,
      season,
      asOf,
      executiveProfile,
      regimeAttribution,
    }),
  );

  const coachIntelligence = coachProfiles.map((coachProfile) =>
    evaluateCanonicalNFLCoachIntelligence({
      team: normalizedTeam,
      season,
      asOf,
      coachProfile,
      regimeAttribution,
    }),
  );

  const relationships = resolveRelationships(relationshipProvider, {
    team: normalizedTeam,
    season,
    asOf,
    regimeAttribution,
    executiveProfiles,
    coachProfiles,
  }).filter(isCanonicalRelationship);

  const primaryExecutiveProfile = executiveProfiles[0] || null;
  const primaryCoachProfile = coachProfiles[0] || null;
  const primaryExecutiveIntelligence = executiveIntelligence[0] || null;
  const primaryCoachIntelligence = coachIntelligence[0] || null;

  const organizationalMemory = evaluateCanonicalNFLOrganizationalMemory({
    team: normalizedTeam,
    season,
    asOf,
    regimeAttribution,
    executiveProfile: primaryExecutiveProfile,
    coachProfile: primaryCoachProfile,
    executiveIntelligence: primaryExecutiveIntelligence,
    coachIntelligence: primaryCoachIntelligence,
    relationships,
  });

  const knowledgeGraph = projectCanonicalNFLKnowledgeGraph(organizationalMemory);

  const canonicalPersonPopulationReady =
    members.length > 0 && unresolvedMembers.length === 0;
  const regimeReady = regimeAttribution?.readiness?.attributionReady === true;
  const executiveReady = executiveIntelligence.some(
    (item) => item?.readiness?.canonicalExecutiveProfileReady === true,
  );
  const coachReady = coachIntelligence.some(
    (item) => item?.readiness?.canonicalCoachProfileReady === true,
  );
  const canonicalRelationshipReady = relationships.length > 0;
  const organizationalMemoryReady = Boolean(
    organizationalMemory?.readiness?.regimeEvidenceReady === true &&
      organizationalMemory?.readiness?.canonicalRelationshipEvidenceReady === true &&
      organizationalMemory?.readiness?.executiveMemoryReady === true &&
      organizationalMemory?.readiness?.coachMemoryReady === true &&
      organizationalMemory?.readiness?.temporalMemoryReady === true,
  );
  const knowledgeGraphReady =
    knowledgeGraph?.readiness?.projectionReady === true;
  const behavioralInferenceReady = false;

  const layers = {
    teamContextReady: true,
    canonicalPersonPopulationReady,
    regimeReady,
    executiveIntelligenceReady: executiveReady,
    coachIntelligenceReady: coachReady,
    canonicalRelationshipReady,
    organizationalMemoryReady,
    knowledgeGraphReady,
    behavioralInferenceReady,
  };

  const fullyIntegrated =
    layers.teamContextReady &&
    layers.canonicalPersonPopulationReady &&
    layers.regimeReady &&
    layers.executiveIntelligenceReady &&
    layers.coachIntelligenceReady &&
    layers.canonicalRelationshipReady &&
    layers.organizationalMemoryReady &&
    layers.knowledgeGraphReady;

  const missingEvidence = [];
  if (!canonicalPersonPopulationReady) {
    missingEvidence.push("CANONICAL_PERSON_REFS_REQUIRED");
  }
  if (!regimeReady) {
    missingEvidence.push("CANONICAL_REGIME_ATTRIBUTION_REQUIRED");
  }
  if (!executiveReady) {
    missingEvidence.push("CANONICAL_EXECUTIVE_PROFILE_POPULATION_REQUIRED");
  }
  if (!coachReady) {
    missingEvidence.push("CANONICAL_COACH_PROFILE_POPULATION_REQUIRED");
  }
  if (!canonicalRelationshipReady) {
    missingEvidence.push("CANONICAL_FOOTBALL_RELATIONSHIP_POPULATION_REQUIRED");
  }
  if (!organizationalMemoryReady) {
    missingEvidence.push("CANONICAL_ORGANIZATIONAL_MEMORY_EVIDENCE_REQUIRED");
  }

  return createCanonicalNFLOrganizationalIntelligenceIntegrationResult({
    team: normalizedTeam,
    season,
    asOf,
    supported: true,
    readiness: fullyIntegrated
      ? CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS.AVAILABLE
      : CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS.PARTIAL,
    layers,
    coverage: {
      currentDecisionMakerCount: members.length,
      resolvedDecisionMakerCount: resolvedMembers.length,
      unresolvedDecisionMakerCount: unresolvedMembers.length,
      executiveDecisionMakerCount: executiveMembers.length,
      coachDecisionMakerCount: coachMembers.length,
      canonicalExecutiveProfileCount: executiveProfiles.length,
      canonicalCoachProfileCount: coachProfiles.length,
      canonicalRelationshipCount: relationships.length,
    },
    teamContext,
    regimeAttribution,
    executiveIntelligence,
    coachIntelligence,
    organizationalMemory,
    knowledgeGraph,
    missingEvidence: [...new Set(missingEvidence)],
    provenance: {
      teamContextContract: teamContext?.contextVersion ?? null,
      regimeContract: regimeAttribution?.contractVersion ?? null,
      executiveContract:
        primaryExecutiveIntelligence?.contractVersion ??
        "FIE-NFL-EXECUTIVE-INTELLIGENCE-1.0.0",
      coachContract:
        primaryCoachIntelligence?.contractVersion ??
        "FIE-NFL-COACH-INTELLIGENCE-1.0.0",
      organizationalMemoryContract: organizationalMemory?.contractVersion ?? null,
      knowledgeGraphContract: knowledgeGraph?.contractVersion ?? null,
    },
  });
}

export default Object.freeze({
  evaluateCanonicalNFLOrganizationalIntelligenceIntegration,
});
