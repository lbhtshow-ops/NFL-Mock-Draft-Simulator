export const CANONICAL_ATHLETIC_CONTROLLED_DERIVATION_VERSION =
  "FIE-CANONICAL-ATHLETIC-CONTROLLED-DERIVATION-1.0.0";

const SUPPORTED_METRICS = new Set([
  "height",
  "weight",
  "armLength",
  "handSize",
  "wingSpan",
  "fortyYardDash",
  "tenYardSplit",
  "twentyYardSplit",
  "verticalJump",
  "broadJump",
  "threeCone",
  "shortShuttle",
  "benchPress",
  "gpsMetrics",
  "accelerationMetrics",
  "velocityMetrics",
  "gameSpeedMetrics",
]);

function token(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function assessCanonicalAthleticDerivationReadiness({
  projection,
  metricId,
  benchmarkContext = null,
} = {}) {
  const normalizedMetric = token(metricId);
  const blockers = [];

  if (projection?.domain !== "athleticism") blockers.push("ATHLETICISM_PROJECTION_REQUIRED");
  if (!normalizedMetric) blockers.push("ATHLETIC_METRIC_REQUIRED");
  if (normalizedMetric && !SUPPORTED_METRICS.has(normalizedMetric)) blockers.push("ATHLETIC_METRIC_NOT_REGISTERED");
  if (
    normalizedMetric &&
    (!Array.isArray(projection?.targetRefs) ||
      !projection.targetRefs.some((value) => String(value).toLowerCase() === normalizedMetric.toLowerCase()))
  ) {
    blockers.push("ATHLETIC_METRIC_TARGET_REQUIRED");
  }
  if (projection?.readiness?.canonicalDerivationAuthorized !== true) blockers.push("ATHLETIC_EVIDENCE_NOT_DERIVATION_READY");
  if (!benchmarkContext || benchmarkContext.approved !== true) blockers.push("APPROVED_POSITION_RELATIVE_BENCHMARK_REQUIRED");
  if (!token(benchmarkContext?.position)) blockers.push("ATHLETIC_BENCHMARK_POSITION_REQUIRED");
  if (!token(benchmarkContext?.populationId)) blockers.push("ATHLETIC_BENCHMARK_POPULATION_REQUIRED");
  if (!token(benchmarkContext?.methodVersion)) blockers.push("ATHLETIC_BENCHMARK_METHOD_VERSION_REQUIRED");

  return Object.freeze({
    domain: "athleticism",
    metricId: normalizedMetric,
    position: token(benchmarkContext?.position),
    available: false,
    score: null,
    confidence: null,
    confidenceKnown: false,
    status: blockers.length === 0
      ? "ATHLETIC_BENCHMARK_METHOD_NOT_IMPLEMENTED"
      : "ATHLETIC_DERIVATION_NOT_READY",
    blockers: Object.freeze(
      blockers.length === 0
        ? ["POSITION_RELATIVE_ATHLETIC_SCORING_METHOD_NOT_IMPLEMENTED"]
        : blockers,
    ),
    factualEvidenceMayDirectlySetQuality: false,
    benchmarkRequired: true,
    requiredBenchmarkFields: Object.freeze([
      "approved",
      "position",
      "populationId",
      "methodVersion",
    ]),
    modelStatus: "NOT_IMPLEMENTED_PENDING_POSITION_RELATIVE_BENCHMARKS",
    version: CANONICAL_ATHLETIC_CONTROLLED_DERIVATION_VERSION,
    liveConsumerAuthorized: false,
  });
}

export default { assessCanonicalAthleticDerivationReadiness };
