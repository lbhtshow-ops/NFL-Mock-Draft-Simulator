// BETA-09B3E: offensive line classification audit (read-only; writes one report).
//
// Reconciles every offensive lineman across the layers MDS uses:
//   API rows (application database via /players/by_year) -> FIE application catalog resolution ->
//   frontend draftable pool -> Big Board filter results (V9 exact match vs the current groups)
// and compares the recorded position with dated, attributed research evidence
// (data/research-beta09b3c/positional/ol_candidates.json, rank scopes per source).
//
// Evidence rules (no automatic reclassification of legitimate tackles):
//   * Scopes come from position-specific boards: OT, OG, C, or IOL (interior, guard/center unsplit).
//   * PROPOSED_PRIMARY_CORRECTION only when >= 2 dated sources AND a strict majority of sources use a
//     different OL designation than the recorded one. Proposals are not applied: they form the
//     separately authorized data-correction package.
//   * SECONDARY_POSITION when at least one source dated on/after SECONDARY_MIN_DATE lists another
//     OL designation (the prospect then also appears under that filter; no record is duplicated).
//   * Generic OL/IOL recordings are resolved to OG or C only when sources agree on one of them.
//
// Usage (from frontend/): node scripts/auditBeta09B3EOffensiveLine.mjs <players.json> <report.json>
import { readFileSync, writeFileSync } from "node:fs";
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

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const [playersPath, reportPath] = process.argv.slice(2);
if (!playersPath || !reportPath) { console.error("usage: <players.json> <report.json>"); process.exit(2); }

