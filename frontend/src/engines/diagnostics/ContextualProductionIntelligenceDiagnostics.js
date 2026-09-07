import { DATA_STATES } from "../contracts/IntelligenceResultContract.js";
import {
  PRODUCTION_COMPLETENESS,
  PRODUCTION_SAMPLE_STATUS,
  createProductionInput,
} from "../production/ProductionInputProjection.js";
import { getCanonicalProductionIntelligenceResult } from "../production/CanonicalProductionEngine.js";
import {
  CONTEXTUAL_PRODUCTION_STATUS,
  PRODUCTION_QUALITY_AUTHORIZATION,
  isContextualProductionResult,
} from "../production/contextual/ContextualProductionContract.js";
import {
  getPositionProductionSpecification,
  getProductionSpecificationCoverage,
} from "../production/contextual/PositionProductionSpecificationRegistry.js";
import { deriveQBContextualProduction } from "../production/contextual/QBContextualProductionDerivation.js";
import { deriveContextualProduction } from "../production/contextual/ContextualProductionService.js";
import {
  BENCHMARK_DIRECTIONS,
  BENCHMARK_SUBJECT_POLICIES,
  createPositionProductionBenchmark,
} from "../production/contextual/PositionProductionBenchmarkContract.js";
import { benchmarkContextualProductionMetrics } from "../production/contextual/PositionProductionMetricBenchmarking.js";

function assert(condition, message) { if (!condition) throw new Error(message); }

function context(position = "QB", playerId = `prospect:test-${position.toLowerCase()}`) {
  return {
    available: true,
    playerId,
    position,
    competition: { level: "FBS" },
    careerStage: "DRAFT_PROSPECT",
    frameworkVersion: "1.0.0",
  };
}

function productionInput(position = "QB", objectiveEvidence = null, overrides = {}) {
  const fallbackEvidence = {
    season: { year: 2025, school: "Test University", games: 10, starts: 2 },
    offense: {
      passing: { completions: 61, attempts: 90, completionPercentage: 67.8, passingYards: 939, touchdowns: 9, interceptions: 2, yardsPerAttempt: 10.4 },
      rushing: { attempts: 25, rushingYards: 108, rushingTouchdowns: 4 },
      receiving: {},
    },
    defense: {},
    advanced: {},
  };
  return createProductionInput({
    playerContext: context(position),
    evidenceState: DATA_STATES.AVAILABLE,
    objectiveEvidence: objectiveEvidence ?? fallbackEvidence,
    completeness: { status: PRODUCTION_COMPLETENESS.COMPLETE, scope: "2025 supplied statistical package", limitations: [] },
    sample: { status: PRODUCTION_SAMPLE_STATUS.SUFFICIENT, opportunities: { games: 10, starts: 2, snaps: null } },
    ...overrides,
  });
}

function benchmark(position, metricKey, values, direction = BENCHMARK_DIRECTIONS.HIGHER_IS_BETTER, overrides = {}) {
  return {
    benchmarkId: `benchmark:${position.toLowerCase()}:2025`,
    benchmarkVersion: "1.0.0",
    position,
    competitionLevel: "FBS",
    seasonScope: "2025 FBS draft-eligible comparison cohort",
    minimumPopulationSize: 5,
    subjectPolicy: BENCHMARK_SUBJECT_POLICIES.SUBJECT_EXCLUDED,
    sourceRefs: ["source:benchmark:fixture"],
    metrics: {
      [metricKey]: {
        direction,
        values,
        sourceRefs: ["source:benchmark:fixture"],
      },
    },
    ...overrides,
  };
}

