// LBHT MDS BETA-13 Package E: prospect research coverage, freshness, conflicts and job health.
//
// Read-only. Reuses the canonical read path the application uses (ApplicationProspectCatalog ->
// UnifiedProspectIntelligenceContract, CompositeBigBoard market profile) and the existing research
// infrastructure state files (P27 request journal and monthly budget, P27 direct-source monitoring,
// P30 consensus reconciliation, P35 factual coverage). It does not acquire anything.
// Unavailable is counted as unavailable, never as zero.
//
// Usage (from frontend/): node scripts/runBeta13ResearchCoverage.mjs [report.json] [--now YYYY-MM-DD]
// Exit 1 when a category's coverage regresses below the previous report (when one exists).
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); } catch (error) {
      if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error?.code) || !/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
      try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); }
    }
  },
});

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const reportPath = args.find((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--")) || path.join(root, "data", "research-beta13", "prospect_research_coverage.json");
const now = option("--now", new Date().toISOString().slice(0, 10));
const readJson = (file, fallback = null) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

const { listApplicationProspects } = await load("data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js");
const { resolveUnifiedProspectIntelligence } = await load("data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js");
const { resolveCompositeMarketProfile } = await load("data/footballIntelligence/market/CompositeBigBoard.js");
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { P28_CURRENT_FOOTBALL_NEWS: news } = await load("data/footballIntelligence/draftWire/P28CurrentFootballNews.js");

// Governed inventory: the production application snapshot (draftable flag is the production authority).
// BETA-13 amendment C: the snapshot predates BETA-11's duplicate-identity rule, so apply the backend's
// authority (backend/apps/prospect_draftability.py) to reconcile the denominator with production (433).
const duplicateRefs = new Set([...readFileSync(path.join(root, "..", "backend", "apps", "prospect_draftability.py"), "utf8")
  .split("DUPLICATE_IDENTITY_APPLICATION_REFS = {")[1].split(/\r?\n\}/)[0].matchAll(/^\s*"([^"]+)"\s*:/gm)].map((m) => m[1]));
const inventory = readJson(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), [])
  .map((row) => (duplicateRefs.has(row.application_prospect_ref) ? { ...row, draftable: false, draftability_reason: "DUPLICATE_IDENTITY" } : row));
registerMarketInventory(inventory);
const catalog = new Map(listApplicationProspects().map((p) => [p.applicationProspectRef, p]));
const CURRENT_SEASON = 2026;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const finiteStats = (stats) => Object.values(stats || {}).some((v) => Number.isFinite(v));
const newsEntities = news.map((item) => ({ id: item.id, publishedAt: item.publishedAt, names: new Set((item.entities || []).map((e) => String(e).toLowerCase())), refs: new Set(item.subjectRefs || []) }));

const rows = inventory.map((row) => {
  const entry = catalog.get(row.application_prospect_ref);
  const view = resolveUnifiedProspectIntelligence({ applicationProspectRef: row.application_prospect_ref, name: entry?.identity?.displayName || row.name, position: entry?.identity?.officialPosition || row.position, school: entry?.identity?.program?.displayName || row.college });
  const seasons = (view.production?.seasons || []).filter((s) => finiteStats(s.statistics));
  const latestSeason = seasons.length ? Math.max(...seasons.map((s) => Number(s.season) || 0)) : null;
  const measurement = view.athletics?.measurements?.current;
  const market = resolveCompositeMarketProfile({ name: row.name, position: row.position, rank: row.rank });
  const scoutingSources = Number(view.scouting?.sourceCount || 0);
  const conflicts = (view.scouting?.synthesizedReport?.mixed || []).filter((t) => t.tier === "CONFLICTING_EVIDENCE").length;
  const nameKey = String(row.name).toLowerCase();
  const prospectNews = newsEntities.filter((n) => n.names.has(nameKey) || n.refs.has(row.application_prospect_ref));
  const has = {
    identityEligibility: view.identity?.status === "RESOLVED" && row.draftable === true,
    currentStats: latestSeason === CURRENT_SEASON,
    careerStats: Boolean(view.careerRecord) || seasons.length >= 2,
    scouting: scoutingSources >= 1 || Boolean(view.scouting?.synthesizedReport?.available),
    consensus: Number.isFinite(market.compositeRank),
    projections: Boolean(view.scouting?.projection?.role),
    measurements: Number.isFinite(measurement?.heightInches) && Number.isFinite(measurement?.weightPounds),
    news: prospectNews.length > 0,
  };
  return {
    applicationProspectRef: row.application_prospect_ref, name: row.name, position: row.position, school: row.college, draftable: row.draftable === true, legacyRank: row.rank, marketOrdinal: getMarketOrdinal(row),
    has,
    detail: {
      latestStatSeason: latestSeason, statSeasons: seasons.length, latestStatKeys: Object.keys(seasons.find((x) => Number(x.season) === latestSeason)?.statistics || {}).filter((k) => Number.isFinite(seasons.find((x) => Number(x.season) === latestSeason).statistics[k])), statSources: [...new Set(seasons.map((x) => x.sourceClassification || "RETAINED"))], hasHeight: Number.isFinite(measurement?.heightInches), hasWeight: Number.isFinite(measurement?.weightPounds), hasTesting: ["fortySeconds", "verticalInches", "broadJumpInches", "benchReps", "threeConeSeconds", "shortShuttleSeconds"].some((k) => Number.isFinite(measurement?.[k])), measurementEvent: measurement?.event || null, careerCoverage: view.production?.career?.coverageStatus || (view.careerRecord ? "RECORDED" : "UNAVAILABLE"),
      scoutingSources, scoutingConflicts: conflicts, marketStatus: market.status, marketGroups: market.independentGroupCount, marketRange: market.marketRange,
      measurementObservedAt: measurement?.observedAt || null, measurementSource: measurement?.sourceClassification || null, newsItems: prospectNews.map((n) => n.id),
    },
    stale: {
      statsOnlyFromPriorSeason: seasons.length > 0 && latestSeason < CURRENT_SEASON,
      measurementOlderThan120Days: measurement?.observedAt ? daysBetween(measurement.observedAt, now) > 120 : false,
    },
  };
});

const CATEGORIES = ["identityEligibility", "currentStats", "careerStats", "scouting", "consensus", "projections", "measurements", "news"];
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const coverage = (population) => Object.fromEntries(CATEGORIES.map((c) => [c, { covered: population.filter((r) => r.has[c]).length, of: population.length, percent: pct(population.filter((r) => r.has[c]).length, population.length) }]));
const draftable = rows.filter((r) => r.draftable);
// Top 100 by the shared market order (the Big Board order), not the legacy inventory rank.
const top100 = [...draftable].sort((a, b) => (a.marketOrdinal ?? 1e9) - (b.marketOrdinal ?? 1e9)).slice(0, 100);

// Job health from the existing research infrastructure.
const journal = readJson(path.join(root, "data", "p27-discovery-request-journal.json"), { requests: {} });
const journalEntries = Object.values(journal.requests || {});
const monitoring = readJson(path.join(root, "data", "p27-direct-source-monitoring-state.json"), {});
const budget = readJson(path.join(root, "data", "p27-research-monthly-budget.json"), { months: {} });
const consensus = readJson(path.join(root, "data", "p30-consensus-reconciliation.json"), {});
const orphanTemps = readdirSync(path.join(root, "data")).filter((f) => /\.tmp$/.test(f));
const monitoringEntries = Object.entries(monitoring);
const jobs = {
  discoveryRequestJournal: { entries: journalEntries.length, byState: journalEntries.reduce((acc, e) => ({ ...acc, [e.state]: (acc[e.state] || 0) + 1 }), {}), failedOrUncommitted: journalEntries.filter((e) => e.state !== "COMMITTED").length, lastCommittedAt: journalEntries.map((e) => e.committedAt).filter(Boolean).sort().pop() || null },
  directSourceMonitoring: { sources: monitoringEntries.length, retrievalFailures: monitoringEntries.reduce((s, [, v]) => s + Number(v.retrievalFailures || 0), 0), lastCheckedAt: monitoringEntries.map(([, v]) => v.checkedAt).sort().pop() || null, materialChangesAwaitingReview: monitoringEntries.filter(([, v]) => v.freshnessStatus === "MATERIAL_CHANGE").map(([k]) => k) },
  researchBudget: budget.months,
  consensusReconciliationAsOf: consensus.asOf || null,
  orphanTempFiles: orphanTemps,
};
jobs.directSourceMonitoring.daysSinceLastCheck = jobs.directSourceMonitoring.lastCheckedAt ? daysBetween(jobs.directSourceMonitoring.lastCheckedAt, now) : null;
jobs.daysSinceLastDiscoveryCommit = jobs.discoveryRequestJournal.lastCommittedAt ? daysBetween(jobs.discoveryRequestJournal.lastCommittedAt, now) : null;

const staleRecords = {
  statsOnlyFromPriorSeason: draftable.filter((r) => r.stale.statsOnlyFromPriorSeason).length,
  measurementOlderThan120Days: draftable.filter((r) => r.stale.measurementOlderThan120Days).length,
  monitoringOlderThan7Days: (jobs.directSourceMonitoring.daysSinceLastCheck ?? 999) > 7,
};
const conflicts = {
  prospectsWithScoutingConflicts: draftable.filter((r) => r.detail.scoutingConflicts > 0).length,
  scoutingConflictTraits: draftable.reduce((s, r) => s + r.detail.scoutingConflicts, 0),
  consensusWideRanges: draftable.filter((r) => Array.isArray(r.detail.marketRange) ? r.detail.marketRange[1] - r.detail.marketRange[0] >= 50 : (r.detail.marketRange?.worst - r.detail.marketRange?.best) >= 50).map((r) => `${r.name} (${JSON.stringify(r.detail.marketRange)})`),
  consensusSingleSource: draftable.filter((r) => r.detail.marketStatus === "SINGLE_SOURCE_MARKET_SIGNAL").length,
};
// Research priorities: draftable prospects ranked by market position, missing the most decision-relevant layers.
const weight = { scouting: 3, consensus: 3, currentStats: 2, projections: 2, measurements: 1, careerStats: 1 };
const priorities = top100
  .map((r) => ({ name: r.name, position: r.position, school: r.school, rank: r.marketOrdinal, missing: Object.keys(weight).filter((c) => !r.has[c]) }))
  .filter((r) => r.missing.length)
  .sort((a, b) => b.missing.reduce((s, c) => s + weight[c], 0) - a.missing.reduce((s, c) => s + weight[c], 0) || a.rank - b.rank)
  .slice(0, 25);

const previous = readJson(reportPath, null);
const report = {
  contract: "Beta13ProspectResearchCoverage", version: "1.0.0", generatedAt: new Date().toISOString(), asOf: now,
  definitions: {
    identityEligibility: "Identity resolved by the canonical catalog and draftable in the production inventory",
    currentStats: `At least one qualified statistic for the ${CURRENT_SEASON} season`,
    careerStats: "A career record, or qualified statistics for two or more seasons",
    scouting: "At least one attributed, source-authenticated scouting report",
    consensus: "A composite market rank from the governed big-board sources",
    projections: "A publisher role or draft projection attached to scouting",
    measurements: "Height and weight from an official roster or qualified source",
    news: "Named in a curated Draft Wire item (league-level news; no per-prospect news store exists)",
  },
  population: { inventory: rows.length, draftable: draftable.length, top100Draftable: top100.length },
  coverage: { draftable: coverage(draftable), top100: coverage(top100), inventory: coverage(rows) },
  staleRecords, conflicts, jobs, researchPriorities: priorities,
  previous: previous ? { generatedAt: previous.generatedAt, draftable: previous.coverage?.draftable } : null,
  rows,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
// Compact snapshot for the FIE Operations Center (no per-prospect rows).
const snapshot = {
  contract: report.contract, version: report.version, generatedAt: report.generatedAt, asOf: now, population: report.population, definitions: report.definitions,
  coverage: { draftable: report.coverage.draftable, top100: report.coverage.top100 }, staleRecords,
  conflicts: { ...conflicts, consensusWideRanges: conflicts.consensusWideRanges.length }, jobs: { ...jobs, researchBudget: undefined }, researchPriorities: priorities.slice(0, 12),
};
writeFileSync(
  path.join(root, "src", "data", "footballIntelligence", "researchRepository", "ProspectResearchCoverageSnapshot.js"),
  `// Generated by scripts/runBeta13ResearchCoverage.mjs. Do not edit by hand.\nexport const PROSPECT_RESEARCH_COVERAGE_SNAPSHOT = Object.freeze(${JSON.stringify(snapshot, null, 2)});\nexport default PROSPECT_RESEARCH_COVERAGE_SNAPSHOT;\n`,
);
// Compare per prospect over those draftable in both runs, so a denominator change (for example a
// duplicate identity leaving the draftable set) is not reported as lost research.
const previousRows = new Map((previous?.rows || []).filter((r) => r.draftable).map((r) => [r.applicationProspectRef, r]));
const bothDraftable = report.rows.filter((r) => r.draftable && previousRows.has(r.applicationProspectRef));
const regressions = previousRows.size ? CATEGORIES.filter((c) => bothDraftable.filter((r) => r.has[c]).length < bothDraftable.filter((r) => previousRows.get(r.applicationProspectRef).has[c]).length) : [];
console.log(JSON.stringify({ asOf: now, population: report.population, coverage: Object.fromEntries(Object.entries(report.coverage.draftable).map(([k, v]) => [k, `${v.percent}% (${v.covered}/${v.of})`])), top100: Object.fromEntries(Object.entries(report.coverage.top100).map(([k, v]) => [k, `${v.percent}%`])), staleRecords, conflicts: { ...conflicts, consensusWideRanges: conflicts.consensusWideRanges.length }, jobs: { ...jobs, researchBudget: undefined }, regressions }, null, 2));
process.exit(regressions.length ? 1 : 0);
