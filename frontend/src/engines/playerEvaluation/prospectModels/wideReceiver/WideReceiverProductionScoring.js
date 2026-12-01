import {
  createIntelligenceResult,
  DATA_STATES,
  EVIDENCE_LEVELS,
} from "../../../contracts/IntelligenceResultContract.js";
import { enrichmentRecords } from "../../../../data/footballIntelligence/fid/prospectDatabase/phase2A/sprint2A_3C/enrichmentData.js";
import {
  WR_PRODUCTION_CALIBRATION_SOURCE,
  WR_PRODUCTION_CALIBRATION_VERSION,
  WR_PRODUCTION_REFERENCE_COHORT,
} from "./WideReceiverProductionCalibration2025.js";

export const WIDE_RECEIVER_PRODUCTION_SCORING_MODEL =
  "WideReceiverProductionScoring";
export const WIDE_RECEIVER_PRODUCTION_SCORING_VERSION =
  "WR-PRODUCTION-SCORING-1.0.0";
export const WIDE_RECEIVER_PRODUCTION_WEIGHT_VERSION =
  "WR-PRODUCTION-SCORING-WEIGHTS-EQUAL-1.0.0";

const METRICS = Object.freeze([
  "receptions",
  "receivingYards",
  "yardsPerReception",
  "receivingTouchdowns",
]);

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function clampScore(value) {
  return Math.max(0, Math.min(100, value));
}

function empiricalPercentile(values, subjectValue) {
  const usable = values.filter(finiteNumber);
  if (!usable.length || !finiteNumber(subjectValue)) return null;
  const below = usable.filter((value) => value < subjectValue).length;
  const equal = usable.filter((value) => value === subjectValue).length;
  return clampScore((100 * (below + 0.5 * equal)) / usable.length);
}

function normalizeFidReference(player = {}) {
  return (
    player?.fidProspectRef ||
    player?.sourceProspectRef ||
    player?.sourceRef ||
    null
  );
}

function getRecord(player) {
  const fidRef = normalizeFidReference(player);
  if (!fidRef) return null;
  return enrichmentRecords.find((record) => record?.candidateRef === fidRef) ?? null;
}

function createUnavailable({ playerId = null, reason = "wrProductionEvidence" } = {}) {
  return createIntelligenceResult({
    domain: "production",
    available: false,
    dataState: DATA_STATES.UNAVAILABLE,
    score: null,
    confidence: 0,
    evidenceLevel: EVIDENCE_LEVELS.NONE,
    playerId,
    summary: "Governed WR production scoring evidence is unavailable.",
    explanation: {
      positiveFactors: [],
      limitingFactors: ["The governed WR production scoring method did not receive all required factual inputs."],
      contextualFactors: [
        "No fallback grade or synthetic production score was substituted.",
      ],
    },
    missingEvidence: [reason],
    sources: [],
    evidence: [],
    value: {
      type: "WR_PRODUCTION_SCORE",
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      scoringModel: WIDE_RECEIVER_PRODUCTION_SCORING_MODEL,
      scoringVersion: WIDE_RECEIVER_PRODUCTION_SCORING_VERSION,
      weightVersion: WIDE_RECEIVER_PRODUCTION_WEIGHT_VERSION,
      calibrationVersion: WR_PRODUCTION_CALIBRATION_VERSION,
    },
    frameworkVersion: "1.0.0",
    modelVersion: WIDE_RECEIVER_PRODUCTION_SCORING_VERSION,
  });
}

