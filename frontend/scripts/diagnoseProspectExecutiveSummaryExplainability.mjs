import { runProspectExecutiveSummaryExplainabilityDiagnostics } from "../src/engines/diagnostics/ProspectExecutiveSummaryExplainabilityDiagnostics.js";
const result = runProspectExecutiveSummaryExplainabilityDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
