import { runControlledDomainDerivationExpansionDiagnostics } from "../src/engines/diagnostics/ControlledDomainDerivationExpansionDiagnostics.js";

const result = runControlledDomainDerivationExpansionDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
