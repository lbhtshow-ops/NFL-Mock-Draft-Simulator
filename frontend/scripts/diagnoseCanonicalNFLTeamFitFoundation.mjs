import { runCanonicalNFLTeamFitFoundationDiagnostics } from "../src/engines/diagnostics/CanonicalNFLTeamFitFoundationDiagnostics.js";

const result = runCanonicalNFLTeamFitFoundationDiagnostics();
console.log(JSON.stringify(result, null, 2));
process.exitCode = result.status === "PASS" ? 0 : 1;
