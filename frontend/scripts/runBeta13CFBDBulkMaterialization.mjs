// LBHT MDS BETA-13 completion amendment B/C: bulk CFBD materialization over the existing private cache.
//
// No network requests. Reads every cached CollegeFootballData envelope written by
// runP34CFBDAcquisition.mjs (%LOCALAPPDATA%\LBHT\ProspectAcquisition\CFBD\cache), parses rows with the
// existing ProspectFactAdapters, and matches EVERY inventory prospect (not just the P34 cohort):
//   * school must match (normalized), normalized name must match exactly, position group must agree;
//   * more than one candidate -> AMBIGUOUS (identity failure, nothing materialized);
//   * seasons follow the CFBD playerId across cached school-seasons (transfers), keyed season|school,
//     so a season is never counted twice.
// Writes src/data/footballIntelligence/prospectCatalog/generated/B13CFBDBulkFactsSnapshot.json and
// data/research-beta13/cfbd_bulk_materialization.json (match report + cache coverage + request plan).
// Values are what the provider recorded; nothing is estimated. A school without cached data is
// reported as AVAILABLE_NOT_ACQUIRED, not as zero.
//
// Usage (from frontend/): node scripts/runBeta13CFBDBulkMaterialization.mjs [--cache DIR] [--check]
// --check exits 1 when the written snapshot differs from what the cache produces now.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const cacheDir = option("--cache", path.join(process.env.LOCALAPPDATA || "", "LBHT", "ProspectAcquisition", "CFBD", "cache"));
const snapshotPath = path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13CFBDBulkFactsSnapshot.json");
const reportPath = path.join(root, "data", "research-beta13", "cfbd_bulk_materialization.json");

const { CollegeFootballDataRosterAdapter, CollegeFootballDataSeasonStatsAdapter } = await import(pathToFileURL(path.join(root, "src", "data", "footballIntelligence", "acquisition", "prospectFacts", "adapters", "ProspectFactAdapters.js")).href);
const inventory = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"));

export const normName = (value) => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[.'’`]/g, "").replace(/-/g, " ").replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const SCHOOL_ALIASES = { "ole miss": "mississippi", "miami fl": "miami", "miami (fl)": "miami", "usc": "southern california", "pitt": "pittsburgh", "uconn": "connecticut", "ucf": "central florida", "smu": "southern methodist", "byu": "brigham young", "tcu": "texas christian", "lsu": "louisiana state", "nc state": "north carolina state", "app state": "appalachian state" };
export const normSchool = (value) => { const s = String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/\buniversity( of)?\b/g, "").replace(/\s+/g, " ").trim(); return SCHOOL_ALIASES[s] || s.replace(/[^a-z0-9 ()]/g, "").trim(); };
const GROUPS = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", OT: "OL", OG: "OL", OL: "OL", C: "OL", IOL: "OL", G: "OL", T: "OL", DL: "DL", DT: "DL", DE: "EDGE", EDGE: "EDGE", NT: "DL", LB: "LB", ILB: "LB", OLB: "LB", MLB: "LB", CB: "DB", S: "DB", SAF: "DB", FS: "DB", SS: "DB", DB: "DB", K: "ST", P: "ST", LS: "ST", PK: "ST", ATH: "ATH" };
const COMPATIBLE = { EDGE: ["DL", "LB"], DL: ["EDGE"], LB: ["EDGE", "DB"], DB: ["LB"], RB: ["WR"], WR: ["RB", "TE"], TE: ["WR", "OL"] };
export const positionCompatible = (a, b) => {
  const ga = GROUPS[String(a || "").toUpperCase()], gb = GROUPS[String(b || "").toUpperCase()];
  if (!ga || !gb || ga === "ATH" || gb === "ATH") return true; // unknown provider position never blocks a name+school match
  return ga === gb || (COMPATIBLE[ga] || []).includes(gb) || (COMPATIBLE[gb] || []).includes(ga);
};

