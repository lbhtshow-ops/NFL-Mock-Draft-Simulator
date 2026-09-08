import {
  runCanonicalNFLExecutiveIntelligenceDiagnostics,
} from "../src/engines/diagnostics/CanonicalNFLExecutiveIntelligenceDiagnostics.js";

const result = runCanonicalNFLExecutiveIntelligenceDiagnostics();

console.log(JSON.stringify(result, null, 2));

if (result.failed > 0) {
  process.exitCode = 1;
}
