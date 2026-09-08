import {
  runCanonicalNFLCoachIntelligenceDiagnostics,
} from "../src/engines/diagnostics/CanonicalNFLCoachIntelligenceDiagnostics.js";

const result = runCanonicalNFLCoachIntelligenceDiagnostics();

console.log(JSON.stringify(result, null, 2));

if (result.failed > 0) {
  process.exitCode = 1;
}
