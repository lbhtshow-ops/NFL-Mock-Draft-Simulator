import { createCanonicalRealProspectIntelligenceCohort } from "../../prospectIntelligence/CanonicalRealProspectIntelligenceBoard.js";
import {
  createCanonicalProspectSchemeRoleEvidence,
} from "../CanonicalProspectSchemeRoleEvidenceContract.js";

export const CANONICAL_REAL_PROSPECT_SCHEME_ROLE_FOUNDATION_VERSION =
  "FIE-G2C-1B-REAL-PROSPECT-SCHEME-ROLE-FOUNDATION-1.0.0";

function projectGovernedSignals(record) {
  return Object.freeze(
    (record?.evaluation?.contributingComponents || []).map((component) =>
      Object.freeze({
        componentKey: component.key ?? null,
        score: component.score ?? null,
        confidence: component.confidence ?? null,
        evidenceLevel: component.evidenceLevel ?? null,
        interpretation: "PLAYER_EVALUATION_SIGNAL_ONLY_NOT_SCHEME_FIT",
      }),
    ),
  );
}

function createFoundationRecord(record) {
  return createCanonicalProspectSchemeRoleEvidence({
    canonicalIdentifier: record.canonicalIdentifier,
    canonicalProspectRef: record.canonicalProspectRef,
    displayName: record.identity?.displayName ?? null,
    position: record.identity?.position ?? null,
    program: record.identity?.program ?? null,
    governedSignals: projectGovernedSignals(record),
    sourceRefs: record.evidence?.sourceRefs,
    evidenceRefs: record.evidence?.evidenceRefs,
    governance: {
      currentFiePlayerEvaluationPreserved: true,
      existingEvidenceProjectedButNotOverinterpreted: true,
      directSchemeRoleEvidenceAcquisitionRequired: true,
    },
  });
}

export function createCanonicalRealProspectSchemeRoleEvidenceFoundation() {
  return Object.freeze(
    createCanonicalRealProspectIntelligenceCohort().map(createFoundationRecord),
  );
}

export function summarizeCanonicalRealProspectSchemeRoleEvidenceFoundation() {
  const records = createCanonicalRealProspectSchemeRoleEvidenceFoundation();
  const unresolvedDimensionCount = records.reduce(
    (sum, record) => sum + record.summary.unresolvedDimensionCount,
    0,
  );
  return Object.freeze({
    contract: "CanonicalRealProspectSchemeRoleEvidenceFoundationSummary",
    contractVersion: CANONICAL_REAL_PROSPECT_SCHEME_ROLE_FOUNDATION_VERSION,
    prospectCount: records.length,
    roleFamilies: Object.freeze(records.map((record) => record.roleFamily)),
    totalRequiredDimensionCount: records.reduce(
      (sum, record) => sum + record.summary.requiredDimensionCount,
      0,
    ),
    unresolvedDimensionCount,
    schemeFitEligibleProspectCount: records.filter((record) => record.schemeFitEligible).length,
    nextEvidenceGate: "G2C-1C_GOVERNED_PROSPECT_SCHEME_ROLE_EVIDENCE_ACQUISITION",
    governance: Object.freeze({
      schemeFitActivated: false,
      teamCompatibilityActivated: false,
      numericScoringActivated: false,
      teamDecisionInferenceActivated: false,
    }),
  });
}

export default Object.freeze({
  createCanonicalRealProspectSchemeRoleEvidenceFoundation,
  summarizeCanonicalRealProspectSchemeRoleEvidenceFoundation,
});
