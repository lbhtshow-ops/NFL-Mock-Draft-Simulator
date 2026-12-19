// V25.7 grader file check (docs/v257/V25_7_FINAL_DESIGN.md section 3.1, item 4).
// Stored grades and waiting jobs name their grader file by SHA-256, so a grader file is never edited or deleted.
// - Every file in backend/evaluator/bundles is named evaluator-<model>-<first 12 of its SHA-256>.mjs.gz and its
//   uncompressed contents match that name.
// - backend/evaluator/current.json names an existing file and that file's full SHA-256.
// - With --base <git ref>: compared with that ref, files may only be added; any edit, deletion or rename fails.
// Usage (from frontend/): node scripts/v257/checkGraderFiles.mjs [--base origin/main]
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BUNDLES = path.join(repo, "backend", "evaluator", "bundles");
const problems = [];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const contents = new Map();
for (const name of readdirSync(BUNDLES)) {
  const match = /^evaluator-([0-9]+\.[0-9]+\.[0-9]+(?:-[A-Z]+)?)-([0-9a-f]{12})\.mjs\.gz$/.exec(name);
  if (!match) { problems.push(`${name}: not a grader file name`); continue; }
  let digest;
  try { digest = sha(gunzipSync(readFileSync(path.join(BUNDLES, name)))); } catch { problems.push(`${name}: not readable`); continue; }
  contents.set(name, digest);
  if (!digest.startsWith(match[2])) problems.push(`${name}: contents do not match its name (${digest.slice(0, 12)})`);
}
const current = JSON.parse(readFileSync(path.join(repo, "backend", "evaluator", "current.json"), "utf8"));
if (!contents.has(current.file)) problems.push(`current.json names ${current.file}, which is missing`);
else if (contents.get(current.file) !== current.sha256) problems.push(`current.json SHA-256 does not match ${current.file}`);

const baseIndex = process.argv.indexOf("--base");
if (baseIndex > 0) {
  const base = process.argv[baseIndex + 1];
  if (!/^[\w./-]+$/.test(base || "")) { console.error("Invalid --base"); process.exit(2); }
  const diff = spawnSync("git", ["diff", "--name-status", "--no-renames", `${base}...HEAD`, "--", "backend/evaluator/bundles"], { cwd: repo, encoding: "utf8" });
  if (diff.status !== 0) { console.error(diff.stderr); process.exit(2); }
  for (const line of diff.stdout.split("\n").filter(Boolean)) {
    const [status, file] = line.split("\t");
    if (status !== "A") problems.push(`${file}: ${status === "D" ? "deleted" : "edited"}; grader files are never edited or deleted`);
  }
  const working = spawnSync("git", ["status", "--porcelain", "--", "backend/evaluator/bundles"], { cwd: repo, encoding: "utf8" });
  for (const line of working.stdout.split("\n").filter(Boolean)) {
    if (!line.startsWith("??") && !line.startsWith("A ")) problems.push(`${line.slice(3)}: changed in the working tree`);
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`FAIL ${problem}`);
  process.exit(1);
}
console.log(`Grader files: ${contents.size} file(s) match their names; current.json points at ${current.file}${baseIndex > 0 ? "; nothing edited or deleted" : ""}.`);