const fixture = {
  RB: {
    season: { year: 2025, school: "Test", games: 10, starts: 8 }, offense: { passing: {}, rushing: { attempts: 150, rushingYards: 900, rushingTouchdowns: 10 }, receiving: { targets: 30, receptions: 24, receivingYards: 240, receivingTouchdowns: 2 } }, defense: {}, advanced: {},
  },
  WR: {
    season: { year: 2025, school: "Test", games: 10, starts: 9 }, offense: { passing: {}, rushing: {}, receiving: { targets: 80, receptions: 52, receivingYards: 780, receivingTouchdowns: 7 } }, defense: {}, advanced: {},
  },
  TE: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: { targets: 50, receptions: 35, receivingYards: 455, receivingTouchdowns: 5 } }, defense: {}, advanced: {},
  },
  OT: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: {}, advanced: { snapCount: 700, passBlockSnaps: 400, pressuresAllowed: 12, sacksAllowed: 2, penalties: 4 },
  },
  IOL: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: {}, advanced: { snapCount: 680, passBlockSnaps: 380, pressuresAllowed: 10, sacksAllowed: 1, penalties: 5 },
  },
  DL: {
    season: { year: 2025, school: "Test", games: 10, starts: 9 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: { tackles: 35, tacklesForLoss: 8, sacks: 4, quarterbackPressures: 24, forcedFumbles: 1, passBreakups: 1, interceptions: 0 }, advanced: { snapCount: 420 },
  },
  EDGE: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: { tackles: 45, tacklesForLoss: 12, sacks: 8, quarterbackPressures: 35, forcedFumbles: 2, passBreakups: 1, interceptions: 0 }, advanced: { snapCount: 500 },
  },
  LB: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: { tackles: 82, tacklesForLoss: 8, sacks: 3, quarterbackPressures: 15, forcedFumbles: 1, passBreakups: 5, interceptions: 2 }, advanced: { snapCount: 650 },
  },
  CB: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: { tackles: 42, sacks: 0, quarterbackPressures: 2, passBreakups: 9, interceptions: 3 }, advanced: { snapCount: 620, coverageTargets: 60, yardsAllowedPerTarget: 5.4, passerRatingAllowed: 58.2 },
  },
  S: {
    season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: { tackles: 72, sacks: 1, quarterbackPressures: 6, passBreakups: 6, interceptions: 3 }, advanced: { snapCount: 640, coverageTargets: 45, yardsAllowedPerTarget: 5.9, passerRatingAllowed: 62.1 },
  },
};

const checks = [];
function check(name, run) { checks.push({ name, run }); }

check("canonical-factual-production-remains-scoreless", () => assert(getCanonicalProductionIntelligenceResult(productionInput()).score === null, "Canonical factual Production produced a score."));
check("qb-contextual-result-contract-valid", () => assert(isContextualProductionResult(deriveQBContextualProduction(productionInput())), "QB contextual contract invalid."));
check("qb-rates-remain-deterministic", () => {
  const r = deriveQBContextualProduction(productionInput());
  assert(r.contextualMetrics.passing.completionRate === 67.8 && r.contextualMetrics.passing.yardsPerAttempt === 10.43 && r.contextualMetrics.passing.interceptionRate === 2.22, "QB rates changed.");
});
check("derived-rates-do-not-create-overall-quality-score", () => assert(deriveQBContextualProduction(productionInput()).quality.score === null, "Derived rate became overall score."));
check("quality-confidence-remains-unknown", () => {
  const r = deriveQBContextualProduction(productionInput());
  assert(r.quality.confidence === null && !r.quality.confidenceKnown, "Quality confidence fabricated.");
});
check("missing-evidence-does-not-imply-poor-quality", () => {
  const evidence = structuredClone(productionInput().objectiveEvidence); evidence.offense.passing.attempts = null;
  const r = deriveQBContextualProduction(productionInput("QB", evidence));
  assert(r.quality.score === null && r.missingEvidence.includes("offense.passing.attempts"), "Missing attempts became poor quality.");
});
check("insufficient-sample-remains-visible", () => {
  const r = deriveQBContextualProduction(productionInput("QB", null, { evidenceState: DATA_STATES.INSUFFICIENT_SAMPLE, sample: { status: PRODUCTION_SAMPLE_STATUS.INSUFFICIENT, opportunities: { games: 1, starts: 0 } } }));
  assert(r.status === CONTEXTUAL_PRODUCTION_STATUS.PARTIAL && r.missingEvidence.includes("declaredSufficientSample"), "Insufficient sample hidden.");
});
check("registry-covers-eleven-implemented-methodologies", () => {
  const coverage = getProductionSpecificationCoverage();
  assert(coverage.length === 11 && coverage.every((item) => item.status === "REFERENCE_METHODOLOGY_AVAILABLE"), "Position methodology coverage incomplete.");
});
check("all-position-policies-block-raw-total-quality", () => assert(getProductionSpecificationCoverage().every((item) => item.qualityPolicy.rawTotalsMayDirectlySetQuality === false && item.qualityPolicy.overallProductionScoreAuthorized === false), "Position policy authorized raw score."));

