// Remove data the site may not ship from the public prospect files (FIE permitted sources, 2026-12-17).
//
// - CollegeFootballData (CFBD) season stats and measurements: CFBD's terms prohibit bulk
//   download, and the site's files can be downloaded whole. They return later one prospect at a
//   time from the server.
// - ESPN-sourced stats and listed measurements (ESPN is withheld; QBR is ESPN's own metric).
// - Other publishers' scouting wording: replaced by each observation's trait classification,
//   so the LBHT summary is unchanged but no published text ships.
// - Other analysts' per-source ranks and consensus figures on qualified-population rows.
//
// Run from frontend/: node scripts/fie/stripUnpermittedPublicData.mjs   (needs VITE_API_PROXY_TARGET
// pointing at a localhost backend, because it loads the synthesis module through Vite).
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const GENERATED = "src/data/footballIntelligence/prospectCatalog/generated";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, value, indent = 1) => writeFileSync(file, `${JSON.stringify(value, null, indent)}\n`);
const report = {};

const isCfbd = (value) => /college_?football_?data|collegefootballdata|cfbd/i.test(String(value || ""));
const isEspn = (value) => /espn/i.test(String(value || ""));

// 1. P34 factual snapshot: drop CFBD production, CFBD measurements and CFBD source entries.
{
  const file = `${GENERATED}/P34ProspectFactualIntelligenceSnapshot.json`;
  const data = read(file);
  let production = 0; let measurements = 0; let sources = 0;
  for (const profile of data.profiles || []) {
    if (profile.cfbdProduction) { production += (profile.cfbdProduction.seasons || []).length; delete profile.cfbdProduction; }
    const m = profile.measurements;
    if (m) {
      if (m.current && isCfbd(m.current.sourceId)) { m.current = null; measurements += 1; }
      if (Array.isArray(m.history)) { const before = m.history.length; m.history = m.history.filter((entry) => !isCfbd(entry.sourceId)); measurements += before - m.history.length; }
      if (!m.current && m.history?.length) m.current = m.history[m.history.length - 1];
    }
    if (Array.isArray(profile.sources)) { const before = profile.sources.length; profile.sources = profile.sources.filter((source) => !isCfbd(source.publisher) && !isCfbd(source.url)); sources += before - profile.sources.length; }
  }
  write(file, data, 2);
  report.cfbd = { seasonStatLines: production, measurements, sourceEntries: sources };
}

// 2. P27 production snapshot: every stat line here was taken from ESPN player pages.
{
  const file = `${GENERATED}/P27ProductionIntelligenceSnapshot.json`;
  const data = read(file);
  const before = (data.profiles || []).length;
  data.profiles = (data.profiles || []).filter((profile) => !(profile.sourceRefs || []).every(isEspn));
  data.withheld = { reason: "ESPN-sourced statistics are not shipped (FIE permitted sources, 2026-12-17).", profilesRemoved: before - data.profiles.length };
  write(file, data, 2);
  report.espnProduction = { profilesRemoved: before - data.profiles.length, profilesKept: data.profiles.length };
}

// 3. Listed measurements taken from ESPN pages.
{
  const file = `${GENERATED}/B13ResearchCacheMeasurements.json`;
  const data = read(file);
  const before = data.records.length;
  data.records = data.records.filter((record) => !isEspn(record.sourceId) && !isEspn(record.sourceUrl));
  write(file, data, 1);
  report.espnMeasurements = { removed: before - data.records.length, kept: data.records.length };
}

// 4. Retained scouting observations: keep attribution and links, replace wording with classifications.
{
  process.env.VITE_API_PROXY_TARGET ||= "http://127.0.0.1:8012";
  const server = await createServer({ root: process.cwd(), logLevel: "error", server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { preclassifyObservation } = await server.ssrLoadModule("/src/engines/prospectIntelligence/ScoutingReportSynthesis.js");
    const file = `${GENERATED}/P36RetainedScoutingObservations.json`;
    const data = read(file);
    let items = 0; let listedEspn = 0;
    for (const record of data.records || []) {
      for (const field of ["strengths", "concerns"]) {
        if (!Array.isArray(record[field])) continue;
        record[field] = record[field].map((item) => (typeof item === "string" ? (items += 1, { t: preclassifyObservation(item) }) : item));
      }
      if (Array.isArray(record.context)) record.context = [];
    }
    if (Array.isArray(data.measurements)) { const before = data.measurements.length; data.measurements = data.measurements.filter((record) => !isEspn(record.sourceId) && !isEspn(record.sourceUrl) && !isEspn(record.publisherName)); listedEspn = before - data.measurements.length; }
    data.displayPolicy = "Published scouting wording is not shipped. Each observation carries only LBHT's trait classification and its attribution; consumers display FIE-synthesized assessments.";
    write(file, data, 1);
    report.scoutingWording = { observationsConverted: items, espnListedMeasurementsRemoved: listedEspn };
  } finally {
    await server.close();
  }
}

// 5. Qualified-population rows: drop other analysts' per-source ranks and consensus figures.
for (const file of ["data/beta09b3c-qualified-application-expansion.json", "data/beta13-gate5-inventory-additions.json"]) {
  const data = read(file);
  let ranks = 0;
  for (const row of data.rows || []) {
    ranks += (row.marketEvidence || []).length;
    delete row.marketEvidence; delete row.consensus; delete row.researchReferences;
  }
  write(file, data, 1);
  report[file] = { perSourceRanksRemoved: ranks };
}

console.log(JSON.stringify(report, null, 2));
