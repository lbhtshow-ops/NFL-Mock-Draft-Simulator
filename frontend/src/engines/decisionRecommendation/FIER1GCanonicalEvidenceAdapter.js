import {
  verifyFIER1FIndependentEvidence,
} from "./FIER1FIndependentEvidenceVerifier.js";

export const FIE_R1G_ADAPTER_VERSION =
  "FIE-R1G-CANONICAL-EVIDENCE-ADAPTER-0.2.0-LOCAL";

const clean = value =>
  typeof value === "string" && value.trim()
    ? value.trim()
    : null;

const freeze = value => Object.freeze(value);

export function verifyFIER1GCanonicalEvidence({
  claim,
  evidenceRecords,
} = {}) {
  const issues = [];

  const identity = {
    claimId: clean(claim?.claimId),
    playerRef: clean(claim?.playerRef),
    teamAbbreviation: clean(claim?.teamAbbreviation),
    semanticFamily: clean(claim?.semanticFamily),
  };

  if (Object.values(identity).some(value => !value)) {
    issues.push("INVALID_CANONICAL_CLAIM_IDENTITY");
  }

  if (!Array.isArray(evidenceRecords)) {
    issues.push("INVALID_CANONICAL_EVIDENCE_COLLECTION");
  }

  const records = Array.isArray(evidenceRecords)
    ? evidenceRecords
    : [];

  const normalized = records.map(record => {
    const recordedClaimId = clean(record?.claimId);

    if (recordedClaimId !== identity.claimId) {
      issues.push("CANONICAL_CLAIM_REFERENCE_MISMATCH");
    }

    return freeze({
      recordId: clean(record?.recordId),
      sourceId: clean(record?.sourceId),
      publisherId: clean(record?.publisherId),
      publisherGroup: clean(record?.publisherGroup),
      sourceReference: clean(record?.sourceReference),
      claimId: recordedClaimId,
      stance: record?.stance,
      freshnessState: record?.freshnessState,
      authentication: record?.authentication,
    });
  });

  const verification = verifyFIER1FIndependentEvidence({
    claim: identity,
    evidenceRecords: normalized,
  });

  return freeze({
    contract: "FIER1GCanonicalEvidenceAdapterResult",
    version: FIE_R1G_ADAPTER_VERSION,
    claimId: identity.claimId,
    evidenceState: issues.length === 0
      ? verification.evidenceState
      : "UNRESOLVED",
    issues: freeze([
      ...new Set([...issues, ...verification.issues]),
    ]),
    verification,
    governance: freeze({
      canonicalSourceConnected: issues.length === 0 && normalized.length > 0,
      sourceIdentityAuthenticated: verification.governance.sourceIdentityAuthenticated,
      footballClaimIndependentlyVerified: verification.governance.footballClaimIndependentlyVerified,
      recommendationAuthorized: false,
      cpuSelectionAuthorized: false,
      draftWritesAuthorized: false,
      productionEnabled: false,
    }),
  });
}
