import {
  NFL_EXECUTIVE_INTELLIGENCE_STATUS,
  createCanonicalNFLExecutiveIntelligenceResult,
} from "./CanonicalNFLExecutiveIntelligenceContract.js";

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const array = (value) => (Array.isArray(value) ? value : []);

const ACTIVE_ASSIGNMENT_STATUSES = new Set(["CURRENT", "REPORTED"]);

const DOMAIN_MAP = Object.freeze({
  DRAFT: Object.freeze({
    authority: new Set(["FINAL_DRAFT_AUTHORITY", "SHARED_DRAFT_AUTHORITY", "DRAFT_INPUT"]),
    responsibility: new Set([
      "DRAFT_PREPARATION",
      "DRAFT_ROOM_PARTICIPATION",
      "FINAL_DRAFT_AUTHORITY",
      "COLLEGE_SCOUTING_OVERSIGHT",
    ]),
    involvement: new Set(["DRAFT", "DRAFT_SELECTION"]),
    referenceFields: ["draftInvolvementRefs"],
  }),
  ROSTER: Object.freeze({
    authority: new Set(["FINAL_ROSTER_AUTHORITY", "SHARED_ROSTER_AUTHORITY", "ROSTER_INPUT"]),
    responsibility: new Set([
      "ROSTER_CONSTRUCTION",
      "PERSONNEL_OVERSIGHT",
      "PRO_SCOUTING_OVERSIGHT",
      "WAIVER_DECISIONS",
      "FREE_AGENT_DECISIONS",
    ]),
    involvement: new Set([
      "ROSTER_MOVE",
      "FREE_AGENT_SIGNING",
      "WAIVER_CLAIM",
      "TRANSACTION",
    ]),
    referenceFields: ["rosterDecisionRefs"],
  }),
  TRADE: Object.freeze({
    authority: new Set(["FINAL_TRADE_AUTHORITY", "SHARED_TRADE_AUTHORITY", "TRADE_INPUT"]),
    responsibility: new Set(["TRADE_NEGOTIATION", "TRADE_APPROVAL"]),
    involvement: new Set(["TRADE", "TRANSACTION"]),
    referenceFields: ["transactionInvolvementRefs"],
  }),
  CONTRACT: Object.freeze({
    authority: new Set([
      "FINAL_CONTRACT_AUTHORITY",
      "SHARED_CONTRACT_AUTHORITY",
      "CONTRACT_INPUT",
    ]),
    responsibility: new Set([
      "CONTRACT_NEGOTIATION",
      "CONTRACT_APPROVAL",
      "SALARY_CAP_MANAGEMENT",
    ]),
    involvement: new Set(["CONTRACT", "FREE_AGENT_SIGNING"]),
    referenceFields: ["contractDecisionRefs"],
  }),
  HIRING: Object.freeze({
    authority: new Set([
      "FINAL_HIRING_AUTHORITY",
      "SHARED_HIRING_AUTHORITY",
      "HIRING_INPUT",
    ]),
    responsibility: new Set([
      "COACHING_SEARCH_PARTICIPATION",
      "COACHING_HIRE_APPROVAL",
      "STAFF_HIRING",
    ]),
    involvement: new Set(["COACHING_HIRE", "STAFF_APPOINTMENT", "PROMOTION"]),
    referenceFields: ["hiringDecisionRefs", "promotionDecisionRefs"],
  }),
  DISMISSAL: Object.freeze({
    authority: new Set([
      "FINAL_DISMISSAL_AUTHORITY",
      "SHARED_DISMISSAL_AUTHORITY",
      "DISMISSAL_INPUT",
    ]),
    responsibility: new Set(["COACHING_DISMISSAL_PARTICIPATION"]),
    involvement: new Set(["COACHING_DISMISSAL"]),
    referenceFields: ["firingDecisionRefs"],
  }),
});

function currentRoles(profile) {
  return array(profile?.executiveRoles).filter((item) =>
    ACTIVE_ASSIGNMENT_STATUSES.has(item?.status)
  );
}

