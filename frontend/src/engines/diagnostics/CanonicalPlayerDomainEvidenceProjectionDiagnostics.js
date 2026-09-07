import { projectCanonicalPlayerDomainEvidence } from "../playerEvaluation/universal/CanonicalPlayerDomainEvidenceProjection.js";

function evidence(overrides = {}) {
  return {
    evidenceId: "evidence:1",
    sourceRefs: ["source:1"],
    state: "ACTIVE",
    verification: { state: "VERIFIED" },
    review: { outcome: "ACCEPTED" },
    conflicts: { state: "NONE" },
    classification: { domains: ["PLAYER_TRAITS"], categories: [], tags: ["processing"] },
    targets: [
      { targetType: "SUBJECT", targetRef: "player:1" },
      { targetType: "TRAIT", targetRef: "processing" },
    ],
    ...overrides,
  };
}

function project(overrides = {}) {
  return projectCanonicalPlayerDomainEvidence({
    domain: "playerTraits",
    subjectRef: "player:1",
    position: "QB",
    targetRefs: ["processing"],
    evidenceArtifacts: [evidence()],
    derivationMethod: "TRAIT_EVIDENCE_METHOD",
    derivationVersion: "1.0.0",
    confidenceMethod: "EVIDENCE_COVERAGE_CONFIDENCE",
    ...overrides,
  });
}

export function runCanonicalPlayerDomainEvidenceProjectionDiagnostics() {
  const cases = [];
  const check = (name, passed) => cases.push({ name, passed: Boolean(passed) });

  const ready = project();
  check("verified-reviewed-active-evidence-is-eligible", ready.eligibleEvidenceCount === 1);
  check("eligible-projection-preserves-evidence-reference", ready.evidenceRefs[0] === "evidence:1");
  check("eligible-projection-preserves-source-provenance", ready.sourceRefs[0] === "source:1");
  check("eligible-projection-can-authorize-governed-derivation", ready.readiness.canonicalDerivationAuthorized === true);
  check("projection-never-produces-player-quality-score", ready.score === null && ready.canonicalScoreProduced === false);

  check("unverified-evidence-is-rejected", project({ evidenceArtifacts: [evidence({ verification: { state: "PENDING_REVIEW" } })] }).eligibleEvidenceCount === 0);
  check("unreviewed-evidence-is-rejected", project({ evidenceArtifacts: [evidence({ review: { outcome: "NO_DECISION" } })] }).eligibleEvidenceCount === 0);
  check("draft-evidence-is-rejected", project({ evidenceArtifacts: [evidence({ state: "DRAFT" })] }).eligibleEvidenceCount === 0);
  check("missing-source-provenance-is-rejected", project({ evidenceArtifacts: [evidence({ sourceRefs: [] })] }).eligibleEvidenceCount === 0);
  check("unresolved-conflict-blocks-readiness", project({ evidenceArtifacts: [evidence({ conflicts: { state: "UNRESOLVED" } })] }).readiness.canonicalDerivationAuthorized === false);
  check("subject-mismatch-is-rejected", project({ evidenceArtifacts: [evidence({ targets: [{ targetType: "SUBJECT", targetRef: "player:2" }, { targetType: "TRAIT", targetRef: "processing" }] })] }).eligibleEvidenceCount === 0);
  check("trait-target-mismatch-is-rejected", project({ targetRefs: ["decision_making"] }).eligibleEvidenceCount === 0);
  check("missing-position-blocks-trait-derivation", project({ position: null }).readiness.canonicalDerivationAuthorized === false);
  check("missing-position-blocks-football-iq-derivation", project({ domain: "footballIQ", position: null, targetRefs: [] }).readiness.canonicalDerivationAuthorized === false);
  check("athletic-evidence-does-not-require-position-awareness", project({ domain: "athleticism", position: null, targetRefs: [] }).readiness.canonicalDerivationAuthorized === true);
  check("missing-derivation-method-blocks-readiness", project({ derivationMethod: null }).readiness.canonicalDerivationAuthorized === false);
  check("missing-confidence-method-blocks-readiness", project({ confidenceMethod: null }).readiness.canonicalDerivationAuthorized === false);
  check("no-evidence-fails-closed-without-fabricated-score", project({ evidenceArtifacts: [] }).readiness.canonicalDerivationAuthorized === false && project({ evidenceArtifacts: [] }).score === null);

  const failed = cases.filter((item) => !item.passed).length;
  return {
    suite: "Canonical Player Domain Evidence Projection Diagnostics",
    version: "FIE-CANONICAL-PLAYER-DOMAIN-EVIDENCE-PROJECTION-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: cases.length,
    passed: cases.length - failed,
    failed,
    cases,
    handoff: {
      next: "INT4B_CONTROLLED_DOMAIN_DERIVATION_METHODS",
      scoringActivated: false,
      liveConsumerMigration: false,
    },
  };
}

export default { runCanonicalPlayerDomainEvidenceProjectionDiagnostics };
