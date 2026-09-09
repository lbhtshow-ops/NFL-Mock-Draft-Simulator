import { runCanonicalNFLTeamSpecificPlayerValuationDiagnostics } from "../src/engines/diagnostics/CanonicalNFLTeamSpecificPlayerValuationDiagnostics.js";

const result = runCanonicalNFLTeamSpecificPlayerValuationDiagnostics();
console.log(JSON.stringify(result, null, 2));
process.exitCode = result.status === "PASS" ? 0 : 1;
