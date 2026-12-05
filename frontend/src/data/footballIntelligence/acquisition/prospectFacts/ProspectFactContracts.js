export const FACT_STATUS = Object.freeze({ VERIFIED: "VERIFIED", MISSING: "MISSING", CONFLICT: "CONFLICT", UNRESOLVED_IDENTITY: "UNRESOLVED_IDENTITY" });
export const MEASUREMENT_SOURCE_CLASS = Object.freeze({ OFFICIAL_ROSTER: "OFFICIAL_ROSTER", OFFICIAL_COMBINE: "OFFICIAL_COMBINE", OFFICIAL_ALL_STAR: "OFFICIAL_ALL_STAR", OFFICIAL_PRO_DAY: "OFFICIAL_PRO_DAY", THIRD_PARTY_REPORTED: "THIRD_PARTY_REPORTED" });
// BETA-13 M: per-field authority when a single headline value is needed. Events are never merged for display:
// Combine, Pro Day, all-star, school-listed and publisher-listed measurements stay separate (resolveMeasurementEvents).
export const MEASUREMENT_AUTHORITY = Object.freeze({ OFFICIAL_COMBINE: 5, OFFICIAL_PRO_DAY: 4, OFFICIAL_ALL_STAR: 3, OFFICIAL_ROSTER: 2, THIRD_PARTY_REPORTED: 1 });
export const PRODUCTION_SCOPE = Object.freeze({ SEASON: "SEASON", CAREER: "CAREER" });
export const METRIC_AGGREGATION_POLICY = Object.freeze({
  games: { type: "SUM" }, starts: { type: "SUM" }, attempts: { type: "SUM" }, completions: { type: "SUM" },
  passingYards: { type: "SUM" }, passingTouchdowns: { type: "SUM" }, interceptions: { type: "SUM" },
  carries: { type: "SUM" }, rushingYards: { type: "SUM" }, rushingTouchdowns: { type: "SUM" },
  receptions: { type: "SUM" }, receivingYards: { type: "SUM" }, receivingTouchdowns: { type: "SUM" },
  tackles: { type: "SUM" }, soloTackles: { type: "SUM" }, tacklesForLoss: { type: "SUM" }, sacks: { type: "SUM" },
  passesDefended: { type: "SUM" }, forcedFumbles: { type: "SUM" }, defensiveInterceptions: { type: "SUM" },
  completionPercentage: { type: "RATIO", numerator: "completions", denominator: "attempts", multiplier: 100 },
  yardsPerCarry: { type: "RATIO", numerator: "rushingYards", denominator: "carries", multiplier: 1 },
  yardsPerReception: { type: "RATIO", numerator: "receivingYards", denominator: "receptions", multiplier: 1 },
});

export function numberOrNull(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const number = Number(value); return Number.isFinite(number) ? number : null;
}
export function normalizeHeightInches(value) {
  if (typeof value === "number") return value > 40 && value < 100 ? value : null;
  const text = String(value || "").trim();
  const feet = text.match(/^(\d)\s*[-'′]\s*(\d{1,2})/); if (feet) return Number(feet[1]) * 12 + Number(feet[2]);
  const inches = numberOrNull(text); return inches && inches > 40 && inches < 100 ? inches : null;
}
export function normalizeMeasurementRecord(input = {}) {
  return { sourceId: input.sourceId || null, sourceClassification: input.sourceClassification || null, observedAt: input.observedAt || null, event: input.event || null,
    eventDate: input.eventDate || null, eventSeason: numberOrNull(input.eventSeason), sourceUrl: input.sourceUrl || null,
    heightInches: normalizeHeightInches(input.heightInches ?? input.height), weightPounds: numberOrNull(input.weightPounds ?? input.weight), armLengthInches: numberOrNull(input.armLengthInches), handSizeInches: numberOrNull(input.handSizeInches), wingspanInches: numberOrNull(input.wingspanInches), fortySeconds: numberOrNull(input.fortySeconds), tenSplitSeconds: numberOrNull(input.tenSplitSeconds), verticalInches: numberOrNull(input.verticalInches), broadJumpInches: numberOrNull(input.broadJumpInches), benchReps: numberOrNull(input.benchReps), threeConeSeconds: numberOrNull(input.threeConeSeconds), shortShuttleSeconds: numberOrNull(input.shortShuttleSeconds) };
}
export function normalizeProductionSeason(input = {}) {
  const statistics = Object.fromEntries(Object.entries(input.statistics || {}).map(([key, value]) => [key, numberOrNull(value)]).filter(([, value]) => value !== null));
  return { applicationProspectRef: input.applicationProspectRef || null, providerPlayerId: input.providerPlayerId || input.sourcePlayerId || null, season: numberOrNull(input.season), school: input.school || null, position: input.position || null, games: numberOrNull(input.games), starts: numberOrNull(input.starts), statistics, scope: PRODUCTION_SCOPE.SEASON, sourceId: input.sourceId || null, provenance: input.provenance || null };
}
