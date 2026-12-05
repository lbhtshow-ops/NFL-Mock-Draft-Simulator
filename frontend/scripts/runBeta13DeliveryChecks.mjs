// LBHT MDS BETA-13: server-side fact delivery (client) and Package N freshness/presentation checks.
// Usage (from frontend/): node scripts/runBeta13DeliveryChecks.mjs    Exit 1 on any failure.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) { try { return nextResolve(specifier, context); } catch (error) {
  if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error?.code) || !/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
  try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); } } } });
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (rel) => import(pathToFileURL(path.join(root, "src", rel)).href);
const src = (rel) => readFileSync(path.join(root, "src", rel), "utf8");
const P = await load("data/sportsIntelligence/prospect/PositionProductionPresentation.js");
const D = await load("data/sportsIntelligence/prospect/ProspectFactDelivery.js");
const U = await load("data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js");

const results = [];
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok === true, name, ok === true ? "" : String(ok)]); } catch (e) { results.push([false, name, e.message]); } };
const older = (stats, extra = {}) => ({ season: 2026, school: "Texas", statistics: stats, observedThrough: "2026-11-29T00:00:00Z", sourceClassification: "RETAINED_QUALIFIED", ...extra });
const newer = (stats, extra = {}) => ({ season: 2026, school: "Texas", statistics: stats, verifiedAt: "2026-12-04T00:00:00Z", sourceClassification: "THIRD_PARTY_REPORTED", ...extra });

// --- Package N: freshness reconciliation
await check("newer, verified, compatible, complete snapshot of an in-progress season supersedes", () => P.resolveSnapshotSupersession(older({ completions: 100, attempts: 150, passingYards: 1200 }), newer({ completions: 210, attempts: 320, passingYards: 2600 })).supersede === true);
await check("not superseded without a verified observation order", () => P.resolveSnapshotSupersession(older({ completions: 1 }, { observedThrough: null }), newer({ completions: 2 })).reason === "OBSERVATION_DATE_UNVERIFIED");
await check("an older provider line never supersedes", () => P.resolveSnapshotSupersession(older({ completions: 1 }), newer({ completions: 2 }, { verifiedAt: "2026-11-01T00:00:00Z" })).reason === "NOT_NEWER");
await check("finished season: difference is scope/definition, not staleness", () => P.resolveSnapshotSupersession(older({ tackles: 50 }, { season: 2025 }), newer({ tackles: 58 }, { season: 2025 })).reason === "SEASON_COMPLETE_AT_OBSERVATION");
await check("a lower cumulative count means incompatible snapshots (not 'take the higher number')", () => P.resolveSnapshotSupersession(older({ tackles: 50, sacks: 6 }), newer({ tackles: 60, sacks: 5 })).reason === "INCOMPATIBLE_SNAPSHOTS");
await check("an incomplete newer line does not supersede", () => P.resolveSnapshotSupersession(older({ tackles: 50, sacks: 6, tacklesForLoss: 9, passesDefended: 4 }), newer({ tackles: 60 })).reason === "NEWER_SNAPSHOT_INCOMPLETE");
await check("provider-unpublished metrics and zero-only categories do not block completeness", () => P.resolveSnapshotSupersession(older({ tackles: 50, forcedFumbles: 2, defensiveInterceptions: 0 }), newer({ tackles: 61 })).supersede === true);
await check("superseded season: newer values shown, older kept as history, out-of-scope metric kept and marked", () => {
  const [s] = P.reconcileProductionSeasons({ observedThrough: "2026-11-29T00:00:00Z", seasons: [{ season: 2026, school: "Texas", statistics: { completions: 100, attempts: 150, adjustedQbr: 71.2 } }] }, { seasons: [newer({ completions: 210, attempts: 320 })] });
  return (s.freshness.status === "SUPERSEDED_OLDER_SNAPSHOT" && s.statistics.completions === 210 && s.statistics.attempts === 320 && s.metricProvenance.completions.supersededObservation.value === 100
    && s.statistics.adjustedQbr === 71.2 && s.metricProvenance.adjustedQbr.snapshotScope === "OLDER_SNAPSHOT_NOT_PUBLISHED_BY_NEWER_SOURCE") || JSON.stringify(s);
});
await check("kept retained line: stronger source per metric, conflicts typed, paired rate never mixed", () => {
  const [s] = P.reconcileProductionSeasons({ observedThrough: "2026-11-29T00:00:00Z", seasons: [{ season: 2026, school: "Texas", statistics: { completions: 100, sacks: 6 } }] }, { seasons: [newer({ completions: 90, attempts: 150, sacks: 5 })] });
  return (s.freshness.reason === "INCOMPATIBLE_SNAPSHOTS" && s.statistics.completions === 100 && s.metricProvenance.completions.conflictType === "DEFINITION_OR_SCOPE" && s.statistics.attempts === undefined && s.metricProvenance.attempts.withheld === "SNAPSHOT_MISMATCH_WITH_PAIRED_METRIC") || JSON.stringify(s);
});
await check("one season per season|school after reconciliation", () => { const out = P.reconcileProductionSeasons({ observedThrough: "2026-11-29T00:00:00Z", seasons: [{ season: 2026, school: "Texas", statistics: { tackles: 5 } }] }, { seasons: [newer({ tackles: 9 }), { season: 2025, school: "Texas", statistics: { tackles: 30 }, sourceClassification: "THIRD_PARTY_REPORTED" }] }); return out.length === 2 || out.length; });

