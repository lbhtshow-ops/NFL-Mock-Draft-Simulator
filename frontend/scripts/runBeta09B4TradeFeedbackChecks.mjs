// BETA-09B4: Trade Center feedback. "Rejected" wording, a visible rejection notice, and
// single-tap submission. Static contract checks plus the label function (exit 1 on failure).
// Run from frontend/: node scripts/runBeta09B4TradeFeedbackChecks.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "..", "src");
const draft = readFileSync(path.join(src, "pages", "Draft.jsx"), "utf8");
const { tradeValueVerdict, expectedResponse } = await import(pathToFileURL(path.join(src, "components", "draftOperations", "tradePresentation.js")).href);
let failures = 0;
const check = (ok, label) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures += 1; };

// 1. Wording: a declined offer reads "Rejected"; accepted offers keep their value label.
check(tradeValueVerdict({ acceptedByCpu: false, marketAssessment: { cpuEdgePercent: -90 } }, "49ers") === "Rejected", "declined lowball offer reads 'Rejected' (not 'Favorable for You')");
check(tradeValueVerdict({ acceptedByCpu: false, marketAssessment: { cpuEdgePercent: 40 } }, "49ers") === "Rejected", "any declined offer reads 'Rejected'");
check(tradeValueVerdict({ acceptedByCpu: true, marketAssessment: { cpuEdgePercent: 1 } }, "49ers") === "Fair Trade", "accepted, even offer still reads 'Fair Trade'");
check(tradeValueVerdict({ acceptedByCpu: true, marketAssessment: { cpuEdgePercent: 20 } }, "49ers") === "Favorable for 49ers", "accepted offer keeps 'Favorable for {partner}'");
check(tradeValueVerdict(null, "49ers") === null, "no evaluation yet: 'Build your offer' placeholder kept");
check(expectedResponse({ acceptedByCpu: false }, "49ers") === "49ers would likely decline", "Expected Response wording unchanged");

// 2. The rejection notice is raised and rendered above the Trade Center.
check(/title: "Trade rejected",\s*message: `The \$\{executionTradePartner\.name\} rejected your offer\./.test(draft), "declined submit raises a 'Trade rejected' notice naming the partner");
check(/tradeNotice \? createPortal\(/.test(draft) && /document\.body\s*\) : null\}/.test(draft), "trade notice is portaled to document.body");
const overlayZ = 2147483000;
const toastZ = Number((draft.match(/aria-live="polite" style=\{\{ zIndex: (\d+) \}\}/) || [])[1]);
check(toastZ > overlayZ, `trade notice z-index (${toastZ}) is above the Trade Center overlay (${overlayZ})`);
check(/import \{ createPortal \} from "react-dom";/.test(draft), "createPortal imported");

// 3. Single-tap submission.
const wrapper = draft.slice(draft.indexOf("const submitTrade = async"), draft.indexOf("const submitTradeNow = async"));
check(wrapper.length > 0, "submitTrade wrapper precedes submitTradeNow");
check(/if \(autonomousProposal\?\.seller && autonomousProposal\?\.buyer\) \{\s*return submitTradeNow\(autonomousProposal\);/.test(wrapper), "autonomous CPU-to-CPU trades pass straight through (unchanged)");
check(/if \(userTradeSubmitRef\.current\) return;\s*userTradeSubmitRef\.current = true;/.test(wrapper), "repeat taps while an offer is processed are ignored (one request)");
check(/finally \{\s*userTradeSubmitRef\.current = false;/.test(wrapper), "submission lock always released");
check(/!draftRecoveryRequiredRef\.current && userTradeBlocked\(\)/.test(wrapper), "a draft needing recovery is never waited on (existing refusal kept)");
check(/const deadline = Date\.now\(\) \+ 15000;/.test(wrapper) && /while \(userTradeBlocked\(\) && Date\.now\(\) < deadline\)/.test(wrapper), "wait for an in-flight operation is bounded (15 s)");
check(/\(submitTradeNowRef\.current \|\| submitTradeNow\)\(null\)/.test(wrapper), "after waiting, the latest submit closure re-validates with fresh state");
check(/submitTradeNowRef\.current = submitTradeNow;/.test(draft), "latest submit closure published every render");
const blocked = draft.slice(draft.indexOf("const userTradeBlocked"), draft.indexOf("const submitTrade = async"));
for (const ref of ["draftRecoveryRef", "manualSelectionRef", "tradeExecutionRef", "autoPickInProgressRef.current.active"]) check(blocked.includes(ref), `wait covers ${ref}`);
check(/onSubmit=\{submitTrade\}/.test(draft) && /onAcceptIncomingOffer=\{\(\) => submitTrade\(\)\}/.test(draft), "Submit and Accept both use the single-tap path");
check(/const outcome = await submitTrade\(autonomousProposal\);/.test(draft), "CPU-to-CPU caller unchanged");

// 4. Trade decision itself is untouched: the accept test still gates persistence.
check(/if \(!freshEvaluation\.acceptedByCpu\) \{/.test(draft), "acceptance decision still gates the save");

console.log(failures ? `RESULT: FAIL (${failures})` : "RESULT: PASS");
process.exit(failures ? 1 : 0);
