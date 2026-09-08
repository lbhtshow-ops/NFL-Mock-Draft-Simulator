export const CANONICAL_NFL_COACH_INTELLIGENCE_CONTRACT =
  "CanonicalNFLCoachIntelligenceResult";

export const CANONICAL_NFL_COACH_INTELLIGENCE_VERSION =
  "FIE-NFL-COACH-INTELLIGENCE-1.0.0";

export const CANONICAL_NFL_COACH_INTELLIGENCE_METHODOLOGY =
  "FIE-NFL-COACH-INTELLIGENCE-METHODOLOGY-1.0.0";

export const NFL_COACH_INTELLIGENCE_STATUS = Object.freeze({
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
        philosophyRefs: unique(item?.philosophyRefs),
        playbookRefs: unique(item?.playbookRefs),
        resultRefs: unique(item?.resultRefs),
        qualifiers: unique(item?.qualifiers),
        seasonRefs: unique(item?.seasonRefs),
        sourceRefs: unique(item?.sourceRefs),
        evidenceRefs: unique(item?.evidenceRefs),
      })
    )
  );

function count(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

export function createCanonicalNFLCoachIntelligenceResult(input = {}) {
  return Object.freeze({
    contract: CANONICAL_NFL_COACH_INTELLIGENCE_CONTRACT,
    contractVersion: CANONICAL_NFL_COACH_INTELLIGENCE_VERSION,
    methodologyVersion: CANONICAL_NFL_COACH_INTELLIGENCE_METHODOLOGY,

    coachId: clean(input.coachId),
    personRef: clean(input.personRef),
    regimeId: clean(input.regimeId),
    team: clean(input.team)?.toUpperCase() || null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: clean(input.asOf),

    status: Object.values(NFL_COACH_INTELLIGENCE_STATUS).includes(input.status)
      ? input.status
      : NFL_COACH_INTELLIGENCE_STATUS.UNAVAILABLE,

    identity: Object.freeze({
      displayLabel: clean(input.identity?.displayLabel),
      knownCoachingName: clean(input.identity?.knownCoachingName),
      coachingStatus: clean(input.identity?.coachingStatus),
    }),

    currentContext: Object.freeze({
      roleTypes: unique(input.currentContext?.roleTypes),
      declaredTitles: unique(input.currentContext?.declaredTitles),
      units: unique(input.currentContext?.units),
      positionGroups: unique(input.currentContext?.positionGroups),
      organizationRefs: unique(input.currentContext?.organizationRefs),
      teamRefs: unique(input.currentContext?.teamRefs),
      currentResponsibilityTypes: unique(
        input.currentContext?.currentResponsibilityTypes
      ),
    }),

    careerEvidence: Object.freeze({
      roleHistoryCount: count(input.careerEvidence?.roleHistoryCount),
      assignmentHistoryCount: count(input.careerEvidence?.assignmentHistoryCount),
      organizationHistoryCount: count(input.careerEvidence?.organizationHistoryCount),
      teamHistoryCount: count(input.careerEvidence?.teamHistoryCount),
      levelHistoryCount: count(input.careerEvidence?.levelHistoryCount),
      coordinatorExperienceCount: count(
        input.careerEvidence?.coordinatorExperienceCount
      ),
      headCoachingExperienceCount: count(
        input.careerEvidence?.headCoachingExperienceCount
      ),
      eventHistoryCount: count(input.careerEvidence?.eventHistoryCount),
    }),

    schemeSystemEvidence: freezeRecords(input.schemeSystemEvidence),
    responsibilityEvidence: freezeRecords(input.responsibilityEvidence),
    playCallingEvidence: freezeRecords(input.playCallingEvidence),
    resultReferenceEvidence: freezeRecords(input.resultReferenceEvidence),

    profileRefs: Object.freeze({
      philosophyRefs: unique(input.profileRefs?.philosophyRefs),
      playbookRefs: unique(input.profileRefs?.playbookRefs),
      playingExperienceRefs: unique(input.profileRefs?.playingExperienceRefs),
      educationRefs: unique(input.profileRefs?.educationRefs),
      certificationRefs: unique(input.profileRefs?.certificationRefs),
      awardRefs: unique(input.profileRefs?.awardRefs),
      recognitionRefs: unique(input.profileRefs?.recognitionRefs),
      milestoneRefs: unique(input.profileRefs?.milestoneRefs),
    }),

    relationshipRefs: unique(input.relationshipRefs),
    sourceRefs: unique(input.sourceRefs),
    evidenceRefs: unique(input.evidenceRefs),

    readiness: Object.freeze({
      canonicalCoachProfileReady:
        input.readiness?.canonicalCoachProfileReady === true,
      canonicalPersonReady: input.readiness?.canonicalPersonReady === true,
      regimeReady: input.readiness?.regimeReady === true,
      currentRoleEvidenceReady:
        input.readiness?.currentRoleEvidenceReady === true,
      schemeSystemEvidenceReady:
        input.readiness?.schemeSystemEvidenceReady === true,
      responsibilityEvidenceReady:
        input.readiness?.responsibilityEvidenceReady === true,
      playCallingEvidenceReady:
        input.readiness?.playCallingEvidenceReady === true,
      developmentOutcomeEvidenceReady:
        input.readiness?.developmentOutcomeEvidenceReady === true,
      behavioralInferenceReady:
        input.readiness?.behavioralInferenceReady === true,
      qualityEvaluationReady:
        input.readiness?.qualityEvaluationReady === true,
    }),

    missingEvidence: unique(input.missingEvidence),

    derivedBehavior: Object.freeze({
      schemePhilosophy: null,
      playCallingStyle: null,
      aggressiveness: null,
      adaptability: null,
      innovation: null,
      playerDevelopmentAbility: null,
      staffBuildingAbility: null,
      gameManagementQuality: null,
      situationalDecisionQuality: null,
      coachingTreeInfluence: null,
    }),

    derivedQuality: Object.freeze({
      coachingQuality: null,
      schemeQuality: null,
      playCallingQuality: null,
      developmentQuality: null,
      leadershipQuality: null,
      effectiveness: null,
    }),

    governance: Object.freeze({
      fidOwnsCoachFacts: true,
      fidOwnsPersonIdentity: true,
      regimeOwnsTemporalAttribution: true,
      coachIntelligenceConsumesCanonicalEvidenceOnly: true,
      legacyCoachObjectsAreNotCanonicalInputs: true,
      legacyNumericCoachTendenciesUnauthorized: true,
      legacyCoachingTreeInferenceUnauthorized: true,
      roleIsNotQuality: true,
      responsibilityIsNotQuality: true,
      schemeExperienceIsNotSchemeMastery: true,
      systemExperienceIsNotSystemMastery: true,
      playCallingResponsibilityIsNotPlayCallingQuality: true,
      positionCoachingIsNotDevelopmentSuccess: true,
      teamResultsAreNotIndividualCoachQuality: true,
      relationshipIsNotInfluenceScore: true,
      missingHistoryIsNotPoorPerformance: true,
      behavioralInferenceRequiresGovernedEvidence: true,
      qualityEvaluationRequiresGovernedMethodology: true,
      numericCoachScoreUnauthorized: true,
      coachGradeUnauthorized: true,
      hiringRecommendationUnauthorized: true,
      firingRecommendationUnauthorized: true,
      teamFitUnauthorized: true,
      draftDecisionUnauthorized: true,
      tradeDecisionUnauthorized: true,
      cpuBehaviorUnauthorized: true,
    }),

    provenance: Object.freeze({
      coachProfileContractVersion: clean(
        input.provenance?.coachProfileContractVersion
      ),
      coachProfileVerificationState: clean(
        input.provenance?.coachProfileVerificationState
      ),
      regimeContractVersion: clean(input.provenance?.regimeContractVersion),
    }),
  });
}

export function validateCanonicalNFLCoachIntelligenceResult(result = {}) {
  const errors = [];

  if (result.contract !== CANONICAL_NFL_COACH_INTELLIGENCE_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }
  if (result.contractVersion !== CANONICAL_NFL_COACH_INTELLIGENCE_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }
  if (!Object.values(NFL_COACH_INTELLIGENCE_STATUS).includes(result.status)) {
    errors.push("INVALID_STATUS");
  }

  if (result.status !== NFL_COACH_INTELLIGENCE_STATUS.UNAVAILABLE) {
    if (!result.coachId) errors.push("COACH_ID_REQUIRED");
    if (!result.personRef) errors.push("PERSON_REF_REQUIRED");
  }

  if (
    Object.values(result.derivedBehavior || {}).some((value) => value !== null)
  ) {
    errors.push("BEHAVIORAL_INFERENCE_UNAUTHORIZED");
  }

  if (
    Object.values(result.derivedQuality || {}).some((value) => value !== null)
  ) {
    errors.push("QUALITY_EVALUATION_UNAUTHORIZED");
  }

  const governance = result.governance || {};
  for (const key of [
    "fidOwnsCoachFacts",
    "fidOwnsPersonIdentity",
    "regimeOwnsTemporalAttribution",
    "coachIntelligenceConsumesCanonicalEvidenceOnly",
    "legacyCoachObjectsAreNotCanonicalInputs",
    "legacyNumericCoachTendenciesUnauthorized",
    "legacyCoachingTreeInferenceUnauthorized",
    "roleIsNotQuality",
    "responsibilityIsNotQuality",
    "schemeExperienceIsNotSchemeMastery",
    "systemExperienceIsNotSystemMastery",
    "playCallingResponsibilityIsNotPlayCallingQuality",
    "positionCoachingIsNotDevelopmentSuccess",
    "teamResultsAreNotIndividualCoachQuality",
    "relationshipIsNotInfluenceScore",
    "missingHistoryIsNotPoorPerformance",
    "behavioralInferenceRequiresGovernedEvidence",
    "qualityEvaluationRequiresGovernedMethodology",
    "numericCoachScoreUnauthorized",
    "coachGradeUnauthorized",
    "hiringRecommendationUnauthorized",
    "firingRecommendationUnauthorized",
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
  CANONICAL_NFL_COACH_INTELLIGENCE_CONTRACT,
  CANONICAL_NFL_COACH_INTELLIGENCE_VERSION,
  CANONICAL_NFL_COACH_INTELLIGENCE_METHODOLOGY,
  NFL_COACH_INTELLIGENCE_STATUS,
  createCanonicalNFLCoachIntelligenceResult,
  validateCanonicalNFLCoachIntelligenceResult,
});
