import { DATA_STATES } from "../contracts/IntelligenceResultContract.js";
import {
  PRODUCTION_COMPLETENESS,
  PRODUCTION_SAMPLE_STATUS,
  createProductionInput,
} from "../production/ProductionInputProjection.js";
import { getCanonicalProductionIntelligenceResult } from "../production/CanonicalProductionEngine.js";
import {
  CONTEXTUAL_PRODUCTION_STATUS,
  isContextualProductionResult,
} from "../production/contextual/ContextualProductionContract.js";
import {
  getPositionProductionSpecification,
  getProductionSpecificationCoverage,
} from "../production/contextual/PositionProductionSpecificationRegistry.js";
import { deriveQBContextualProduction } from "../production/contextual/QBContextualProductionDerivation.js";
import { deriveContextualProduction } from "../production/contextual/ContextualProductionService.js";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function input(overrides = {}) {
  return createProductionInput({
    playerContext: {
      available: true,
      playerId: "prospect:test-qb",
      position: "QB",
      competition: { level: "FBS" },
      careerStage: "DRAFT_PROSPECT",
      frameworkVersion: "1.0.0",
    },
    evidenceState: DATA_STATES.AVAILABLE,
    objectiveEvidence: {
      season: { year: 2025, school: "Test University", games: 10, starts: 2 },
      offense: {
        passing: {
          completions: 61,
          attempts: 90,
          completionPercentage: 67.8,
          passingYards: 939,
          touchdowns: 9,
          interceptions: 2,
          yardsPerAttempt: 10.4,
        },
        rushing: { attempts: 25, rushingYards: 108, rushingTouchdowns: 4 },
      },
    },
    completeness: {
      status: PRODUCTION_COMPLETENESS.COMPLETE,
      scope: "2025 supplied QB statistical package",
      limitations: [],
    },
    sample: {
      status: PRODUCTION_SAMPLE_STATUS.SUFFICIENT,
      opportunities: { games: 10, starts: 2, attempts: 90 },
    },
    ...overrides,
  });
}

const checks = [];
function check(name, run) { checks.push({ name, run }); }

