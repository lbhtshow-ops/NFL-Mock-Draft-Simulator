// LBHT MDS BETA-13 Package M: event-aware measurements (Combine, Pro Day, all-star, school-listed, publisher-listed).
// Usage (from frontend/): node scripts/runBeta13MeasurementEventChecks.mjs   Exit 1 on any failure. Synthetic values only.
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
const C = await load("data/footballIntelligence/acquisition/prospectFacts/ProspectFactContracts.js");
const R = await load("data/footballIntelligence/acquisition/prospectFacts/ProspectFactSourceRegistry.js");
const X = await load("data/footballIntelligence/acquisition/prospectFacts/ProspectFactReconciliation.js");
const P = await load("data/sportsIntelligence/prospect/PositionProductionPresentation.js");
const U = await load("data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js");

const results = [];
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok === true, name, ok === true ? "" : String(ok)]); } catch (e) { results.push([false, name, e.message]); } };
const roster = { sourceClassification: "OFFICIAL_ROSTER", sourceId: "OFFICIAL_SCHOOL_ATHLETICS", event: "2026 roster", heightInches: 75, weightPounds: 240, observedAt: "2026-08-01T00:00:00Z" };
const combine = { sourceClassification: "OFFICIAL_COMBINE", sourceId: "NFL_OFFICIAL_COMBINE", event: "2027 NFL Combine", heightInches: 74.5, weightPounds: 246, fortySeconds: 4.55, observedAt: "2027-03-01T00:00:00Z" };
const proDay = { sourceClassification: "OFFICIAL_PRO_DAY", sourceId: "OFFICIAL_SCHOOL_PRO_DAY", event: "2027 Pro Day", eventDate: "2027-03-20", fortySeconds: 4.49, verticalInches: 36, observedAt: "2027-03-21T00:00:00Z" };
const listed = { sourceClassification: "THIRD_PARTY_REPORTED", sourceId: "PUBLISHER_A", heightInches: 76, observedAt: "2026-10-01T00:00:00Z" };

await check("OFFICIAL_PRO_DAY is a measurement source class with its own authority (Combine > Pro Day > all-star > roster > listed)", () => C.MEASUREMENT_SOURCE_CLASS.OFFICIAL_PRO_DAY === "OFFICIAL_PRO_DAY" && Object.entries(C.MEASUREMENT_AUTHORITY).sort((a, b) => b[1] - a[1]).map(([k]) => k).join(",") === "OFFICIAL_COMBINE,OFFICIAL_PRO_DAY,OFFICIAL_ALL_STAR,OFFICIAL_ROSTER,THIRD_PARTY_REPORTED");
await check("school pro day source is registered, disabled, and network-denied until owner activation", () => { const s = R.getProspectFactSource("OFFICIAL_SCHOOL_PRO_DAY"); return (s && s.enabled === false && s.networkExecution === "DENIED_UNTIL_OWNER_ACTIVATION" && s.fields.includes("forty")) || JSON.stringify(s); });
await check("normalized records keep event date, event season and source URL (provenance)", () => { const n = C.normalizeMeasurementRecord({ ...proDay, eventSeason: "2027", sourceUrl: "https://example.edu/pro-day" }); return (n.eventDate === "2027-03-20" && n.eventSeason === 2027 && n.sourceUrl === "https://example.edu/pro-day" && n.sourceClassification === "OFFICIAL_PRO_DAY") || JSON.stringify(n); });
await check("reconciliation ranks Pro Day above all-star and roster", () => { const r = X.reconcileMeasurements([roster, proDay, { ...roster, sourceClassification: "OFFICIAL_ALL_STAR", event: "2027 Senior Bowl", fortySeconds: 4.6 }]); return r.current.fieldProvenance.fortySeconds.sourceClassification === "OFFICIAL_PRO_DAY" || JSON.stringify(r.current.fieldProvenance); });

