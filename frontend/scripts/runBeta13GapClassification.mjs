// LBHT MDS BETA-13 completion amendment B/C: per-prospect gap classification, coverage by dimension,
// and the whole-inventory research queue.
//
// Read-only over generated reports (run runBeta13CFBDBulkMaterialization.mjs and
// runBeta13ResearchCoverage.mjs first). Classifies every missing statistic and measurement into one of:
//   AVAILABLE_NOT_ACQUIRED, ACQUIRED_NOT_MATERIALIZED, ACQUIRED_NOT_DISPLAYED,
//   IDENTITY_OR_NORMALIZATION_FAILURE, CONFLICTING_SOURCE_INFORMATION, GENUINELY_UNAVAILABLE,
//   NOT_APPLICABLE
// Distinguishes "any stat record" from position-appropriate coverage. The research queue weighs missing
// information, staleness, available sources, efficiency, relevance, position and existing depth; an aging
// term (days since the prospect was last served, persisted in data/research-beta13/research_queue_state.json)
// guarantees low-ranked prospects are not deferred indefinitely.
//
// Usage (from frontend/): node scripts/runBeta13GapClassification.mjs [--now YYYY-MM-DD] [--serve N]
// --serve N marks the first N queue entries as served today (only when a research batch actually ran).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const now = option("--now", new Date().toISOString().slice(0, 10));
const dir = path.join(root, "data", "research-beta13");
const readJson = (file, fallback = null) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const coverage = readJson(path.join(dir, "prospect_research_coverage.json"));
const bulk = readJson(path.join(dir, "cfbd_bulk_materialization.json"));
if (!coverage || !bulk) { console.error("Run runBeta13CFBDBulkMaterialization.mjs and runBeta13ResearchCoverage.mjs first"); process.exit(1); }
const p27 = readJson(path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "P27ProductionIntelligenceSnapshot.json"), { profiles: [] });
const bulkRows = new Map(bulk.rows.map((r) => [r.applicationProspectRef, r]));
const retainedRefs = new Set((p27.profiles || []).filter((p) => (p.seasons || [p]).some((s) => Object.values(s.statistics || {}).some(Number.isFinite))).map((p) => p.playerRef));

const GROUP = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", OT: "OL", OG: "OL", OL: "OL", C: "OL", IOL: "OL", DL: "DL", DT: "DL", EDGE: "EDGE", DE: "EDGE", LB: "LB", CB: "DB", S: "DB", SAF: "DB", DB: "DB", K: "ST", P: "ST", LS: "ST" };
// Position-appropriate statistical families (any one key in each required family).
const REQUIRED = {
  QB: [/^(passingYards|passYards)$/, /^(completions|attempts)$/], RB: [/^rushingYards$/, /^(carries|rushingAttempts)$/], WR: [/^receivingYards$/, /^receptions$/], TE: [/^receivingYards$/, /^receptions$/],
  DL: [/^(tackles|totalTackles)$/, /^(sacks|tacklesForLoss)$/], EDGE: [/^(tackles|totalTackles)$/, /^sacks$/], LB: [/^(tackles|totalTackles)$/, /^(tacklesForLoss|sacks)$/], DB: [/^(tackles|totalTackles)$/, /^(passesDefended|defensiveInterceptions|interceptions|passBreakups)$/],
};
const comprehensive = (group, keys) => !REQUIRED[group] || REQUIRED[group].every((re) => keys.some((k) => re.test(k)));

