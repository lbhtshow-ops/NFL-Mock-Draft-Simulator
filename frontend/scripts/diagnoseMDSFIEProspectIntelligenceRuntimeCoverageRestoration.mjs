import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
let passed = 0;
let failed = 0;

function check(ok, label) {
  if (ok) {
    console.log(`PASS ${label}`);
    passed += 1;
  } else {
    console.error(`FAIL ${label}`);
    failed += 1;
  }
}

const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const sports = read("src/data/sportsIntelligence/SportsIntelligenceEngine.js");
const center = read("src/components/draftV3/Intelligence/ProspectIntelligenceCenter.jsx");
const ops = read("src/components/draftOperations/DraftOperationsCenter.jsx");
const registryPath = path.join(root, "src/engines/playerEvaluation/prospectModels/registry/ProspectModelRegistry.js");
const registry = await import(pathToFileURL(registryPath).href);
const positions = registry.listSupportedProspectPositions();

check(sports.includes("getPlayerEvaluationIntelligenceResult"), "Sports Intelligence restores canonical prospect evaluation import");
check(sports.includes("canonicalProspectRuntime"), "Sports Intelligence exposes canonical prospect runtime");
check(sports.includes("canonicalProspectModelResult"), "Sports Intelligence exposes canonical prospect model result");
check(sports.includes("canonicalProspectConnected"), "Sports Intelligence exposes canonical prospect connection state");
check(sports.includes("CANONICAL_FIE_PROSPECT_MODEL_UNAVAILABLE"), "unavailable canonical model remains explicit");
check(sports.includes("value?.data?.evaluation"), "decision display reads governed IntelligenceResult value envelope");
check(center.includes("evaluationSummary?.value?.data"), "Prospect Intelligence Center reads governed IntelligenceResult value envelope");
check(center.includes("canonicalProspectModelResult"), "Prospect Intelligence Center consumes canonical model result");
check(ops.includes('raw === null || raw === undefined || raw === ""'), "Big Board prevents null Intel Grade coercion to zero");
check(!ops.includes("const value = Number(getProspectGrade?.(player));"), "legacy null-to-zero Intel Grade path removed");

const qb = positions.find((entry) => entry.position === "QB");
check(qb?.implemented === true, "QB canonical prospect model remains registered");

for (const entry of positions) {
  const result = registry.evaluateProspectByPosition({
    position: entry.position,
    playerId: `beta-g2-${entry.position.toLowerCase()}`,
  });

  if (entry.implemented) {
    check(result?.validation?.errors?.some((error) => error.code === "MODEL_NOT_REGISTERED") !== true, `${entry.position} registry state is implemented and does not report MODEL_NOT_REGISTERED`);
  } else {
    check(result?.available === false, `${entry.position} unregistered model remains unavailable`);
    check(result?.overallGrade === null, `${entry.position} unregistered model does not invent grade`);
    check(result?.confidence === 0, `${entry.position} unregistered model confidence remains zero`);
    check(result?.validation?.errors?.some((error) => error.code === "MODEL_NOT_REGISTERED") === true, `${entry.position} unregistered model reports MODEL_NOT_REGISTERED`);
  }
}

check(sports.includes("coverageContract"), "War Room coverage contract preserved");
check(sports.includes("resolveSportsCanonicalNFLTeamIntelligence"), "canonical NFL team resolver preserved");
check(sports.includes("resolveSportsFIEApplicationContext"), "FIE application-context resolver preserved");
check(sports.includes("resolveSportsDraftWire"), "Draft Wire resolver preserved");
check(sports.includes("resolveSportsDraftDecision"), "CPU draft decision resolver preserved");
check(!sports.toLowerCase().includes("pickem") && !center.toLowerCase().includes("pickem"), "Pick'em logic not imported into MDS prospect consumers");

console.log(`\nMDS/FIE Prospect Intelligence Runtime Coverage Restoration diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed) process.exit(1);
console.log("MDS_FIE_PROSPECT_INTELLIGENCE_RUNTIME_COVERAGE_RESTORED_READY");
