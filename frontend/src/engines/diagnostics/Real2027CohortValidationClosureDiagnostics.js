import { createReal2027ProspectCohortManifest } from "../playerEvaluation/validation/Real2027ProspectCohortManifest.js";
import { createCanonical2027ProspectReadinessMatrix } from "../playerEvaluation/validation/Canonical2027ProspectReadinessMatrix.js";
import { createINT4PlayerIntelligenceClosureDecision } from "../playerEvaluation/validation/INT4PlayerIntelligenceClosureContract.js";

export const REAL_2027_COHORT_VALIDATION_CLOSURE_DIAGNOSTICS_VERSION = "FIE-INT4F-REAL-2027-COHORT-VALIDATION-CLOSURE-DIAGNOSTICS-1.0.0";

const EXPECTED_POSITIONS = ["QB", "RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S"];
const assert = (condition, message) => { if (!condition) throw new Error(message); };

export function runReal2027CohortValidationClosureDiagnostics() {
  const cases = [];
  const check = (name, fn) => {
    try { fn(); cases.push({ name, passed: true, error: null }); }
    catch (error) { cases.push({ name, passed: false, error: error?.message ?? String(error) }); }
  };

  const manifest = createReal2027ProspectCohortManifest();
  const matrix = createCanonical2027ProspectReadinessMatrix();
  const closure = createINT4PlayerIntelligenceClosureDecision();

  check("real-2027-application-cohort-is-nonempty", () => assert(manifest.applicationCatalogCount > 0, "2027 application cohort is empty."));
  check("validation-cohort-covers-eleven-implemented-positions", () => assert(manifest.representativeCount === 11, `Expected 11 representatives, found ${manifest.representativeCount}.`));
  check("no-implemented-position-is-missing", () => assert(manifest.missingPositions.length === 0, `Missing positions: ${manifest.missingPositions.join(", ")}.`));
  check("representative-positions-match-model-coverage", () => assert(JSON.stringify(manifest.implementedPositions) === JSON.stringify(EXPECTED_POSITIONS), "Implemented position set changed."));
  check("representative-selection-is-not-ranking", () => assert(manifest.limitations.some((entry) => entry.includes("does not imply LBHT ranking")), "Ranking guardrail missing."));
  check("manifest-cannot-authorize-activation", () => assert(manifest.canonicalActivationAuthorizedByManifest === false, "Manifest authorized canonical activation."));

  check("canonical-live-registry-remains-empty", () => assert(matrix.activation.registryCount === 0 && matrix.activation.activeCount === 0, "Real canonical mappings unexpectedly active."));
  check("canonical-source-fails-closed", () => assert(matrix.activation.activationState === "FAIL_CLOSED_NO_CANONICAL_MAPPINGS", "Canonical source did not fail closed."));
  check("explicit-authorization-remains-required", () => assert(matrix.activation.requiresExplicitAuthorization === true, "Explicit mapping authorization requirement changed."));
  check("evidence-and-source-refs-remain-required", () => assert(matrix.activation.requiresEvidenceRefs === true && matrix.activation.requiresSourceRefs === true, "Canonical activation evidence requirements changed."));

  check("all-representatives-have-application-identity", () => assert(matrix.summary.applicationIdentityReadyCount === 11, "Representative application identity coverage incomplete."));
  check("application-identity-does-not-become-canonical-identity", () => assert(matrix.summary.canonicalIdentityReadyCount === 0, "Application identities were implicitly promoted."));
  check("canonical-evidence-readiness-does-not-fabricate", () => assert(matrix.summary.canonicalEvidenceReadyCount === 0, "Canonical evidence readiness was invented."));
  check("no-real-cohort-grade-is-fabricated", () => assert(matrix.summary.fabricatedGradeCount === 0, "A grade was fabricated for an unactivated real prospect."));
  check("no-live-real-cohort-evaluation-is-authorized", () => assert(matrix.summary.liveEvaluationAuthorizedCount === 0, "Live real-cohort evaluation was authorized."));

  check("four-canonical-domains-remain-explicit", () => assert(matrix.prospects.every((entry) => JSON.stringify(Object.keys(entry.domains)) === JSON.stringify(["playerTraits", "athleticism", "footballIQ", "production"])), "Canonical domain boundary changed."));
  check("all-domain-scores-remain-null-when-canonical-mapping-is-missing", () => assert(matrix.prospects.every((entry) => Object.values(entry.domains).every((domain) => domain.score === null)), "A domain score was invented."));
  check("missing-canonical-mapping-is-not-poor-quality", () => assert(matrix.governance.missingCanonicalMappingIsPoorPlayerQuality === false, "Missing mapping was treated as poor player quality."));
  check("live-domain-migration-remains-disabled", () => assert(matrix.governance.liveDomainMigrationAuthorized === false, "Live domain migration was enabled."));

  check("int4-architecture-closure-does-not-require-mass-research", () => assert(closure.interpretation.architectureClosureRequiresFull2027ResearchPopulation === false, "INT-4 closure incorrectly requires complete class research."));
  check("int4-real-cohort-fail-closed-gate-passes", () => assert(closure.gates.realCohortCoverageReady && closure.gates.failClosedGovernanceValidated, "INT-4F real-cohort gate failed."));
  check("research-population-remains-explicitly-incomplete", () => assert(closure.gates.researchPopulationReady === false, "Research population unexpectedly declared ready."));
  check("int4-closure-decision-is-explicit", () => assert(closure.int4Closable === true && closure.decision === "INT4_PLAYER_INTELLIGENCE_ARCHITECTURE_COMPLETE_REAL_COHORT_FAIL_CLOSED_VALIDATED", "INT-4 closure decision changed."));
  check("handoff-to-int5-is-explicit", () => assert(closure.trackedHandoff.nextDevelopmentSprint === "INT5_ROSTER_INTELLIGENCE_DYNAMIC_TEAM_NEEDS", "INT-5 handoff missing."));

  const passed = cases.filter((entry) => entry.passed).length;
  return {
    suite: "INT-4F Real 2027 Cohort Validation & INT-4 Closure Diagnostics",
    version: REAL_2027_COHORT_VALIDATION_CLOSURE_DIAGNOSTICS_VERSION,
    status: passed === cases.length ? "PASS" : "FAIL",
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
    cohort: {
      applicationCatalogCount: manifest.applicationCatalogCount,
      representativeCount: manifest.representativeCount,
      implementedPositions: manifest.implementedPositions,
      unresolvedPositionCount: manifest.unresolvedPositionCount,
    },
    readiness: matrix.summary,
    activation: matrix.activation,
    closure: {
      decision: closure.decision,
      int4Closable: closure.int4Closable,
      gates: closure.gates,
      next: closure.trackedHandoff.nextDevelopmentSprint,
      researchPopulationWorkstream: closure.trackedHandoff.researchPopulationWorkstream,
      liveDomainMigration: closure.trackedHandoff.liveDomainMigration,
    },
  };
}

export default Object.freeze({ runReal2027CohortValidationClosureDiagnostics });
