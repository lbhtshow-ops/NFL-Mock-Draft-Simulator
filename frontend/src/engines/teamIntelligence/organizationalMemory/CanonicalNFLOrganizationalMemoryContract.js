export const CANONICAL_NFL_ORGANIZATIONAL_MEMORY_CONTRACT =
  "CanonicalNFLOrganizationalMemoryResult";

export const CANONICAL_NFL_ORGANIZATIONAL_MEMORY_VERSION =
  "FIE-NFL-ORGANIZATIONAL-MEMORY-1.0.0";

export const CANONICAL_NFL_ORGANIZATIONAL_MEMORY_METHODOLOGY =
  "FIE-NFL-ORGANIZATIONAL-MEMORY-METHODOLOGY-1.0.0";

export const NFL_ORGANIZATIONAL_MEMORY_STATUS = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  PARTIAL: "PARTIAL",
  AVAILABLE: "AVAILABLE",
});

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const unique = (value) =>
  Object.freeze(
    [...new Set((Array.isArray(value) ? value : []).map(clean).filter(Boolean))]
  );

const freezeRecords = (value) =>
  Object.freeze(
    (Array.isArray(value) ? value : []).map((item) =>
      Object.freeze({
        ...item,
        sourceRefs: unique(item?.sourceRefs),
        evidenceRefs: unique(item?.evidenceRefs),
        relationshipRefs: unique(item?.relationshipRefs),
        recordRefs: unique(item?.recordRefs),
      })
    )
  );

function count(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

export function createCanonicalNFLOrganizationalMemoryResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_ORGANIZATIONAL_MEMORY_CONTRACT,
    contractVersion: CANONICAL_NFL_ORGANIZATIONAL_MEMORY_VERSION,
    methodologyVersion: CANONICAL_NFL_ORGANIZATIONAL_MEMORY_METHODOLOGY,

    organizationRef: clean(input.organizationRef),
    teamRef: clean(input.teamRef),
    team: clean(input.team)?.toUpperCase() || null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: clean(input.asOf),

    status: Object.values(NFL_ORGANIZATIONAL_MEMORY_STATUS).includes(input.status)
      ? input.status
      : NFL_ORGANIZATIONAL_MEMORY_STATUS.UNAVAILABLE,

    regimeRefs: unique(input.regimeRefs),
    regimeMemberPersonRefs: unique(input.regimeMemberPersonRefs),
    personRefs: unique(input.personRefs),

    relationshipMemory: freezeRecords(input.relationshipMemory),
    roleMemory: freezeRecords(input.roleMemory),
    executiveEventMemory: freezeRecords(input.executiveEventMemory),
    coachEventMemory: freezeRecords(input.coachEventMemory),
    decisionReferenceMemory: freezeRecords(input.decisionReferenceMemory),

    temporalCoverage: Object.freeze({
      earliestKnownAt: clean(input.temporalCoverage?.earliestKnownAt),
      latestKnownAt: clean(input.temporalCoverage?.latestKnownAt),
      openEndedRecordCount: count(input.temporalCoverage?.openEndedRecordCount),
      boundedRecordCount: count(input.temporalCoverage?.boundedRecordCount),
    }),

    sourceRefs: unique(input.sourceRefs),
    evidenceRefs: unique(input.evidenceRefs),

    readiness: Object.freeze({
      regimeEvidenceReady: input.readiness?.regimeEvidenceReady === true,
      canonicalRelationshipEvidenceReady:
        input.readiness?.canonicalRelationshipEvidenceReady === true,
      executiveMemoryReady: input.readiness?.executiveMemoryReady === true,
      coachMemoryReady: input.readiness?.coachMemoryReady === true,
      temporalMemoryReady: input.readiness?.temporalMemoryReady === true,
      graphProjectionReady: input.readiness?.graphProjectionReady === true,
      behavioralInferenceReady:
        input.readiness?.behavioralInferenceReady === true,
    }),

    missingEvidence: unique(input.missingEvidence),

    derivedBehavior: Object.freeze({
      draftTendency: null,
      tradeTendency: null,
      riskTolerance: null,
      positionalPreference: null,
      continuityScore: null,
      executiveInfluence: null,
      coachInfluence: null,
      franchiseIdentityTendency: null,
    }),

    governance: Object.freeze({
      fidOwnsCanonicalRelationships: true,
      fidOwnsPersonCoachExecutiveFacts: true,
      regimeOwnsTemporalAttribution: true,
      organizationalMemoryIsDerivedProjection: true,
      knowledgeGraphIsDerivedProjection: true,
      knowledgeGraphIsNotSourceOfTruth: true,
      graphEdgesRequireCanonicalRefs: true,
      displayNameMatchingUnauthorized: true,
      legacyRelationshipObjectsNotCanonical: true,
      legacyInfluenceStrengthUnauthorized: true,
      legacyFranchiseTendenciesUnauthorized: true,
      missingHistoryIsNotBehavior: true,
      repeatedEventIsNotTendencyByDefault: true,
      relationshipIsNotInfluenceScore: true,
      behavioralInferenceRequiresGovernedMethodology: true,
      numericOrganizationScoreUnauthorized: true,
      teamFitUnauthorized: true,
      draftDecisionUnauthorized: true,
      tradeDecisionUnauthorized: true,
      cpuBehaviorUnauthorized: true,
    }),

    provenance: Object.freeze({
      relationshipContractVersion: clean(
        input.provenance?.relationshipContractVersion
      ),
      regimeContractVersion: clean(input.provenance?.regimeContractVersion),
      executiveIntelligenceContractVersion: clean(
        input.provenance?.executiveIntelligenceContractVersion
      ),
      coachIntelligenceContractVersion: clean(
        input.provenance?.coachIntelligenceContractVersion
      ),
    }),
  });
}

