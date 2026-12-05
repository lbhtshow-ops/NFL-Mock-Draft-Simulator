// LBHT MDS BETA-13: resumable CFBD bulk-plan driver (durable copy of the V39 acquisition driver).
//
// Runs runP34CFBDAcquisition.mjs repeatedly over a plan of year-wide requests, marking each request FETCHED or
// CACHED in the plan between runs, so an interrupted acquisition resumes where it stopped. Cached URLs are
// reused without spending quota. The runner enforces the shared quota ledger, the execution flag and the key.
//
// Plans hold endpoints and query parameters only (no credentials, no provider data). Reference plans live in
// frontend/data/cfbd-plans/; the working copy that records progress belongs in the private root
// %LOCALAPPDATA%\LBHT\ProspectAcquisition\CFBD\plans\.
//
// Usage (from frontend/, PowerShell; the key is loaded into this process only and never printed):
//   $env:CFBD_API_KEY=[Environment]::GetEnvironmentVariable('CFBD_API_KEY','User'); $env:LBHT_CFBD_EXECUTION_AUTHORIZED='YES'
//   node scripts/runBeta13CFBDPlanDriver.mjs <plan.json> [maxRuns=30]
// Without --execute rights (flag or key missing) the runner refuses; use the runner's dry-run to inspect a plan.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [planFile, maxRuns = "30"] = process.argv.slice(2);
if (!planFile || !existsSync(planFile)) { console.error("usage: runBeta13CFBDPlanDriver.mjs <plan.json> [maxRuns]"); process.exit(1); }
if (!process.env.LOCALAPPDATA) { console.error("LOCALAPPDATA is required"); process.exit(1); }
const runsDir = path.join(process.env.LOCALAPPDATA, "LBHT", "ProspectAcquisition", "runs");
mkdirSync(runsDir, { recursive: true });
const saveAtomic = (file, value) => { const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(value, null, 2)); renameSync(tmp, file); };

for (let run = 1; run <= Number(maxRuns); run += 1) {
  const plan = JSON.parse(readFileSync(planFile, "utf8"));
  const pending = (plan.bulkRequests || []).filter((r) => r.state === "REQUEST_PENDING");
  if (!pending.length) { console.log("ALL_DONE"); break; }
  const out = path.join(runsDir, `cfbd-plan-run-${Date.now()}.json`);
  try {
    execFileSync(process.execPath, ["scripts/runP34CFBDAcquisition.mjs", "--plan", path.resolve(planFile), "--output", out, "--request-limit", "20", "--execute"], { cwd: root, stdio: ["ignore", "ignore", "pipe"], maxBuffer: 1 << 26 });
  } catch (error) {
    const line = String(error.stderr || error.message).split("\n").map((l) => l.trim()).find((l) => /^[A-Za-z]*Error:/.test(l)) || "unknown";
    console.log("RUN_FAILED", line); process.exit(1);
  }
  const report = JSON.parse(readFileSync(out, "utf8"));
  const done = new Map(report.responses.map((r) => [r.cacheKey, r]));
  for (const r of plan.bulkRequests) if (done.has(r.cacheKey)) { r.state = done.get(r.cacheKey).state === "FETCHED" ? "FETCHED" : "CACHED"; r.records = done.get(r.cacheKey).records ?? null; }
  saveAtomic(planFile, plan);
  console.log(`run ${run}: ${report.responses.map((r) => `${r.cacheKey}=${r.state}${r.records != null ? `(${r.records})` : ""}`).join(" ")}`);
}
