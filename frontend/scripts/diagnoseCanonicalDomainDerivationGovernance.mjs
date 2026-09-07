import { runCanonicalDomainDerivationGovernanceDiagnostics } from "../src/engines/diagnostics/CanonicalDomainDerivationGovernanceDiagnostics.js";
const result = runCanonicalDomainDerivationGovernanceDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