check("canonical-factual-production-remains-scoreless", () => {
  const result = getCanonicalProductionIntelligenceResult(input());
  assert(result.score === null, "Canonical factual Production unexpectedly produced a score.");
});
check("qb-contextual-result-contract-valid", () => assert(isContextualProductionResult(deriveQBContextualProduction(input())), "Contextual contract invalid."));
check("qb-completion-rate-derived-from-objective-evidence", () => assert(deriveQBContextualProduction(input()).contextualMetrics.passing.completionRate === 67.8, "Completion rate wrong."));
check("qb-yards-per-attempt-derived-from-objective-evidence", () => assert(deriveQBContextualProduction(input()).contextualMetrics.passing.yardsPerAttempt === 10.43, "YPA wrong."));
check("qb-touchdown-rate-derived", () => assert(deriveQBContextualProduction(input()).contextualMetrics.passing.touchdownRate === 10, "TD rate wrong."));
check("qb-interception-rate-derived", () => assert(deriveQBContextualProduction(input()).contextualMetrics.passing.interceptionRate === 2.22, "INT rate wrong."));
check("qb-rushing-efficiency-derived", () => assert(deriveQBContextualProduction(input()).contextualMetrics.rushing.rushingYardsPerAttempt === 4.32, "Rush YPA wrong."));
check("qb-opportunity-context-derived", () => assert(deriveQBContextualProduction(input()).contextualMetrics.opportunity.startRate === 20, "Start rate wrong."));
check("derived-rates-do-not-create-quality-score", () => assert(deriveQBContextualProduction(input()).quality.score === null, "Contextual rate became quality score."));
check("quality-confidence-remains-unknown", () => {
  const result = deriveQBContextualProduction(input());
  assert(result.quality.confidence === null && result.quality.confidenceKnown === false, "Quality confidence was fabricated.");
});
check("position-relative-benchmark-required", () => assert(deriveQBContextualProduction(input()).quality.benchmarkRequired === true, "Benchmark gate missing."));
check("live-consumer-migration-disabled", () => assert(deriveQBContextualProduction(input()).quality.liveConsumerAuthorized === false, "Live migration enabled."));
check("competition-context-preserved", () => assert(deriveQBContextualProduction(input()).context.competitionLevel === "FBS", "Competition context lost."));
check("canonical-provenance-preserved", () => assert(deriveQBContextualProduction(input()).provenance.canonicalModel === "CanonicalProductionEngine", "Canonical provenance lost."));
check("supplied-derived-stat-mismatch-is-exposed", () => {
  const changed = input({ objectiveEvidence: {
    season: { year: 2025, school: "Test University", games: 10, starts: 2 },
    offense: { passing: { completions: 61, attempts: 90, completionPercentage: 60, passingYards: 939, touchdowns: 9, interceptions: 2, yardsPerAttempt: 9 }, rushing: { attempts: 25, rushingYards: 108, rushingTouchdowns: 4 } },
  }});
  assert(deriveQBContextualProduction(changed).context.reconciliation.length === 2, "Reconciliation mismatch not exposed.");
});
check("missing-attempts-does-not-imply-poor-quality", () => {
  const missing = input({ objectiveEvidence: { season: { year: 2025, school: "Test University", games: 10, starts: 2 }, offense: { passing: { completions: 61, attempts: null, passingYards: 939, touchdowns: 9, interceptions: 2 }, rushing: { attempts: 25, rushingYards: 108, rushingTouchdowns: 4 } } } });
  const result = deriveQBContextualProduction(missing);
  assert(result.quality.score === null && result.missingEvidence.includes("offense.passing.attempts"), "Missing attempts became poor quality.");
});
check("insufficient-sample-remains-visible", () => {
  const insufficient = input({ evidenceState: DATA_STATES.INSUFFICIENT_SAMPLE, sample: { status: PRODUCTION_SAMPLE_STATUS.INSUFFICIENT, opportunities: { games: 1, starts: 0, attempts: 9 } } });
  const result = deriveQBContextualProduction(insufficient);
  assert(result.status === CONTEXTUAL_PRODUCTION_STATUS.PARTIAL && result.missingEvidence.includes("declaredSufficientSample"), "Insufficient sample hidden.");
});
check("non-qb-service-fails-closed", () => {
  const nonQb = input({ playerContext: { available: true, playerId: "prospect:test-wr", position: "WR", competition: { level: "FBS" }, careerStage: "DRAFT_PROSPECT", frameworkVersion: "1.0.0" } });
  const result = deriveContextualProduction(nonQb);
  assert(!result.available && result.missingEvidence.includes("positionSpecificContextualProductionMethodology"), "Pending position methodology did not fail closed.");
});
check("registry-covers-eleven-foundation-positions", () => assert(getProductionSpecificationCoverage().length === 11, "Position registry coverage wrong."));
check("qb-reference-methodology-registered", () => assert(getPositionProductionSpecification("QB").status === "REFERENCE_METHODOLOGY_AVAILABLE", "QB methodology missing."));
check("other-position-methodologies-remain-pending", () => assert(getPositionProductionSpecification("WR").status === "REFERENCE_METHODOLOGY_PENDING", "WR methodology invented."));
check("raw-totals-may-not-directly-set-quality", () => assert(getPositionProductionSpecification("QB").qualityPolicy.rawTotalsMayDirectlySetQuality === false, "Raw totals authorized quality."));
check("derived-rates-may-not-directly-set-quality", () => assert(getPositionProductionSpecification("QB").qualityPolicy.derivedRatesMayDirectlySetQuality === false, "Derived rates authorized quality."));

export function runContextualProductionIntelligenceDiagnostics() {
  const cases = checks.map(({ name, run }) => {
    try { run(); return { name, passed: true }; }
    catch (error) { return { name, passed: false, error: error.message }; }
  });
  const passed = cases.filter((item) => item.passed).length;
  return {
    suite: "INT-4C Contextual Production Intelligence Diagnostics",
    version: "FIE-INT4C-CONTEXTUAL-PRODUCTION-DIAGNOSTICS-1.0.0",
    status: passed === cases.length ? "PASS" : "FAIL",
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
    architecture: {
      factualBoundary: "CanonicalProductionEngine",
      contextualBoundary: "ContextualProductionIntelligence",
      referencePosition: "QB",
      qualityScoreActivated: false,
      benchmarkRequired: true,
      liveConsumerMigration: false,
      legacyCompatibilityPathChanged: false,
    },
    handoff: {
      next: "INT4C_POSITION_BENCHMARK_AND_METHOD_EXPANSION",
      downstreamMigration: "INT4D",
    },
  };
}

export default { runContextualProductionIntelligenceDiagnostics };
