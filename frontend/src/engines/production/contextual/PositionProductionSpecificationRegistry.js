export const POSITION_PRODUCTION_SPEC_REGISTRY_VERSION =
  "FIE-POSITION-PRODUCTION-SPEC-REGISTRY-1.1.0";

const FOUNDATION_POSITIONS = Object.freeze([
  "QB", "RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S",
]);

const QUALITY_POLICY = Object.freeze({
  rawTotalsMayDirectlySetQuality: false,
  derivedRatesMayDirectlySetQuality: false,
  positionRelativeBenchmarkRequired: true,
  sampleContextRequired: true,
  competitionContextRequired: true,
  overallProductionScoreAuthorized: false,
  liveConsumerAuthorized: false,
});

function spec(position, family, factualInputs, derivedMetrics, notes = []) {
  return Object.freeze({
    position,
    family,
    status: "REFERENCE_METHODOLOGY_AVAILABLE",
    methodology: `${position}_CONTEXTUAL_PRODUCTION_DERIVATION`,
    methodologyVersion: `FIE-${position}-CONTEXTUAL-PRODUCTION-1.0.0`,
    factualInputs: Object.freeze(factualInputs),
    derivedMetrics: Object.freeze(derivedMetrics),
    notes: Object.freeze(notes),
    qualityPolicy: QUALITY_POLICY,
  });
}

