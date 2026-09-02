import fs from "node:fs";
import { evaluateMDSTrade, getMDSTradePickValue, MDS_TRADE_INTELLIGENCE_VERSION } from "../src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js";

let passed = 0; let failed = 0;
function check(name, condition) { if (condition) { console.log(`PASS ${name}`); passed += 1; } else { console.error(`FAIL ${name}`); failed += 1; } }
const chart = { 2025: { 1:3000, 10:1300, 20:850, 30:620, 40:500, 72:230, 112:70, 152:30.6, 190:15.4, 225:2, 255:1 } };
const pick=(n, round=1, future=false)=>({ id:`${future?'f':'p'}-${n}-${round}`, isFuturePick:future, draft_pick:{pick_number:n,round} });
check("versioned MDS trade boundary", MDS_TRADE_INTELLIGENCE_VERSION.startsWith("MDS-TRADE-INTELLIGENCE-V1"));
check("current pick value preserved", getMDSTradePickValue(pick(10), chart) === 1300);
check("future round-two discount mapping preserved", getMDSTradePickValue(pick(null,2,true), chart) === 230);
let r=evaluateMDSTrade([pick(10)],[pick(10)],chart); check("equal market value remains fair", r.verdict === "Fair" && r.acceptedByCpu === true);
r=evaluateMDSTrade([pick(20)],[pick(10)],chart); check("underpay to move up remains rejected", r.verdict === "Rejected" && !r.acceptedByCpu);
r=evaluateMDSTrade([pick(10)],[pick(20)],chart); check("CPU underpay to move up remains rejected", r.verdict === "Rejected" && !r.acceptedByCpu);
const draft=fs.readFileSync(new URL("../src/pages/Draft.jsx", import.meta.url),"utf8");
check("Draft imports MDS Trade Intelligence", draft.includes('evaluateMDSTrade } from "../engines/tradeIntelligence/MDSTradeIntelligenceEngine.js"'));
check("Draft delegates evaluation to engine", draft.includes("evaluateMDSTrade(") && draft.includes("team1Picks") && draft.includes("team2Picks") && draft.includes("tradeValueChart"));
check("legacy inline evaluateTrade removed", !draft.includes("const evaluateTrade ="));
check("trade submission still honors acceptedByCpu", draft.includes("if (!tradeEvaluation.acceptedByCpu)"));
check("RC1 does not import canonical FIE into trade engine", !fs.readFileSync(new URL("../src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js", import.meta.url),"utf8").includes("CanonicalNFL"));
console.log(`\nMDS-4F RC1 Trade Intelligence Extraction diagnostics: ${passed}/${passed+failed} passed; ${failed} failed.`);
if (failed) process.exit(1);
console.log("MDS_4F_RC1_TRADE_INTELLIGENCE_EXTRACTION_READY");
