import { DATA_STATES } from "../../contracts/IntelligenceResultContract.js";
import {
  PRODUCTION_COMPLETENESS,
  PRODUCTION_SAMPLE_STATUS,
  createProductionInput,
} from "../ProductionInputProjection.js";
import { getCanonicalProductionIntelligenceResult } from "../CanonicalProductionEngine.js";
import {
  CONTEXTUAL_PRODUCTION_STATUS,
  PRODUCTION_QUALITY_AUTHORIZATION,
  createContextualProductionResult,
} from "./ContextualProductionContract.js";
import { getPositionProductionSpecification } from "./PositionProductionSpecificationRegistry.js";
import { benchmarkContextualProductionMetrics } from "./PositionProductionMetricBenchmarking.js";

export const FOUNDATION_POSITION_CONTEXTUAL_PRODUCTION_VERSION =
  "FIE-FOUNDATION-POSITION-CONTEXTUAL-PRODUCTION-1.0.0";

function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function rate(numerator, denominator, scale = 1) {
  const n = finite(numerator); const d = finite(denominator);
  return n === null || d === null || d <= 0 ? null : Number(((n / d) * scale).toFixed(2));
}
function sum(...values) {
  const supplied = values.map(finite).filter((value) => value !== null);
  return supplied.length ? supplied.reduce((total, value) => total + value, 0) : null;
}
function games(input, evidence) {
  return finite(evidence?.season?.games ?? input.sample?.opportunities?.games);
}
function starts(input, evidence) {
  return finite(evidence?.season?.starts ?? input.sample?.opportunities?.starts);
}
function snaps(input, evidence) {
  return finite(evidence?.advanced?.snapCount ?? input.sample?.opportunities?.snaps);
}
function flatMetrics(metrics = {}) {
  const output = {};
  function visit(value, prefix = "") {
    Object.entries(value || {}).forEach(([key, item]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof item === "number" && Number.isFinite(item)) output[path] = item;
      else if (item && typeof item === "object" && !Array.isArray(item)) visit(item, path);
    });
  }
  visit(metrics);
  return output;
}

function deriveSkill(position, input, evidence) {
  const g = games(input, evidence); const s = starts(input, evidence);
  const rushing = evidence.offense?.rushing || {};
  const receiving = evidence.offense?.receiving || {};
  const rushAttempts = finite(rushing.attempts);
  const rushYards = finite(rushing.rushingYards);
  const rushTD = finite(rushing.rushingTouchdowns);
  const targets = finite(receiving.targets ?? evidence.advanced?.targets);
  const receptions = finite(receiving.receptions);
  const receivingYards = finite(receiving.receivingYards);
  const receivingTD = finite(receiving.receivingTouchdowns);
  const touches = sum(rushAttempts, receptions);
  const scrimmageYards = sum(rushYards, receivingYards);
  return {
    rushing: {
      attempts: rushAttempts,
      yards: rushYards,
      touchdowns: rushTD,
      yardsPerCarry: rate(rushYards, rushAttempts),
      attemptsPerGame: rate(rushAttempts, g),
      yardsPerGame: rate(rushYards, g),
      touchdownRate: rate(rushTD, rushAttempts, 100),
    },
    receiving: {
      targets,
      receptions,
      yards: receivingYards,
      touchdowns: receivingTD,
      catchRate: rate(receptions, targets, 100),
      yardsPerTarget: rate(receivingYards, targets),
      yardsPerReception: rate(receivingYards, receptions),
      receptionsPerGame: rate(receptions, g),
      yardsPerGame: rate(receivingYards, g),
    },
    combined: {
      touches,
      scrimmageYards,
      scrimmageYardsPerTouch: rate(scrimmageYards, touches),
      scrimmageYardsPerGame: rate(scrimmageYards, g),
    },
    opportunity: { games: g, starts: s, startRate: rate(s, g, 100) },
  };
}

