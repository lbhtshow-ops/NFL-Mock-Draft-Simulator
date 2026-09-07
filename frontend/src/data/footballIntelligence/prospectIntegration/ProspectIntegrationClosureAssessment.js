import { enrichmentRecords } from "../fid/prospectDatabase/phase2A/sprint2A_3C/enrichmentData.js";
import { normalizeProspectPosition, listSupportedProspectPositions } from "../../../engines/playerEvaluation/prospectModels/registry/ProspectModelRegistry.js";
import { getCanonicalApplicationProspectSourceDiagnostics } from "../prospectCatalog/CanonicalApplicationProspectSource.js";

export const PROSPECT_INTEGRATION_CLOSURE_ASSESSMENT_VERSION = "FIE-PROSPECT-INTEGRATION-CLOSURE-ASSESSMENT-1.0.0";

const REPRESENTATIVE_SLUGS = Object.freeze([
  "dj-lagway",
  "jeremiah-smith",
  "jordan-seaton",
  "colin-simmons",
  "sammy-brown",
  "kj-bolden",
]);

const slugFromRef = (ref) => String(ref || "").split(":").at(-1) || null;

function assessRecord(record) {
  const official = record?.position?.official || null;
  const normalized = normalizeProspectPosition(official);
  const model = normalized.canonicalPosition
    ? listSupportedProspectPositions().find((entry) => entry.position === normalized.canonicalPosition) || null
    : null;
  const blockers = [];
  if (!record?.sourceRefs?.length) blockers.push("SOURCE_REFS_REQUIRED");
  if (!record?.evidenceRefs?.length) blockers.push("EVIDENCE_REFS_REQUIRED");
  if (record?.eligibilityReview?.declarationStatus !== "DECLARATION_RESOLVED") blockers.push("DECLARATION_UNRESOLVED");
  if (!record?.promotionAuthorized) blockers.push("PROMOTION_NOT_AUTHORIZED");
  if (!record?.persistenceAuthorized) blockers.push("PERSISTENCE_NOT_AUTHORIZED");
  if (!record?.canonicalIdentifiers?.profileId) blockers.push("CANONICAL_IDENTIFIER_REQUIRED");
  if (!normalized.canonicalPosition) blockers.push(normalized.reason || "POSITION_NOT_CANONICAL");
  if (normalized.canonicalPosition && !model?.implemented) blockers.push("POSITION_MODEL_NOT_IMPLEMENTED");
  blockers.push("CANONICAL_DOMAIN_INTELLIGENCE_NOT_DERIVED_FROM_RAW_EVIDENCE");
  return Object.freeze({
    candidateRef: record.candidateRef,
    slug: slugFromRef(record.candidateRef),
    displayName: record.scouting?.declarations?.[0]?.statement?.split(" has documented")[0] || slugFromRef(record.candidateRef),
    officialPosition: official,
    canonicalPosition: normalized.canonicalPosition,
    positionStatus: normalized.reason,
    modelImplemented: Boolean(model?.implemented),
    mappingReadiness: record.mappingReadiness,
    declarationStatus: record.eligibilityReview?.declarationStatus || null,
    sourceRefCount: record.sourceRefs?.length || 0,
    evidenceRefCount: record.evidenceRefs?.length || 0,
    liveActivationEligible: false,
    blockers: Object.freeze(blockers),
  });
}

export function getProspectIntegrationClosureAssessment() {
  const records = enrichmentRecords.map(assessRecord);
  const representative = records.filter((record) => REPRESENTATIVE_SLUGS.includes(record.slug));
  const sourceDiagnostics = getCanonicalApplicationProspectSourceDiagnostics();
  return Object.freeze({
    contract: "ProspectIntegrationClosureAssessment",
    version: PROSPECT_INTEGRATION_CLOSURE_ASSESSMENT_VERSION,
    cohortCount: records.length,
    representativeCount: representative.length,
    records: Object.freeze(records),
    representative: Object.freeze(representative),
    liveCanonicalMappings: sourceDiagnostics.activeCount,
    preparationAutoPromotion: sourceDiagnostics.preparationRecordsPromotedImplicitly,
    closureDecision: "INT3_INFRASTRUCTURE_COMPLETE_HANDOFF_TO_INT4_REQUIRED",
    nextBoundary: "INT4_UNIVERSAL_PLAYER_EVALUATION_MUST_DERIVE_CANONICAL_DOMAIN_INTELLIGENCE_FROM_GOVERNED_EVIDENCE",
    liveActivationAuthorized: false,
    limitations: Object.freeze([
      "INT-3D does not issue canonical identifiers or authorize promotion.",
      "Raw roster, production, and scouting evidence is not converted into model-domain scores by this assessment.",
      "Ambiguous source positions remain unresolved until governed identity/position review establishes a canonical position.",
    ]),
  });
}

export default Object.freeze({ getProspectIntegrationClosureAssessment });
