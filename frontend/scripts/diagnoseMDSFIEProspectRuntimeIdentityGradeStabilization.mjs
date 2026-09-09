import fs from "node:fs";
import path from "node:path";
import {
  evaluateCanonicalProspect,
} from "../src/engines/playerEvaluation/prospect/CanonicalProspectEvaluationService.js";
import {
  listSupportedProspectPositions,
} from "../src/engines/playerEvaluation/prospectModels/registry/ProspectModelRegistry.js";

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

const positions = listSupportedProspectPositions();
const implementedPosition = positions.find((entry) => entry.position === "EDGE" && entry.implemented)?.position
  || positions.find((entry) => entry.implemented)?.position
  || "QB";
const unimplementedPosition = positions.find((entry) => !entry.implemented)?.position || null;

const numeric = evaluateCanonicalProspect({
  player: {
    id: 37,
    name: `Runtime ${implementedPosition}`,
    position: implementedPosition,
  },
  playerContext: {
    position: implementedPosition,
    evaluationPath: "PROSPECT",
    competition: { level: "COLLEGE" },
    careerStage: "PROSPECT",
  },
});

check("numeric runtime ID reaches canonical prospect service", numeric?.playerId === "37");
check("numeric runtime ID is normalized to string", typeof numeric?.playerId === "string");
check("numeric runtime ID no longer fails MISSING_PLAYER_ID", numeric?.error !== "MISSING_PLAYER_ID");
check("numeric runtime ID reaches position-model registry", Boolean(numeric?.modelResult));
check("implemented position does not report MODEL_NOT_REGISTERED", numeric?.error !== "MODEL_NOT_REGISTERED");

const stringResult = evaluateCanonicalProspect({
  player: {
    id: "runtime-string-37",
    name: `Runtime ${implementedPosition}`,
    position: implementedPosition,
  },
  playerContext: {
    position: implementedPosition,
    evaluationPath: "PROSPECT",
    competition: { level: "COLLEGE" },
    careerStage: "PROSPECT",
  },
});

check("existing string runtime IDs are preserved", stringResult?.playerId === "runtime-string-37");
check("implemented string runtime position does not report MODEL_NOT_REGISTERED", stringResult?.error !== "MODEL_NOT_REGISTERED");

if (unimplementedPosition) {
  const missingModel = evaluateCanonicalProspect({
    player: {
      id: "runtime-unimplemented-37",
      name: `Runtime ${unimplementedPosition}`,
      position: unimplementedPosition,
    },
    playerContext: {
      position: unimplementedPosition,
      evaluationPath: "PROSPECT",
      competition: { level: "COLLEGE" },
      careerStage: "PROSPECT",
    },
  });

  check("unimplemented registry position remains unavailable", missingModel?.available === false);
  check("unimplemented registry position reports MODEL_NOT_REGISTERED", missingModel?.error === "MODEL_NOT_REGISTERED");
  check("unimplemented registry position does not invent grade", missingModel?.modelResult?.overallGrade == null);
  check("unimplemented registry position confidence remains zero", missingModel?.modelResult?.confidence === 0);
}

const missingId = evaluateCanonicalProspect({
  player: {
    name: "No ID Prospect",
    position: implementedPosition,
  },
  playerContext: {
    position: implementedPosition,
    evaluationPath: "PROSPECT",
    competition: { level: "COLLEGE" },
    careerStage: "PROSPECT",
  },
});

check("truly missing ID still reports MISSING_PLAYER_ID", missingId?.error === "MISSING_PLAYER_ID");

const serviceSource = fs.readFileSync(
  path.resolve("src/engines/playerEvaluation/prospect/CanonicalProspectEvaluationService.js"),
  "utf8"
);
const opsSource = fs.readFileSync(
  path.resolve("src/components/draftOperations/DraftOperationsCenter.jsx"),
  "utf8"
);

check("canonical service contains runtime ID normalizer", serviceSource.includes("normalizeEvaluationPlayerId"));
check("canonical service converts finite numeric IDs", serviceSource.includes("return String(value)"));
check("canonical service does not synthesize application prospect ID", !serviceSource.includes("app-prospect:"));
check("Big Board grade checks null before numeric coercion", opsSource.includes('raw === null || raw === undefined || raw === ""'));
check("Big Board unavailable grade returns dashes", opsSource.includes('return "--"'));
check("Big Board still accepts real numeric grades", opsSource.includes("Number(raw)"));

console.log(`\nProspect Runtime Identity + Grade Stabilization diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed) process.exit(1);
console.log("MDS_FIE_PROSPECT_RUNTIME_IDENTITY_GRADE_STABILIZATION_READY");