export function validateCanonicalNFLOrganizationalMemoryResult(result = {}) {
  const errors = [];

  if (result.contract !== CANONICAL_NFL_ORGANIZATIONAL_MEMORY_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (result.contractVersion !== CANONICAL_NFL_ORGANIZATIONAL_MEMORY_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (!Object.values(NFL_ORGANIZATIONAL_MEMORY_STATUS).includes(result.status)) {
    errors.push("INVALID_STATUS");
  }

  if (
    Object.values(result.derivedBehavior || {}).some((value) => value !== null)
  ) {
    errors.push("BEHAVIORAL_INFERENCE_UNAUTHORIZED");
  }

  const governance = result.governance || {};
  for (const key of [
    "fidOwnsCanonicalRelationships",
    "fidOwnsPersonCoachExecutiveFacts",
    "regimeOwnsTemporalAttribution",
    "organizationalMemoryIsDerivedProjection",
    "knowledgeGraphIsDerivedProjection",
    "knowledgeGraphIsNotSourceOfTruth",
    "graphEdgesRequireCanonicalRefs",
    "displayNameMatchingUnauthorized",
    "legacyRelationshipObjectsNotCanonical",
    "legacyInfluenceStrengthUnauthorized",
    "legacyFranchiseTendenciesUnauthorized",
    "missingHistoryIsNotBehavior",
    "repeatedEventIsNotTendencyByDefault",
    "relationshipIsNotInfluenceScore",
    "behavioralInferenceRequiresGovernedMethodology",
    "numericOrganizationScoreUnauthorized",
    "teamFitUnauthorized",
    "draftDecisionUnauthorized",
    "tradeDecisionUnauthorized",
    "cpuBehaviorUnauthorized",
  ]) {
    if (governance[key] !== true) {
      errors.push(`GOVERNANCE_${key}_REQUIRED`);
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
  });
}

export default Object.freeze({
  CANONICAL_NFL_ORGANIZATIONAL_MEMORY_CONTRACT,
  CANONICAL_NFL_ORGANIZATIONAL_MEMORY_VERSION,
  CANONICAL_NFL_ORGANIZATIONAL_MEMORY_METHODOLOGY,
  NFL_ORGANIZATIONAL_MEMORY_STATUS,
  createCanonicalNFLOrganizationalMemoryResult,
  validateCanonicalNFLOrganizationalMemoryResult,
});
