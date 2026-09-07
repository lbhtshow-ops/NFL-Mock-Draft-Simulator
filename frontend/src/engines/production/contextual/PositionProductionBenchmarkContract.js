export const POSITION_PRODUCTION_BENCHMARK_CONTRACT =
  "PositionProductionBenchmark";
export const POSITION_PRODUCTION_BENCHMARK_VERSION =
  "FIE-POSITION-PRODUCTION-BENCHMARK-1.0.0";

export const BENCHMARK_DIRECTIONS = Object.freeze({
  HIGHER_IS_BETTER: "HIGHER_IS_BETTER",
  LOWER_IS_BETTER: "LOWER_IS_BETTER",
});

export const BENCHMARK_SUBJECT_POLICIES = Object.freeze({
  SUBJECT_EXCLUDED: "SUBJECT_EXCLUDED",
  SUBJECT_MAY_BE_INCLUDED: "SUBJECT_MAY_BE_INCLUDED",
});

function isObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function string(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function uniqueStrings(values) {
  return Object.freeze([
    ...new Set((Array.isArray(values) ? values : []).map(string).filter(Boolean)),
  ]);
}

function freezeMetric(metric = {}) {
  const values = Object.freeze(
    (Array.isArray(metric.values) ? metric.values : []).filter(finite)
  );
  return Object.freeze({
    direction: Object.values(BENCHMARK_DIRECTIONS).includes(metric.direction)
      ? metric.direction
      : null,
    values,
    sourceRefs: uniqueStrings(metric.sourceRefs),
    notes: string(metric.notes),
  });
}

export function createPositionProductionBenchmark(input = {}) {
  const errors = [];
  const metricsInput = isObject(input.metrics) ? input.metrics : {};
  const metrics = Object.freeze(
    Object.fromEntries(
      Object.entries(metricsInput).map(([key, value]) => [key, freezeMetric(value)])
    )
  );
  const minimumPopulationSize = Number.isInteger(input.minimumPopulationSize)
    ? input.minimumPopulationSize
    : null;

  if (!string(input.benchmarkId)) errors.push("MISSING_BENCHMARK_ID");
  if (!string(input.benchmarkVersion)) errors.push("MISSING_BENCHMARK_VERSION");
  if (!string(input.position)) errors.push("MISSING_POSITION");
  if (!string(input.competitionLevel)) errors.push("MISSING_COMPETITION_LEVEL");
  if (!string(input.seasonScope)) errors.push("MISSING_SEASON_SCOPE");
  if (!Number.isInteger(minimumPopulationSize) || minimumPopulationSize < 2) {
    errors.push("INVALID_MINIMUM_POPULATION_SIZE");
  }
  if (!Object.values(BENCHMARK_SUBJECT_POLICIES).includes(input.subjectPolicy)) {
    errors.push("MISSING_SUBJECT_POLICY");
  }
  if (!Object.keys(metrics).length) errors.push("MISSING_METRICS");

  Object.entries(metrics).forEach(([key, metric]) => {
    if (!metric.direction) errors.push(`INVALID_METRIC_DIRECTION:${key}`);
    if (!metric.values.length) errors.push(`MISSING_METRIC_VALUES:${key}`);
    if (!metric.sourceRefs.length) errors.push(`MISSING_METRIC_SOURCE_REFS:${key}`);
  });

  return Object.freeze({
    contract: POSITION_PRODUCTION_BENCHMARK_CONTRACT,
    contractVersion: POSITION_PRODUCTION_BENCHMARK_VERSION,
    benchmarkId: string(input.benchmarkId),
    benchmarkVersion: string(input.benchmarkVersion),
    position: string(input.position)?.toUpperCase() ?? null,
    competitionLevel: string(input.competitionLevel),
    seasonScope: string(input.seasonScope),
    minimumPopulationSize,
    subjectPolicy: Object.values(BENCHMARK_SUBJECT_POLICIES).includes(input.subjectPolicy)
      ? input.subjectPolicy
      : null,
    sourceRefs: uniqueStrings(input.sourceRefs),
    metrics,
    validation: Object.freeze({
      valid: errors.length === 0,
      errors: Object.freeze(errors),
    }),
  });
}

export function isPositionProductionBenchmark(value) {
  return Boolean(
    value &&
      value.contract === POSITION_PRODUCTION_BENCHMARK_CONTRACT &&
      value.contractVersion === POSITION_PRODUCTION_BENCHMARK_VERSION &&
      value.validation?.valid === true
  );
}

export default {
  createPositionProductionBenchmark,
  isPositionProductionBenchmark,
  BENCHMARK_DIRECTIONS,
  BENCHMARK_SUBJECT_POLICIES,
};