for (const position of ["RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S"]) {
  check(`${position.toLowerCase()}-contextual-methodology-derives-position-metrics`, () => {
    const r = deriveContextualProduction(productionInput(position, fixture[position]));
    assert(r.available && r.quality.score === null && r.context.methodology === `${position}_CONTEXTUAL_PRODUCTION_DERIVATION`, `${position} contextual derivation failed.`);
  });
}
check("offensive-line-box-score-substitute-fails-closed", () => {
  const evidence = { season: { year: 2025, school: "Test", games: 10, starts: 10 }, offense: { passing: {}, rushing: {}, receiving: {} }, defense: {}, advanced: {} };
  const r = deriveContextualProduction(productionInput("OT", evidence));
  assert(!r.available && r.quality.score === null, "OT box-score absence fabricated Production quality.");
});
check("corner-target-volume-is-context-not-quality", () => {
  const r = deriveContextualProduction(productionInput("CB", fixture.CB));
  assert(r.contextualMetrics.coverageProduction.coverageTargets === 60 && r.quality.score === null, "Coverage targets became quality.");
});
check("edge-sacks-alone-do-not-create-overall-quality", () => {
  const r = deriveContextualProduction(productionInput("EDGE", fixture.EDGE));
  assert(r.contextualMetrics.disruption.sacks === 8 && r.quality.score === null, "Sacks became overall quality.");
});
check("tight-end-receiving-does-not-claim-complete-position-value", () => assert(getPositionProductionSpecification("TE").notes.some((x) => x.includes("complete value")), "TE limitation missing."));

