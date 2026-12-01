export const GOVERNED_PROSPECT_POSITION_FACTUAL_DERIVATION_VERSION =
  "P27-POSITION-COMPONENT-FACTUAL-DERIVATION-1.1.0";

function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function divide(numerator, denominator, multiplier = 1) {
  const n = finite(numerator);
  const d = finite(denominator);
  if (n == null || d == null || d <= 0) return null;
  return (n / d) * multiplier;
}

function freezeMetrics(metrics) {
  return Object.freeze(Object.fromEntries(
    Object.entries(metrics).map(([key, value]) => [key, finite(value)])
  ));
}

function qbDerivation(stats = {}) {
  return Object.freeze({
    position: "QB",
    kind: "QB_FACTUAL_PRODUCTION_DERIVATION",
    metrics: freezeMetrics({
      completionPercentage: divide(stats.passingCompletions, stats.passingAttempts, 100),
      passingYardsPerAttempt: divide(stats.passingYards, stats.passingAttempts),
      passingTouchdownRate: divide(stats.passingTouchdowns, stats.passingAttempts, 100),
      interceptionRate: divide(stats.interceptions, stats.passingAttempts, 100),
      touchdownToInterceptionRatio: divide(stats.passingTouchdowns, stats.interceptions),
      rushingYardsPerAttempt: divide(stats.rushingYards, stats.rushingAttempts),
    }),
    scoringAuthorized: false,
    scoringBlockers: Object.freeze([
      "APPROVED_QB_POSITION_RELATIVE_PRODUCTION_CALIBRATION_REQUIRED",
      "QB_ACCURACY_REQUIRES_GOVERNED_DIRECT_OBSERVATION_OR_APPROVED_DERIVATION_METHOD",
      "QB_PROCESSING_REQUIRES_GOVERNED_DIRECT_OBSERVATION",
      "QB_DECISION_MAKING_REQUIRES_GOVERNED_DIRECT_OBSERVATION",
    ]),
  });
}

function rbDerivation(stats = {}) {
  return Object.freeze({
    position: "RB",
    kind: "RB_FACTUAL_PRODUCTION_DERIVATION",
    metrics: freezeMetrics({
      rushingYardsPerAttempt: divide(stats.rushingYards, stats.rushingAttempts),
      rushingAttemptsPerGame: divide(stats.rushingAttempts, stats.games),
      rushingYardsPerGame: divide(stats.rushingYards, stats.games),
      rushingTouchdownRate: divide(stats.rushingTouchdowns, stats.rushingAttempts, 100),
      receivingCatchRate: divide(stats.receptions, stats.targets, 100),
      receivingYardsPerTarget: divide(stats.receivingYards, stats.targets),
      receivingYardsPerReception: divide(stats.receivingYards, stats.receptions),
      scrimmageYardsPerTouch: divide(
        finite(stats.rushingYards) != null && finite(stats.receivingYards) != null ? stats.rushingYards + stats.receivingYards : null,
        finite(stats.rushingAttempts) != null && finite(stats.receptions) != null ? stats.rushingAttempts + stats.receptions : null
      ),
      scrimmageYardsPerGame: divide(
        finite(stats.rushingYards) != null && finite(stats.receivingYards) != null ? stats.rushingYards + stats.receivingYards : null,
        stats.games
      ),
      startRate: divide(stats.starts, stats.games),
    }),
    scoringAuthorized: false,
    scoringBlockers: Object.freeze([
      "APPROVED_RB_POSITION_RELATIVE_PRODUCTION_CALIBRATION_REQUIRED",
      "RB_SAMPLE_CONTEXT_REQUIRED",
      "RB_COMPETITION_CONTEXT_REQUIRED",
    ]),
  });
}

function otDerivation(stats = {}) {
  return Object.freeze({
    position: "OT",
    kind: "OT_FACTUAL_PARTICIPATION_DERIVATION",
    metrics: freezeMetrics({
      startsPerGame: divide(stats.starts, stats.games),
      offensiveSnapsPerGame: divide(stats.offensiveSnaps, stats.games),
    }),
    scoringAuthorized: false,
    scoringBlockers: Object.freeze([
      "OT_PLAYER_TRAITS_REQUIRE_GOVERNED_DIRECT_OBSERVATION",
      "APPROVED_OT_POSITION_RELATIVE_ATHLETIC_BENCHMARK_REQUIRED",
      "APPROVED_OT_PRODUCTION_OR_PARTICIPATION_SCORING_METHOD_REQUIRED",
      "OT_FOOTBALL_IQ_REQUIRES_GOVERNED_DIRECT_OBSERVATION",
    ]),
  });
}

function edgeDerivation(stats = {}) {
  return Object.freeze({
    position: "EDGE",
    kind: "EDGE_FACTUAL_PRODUCTION_DERIVATION",
    metrics: freezeMetrics({
      sacksPerGame: divide(stats.sacks, stats.games),
      startsPerGame: divide(stats.starts, stats.games),
    }),
    scoringAuthorized: false,
    scoringBlockers: Object.freeze([
      "APPROVED_EDGE_POSITION_RELATIVE_PRODUCTION_CALIBRATION_REQUIRED",
      "EDGE_PLAYER_TRAITS_REQUIRE_GOVERNED_DIRECT_OBSERVATION",
      "APPROVED_EDGE_POSITION_RELATIVE_ATHLETIC_BENCHMARK_REQUIRED",
      "EDGE_FOOTBALL_IQ_REQUIRES_GOVERNED_DIRECT_OBSERVATION",
    ]),
  });
}

function genericDerivation(position) {
  return Object.freeze({
    position: position || null,
    kind: "NO_POSITION_FACTUAL_DERIVATION_REGISTERED",
    metrics: Object.freeze({}),
    scoringAuthorized: false,
    scoringBlockers: Object.freeze([]),
  });
}

export function deriveGovernedProspectPositionFacts({ position, statistics = {} } = {}) {
  switch (position) {
    case "QB": return qbDerivation(statistics);
    case "RB": return rbDerivation(statistics);
    case "OT": return otDerivation(statistics);
    case "EDGE": return edgeDerivation(statistics);
    default: return genericDerivation(position);
  }
}

export default Object.freeze({ deriveGovernedProspectPositionFacts });