// ---- read cache ----
// V40 amendment: week-wide game box scores (/games/players, ~6 MB each) are not kept in memory here; they are
// streamed one file at a time in the participation pass below.
const envelopes = [], gameFiles = [];
for (const f of existsSync(cacheDir) ? readdirSync(cacheDir).filter((name) => name.endsWith(".json")) : []) {
  const env = JSON.parse(readFileSync(path.join(cacheDir, f), "utf8"));
  if (String(env.endpoint).includes("/games/players")) { gameFiles.push({ file: f, query: env.query || {}, status: env.status }); continue; }
  envelopes.push({ file: f, ...env });
}
const rosterRows = [], statRows = [], cachedSchoolSeasons = new Map();
for (const env of envelopes) {
  if (env.status && Number(env.status) !== 200) continue;
  const query = env.query || {}; const year = Number(query.year); const team = query.team || null;
  const context = { year, team, observedAt: env.fetchedAt };
  const body = Array.isArray(env.body) ? env.body : [];
  const key = `${normSchool(team || query.conference)}|${year}`;
  const entry = cachedSchoolSeasons.get(key) || { school: team || null, conference: query.conference || null, season: year, roster: false, stats: false, fetchedAt: env.fetchedAt };
  if (String(env.endpoint).includes("roster")) { entry.roster = true; for (const row of CollegeFootballDataRosterAdapter.parse(body, context)) rosterRows.push({ ...row, season: year, fetchedAt: env.fetchedAt }); }
  else if (String(env.endpoint).includes("/stats/player/season")) { entry.stats = true; for (const row of CollegeFootballDataSeasonStatsAdapter.parse(body, context)) statRows.push({ ...row, fetchedAt: env.fetchedAt }); }
  cachedSchoolSeasons.set(key, entry);
}
const cachedSchools = new Set([...rosterRows.map((r) => normSchool(r.identity.school)), ...statRows.map((r) => normSchool(r.identity.school))]);

// ---- index candidates by school|name ----
const candidates = new Map(); // key -> Map(providerPlayerId -> {positions,schools})
const addCandidate = (school, name, id, position) => {
  const key = `${normSchool(school)}|${normName(name)}`; const ids = candidates.get(key) || new Map();
  const c = ids.get(id) || { providerPlayerId: id, positions: new Set() }; if (position) c.positions.add(position); ids.set(id, c); candidates.set(key, ids);
};
for (const r of rosterRows) addCandidate(r.identity.school, r.identity.displayName, r.providerPlayerId, r.identity.position);
for (const r of statRows) addCandidate(r.identity.school, r.identity.displayName, r.sourcePlayerId, r.identity.position);

