import {
  createIntelligenceResult,
  DATA_STATES,
  EVIDENCE_LEVELS,
} from "../../../contracts/IntelligenceResultContract.js";
import { COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_2025 } from "../../../../data/footballIntelligence/fid/prospectDatabase/phase2A/sprintG2B_3F/ColinSimmonsEdgeProductionEvidence2025.js";
import {
  EDGE_PRODUCTION_CALIBRATION_SOURCE,
  EDGE_PRODUCTION_CALIBRATION_VERSION,
  EDGE_PRODUCTION_REFERENCE_COHORT,
} from "./EdgeProductionCalibration2025.js";

export const EDGE_PRODUCTION_SCORING_MODEL = "EdgeProductionScoring";
export const EDGE_PRODUCTION_SCORING_VERSION = "EDGE-PRODUCTION-SCORING-1.0.0";
export const EDGE_PRODUCTION_WEIGHT_VERSION = "EDGE-PRODUCTION-SCORING-WEIGHTS-EQUAL-1.0.0";

const METRICS = Object.freeze(["sacksPerGame", "tacklesForLossPerGame"]);

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function empiricalPercentile(values, subjectValue) {
  const usable = values.filter(finite);
  if (!usable.length || !finite(subjectValue)) return null;
  const below = usable.filter((value) => value < subjectValue).length;
  const equal = usable.filter((value) => value === subjectValue).length;
  return Math.max(0, Math.min(100, (100 * (below + 0.5 * equal)) / usable.length));
}

function normalizeFidReference(player = {}) {
  return player?.fidProspectRef || player?.sourceProspectRef || player?.sourceRef || null;
}

function factualRecord(player = {}) {
  return normalizeFidReference(player) === COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_2025.candidateRef
    ? COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_2025
    : null;
}

function unavailable({ playerId = null, reason = "edgeProductionEvidence" } = {}) {
  return createIntelligenceResult({
    domain: "production",
    available: false,
    dataState: DATA_STATES.UNAVAILABLE,
    score: null,
    confidence: 0,
    evidenceLevel: EVIDENCE_LEVELS.NONE,
    playerId,
    summary: "Governed EDGE production scoring evidence is unavailable.",
    explanation: {
      positiveFactors: [],
      limitingFactors: ["The governed EDGE production scoring method did not receive all required factual disruption inputs."],
      contextualFactors: ["No fallback grade or sack-only production score was substituted."],
    },
    missingEvidence: [reason],
    sources: [],
    evidence: [],
    value: {
      type: "EDGE_PRODUCTION_SCORE",
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      scoringModel: EDGE_PRODUCTION_SCORING_MODEL,
      scoringVersion: EDGE_PRODUCTION_SCORING_VERSION,
      weightVersion: EDGE_PRODUCTION_WEIGHT_VERSION,
      calibrationVersion: EDGE_PRODUCTION_CALIBRATION_VERSION,
    },
    frameworkVersion: "1.0.0",
    modelVersion: EDGE_PRODUCTION_SCORING_VERSION,
  });
}

