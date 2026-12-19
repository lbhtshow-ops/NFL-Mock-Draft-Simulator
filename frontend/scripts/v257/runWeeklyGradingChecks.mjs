// V25.7 weekly grading update checks (docs/v257/V25_7_FINAL_DESIGN.md section 9, test 12).
// - The real weekly step on unchanged data reports "unchanged" and leaves no change behind.
// - A build that fails after writing a grader file, editing current.json, the team-needs table and an old grader
//   file publishes nothing: every one of those is put back.
// - A build that adds a valid new grader file is reported as an update and passes the grader file check.
// - The grader file check rejects an edited, deleted or misnamed grader file and a wrong current.json.
// Every file this script touches is restored before it exits.
// Usage (from frontend/): node scripts/v257/runWeeklyGradingChecks.mjs
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const repo = path.join(root, "..");
const BUNDLES = path.join(repo, "backend", "evaluator", "bundles");
const CURRENT = path.join(repo, "backend", "evaluator", "current.json");
const TABLE = path.join(root, "src", "engines", "draftEvaluation", "generated", "GradingTeamNeeds22.json");
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` (${detail})` : ""}`); };
const node = (args) => spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
const git = (...args) => spawnSync("git", args, { cwd: repo, encoding: "utf8" }).stdout.trim();
const watched = ["backend/evaluator", "frontend/src/engines/draftEvaluation/generated"];
const clean = () => git("status", "--porcelain", "--", ...watched) === "";

if (!clean()) { console.error("Refusing: backend/evaluator or the team-needs table has uncommitted changes."); process.exit(2); }
const saved = new Map([CURRENT, TABLE, ...readdirSync(BUNDLES).map((n) => path.join(BUNDLES, n))].map((f) => [f, readFileSync(f)]));
const restoreAll = () => {
  for (const name of readdirSync(BUNDLES)) if (!saved.has(path.join(BUNDLES, name))) rmSync(path.join(BUNDLES, name));
  for (const [file, bytes] of saved) writeFileSync(file, bytes);
};
const current = JSON.parse(saved.get(CURRENT).toString("utf8"));
const oldName = current.file;
const oldCode = gunzipSync(saved.get(path.join(BUNDLES, oldName)));
const temp = mkdtempSync(path.join(os.tmpdir(), "lbht-weekly-"));
const passScript = path.join(temp, "pass.mjs");
writeFileSync(passScript, "process.exit(0);\n");

try {
  // 1. The real step on this week's (unchanged) data.
  let out = node(["scripts/v257/weeklyGradingUpdate.mjs"]);
  check("real weekly step on unchanged data: reported unchanged", out.status === 0 && out.stdout.includes("Grading data unchanged"), out.stdout + out.stderr);
  check("real weekly step on unchanged data: nothing changed", clean(), git("status", "--porcelain", "--", ...watched));

  // 2. A build that fails after changing everything it could.
  const failing = path.join(temp, "fail.mjs");
  writeFileSync(failing, `import { writeFileSync, appendFileSync } from "node:fs";
writeFileSync(${JSON.stringify(path.join(BUNDLES, "evaluator-2.2.0-aaaaaaaaaaaa.mjs.gz"))}, "partial");
writeFileSync(${JSON.stringify(CURRENT)}, "{}");
appendFileSync(${JSON.stringify(TABLE)}, " ");
writeFileSync(${JSON.stringify(path.join(BUNDLES, oldName))}, "edited");
console.error("golden test failed (forced)");
process.exit(1);
`);
  out = node(["scripts/v257/weeklyGradingUpdate.mjs", "--needs-script", passScript, "--build-script", failing]);
  check("forced failure: reported as not updated, last good grader kept", out.status === 0 && out.stdout.includes(`Grading data not updated`) && out.stdout.includes(oldName), out.stdout);
  check("forced failure: the check output is included for the owner", out.stdout.includes("golden test failed (forced)"));
  check("forced failure: no grader published and every change put back", clean(), git("status", "--porcelain", "--", ...watched));

  // 3. A build that adds a valid new grader file.
  const newCode = Buffer.concat([oldCode, Buffer.from("\n// weekly check\n")]);
  const newSha = createHash("sha256").update(newCode).digest("hex");
  const newName = `evaluator-2.2.0-${newSha.slice(0, 12)}.mjs.gz`;
  const adding = path.join(temp, "add.mjs");
  writeFileSync(adding, `import { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(path.join(BUNDLES, newName))}, Buffer.from(${JSON.stringify(gzipSync(newCode).toString("base64"))}, "base64"));
writeFileSync(${JSON.stringify(CURRENT)}, ${JSON.stringify(JSON.stringify({ ...current, file: newName, sha256: newSha }, null, 2) + "\n")});
`);
  out = node(["scripts/v257/weeklyGradingUpdate.mjs", "--needs-script", passScript, "--build-script", adding]);
  check("new grader: reported as an update naming old and new files", out.stdout.includes("Grading data updated") && out.stdout.includes(newName) && out.stdout.includes(oldName), out.stdout + out.stderr);
  const status = git("status", "--porcelain", "--", ...watched).split("\n").filter(Boolean).map((l) => l.trim()).sort();
  check("new grader: only current.json changed and one file added", status.length === 2 && status.some((l) => l.endsWith("current.json")) && status.some((l) => l.startsWith("??") && l.includes(newName)), status.join(", "));
  out = node(["scripts/v257/checkGraderFiles.mjs", "--base", "HEAD"]);
  check("grader file check accepts an added file", out.status === 0, out.stderr);
  restoreAll();

  // 4. The grader file check.
  out = node(["scripts/v257/checkGraderFiles.mjs", "--base", "HEAD"]);
  check("grader file check passes on the committed files", out.status === 0, out.stderr);
  writeFileSync(path.join(BUNDLES, oldName), gzipSync(Buffer.concat([oldCode, Buffer.from(" ")])));
  out = node(["scripts/v257/checkGraderFiles.mjs", "--base", "HEAD"]);
  check("grader file check rejects an edited file", out.status === 1 && /contents do not match|changed in the working tree/.test(out.stderr), out.stderr);
  restoreAll();
  rmSync(path.join(BUNDLES, oldName));
  out = node(["scripts/v257/checkGraderFiles.mjs", "--base", "HEAD"]);
  check("grader file check rejects a deleted file", out.status === 1 && /missing|changed in the working tree/.test(out.stderr), out.stderr);
  restoreAll();
  writeFileSync(path.join(BUNDLES, "evaluator-2.2.0-bbbbbbbbbbbb.mjs.gz"), saved.get(path.join(BUNDLES, oldName)));
  out = node(["scripts/v257/checkGraderFiles.mjs"]);
  check("grader file check rejects a file whose name does not match its contents", out.status === 1 && out.stderr.includes("do not match its name"), out.stderr);
  restoreAll();
  writeFileSync(CURRENT, JSON.stringify({ ...current, sha256: "0".repeat(64) }));
  out = node(["scripts/v257/checkGraderFiles.mjs"]);
  check("grader file check rejects a wrong current.json", out.status === 1 && out.stderr.includes("current.json SHA-256"), out.stderr);
} finally {
  restoreAll();
  rmSync(temp, { recursive: true, force: true });
}
check("every file this check touched is back as committed", clean(), git("status", "--porcelain", "--", ...watched));
const passed = results.filter(Boolean).length;
console.log(`V25.7 weekly grading checks: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
