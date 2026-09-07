import { createCanonicalDomainEvidenceReadiness } from "./CanonicalDomainEvidenceReadinessContract.js";

export const CANONICAL_PLAYER_DOMAIN_EVIDENCE_PROJECTION_VERSION =
  "FIE-CANONICAL-PLAYER-DOMAIN-EVIDENCE-PROJECTION-1.0.0";

const SUPPORTED_DOMAINS = new Set(["playerTraits", "athleticism", "footballIQ"]);
const VERIFIED_STATES = new Set(["VERIFIED", "VERIFIED_WITH_LIMITATIONS"]);
const ACCEPTED_REVIEW_OUTCOMES = new Set(["ACCEPTED", "ACCEPTED_WITH_LIMITATIONS"]);
const RESOLVED_CONFLICT_STATES = new Set(["NONE", "RESOLVED_EXTERNALLY"]);
const ACTIVE_STATES = new Set(["ACTIVE", "RESTRICTED"]);

function isObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function uniqueStrings(values = []) {
  return [...new Set(
    (Array.isArray(values) ? values : [])
      .filter((value) => typeof value === "string" && value.trim())
      .map((value) => value.trim()),
  )];
}

function normalizedToken(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function artifactTargetsSubject(artifact, subjectRef) {
  if (!subjectRef) return true;
  const refs = (Array.isArray(artifact.targets) ? artifact.targets : [])
    .filter((target) => isObject(target) && normalizedToken(target.targetType) === "SUBJECT")
    .map((target) => target.targetRef)
    .filter(Boolean);
  return refs.includes(subjectRef);
}

function artifactTargetsRequestedConcept(artifact, requestedTargets) {
  if (requestedTargets.length === 0) return true;
  const targetRefs = (Array.isArray(artifact.targets) ? artifact.targets : [])
    .filter((target) => isObject(target))
    .map((target) => target.targetRef)
    .filter(Boolean);
  const classifications = [
    ...(Array.isArray(artifact.classification?.domains) ? artifact.classification.domains : []),
    ...(Array.isArray(artifact.classification?.categories) ? artifact.classification.categories : []),
    ...(Array.isArray(artifact.classification?.tags) ? artifact.classification.tags : []),
  ];
  const represented = new Set([...targetRefs, ...classifications].map((value) => String(value).trim().toLowerCase()));
  return requestedTargets.some((value) => represented.has(value.toLowerCase()));
}

function inspectArtifact(artifact, { subjectRef, requestedTargets }) {
  const blockers = [];
  if (!isObject(artifact)) {
    return { eligible: false, evidenceId: null, sourceRefs: [], blockers: ["INVALID_EVIDENCE_ARTIFACT"] };
  }
  const evidenceId = typeof artifact.evidenceId === "string" && artifact.evidenceId.trim() ? artifact.evidenceId.trim() : null;
  const sourceRefs = uniqueStrings(artifact.sourceRefs);
  const state = normalizedToken(artifact.state);
  const verification = normalizedToken(artifact.verification?.state);
  const reviewOutcome = normalizedToken(artifact.review?.outcome);
  const conflictState = normalizedToken(artifact.conflicts?.state);

  if (!evidenceId) blockers.push("EVIDENCE_ID_REQUIRED");
  if (sourceRefs.length === 0) blockers.push("SOURCE_REFERENCE_REQUIRED");
  if (!ACTIVE_STATES.has(state)) blockers.push("EVIDENCE_NOT_ACTIVE");
  if (!VERIFIED_STATES.has(verification)) blockers.push("EVIDENCE_NOT_VERIFIED");
  if (!ACCEPTED_REVIEW_OUTCOMES.has(reviewOutcome)) blockers.push("EVIDENCE_REVIEW_NOT_ACCEPTED");
  if (!RESOLVED_CONFLICT_STATES.has(conflictState)) blockers.push("EVIDENCE_CONFLICT_UNRESOLVED");
  if (!artifactTargetsSubject(artifact, subjectRef)) blockers.push("SUBJECT_TARGET_MISMATCH");
  if (!artifactTargetsRequestedConcept(artifact, requestedTargets)) blockers.push("DOMAIN_OR_TRAIT_TARGET_MISMATCH");

  return Object.freeze({
    eligible: blockers.length === 0,
    evidenceId,
    sourceRefs: Object.freeze(sourceRefs),
    state,
    verification,
    reviewOutcome,
    conflictState,
    blockers: Object.freeze(blockers),
  });
}

export function projectCanonicalPlayerDomainEvidence({
  domain,
  subjectRef = null,
  position = null,
  targetRefs = [],
  evidenceArtifacts = [],
  derivationMethod = null,
  derivationVersion = null,
  confidenceMethod = null,
} = {}) {
  if (!SUPPORTED_DOMAINS.has(domain)) throw new TypeError("Unsupported canonical player-intelligence domain.");
  const requestedTargets = uniqueStrings(targetRefs);
  const artifacts = Array.isArray(evidenceArtifacts) ? evidenceArtifacts : [];
  const inspected = artifacts.map((artifact) => inspectArtifact(artifact, { subjectRef, requestedTargets }));
  const eligible = inspected.filter((item) => item.eligible);
  const rejected = inspected.filter((item) => !item.eligible);
  const evidenceRefs = uniqueStrings(eligible.map((item) => item.evidenceId));
  const sourceRefs = uniqueStrings(eligible.flatMap((item) => item.sourceRefs));
  const unresolvedConflicts = uniqueStrings(
    rejected
      .filter((item) => item.blockers.includes("EVIDENCE_CONFLICT_UNRESOLVED"))
      .map((item) => item.evidenceId || "UNIDENTIFIED_EVIDENCE"),
  );
  const missingEvidence = [];
  if (artifacts.length === 0) missingEvidence.push("NO_EVIDENCE_ARTIFACTS_SUPPLIED");
  if (eligible.length === 0 && artifacts.length > 0) missingEvidence.push("NO_CANONICALLY_ELIGIBLE_EVIDENCE");
  if (!subjectRef) missingEvidence.push("SUBJECT_REFERENCE_NOT_DECLARED");
  if ((domain === "playerTraits" || domain === "footballIQ") && !position) missingEvidence.push("POSITION_NOT_DECLARED");

  const readiness = createCanonicalDomainEvidenceReadiness({
    domain,
    evidenceRefs,
    sourceRefs,
    verifiedEvidenceCount: eligible.length,
    unresolvedConflicts,
    missingEvidence,
    derivationMethod,
    derivationVersion,
    confidenceMethod,
    positionAware: Boolean(position),
  });

  return Object.freeze({
    version: CANONICAL_PLAYER_DOMAIN_EVIDENCE_PROJECTION_VERSION,
    domain,
    subjectRef,
    position,
    targetRefs: Object.freeze(requestedTargets),
    evidenceRefs: Object.freeze(evidenceRefs),
    sourceRefs: Object.freeze(sourceRefs),
    eligibleEvidenceCount: eligible.length,
    rejectedEvidenceCount: rejected.length,
    eligible: Object.freeze(eligible),
    rejected: Object.freeze(rejected),
    missingEvidence: Object.freeze(missingEvidence),
    readiness,
    canonicalScoreProduced: false,
    score: null,
  });
}

export default { projectCanonicalPlayerDomainEvidence };