function classifyStats(row, group) {
  if (row.has.currentStats) return null;
  // OL: no box-score production, but games played/started are real and published in official school
  // participation records (CFBD does not provide them), so they are available but not yet acquired.
  if (group === "OL") return "AVAILABLE_NOT_ACQUIRED_OFFICIAL_PARTICIPATION";
  if (group === "ST") return "NOT_APPLICABLE"; // kicking/punting categories are outside the governed stat map
  const b = bulkRows.get(row.applicationProspectRef);
  if (row.detail.statSeasons > 0) return "AVAILABLE_NOT_ACQUIRED"; // prior season only: current season not yet acquired
  // A retained record the position presentation withholds carries stats from another position family
  // (for example a listed RB with only defensive stats): the record conflicts with the listed position.
  if (retainedRefs.has(row.applicationProspectRef)) return "CONFLICTING_SOURCE_INFORMATION";
  if (b?.status === "AMBIGUOUS") return "IDENTITY_OR_NORMALIZATION_FAILURE";
  if (b?.status === "NO_NAME_MATCH_AT_SCHOOL") return "CONFLICTING_SOURCE_INFORMATION"; // listed school's roster does not carry him
  if (b?.status === "MATCHED") return b.seasons?.length ? "ACQUIRED_NOT_DISPLAYED" : "GENUINELY_UNAVAILABLE"; // on roster, provider recorded no stats
  return "AVAILABLE_NOT_ACQUIRED"; // school not yet in the CFBD cache
}
function classifyMeasurements(row) {
  if (row.detail.hasHeight && row.detail.hasWeight) return null;
  const b = bulkRows.get(row.applicationProspectRef);
  if (b?.status === "MATCHED") return b.listedMeasurements ? "ACQUIRED_NOT_DISPLAYED" : "GENUINELY_UNAVAILABLE";
  if (b?.status === "AMBIGUOUS") return "IDENTITY_OR_NORMALIZATION_FAILURE";
  if (b?.status === "NO_NAME_MATCH_AT_SCHOOL") return "CONFLICTING_SOURCE_INFORMATION";
  return "AVAILABLE_NOT_ACQUIRED";
}

const band = (ordinal) => (ordinal == null ? "unranked" : ordinal <= 32 ? "1-32" : ordinal <= 100 ? "33-100" : ordinal <= 200 ? "101-200" : ordinal <= 300 ? "201-300" : "301+");
const rows = coverage.rows.filter((r) => r.draftable).map((r) => {
  const group = GROUP[String(r.position).toUpperCase()] || "OTHER";
  const keys = r.detail.latestStatKeys || [];
  return { ...r, group, band: band(r.marketOrdinal),
    statRecord: r.detail.statSeasons > 0, statComprehensive: r.has.currentStats && comprehensive(group, keys),
    statGap: classifyStats(r, group), measurementGap: classifyMeasurements(r) };
});

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const summarize = (list) => ({ prospects: list.length,
  anyStatRecord: pct(list.filter((r) => r.statRecord).length, list.length), currentSeasonStats: pct(list.filter((r) => r.has.currentStats).length, list.length),
  positionAppropriateCurrent: pct(list.filter((r) => r.statComprehensive || (r.has.currentStats && !REQUIRED[r.group])).length, list.length),
  careerRecord: pct(list.filter((r) => r.has.careerStats).length, list.length),
  height: pct(list.filter((r) => r.detail.hasHeight).length, list.length), weight: pct(list.filter((r) => r.detail.hasWeight).length, list.length), athleticTesting: pct(list.filter((r) => r.detail.hasTesting).length, list.length),
  scouting: pct(list.filter((r) => r.has.scouting).length, list.length), consensus: pct(list.filter((r) => r.has.consensus).length, list.length), news: pct(list.filter((r) => r.has.news).length, list.length) });
const by = (key) => Object.fromEntries([...new Set(rows.map((r) => r[key]))].sort().map((k) => [k, summarize(rows.filter((r) => r[key] === k))]));
const tally = (field) => rows.reduce((acc, r) => (r[field] ? { ...acc, [r[field]]: (acc[r[field]] || 0) + 1 } : acc), {});
const statCategory = Object.fromEntries(Object.entries({ passing: /^(passingYards|completions|attempts)$/, rushing: /^(rushingYards|carries)$/, receiving: /^(receivingYards|receptions)$/, defensive: /^(tackles|sacks|tacklesForLoss|passesDefended|defensiveInterceptions)$/ })
  .map(([name, re]) => [name, rows.filter((r) => (r.detail.latestStatKeys || []).some((k) => re.test(k))).length]));
const measurementSource = rows.reduce((acc, r) => { const k = r.detail.measurementSource || "NONE"; acc[k] = (acc[k] || 0) + 1; return acc; }, {});

