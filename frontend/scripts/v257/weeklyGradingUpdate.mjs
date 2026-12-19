// V25.7 weekly grading data update (docs/v257/V25_7_FINAL_DESIGN.md section 3.1), run by fie-weekly-data-update.yml
// after the week's data refresh.
// 1. Rebuild the team-needs table from the refreshed data (scripts/v257/buildGradingTeamNeeds.mjs).
// 2. Build the server grader and run its checks (scripts/v257/buildServerEvaluator.mjs): team needs equal the browser
//    for all 32 teams, and the golden test grades 32 full drafts byte for byte like the browser. A new grader file is
//    added under backend/evaluator/bundles and current.json points at it; existing files are never edited.
// 3. If anything fails, everything this run changed is put back (team-needs table, current.json, any new grader
//    file), so the pull request publishes no grader and grading keeps using the last good one.
// Prints one Markdown section for the pull request summary. Exit code 0 in all three outcomes (updated, unchanged,
// not updated) so the rest of the week's data still arrives; the section says which.
// Usage (from frontend/): node scripts/v257/weeklyGradingUpdate.mjs [--build-script <file>] [--needs-script <file>]
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const repo = path.join(root, "..");
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const needsScript = arg("--needs-script", "scripts/v257/buildGradingTeamNeeds.mjs");
const buildScript = arg("--build-script", "scripts/v257/buildServerEvaluator.mjs");
const TABLE = path.join(root, "src", "engines", "draftEvaluation", "generated", "GradingTeamNeeds22.json");
const CURRENT = path.join(repo, "backend", "evaluator", "current.json");
const BUNDLES = path.join(repo, "backend", "evaluator", "bundles");

const saved = new Map([TABLE, CURRENT].map((file) => [file, readFileSync(file)]));
const digest = (name) => createHash("sha256").update(readFileSync(path.join(BUNDLES, name))).digest("hex");
const savedBundles = new Map(readdirSync(BUNDLES).map((name) => [name, readFileSync(path.join(BUNDLES, name))]));
const bundlesBefore = new Map(readdirSync(BUNDLES).map((name) => [name, digest(name)]));
const before = JSON.parse(saved.get(CURRENT).toString("utf8"));
const log = [];
const run = (script) => {
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8", env: { ...process.env, NODE_OPTIONS: process.env.NODE_OPTIONS || "--max-old-space-size=4096" } });
  log.push(`$ node ${script} (exit ${result.status})`, (result.stdout || "").trim(), (result.stderr || "").trim());
  return result.status === 0;
};
const restore = () => {
  for (const [file, bytes] of saved) writeFileSync(file, bytes);
  for (const name of readdirSync(BUNDLES)) if (!bundlesBefore.has(name)) rmSync(path.join(BUNDLES, name));
  for (const [name, bytes] of savedBundles) writeFileSync(path.join(BUNDLES, name), bytes);
};

let section;
let ok = false;
try {
  ok = run(needsScript) && run(buildScript) && run("scripts/v257/checkGraderFiles.mjs");
} catch (error) {
  log.push(String(error?.stack || error));
}
const after = ok && existsSync(CURRENT) ? JSON.parse(readFileSync(CURRENT, "utf8")) : null;
// Existing grader files must be byte for byte as they were (never edited or deleted).
const changedOld = [...bundlesBefore].some(([name, hash]) => !existsSync(path.join(BUNDLES, name)) || digest(name) !== hash);
if (!ok || !after || changedOld || !existsSync(path.join(BUNDLES, after.file))) {
  restore();
  section = [
    "## Grading data",
    "",
    `Grading data not updated: a grading check failed, so no new grader was published. Grading keeps using \`${before.file}\`.`,
    "",
    "<details><summary>Check output</summary>",
    "",
    "```",
    log.filter(Boolean).join("\n").slice(-6000),
    "```",
    "</details>",
  ].join("\n");
  console.error("::warning::Grading data not updated: a grading check failed; the last good grader stays in use.");
} else if (after.file === before.file) {
  section = `## Grading data\n\nGrading data unchanged: this week's data gives the same grader (\`${after.file}\`).`;
} else {
  section = [
    "## Grading data",
    "",
    `Grading data updated: new grader \`${after.file}\`, built from this pull request's data on ${new Date().toISOString().slice(0, 10)}. `
      + `Team needs ${after.teamNeedsSha256 === before.teamNeedsSha256 ? "unchanged" : "changed"}. Previous grader: \`${before.file}\`.`,
    "",
    "Checks passed: team needs match the browser for all 32 teams; 32 full drafts graded identically to the browser.",
    "Drafts completed before this update keep the grader they were captured with; no stored grade changes.",
  ].join("\n");
}
console.log(section);
