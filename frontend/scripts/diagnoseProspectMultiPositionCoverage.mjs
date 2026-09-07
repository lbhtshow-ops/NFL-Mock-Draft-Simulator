import { runProspectMultiPositionCoverageDiagnostics } from "../src/engines/diagnostics/ProspectMultiPositionCoverageDiagnostics.js";
const result = runProspectMultiPositionCoverageDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
