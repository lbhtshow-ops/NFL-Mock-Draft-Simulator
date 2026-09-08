import {
  NFL_COACH_INTELLIGENCE_STATUS,
  createCanonicalNFLCoachIntelligenceResult,
} from "./CanonicalNFLCoachIntelligenceContract.js";

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const array = (value) => (Array.isArray(value) ? value : []);

const ACTIVE_ASSIGNMENT_STATUSES = new Set(["CURRENT", "REPORTED"]);

const EXPERIENCE_PATHS = Object.freeze([
  "levelHistory",
  "organizationHistory",
  "teamHistory",
  "systemExperience",
  "schemeExperience",
  "terminologyExperience",
  "unitExperience",
  "positionGroupExperience",
  "coordinatorExperience",
  "headCoachingExperience",
  "interimExperience",
]);

function validCoachProfile(profile) {
  return Boolean(
    profile &&
      typeof profile === "object" &&
      profile.contract === "CoachProfile" &&
      typeof profile.coachId === "string" &&
      profile.coachId.trim() &&
      typeof profile.personRef === "string" &&
      profile.personRef.trim() &&
      profile.validation?.valid === true
  );
}

function currentRoles(profile) {
  return array(profile?.coachingRoles).filter((item) =>
    ACTIVE_ASSIGNMENT_STATUSES.has(item?.status)
  );
}

function currentResponsibilities(profile) {
  return array(profile?.responsibilityHistory).filter((item) =>
    ACTIVE_ASSIGNMENT_STATUSES.has(item?.status)
  );
}

function allExperience(profile) {
  return EXPERIENCE_PATHS.flatMap((path) =>
    array(profile?.[path]).map((item) => ({ ...item, experiencePath: path }))
  );
}

function evidenceRecord(item = {}, evidenceType = null) {
  return {
    evidenceType,
    id:
      clean(item.experienceId) ||
      clean(item.responsibilityId) ||
      clean(item.roleId) ||
      clean(item.assignmentId) ||
      clean(item.eventId),
    experiencePath: clean(item.experiencePath),
    experienceType: clean(item.experienceType),
    responsibilityType: clean(item.responsibilityType),
    roleType: clean(item.roleType),
    declaredTitle: clean(item.declaredTitle),
    declaredLabel: clean(item.declaredLabel),
    label: clean(item.label),
    systemRef: clean(item.systemRef),
    schemeRef: clean(item.schemeRef),
    terminologyRef: clean(item.terminologyRef),
    philosophyRefs: array(item.philosophyRefs),
    playbookRefs: array(item.playbookRefs),
    resultRefs: array(item.resultRefs),
    level: clean(item.level),
    unit: clean(item.unit),
    positionGroup: clean(item.positionGroup),
    uncertainty: clean(item.uncertainty),
    qualifiers: array(item.qualifiers),
    organizationRef: clean(item.organizationRef),
    teamRef: clean(item.teamRef),
    seasonRefs: array(item.seasonRefs),
    period: item.period || null,
    sourceRefs: array(item.sourceRefs),
    evidenceRefs: array(item.evidenceRefs),
  };
}

function isSchemeSystemEvidence(item) {
  return Boolean(
    clean(item?.systemRef) ||
      clean(item?.schemeRef) ||
      clean(item?.terminologyRef) ||
      array(item?.philosophyRefs).length ||
      array(item?.playbookRefs).length
  );
}

function isExplicitPlayCallingResponsibility(item) {
  const value = String(item?.responsibilityType || "").toUpperCase();
  return (
    value.includes("PLAY_CALL") ||
    value.includes("PLAYCALL") ||
    value === "OFFENSIVE_PLAY_CALLING" ||
    value === "DEFENSIVE_PLAY_CALLING"
  );
}

function hasGovernedResultRefs(item) {
  return array(item?.resultRefs).length > 0;
}