// --- delivery client
const fakeApi = (impl) => { const calls = []; return { calls, get: (p) => { calls.push(p); return impl(p); } }; };
const ref = "app-prospect:2027:test-player";
const record = { applicationProspectRef: ref, cfbdProduction: { seasons: [] } };
await check("concurrent loads share one request; then served from cache", async () => {
  const api = fakeApi(() => new Promise((r) => setTimeout(() => r({ data: { status: "AVAILABLE", record, freshness: { observedThrough: "x" }, attribution: "Data provided by CollegeFootballData.com" } }), 10)));
  const d = D.createProspectFactDelivery({ get: api.get });
  const [a, b] = await Promise.all([d.load(ref), d.load(ref)]); const c = await d.load(ref);
  return (api.calls.length === 1 && a.status === "AVAILABLE" && b === a && c === a) || api.calls.length;
});
await check("no record: UNAVAILABLE; record for another prospect is refused", async () => {
  const d = D.createProspectFactDelivery({ get: async () => ({ data: { status: "AVAILABLE", record: { applicationProspectRef: "app-prospect:2027:other" } } }) });
  const n = D.createProspectFactDelivery({ get: async () => ({ data: { status: "UNAVAILABLE" } }) });
  return ((await d.load(ref)).status === "UNAVAILABLE" && (await n.load(ref)).status === "UNAVAILABLE") || "accepted mismatched record";
});
await check("429: LIMITED until Retry-After; network failure: FAILED, retried after a short delay", async () => {
  let t = 0; const err = (status, headers = {}) => Object.assign(new Error("x"), { response: status ? { status, headers, data: { detail: "DISTINCT_PROSPECT_HOURLY_CAP" } } : undefined });
  const limited = D.createProspectFactDelivery({ get: async () => { throw err(429, { "retry-after": "120" }); }, now: () => t });
  const l = await limited.load(ref); t = 119000; const still = limited.peek(ref); t = 121000; const expired = limited.peek(ref);
  let calls = 0; const failing = D.createProspectFactDelivery({ get: async () => { calls += 1; throw err(null); }, now: () => t });
  const f = await failing.load(ref); await failing.load(ref); await failing.retry(ref);
  return (l.status === "LIMITED" && l.reason === "DISTINCT_PROSPECT_HOURLY_CAP" && still?.status === "LIMITED" && expired === null && f.status === "FAILED" && calls === 2) || JSON.stringify({ l, still, expired, f, calls });
});
await check("malformed reference never reaches the API", async () => { const api = fakeApi(async () => ({ data: {} })); const d = D.createProspectFactDelivery({ get: api.get }); const r = await d.load("../admin"); return (r.status === "UNAVAILABLE" && api.calls.length === 0) || api.calls.length; });

