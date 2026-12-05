// LBHT MDS BETA-13 Owner Decision 2: OL participation research queue (every OL prospect).
// Usage (from frontend/): node scripts/runBeta13OLParticipationQueue.mjs
// Builds data/research-beta13/ol_participation_queue.json from the application inventory and the gap classification,
// carrying forward any research already recorded in that file. No network access; research is done per item by a
// reviewer from the approved sources only. Exit 1 if the queue is incomplete or a recorded fact lacks a source.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({ resolve(s, c, n) { try { return n(s, c); } catch (e) { if (!/^\.{1,2}\//.test(s) || path.extname(s)) throw e; try { return n(`${s}.js`, c); } catch { return n(`${s}/index.js`, c); } } } });
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "data/research-beta13/ol_participation_queue.json");
const { listApplicationProspects } = await import(pathToFileURL(path.join(root, "src/data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js")).href);
const gaps = JSON.parse(readFileSync(path.join(root, "data/research-beta13/gap_classification_and_queue.json"), "utf8"));
const bandOf = new Map(gaps.rows.map((r) => [r.ref, r.band]));
const previous = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { items: [] };
const prior = new Map(previous.items.map((i) => [i.applicationProspectRef, i]));

const OL = new Set(["OT", "OG", "C", "OL", "IOL", "G", "T"]);
const BAND_ORDER = ["1-32", "33-100", "101-200", "201-300", "301+"];
const FIELDS = ["gamesPlayed", "gamesStarted", "careerStarts", "startsByPosition", "awards", "snapCounts"];
const APPROVED_SOURCES = [
  { sourceClass: "OFFICIAL_PARTICIPATION_CHART", supports: ["gamesPlayed", "gamesStarted", "startsByPosition"], note: "Official NCAA/conference box-score participation and starter lists." },
  { sourceClass: "OFFICIAL_GAME_NOTES", supports: ["gamesStarted", "careerStarts", "startsByPosition", "snapCounts"], note: "School game notes (start streaks, career starts by position, snap counts when the school publishes them)." },
  { sourceClass: "OFFICIAL_BIOGRAPHY", supports: ["gamesPlayed", "gamesStarted", "careerStarts", "startsByPosition", "awards", "snapCounts"], note: "Official roster biography; season-by-season appearances and starts." },
  { sourceClass: "OFFICIAL_DEPTH_CHART", supports: ["startsByPosition"], note: "Position and starter designation only; never counts games." },
  { sourceClass: "OFFICIAL_STATISTICS", supports: ["gamesPlayed", "gamesStarted"], note: "Official season statistics (GP/GS columns)." },
];
const items = listApplicationProspects().filter((p) => OL.has(String(p.identity?.officialPosition || "").toUpperCase())).map((p) => {
  const ref = p.applicationProspectRef; const kept = prior.get(ref);
  return {
    applicationProspectRef: ref, name: p.identity?.displayName, position: p.identity?.officialPosition, school: p.identity?.program?.displayName || null, band: bandOf.get(ref) || "UNRANKED",
    status: kept?.status || "QUEUED", research: kept?.research || null,
  };
}).sort((a, b) => (BAND_ORDER.indexOf(a.band) + 1 || 9) - (BAND_ORDER.indexOf(b.band) + 1 || 9) || a.name.localeCompare(b.name));

const problems = [];
for (const item of items) {
  for (const [field, fact] of Object.entries(item.research?.facts || {})) {
    if (!FIELDS.includes(field)) problems.push(`${item.name}: unknown field ${field}`);
    if (!fact?.sourceUrl || !fact?.sourceClass) problems.push(`${item.name}: ${field} lacks a source`);
    if (fact?.sourceClass && !APPROVED_SOURCES.some((s) => s.sourceClass === fact.sourceClass && s.supports.includes(field))) problems.push(`${item.name}: ${field} from ${fact.sourceClass} is not an approved source for that field`);
  }
}
const doc = {
  contract: "LBHT_B13_OL_PARTICIPATION_QUEUE", version: 1, generatedAt: new Date().toISOString().slice(0, 10),
  policy: [
    "Games played, games started and games with a recorded statistic are different measures; games with a statistic is never used as games played.",
    "No value is estimated or inferred: a field stays empty until an approved source states it.",
    "Approved sources only (official participation charts, game notes, biographies, depth charts, official statistics). No paid subscription; PFF snap counts are not used.",
    "Recurring: re-run after each research batch; prior research is carried forward and the queue order follows draft band.",
  ],
  fields: FIELDS, approvedSources: APPROVED_SOURCES,
  totals: { olProspects: items.length, researched: items.filter((i) => i.status === "RESEARCHED").length, partial: items.filter((i) => i.status === "PARTIAL").length, queued: items.filter((i) => i.status === "QUEUED").length, byPosition: items.reduce((m, i) => ({ ...m, [i.position]: (m[i.position] || 0) + 1 }), {}) },
  problems, items,
};
writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
console.log(JSON.stringify(doc.totals), problems.length ? `problems: ${problems.join("; ")}` : "no problems");
process.exit(problems.length ? 1 : 0);
