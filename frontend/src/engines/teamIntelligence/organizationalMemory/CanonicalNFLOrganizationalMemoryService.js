import {
  NFL_ORGANIZATIONAL_MEMORY_STATUS,
  createCanonicalNFLOrganizationalMemoryResult,
} from "./CanonicalNFLOrganizationalMemoryContract.js";

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const array = (value) => (Array.isArray(value) ? value : []);

function isCanonicalRelationship(value) {
  return Boolean(
    value &&
      value.contract === "FootballRelationship" &&
      value.contractVersion === "FOOTBALL-RELATIONSHIP-CONTRACT-1.0.0" &&
      value.schemaVersion === "FOOTBALL-RELATIONSHIP-SCHEMA-1.0.0" &&
      value.validation?.valid === true
  );
}

function relationshipRecord(value) {
  return {
    relationshipId: clean(value.relationshipId),
    category: clean(value.category),
    relationshipType: clean(value.relationshipType),
    direction: clean(value.direction),
    status: clean(value.status),
    sourceRef: clean(value.source?.ref),
    sourceRefType: clean(value.source?.refType),
    targetRef: clean(value.target?.ref),
    targetRefType: clean(value.target?.refType),
    participationStatus: clean(value.qualifiers?.participationStatus),
    roleRef: clean(value.qualifiers?.roleRef),
    teamRef: clean(value.qualifiers?.teamRef),
    organizationRef: clean(value.qualifiers?.organizationRef),
    startedAt: clean(value.period?.startedAt),
    endedAt: clean(value.period?.endedAt),
    effectiveAt: clean(value.period?.effectiveAt),
    sourceRefs: [
      ...array(value.references?.researchSourceRefs),
      ...array(value.references?.documentRefs),
      ...array(value.basis).flatMap((item) => array(item?.sourceRefs)),
    ],
    evidenceRefs: [
      ...array(value.references?.evidenceArtifactRefs),
      ...array(value.basis).flatMap((item) => array(item?.evidenceArtifactRefs)),
    ],
    relationshipRefs: [
      ...array(value.references?.relatedRelationshipRefs),
      ...array(value.references?.supersedingRelationshipRefs),
      ...array(value.references?.conflictingRelationshipRefs),
    ],
    recordRefs: [
      ...array(value.references?.transactionRefs),
      ...array(value.references?.contractRefs),
      ...array(value.references?.assignmentRefs),
      ...array(value.references?.rosterRefs),
      ...array(value.references?.staffRefs),
      ...array(value.references?.selectionRefs),
    ],
    verificationState: clean(value.verification?.state),
    verificationConfidence: clean(value.verification?.confidence),
  };
}

function eventRecord(value, sourceKind, personRef = null) {
  return {
    eventId: clean(value?.eventId),
    sourceKind,
    personRef: clean(personRef),
    eventType: clean(value?.eventType),
    title: clean(value?.title),
    description: clean(value?.description),
    occurredAt: clean(value?.occurredAt),
    startedAt: clean(value?.period?.startedAt),
    endedAt: clean(value?.period?.endedAt),
    organizationRef: clean(value?.organizationRef),
    teamRef: clean(value?.teamRef),
    sourceRefs: array(value?.sourceRefs),
    evidenceRefs: array(value?.evidenceRefs),
    relationshipRefs: [],
    recordRefs: [
      ...array(value?.assignmentRefs),
      ...array(value?.authorityRefs),
    ],
  };
}

function decisionRecord(value, personRef = null) {
  return {
    involvementId: clean(value?.involvementId),
    personRef: clean(personRef),
    involvementType: clean(value?.involvementType),
    recordRef: clean(value?.recordRef),
    declaredRole: clean(value?.declaredRole),
    organizationRef: clean(value?.organizationRef),
    teamRef: clean(value?.teamRef),
    startedAt: clean(value?.period?.startedAt),
    endedAt: clean(value?.period?.endedAt),
    sourceRefs: array(value?.sourceRefs),
    evidenceRefs: array(value?.evidenceRefs),
    relationshipRefs: [],
    recordRefs: clean(value?.recordRef) ? [value.recordRef] : [],
  };
}

function collectTemporal(records) {
  const dates = [];
  let openEndedRecordCount = 0;
  let boundedRecordCount = 0;

  for (const record of records) {
    for (const value of [
      record.effectiveAt,
      record.occurredAt,
      record.startedAt,
      record.endedAt,
    ]) {
      if (value && !Number.isNaN(Date.parse(value))) dates.push(value);
    }

    if (record.startedAt && !record.endedAt) openEndedRecordCount += 1;
    if (record.startedAt && record.endedAt) boundedRecordCount += 1;
  }

  dates.sort((a, b) => Date.parse(a) - Date.parse(b));

  return {
    earliestKnownAt: dates[0] || null,
    latestKnownAt: dates.at(-1) || null,
    openEndedRecordCount,
    boundedRecordCount,
  };
}

