import { runReal2027CohortValidationClosureDiagnostics } from "../src/engines/diagnostics/Real2027CohortValidationClosureDiagnostics.js";
const result = runReal2027CohortValidationClosureDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
