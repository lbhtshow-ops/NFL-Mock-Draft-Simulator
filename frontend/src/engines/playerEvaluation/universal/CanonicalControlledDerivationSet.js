export const CANONICAL_CONTROLLED_DERIVATION_SET_VERSION =
  "FIE-CANONICAL-CONTROLLED-DERIVATION-SET-1.0.0";

function resultKey(result, index) {
  return result?.traitId || result?.componentId || result?.metricId || `result-${index + 1}`;
}

export function validateControlledDerivationSet(results = []) {
  const list = Array.isArray(results) ? results.filter(Boolean) : [];
  const evidenceOwners = new Map();
  const duplicateEvidence = [];

  list.forEach((result, index) => {
    const key = resultKey(result, index);
    const refs = Array.isArray(result?.evidenceRefs) ? result.evidenceRefs : [];
    refs.forEach((evidenceRef) => {
      if (!evidenceOwners.has(evidenceRef)) evidenceOwners.set(evidenceRef, []);
      evidenceOwners.get(evidenceRef).push(key);
    });
  });

  evidenceOwners.forEach((owners, evidenceRef) => {
    const uniqueOwners = [...new Set(owners)];
    if (uniqueOwners.length > 1) duplicateEvidence.push({ evidenceRef, derivations: uniqueOwners });
  });

  const blockers = duplicateEvidence.length > 0
    ? ["EVIDENCE_REUSED_ACROSS_CONTROLLED_DERIVATIONS"]
    : [];

  return Object.freeze({
    version: CANONICAL_CONTROLLED_DERIVATION_SET_VERSION,
    valid: blockers.length === 0,
    resultCount: list.length,
    blockers: Object.freeze(blockers),
    duplicateEvidence: Object.freeze(duplicateEvidence.map((item) => Object.freeze({
      evidenceRef: item.evidenceRef,
      derivations: Object.freeze([...item.derivations]),
    }))),
    policy: Object.freeze({
      sameEvidenceMaySetMultipleCanonicalQualitySignalsByDefault: false,
      explicitCrossDomainReuseAuthorizationImplemented: false,
      reason: "The same underlying observation must not silently count twice through trait or Football-IQ aliases.",
    }),
  });
}

export default { validateControlledDerivationSet };