// ---- research queue (whole inventory, aging prevents indefinite deferral) ----
const statePath = path.join(dir, "research_queue_state.json");
const state = readJson(statePath, { lastServed: {} });
const cachedOrPlanned = new Set(bulk.rows.filter((r) => r.status !== "SCHOOL_NOT_IN_CACHE").map((r) => r.applicationProspectRef));
const schoolCounts = rows.reduce((acc, r) => ({ ...acc, [r.school]: (acc[r.school] || 0) + 1 }), {});
const RELEVANCE = { "1-32": 1.0, "33-100": 0.85, "101-200": 0.65, "201-300": 0.5, "301+": 0.4, unranked: 0.35 };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const queue = rows.map((r) => {
  const missing = { basicMeasurements: r.measurementGap && r.measurementGap !== "NOT_APPLICABLE" ? 3 : 0, currentStats: r.statGap && r.statGap !== "NOT_APPLICABLE" && r.statGap !== "GENUINELY_UNAVAILABLE" ? 3 : 0,
    positionAppropriate: r.has.currentStats && !r.statComprehensive && REQUIRED[r.group] ? 1 : 0, career: r.has.careerStats ? 0 : 1, scouting: r.has.scouting ? 0 : 2, consensus: r.has.consensus ? 0 : 1 };
  const need = Object.values(missing).reduce((s, v) => s + v, 0);
  if (!need) return null;
  const efficiency = 1 + Math.min(1, (schoolCounts[r.school] - 1) / 5) * 0.5; // school-level bulk acquisition serves several prospects at once
  const depth = r.detail.statSeasons >= 2 ? 0.8 : 1;
  const positionFactor = r.group === "ST" ? 0.6 : 1;
  const staleness = r.detail.latestStatSeason && r.detail.latestStatSeason < 2026 ? 1.2 : 1;
  const lastServed = state.lastServed[r.applicationProspectRef] || "2026-11-01";
  const aging = 1 + Math.min(2, days(lastServed, now) / 14); // +1 every two weeks unserved, capped at 3x
  const score = Math.round(need * RELEVANCE[r.band] * efficiency * depth * positionFactor * staleness * aging * 100) / 100;
  return { applicationProspectRef: r.applicationProspectRef, name: r.name, position: r.position, school: r.school, band: r.band, score, need: missing, statGap: r.statGap, measurementGap: r.measurementGap, lastServed,
    route: r.statGap === "AVAILABLE_NOT_ACQUIRED" || r.measurementGap === "AVAILABLE_NOT_ACQUIRED" ? "CFBD_BULK (school/conference)" : r.statGap === "CONFLICTING_SOURCE_INFORMATION" ? "IDENTITY_REVIEW (school change?)" : !r.has.scouting ? "SCOUTING_DISCOVERY (approved source list)" : "PER_PROSPECT_RESEARCH" };
}).filter(Boolean).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

const serve = Number(option("--serve", 0));
if (serve > 0) { for (const q of queue.slice(0, serve)) state.lastServed[q.applicationProspectRef] = now; writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n"); }

const report = { contract: "LBHT_B13_GAP_CLASSIFICATION", generatedAt: new Date().toISOString(), asOf: now, draftable: rows.length,
  statGapClasses: tally("statGap"), measurementGapClasses: tally("measurementGap"),
  overall: summarize(rows), byBand: by("band"), byPositionGroup: by("group"), bySchool: by("school"),
  statCategoryProspects: statCategory, measurementSource,
  queue: { length: queue.length, bandsInFirst50: queue.slice(0, 50).reduce((acc, q) => ({ ...acc, [q.band]: (acc[q.band] || 0) + 1 }), {}), routes: queue.reduce((acc, q) => ({ ...acc, [q.route]: (acc[q.route] || 0) + 1 }), {}), top: queue.slice(0, 40) },
  rows: rows.map((r) => ({ ref: r.applicationProspectRef, name: r.name, position: r.position, school: r.school, band: r.band, statGap: r.statGap, measurementGap: r.measurementGap, statRecord: r.statRecord, statComprehensive: r.statComprehensive })) };
writeFileSync(path.join(dir, "gap_classification_and_queue.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ statGapClasses: report.statGapClasses, measurementGapClasses: report.measurementGapClasses, overall: report.overall, queue: { length: report.queue.length, bandsInFirst50: report.queue.bandsInFirst50, routes: report.queue.routes } }, null, 2));
