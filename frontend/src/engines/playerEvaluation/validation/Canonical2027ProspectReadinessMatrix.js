import { getCanonicalApplicationProspectSourceDiagnostics } from "../../../data/footballIntelligence/prospectCatalog/CanonicalApplicationProspectSource.js";
import { createReal2027ProspectCohortManifest } from "./Real2027ProspectCohortManifest.js";

export const CANONICAL_2027_PROSPECT_READINESS_MATRIX_CONTRACT = "Canonical2027ProspectReadinessMatrix";
export const CANONICAL_2027_PROSPECT_READINESS_MATRIX_VERSION = "FIE-INT4F-CANONICAL-2027-PROSPECT-READINESS-MATRIX-1.0.0";

export const INT4F_READINESS_STATES = Object.freeze({
  READY: "READY",
  PARTIAL: "PARTIAL",
  BLOCKED: "BLOCKED",
  NOT_AUTHORIZED: "NOT_AUTHORIZED",
});

const deepFreeze = (value, seen = new WeakSet()) => {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  Object.values(value).forEach((child) => deepFreeze(child, seen));
  return Object.freeze(value);
};

function readinessForProspect(prospect) {
  const applicationIdentityReady = Boolean(
    prospect?.applicationProspectRef && prospect?.displayName && prospect?.draftYear === 2027 && prospect?.canonicalPosition
  );
  const canonicalIdentityReady = Boolean(
    prospect?.canonicalIdentifier && prospect?.identityAuthority === "CANONICAL_FID_PROSPECT"
  );

  const blockers = [];
  if (!applicationIdentityReady) blockers.push("APPLICATION_IDENTITY_INCOMPLETE");
  if (!canonicalIdentityReady) blockers.push("CANONICAL_FID_MAPPING_REQUIRED");

  const canonicalEvidenceReady = canonicalIdentityReady;
  if (!canonicalEvidenceReady) blockers.push("CANONICAL_EVIDENCE_LINKAGE_REQUIRED");

  const domainState = canonicalEvidenceReady ? INT4F_READINESS_STATES.PARTIAL : INT4F_READINESS_STATES.BLOCKED;
  const domainBlockers = canonicalEvidenceReady
    ? ["REAL_DOMAIN_EVIDENCE_READINESS_MUST_BE_EVALUATED_BY_CANONICAL_DOMAIN_ENGINES"]
    : ["CANONICAL_FID_MAPPING_REQUIRED", "CANONICAL_EVIDENCE_LINKAGE_REQUIRED"];

  return {
    applicationProspectRef: prospect?.applicationProspectRef ?? null,
    displayName: prospect?.displayName ?? null,
    position: prospect?.validationPosition ?? prospect?.canonicalPosition ?? null,
    program: prospect?.program ?? null,
    intelligenceCoverage: prospect?.intelligenceCoverage ?? "UNAVAILABLE",
    applicationIdentity: {
      state: applicationIdentityReady ? INT4F_READINESS_STATES.READY : INT4F_READINESS_STATES.BLOCKED,
      ready: applicationIdentityReady,
    },
    canonicalIdentity: {
      state: canonicalIdentityReady ? INT4F_READINESS_STATES.READY : INT4F_READINESS_STATES.BLOCKED,
      ready: canonicalIdentityReady,
      canonicalIdentifier: prospect?.canonicalIdentifier ?? null,
    },
    canonicalEvidence: {
      state: canonicalEvidenceReady ? INT4F_READINESS_STATES.PARTIAL : INT4F_READINESS_STATES.BLOCKED,
      ready: false,
      evidenceRefs: [],
      sourceRefs: [],
    },
    domains: {
      playerTraits: { state: domainState, score: null, blockers: [...domainBlockers] },
      athleticism: { state: domainState, score: null, blockers: [...domainBlockers] },
      footballIQ: { state: domainState, score: null, blockers: [...domainBlockers] },
      production: { state: domainState, score: null, blockers: [...domainBlockers] },
    },
    playerEvaluation: {
      state: INT4F_READINESS_STATES.NOT_AUTHORIZED,
      grade: null,
      confidence: null,
      liveCanonicalDomainScoringAuthorized: false,
    },
    playerCaliber: {
      state: INT4F_READINESS_STATES.NOT_AUTHORIZED,
      grade: null,
      confidence: null,
    },
    executiveSummary: {
      state: INT4F_READINESS_STATES.NOT_AUTHORIZED,
      presentationRegrading: false,
    },
    blockers: [...new Set(blockers)],
  };
}

export function createCanonical2027ProspectReadinessMatrix() {
  const manifest = createReal2027ProspectCohortManifest();
  const activationDiagnostics = getCanonicalApplicationProspectSourceDiagnostics();
  const prospects = manifest.representativeCohort.map(readinessForProspect);
  const canonicalReadyCount = prospects.filter((entry) => entry.canonicalIdentity.ready).length;

  return deepFreeze({
    contract: CANONICAL_2027_PROSPECT_READINESS_MATRIX_CONTRACT,
    contractVersion: CANONICAL_2027_PROSPECT_READINESS_MATRIX_VERSION,
    draftYear: 2027,
    representativeCount: prospects.length,
    positionCoverageComplete: manifest.missingPositions.length === 0,
    prospects,
    summary: {
      applicationIdentityReadyCount: prospects.filter((entry) => entry.applicationIdentity.ready).length,
      canonicalIdentityReadyCount: canonicalReadyCount,
      canonicalEvidenceReadyCount: 0,
      liveEvaluationAuthorizedCount: 0,
      fabricatedGradeCount: prospects.filter((entry) => entry.playerEvaluation.grade != null || entry.playerCaliber.grade != null).length,
    },
    activation: {
      registryCount: activationDiagnostics.registryCount,
      activeCount: activationDiagnostics.activeCount,
      activationState: activationDiagnostics.activationState,
      requiresExplicitAuthorization: activationDiagnostics.requiresExplicitAuthorization,
      requiresEvidenceRefs: activationDiagnostics.requiresEvidenceRefs,
      requiresSourceRefs: activationDiagnostics.requiresSourceRefs,
    },
    governance: {
      missingCanonicalMappingIsPoorPlayerQuality: false,
      missingEvidenceMayFabricateGrade: false,
      representativeSelectionIsRanking: false,
      liveDomainMigrationAuthorized: false,
    },
  });
}

export default Object.freeze({ createCanonical2027ProspectReadinessMatrix });
