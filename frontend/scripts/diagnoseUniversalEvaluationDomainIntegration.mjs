import { runUniversalEvaluationDomainIntegrationDiagnostics } from "../src/engines/diagnostics/UniversalEvaluationDomainIntegrationDiagnostics.js";

const result = runUniversalEvaluationDomainIntegrationDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