check("benchmark-contract-requires-explicit-population-policy", () => {
  const b = createPositionProductionBenchmark({ ...benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]), subjectPolicy: null });
  assert(!b.validation.valid && b.validation.errors.includes("MISSING_SUBJECT_POLICY"), "Benchmark subject policy inferred.");
});
check("benchmark-contract-requires-metric-provenance", () => {
  const raw = benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]); raw.metrics["passing.yardsPerAttempt"].sourceRefs = [];
  const b = createPositionProductionBenchmark(raw);
  assert(!b.validation.valid, "Benchmark metric provenance was optional.");
});
check("higher-is-better-percentile-is-deterministic", () => {
  const r = benchmarkContextualProductionMetrics({ position: "QB", competitionLevel: "FBS", metrics: { "passing.yardsPerAttempt": 9 }, benchmark: benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]) });
  assert(r.metricResults["passing.yardsPerAttempt"].percentile === 80, "Higher-is-better percentile wrong.");
});
check("lower-is-better-percentile-is-deterministic", () => {
  const r = benchmarkContextualProductionMetrics({ position: "QB", competitionLevel: "FBS", metrics: { "passing.interceptionRate": 2 }, benchmark: benchmark("QB", "passing.interceptionRate", [1,2,3,4,5], BENCHMARK_DIRECTIONS.LOWER_IS_BETTER) });
  assert(r.metricResults["passing.interceptionRate"].percentile === 80, "Lower-is-better percentile wrong.");
});
check("benchmark-population-too-small-fails-metric-readiness", () => {
  const b = benchmark("QB", "passing.yardsPerAttempt", [7,8,9]); b.minimumPopulationSize = 5;
  const r = benchmarkContextualProductionMetrics({ position: "QB", competitionLevel: "FBS", metrics: { "passing.yardsPerAttempt": 8 }, benchmark: b });
  assert(r.readyMetricCount === 0 && r.metricResults["passing.yardsPerAttempt"].percentile === null, "Small population benchmarked quality.");
});
check("benchmark-position-mismatch-fails-closed", () => {
  const r = benchmarkContextualProductionMetrics({ position: "WR", competitionLevel: "FBS", metrics: { "receiving.yardsPerTarget": 9 }, benchmark: benchmark("QB", "receiving.yardsPerTarget", [6,7,8,9,10]) });
  assert(r.blockers.includes("POSITION_MISMATCH") && r.readyMetricCount === 0, "Position mismatch accepted.");
});
check("benchmark-competition-mismatch-fails-closed", () => {
  const b = benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]); b.competitionLevel = "NFL";
  const r = benchmarkContextualProductionMetrics({ position: "QB", competitionLevel: "FBS", metrics: { "passing.yardsPerAttempt": 9 }, benchmark: b });
  assert(r.blockers.includes("COMPETITION_LEVEL_MISMATCH"), "Competition mismatch accepted.");
});
check("valid-qb-benchmark-creates-provisional-component-quality-only", () => {
  const b = benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]);
  const r = deriveContextualProduction(productionInput(), { benchmark: b });
  assert(r.contextualMetrics.benchmark.readyMetricCount === 1, "QB benchmark not attached.");
  assert(r.quality.authorization === PRODUCTION_QUALITY_AUTHORIZATION.PROVISIONAL_QUALITY_DERIVATION, "Provisional quality authorization missing.");
  assert(r.quality.score === null && !r.quality.liveConsumerAuthorized, "Benchmark activated overall/live score.");
});
check("valid-position-benchmark-preserves-benchmark-provenance", () => {
  const b = benchmark("RB", "rushing.yardsPerCarry", [3,4,5,6,7]);
  const r = deriveContextualProduction(productionInput("RB", fixture.RB), { benchmark: b });
  assert(r.provenance.benchmarkId === b.benchmarkId && r.provenance.benchmarkVersion === b.benchmarkVersion, "Benchmark provenance lost.");
});
check("benchmark-never-creates-overall-production-score", () => {
  const r = benchmarkContextualProductionMetrics({ position: "RB", competitionLevel: "FBS", metrics: { "rushing.yardsPerCarry": 6 }, benchmark: benchmark("RB", "rushing.yardsPerCarry", [3,4,5,6,7]) });
  assert(r.overallProductionScore === null && r.overallScoreAuthorized === false, "Metric benchmark invented overall Production score.");
});
check("live-consumer-migration-remains-disabled", () => {
  const b = benchmark("QB", "passing.yardsPerAttempt", [6,7,8,9,10]);
  assert(deriveContextualProduction(productionInput(), { benchmark: b }).quality.liveConsumerAuthorized === false, "Live migration enabled.");
});

export function runContextualProductionIntelligenceDiagnostics() {
  const cases = checks.map(({ name, run }) => {
    try { run(); return { name, passed: true }; }
    catch (error) { return { name, passed: false, error: error.message }; }
  });
  const passed = cases.filter((item) => item.passed).length;
  return {
    suite: "INT-4C Contextual Production Intelligence Expansion & Closure Diagnostics",
    version: "FIE-INT4C-CONTEXTUAL-PRODUCTION-DIAGNOSTICS-1.1.0",
    status: passed === cases.length ? "PASS" : "FAIL",
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
    architecture: {
      factualBoundary: "CanonicalProductionEngine",
      contextualBoundary: "ContextualProductionIntelligence",
      foundationPositions: getProductionSpecificationCoverage().map((item) => item.position),
      benchmarkContract: "PositionProductionBenchmark",
      benchmarkAggregation: "METRIC_PERCENTILES_ONLY",
      overallProductionScoreActivated: false,
      liveConsumerMigration: false,
      legacyCompatibilityPathChanged: false,
    },
    closure: {
      int4cDecision: "INT4C_CONTEXTUAL_PRODUCTION_FOUNDATION_COMPLETE_HANDOFF_TO_INT4D",
      next: "INT4D_UNIVERSAL_EVALUATION_INTEGRATION",
      liveMigrationAuthorized: false,
      realCohortCalibration: "INT4F",
    },
  };
}

export default { runContextualProductionIntelligenceDiagnostics };