const groups = await load("engines/draftRuntime/ProspectPositionGroups.js");
const { resolveApplicationProspectResolution } = await load("data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const designations = await load("data/footballIntelligence/prospectCatalog/ProspectPositionDesignations.js").catch(() => null);

const players = JSON.parse(readFileSync(playersPath, "utf8"));
const expansion = JSON.parse(readFileSync(path.join(root, "data", "beta09b3c-qualified-application-expansion.json"), "utf8"));
const research = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3c", "positional", "ol_candidates.json"), "utf8")).candidates;
const sourceDates = Object.fromEntries(JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3c", "positional", "ol_sources.json"), "utf8")).map((s) => [s.sourceId, s]));

const OL = new Set(["OT", "T", "LT", "RT", "OG", "G", "LG", "RG", "C", "OC", "IOL", "OL"]);
const SECONDARY_MIN_DATE = "2026-07-01";
const designation = (label) => {
  const p = String(label || "").toUpperCase();
  if (["OT", "T", "LT", "RT"].includes(p)) return "OT";
  if (["OG", "G", "LG", "RG"].includes(p)) return "OG";
  if (["C", "OC"].includes(p)) return "C";
  if (["IOL", "OL"].includes(p)) return p;
  return null;
};
const norm = (v) => String(v || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’'.]/g, "").replace(/\b(jr|sr|ii|iii|iv)\b/gi, "").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();
const researchByName = new Map(research.map((r) => [norm(r.name), r]));

const draftable = filterP27B2PendingIdentities(buildDraftableProspectPool(players, { draftYear: 2027 }));
const draftableIds = new Set(draftable.map((p) => p.id));
const expansionByRef = new Map(expansion.rows.map((r) => [r.applicationProspectRef, r]));

const rows = players.filter((p) => OL.has(String(p.position || "").toUpperCase())).map((player) => {
  const resolution = resolveApplicationProspectResolution(player);
  const fie = resolution?.prospect || null;
  const evidence = researchByName.get(norm(player.name)) || null;
  const scopes = (evidence?.sourceRanks || []).filter((s) => s.rankScope).map((s) => ({ sourceId: s.sourceId, scope: designation(s.rankScope === "OL" ? "OL" : s.rankScope), rank: s.rank, publishedAt: s.publishedAt || sourceDates[s.sourceId]?.publishedAt || null }));
  const recorded = designation(player.position);
  const tally = scopes.reduce((acc, s) => { if (s.scope) acc[s.scope] = (acc[s.scope] || 0) + 1; return acc; }, {});
  const specific = Object.entries(tally).filter(([scope]) => ["OT", "OG", "C"].includes(scope)).sort((a, b) => b[1] - a[1]);
  const total = scopes.length;
  let verdict = "CONSISTENT";
  let proposedPrimary = null;
  const secondary = new Set();
  const top = specific[0];
  const interiorTotal = (tally.OG || 0) + (tally.C || 0) + (tally.IOL || 0);
  if (!evidence) verdict = "NO_POSITION_EVIDENCE";
  else if (top && top[0] !== recorded && top[1] * 2 > total && total >= 2) {
    // A strict majority of dated sources uses another designation. Interior vs tackle disputes
    // where IOL-only sources are the tiebreak are kept as secondary, not primary.
    if (!(recorded === "OT" && interiorTotal * 2 <= total)) { verdict = "PROPOSED_PRIMARY_CORRECTION"; proposedPrimary = top[0]; }
  }
  if (evidence) for (const s of scopes) {
    if (!s.scope || s.scope === "OL" || (s.publishedAt || "") < SECONDARY_MIN_DATE) continue;
    const label = s.scope;
    if (label !== recorded && label !== (proposedPrimary || recorded) && !(label === "IOL" && ["OG", "C"].includes(proposedPrimary || recorded))) secondary.add(label);
  }
  if (verdict === "CONSISTENT" && secondary.size) verdict = "SECONDARY_POSITION";
  if (["IOL", "OL"].includes(recorded) && verdict !== "PROPOSED_PRIMARY_CORRECTION") {
    if (specific.length && (!specific[1] || specific[0][1] > specific[1][1]) && ["OG", "C"].includes(specific[0][0])) { verdict = "PROPOSED_PRIMARY_CORRECTION"; proposedPrimary = specific[0][0]; }
    else verdict = verdict === "NO_POSITION_EVIDENCE" ? "GENERIC_INTERIOR_UNRESOLVED" : verdict;
  }
  const applied = designations?.getProspectPositionDesignation?.(player) || null;
  return {
    name: player.name, applicationProspectRef: player.application_prospect_ref, id: player.id,
    layers: { api: player.position, expansionPackage: expansionByRef.get(player.application_prospect_ref)?.position || null, fieCatalog: fie?.position || fie?.verifiedIdentity?.position || null, draftable: draftableIds.has(player.id) },
    bigBoard: { v9ExactMatchFilter: player.position, currentFilters: groups.POSITION_FILTER_ORDER.filter((f) => groups.prospectMatchesPositionFilter({ ...player, secondaryPositions: applied?.secondaryPositions || [] }, f)) },
    evidence: evidence ? { tally, sources: scopes, positionEvidence: evidence.positionEvidence, eligibility2027: evidence.eligibility2027 } : null,
    verdict, proposedPrimary, proposedSecondaryPositions: [...secondary], appliedDesignation: applied,
  };
});

// Legitimate guards and centers missing from the pool (eligible by class per research).
const poolNames = new Set(players.map((p) => norm(p.name)));
const missingInterior = research.filter((r) => !poolNames.has(norm(r.name)) && ["OG", "C", "IOL"].includes(designation(r.position)) && /^ELIGIBLE/.test(r.eligibility2027 || ""))
  .map((r) => ({ name: r.name, position: r.position, school: r.school, eligibility2027: r.eligibility2027, eligibilityEvidence: r.eligibilityEvidence, potentialUDFA: r.potentialUDFA, sourceRanks: r.sourceRanks, notes: r.notes }));
const missingTackles = research.filter((r) => !poolNames.has(norm(r.name)) && designation(r.position) === "OT" && /^ELIGIBLE/.test(r.eligibility2027 || "")).length;

const countLabels = (list) => list.reduce((acc, p) => { acc[p.position] = (acc[p.position] || 0) + 1; return acc; }, {});
const draftableOl = draftable.filter((p) => OL.has(String(p.position || "").toUpperCase()));
const report = {
  contract: "Beta09B3EOffensiveLineAudit", generatedAt: new Date().toISOString(), playersSource: path.basename(playersPath),
  counts: {
    apiOlRows: rows.length, apiOlLabels: countLabels(players.filter((p) => OL.has(String(p.position || "").toUpperCase()))),
    draftableOlLabels: countLabels(draftableOl),
    bigBoardV9ExactMatch: Object.fromEntries(["OT", "IOL"].map((f) => [f, draftable.filter((p) => String(p.position).toUpperCase() === f).length])),
    bigBoardCurrent: Object.fromEntries(["OT", "IOL", "OG", "C"].map((f) => [f, draftable.filter((p) => groups.prospectMatchesPositionFilter(p, f)).length])),
    verdicts: rows.reduce((acc, r) => { acc[r.verdict] = (acc[r.verdict] || 0) + 1; return acc; }, {}),
    missingEligibleInterior: missingInterior.length, missingEligibleTackles: missingTackles,
  },
  guardsOrCentersRecordedAsTackles: rows.filter((r) => designation(r.layers.api) === "OT" && ["OG", "C"].includes(r.proposedPrimary)),
  tacklesRecordedAsInterior: rows.filter((r) => ["OG", "C", "IOL", "OL"].includes(designation(r.layers.api)) && r.proposedPrimary === "OT"),
  layerMismatches: rows.filter((r) => r.layers.expansionPackage && r.layers.expansionPackage !== r.layers.api),
  rows, missingInterior,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ counts: report.counts, guardsOrCentersRecordedAsTackles: report.guardsOrCentersRecordedAsTackles.map((r) => `${r.name} (${r.layers.api} -> ${r.proposedPrimary}; ${JSON.stringify(r.evidence.tally)})`), tacklesRecordedAsInterior: report.tacklesRecordedAsInterior.map((r) => `${r.name} (${r.layers.api} -> OT; ${JSON.stringify(r.evidence.tally)})`), secondary: rows.filter((r) => r.proposedSecondaryPositions.length).map((r) => `${r.name} ${r.layers.api} +${r.proposedSecondaryPositions.join("/")}`), unresolved: rows.filter((r) => /UNRESOLVED|NO_POSITION/.test(r.verdict)).map((r) => `${r.name} ${r.layers.api} ${r.verdict}`) }, null, 1));
