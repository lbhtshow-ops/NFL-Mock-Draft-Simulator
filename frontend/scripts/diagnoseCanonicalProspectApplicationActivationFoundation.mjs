#!/usr/bin/env node
import { runCanonicalProspectApplicationActivationFoundationDiagnostics } from "../src/engines/diagnostics/CanonicalProspectApplicationActivationFoundationDiagnostics.js";
const report=runCanonicalProspectApplicationActivationFoundationDiagnostics();
console.log(JSON.stringify(report,null,2));
if(report.failed) process.exitCode=1;
