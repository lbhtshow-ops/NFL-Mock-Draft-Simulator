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

// LBHT grading model 2.3 calibration (offline). Grades the same classes with live model 2.2 and candidate 2.3 for
// several teams on the real 2027 consensus board. Each scenario is defined by its football premise; acceptance is the
// expected ORDER between scenarios, not target grades. The Ravens-style class is a holdout check, not a tuning target.

// V25.7: team-needs table for server grading. Model 2.2 reads team needs through the War Room engine, which is too
// large to run on the server (10.6 MB, loads a file at runtime). This builds the same need rows for every team once,
// at release time, so the server grader carries a small table. --check compares the committed table with a fresh
// computation and exits 1 on any difference (the golden team-needs test).
// Usage (from frontend/): node scripts/v257/buildGradingTeamNeeds.mjs [--check]
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const { resolveTeamNeedEvidence } = await load("engines/draftEvaluation/TeamNeedEvidence.js");
const { resolveSportsTeamIntelligence } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const teams = JSON.parse(readFileSync(path.join(root, "data", "research-beta10", "reference_teams_2026.json"), "utf8"));
const OUT = path.join(root, "src", "engines", "draftEvaluation", "generated", "GradingTeamNeeds22.json");

const byCode = {};
const nameToCode = {};
for (const team of teams.slice().sort((a, b) => a.name.localeCompare(b.name))) {
  const code = resolveSportsTeamIntelligence(team)?.abbreviation;
  if (!code) throw new Error(`No abbreviation for ${team.name}`);
  nameToCode[team.name] = code;
  byCode[code] = resolveTeamNeedEvidence(team);
}
if (Object.keys(byCode).length !== 32) throw new Error(`Expected 32 teams, got ${Object.keys(byCode).length}`);
const table = { contract: "LBHT_GRADING_TEAM_NEEDS", model: "LBHT-DRAFT-EVALUATION-2.2.0", teamCount: 32, nameToCode, teams: byCode };
const text = JSON.stringify(table, null, 1) + "\n";
if (process.argv.includes("--check")) {
  const committed = readFileSync(OUT, "utf8").replace(/\r\n/g, "\n");
  if (committed !== text) { console.error("Grading team-needs table differs from the browser's team needs. Rebuild it."); process.exit(1); }
  console.log("Grading team-needs table matches the browser for all 32 teams.");
} else {
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT} (${Object.keys(byCode).length} teams, ${text.length} bytes)`);
}
