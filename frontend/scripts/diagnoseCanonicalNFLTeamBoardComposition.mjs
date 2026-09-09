import { runCanonicalNFLTeamBoardCompositionDiagnostics } from "../src/engines/diagnostics/CanonicalNFLTeamBoardCompositionDiagnostics.js";

const result = runCanonicalNFLTeamBoardCompositionDiagnostics();
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
