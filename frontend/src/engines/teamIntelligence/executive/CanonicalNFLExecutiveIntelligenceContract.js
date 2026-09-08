export const CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_CONTRACT =
  "CanonicalNFLExecutiveIntelligenceResult";

export const CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_VERSION =
  "FIE-NFL-EXECUTIVE-INTELLIGENCE-1.0.0";

export const CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_METHODOLOGY =
  "FIE-NFL-EXECUTIVE-INTELLIGENCE-METHODOLOGY-1.0.0";

export const NFL_EXECUTIVE_INTELLIGENCE_STATUS = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  PARTIAL: "PARTIAL",
  AVAILABLE: "AVAILABLE",
});

export const NFL_EXECUTIVE_DECISION_DOMAINS = Object.freeze({
  DRAFT: "DRAFT",
  ROSTER: "ROSTER",
  TRADE: "TRADE",
  CONTRACT: "CONTRACT",
  HIRING: "HIRING",
  DISMISSAL: "DISMISSAL",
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
        qualifiers: unique(item?.qualifiers),
        sourceRefs: unique(item?.sourceRefs),
        evidenceRefs: unique(item?.evidenceRefs),
      })
    )
  );

function decisionDomain(input = {}) {
  return Object.freeze({
    authorityTypes: unique(input.authorityTypes),
    responsibilityTypes: unique(input.responsibilityTypes),
    involvementTypes: unique(input.involvementTypes),
    recordRefs: unique(input.recordRefs),
    authorityEvidenceCount: Number.isInteger(input.authorityEvidenceCount)
      ? input.authorityEvidenceCount
      : 0,
    responsibilityEvidenceCount: Number.isInteger(input.responsibilityEvidenceCount)
      ? input.responsibilityEvidenceCount
      : 0,
    involvementEvidenceCount: Number.isInteger(input.involvementEvidenceCount)
      ? input.involvementEvidenceCount
      : 0,
    readiness: clean(input.readiness) || "UNAVAILABLE",
  });
}

export function createCanonicalNFLExecutiveIntelligenceResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_CONTRACT,
    contractVersion: CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_VERSION,
    methodologyVersion: CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_METHODOLOGY,

    executiveId: clean(input.executiveId),
    personRef: clean(input.personRef),
    regimeId: clean(input.regimeId),
    team: clean(input.team)?.toUpperCase() || null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: clean(input.asOf),

    status: Object.values(NFL_EXECUTIVE_INTELLIGENCE_STATUS).includes(input.status)
      ? input.status
      : NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE,

    identity: Object.freeze({
      displayLabel: clean(input.identity?.displayLabel),
      knownProfessionalName: clean(input.identity?.knownProfessionalName),
      executiveStatus: clean(input.identity?.executiveStatus),
    }),

    currentContext: Object.freeze({
      roleTypes: unique(input.currentContext?.roleTypes),
      departments: unique(input.currentContext?.departments),
      organizationRefs: unique(input.currentContext?.organizationRefs),
      teamRefs: unique(input.currentContext?.teamRefs),
      currentAuthorityTypes: unique(input.currentContext?.currentAuthorityTypes),
      currentResponsibilityTypes: unique(input.currentContext?.currentResponsibilityTypes),
    }),

    careerEvidence: Object.freeze({
      roleHistoryCount: Number.isInteger(input.careerEvidence?.roleHistoryCount)
        ? input.careerEvidence.roleHistoryCount
        : 0,
      assignmentHistoryCount: Number.isInteger(input.careerEvidence?.assignmentHistoryCount)
        ? input.careerEvidence.assignmentHistoryCount
        : 0,
      organizationHistoryCount: Number.isInteger(input.careerEvidence?.organizationHistoryCount)
        ? input.careerEvidence.organizationHistoryCount
        : 0,
      teamHistoryCount: Number.isInteger(input.careerEvidence?.teamHistoryCount)
        ? input.careerEvidence.teamHistoryCount
        : 0,
      departmentHistoryCount: Number.isInteger(input.careerEvidence?.departmentHistoryCount)
        ? input.careerEvidence.departmentHistoryCount
        : 0,
      eventHistoryCount: Number.isInteger(input.careerEvidence?.eventHistoryCount)
        ? input.careerEvidence.eventHistoryCount
        : 0,
    }),

    decisionDomains: Object.freeze({
      DRAFT: decisionDomain(input.decisionDomains?.DRAFT),
      ROSTER: decisionDomain(input.decisionDomains?.ROSTER),
      TRADE: decisionDomain(input.decisionDomains?.TRADE),
      CONTRACT: decisionDomain(input.decisionDomains?.CONTRACT),
      HIRING: decisionDomain(input.decisionDomains?.HIRING),
      DISMISSAL: decisionDomain(input.decisionDomains?.DISMISSAL),
    }),

    authorityEvidence: freezeRecords(input.authorityEvidence),
    responsibilityEvidence: freezeRecords(input.responsibilityEvidence),
    decisionInvolvementEvidence: freezeRecords(input.decisionInvolvementEvidence),

    relationshipRefs: unique(input.relationshipRefs),
    sourceRefs: unique(input.sourceRefs),
    evidenceRefs: unique(input.evidenceRefs),

    readiness: Object.freeze({
      canonicalExecutiveProfileReady:
        input.readiness?.canonicalExecutiveProfileReady === true,
      canonicalPersonReady: input.readiness?.canonicalPersonReady === true,
      regimeReady: input.readiness?.regimeReady === true,
      authorityEvidenceReady: input.readiness?.authorityEvidenceReady === true,
      decisionHistoryReady: input.readiness?.decisionHistoryReady === true,
      behavioralInferenceReady: input.readiness?.behavioralInferenceReady === true,
    }),

    missingEvidence: unique(input.missingEvidence),

    derivedBehavior: Object.freeze({
      draftPhilosophy: null,
      tradePhilosophy: null,
      rosterConstructionPhilosophy: null,
      positionalPreferences: null,
      riskTolerance: null,
      freeAgencyBehavior: null,
      contractBehavior: null,
      organizationalContinuity: null,
      scoutingPreference: null,
    }),

    governance: Object.freeze({
      fidOwnsExecutiveFacts: true,
      fidOwnsPersonIdentity: true,
      regimeOwnsTemporalAttribution: true,
      executiveIntelligenceConsumesCanonicalEvidenceOnly: true,
      legacyExecutiveObjectsAreNotCanonicalInputs: true,
      legacyNumericTendenciesUnauthorized: true,
      legacyInfluenceStrengthUnauthorized: true,
      missingDecisionHistoryIsNotNeutralBehavior: true,
      authorityIsNotDecisionQuality: true,
      responsibilityIsNotTendency: true,
      roleHistoryIsNotPerformance: true,
      relationshipIsNotInfluenceScore: true,
      behavioralInferenceRequiresGovernedDecisionEvidence: true,
      numericExecutiveScoreUnauthorized: true,
      executiveGradeUnauthorized: true,
      teamFitUnauthorized: true,
      draftDecisionUnauthorized: true,
      tradeDecisionUnauthorized: true,
      cpuBehaviorUnauthorized: true,
    }),

    provenance: Object.freeze({
      executiveProfileContractVersion: clean(
        input.provenance?.executiveProfileContractVersion
      ),
      executiveProfileVerificationState: clean(
        input.provenance?.executiveProfileVerificationState
      ),
      regimeContractVersion: clean(input.provenance?.regimeContractVersion),
    }),
  });
}