function deriveOffensiveLine(input, evidence) {
  const g = games(input, evidence); const s = starts(input, evidence); const snapCount = snaps(input, evidence);
  const a = evidence.advanced || {};
  const passBlockSnaps = finite(a.passBlockSnaps);
  const pressureBase = passBlockSnaps ?? snapCount;
  return {
    protection: {
      passBlockSnaps,
      pressuresAllowed: finite(a.pressuresAllowed),
      sacksAllowed: finite(a.sacksAllowed),
      pressuresAllowedPer100PassBlockSnaps: rate(a.pressuresAllowed, pressureBase, 100),
      sacksAllowedPer100PassBlockSnaps: rate(a.sacksAllowed, pressureBase, 100),
    },
    discipline: {
      penalties: finite(a.penalties),
      penaltiesPer100Snaps: rate(a.penalties, snapCount, 100),
    },
    opportunity: { games: g, starts: s, snaps: snapCount, startRate: rate(s, g, 100) },
  };
}

function deriveFrontSeven(input, evidence) {
  const g = games(input, evidence); const snapCount = snaps(input, evidence); const d = evidence.defense || {};
  return {
    disruption: {
      pressures: finite(d.quarterbackPressures), sacks: finite(d.sacks), tacklesForLoss: finite(d.tacklesForLoss),
      pressuresPerGame: rate(d.quarterbackPressures, g), sacksPerGame: rate(d.sacks, g), tacklesForLossPerGame: rate(d.tacklesForLoss, g),
      pressuresPer100Snaps: rate(d.quarterbackPressures, snapCount, 100), sacksPer100Snaps: rate(d.sacks, snapCount, 100),
    },
    tackling: { tackles: finite(d.tackles), tacklesPerGame: rate(d.tackles, g), tacklesPer100Snaps: rate(d.tackles, snapCount, 100) },
    impact: { forcedFumbles: finite(d.forcedFumbles), passBreakups: finite(d.passBreakups), interceptions: finite(d.interceptions) },
    opportunity: { games: g, starts: starts(input, evidence), snaps: snapCount },
  };
}

function deriveDefensiveBack(input, evidence) {
  const g = games(input, evidence); const snapCount = snaps(input, evidence); const d = evidence.defense || {}; const a = evidence.advanced || {};
  const coverageTargets = finite(a.coverageTargets ?? a.targets);
  const ballProductions = sum(d.passBreakups, d.interceptions);
  return {
    coverageProduction: {
      coverageTargets,
      passBreakups: finite(d.passBreakups), interceptions: finite(d.interceptions), ballProductions,
      passBreakupsPerGame: rate(d.passBreakups, g), interceptionsPerGame: rate(d.interceptions, g),
      ballProductionsPerTarget: rate(ballProductions, coverageTargets),
      yardsAllowedPerTarget: finite(a.yardsAllowedPerTarget), passerRatingAllowed: finite(a.passerRatingAllowed),
    },
    tackling: { tackles: finite(d.tackles), tacklesPerGame: rate(d.tackles, g), missedTackleRate: finite(a.missedTackleRate) },
    disruption: { pressures: finite(d.quarterbackPressures), sacks: finite(d.sacks), pressuresPerGame: rate(d.quarterbackPressures, g) },
    opportunity: { games: g, starts: starts(input, evidence), snaps: snapCount },
  };
}

function deriveMetrics(position, input, evidence) {
  if (["RB", "WR", "TE"].includes(position)) return deriveSkill(position, input, evidence);
  if (["OT", "IOL"].includes(position)) return deriveOffensiveLine(input, evidence);
  if (["DL", "EDGE", "LB"].includes(position)) return deriveFrontSeven(input, evidence);
  if (["CB", "S"].includes(position)) return deriveDefensiveBack(input, evidence);
  return {};
}

