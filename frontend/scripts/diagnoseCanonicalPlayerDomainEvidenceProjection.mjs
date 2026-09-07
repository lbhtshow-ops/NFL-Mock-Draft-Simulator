import { runCanonicalPlayerDomainEvidenceProjectionDiagnostics } from "../src/engines/diagnostics/CanonicalPlayerDomainEvidenceProjectionDiagnostics.js";

const result = runCanonicalPlayerDomainEvidenceProjectionDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.failed > 0) process.exitCode = 1;