function currentResponsibilities(profile) {
  return array(profile?.responsibilityHistory).filter((item) =>
    ACTIVE_ASSIGNMENT_STATUSES.has(item?.status)
  );
}

function evidenceRecord(item = {}, type) {
  return {
    evidenceType: type,
    id:
      clean(item.authorityId) ||
      clean(item.responsibilityId) ||
      clean(item.involvementId),
    authorityType: clean(item.authorityType),
    responsibilityType: clean(item.responsibilityType),
    involvementType: clean(item.involvementType),
    recordRef: clean(item.recordRef),
    declaredLabel: clean(item.declaredLabel),
    declaredRole: clean(item.declaredRole),
    scope: clean(item.scope),
    uncertainty: clean(item.uncertainty),
    qualifiers: array(item.qualifiers),
    organizationRef: clean(item.organizationRef),
    teamRef: clean(item.teamRef),
    period: item.period || null,
    sourceRefs: array(item.sourceRefs),
    evidenceRefs: array(item.evidenceRefs),
  };
}

function domainEvidence(profile, config) {
  const authorities = array(profile?.authorityDeclarations).filter((item) =>
    config.authority.has(item?.authorityType)
  );
  const responsibilities = array(profile?.responsibilityHistory).filter((item) =>
    config.responsibility.has(item?.responsibilityType)
  );
  const involvement = array(profile?.decisionInvolvement).filter((item) =>
    config.involvement.has(item?.involvementType)
  );

  const recordRefs = config.referenceFields.flatMap((field) => array(profile?.[field]));

  const evidenceCount =
    authorities.length + responsibilities.length + involvement.length + recordRefs.length;

  let readiness = "UNAVAILABLE";
  if (evidenceCount > 0) readiness = "PARTIAL";
  if (involvement.length > 0 && recordRefs.length > 0) readiness = "EVIDENCE_LINKED";

  return {
    authorityTypes: authorities.map((item) => item.authorityType),
    responsibilityTypes: responsibilities.map((item) => item.responsibilityType),
    involvementTypes: involvement.map((item) => item.involvementType),
    recordRefs: [
      ...recordRefs,
      ...involvement.map((item) => item.recordRef).filter(Boolean),
    ],
    authorityEvidenceCount: authorities.length,
    responsibilityEvidenceCount: responsibilities.length,
    involvementEvidenceCount: involvement.length,
    readiness,
  };
}

function validExecutiveProfile(profile) {
  return Boolean(
    profile &&
    typeof profile === "object" &&
    profile.contract === "ExecutiveProfile" &&
    typeof profile.executiveId === "string" &&
    profile.executiveId.trim() &&
    typeof profile.personRef === "string" &&
    profile.personRef.trim() &&
    profile.validation?.valid === true
  );
}