const chron = P.resolveMeasurementChronology({ history: [roster, combine, proDay, listed] });
const byType = Object.fromEntries(chron.events.map((e) => [e.type, e]));
await check("each event is its own row, ordered Combine, Pro Day, school-listed, publisher-listed", () => chron.events.map((e) => e.type).join(",") === "COMBINE,PRO_DAY,SCHOOL_LISTED,PUBLISHER_LISTED" || chron.events.map((e) => e.type).join(","));
await check("Combine and Pro Day 40 times are both kept, never merged", () => (byType.COMBINE.values.fortySeconds === 4.55 && byType.PRO_DAY.values.fortySeconds === 4.49) || JSON.stringify(chron.events));
await check("a Pro Day row carries no value it did not record (no fill-in from other events)", () => (!("heightInches" in byType.PRO_DAY.values) && !("weightPounds" in byType.PRO_DAY.values)) || JSON.stringify(byType.PRO_DAY.values));
await check("school-listed height stays distinct from the Combine measurement", () => byType.SCHOOL_LISTED.values.heightInches === 75 && byType.COMBINE.values.heightInches === 74.5);
await check("event rows carry source, observation date and event date", () => byType.PRO_DAY.sourceId === "OFFICIAL_SCHOOL_PRO_DAY" && byType.PRO_DAY.eventDate === "2027-03-20" && byType.PRO_DAY.fieldProvenance.fortySeconds.observedAt === proDay.observedAt);
await check("no percentile, grade or projected value is derived", () => !JSON.stringify(chron.events).match(/percentile|projected|grade|estimate/i));
await check("headline value still resolves by authority with field provenance", () => chron.current.fortySeconds === 4.55 && chron.current.fieldProvenance.fortySeconds.sourceClassification === "OFFICIAL_COMBINE");
await check("within one event the most recent record wins per field", () => { const ev = P.resolveMeasurementEvents([{ ...proDay, fortySeconds: 4.6, observedAt: "2027-03-20T00:00:00Z" }, proDay]); return (ev.length === 1 && ev[0].values.fortySeconds === 4.49 && ev[0].recordCount === 2) || JSON.stringify(ev); });
await check("two school roster seasons are separate rows", () => P.resolveMeasurementEvents([roster, { ...roster, event: "2025 roster", heightInches: 74.75 }]).length === 2);
await check("unknown classifications and empty records are ignored", () => P.resolveMeasurementEvents([{ sourceClassification: "RUMOR", fortySeconds: 4.3 }, { sourceClassification: "OFFICIAL_COMBINE" }]).length === 0);

// Through the unified view: a delivered FIE record with a Pro Day entry reaches the Athletic model unchanged.
const { listApplicationProspects } = await load("data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js");
const entry = listApplicationProspects().find((p) => /^(EDGE|LB|S|CB)$/.test(String(p.identity?.officialPosition || "")));
await check("delivered Pro Day measurement reaches the Athletic view as its own event", () => {
  if (!entry) return "no sample prospect";
  const input = { applicationProspectRef: entry.applicationProspectRef, name: entry.identity?.displayName, position: entry.identity?.officialPosition, school: entry.identity?.program?.displayName };
  const view = U.resolveUnifiedProspectIntelligence(input, { deliveredFacts: { applicationProspectRef: entry.applicationProspectRef, measurements: { history: [proDay] } } });
  const m = view.athletics?.measurements || view.athletic?.measurements;
  const ev = (m?.events || []).find((e) => e.type === "PRO_DAY");
  return (ev && ev.values.fortySeconds === 4.49) || JSON.stringify(m?.events || null);
});
const ws = src("components/draftOperations/DraftProspectIntelligenceWorkspace.jsx");
await check("Athletic tab renders event rows and explicit Combine / Pro Day empty states", () => ws.includes("<MeasurementEvents events={measurementSet.events} />") && ws.includes("No NFL Combine results have been published for this prospect.") && ws.includes("No pro day results have been published for this prospect."));
await check("Athletic tab shows no percentile text", () => !/percentile/i.test(ws.slice(ws.indexOf("function MeasurementEvents"), ws.indexOf("function KeyValues"))));

for (const [ok, name, detail] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`);
const passed = results.filter(([ok]) => ok).length;
console.log(`BETA-13 measurement events: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