export function scoreWideReceiverProduction({
  player = null,
  playerContext = null,
} = {}) {
  const playerId =
    player?.canonicalIdentifier ||
    player?.canonicalId ||
    player?.playerId ||
    player?.prospectId ||
    player?.id ||
    null;

  if (!playerId) return createUnavailable({ reason: "canonicalPlayerId" });
  if ((playerContext?.position || player?.identity?.officialPosition || player?.position) !== "WR") {
    return createUnavailable({ playerId, reason: "wideReceiverPosition" });
  }

  const record = getRecord(player);
  if (!record) return createUnavailable({ playerId, reason: "fidProductionRecord" });

  const stats = record?.production?.statistics ?? {};
  const games = finiteNumber(stats.games) && stats.games > 0 ? stats.games : null;
  const receptions = finiteNumber(stats.receptions) ? stats.receptions : null;
  const receivingYards = finiteNumber(stats.receivingYards) ? stats.receivingYards : null;
  const receivingTouchdowns = finiteNumber(stats.receivingTouchdowns)
    ? stats.receivingTouchdowns
    : null;
  const yardsPerReception =
    finiteNumber(receivingYards) && finiteNumber(receptions) && receptions > 0
      ? receivingYards / receptions
      : null;

  const metricValues = {
    receptions,
    receivingYards,
    yardsPerReception,
    receivingTouchdowns,
  };

  const missing = METRICS.filter((metric) => !finiteNumber(metricValues[metric]));
  if (missing.length) {
    return createUnavailable({
      playerId,
      reason: `wrProductionMetrics:${missing.join(",")}`,
    });
  }

  const metricPercentiles = Object.fromEntries(
    METRICS.map((metric) => [
      metric,
      empiricalPercentile(
        WR_PRODUCTION_REFERENCE_COHORT.map((entry) => entry[metric]),
        metricValues[metric]
      ),
    ])
  );

  if (Object.values(metricPercentiles).some((value) => !finiteNumber(value))) {
    return createUnavailable({ playerId, reason: "wrProductionCalibration" });
  }

  // Equal weighting is deliberate: version 1 has no validated evidence supporting
  // preferential weighting among the four factual receiving dimensions.
  const score =
    Math.round(
      (METRICS.reduce((sum, metric) => sum + metricPercentiles[metric], 0) /
        METRICS.length) *
        100
    ) / 100;

  const sourceRefs = [
    record?.production?.sourceRef,
    ...(record?.sourceRefs ?? []),
  ].filter(Boolean);
  const evidenceRefs = (record?.evidenceRefs ?? []).filter((ref) =>
    String(ref).endsWith(":production")
  );

  return createIntelligenceResult({
    domain: "production",
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    score,
    // Confidence remains deliberately unknown in V1. This prevents the reference
    // cohort from masquerading as validated predictive calibration.
    confidence: 0,
    evidenceLevel: EVIDENCE_LEVELS.NONE,
    playerId,
    competitionLevel: playerContext?.competition?.level ?? null,
    careerStage: playerContext?.careerStage ?? null,
    summary:
      "Provisional WR production score derived from governed FID receiving facts using equal-weight empirical percentiles against a fixed 2025 FBS top-100 receiving reference cohort.",
    explanation: {
      positiveFactors: [
        `Receiving yards percentile: ${metricPercentiles.receivingYards.toFixed(2)}.`,
        `Receiving touchdowns percentile: ${metricPercentiles.receivingTouchdowns.toFixed(2)}.`,
      ],
      limitingFactors: [
        "Reference cohort is restricted to the 2025 FBS top 100 by receiving yards.",
        "This version is provisional and uncalibrated against NFL outcomes.",
        "Numeric confidence is intentionally unknown and represented as 0.",
      ],
      contextualFactors: [
        `Receptions percentile: ${metricPercentiles.receptions.toFixed(2)}.`,
        `Yards-per-reception percentile: ${metricPercentiles.yardsPerReception.toFixed(2)}.`,
        `Games in governed FID production sample: ${games ?? "UNKNOWN"}.`,
      ],
    },
    evidence: [
      {
        type: "FID_WR_PRODUCTION_FACTS",
        season: record?.production?.season ?? null,
        program: record?.production?.program ?? null,
        statistics: {
          games,
          starts: stats.starts ?? null,
          receptions,
          receivingYards,
          receivingTouchdowns,
          yardsPerReception,
        },
        sourceRefs,
        evidenceRefs,
      },
      {
        type: "WR_PRODUCTION_REFERENCE_COHORT",
        calibrationVersion: WR_PRODUCTION_CALIBRATION_VERSION,
        source: WR_PRODUCTION_CALIBRATION_SOURCE,
      },
    ],
    missingEvidence: [],
    sources: [
      ...sourceRefs,
      WR_PRODUCTION_CALIBRATION_SOURCE.url,
    ],
    value: {
      type: "WR_PRODUCTION_SCORE",
      score,
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      methodology: "EQUAL_WEIGHT_EMPIRICAL_PERCENTILE_MEAN",
      metrics: metricValues,
      metricPercentiles,
      metricWeights: Object.freeze({
        receptions: 0.25,
        receivingYards: 0.25,
        yardsPerReception: 0.25,
        receivingTouchdowns: 0.25,
      }),
      referenceCohort: {
        season: 2025,
        level: "FBS",
        selection: "TOP_100_BY_RECEIVING_YARDS",
        size: WR_PRODUCTION_REFERENCE_COHORT.length,
        version: WR_PRODUCTION_CALIBRATION_VERSION,
      },
      scoringModel: WIDE_RECEIVER_PRODUCTION_SCORING_MODEL,
      scoringVersion: WIDE_RECEIVER_PRODUCTION_SCORING_VERSION,
      weightVersion: WIDE_RECEIVER_PRODUCTION_WEIGHT_VERSION,
      confidenceKnown: false,
    },
    rawData: {
      fidCandidateRef: record?.candidateRef ?? null,
      productionCompleteness: record?.production?.completeness ?? null,
      productionModeledOutput: record?.production?.modeledOutput === true,
      statDefinitionLimitations: record?.production?.statDefinitionLimitations ?? [],
      missingCategories: record?.production?.missingCategories ?? [],
    },
    frameworkVersion: "1.0.0",
    modelVersion: WIDE_RECEIVER_PRODUCTION_SCORING_VERSION,
    dataVersion: String(record?.production?.season ?? "UNKNOWN"),
  });
}

export default {
  scoreWideReceiverProduction,
  WIDE_RECEIVER_PRODUCTION_SCORING_MODEL,
  WIDE_RECEIVER_PRODUCTION_SCORING_VERSION,
  WIDE_RECEIVER_PRODUCTION_WEIGHT_VERSION,
};