export function deriveFoundationPositionContextualProduction(productionInput, { benchmark = null } = {}) {
  const input = createProductionInput(productionInput);
  const position = String(input.playerContext?.position || "").toUpperCase();
  const spec = getPositionProductionSpecification(position);
  if (!input.validation.valid || !spec || position === "QB") {
    return createContextualProductionResult({
      status: CONTEXTUAL_PRODUCTION_STATUS.INVALID,
      position: position || null,
      playerId: input.playerContext?.playerId ?? null,
      qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
      limitations: ["A valid supported non-QB Production input is required."],
      validation: input.validation,
    });
  }
  if (![DATA_STATES.AVAILABLE, DATA_STATES.INSUFFICIENT_SAMPLE].includes(input.evidenceState)) {
    return createContextualProductionResult({
      status: CONTEXTUAL_PRODUCTION_STATUS.UNAVAILABLE,
      position,
      playerId: input.playerContext.playerId,
      sample: input.sample,
      completeness: input.completeness,
      qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
      missingEvidence: ["objectiveEvidence"],
      limitations: ["Unavailable or unknown Production evidence cannot be contextualized."],
    });
  }
  const canonical = getCanonicalProductionIntelligenceResult(input);
  const evidence = canonical?.value?.objectiveEvidence || {};
  const metrics = deriveMetrics(position, input, evidence);
  const flattened = flatMetrics(metrics);
  const benchmarkResult = benchmark
    ? benchmarkContextualProductionMetrics({
        position,
        competitionLevel: input.playerContext.competition.level,
        metrics: flattened,
        benchmark,
      })
    : null;
  const substantiveMetricPaths = spec.derivedMetrics.filter((path) => !path.startsWith("opportunity."));
  const hasMetrics = substantiveMetricPaths.some((path) => finite(flattened[path]) !== null);
  const missingEvidence = [];
  if (!hasMetrics) missingEvidence.push("positionRelevantObjectiveProductionEvidence");
  if (input.sample.status !== PRODUCTION_SAMPLE_STATUS.SUFFICIENT) missingEvidence.push("declaredSufficientSample");
  if (!benchmark) missingEvidence.push("positionRelativeBenchmark");

  const limitations = [
    "Position contextual metrics are mathematical transformations of supplied objective evidence, not an overall player grade.",
    "No overall Production score is authorized by this methodology.",
  ];
  if (input.completeness.status !== PRODUCTION_COMPLETENESS.COMPLETE) limitations.push("Production evidence is not declared complete for its stated scope.");
  if (!benchmark) limitations.push("No governed position-relative comparison population was supplied.");
  if (benchmarkResult?.blockers?.length) limitations.push("Supplied benchmark failed one or more governance checks.");

  const benchmarkReady = Boolean(benchmarkResult && !benchmarkResult.blockers.length && benchmarkResult.readyMetricCount > 0);
  return createContextualProductionResult({
    status: hasMetrics ? (missingEvidence.length ? CONTEXTUAL_PRODUCTION_STATUS.PARTIAL : CONTEXTUAL_PRODUCTION_STATUS.AVAILABLE) : CONTEXTUAL_PRODUCTION_STATUS.UNAVAILABLE,
    position,
    playerId: input.playerContext.playerId,
    contextualMetrics: { ...metrics, benchmark: benchmarkResult },
    context: {
      competitionLevel: input.playerContext.competition.level,
      careerStage: input.playerContext.careerStage,
      season: evidence.season?.year ?? null,
      methodology: spec.methodology,
      methodologyVersion: spec.methodologyVersion,
      serviceVersion: FOUNDATION_POSITION_CONTEXTUAL_PRODUCTION_VERSION,
    },
    sample: input.sample,
    completeness: input.completeness,
    provenance: {
      canonicalModel: canonical?.value?.model ?? null,
      canonicalModelVersion: canonical?.value?.modelVersion ?? null,
      factualInputPaths: canonical?.value?.evidenceInventory?.suppliedPaths ?? [],
      unresolvedInputPaths: canonical?.value?.evidenceInventory?.unresolvedPaths ?? [],
      benchmarkId: benchmarkResult?.benchmarkId ?? null,
      benchmarkVersion: benchmarkResult?.benchmarkVersion ?? null,
    },
    missingEvidence,
    limitations,
    qualityAuthorization: benchmarkReady
      ? PRODUCTION_QUALITY_AUTHORIZATION.PROVISIONAL_QUALITY_DERIVATION
      : PRODUCTION_QUALITY_AUTHORIZATION.POSITION_RELATIVE_BENCHMARK_REQUIRED,
    validation: { valid: true, errors: [] },
  });
}

export default { deriveFoundationPositionContextualProduction };
