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

export const QB_CONTEXTUAL_PRODUCTION_METHOD_VERSION =
  "FIE-QB-CONTEXTUAL-PRODUCTION-1.0.0";

function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function safeRate(numerator, denominator, scale = 1) {
  const n = finite(numerator);
  const d = finite(denominator);
  if (n === null || d === null || d <= 0) return null;
  return (n / d) * scale;
}

function rounded(value, digits = 3) {
  return value === null ? null : Number(value.toFixed(digits));
}

function mismatch(supplied, calculated, tolerance = 0.15) {
  const left = finite(supplied);
  if (left === null || calculated === null) return false;
  return Math.abs(left - calculated) > tolerance;
}

function invalidResult(input, errors) {
  return createContextualProductionResult({
    status: CONTEXTUAL_PRODUCTION_STATUS.INVALID,
    position: input?.playerContext?.position ?? null,
    playerId: input?.playerContext?.playerId ?? null,
    qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
    limitations: ["A valid QB ProductionInputProjection is required."],
    validation: { valid: false, errors },
  });
}

export function deriveQBContextualProduction(productionInput, { benchmark = null } = {}) {
  const input = createProductionInput(productionInput);
  if (!input.validation.valid) return invalidResult(input, input.validation.errors);

  if (String(input.playerContext?.position || "").toUpperCase() !== "QB") {
    return invalidResult(input, [{
      code: "POSITION_NOT_QB",
      path: "playerContext.position",
      message: "QB contextual Production derivation requires position QB.",
    }]);
  }

  const canonical = getCanonicalProductionIntelligenceResult(input);
  if (![DATA_STATES.AVAILABLE, DATA_STATES.INSUFFICIENT_SAMPLE].includes(input.evidenceState)) {
    return createContextualProductionResult({
      status: CONTEXTUAL_PRODUCTION_STATUS.UNAVAILABLE,
      position: "QB",
      playerId: input.playerContext.playerId,
      qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
      context: {
        competitionLevel: input.playerContext.competition.level,
        careerStage: input.playerContext.careerStage,
      },
      sample: input.sample,
      completeness: input.completeness,
      provenance: {
        canonicalModel: canonical?.value?.model ?? null,
        canonicalModelVersion: canonical?.value?.modelVersion ?? null,
      },
      missingEvidence: ["objectiveEvidence"],
      limitations: ["No contextual Production metrics were derived from unavailable or unknown evidence."],
    });
  }

  const evidence = canonical?.value?.objectiveEvidence || {};
  const season = evidence.season || {};
  const passing = evidence.offense?.passing || {};
  const rushing = evidence.offense?.rushing || {};
  const games = finite(season.games ?? input.sample?.opportunities?.games);
  const starts = finite(season.starts ?? input.sample?.opportunities?.starts);
  const attempts = finite(passing.attempts);
  const completions = finite(passing.completions);
  const passingYards = finite(passing.passingYards);
  const passingTouchdowns = finite(passing.touchdowns);
  const interceptions = finite(passing.interceptions);
  const rushAttempts = finite(rushing.attempts);
  const rushingYards = finite(rushing.rushingYards);

  const completionRate = rounded(safeRate(completions, attempts, 100), 1);
  const yardsPerAttempt = rounded(safeRate(passingYards, attempts), 2);
  const touchdownRate = rounded(safeRate(passingTouchdowns, attempts, 100), 2);
  const interceptionRate = rounded(safeRate(interceptions, attempts, 100), 2);
  const passingYardsPerGame = rounded(safeRate(passingYards, games), 2);
  const attemptsPerGame = rounded(safeRate(attempts, games), 2);
  const rushingYardsPerAttempt = rounded(safeRate(rushingYards, rushAttempts), 2);
  const rushingYardsPerGame = rounded(safeRate(rushingYards, games), 2);
  const startRate = rounded(safeRate(starts, games, 100), 1);

  const reconciliation = [];
  if (mismatch(passing.completionPercentage, completionRate)) {
    reconciliation.push("SUPPLIED_COMPLETION_PERCENTAGE_DIFFERS_FROM_DERIVED_RATE");
  }
  if (mismatch(passing.yardsPerAttempt, yardsPerAttempt)) {
    reconciliation.push("SUPPLIED_YARDS_PER_ATTEMPT_DIFFERS_FROM_DERIVED_RATE");
  }

  const metrics = {
    passing: {
      attempts,
      completions,
      passingYards,
      passingTouchdowns,
      interceptions,
      completionRate,
      yardsPerAttempt,
      touchdownRate,
      interceptionRate,
      attemptsPerGame,
      passingYardsPerGame,
    },
    rushing: {
      attempts: rushAttempts,
      rushingYards,
      rushingTouchdowns: finite(rushing.rushingTouchdowns),
      rushingYardsPerAttempt,
      rushingYardsPerGame,
    },
    opportunity: {
      games,
      starts,
      startRate,
    },
  };

  const missingEvidence = [];
  if (attempts === null) missingEvidence.push("offense.passing.attempts");
  if (games === null) missingEvidence.push("season.games");
  if (input.sample.status !== PRODUCTION_SAMPLE_STATUS.SUFFICIENT) {
    missingEvidence.push("declaredSufficientSample");
  }

  const limitations = [
    "Contextual rates are mathematical transformations of supplied objective evidence, not player-quality grades.",
    "No embedded or implicit position-relative benchmark may be used; any benchmark must be supplied through the governed benchmark contract.",
    "No canonical overall Production quality score or numeric quality-confidence value is authorized.",
  ];
  if (input.completeness.status !== PRODUCTION_COMPLETENESS.COMPLETE) {
    limitations.push("Production evidence is not declared complete for its stated scope.");
  }
  if (reconciliation.length) {
    limitations.push("One or more supplied derived statistics differ from recomputation and require evidence reconciliation.");
  }

  const flattenedMetrics = {
    "passing.completionRate": completionRate,
    "passing.yardsPerAttempt": yardsPerAttempt,
    "passing.touchdownRate": touchdownRate,
    "passing.interceptionRate": interceptionRate,
    "passing.attemptsPerGame": attemptsPerGame,
    "passing.passingYardsPerGame": passingYardsPerGame,
    "rushing.rushingYardsPerAttempt": rushingYardsPerAttempt,
    "rushing.rushingYardsPerGame": rushingYardsPerGame,
    "opportunity.startRate": startRate,
  };
  const benchmarkResult = benchmark
    ? benchmarkContextualProductionMetrics({
        position: "QB",
        competitionLevel: input.playerContext.competition.level,
        metrics: flattenedMetrics,
        benchmark,
      })
    : null;
  if (!benchmark) missingEvidence.push("positionRelativeBenchmark");
  if (benchmarkResult?.blockers?.length) {
    limitations.push("Supplied benchmark failed one or more governance checks.");
  }
  const benchmarkReady = Boolean(
    benchmarkResult && !benchmarkResult.blockers.length && benchmarkResult.readyMetricCount > 0
  );
  const status = missingEvidence.length || reconciliation.length
    ? CONTEXTUAL_PRODUCTION_STATUS.PARTIAL
    : CONTEXTUAL_PRODUCTION_STATUS.AVAILABLE;
  const spec = getPositionProductionSpecification("QB");

  return createContextualProductionResult({
    status,
    position: "QB",
    playerId: input.playerContext.playerId,
    contextualMetrics: { ...metrics, benchmark: benchmarkResult },
    context: {
      competitionLevel: input.playerContext.competition.level,
      careerStage: input.playerContext.careerStage,
      season: season.year ?? null,
      school: season.school ?? null,
      team: season.team ?? null,
      methodology: spec.methodology,
      methodologyVersion: QB_CONTEXTUAL_PRODUCTION_METHOD_VERSION,
      reconciliation,
    },
    sample: input.sample,
    completeness: input.completeness,
    provenance: {
      canonicalModel: canonical?.value?.model ?? null,
      canonicalModelVersion: canonical?.value?.modelVersion ?? null,
      factualInputPaths: canonical?.value?.evidenceInventory?.suppliedPaths ?? [],
      unresolvedInputPaths: canonical?.value?.evidenceInventory?.unresolvedPaths ?? [],
      declaredScope: input.completeness.scope,
      sourceRefs: [],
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

export default { deriveQBContextualProduction };
