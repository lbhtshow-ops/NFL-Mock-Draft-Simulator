import {
  runCanonicalNFLRegimeAttributionDiagnostics,
} from "../src/engines/diagnostics/CanonicalNFLRegimeAttributionDiagnostics.js";

const result = runCanonicalNFLRegimeAttributionDiagnostics();

console.log(JSON.stringify(result, null, 2));

if (result.failed > 0) {
  process.exitCode = 1;
}