const SPECS = Object.freeze({
  QB: spec("QB", "QUARTERBACK", [
    "offense.passing.completions", "offense.passing.attempts", "offense.passing.passingYards",
    "offense.passing.touchdowns", "offense.passing.interceptions", "offense.rushing.attempts",
    "offense.rushing.rushingYards", "offense.rushing.rushingTouchdowns", "season.games", "season.starts",
  ], [
    "passing.completionRate", "passing.yardsPerAttempt", "passing.touchdownRate", "passing.interceptionRate",
    "passing.attemptsPerGame", "passing.passingYardsPerGame", "rushing.rushingYardsPerAttempt",
    "rushing.rushingYardsPerGame", "opportunity.startRate",
  ]),
  RB: spec("RB", "OFFENSIVE_SKILL", [
    "offense.rushing.attempts", "offense.rushing.rushingYards", "offense.rushing.rushingTouchdowns",
    "offense.receiving.targets", "offense.receiving.receptions", "offense.receiving.receivingYards",
    "offense.receiving.receivingTouchdowns", "season.games", "season.starts",
  ], [
    "rushing.yardsPerCarry", "rushing.attemptsPerGame", "rushing.yardsPerGame", "rushing.touchdownRate",
    "receiving.catchRate", "receiving.yardsPerTarget", "receiving.yardsPerReception",
    "combined.scrimmageYardsPerTouch", "combined.scrimmageYardsPerGame", "opportunity.startRate",
  ]),
  WR: spec("WR", "RECEIVING_SKILL", [
    "offense.receiving.targets", "offense.receiving.receptions", "offense.receiving.receivingYards",
    "offense.receiving.receivingTouchdowns", "season.games", "season.starts",
  ], [
    "receiving.catchRate", "receiving.yardsPerTarget", "receiving.yardsPerReception",
    "receiving.receptionsPerGame", "receiving.yardsPerGame", "opportunity.startRate",
  ]),
  TE: spec("TE", "RECEIVING_SKILL", [
    "offense.receiving.targets", "offense.receiving.receptions", "offense.receiving.receivingYards",
    "offense.receiving.receivingTouchdowns", "season.games", "season.starts",
  ], [
    "receiving.catchRate", "receiving.yardsPerTarget", "receiving.yardsPerReception",
    "receiving.receptionsPerGame", "receiving.yardsPerGame", "opportunity.startRate",
  ], ["Receiving Production does not represent the complete value of a tight end; blocking remains a separate evidence need."]),
  OT: spec("OT", "OFFENSIVE_LINE", [
    "advanced.snapCount", "advanced.passBlockSnaps", "advanced.pressuresAllowed", "advanced.sacksAllowed",
    "advanced.penalties", "season.games", "season.starts",
  ], [
    "protection.pressuresAllowedPer100PassBlockSnaps", "protection.sacksAllowedPer100PassBlockSnaps",
    "discipline.penaltiesPer100Snaps", "opportunity.startRate",
  ], ["Conventional offensive box-score totals are not valid offensive-line Production substitutes."]),
  IOL: spec("IOL", "OFFENSIVE_LINE", [
    "advanced.snapCount", "advanced.passBlockSnaps", "advanced.pressuresAllowed", "advanced.sacksAllowed",
    "advanced.penalties", "season.games", "season.starts",
  ], [
    "protection.pressuresAllowedPer100PassBlockSnaps", "protection.sacksAllowedPer100PassBlockSnaps",
    "discipline.penaltiesPer100Snaps", "opportunity.startRate",
  ], ["Conventional offensive box-score totals are not valid offensive-line Production substitutes."]),
  DL: spec("DL", "DEFENSIVE_FRONT", [
    "defense.tackles", "defense.tacklesForLoss", "defense.sacks", "defense.quarterbackPressures",
    "defense.forcedFumbles", "advanced.snapCount", "season.games", "season.starts",
  ], [
    "disruption.pressuresPerGame", "disruption.sacksPerGame", "disruption.tacklesForLossPerGame",
    "disruption.pressuresPer100Snaps", "tackling.tacklesPerGame", "tackling.tacklesPer100Snaps",
  ]),
  EDGE: spec("EDGE", "DEFENSIVE_FRONT", [
    "defense.tackles", "defense.tacklesForLoss", "defense.sacks", "defense.quarterbackPressures",
    "defense.forcedFumbles", "advanced.snapCount", "season.games", "season.starts",
  ], [
    "disruption.pressuresPerGame", "disruption.sacksPerGame", "disruption.tacklesForLossPerGame",
    "disruption.pressuresPer100Snaps", "tackling.tacklesPerGame", "tackling.tacklesPer100Snaps",
  ], ["Sack totals alone may not determine pass-rush Production quality."]),
  LB: spec("LB", "LINEBACKER", [
    "defense.tackles", "defense.tacklesForLoss", "defense.sacks", "defense.quarterbackPressures",
    "defense.passBreakups", "defense.interceptions", "advanced.snapCount", "season.games", "season.starts",
  ], [
    "disruption.pressuresPerGame", "disruption.sacksPerGame", "tackling.tacklesPerGame",
    "tackling.tacklesPer100Snaps", "opportunity.games",
  ]),
  CB: spec("CB", "DEFENSIVE_BACK", [
    "defense.tackles", "defense.passBreakups", "defense.interceptions", "advanced.coverageTargets",
    "advanced.yardsAllowedPerTarget", "advanced.passerRatingAllowed", "advanced.snapCount", "season.games", "season.starts",
  ], [
    "coverageProduction.passBreakupsPerGame", "coverageProduction.interceptionsPerGame",
    "coverageProduction.ballProductionsPerTarget", "coverageProduction.yardsAllowedPerTarget",
    "tackling.tacklesPerGame",
  ], ["Target volume is context, not quality; more or fewer targets may not directly improve a coverage evaluation."]),
  S: spec("S", "DEFENSIVE_BACK", [
    "defense.tackles", "defense.passBreakups", "defense.interceptions", "defense.quarterbackPressures",
    "advanced.coverageTargets", "advanced.yardsAllowedPerTarget", "advanced.passerRatingAllowed",
    "advanced.snapCount", "season.games", "season.starts",
  ], [
    "coverageProduction.passBreakupsPerGame", "coverageProduction.interceptionsPerGame",
    "coverageProduction.ballProductionsPerTarget", "tackling.tacklesPerGame", "disruption.pressuresPerGame",
  ]),
});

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
  return normalized ? SPECS[normalized] || null : null;
}

export function getProductionSpecificationCoverage() {
  return FOUNDATION_POSITIONS.map((position) => SPECS[position]);
}

export default {
  normalizeProductionPosition,
  getPositionProductionSpecification,
  getProductionSpecificationCoverage,
};