export function evaluateCanonicalNFLExecutiveIntelligence(input = {}) {
  const profile = input.executiveProfile || null;
  const regime = input.regimeAttribution || null;

  if (!validExecutiveProfile(profile)) {
    return createCanonicalNFLExecutiveIntelligenceResult({
      regimeId: clean(regime?.regime?.regimeId),
      team: clean(input.team) || clean(regime?.team),
      season: Number.isInteger(input.season) ? input.season : regime?.season,
      asOf: clean(input.asOf) || clean(regime?.asOf),
      status: NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE,
      readiness: {
        canonicalExecutiveProfileReady: false,
        canonicalPersonReady: false,
        regimeReady: regime?.readiness?.attributionReady === true,
        authorityEvidenceReady: false,
        decisionHistoryReady: false,
        behavioralInferenceReady: false,
      },
      missingEvidence: ["VALID_CANONICAL_EXECUTIVE_PROFILE_REQUIRED"],
      provenance: {
        executiveProfileContractVersion: clean(profile?.contractVersion),
        executiveProfileVerificationState: clean(profile?.verification?.state),
        regimeContractVersion: clean(regime?.contractVersion),
      },
    });
  }

  const roles = currentRoles(profile);
  const responsibilities = currentResponsibilities(profile);
  const authority = array(profile.authorityDeclarations);
  const involvement = array(profile.decisionInvolvement);

  const decisionDomains = Object.fromEntries(
    Object.entries(DOMAIN_MAP).map(([domain, config]) => [
      domain,
      domainEvidence(profile, config),
    ])
  );

  const anyAuthorityEvidence = authority.length > 0 || responsibilities.length > 0;
  const anyDecisionHistory =
    involvement.length > 0 ||
    Object.values(decisionDomains).some((domain) => domain.recordRefs.length > 0);

  const regimeReady =
    regime?.readiness?.attributionReady === true &&
    array(regime?.regime?.leadershipPersonRefs).includes(profile.personRef);

  const missingEvidence = [];
  if (!roles.length) missingEvidence.push("CURRENT_EXECUTIVE_ROLE_EVIDENCE_REQUIRED");
  if (!anyAuthorityEvidence) missingEvidence.push("EXECUTIVE_AUTHORITY_OR_RESPONSIBILITY_EVIDENCE_REQUIRED");
  if (!anyDecisionHistory) missingEvidence.push("GOVERNED_EXECUTIVE_DECISION_HISTORY_REQUIRED");
  if (!regimeReady) missingEvidence.push("CANONICAL_REGIME_ATTRIBUTION_REQUIRED");

  const status =
    roles.length && anyAuthorityEvidence
      ? NFL_EXECUTIVE_INTELLIGENCE_STATUS.PARTIAL
      : NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE;

  return createCanonicalNFLExecutiveIntelligenceResult({
    executiveId: profile.executiveId,
    personRef: profile.personRef,
    regimeId: regimeReady ? regime.regime.regimeId : null,
    team: clean(input.team) || clean(regime?.team),
    season: Number.isInteger(input.season) ? input.season : regime?.season,
    asOf: clean(input.asOf) || clean(regime?.asOf),

    status,

    identity: {
      displayLabel: profile.identity?.displayLabel,
      knownProfessionalName: profile.identity?.knownProfessionalName,
      executiveStatus: profile.executiveStatus,
    },

    currentContext: {
      roleTypes: roles.map((item) => item.roleType),
      departments: roles.map((item) => item.department),
      organizationRefs: roles.map((item) => item.organizationRef),
      teamRefs: roles.map((item) => item.teamRef),
      currentAuthorityTypes: authority.map((item) => item.authorityType),
      currentResponsibilityTypes: responsibilities.map(
        (item) => item.responsibilityType
      ),
    },

    careerEvidence: {
      roleHistoryCount: array(profile.roleHistory).length,
      assignmentHistoryCount: array(profile.executiveHistory).length,
      organizationHistoryCount: array(profile.organizationHistory).length,
      teamHistoryCount: array(profile.teamHistory).length,
      departmentHistoryCount: array(profile.departmentHistory).length,
      eventHistoryCount:
        array(profile.eventHistory).length + array(profile.executiveTimeline).length,
    },

    decisionDomains,

    authorityEvidence: authority.map((item) =>
      evidenceRecord(item, "AUTHORITY_DECLARATION")
    ),
    responsibilityEvidence: responsibilities.map((item) =>
      evidenceRecord(item, "RESPONSIBILITY")
    ),
    decisionInvolvementEvidence: involvement.map((item) =>
      evidenceRecord(item, "DECISION_INVOLVEMENT")
    ),

    relationshipRefs: profile.relationshipRefs,
    sourceRefs: profile.sourceRefs,
    evidenceRefs: profile.evidenceRefs,

    readiness: {
      canonicalExecutiveProfileReady: true,
      canonicalPersonReady: true,
      regimeReady,
      authorityEvidenceReady: anyAuthorityEvidence,
      decisionHistoryReady: anyDecisionHistory,
      behavioralInferenceReady: false,
    },

    missingEvidence,

    provenance: {
      executiveProfileContractVersion: profile.contractVersion,
      executiveProfileVerificationState: profile.verification?.state,
      regimeContractVersion: regime?.contractVersion,
    },
  });
}

export default Object.freeze({
  evaluateCanonicalNFLExecutiveIntelligence,
});
