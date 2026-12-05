import { MEASUREMENT_AUTHORITY, METRIC_AGGREGATION_POLICY, normalizeMeasurementRecord, normalizeProductionSeason } from "./ProspectFactContracts.js";

const key = (record) => [record.applicationProspectRef || record.providerPlayerId, record.season, String(record.school || "").toLowerCase(), record.scope || "SEASON", record.sourceId].join("|");
export function deduplicateProduction(records = []) {
  const map = new Map();
  for (const record of records.map(normalizeProductionSeason)) {
    const recordKey = key(record); const prior = map.get(recordKey);
    if (!prior) map.set(recordKey, record);
    else map.set(recordKey, { ...prior, statistics: { ...prior.statistics, ...record.statistics }, provenance: [prior.provenance, record.provenance].filter(Boolean) });
  }
  return [...map.values()];
}
export function buildCareerTotals(records = []) {
  const seasons = deduplicateProduction(records);
  const statistics = {};
  for (const [name, policy] of Object.entries(METRIC_AGGREGATION_POLICY)) {
    if (policy.type === "SUM") { const values = seasons.map((season) => season.statistics[name]).filter(Number.isFinite); if (values.length) statistics[name] = values.reduce((sum, value) => sum + value, 0); }
  }
  for (const [name, policy] of Object.entries(METRIC_AGGREGATION_POLICY)) if (policy.type === "RATIO" && Number.isFinite(statistics[policy.numerator]) && statistics[policy.denominator] > 0) statistics[name] = statistics[policy.numerator] / statistics[policy.denominator] * policy.multiplier;
  return { scope: "CAREER", seasons: seasons.length, statistics, aggregation: "EXPLICIT_METRIC_POLICY", limitations: ["Rates are calculated only from compatible retained numerators and denominators; unsupported efficiencies remain unavailable."] };
}
export function reconcileMeasurements(records = []) {
  const history = records.map(normalizeMeasurementRecord).filter((record) => record.heightInches !== null || record.weightPounds !== null || Object.keys(record).some((key) => /Seconds|Inches|Reps$/.test(key) && record[key] !== null));
  const authority = MEASUREMENT_AUTHORITY;
  history.sort((a, b) => (authority[b.sourceClassification] || 0) - (authority[a.sourceClassification] || 0) || String(b.observedAt || "").localeCompare(String(a.observedAt || "")));
  const fields = ["heightInches","weightPounds","armLengthInches","handSizeInches","wingspanInches","fortySeconds","tenSplitSeconds","verticalInches","broadJumpInches","benchReps","threeConeSeconds","shortShuttleSeconds"];
  const current = { fieldProvenance: {} };
  for (const field of fields) { const selected = history.find((record) => record[field] !== null); current[field] = selected?.[field] ?? null; if (selected) current.fieldProvenance[field] = { sourceId: selected.sourceId, sourceClassification: selected.sourceClassification, observedAt: selected.observedAt, event: selected.event }; }
  return { current: Object.keys(current.fieldProvenance).length ? current : null, history, conflict: fields.some((field) => new Set(history.map((item) => item[field]).filter((value) => value !== null)).size > 1) };
}
export function resolveAcquiredIdentity(input, resolver) {
  const resolution = resolver(input);
  return resolution?.status === "RESOLVED" ? { status: "RESOLVED", applicationProspectRef: resolution.prospect.applicationProspectRef } : { status: resolution?.status || "UNRESOLVED", applicationProspectRef: null, quarantine: true, reason: "IDENTITY_OR_TRANSFER_CONTEXT_NOT_UNIQUELY_RESOLVED" };
}
