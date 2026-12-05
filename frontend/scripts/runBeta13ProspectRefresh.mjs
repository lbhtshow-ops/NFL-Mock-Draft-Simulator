// LBHT MDS BETA-13 Package B: recurring prospect-intelligence refresh (PREPARED, NOT SCHEDULED).
//
// Discovery -> Acquisition -> Validation -> Canonical storage -> Application materialization -> Visible
//   1. Freshness: each current-season job (CFBD year-wide /stats/player/season and /roster) is checked
//      against its private cache envelope age. Only stale jobs are planned.
//   2. Budget: the shared quota ledger (%LOCALAPPDATA%\LBHT\ProspectAcquisition\CFBD) plus the planned
//      worst-case attempts must stay within --monthly-budget (default 40 of the provider's 1,000/month)
//      and within the run cap (--max-requests, default 2). Over budget = stop, exit 2, nothing fetched.
//   3. Acquisition (only with --execute and LBHT_CFBD_EXECUTION_AUTHORIZED=YES and CFBD_API_KEY):
//      a stale envelope is moved to cache\archive\ (never deleted), then runP34CFBDAcquisition.mjs
//      fetches it again (one transport retry; 401/403/429 stop). If the fetch fails the archived
//      envelope is restored, so the application keeps the last good data.
//   4. Fingerprint: SHA-256 of the new body versus the archived body -> CHANGED or UNCHANGED.
//   5. Pipeline (--pipeline): materialization (validation + canonical snapshot), coverage, gap queue,
//      BETA-13 checks and, with --build, the production build (the snapshot is bundled -> visible).
//   6. Monitoring signals for human review (never applied automatically): a prospect whose latest
//      provider season is at a school other than the inventory school (transfer), or who has no line
//      in the current season (possible injury, redshirt, declaration or eligibility change).
// Run records and signals are written ONLY to %LOCALAPPDATA%\LBHT\ProspectAcquisition\runs (private;
// derived CFBD data is not published until the CFBD terms review is complete). The key is never printed.
//
// Usage (from frontend/):
//   node scripts/runBeta13ProspectRefresh.mjs                      plan only (no requests)
//   node scripts/runBeta13ProspectRefresh.mjs --pipeline           rebuild from the cache (no requests)
//   node scripts/runBeta13ProspectRefresh.mjs --execute --pipeline --build   full refresh (authorized runs only)
// Options: --season YYYY  --jobs stats,roster  --stats-max-age-hours 24  --roster-max-age-hours 168
//          --monthly-budget 40  --max-requests 2
// Exit codes: 0 ok, 1 failure, 2 budget stop.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const option = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback; };
const has = (flag) => args.includes(flag);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
if (!process.env.LOCALAPPDATA) { console.error("LOCALAPPDATA is required"); process.exit(1); }
const privateRoot = path.join(process.env.LOCALAPPDATA, "LBHT", "ProspectAcquisition");
const cfbdRoot = path.join(privateRoot, "CFBD");
const cacheDir = path.join(cfbdRoot, "cache");
const archiveDir = path.join(cacheDir, "archive");
const runsDir = path.join(privateRoot, "runs");
const now = new Date();
const defaultSeason = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; // CFB season starts in August
const season = Number(option("--season", defaultSeason));
const jobsWanted = String(option("--jobs", "stats,roster")).split(",").map((s) => s.trim());
const maxAge = { stats: Number(option("--stats-max-age-hours", 24)), roster: Number(option("--roster-max-age-hours", 168)) };
const monthlyBudget = Number(option("--monthly-budget", 40));
const maxRequests = Number(option("--max-requests", 2));
const execute = has("--execute");
if (!Number.isInteger(season) || season < 2000 || season > 2100) { console.error("invalid --season"); process.exit(1); }
const JOBS = { stats: "/stats/player/season", roster: "/roster" };
const sha = (text) => createHash("sha256").update(text).digest("hex");
const urlFor = (endpoint) => { const u = new URL(endpoint, "https://api.collegefootballdata.com"); u.searchParams.set("year", String(season)); return u.toString(); };
const record = { contract: "LBHTProspectRefreshRun", version: 1, startedAt: now.toISOString(), season, mode: execute ? "EXECUTE" : "PLAN_ONLY", jobs: [], budget: null, pipeline: [], signals: null, result: null };
const finish = (result, code) => {
  record.result = result; record.finishedAt = new Date().toISOString();
  mkdirSync(runsDir, { recursive: true });
  const file = path.join(runsDir, `refresh-${now.toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(record, null, 2));
  console.log(JSON.stringify({ result, season, jobs: record.jobs.map((j) => `${j.job}:${j.state}`), budget: record.budget, runRecord: file }, null, 2));
  process.exit(code);
};

// 1. Freshness
for (const job of jobsWanted) {
  if (!JOBS[job]) { console.error(`unknown job ${job}`); process.exit(1); }
  const url = urlFor(JOBS[job]);
  const cacheFile = path.join(cacheDir, `${sha(url)}.json`);
  let fetchedAt = null, bodyHash = null, rows = null;
  if (existsSync(cacheFile)) { const env = JSON.parse(readFileSync(cacheFile, "utf8")); fetchedAt = env.fetchedAt || null; const body = JSON.stringify(env.body ?? null); bodyHash = sha(body); rows = Array.isArray(env.body) ? env.body.length : null; }
  const ageHours = fetchedAt ? (now - new Date(fetchedAt)) / 3.6e6 : null;
  const stale = ageHours == null || ageHours > maxAge[job];
  record.jobs.push({ job, endpoint: JOBS[job], query: { year: String(season) }, cacheFile, fetchedAt, ageHours: ageHours == null ? null : Math.round(ageHours * 10) / 10, maxAgeHours: maxAge[job], rows, bodyHash, state: stale ? "STALE" : "FRESH" });
}
const stale = record.jobs.filter((j) => j.state === "STALE");

// 2. Budget (worst case: two attempts per request)
const ledgerFile = path.join(cfbdRoot, "provider-quota-ledger.json");
const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, "utf8")) : { months: {} };
const used = Number(ledger.months?.[now.toISOString().slice(0, 7)]?.CFBD || 0);
const worstCase = stale.length * 2;
record.budget = { month: now.toISOString().slice(0, 7), usedThisMonth: used, plannedRequests: stale.length, worstCaseAttempts: worstCase, monthlyBudget, maxRequests, providerMonthlyQuota: 1000 };
if (stale.length > maxRequests || used + worstCase > monthlyBudget) { record.budget.stop = "BUDGET_EXCEEDED"; finish("STOPPED_BUDGET", 2); }

// 3. Acquisition
if (execute && stale.length) {
  if (process.env.LBHT_CFBD_EXECUTION_AUTHORIZED !== "YES" || !process.env.CFBD_API_KEY) { record.error = "execution authorization or credential missing"; finish("FAILED_NOT_AUTHORIZED", 1); }
  mkdirSync(archiveDir, { recursive: true });
  const plan = { contract: "B13CFBDBulkPlan", bulkRequests: stale.map((j) => ({ provider: "COLLEGE_FOOTBALL_DATA", state: "REQUEST_PENDING", cacheKey: `${j.job}-${season}`, endpoint: j.endpoint, query: j.query })) };
  mkdirSync(runsDir, { recursive: true });
  const planFile = path.join(runsDir, `plan-${Date.now()}.json`), outFile = path.join(runsDir, `acquisition-${Date.now()}.json`);
  writeFileSync(planFile, JSON.stringify(plan, null, 2));
  const archived = [];
  for (const j of stale) if (existsSync(j.cacheFile)) { const dest = path.join(archiveDir, `${path.basename(j.cacheFile, ".json")}.${Date.now()}.json`); renameSync(j.cacheFile, dest); archived.push({ job: j, dest }); j.archivedTo = dest; }
  try {
    execFileSync(process.execPath, ["scripts/runP34CFBDAcquisition.mjs", "--plan", planFile, "--output", outFile, "--request-limit", String(Math.min(20, Math.max(2, stale.length * 2))), "--execute"], { cwd: root, stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 26 });
  } catch (error) {
    for (const { job, dest } of archived) if (!existsSync(job.cacheFile)) renameSync(dest, job.cacheFile); // keep last good data
    record.error = (String(error.stderr || error.message).split("\n").map((l) => l.trim()).find((l) => /^[A-Za-z]*Error:/.test(l)) || "acquisition failed").slice(0, 300);
    finish("FAILED_ACQUISITION_LAST_GOOD_KEPT", 1);
  }
  // 4. Fingerprint
  for (const j of stale) {
    if (!existsSync(j.cacheFile)) { j.state = "MISSING_AFTER_FETCH"; continue; }
    const env = JSON.parse(readFileSync(j.cacheFile, "utf8"));
    const newHash = sha(JSON.stringify(env.body ?? null));
    j.state = j.bodyHash ? (newHash === j.bodyHash ? "REFRESHED_UNCHANGED" : "REFRESHED_CHANGED") : "ACQUIRED";
    j.newBodyHash = newHash; j.newRows = Array.isArray(env.body) ? env.body.length : null; j.newFetchedAt = env.fetchedAt;
  }
}

// 5. Pipeline
const snapshotFile = path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13CFBDBulkFactsSnapshot.json");
const fileHash = (f) => (existsSync(f) ? sha(readFileSync(f)) : null);
if (has("--pipeline")) {
  const before = fileHash(snapshotFile);
  const steps = [["materialize", ["scripts/runBeta13CFBDBulkMaterialization.mjs"]], ["coverage", ["scripts/runBeta13ResearchCoverage.mjs"]], ["gap-queue", ["scripts/runBeta13GapClassification.mjs"]], ["checks", ["scripts/runBeta13Checks.mjs"]]];
  for (const [name, argv] of steps) {
    try { execFileSync(process.execPath, argv, { cwd: root, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 27 }); record.pipeline.push({ step: name, state: "PASS" }); }
    catch (error) { record.pipeline.push({ step: name, state: "FAIL", detail: String(error.stdout || error.message).split("\n").filter((l) => /FAIL|Error/.test(l)).slice(0, 5) }); finish("FAILED_PIPELINE", 1); }
  }
  if (has("--build")) {
    try { execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "build"], { cwd: root, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32", maxBuffer: 1 << 27 }); record.pipeline.push({ step: "build", state: "PASS" }); }
    catch (error) { record.pipeline.push({ step: "build", state: "FAIL" }); finish("FAILED_BUILD", 1); }
  }
  record.snapshot = { before, after: fileHash(snapshotFile) }; record.snapshot.changed = record.snapshot.before !== record.snapshot.after;
}

// 6. Monitoring signals (review only)
try {
  const snapshot = JSON.parse(readFileSync(snapshotFile, "utf8"));
  const inventory = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"));
  const byRef = new Map(inventory.map((p) => [p.application_prospect_ref, p]));
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/\b(university|of|the)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const transfers = [], noCurrentLine = [];
  for (const profile of snapshot.profiles || []) {
    const prospect = byRef.get(profile.applicationProspectRef); const seasons = profile.cfbdProduction?.seasons || [];
    if (!prospect || prospect.draftable === false || !seasons.length) continue;
    const latest = seasons.reduce((a, b) => (b.season > a.season ? b : a));
    if (latest.season === season && norm(latest.school) && norm(latest.school) !== norm(prospect.college)) transfers.push({ ref: prospect.application_prospect_ref, name: prospect.name, inventorySchool: prospect.college, providerSchool: latest.school, season });
    if (latest.season < season) noCurrentLine.push({ ref: prospect.application_prospect_ref, name: prospect.name, school: prospect.college, latestProviderSeason: latest.season });
  }
  record.signals = { policy: "REVIEW_ONLY_NEVER_APPLIED", schoolDiffersFromInventory: transfers, noCurrentSeasonLine: noCurrentLine };
} catch (error) { record.signals = { error: String(error.message).slice(0, 200) }; }
finish(stale.length && !execute ? "PLANNED_NOT_EXECUTED" : "OK", 0);
