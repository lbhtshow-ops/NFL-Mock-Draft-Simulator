import diagnostics from "../src/engines/diagnostics/UniversalPlayerEvaluationArchitectureDiagnostics.js";
console.log(JSON.stringify(diagnostics, null, 2));
if (diagnostics.status !== "PASS") process.exitCode = 1;