export function evaluateCanonicalNFLCoachIntelligence(input = {}) {
  const profile = input.coachProfile || null;
  const regime = input.regimeAttribution || null;

  if (!validCoachProfile(profile)) {
    return createCanonicalNFLCoachIntelligenceResult({
      regimeId: clean(regime?.regime?.regimeId),
      team: clean(input.team) || clean(regime?.team),
      season: Number.isInteger(input.season) ? input.season : regime?.season,
      asOf: clean(input.asOf) || clean(regime?.asOf),
      status: NFL_COACH_INTELLIGENCE_STATUS.UNAVAILABLE,
      readiness: {
        canonicalCoachProfileReady: false,
        canonicalPersonReady: false,
        regimeReady: regime?.readiness?.attributionReady === true,
        currentRoleEvidenceReady: false,
        schemeSystemEvidenceReady: false,
        responsibilityEvidenceReady: false,
        playCallingEvidenceReady: false,
        developmentOutcomeEvidenceReady: false,
        behavioralInferenceReady: false,
        qualityEvaluationReady: false,
      },
      missingEvidence: ["VALID_CANONICAL_COACH_PROFILE_REQUIRED"],
      provenance: {
        coachProfileContractVersion: clean(profile?.contractVersion),
        coachProfileVerificationState: clean(profile?.verification?.state),
        regimeContractVersion: clean(regime?.contractVersion),
      },
    });
  }

  const roles = currentRoles(profile);
  const responsibilities = currentResponsibilities(profile);
  const experiences = allExperience(profile);
  const schemeSystem = experiences.filter(isSchemeSystemEvidence);
  const playCalling = responsibilities.filter(isExplicitPlayCallingResponsibility);
  const resultRefs = experiences.filter(hasGovernedResultRefs);

  const regimeReady =
    regime?.readiness?.attributionReady === true &&
    array(regime?.regime?.leadershipPersonRefs).includes(profile.personRef);

  const missingEvidence = [];
  if (!roles.length) {
    missingEvidence.push("CURRENT_COACH_ROLE_EVIDENCE_REQUIRED");
  }
  if (!schemeSystem.length) {
    missingEvidence.push("CANONICAL_SCHEME_SYSTEM_EXPERIENCE_EVIDENCE_REQUIRED");
  }
  if (!responsibilities.length) {
    missingEvidence.push("CANONICAL_COACH_RESPONSIBILITY_EVIDENCE_REQUIRED");
  }
  if (!playCalling.length) {
    missingEvidence.push("EXPLICIT_PLAY_CALLING_RESPONSIBILITY_EVIDENCE_REQUIRED");
  }
  if (!resultRefs.length) {
    missingEvidence.push("GOVERNED_COACHING_OUTCOME_REFERENCE_EVIDENCE_REQUIRED");
  }
  if (!regimeReady) {
    missingEvidence.push("CANONICAL_REGIME_ATTRIBUTION_REQUIRED");
  }

  const factualEvidenceReady =
    roles.length > 0 ||
    responsibilities.length > 0 ||
    experiences.length > 0;

  return createCanonicalNFLCoachIntelligenceResult({
    coachId: profile.coachId,
    personRef: profile.personRef,
    regimeId: regimeReady ? regime.regime.regimeId : null,
    team: clean(input.team) || clean(regime?.team),
    season: Number.isInteger(input.season) ? input.season : regime?.season,
    asOf: clean(input.asOf) || clean(regime?.asOf),

    status: factualEvidenceReady
      ? NFL_COACH_INTELLIGENCE_STATUS.PARTIAL
      : NFL_COACH_INTELLIGENCE_STATUS.UNAVAILABLE,

    identity: {
      displayLabel: profile.identity?.displayLabel,
      knownCoachingName: profile.identity?.knownCoachingName,
      coachingStatus: profile.coachingStatus,
    },

    currentContext: {
      roleTypes: roles.map((item) => item.roleType),
      declaredTitles: roles.map((item) => item.declaredTitle),
      units: roles.map((item) => item.unit),
      positionGroups: roles.map((item) => item.positionGroup),
      organizationRefs: roles.map((item) => item.organizationRef),
      teamRefs: roles.map((item) => item.teamRef),
      currentResponsibilityTypes: responsibilities.map(
        (item) => item.responsibilityType
      ),
    },

    careerEvidence: {
      roleHistoryCount: array(profile.roleHistory).length,
      assignmentHistoryCount: array(profile.coachingHistory).length,
      organizationHistoryCount: array(profile.organizationHistory).length,
      teamHistoryCount: array(profile.teamHistory).length,
      levelHistoryCount: array(profile.levelHistory).length,
      coordinatorExperienceCount: array(profile.coordinatorExperience).length,
      headCoachingExperienceCount: array(profile.headCoachingExperience).length,
      eventHistoryCount:
        array(profile.eventHistory).length + array(profile.coachTimeline).length,
    },

    schemeSystemEvidence: schemeSystem.map((item) =>
      evidenceRecord(item, "COACH_EXPERIENCE")
    ),
    responsibilityEvidence: responsibilities.map((item) =>
      evidenceRecord(item, "COACH_RESPONSIBILITY")
    ),
    playCallingEvidence: playCalling.map((item) =>
      evidenceRecord(item, "PLAY_CALLING_RESPONSIBILITY")
    ),
    resultReferenceEvidence: resultRefs.map((item) =>
      evidenceRecord(item, "COACHING_RESULT_REFERENCE")
    ),

    profileRefs: {
      philosophyRefs: profile.philosophyRefs,
      playbookRefs: profile.playbookRefs,
      playingExperienceRefs: profile.playingExperienceRefs,
      educationRefs: profile.educationRefs,
      certificationRefs: profile.certificationRefs,
      awardRefs: profile.awardRefs,
      recognitionRefs: profile.recognitionRefs,
      milestoneRefs: profile.milestoneRefs,
    },

    relationshipRefs: profile.relationshipRefs,
    sourceRefs: profile.sourceRefs,
    evidenceRefs: profile.evidenceRefs,

    readiness: {
      canonicalCoachProfileReady: true,
      canonicalPersonReady: true,
      regimeReady,
      currentRoleEvidenceReady: roles.length > 0,
      schemeSystemEvidenceReady: schemeSystem.length > 0,
      responsibilityEvidenceReady: responsibilities.length > 0,
      playCallingEvidenceReady: playCalling.length > 0,
      developmentOutcomeEvidenceReady: false,
      behavioralInferenceReady: false,
      qualityEvaluationReady: false,
    },

    missingEvidence,

    provenance: {
      coachProfileContractVersion: profile.contractVersion,
      coachProfileVerificationState: profile.verification?.state,
      regimeContractVersion: regime?.contractVersion,
    },
  });
}

export default Object.freeze({
  evaluateCanonicalNFLCoachIntelligence,
});