export function scoreEdgeProduction({ player = null, playerContext = null } = {}) {
  const playerId = player?.canonicalIdentifier || player?.canonicalId || player?.playerId || player?.prospectId || player?.id || null;
  const position = playerContext?.position || player?.identity?.officialPosition || player?.position || null;
  if (!playerId) return unavailable({ reason: "canonicalPlayerId" });
  if (position !== "EDGE") return unavailable({ playerId, reason: "edgePosition" });

  const record = factualRecord(player);
  if (!record) return unavailable({ playerId, reason: "governedEdgeProductionRecord" });

  const { games, sacks, tacklesForLoss } = record.statistics;
  if (!finite(games) || games <= 0 || !finite(sacks) || !finite(tacklesForLoss)) {
    return unavailable({ playerId, reason: "edgeProductionMetrics" });
  }

  const metrics = {
    sacksPerGame: sacks / games,
    tacklesForLossPerGame: tacklesForLoss / games,
  };
  const metricPercentiles = Object.fromEntries(
    METRICS.map((metric) => [
      metric,
      empiricalPercentile(
        EDGE_PRODUCTION_REFERENCE_COHORT.map((entry) => entry[metric]),
        metrics[metric]
      ),
    ])
  );
  if (Object.values(metricPercentiles).some((value) => !finite(value))) {
    return unavailable({ playerId, reason: "edgeProductionCalibration" });
  }

  const score = Math.round(((metricPercentiles.sacksPerGame + metricPercentiles.tacklesForLossPerGame) / 2) * 100) / 100;

  return createIntelligenceResult({
    domain: "production",
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    score,
    confidence: 0,
    evidenceLevel: EVIDENCE_LEVELS.NONE,
    playerId,
    competitionLevel: record.competitionLevel,
    summary: "Provisional EDGE production score derived from governed 2025 disruption facts using equal-weight empirical percentiles against a fixed explicit edge-aligned FBS reference cohort.",
    explanation: {
      positiveFactors: [
        `Sacks/game percentile: ${metricPercentiles.sacksPerGame.toFixed(2)}.`,
        `Tackles-for-loss/game percentile: ${metricPercentiles.tacklesForLossPerGame.toFixed(2)}.`,
      ],
      limitingFactors: [
        "Reference cohort is a bounded productive-edge cohort rather than the complete FBS EDGE population.",
        "Pressure and snap-level efficiency are not available across the complete reference cohort.",
        "This version is provisional and uncalibrated against NFL outcomes.",
        "Numeric confidence is intentionally unknown and represented as 0.",
      ],
      contextualFactors: [
        `${sacks} sacks in ${games} games.`,
        `${tacklesForLoss} tackles for loss in ${games} games.`,
      ],
    },
    evidence: [
      {
        type: "FID_EDGE_PRODUCTION_FACTS",
        season: record.season,
        statistics: { games, sacks, tacklesForLoss, ...metrics },
        sourceRefs: record.sourceRefs,
        evidenceRefs: record.evidenceRefs,
      },
      {
        type: "EDGE_PRODUCTION_REFERENCE_COHORT",
        calibrationVersion: EDGE_PRODUCTION_CALIBRATION_VERSION,
        source: EDGE_PRODUCTION_CALIBRATION_SOURCE,
      },
    ],
    missingEvidence: [],
    sources: [...record.sourceRefs, EDGE_PRODUCTION_CALIBRATION_SOURCE.sacksUrl, EDGE_PRODUCTION_CALIBRATION_SOURCE.tacklesForLossUrl],
    value: {
      type: "EDGE_PRODUCTION_SCORE",
      score,
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      methodology: "EQUAL_WEIGHT_EMPIRICAL_PERCENTILE_MEAN",
      metrics,
      metricPercentiles,
      metricWeights: Object.freeze({ sacksPerGame: 0.5, tacklesForLossPerGame: 0.5 }),
      referenceCohort: Object.freeze({
        season: 2025,
        level: "FBS",
        selection: "EXPLICIT_EDGE_ALIGNED_BOUNDED_DISRUPTION_COHORT",
        size: EDGE_PRODUCTION_REFERENCE_COHORT.length,
        version: EDGE_PRODUCTION_CALIBRATION_VERSION,
      }),
      scoringModel: EDGE_PRODUCTION_SCORING_MODEL,
      scoringVersion: EDGE_PRODUCTION_SCORING_VERSION,
      weightVersion: EDGE_PRODUCTION_WEIGHT_VERSION,
      confidenceKnown: false,
    },
    rawData: {
      provenance: record.provenance,
      limitations: record.limitations,
    },
    frameworkVersion: "1.0.0",
    modelVersion: EDGE_PRODUCTION_SCORING_VERSION,
    dataVersion: "2025",
  });
}

export default Object.freeze({ scoreEdgeProduction });
