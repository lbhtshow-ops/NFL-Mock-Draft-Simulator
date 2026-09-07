import { CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY } from "../playerEvaluation/universal/CanonicalPlayerDomainDerivationPolicy.js";
import { createCanonicalDomainEvidenceReadiness } from "../playerEvaluation/universal/CanonicalDomainEvidenceReadinessContract.js";

export function runCanonicalDomainDerivationGovernanceDiagnostics() {
  const p = CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY;
  const governed = createCanonicalDomainEvidenceReadiness({ domain: "playerTraits", evidenceRefs: ["e1"], sourceRefs: ["s1"], verifiedEvidenceCount: 2, derivationMethod: "TRAIT_EVIDENCE_AGGREGATION", derivationVersion: "1", confidenceMethod: "COVERAGE_DIVERSITY", positionAware: true });
  const noEvidence = createCanonicalDomainEvidenceReadiness({ domain: "footballIQ", sourceRefs: ["s1"], verifiedEvidenceCount: 1, derivationMethod: "IQ", derivationVersion: "1", confidenceMethod: "C", positionAware: true });
  const conflict = createCanonicalDomainEvidenceReadiness({ domain: "athleticism", evidenceRefs: ["e1"], sourceRefs: ["s1"], verifiedEvidenceCount: 1, unresolvedConflicts: ["timing"], derivationMethod: "ATH", derivationVersion: "1", confidenceMethod: "C" });
  const noPosition = createCanonicalDomainEvidenceReadiness({ domain: "footballIQ", evidenceRefs: ["e1"], sourceRefs: ["s1"], verifiedEvidenceCount: 1, derivationMethod: "IQ", derivationVersion: "1", confidenceMethod: "C" });
  const cases = [
    ["evidence-is-asset-grades-are-outputs", p.principle === "EVIDENCE_IS_THE_ASSET_GRADES_ARE_OUTPUTS"],
    ["traits-remain-transitional-until-derived", p.domains.playerTraits.canonicalDerivationReady === false],
    ["athletic-facts-do-not-equal-athletic-quality", p.domains.athleticism.currentAuthority === "CANONICAL_FACTUAL_EVIDENCE_REPORT" && p.domains.athleticism.canonicalDerivationReady === false],
    ["football-iq-authored-scores-not-canonical-by-default", p.domains.footballIQ.canonicalDerivationReady === false],
    ["canonical-derivation-requires-verification", p.evidenceRules.verificationRequiredForCanonicalDerivation === true],
    ["canonical-derivation-requires-provenance", p.evidenceRules.provenanceRequired === true],
    ["canonical-derivation-requires-evidence-refs", p.evidenceRules.evidenceReferencesRequired === true],
    ["missing-evidence-does-not-equal-poor-quality", p.evidenceRules.missingEvidenceMayDirectlyReduceQuality === false],
    ["consensus-cannot-directly-set-trait-score", p.evidenceRules.consensusMayDirectlySetTraitScore === false],
    ["recognition-cannot-directly-set-trait-score", p.evidenceRules.recognitionMayDirectlySetTraitScore === false],
    ["confidence-remains-separate-from-quality", p.confidenceRules.confidenceIsQuality === false],
    ["governed-readiness-can-authorize-derivation", governed.canonicalDerivationAuthorized === true],
    ["missing-evidence-reference-blocks-derivation", noEvidence.blockers.includes("EVIDENCE_REFERENCES_REQUIRED")],
    ["unresolved-conflict-blocks-derivation", conflict.blockers.includes("UNRESOLVED_EVIDENCE_CONFLICTS")],
    ["football-iq-requires-position-aware-derivation", noPosition.blockers.includes("POSITION_AWARE_DERIVATION_REQUIRED")],
    ["legacy-athletic-modeled-scores-are-calibration-only", p.domains.athleticism.legacyModeledScoresMayBeCalibrationOnly === true],
    ["legacy-trait-scores-are-calibration-only", p.domains.playerTraits.legacyScoresMayBeCalibrationOnly === true],
    ["legacy-football-iq-scores-are-calibration-only", p.domains.footballIQ.legacyScoresMayBeCalibrationOnly === true],
  ].map(([name, passed]) => ({ name, passed: Boolean(passed) }));
  const passed = cases.filter((item) => item.passed).length;
  return { suite: "Canonical Domain Derivation Governance Diagnostics", version: "FIE-CANONICAL-DOMAIN-DERIVATION-GOVERNANCE-DIAGNOSTICS-1.0.0", status: passed === cases.length ? "PASS" : "FAIL", total: cases.length, passed, failed: cases.length - passed, cases, handoff: { next: "INT4B_DERIVATION_IMPLEMENTATION_REQUIRES_GOVERNED_EVIDENCE_PROJECTION", productionContextualization: "INT4C" } };
}

export default runCanonicalDomainDerivationGovernanceDiagnostics;