export function evaluateCanonicalNFLOrganizationalMemory(input = {}) {
  const regime = input.regimeAttribution || null;
  const executive = input.executiveIntelligence || null;
  const coach = input.coachIntelligence || null;
  const executiveProfile = input.executiveProfile || null;
  const coachProfile = input.coachProfile || null;

  const canonicalRelationships = array(input.relationships).filter(
    isCanonicalRelationship
  );

  const relationshipMemory = canonicalRelationships.map(relationshipRecord);

  const executiveEvents = [
    ...array(executiveProfile?.eventHistory),
    ...array(executiveProfile?.executiveTimeline),
  ].map((item) => eventRecord(item, "EXECUTIVE", executiveProfile?.personRef));

  const coachEvents = [
    ...array(coachProfile?.eventHistory),
    ...array(coachProfile?.coachTimeline),
  ].map((item) => eventRecord(item, "COACH", coachProfile?.personRef));

  const decisionMemory = array(executiveProfile?.decisionInvolvement).map(
    (item) => decisionRecord(item, executiveProfile?.personRef)
  );

  const regimeReady = regime?.readiness?.attributionReady === true;
  const relationshipReady = relationshipMemory.length > 0;
  const executiveReady =
    executive?.readiness?.canonicalExecutiveProfileReady === true;
  const coachReady = coach?.readiness?.canonicalCoachProfileReady === true;

  const allRecords = [
    ...relationshipMemory,
    ...executiveEvents,
    ...coachEvents,
    ...decisionMemory,
  ];

  const temporalCoverage = collectTemporal(allRecords);
  const temporalReady = Boolean(
    temporalCoverage.earliestKnownAt || temporalCoverage.latestKnownAt
  );

  const missingEvidence = [];
  if (!regimeReady) {
    missingEvidence.push("CANONICAL_REGIME_ATTRIBUTION_REQUIRED");
  }
  if (!relationshipReady) {
    missingEvidence.push("CANONICAL_FOOTBALL_RELATIONSHIP_EVIDENCE_REQUIRED");
  }
  if (!executiveReady) {
    missingEvidence.push("CANONICAL_EXECUTIVE_INTELLIGENCE_REQUIRED");
  }
  if (!coachReady) {
    missingEvidence.push("CANONICAL_COACH_INTELLIGENCE_REQUIRED");
  }
  if (!temporalReady) {
    missingEvidence.push("TEMPORAL_ORGANIZATIONAL_MEMORY_EVIDENCE_REQUIRED");
  }

  const regimeMemberPersonRefs = array(
    regime?.regime?.leadershipPersonRefs
  ).filter(Boolean);

  const relationshipPersonRefs = relationshipMemory.flatMap((item) => {
    const refs = [];
    if (item.sourceRefType === "PERSON_PROFILE" && item.sourceRef) {
      refs.push(item.sourceRef);
    }
    if (item.targetRefType === "PERSON_PROFILE" && item.targetRef) {
      refs.push(item.targetRef);
    }
    return refs;
  });

  const personRefs = [
    ...regimeMemberPersonRefs,
    executive?.personRef,
    coach?.personRef,
    ...relationshipPersonRefs,
  ].filter(Boolean);

  const sourceRefs = [
    ...array(executive?.sourceRefs),
    ...array(coach?.sourceRefs),
    ...relationshipMemory.flatMap((item) => array(item.sourceRefs)),
    ...executiveEvents.flatMap((item) => array(item.sourceRefs)),
    ...coachEvents.flatMap((item) => array(item.sourceRefs)),
    ...decisionMemory.flatMap((item) => array(item.sourceRefs)),
  ];

  const evidenceRefs = [
    ...array(executive?.evidenceRefs),
    ...array(coach?.evidenceRefs),
    ...relationshipMemory.flatMap((item) => array(item.evidenceRefs)),
    ...executiveEvents.flatMap((item) => array(item.evidenceRefs)),
    ...coachEvents.flatMap((item) => array(item.evidenceRefs)),
    ...decisionMemory.flatMap((item) => array(item.evidenceRefs)),
  ];

  const anyMemory =
    relationshipMemory.length ||
    executiveEvents.length ||
    coachEvents.length ||
    decisionMemory.length;

  return createCanonicalNFLOrganizationalMemoryResult({
    organizationRef: clean(regime?.regime?.organizationRef),
    teamRef: clean(regime?.regime?.teamRef),
    team: clean(input.team) || clean(regime?.team),
    season: Number.isInteger(input.season) ? input.season : regime?.season,
    asOf: clean(input.asOf) || clean(regime?.asOf),

    status: anyMemory
      ? NFL_ORGANIZATIONAL_MEMORY_STATUS.PARTIAL
      : NFL_ORGANIZATIONAL_MEMORY_STATUS.UNAVAILABLE,

    regimeRefs: clean(regime?.regime?.regimeId)
      ? [regime.regime.regimeId]
      : [],
    regimeMemberPersonRefs,
    personRefs,

    relationshipMemory,
    roleMemory: [],
    executiveEventMemory: executiveEvents,
    coachEventMemory: coachEvents,
    decisionReferenceMemory: decisionMemory,

    temporalCoverage,
    sourceRefs,
    evidenceRefs,

    readiness: {
      regimeEvidenceReady: regimeReady,
      canonicalRelationshipEvidenceReady: relationshipReady,
      executiveMemoryReady: executiveReady,
      coachMemoryReady: coachReady,
      temporalMemoryReady: temporalReady,
      graphProjectionReady:
        regimeReady && relationshipReady && regimeMemberPersonRefs.length > 0,
      behavioralInferenceReady: false,
    },

    missingEvidence,

    provenance: {
      relationshipContractVersion: "FOOTBALL-RELATIONSHIP-CONTRACT-1.0.0",
      regimeContractVersion: clean(regime?.contractVersion),
      executiveIntelligenceContractVersion: clean(executive?.contractVersion),
      coachIntelligenceContractVersion: clean(coach?.contractVersion),
    },
  });
}

export default Object.freeze({
  evaluateCanonicalNFLOrganizationalMemory,
});
