// LBHT MDS BETA-13 V40 amendment, correction 1/2: audit of same-season, same-school, field-level enrichment.
//
// For every draftable prospect, resolves the SAME unified view Prospect Intelligence renders and reports:
//   * fields filled from CFBD inside a school-season that a stronger (retained, qualified) source also holds
//     (enrichment without overwrite);
//   * field conflicts: a retained value and a CFBD value disagree; the retained value is shown, the CFBD value
//     is kept as the recorded alternate. Grouped by metric, with the typical ratio, to separate definitional
//     differences (e.g. totals vs solo tackles, regular season vs including bowls) from isolated disagreements;
//   * double-count guard: no two displayed seasons share season|school;
//   * the five previously acquired-but-not-displayed defensive prospects (NT / EDGE): displayed lines.
// Aggregates only go to data/research-beta13/stat_field_audit.json (no provider values). Per-prospect detail with
// values goes to %LOCALAPPDATA%\LBHT\ProspectAcquisition\runs (private; CFBD terms). Exit 1 on a failed guard.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const { listApplicationProspects } = await load("data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js");
const { resolveUnifiedProspectIntelligence } = await load("data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js");
const inventory = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"));
const duplicateRefs = new Set([...readFileSync(path.join(root, "..", "backend", "apps", "prospect_draftability.py"), "utf8")
  .split("DUPLICATE_IDENTITY_APPLICATION_REFS = {")[1].split(/\r?\n\}/)[0].matchAll(/^\s*"([^"]+)"\s*:/gm)].map((m) => m[1]));
const catalog = new Map(listApplicationProspects().map((p) => [p.applicationProspectRef, p]));
const FIVE = ["Dylan Stewart", "Jordan Hall", "Horace Lockett", "Brendan Bett", "Gabriel Brownlow-Dindy"];

const metrics = new Map(); const detail = []; const failures = []; const five = []; const freshness = {};
let prospects = 0, enrichedSeasons = 0, enrichedFields = 0, cfbdOnlySeasons = 0, retainedOnlySeasons = 0;
for (const row of inventory) {
  if (row.draftable === false || duplicateRefs.has(row.application_prospect_ref)) continue;
  prospects += 1;
  const entry = catalog.get(row.application_prospect_ref);
  const view = resolveUnifiedProspectIntelligence({ applicationProspectRef: row.application_prospect_ref, name: entry?.identity?.displayName || row.name, position: entry?.identity?.officialPosition || row.position, school: entry?.identity?.program?.displayName || row.college });
  const pres = view.production?.presentation || null; // exactly what DraftProspectIntelligenceWorkspace renders
  const seasons = pres?.seasons || view.production?.seasons || [];
  const keys = seasons.map((s) => `${s.season}|${String(s.school || "").toLowerCase()}`);
  if (new Set(keys).size !== keys.length) failures.push(`${row.name}: duplicate season|school ${keys.join(",")}`);
  for (const season of seasons) {
    if (season.freshness) { const k = season.freshness.status === "SUPERSEDED_OLDER_SNAPSHOT" ? "SUPERSEDED_OLDER_SNAPSHOT" : `RETAINED_KEPT:${season.freshness.reason}`; freshness[k] = (freshness[k] || 0) + 1; }
    const prov = Object.entries(season.metricProvenance || {});
    const classes = new Set(prov.map(([, p]) => p.sourceClassification));
    if (classes.has("RETAINED_QUALIFIED") && classes.has("THIRD_PARTY_REPORTED")) { enrichedSeasons += 1; enrichedFields += prov.filter(([, p]) => p.sourceClassification === "THIRD_PARTY_REPORTED").length; }
    else if (classes.has("THIRD_PARTY_REPORTED")) cfbdOnlySeasons += 1; else if (classes.size) retainedOnlySeasons += 1;
    for (const [metric, p] of prov) {
      const m = metrics.get(metric) || { metric, fields: 0, filledFromCfbd: 0, conflicts: 0, ratios: [] };
      m.fields += 1; if (p.sourceClassification === "THIRD_PARTY_REPORTED") m.filledFromCfbd += 1;
      if (p.conflict) { m.conflicts += 1; const shown = season.statistics?.[metric]; if (Number.isFinite(shown) && Number.isFinite(p.alternateValue) && shown !== 0) m.ratios.push(p.alternateValue / shown);
        detail.push({ ref: row.application_prospect_ref, name: row.name, season: season.season, school: season.school, metric, shown, alternate: p.alternateValue }); }
      metrics.set(metric, m);
    }
  }
  if (FIVE.includes(row.name)) five.push({ name: row.name, position: row.position, displayedPosition: pres?.position || null, rendered: Boolean(pres?.hasRelevantProduction), displayedSeasons: seasons.length, headlineMetrics: (pres?.headline || []).length, latestSeason: seasons[0]?.season ?? null });
}
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 100) / 100; };
const byMetric = [...metrics.values()].map(({ ratios, ...m }) => ({ ...m, medianCfbdToShownRatio: median(ratios),
  pattern: !m.conflicts ? "NONE" : ratios.length >= 5 && ratios.filter((r) => Math.abs(r - median(ratios)) < 0.15 * Math.abs(median(ratios) || 1)).length / ratios.length >= 0.6 && Math.abs(median(ratios) - 1) > 0.05 ? "LIKELY_DEFINITIONAL" : "ISOLATED_OR_SEASON_SCOPE" }))
  .sort((a, b) => b.conflicts - a.conflicts || b.filledFromCfbd - a.filledFromCfbd);
for (const f of five) if (!f.rendered || !f.displayedSeasons || !f.headlineMetrics) failures.push(`${f.name}: not displayed (${f.displayedSeasons} seasons, ${f.headlineMetrics} headline metrics)`);
if (five.length !== FIVE.length) failures.push(`five defensive prospects found: ${five.length}`);
const report = { contract: "Beta13StatFieldAudit", generatedAt: new Date().toISOString(), draftableProspects: prospects,
  policy: "Same season and school only. A newer, verified, compatible and complete provider snapshot of an in-progress season supersedes the older retained line as a whole (history kept in provenance); otherwise the stronger source wins each metric, CFBD fills missing fields, and disagreements are kept as alternates, never summed. Rate pairs never mix snapshots.",
  freshness,
  seasons: { enrichedRetainedPlusCfbd: enrichedSeasons, fieldsFilledFromCfbdInEnrichedSeasons: enrichedFields, cfbdOnly: cfbdOnlySeasons, retainedOnly: retainedOnlySeasons },
  conflicts: { total: detail.length, byMetric: byMetric.filter((m) => m.conflicts) }, fieldsByMetric: byMetric.map(({ metric, fields, filledFromCfbd }) => ({ metric, fields, filledFromCfbd })),
  previouslyNotDisplayedDefensiveProspects: five, failures };
writeFileSync(path.join(root, "data", "research-beta13", "stat_field_audit.json"), JSON.stringify(report, null, 2));
if (process.env.LOCALAPPDATA) { const dir = path.join(process.env.LOCALAPPDATA, "LBHT", "ProspectAcquisition", "runs"); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, "stat_field_conflicts_detail.json"), JSON.stringify(detail, null, 2)); }
console.log(JSON.stringify({ prospects, seasons: report.seasons, conflicts: detail.length, topConflicts: report.conflicts.byMetric.slice(0, 8).map((m) => `${m.metric}:${m.conflicts}(${m.pattern}, ratio ${m.medianCfbdToShownRatio})`), five, failures }, null, 2));
process.exit(failures.length ? 1 : 0);