const profiles = [], matchRows = [];
for (const row of inventory) {
  const school = normSchool(row.college);
  const base = { applicationProspectRef: row.application_prospect_ref, name: row.name, position: row.position, school: row.college, rank: row.rank, draftable: row.draftable === true };
  if (!cachedSchools.has(school)) { matchRows.push({ ...base, status: "SCHOOL_NOT_IN_CACHE", gapClass: "AVAILABLE_NOT_ACQUIRED" }); continue; }
  const ids = [...(candidates.get(`${school}|${normName(row.name)}`)?.values() || [])].filter((c) => !c.positions.size || [...c.positions].some((p) => positionCompatible(row.position, p)));
  if (!ids.length) { matchRows.push({ ...base, status: "NO_NAME_MATCH_AT_SCHOOL", gapClass: "IDENTITY_OR_NORMALIZATION_FAILURE_OR_NOT_ON_CACHED_ROSTER" }); continue; }
  if (ids.length > 1) { matchRows.push({ ...base, status: "AMBIGUOUS", gapClass: "IDENTITY_OR_NORMALIZATION_FAILURE", candidates: ids.map((c) => c.providerPlayerId) }); continue; }
  const providerPlayerId = ids[0].providerPlayerId;
  // Follow the provider id across every cached school-season (transfers), one row per season|school.
  const seasons = new Map();
  for (const s of statRows.filter((r) => r.sourcePlayerId === providerPlayerId)) {
    const k = `${s.season.season}|${normSchool(s.season.school)}`; if (seasons.has(k)) continue;
    seasons.set(k, { season: s.season.season, school: s.season.school, position: s.season.position, games: null, starts: null, statistics: s.season.statistics,
      sourceRefs: ["https://collegefootballdata.com/"], sourceClassification: "THIRD_PARTY_REPORTED", providerPlayerId, verifiedAt: s.fetchedAt,
      completeness: "PROVIDER_SEASON_TOTALS_NO_GAMES" });
  }
  const measurementHistory = rosterRows.filter((r) => r.providerPlayerId === providerPlayerId)
    .map((r) => ({ ...r.measurements[0], event: `School-listed roster ${r.season} (via CollegeFootballData)`, observedAt: r.fetchedAt, rosterSeason: r.season, school: r.identity.school }))
    .filter((m) => Number.isFinite(m.heightInches) || Number.isFinite(m.weightPounds))
    .sort((a, b) => a.rosterSeason - b.rosterSeason);
  const classYear = rosterRows.filter((r) => r.providerPlayerId === providerPlayerId).sort((a, b) => b.season - a.season)[0]?.identity.classYear ?? null;
  const profile = { applicationProspectRef: row.application_prospect_ref, providerPlayerId, classYear,
    cfbdProduction: { seasons: [...seasons.values()].sort((a, b) => a.season - b.season), source: "CollegeFootballData", evaluationAuthorized: false },
    measurements: { history: measurementHistory } };
  profiles.push(profile);
  matchRows.push({ ...base, status: "MATCHED", providerPlayerId, seasons: profile.cfbdProduction.seasons.map((s) => `${s.season} ${s.school}`), listedMeasurements: measurementHistory.length,
    gapClass: profile.cfbdProduction.seasons.length ? "ACQUIRED_NOW_MATERIALIZED" : "ON_ROSTER_NO_STAT_ROWS (verified roster presence; no recorded stats)" });
}
// ---- V40 amendment: games with a recorded statistic (participation lower bound) ----
// From week-wide box scores: the number of distinct games in which the provider recorded any statistic for the
// player, per season and school. It is NOT games played (a player who appears without recording a stat is not
// counted) and offensive linemen almost never appear in box scores, so it is never attached to OL and never
// stored as `games`. A season gets a value only when every expected week of that season is cached.
const EXPECTED_GAME_WEEKS = { 2023: { regular: 15, postseason: 1 }, 2024: { regular: 15, postseason: 1 }, 2025: { regular: 15, postseason: 1 }, 2026: { regular: 14, postseason: 0 } };
const OL_POSITIONS = new Set(["OT", "OG", "C", "IOL", "OL", "T", "G", "LT", "RT", "LG", "RG"]);
const participation = { seasonsComplete: [], seasonsIncomplete: [], gameFiles: gameFiles.length };
const okGameFiles = gameFiles.filter((g) => !g.status || Number(g.status) === 200);
const completeSeasons = new Set();
for (const [year, want] of Object.entries(EXPECTED_GAME_WEEKS)) {
  const have = (type, week) => okGameFiles.some((g) => String(g.query.year) === year && (g.query.seasonType || "regular") === type && String(g.query.week) === String(week));
  const missing = [...Array(want.regular).keys()].map((i) => i + 1).filter((w) => !have("regular", w)).map((w) => `regular w${w}`)
    .concat(want.postseason && !have("postseason", 1) ? ["postseason"] : []);
  if (missing.length) participation.seasonsIncomplete.push({ season: Number(year), missing: missing.length }); else { participation.seasonsComplete.push(Number(year)); completeSeasons.add(Number(year)); }
}
const wanted = new Set(profiles.filter((p) => !OL_POSITIONS.has(String(inventory.find((r) => r.application_prospect_ref === p.applicationProspectRef)?.position || "").toUpperCase())).map((p) => String(p.providerPlayerId)));
const gamesBy = new Map(); // id|season|school -> Set(gameId)
for (const g of okGameFiles) {
  const season = Number(g.query.year); if (!completeSeasons.has(season)) continue;
  const env = JSON.parse(readFileSync(path.join(cacheDir, g.file), "utf8"));
  for (const game of env.body || []) for (const team of game.teams || []) for (const category of team.categories || []) for (const type of category.types || []) for (const athlete of type.athletes || []) {
    const id = String(athlete.id); if (!wanted.has(id)) continue;
    const key = `${id}|${season}|${normSchool(team.team)}`; const set = gamesBy.get(key) || new Set(); set.add(game.id); gamesBy.set(key, set);
  }
}
let attached = 0;
for (const profile of profiles) for (const season of profile.cfbdProduction.seasons) {
  const count = gamesBy.get(`${profile.providerPlayerId}|${season.season}|${normSchool(season.school)}`)?.size;
  if (!completeSeasons.has(Number(season.season)) || !wanted.has(String(profile.providerPlayerId)) || !count) continue;
  season.statistics = { ...season.statistics, gamesWithStats: count }; season.completeness = "PROVIDER_SEASON_TOTALS_WITH_GAMES_WITH_RECORDED_STATS"; attached += 1;
}
participation.seasonsWithGamesWithStats = attached;
profiles.sort((a, b) => a.applicationProspectRef.localeCompare(b.applicationProspectRef));
const snapshot = { contract: "LBHT_B13_CFBD_BULK_FACTS", version: 1, source: "CollegeFootballData (private cache, no new requests)",
  cacheEnvelopes: envelopes.length, cachedSchoolSeasons: [...cachedSchoolSeasons.values()].sort((a, b) => `${a.school}${a.season}`.localeCompare(`${b.school}${b.season}`)),
  rules: ["exact normalized name at the same school with a compatible position group", "ambiguous matches are never materialized", "one season per season|school; the view adds a season only when no other source records it", "provider-recorded values only; games and starts are not provided by this endpoint", "gamesWithStats = distinct games with any recorded statistic in week-wide box scores (a lower bound on games played; never for offensive linemen; only for fully cached seasons)"],
  participation,
  profiles };

