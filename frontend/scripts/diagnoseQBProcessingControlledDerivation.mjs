import { runQBProcessingControlledDerivationDiagnostics } from "../src/engines/diagnostics/QBProcessingControlledDerivationDiagnostics.js";

const report = runQBProcessingControlledDerivationDiagnostics();
console.log(JSON.stringify(report, null, 2));
if (report.status !== "PASS") process.exitCode = 1;
