export const FIE_R1F_VERSION =
  "FIE-R1F-EVIDENCE-CORROBORATION-1.1.0";

const valid = value =>
  typeof value === "string" && value.trim().length > 0;

const clean = value =>
  valid(value) ? value.trim() : null;

const freeze = value => Object.freeze(value);

export function verifyFIER1FIndependentEvidence({
  claim,
  evidenceRecords,
} = {}) {
  const issues = [];
  const records = Array.isArray(evidenceRecords)
    ? evidenceRecords
    : [];

  const claimId = clean(claim?.claimId);
  const playerRef = clean(claim?.playerRef);
  const teamAbbreviation = clean(claim?.teamAbbreviation);
  const semanticFamily = clean(claim?.semanticFamily);

  if (!claimId || !playerRef ||
      !teamAbbreviation || !semanticFamily) {
    issues.push("INVALID_CLAIM_IDENTITY");
  }

  if (records.length === 0) {
    issues.push("NO_EVIDENCE_RECORDS");
  }

  const accepted = [];
  const rejected = [];
  const seenRecords = new Set();

  for (const record of records) {
    const recordId = clean(record?.recordId);
    const sourceId = clean(record?.sourceId);
    const publisherId = clean(record?.publisherId);
    const sourceReference = clean(record?.sourceReference);
    const recordedClaimId = clean(record?.claimId);
    const publisherGroup = clean(record?.publisherGroup) || publisherId;

    const stance = record?.stance;

    const reasons = [];

    if (!recordId || !sourceId ||
        !publisherId || !publisherGroup || !sourceReference) {
      reasons.push("INCOMPLETE_PROVENANCE");
    }

    if (record?.freshnessState && record.freshnessState !== "CURRENT") {
      reasons.push("EVIDENCE_NOT_CURRENT");
    }

    const authenticated =
      record?.freshnessState === "CURRENT" &&
      record?.authentication?.sourceIdentityAuthenticated === true &&
      record?.authentication?.publisherIdentityAuthenticated === true &&
      Boolean(clean(record?.authentication?.reviewId)) &&
      Boolean(clean(record?.authentication?.reviewedAt));

    if (recordedClaimId !== claimId) {
      reasons.push("CLAIM_IDENTITY_MISMATCH");
    }

    if (stance !== "SUPPORTS" &&
        stance !== "CONTRADICTS") {
      reasons.push("INVALID_EVIDENCE_STANCE");
    }

    if (recordId && seenRecords.has(recordId)) {
      reasons.push("DUPLICATE_RECORD_ID");
    }

    if (recordId) {
      seenRecords.add(recordId);
    }

    if (reasons.length > 0) {
      rejected.push(freeze({
        recordId,
        reasons: freeze(reasons),
      }));
      continue;
    }

    accepted.push(freeze({
      recordId,
      sourceId,
      publisherId,
      publisherGroup,
      sourceReference,
      stance,
      authenticated,
    }));
  }

  const supports = accepted.filter(
    record => record.stance === "SUPPORTS"
  );

  const contradicts = accepted.filter(
    record => record.stance === "CONTRADICTS"
  );

  const supportingPublishers = new Set(
    supports.map(record => record.publisherGroup)
  );

  const supportingSources = new Set(
    supports.map(record =>
      `${record.publisherId}\u0000${record.sourceId}`
    )
  );

  if (rejected.length > 0) {
    issues.push("REJECTED_EVIDENCE_RECORDS");
  }

  if (supports.length === 0) {
    issues.push("NO_SUPPORTING_EVIDENCE");
  }

  if (supportingPublishers.size < 2) {
    issues.push("INSUFFICIENT_SOURCE_INDEPENDENCE");
  }

  if (contradicts.length > 0) {
    issues.push("CONTRADICTORY_EVIDENCE_PRESENT");
  }

  const metadataCorroborated =
    issues.length === 0 &&
    supportingSources.size >= 2 &&
    supportingPublishers.size >= 2;

  const authenticated = accepted.length > 0 && accepted.every(record =>
    record.authenticated === true);

  const result = {
    contract: "FIER1FIndependentEvidenceResult",
    version: FIE_R1F_VERSION,
    claimId,
    playerRef,
    teamAbbreviation,
    semanticFamily,
    evidenceState: metadataCorroborated
      ? "CORROBORATION_METADATA_PRESENT"
      : "UNRESOLVED",
    evidenceRecordCount: records.length,
    acceptedRecordCount: accepted.length,
    rejectedRecordCount: rejected.length,
    supportingSourceCount: supportingSources.size,
    supportingPublisherCount: supportingPublishers.size,
    contradictoryRecordCount: contradicts.length,
    issues: freeze([...new Set(issues)]),
    rejectedRecords: freeze(rejected),
    governance: freeze({
      sourceIdentityAuthenticated: authenticated,
      publisherIndependenceVerified: metadataCorroborated && authenticated,
      footballClaimIndependentlyVerified: metadataCorroborated && authenticated,
      comparativePreferenceAuthorized: false,
      recommendationAuthorized: false,
      cpuSelectionAuthorized: false,
      draftWritesAuthorized: false,
      productionEnabled: false,
    }),
  };

  return freeze(result);
}
