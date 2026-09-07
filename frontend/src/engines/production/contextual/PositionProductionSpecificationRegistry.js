export const POSITION_PRODUCTION_SPEC_REGISTRY_VERSION =
  "FIE-POSITION-PRODUCTION-SPEC-REGISTRY-1.0.0";

const FOUNDATION_POSITIONS = Object.freeze([
  "QB", "RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S",
]);

const QB_SPEC = Object.freeze({
  position: "QB",
  status: "REFERENCE_METHODOLOGY_AVAILABLE",
  methodology: "QB_CONTEXTUAL_RATE_AND_OPPORTUNITY_DERIVATION",
  methodologyVersion: "FIE-QB-CONTEXTUAL-PRODUCTION-1.0.0",
  factualInputs: Object.freeze([
    "offense.passing.completions",
    "offense.passing.attempts",
    "offense.passing.passingYards",
    "offense.passing.touchdowns",
    "offense.passing.interceptions",
    "offense.rushing.attempts",
    "offense.rushing.rushingYards",
    "offense.rushing.rushingTouchdowns",
    "season.games",
    "season.starts",
  ]),
  derivedMetrics: Object.freeze([
    "completionRate",
    "yardsPerAttempt",
    "touchdownRate",
    "interceptionRate",
    "passingYardsPerGame",
    "attemptsPerGame",
    "rushingYardsPerAttempt",
    "rushingYardsPerGame",
    "startRate",
  ]),
  qualityPolicy: Object.freeze({
    rawTotalsMayDirectlySetQuality: false,
    derivedRatesMayDirectlySetQuality: false,
    positionRelativeBenchmarkRequired: true,
    sampleContextRequired: true,
    competitionContextRequired: true,
    liveConsumerAuthorized: false,
  }),
});

const SPECS = Object.freeze({ QB: QB_SPEC });

export function normalizeProductionPosition(position) {
  if (typeof position !== "string") return null;
  const normalized = position.trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === "DT" || normalized === "NT" || normalized === "IDL") return "DL";
  if (["G", "C", "OG", "OC"].includes(normalized)) return "IOL";
  if (["DE", "OLB"].includes(normalized)) return "EDGE";
  return FOUNDATION_POSITIONS.includes(normalized) ? normalized : null;
}

export function getPositionProductionSpecification(position) {
  const normalized = normalizeProductionPosition(position);
  if (!normalized) return null;
  return SPECS[normalized] || Object.freeze({
    position: normalized,
    status: "REFERENCE_METHODOLOGY_PENDING",
    methodology: null,
    methodologyVersion: null,
    factualInputs: Object.freeze([]),
    derivedMetrics: Object.freeze([]),
    qualityPolicy: Object.freeze({
      rawTotalsMayDirectlySetQuality: false,
      derivedRatesMayDirectlySetQuality: false,
      positionRelativeBenchmarkRequired: true,
      sampleContextRequired: true,
      competitionContextRequired: true,
      liveConsumerAuthorized: false,
    }),
  });
}

export function getProductionSpecificationCoverage() {
  return FOUNDATION_POSITIONS.map((position) => getPositionProductionSpecification(position));
}

export default {
  normalizeProductionPosition,
  getPositionProductionSpecification,
  getProductionSpecificationCoverage,
};