// --- unified view uses the delivered record (same shape as the bundled one) for that prospect only
const { listApplicationProspects } = await load("data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js");
const bulkSnapshot = JSON.parse(readFileSync(path.join(root, "src/data/footballIntelligence/prospectCatalog/generated/B13CFBDBulkFactsSnapshot.json"), "utf8"));
// The release ships the withheld stub (no profiles); then a synthetic delivered record for a catalog prospect is used.
const bundledSample = (bulkSnapshot.profiles || []).find((p) => p.cfbdProduction?.seasons?.some((s) => s.season === 2024));
const syntheticEntry = bundledSample ? null : listApplicationProspects().find((p) => p.identity?.officialPosition === "EDGE");
const sample = bundledSample || (syntheticEntry && { applicationProspectRef: syntheticEntry.applicationProspectRef, cfbdProduction: { seasons: [{ season: 2024, school: syntheticEntry.identity?.program?.displayName, statistics: { tackles: 40, sacks: 6, gamesWithStats: 12 }, verifiedAt: "2026-12-04T00:00:00Z", sourceClassification: "THIRD_PARTY_REPORTED" }] } });
const entry = sample && listApplicationProspects().find((p) => p.applicationProspectRef === sample.applicationProspectRef);
const input = entry && { applicationProspectRef: entry.applicationProspectRef, name: entry.identity?.displayName, position: entry.identity?.officialPosition, school: entry.identity?.program?.displayName };
await check("delivered record drives the view (distinct marker value appears)", () => {
  if (!input) return "no sample prospect";
  const marked = structuredClone(sample); const season = marked.cfbdProduction.seasons.find((s) => s.season === 2024); season.statistics.gamesWithStats = 77;
  const view = U.resolveUnifiedProspectIntelligence(input, { deliveredFacts: marked });
  return view.production?.presentation?.seasons?.some((s) => s.season === 2024 && s.statistics.gamesWithStats === 77) || "marker not shown";
});
await check("a delivered record for another prospect is ignored", () => {
  if (!input) return "no sample prospect";
  const other = { ...structuredClone(sample), applicationProspectRef: "app-prospect:2027:someone-else" }; other.cfbdProduction.seasons.forEach((s) => { s.statistics.gamesWithStats = 77; });
  return !U.resolveUnifiedProspectIntelligence(input, { deliveredFacts: other }).production?.presentation?.seasons?.some((s) => s.statistics.gamesWithStats === 77) || "foreign record used";
});

// --- wiring
const workspace = src("components/draftOperations/DraftProspectIntelligenceWorkspace.jsx");
await check("workspace: delivered facts feed the unified view", () => /resolveUnifiedProspectIntelligence\(player, \{ deliveredFacts,/.test(workspace) && /useDeliveredProspectFacts\(factRef\)/.test(workspace) && /deliveredFacts\]\);/.test(workspace));
await check("workspace: compact six-column table kept; all statistics one tap away", () => /COMPACT_SEASON_COLUMNS = 6/.test(workspace) && /Show all \$\{all\.length\} statistics/.test(workspace) && /aria-expanded=\{expanded\}/.test(workspace));
await check("workspace: loading, unavailable, limited, failed (with retry) and attribution states", () => ["Loading college statistics", "No additional college statistics", "paused for this account", "could not be loaded", "Data provided by CollegeFootballData.com", "Statistics as of"].every((t) => workspace.includes(t)));
await check("games played, games started and games with a stat stay distinct", () => /games:"GP",starts:"GS",gamesWithStats:"G W\/ STAT"/.test(workspace) && /gamesWithStats:"Games with a recorded statistic \(not games played\)"/.test(workspace));
const hook = src("components/draftOperations/useDeliveredProspectFacts.js");
await check("delivery activates when the bundle is withheld (public build)", () => /!BUNDLED_PROSPECT_FACTS_AVAILABLE/.test(hook));
const [router, client] = [src("auth/LBHTApiRouter.js"), src("auth/LBHTDraftApiClient.js")];
const routeRe = /\/\^\\\/prospect-intelligence\\\/facts\\\/app-prospect:\[0-9\]\{4\}:\[a-z0-9-\]\+\(\?::\[a-z0-9-\]\+\)\?\$\//;
await check("facts route is authenticated-only (draft client), never public", () => routeRe.test(router) && routeRe.test(client) && !/PUBLIC_ROUTES = \[[^\]]*prospect-intelligence/.test(router));

for (const [ok, name, detail] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`);
const passed = results.filter(([ok]) => ok).length;
console.log(`BETA-13 delivery and freshness: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
