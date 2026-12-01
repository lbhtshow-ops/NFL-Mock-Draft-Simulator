import {
  G2C_1C3_SOURCES,
  createG2C1C3DirectEvidenceLedger,
  createG2C1C3AcquisitionState,
} from "./CanonicalDirectGovernedSchemeRoleEvidenceG2C1C3.js";

export const G2C_1C4_NORMALIZED_SCHEME_ROLE_EVIDENCE_VERSION =
  "FIE-G2C-1C4-NORMALIZED-SCHEME-ROLE-EVIDENCE-1.0.0";

const VALID_STATES = Object.freeze(["SUPPORTED","PARTIALLY_SUPPORTED","UNRESOLVED","CONTRADICTED"]);

function normalizeEvidence(e) {
  const source = Object.values(G2C_1C3_SOURCES).find(s=>s.sourceRef===e.sourceRef);
  if (!source) throw new Error(`Unresolved sourceRef: ${e.sourceRef}`);
  return Object.freeze({
    evidenceRef:e.evidenceRef,
    subject:Object.freeze({displayName:e.displayName}),
    dimensionCode:e.dimensionCode,
    claim:e.claim,
    provenance:Object.freeze({
      sourceRef:e.sourceRef,
      sourceTitle:source.title,
      publisher:source.publisher,
      url:source.url,
      publishedAt:source.publishedAt,
      acquiredAt:source.acquiredAt,
      observedAtOrSeason:e.observedAtOrSeason,
    }),
    classification:Object.freeze({
      evidenceType:e.evidenceType,
      supportDirection:e.supportDirection,
      resolutionContribution:e.resolutionContribution,
    }),
    confidence:Object.freeze({
      value:e.confidence,
      semantics:"EVIDENCE_SUPPORT_CONFIDENCE_NOT_PLAYER_QUALITY",
    }),
    notes:e.notes,
  });
}

export function createNormalizedSchemeRoleEvidenceLedgerG2C1C4() {
  return Object.freeze(createG2C1C3DirectEvidenceLedger().map(normalizeEvidence));
}

export function createNormalizedSchemeRoleDimensionStatesG2C1C4() {
  const acquired=createG2C1C3AcquisitionState();
  const ledger=createNormalizedSchemeRoleEvidenceLedgerG2C1C4();
  return Object.freeze(acquired.map(item=>{
    const evidence=ledger.filter(e=>e.subject.displayName===item.displayName && e.dimensionCode===item.dimensionCode);
    const state=item.currentResolutionState;
    if(!VALID_STATES.includes(state)) throw new Error(`Invalid state: ${state}`);
    return Object.freeze({
      acquisitionKey:item.acquisitionKey,
      canonicalIdentifier:item.canonicalIdentifier,
      displayName:item.displayName,
      position:item.position,
      dimensionCode:item.dimensionCode,
      resolutionState:state,
      evidenceRefs:Object.freeze(evidence.map(e=>e.evidenceRef)),
      evidenceCount:evidence.length,
      provenanceComplete:evidence.every(e=>Boolean(e.provenance.sourceRef&&e.provenance.url&&e.provenance.acquiredAt)),
      confidenceSemantics:"EVIDENCE_SUPPORT_CONFIDENCE_NOT_PLAYER_QUALITY",
      eligibleForCompatibilityInput:state==="SUPPORTED"||state==="PARTIALLY_SUPPORTED",
    });
  }));
}

export function summarizeNormalizedSchemeRoleEvidenceG2C1C4(){
  const ledger=createNormalizedSchemeRoleEvidenceLedgerG2C1C4();
  const states=createNormalizedSchemeRoleDimensionStatesG2C1C4();
  const counts=states.reduce((a,x)=>(a[x.resolutionState]=(a[x.resolutionState]??0)+1,a),{});
  return Object.freeze({
    contract:"G2C1C4NormalizedSchemeRoleEvidenceSummary",
    version:G2C_1C4_NORMALIZED_SCHEME_ROLE_EVIDENCE_VERSION,
    evidenceRecordCount:ledger.length,
    dimensionCount:states.length,
    resolutionCounts:Object.freeze(counts),
    compatibilityInputEligibleDimensionCount:states.filter(x=>x.eligibleForCompatibilityInput).length,
    unresolvedDimensionCount:states.filter(x=>x.resolutionState==="UNRESOLVED").length,
    provenanceComplete:ledger.every(e=>Boolean(e.provenance.sourceRef&&e.provenance.url&&e.provenance.acquiredAt)),
    governance:Object.freeze({
      normalizationDoesNotChangeResolution:true,
      confidenceIsNotPlayerQuality:true,
      unresolvedEvidencePreserved:true,
      numericSchemeFitAuthorized:false,
      teamCompatibilityAuthorized:false,
      teamFitAuthorized:false,
      draftDecisionAuthorized:false,
      cpuDecisionAuthorized:false,
    }),
    nextGate:"G2C-1C5_FIVE_PROSPECT_SCHEME_ROLE_CLOSURE",
  });
}