export function validateCanonicalNFLExecutiveIntelligenceResult(result = {}) {
  const errors = [];

  if (result.contract !== CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }
  if (result.contractVersion !== CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }
  if (!Object.values(NFL_EXECUTIVE_INTELLIGENCE_STATUS).includes(result.status)) {
    errors.push("INVALID_STATUS");
  }

  if (result.status !== NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE) {
    if (!result.executiveId) errors.push("EXECUTIVE_ID_REQUIRED");
    if (!result.personRef) errors.push("PERSON_REF_REQUIRED");
  }

  const forbiddenBehaviorValues = Object.entries(result.derivedBehavior || {})
    .filter(([, value]) => value !== null)
    .map(([key]) => key);
  if (forbiddenBehaviorValues.length) {
    errors.push("BEHAVIORAL_INFERENCE_UNAUTHORIZED");
  }

  const governance = result.governance || {};
  for (const key of [
    "fidOwnsExecutiveFacts",
    "fidOwnsPersonIdentity",
    "regimeOwnsTemporalAttribution",
    "executiveIntelligenceConsumesCanonicalEvidenceOnly",
    "legacyExecutiveObjectsAreNotCanonicalInputs",
    "legacyNumericTendenciesUnauthorized",
    "legacyInfluenceStrengthUnauthorized",
    "missingDecisionHistoryIsNotNeutralBehavior",
    "authorityIsNotDecisionQuality",
    "responsibilityIsNotTendency",
    "roleHistoryIsNotPerformance",
    "relationshipIsNotInfluenceScore",
    "behavioralInferenceRequiresGovernedDecisionEvidence",
    "numericExecutiveScoreUnauthorized",
    "executiveGradeUnauthorized",
    "teamFitUnauthorized",
    "draftDecisionUnauthorized",
    "tradeDecisionUnauthorized",
    "cpuBehaviorUnauthorized",
  ]) {
    if (governance[key] !== true) errors.push(`GOVERNANCE_${key}_REQUIRED`);
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
  });
}

export default Object.freeze({
  CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_CONTRACT,
  CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_VERSION,
  CANONICAL_NFL_EXECUTIVE_INTELLIGENCE_METHODOLOGY,
  NFL_EXECUTIVE_INTELLIGENCE_STATUS,
  NFL_EXECUTIVE_DECISION_DOMAINS,
  createCanonicalNFLExecutiveIntelligenceResult,
  validateCanonicalNFLExecutiveIntelligenceResult,
});
