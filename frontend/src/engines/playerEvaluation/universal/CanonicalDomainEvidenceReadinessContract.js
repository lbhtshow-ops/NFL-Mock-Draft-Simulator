const DOMAIN_NAMES = new Set(["playerTraits", "athleticism", "footballIQ"]);

function uniqueStrings(values = []) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()).map((value) => value.trim()))];
}

export function createCanonicalDomainEvidenceReadiness({
  domain,
  evidenceRefs = [],
  sourceRefs = [],
  verifiedEvidenceCount = 0,
  unresolvedConflicts = [],
  missingEvidence = [],
  derivationMethod = null,
  derivationVersion = null,
  confidenceMethod = null,
  positionAware = false,
} = {}) {
  if (!DOMAIN_NAMES.has(domain)) throw new TypeError("Unsupported canonical player-intelligence domain.");
  const evidence = uniqueStrings(evidenceRefs);
  const sources = uniqueStrings(sourceRefs);
  const conflicts = uniqueStrings(unresolvedConflicts);
  const missing = uniqueStrings(missingEvidence);
  const blockers = [];
  if (evidence.length === 0) blockers.push("EVIDENCE_REFERENCES_REQUIRED");
  if (sources.length === 0) blockers.push("SOURCE_PROVENANCE_REQUIRED");
  if (!Number.isInteger(verifiedEvidenceCount) || verifiedEvidenceCount <= 0) blockers.push("VERIFIED_EVIDENCE_REQUIRED");
  if (conflicts.length > 0) blockers.push("UNRESOLVED_EVIDENCE_CONFLICTS");
  if (!derivationMethod || !derivationVersion) blockers.push("GOVERNED_DERIVATION_METHOD_REQUIRED");
  if (!confidenceMethod) blockers.push("GOVERNED_CONFIDENCE_METHOD_REQUIRED");
  if ((domain === "playerTraits" || domain === "footballIQ") && !positionAware) blockers.push("POSITION_AWARE_DERIVATION_REQUIRED");
  return Object.freeze({
    domain,
    canonicalDerivationAuthorized: blockers.length === 0,
    evidenceRefs: Object.freeze(evidence),
    sourceRefs: Object.freeze(sources),
    verifiedEvidenceCount,
    unresolvedConflicts: Object.freeze(conflicts),
    missingEvidence: Object.freeze(missing),
    derivationMethod,
    derivationVersion,
    confidenceMethod,
    positionAware: Boolean(positionAware),
    blockers: Object.freeze(blockers),
  });
}

export default { createCanonicalDomainEvidenceReadiness };