// ---- request plan for the owner-authorized bulk run (budget: 1,000 requests a month, free tier) ----
const inventorySchools = [...new Set(inventory.filter((r) => r.draftable === true).map((r) => r.college).filter(Boolean))].sort();
const uncachedSchools = inventorySchools.filter((s) => !cachedSchools.has(normSchool(s)));
const SEASONS = [2023, 2024, 2025, 2026];
const plan = {
  provider: "CollegeFootballData (existing free account; no new spending)",
  monthlyBudget: 1000, alreadyUsedThisMonth: "see provider-quota-ledger.json",
  phase1_conferenceSeasonStats: { endpoint: "/stats/player/season?year&conference", conferences: ["SEC", "B1G", "ACC", "B12", "PAC", "AAC", "MWC", "SBC", "CUSA", "MAC", "Ind", "FCS"], seasons: SEASONS, requests: 12 * SEASONS.length },
  phase2_schoolRosters: { endpoint: "/roster?year&team", schools: uncachedSchools.length, seasons: [2025, 2026], requests: uncachedSchools.length * 2 },
  phase3_gameLevel: { endpoint: "/games/players?year&week&team (games played; position-specific game stats)", note: "Run only for matched prospects after phases 1-2; estimate after matching" },
  runner: "scripts/runP34CFBDAcquisition.mjs (1-20 requests per run, quota ledger enforced)",
};
plan.totalPhase1and2 = plan.phase1_conferenceSeasonStats.requests + plan.phase2_schoolRosters.requests;

const count = (status) => matchRows.filter((r) => r.status === status).length;
const report = { generatedAt: new Date().toISOString(), participation, cacheDir: "%LOCALAPPDATA%\\LBHT\\ProspectAcquisition\\CFBD\\cache", inventory: inventory.length,
  summary: { matched: count("MATCHED"), matchedWithSeasons: profiles.filter((p) => p.cfbdProduction.seasons.length).length, matchedWithListedMeasurements: profiles.filter((p) => p.measurements.history.length).length,
    ambiguous: count("AMBIGUOUS"), noNameMatchAtCachedSchool: count("NO_NAME_MATCH_AT_SCHOOL"), schoolNotInCache: count("SCHOOL_NOT_IN_CACHE"),
    inventorySchools: inventorySchools.length, cachedSchools: cachedSchools.size },
  requestPlan: plan, rows: matchRows };

const text = JSON.stringify(snapshot, null, 2) + "\n";
if (args.includes("--check")) {
  const current = existsSync(snapshotPath) ? readFileSync(snapshotPath, "utf8") : "";
  const strip = (t) => t.replace(/"verifiedAt": "[^"]*"/g, "");
  if (strip(current) !== strip(text)) { console.error("B13 CFBD bulk snapshot is stale or missing; rerun without --check"); process.exit(1); }
} else {
  mkdirSync(path.dirname(snapshotPath), { recursive: true }); writeFileSync(snapshotPath, text);
  mkdirSync(path.dirname(reportPath), { recursive: true }); writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
}
console.log(JSON.stringify(report.summary));
console.log(`request plan: phase1 ${plan.phase1_conferenceSeasonStats.requests} + phase2 ${plan.phase2_schoolRosters.requests} = ${plan.totalPhase1and2} requests (${uncachedSchools.length} uncached inventory schools)`);
