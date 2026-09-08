export const CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_CONTRACT =
  "CanonicalNFLOrganizationalIntelligenceIntegrationResult";

export const CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_VERSION =
  "FIE-NFL-ORGANIZATIONAL-INTELLIGENCE-INTEGRATION-1.0.0";

export const CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

const array = (value) => (Array.isArray(value) ? value : []);

export function createCanonicalNFLOrganizationalIntelligenceIntegrationResult(
  input = {},
) {
  return Object.freeze({
    contract: CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_CONTRACT,
    contractVersion:
      CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_VERSION,
    team: input.team ?? null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: input.asOf ?? null,
    supported: input.supported === true,
    readiness:
      input.readiness ??
      CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_READINESS.UNAVAILABLE,
    layers: Object.freeze({
      teamContextReady: input.layers?.teamContextReady === true,
      canonicalPersonPopulationReady:
        input.layers?.canonicalPersonPopulationReady === true,
      regimeReady: input.layers?.regimeReady === true,
      executiveIntelligenceReady:
        input.layers?.executiveIntelligenceReady === true,
      coachIntelligenceReady: input.layers?.coachIntelligenceReady === true,
      canonicalRelationshipReady:
        input.layers?.canonicalRelationshipReady === true,
      organizationalMemoryReady:
        input.layers?.organizationalMemoryReady === true,
      knowledgeGraphReady: input.layers?.knowledgeGraphReady === true,
      behavioralInferenceReady:
        input.layers?.behavioralInferenceReady === true,
    }),
    coverage: Object.freeze({
      currentDecisionMakerCount: input.coverage?.currentDecisionMakerCount ?? 0,
      resolvedDecisionMakerCount: input.coverage?.resolvedDecisionMakerCount ?? 0,
      unresolvedDecisionMakerCount:
        input.coverage?.unresolvedDecisionMakerCount ?? 0,
      executiveDecisionMakerCount:
        input.coverage?.executiveDecisionMakerCount ?? 0,
      coachDecisionMakerCount: input.coverage?.coachDecisionMakerCount ?? 0,
      canonicalExecutiveProfileCount:
        input.coverage?.canonicalExecutiveProfileCount ?? 0,
      canonicalCoachProfileCount:
        input.coverage?.canonicalCoachProfileCount ?? 0,
      canonicalRelationshipCount:
        input.coverage?.canonicalRelationshipCount ?? 0,
    }),
    teamContext: input.teamContext ?? null,
    regimeAttribution: input.regimeAttribution ?? null,
    executiveIntelligence: Object.freeze(array(input.executiveIntelligence)),
    coachIntelligence: Object.freeze(array(input.coachIntelligence)),
    organizationalMemory: input.organizationalMemory ?? null,
    knowledgeGraph: input.knowledgeGraph ?? null,
    missingEvidence: Object.freeze(array(input.missingEvidence)),
    provenance: Object.freeze({
      teamContextContract: input.provenance?.teamContextContract ?? null,
      regimeContract: input.provenance?.regimeContract ?? null,
      executiveContract: input.provenance?.executiveContract ?? null,
      coachContract: input.provenance?.coachContract ?? null,
      organizationalMemoryContract:
        input.provenance?.organizationalMemoryContract ?? null,
      knowledgeGraphContract: input.provenance?.knowledgeGraphContract ?? null,
    }),
    governance: Object.freeze({
      teamSupportDistinctFromPersonPopulation: true,
      personPopulationDistinctFromHistoricalEvidence: true,
      historicalEvidenceDistinctFromBehavioralInference: true,
      displayNameIdentityResolutionAuthorized: false,
      missingPersonRefMayCreateSyntheticIdentity: false,
      teamContextMaySubstituteForExecutiveProfile: false,
      teamContextMaySubstituteForCoachProfile: false,
      legacyRelationshipObjectsCanonical: false,
      legacyInfluenceStrengthAuthorized: false,
      legacyFranchiseTendenciesAuthorized: false,
      missingHistoryIsNeutralBehavior: false,
      titleImpliesDraftTendency: false,
      titleImpliesTradeTendency: false,
      titleImpliesRiskTolerance: false,
      numericOrganizationScoreAuthorized: false,
      teamFitDerived: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
      consumerMigrationIncluded: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalNFLOrganizationalIntelligenceIntegrationResult(
  value,
) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return {
      valid: false,
      errors: ["ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_RESULT_REQUIRED"],
    };
  }

  if (
    value.contract !==
    CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_CONTRACT
  ) {
    errors.push("INVALID_CONTRACT");
  }

  if (
    value.contractVersion !==
    CANONICAL_NFL_ORGANIZATIONAL_INTELLIGENCE_INTEGRATION_VERSION
  ) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (value.governance?.teamSupportDistinctFromPersonPopulation !== true) {
    errors.push("TEAM_SUPPORT_PERSON_POPULATION_BOUNDARY_REQUIRED");
  }
  if (value.governance?.displayNameIdentityResolutionAuthorized !== false) {
    errors.push("DISPLAY_NAME_IDENTITY_RESOLUTION_MUST_REMAIN_UNAUTHORIZED");
  }
  if (value.governance?.missingPersonRefMayCreateSyntheticIdentity !== false) {
    errors.push("SYNTHETIC_IDENTITY_FROM_MISSING_PERSON_REF_FORBIDDEN");
  }
  if (value.governance?.legacyInfluenceStrengthAuthorized !== false) {
    errors.push("LEGACY_INFLUENCE_STRENGTH_MUST_REMAIN_UNAUTHORIZED");
  }
  if (value.governance?.numericOrganizationScoreAuthorized !== false) {
    errors.push("NUMERIC_ORGANIZATION_SCORE_MUST_REMAIN_UNAUTHORIZED");
  }
  if (
    value.governance?.teamFitDerived !== false ||
    value.governance?.draftDecisionDerived !== false ||
    value.governance?.tradeDecisionDerived !== false ||
    value.governance?.cpuBehaviorDerived !== false
  ) {
    errors.push("DOWNSTREAM_DECISION_DOMAINS_MUST_REMAIN_UNAUTHORIZED");
  }

  return { valid: errors.length === 0, errors };
}
