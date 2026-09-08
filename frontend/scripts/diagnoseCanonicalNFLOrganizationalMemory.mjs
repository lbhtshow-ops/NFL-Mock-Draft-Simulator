import {
  runCanonicalNFLOrganizationalMemoryDiagnostics,
} from "../src/engines/diagnostics/CanonicalNFLOrganizationalMemoryDiagnostics.js";

const result = runCanonicalNFLOrganizationalMemoryDiagnostics();

console.log(JSON.stringify(result, null, 2));

if (result.failed > 0) {
  process.exitCode = 1;
}
