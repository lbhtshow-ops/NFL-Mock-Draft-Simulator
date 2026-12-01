import { createExistingFidSchemeRoleReuseAudit } from "./CanonicalExistingFidSchemeRoleReuseAuditG2C1C1.js";

export const G2C_1C2_GOVERNED_SCHEME_ROLE_EVIDENCE_GAP_MANIFEST_VERSION =
  "FIE-G2C-1C2-GOVERNED-SCHEME-ROLE-EVIDENCE-GAP-MANIFEST-1.0.0";

const ACQUISITION_POLICY = Object.freeze({
  directClaimEvidenceRequired: true,
  sourceTraceabilityRequired: true,
  evidenceTraceabilityRequired: true,
  observedRoleMustBeSeparatedFromFitInference: true,
  partialResolutionAllowed: true,
  unresolvedAllowed: true,
  contradictionMustBePreserved: true,
  confidenceMustRepresentEvidenceSupportNotPlayerQuality: true,
  numericSchemeFitForbidden: true,
  teamCompatibilityForbidden: true,
  draftDecisionInferenceForbidden: true,
  cpuDecisionInferenceForbidden: true,
});

function makeGapItem(record, dimension) {
  return Object.freeze({
    acquisitionKey: `${record.canonicalIdentifier}::${dimension.code}`,
    canonicalIdentifier: record.canonicalIdentifier,
    displayName: record.displayName,
    position: record.position,
    dimensionCode: dimension.code,
    priorState: dimension.reuseState,
    requiredEvidence: Object.freeze({
      claimType: "POSITION_SPECIFIC_SCHEME_ROLE_OBSERVATION",
      question: dimension.question ?? dimension.label ?? dimension.code,
      minimumIndependentSourceCount: 1,
      preferredIndependentSourceCount: 2,
      sourceTypesAllowed: Object.freeze([
        "OFFICIAL_TEAM_OR_PROGRAM",
        "COACH_OR_PLAYER_PRIMARY_SOURCE",
        "REPUTABLE_SCOUTING_OR_ANALYSIS",
        "CHARTING_OR_FILM_OBSERVATION_WITH_METHOD",
      ]),
      prohibitedShortcuts: Object.freeze([
        "POSITION_ONLY_INFERENCE",
        "PLAYER_EVALUATION_GRADE_AS_FIT",
        "PRODUCTION_TOTAL_AS_ROLE",
        "MEASUREMENT_AS_ROLE",
        "CONSENSUS_RANK_AS_ROLE",
        "LEGACY_GRADE_OR_RANK",
      ]),
      requiredFields: Object.freeze([
        "claim",
        "sourceRef",
        "evidenceRef",
        "observedAtOrSeason",
        "evidenceType",
        "supportDirection",
        "confidence",
        "notes",
      ]),
    }),
    acceptableResolutionStates: Object.freeze([
      "SUPPORTED",
      "PARTIALLY_SUPPORTED",
      "UNRESOLVED",
      "CONTRADICTED",
    ]),
    currentResolutionState: "UNRESOLVED",
    acquisitionStatus: "REQUIRED",
  });
}

export function createGovernedSchemeRoleEvidenceGapManifest() {
  const audit = createExistingFidSchemeRoleReuseAudit();
  return Object.freeze(audit.flatMap((record) =>
    record.dimensions.map((dimension) => makeGapItem(record, dimension))
  ));
}

export function summarizeGovernedSchemeRoleEvidenceGapManifest() {
  const items = createGovernedSchemeRoleEvidenceGapManifest();
  const byProspect = {};
  const byPosition = {};
  for (const item of items) {
    byProspect[item.displayName] = (byProspect[item.displayName] ?? 0) + 1;
    byPosition[item.position] = (byPosition[item.position] ?? 0) + 1;
  }
  return Object.freeze({
    contract: "G2C1C2GovernedSchemeRoleEvidenceGapManifestSummary",
    version: G2C_1C2_GOVERNED_SCHEME_ROLE_EVIDENCE_GAP_MANIFEST_VERSION,
    acquisitionItemCount: items.length,
    byProspect: Object.freeze(byProspect),
    byPosition: Object.freeze(byPosition),
    acquisitionPolicy: ACQUISITION_POLICY,
    currentResolvedCount: 0,
    currentUnresolvedCount: items.length,
    nextGate: "G2C-1C3_DIRECT_GOVERNED_SCHEME_ROLE_EVIDENCE_ACQUISITION",
  });
}

export default Object.freeze({
  createGovernedSchemeRoleEvidenceGapManifest,
  summarizeGovernedSchemeRoleEvidenceGapManifest,
});
