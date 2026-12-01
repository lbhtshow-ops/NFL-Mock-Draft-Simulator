import { createCanonicalRealProspectSchemeRoleEvidenceFoundation } from "./CanonicalRealProspectSchemeRoleEvidenceFoundation.js";
import {
  enrichmentRecords,
  sourceRecords,
  evidenceRecords,
} from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/sprint2A_3C/enrichmentData.js";

export const G2C_1C1_EXISTING_FID_SCHEME_ROLE_REUSE_AUDIT_VERSION =
  "FIE-G2C-1C1-EXISTING-FID-SCHEME-ROLE-REUSE-AUDIT-1.0.0";

const SLUG_BY_NAME = Object.freeze({
  "Jeremiah Smith": "jeremiah-smith",
  "DJ Lagway": "dj-lagway",
  "Jordan Seaton": "jordan-seaton",
  "Cam Coleman": "cam-coleman",
  "Colin Simmons": "colin-simmons",
});

function refsForSlug(slug) {
  const candidateRef = `intake-candidate:2027:${slug}`;
  const enrichment = enrichmentRecords.find((record) => record.candidateRef === candidateRef) ?? null;
  const sources = sourceRecords.filter((source) => source.sourceRef?.includes(`:${slug}:`));
  const evidence = evidenceRecords.filter((item) => item.candidateRef === candidateRef);
  return { enrichment, sources, evidence };
}

function auditRecord(foundation) {
  const slug = SLUG_BY_NAME[foundation.displayName];
  const { enrichment, sources, evidence } = refsForSlug(slug);

  const reusable = [];
  const contextOnly = [];
  for (const item of evidence) {
    // Existing 2A-3C evidence is bounded to program, measurement, production,
    // testing, eligibility, or a generic role/scouting corroboration. None
    // resolves a 1B position-specific scheme dimension without overinterpretation.
    contextOnly.push(Object.freeze({
      evidenceRef: item.evidenceRef,
      sourceRef: item.sourceRef,
      classification: item.classification,
      disposition: "CONTEXT_ONLY_NOT_SCHEME_DIMENSION_EVIDENCE",
    }));
  }

  const dimensions = Object.freeze(foundation.dimensions.map((dimension) =>
    Object.freeze({
      code: dimension.code,
      priorState: dimension.state,
      reuseState: "UNRESOLVED",
      reusableEvidenceRefs: Object.freeze([]),
      reason: "NO_ACCEPTED_EXISTING_FID_CLAIM_RESOLVES_THIS_POSITION_SPECIFIC_SCHEME_ROLE_DIMENSION",
    })
  ));

  return Object.freeze({
    canonicalIdentifier: foundation.canonicalIdentifier,
    displayName: foundation.displayName,
    position: foundation.position,
    slug,
    historicalEnrichmentPresent: Boolean(enrichment),
    historicalSourceCount: sources.length,
    historicalEvidenceCount: evidence.length,
    reusableSchemeEvidenceCount: reusable.length,
    contextOnlyEvidence: Object.freeze(contextOnly),
    dimensions,
    unresolvedDimensionCount: dimensions.length,
    directAcquisitionRequired: true,
    governance: Object.freeze({
      genericPositionRoleNotPromotedToSchemeDimension: true,
      productionNotPromotedToSchemeDimension: true,
      measurementNotPromotedToSchemeDimension: true,
      externalGenericRoleCorroborationNotPromotedWithoutClaimDetail: true,
      noWebClaimsAdded: true,
      noNumericFitDerived: true,
      noTeamCompatibilityDerived: true,
    }),
  });
}

export function createExistingFidSchemeRoleReuseAudit() {
  return Object.freeze(
    createCanonicalRealProspectSchemeRoleEvidenceFoundation().map(auditRecord),
  );
}

export function summarizeExistingFidSchemeRoleReuseAudit() {
  const records = createExistingFidSchemeRoleReuseAudit();
  const dimensionCount = records.reduce((sum, record) => sum + record.dimensions.length, 0);
  const reusableSchemeEvidenceCount = records.reduce((sum, record) => sum + record.reusableSchemeEvidenceCount, 0);
  const historicalEvidenceCount = records.reduce((sum, record) => sum + record.historicalEvidenceCount, 0);
  return Object.freeze({
    contract: "G2C1C1ExistingFidSchemeRoleReuseAuditSummary",
    version: G2C_1C1_EXISTING_FID_SCHEME_ROLE_REUSE_AUDIT_VERSION,
    prospectCount: records.length,
    dimensionCount,
    historicalEvidenceCount,
    reusableSchemeEvidenceCount,
    unresolvedDimensionCount: dimensionCount,
    conclusion: "DIRECT_POSITION_SPECIFIC_SCHEME_ROLE_EVIDENCE_ACQUISITION_REQUIRED",
    nextGate: "G2C-1C2_GOVERNED_SCHEME_ROLE_EVIDENCE_GAP_MANIFEST",
  });
}

export default Object.freeze({
  createExistingFidSchemeRoleReuseAudit,
  summarizeExistingFidSchemeRoleReuseAudit,
});
