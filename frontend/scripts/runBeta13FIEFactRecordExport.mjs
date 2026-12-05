// LBHT MDS BETA-13 server-side delivery, step 1 of 2: FIE canonical prospect statistical fact records.
//
// Input : the locally materialized CFBD facts (scripts/runBeta13CFBDBulkMaterialization.mjs, built from the
//         private acquisition cache). Never fetches from the provider.
// Output: one FID-envelope record per prospect, as JSON Lines, in the PRIVATE root only:
//         %LOCALAPPDATA%\LBHT\ProspectAcquisition\delivery\fie_prospect_facts.jsonl
//         (provider data; never written to the repository or the frontend bundle).
// Each record is validated before export: one season per season|school, finite non-negative counting values,
// field-level source classification, and the inputs a career aggregation needs. Records failing validation are
// reported and left out. A summary without provider values goes to data/research-beta13/fie_fact_export_summary.json.
//
// Usage (from frontend/): node scripts/runBeta13FIEFactRecordExport.mjs [--snapshot <path>]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const snapshotPath = arg("--snapshot") || path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13CFBDBulkFactsSnapshot.json");
if (!process.env.LOCALAPPDATA) { console.error("LOCALAPPDATA is required (private output root)"); process.exit(1); }
const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
if (!Array.isArray(snapshot.profiles) || !snapshot.profiles.length) {
  console.error(`No profiles in ${snapshotPath}${snapshot.publication ? ` (${snapshot.publication})` : ""}. Run the materialization from the private cache first.`);
  process.exit(1);
}

export const FIE_CONTRACT = "FIEProspectStatisticalFacts";
export const FIE_CONTRACT_VERSION = "1.0.0";
const ATTRIBUTION = "Data provided by CollegeFootballData.com";
// Yardage can legitimately be negative (sacks, losses); rates are not counts.
const NON_COUNTING = new Set(["rushingYards", "receivingYards", "passingYards", "returnYards", "kickReturnYards", "puntReturnYards", "netPuntYards", "completionPercentage", "yardsPerCarry", "yardsPerReception", "passerRating", "adjustedQbr", "longestFieldGoal", "puntAverage"]);
const canonical = (value) => Array.isArray(value) ? `[${value.map(canonical).join(",")}]` : value && typeof value === "object" ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}` : JSON.stringify(value);

function validate(profile) {
  const problems = [];
  const seasons = profile.cfbdProduction?.seasons || [];
  const keys = seasons.map((s) => `${s.season}|${String(s.school || "").toLowerCase()}`);
  if (new Set(keys).size !== keys.length) problems.push("DUPLICATE_SEASON_SCHOOL");
  for (const s of seasons) {
    if (!Number.isInteger(Number(s.season)) || !s.school) problems.push(`SEASON_IDENTITY_MISSING:${s.season}`);
    for (const [metric, value] of Object.entries(s.statistics || {})) {
      if (!Number.isFinite(value)) problems.push(`NON_NUMERIC:${s.season}:${metric}`);
      else if (!NON_COUNTING.has(metric) && value < 0) problems.push(`NEGATIVE_COUNT:${s.season}:${metric}`);
    }
    if (s.sourceClassification !== "THIRD_PARTY_REPORTED") problems.push(`SOURCE_CLASSIFICATION:${s.season}`);
  }
  return problems;
}

const records = []; const rejected = [];
for (const profile of snapshot.profiles) {
  const ref = profile.applicationProspectRef;
  const problems = validate(profile);
  if (problems.length) { rejected.push({ ref, problems }); continue; }
  const seasons = profile.cfbdProduction?.seasons || [];
  const observed = [...seasons.map((s) => s.verifiedAt), ...(profile.measurements?.history || []).map((m) => m.verifiedAt || m.observedAt)].filter(Boolean).sort().at(-1) || null;
  const payload = {
    applicationProspectRef: ref,
    providerPlayerId: profile.providerPlayerId ?? null,
    classYear: profile.classYear ?? null,
    cfbdProduction: profile.cfbdProduction ? { ...profile.cfbdProduction, seasons } : null,
    measurements: profile.measurements || null,
    careerAggregation: { status: "VALIDATED_INPUTS", seasons: seasons.length, schools: [...new Set(seasons.map((s) => s.school))], rule: "One season per season|school; counting metrics only; rates recomputed from same-snapshot pairs." },
  };
  const contentHash = createHash("sha256").update(canonical(payload)).digest("hex");
  records.push({
    canonical_record_id: `fie:prospect-statistical-facts:${ref}`,
    target_contract: FIE_CONTRACT,
    contract_version: FIE_CONTRACT_VERSION,
    record_payload: payload,
    source_refs: ["https://collegefootballdata.com/"],
    evidence_refs: [`cfbd-cache:${snapshot.contract || "B13CFBDBulkFacts"}@${snapshot.version || "?"}`],
    provenance: { provider: "CollegeFootballData", acquisition: "year-wide and week-level bulk endpoints from the private cache", rules: snapshot.rules || null, participation: snapshot.participation?.rule || null },
    attribution: ATTRIBUTION,
    publication_scope: "AUTHENTICATED_MEMBER_PER_PROSPECT_DISPLAY",
    observed_through: observed,
    materialized_at: new Date().toISOString(),
    content_hash: contentHash,
  });
}

const outDir = path.join(process.env.LOCALAPPDATA, "LBHT", "ProspectAcquisition", "delivery");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "fie_prospect_facts.jsonl");
writeFileSync(`${outFile}.tmp`, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
renameSync(`${outFile}.tmp`, outFile);
const bytes = readFileSync(outFile).length;
const sizes = records.map((r) => JSON.stringify(r.record_payload).length).sort((a, b) => a - b);
const summary = {
  contract: "Beta13FIEFactExportSummary", generatedAt: new Date().toISOString(), fieContract: FIE_CONTRACT, fieContractVersion: FIE_CONTRACT_VERSION,
  records: records.length, rejected: rejected.length, rejectedDetail: rejected.slice(0, 50),
  withProduction: records.filter((r) => r.record_payload.cfbdProduction?.seasons?.length).length,
  withMeasurements: records.filter((r) => r.record_payload.measurements).length,
  payloadBytes: { total: bytes, median: sizes[Math.floor(sizes.length / 2)] || 0, max: sizes.at(-1) || 0 },
  output: "PRIVATE (%LOCALAPPDATA%\\LBHT\\ProspectAcquisition\\delivery\\fie_prospect_facts.jsonl)",
};
writeFileSync(path.join(root, "data", "research-beta13", "fie_fact_export_summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ records: summary.records, rejected: summary.rejected, withProduction: summary.withProduction, withMeasurements: summary.withMeasurements, payloadBytes: summary.payloadBytes }));
process.exit(0);
