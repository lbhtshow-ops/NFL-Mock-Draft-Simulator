import {
  BENCHMARK_DIRECTIONS,
  createPositionProductionBenchmark,
} from "./PositionProductionBenchmarkContract.js";
import { normalizeProductionPosition } from "./PositionProductionSpecificationRegistry.js";

export const POSITION_PRODUCTION_METRIC_BENCHMARKING_VERSION =
  "FIE-POSITION-PRODUCTION-METRIC-BENCHMARKING-1.0.0";

function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function percentile(value, values, direction) {
  const candidate = finite(value);
  if (candidate === null || !Array.isArray(values) || !values.length) return null;
  const favorable = values.filter((item) =>
    direction === BENCHMARK_DIRECTIONS.LOWER_IS_BETTER
      ? item >= candidate
      : item <= candidate
  ).length;
  return Number(((favorable / values.length) * 100).toFixed(1));
}

export function benchmarkContextualProductionMetrics({
  position,
  competitionLevel,
  metrics = {},
  benchmark,
} = {}) {
  const canonicalPosition = normalizeProductionPosition(position);
  const normalizedBenchmark = createPositionProductionBenchmark(benchmark);
  const blockers = [];

  if (!normalizedBenchmark.validation.valid) blockers.push("INVALID_BENCHMARK");
  if (normalizedBenchmark.position !== canonicalPosition) blockers.push("POSITION_MISMATCH");
  if (
    normalizedBenchmark.competitionLevel &&
    competitionLevel &&
    normalizedBenchmark.competitionLevel !== competitionLevel
  ) blockers.push("COMPETITION_LEVEL_MISMATCH");

  const metricResults = {};
  if (!blockers.length) {
    Object.entries(normalizedBenchmark.metrics).forEach(([metricKey, spec]) => {
      const value = finite(metrics[metricKey]);
      const populationSize = spec.values.length;
      const ready =
        value !== null &&
        populationSize >= normalizedBenchmark.minimumPopulationSize;
      metricResults[metricKey] = Object.freeze({
        value,
        direction: spec.direction,
        populationSize,
        minimumPopulationSize: normalizedBenchmark.minimumPopulationSize,
        ready,
        percentile: ready ? percentile(value, spec.values, spec.direction) : null,
        blocker: value === null
          ? "PLAYER_METRIC_MISSING"
          : populationSize < normalizedBenchmark.minimumPopulationSize
            ? "BENCHMARK_POPULATION_TOO_SMALL"
            : null,
        sourceRefs: spec.sourceRefs,
      });
    });
  }

  const readyMetrics = Object.values(metricResults).filter((item) => item.ready).length;
  return Object.freeze({
    version: POSITION_PRODUCTION_METRIC_BENCHMARKING_VERSION,
    benchmarkId: normalizedBenchmark.benchmarkId,
    benchmarkVersion: normalizedBenchmark.benchmarkVersion,
    position: canonicalPosition,
    competitionLevel: competitionLevel ?? null,
    seasonScope: normalizedBenchmark.seasonScope,
    subjectPolicy: normalizedBenchmark.subjectPolicy,
    metricResults: Object.freeze(metricResults),
    readyMetricCount: readyMetrics,
    overallProductionScore: null,
    overallProductionConfidence: null,
    overallScoreAuthorized: false,
    liveConsumerAuthorized: false,
    blockers: Object.freeze(blockers),
  });
}

export default { benchmarkContextualProductionMetrics };
