import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";

// V25.7: build the server grader file the backend loads (docs/v257/V25_7_FINAL_DESIGN.md sections 3 and 3.1).
// 1. Check the team-needs table equals the browser for all 32 teams.
// 2. Bundle engines/draftEvaluation/server/ServerEvaluatorEntry.js into one self-contained ES module.
// 3. Run the golden test on that exact file (32 full drafts graded byte for byte like the browser).
// 4. Write backend/evaluator/bundles/evaluator-<model>-<sha12>.mjs.gz (never overwriting a different file) and point
//    backend/evaluator/current.json at it. A failed check writes nothing.
// Usage (from frontend/): node scripts/v257/buildServerEvaluator.mjs
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const repo = path.join(root, "..");
const node = process.execPath;
const run = (args) => { const r = spawnSync(node, args, { cwd: root, encoding: "utf8" }); process.stdout.write(r.stdout || ""); process.stderr.write(r.stderr || ""); return r.status === 0; };
if (!run(["scripts/v257/buildGradingTeamNeeds.mjs", "--check"])) { console.error("Team-needs table check failed; nothing written."); process.exit(1); }

const esbuild = await import(pathToFileURL(path.join(root, "node_modules", "esbuild", "lib", "main.js")).href);
const built = await esbuild.build({
  entryPoints: [path.join(root, "src", "engines", "draftEvaluation", "server", "ServerEvaluatorEntry.js")],
  bundle: true, platform: "neutral", format: "esm", minify: true, write: false, mainFields: ["module", "main"],
  loader: { ".json": "json" }, logLevel: "warning", legalComments: "none",
});
const code = Buffer.from(built.outputFiles[0].contents);
const sha = createHash("sha256").update(code).digest("hex");
const temp = path.join(os.tmpdir(), `lbht-evaluator-${sha}.mjs`);
writeFileSync(temp, code);
const probe = await import(pathToFileURL(temp).href);
const model = String(probe.SERVER_EVALUATOR_MODEL || "").replace(/^LBHT-DRAFT-EVALUATION-/, "");
if (!/^[0-9]+\.[0-9]+\.[0-9]+(-[A-Z]+)?$/.test(model) || typeof probe.gradeRecord !== "function") { console.error("Bundle exports are incomplete; nothing written."); process.exit(1); }
if (!run(["scripts/v257/runServerEvaluatorGolden.mjs", temp])) { console.error("Golden test failed; nothing written."); process.exit(1); }

const dir = path.join(repo, "backend", "evaluator", "bundles");
mkdirSync(dir, { recursive: true });
const name = `evaluator-${model}-${sha.slice(0, 12)}.mjs.gz`;
const target = path.join(dir, name);
const gz = gzipSync(code, { level: 9 });
if (existsSync(target)) {
  const { gunzipSync } = await import("node:zlib");
  const existing = createHash("sha256").update(gunzipSync(readFileSync(target))).digest("hex");
  if (existing !== sha) { console.error(`${name} exists with different contents; bundle files are never edited.`); process.exit(1); }
} else {
  writeFileSync(target, gz);
}
const teamNeeds = JSON.parse(readFileSync(path.join(root, "src", "engines", "draftEvaluation", "generated", "GradingTeamNeeds22.json"), "utf8"));
const current = {
  contract: "LBHT_SERVER_EVALUATOR_CURRENT_1",
  model: probe.SERVER_EVALUATOR_MODEL,
  file: name,
  sha256: sha,
  bytes: code.length,
  gzipBytes: gz.length,
  teamNeedsSha256: createHash("sha256").update(JSON.stringify(teamNeeds.teams)).digest("hex"),
};
writeFileSync(path.join(repo, "backend", "evaluator", "current.json"), JSON.stringify(current, null, 2) + "\n");
console.log(`Server evaluator ${name}: ${code.length} bytes (${gz.length} compressed); current.json updated.`);
