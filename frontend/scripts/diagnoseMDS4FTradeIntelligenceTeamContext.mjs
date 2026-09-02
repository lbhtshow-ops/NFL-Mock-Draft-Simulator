import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MDS_TRADE_INTELLIGENCE_VERSION,
  evaluateMDSTrade,
} from "../src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "..");
const draftSource = fs.readFileSync(path.join(frontend, "src/pages/Draft.jsx"), "utf8");
const uiSource = fs.readFileSync(path.join(frontend, "src/components/draftOperations/TradeOperationsCenter.jsx"), "utf8");
const engineSource = fs.readFileSync(path.join(frontend, "src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js"), "utf8");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (error) {
    console.error(`FAIL ${name}: ${error.message}`);
    failed += 1;
  }
}

const chart = { 2025: {} };
for (let i = 1; i <= 260; i += 1) chart[2025][i] = Math.max(1, 1000 - (i - 1) * 8);
const pick = (number, round = 1, future = false) => ({
  id: `${future ? "future" : "pick"}-${number}-${round}`,
  isFuturePick: future,
  draft_pick: { pick_number: number, round },
});

const ravens = { id: 1, name: "Ravens", abbreviation: "BAL" };
const rams = { id: 2, name: "Rams", abbreviation: "LAR" };
const steelers = { id: 3, name: "Steelers", abbreviation: "PIT" };

check("RC2 versioned trade intelligence boundary", () => {
  assert.match(MDS_TRADE_INTELLIGENCE_VERSION, /V1\.[12]-RC1/);
});

check("Draft passes user and CPU team context", () => {
  assert.match(draftSource, /userTeam:\s*tradeTeam/);
  assert.match(draftSource, /cpuTeam:\s*tradePartner/);
});

check("engine remains MDS-owned and FIE-independent", () => {
  assert.doesNotMatch(engineSource, /CanonicalNFL|footballIntelligence|FIEApplication|matchupIntelligence/);
});

check("team profile context is resolved", () => {
  const result = evaluateMDSTrade([pick(24)], [pick(32)], chart, { userTeam: ravens, cpuTeam: rams });
  assert.equal(result.teamContextAssessment.cpu.team, "Rams");
  assert.equal(result.teamContextAssessment.cpu.tradeUpWillingness, 8);
});

check("War Room needs are exposed as context", () => {
  const result = evaluateMDSTrade([pick(24)], [pick(32)], chart, { userTeam: ravens, cpuTeam: rams });
  assert.ok(Array.isArray(result.teamContextAssessment.cpu.needs));
});

check("structured decision contract returned", () => {
  const result = evaluateMDSTrade([pick(24)], [pick(32)], chart, { userTeam: ravens, cpuTeam: rams });
  assert.ok(["ACCEPT", "REJECT"].includes(result.decision));
  assert.ok(result.marketAssessment);
  assert.ok(result.teamContextAssessment);
  assert.ok(result.leverageAssessment);
  assert.ok(Array.isArray(result.reasons));
});

check("trade-down willingness changes CPU threshold", () => {
  const ravensResult = evaluateMDSTrade([pick(28)], [pick(20)], chart, { userTeam: rams, cpuTeam: ravens });
  const steelersResult = evaluateMDSTrade([pick(28)], [pick(20)], chart, { userTeam: rams, cpuTeam: steelers });
  assert.ok(ravensResult.leverageAssessment.requiredCpuEdgePercent < steelersResult.leverageAssessment.requiredCpuEdgePercent);
});

check("aggressive trade-up profile has controlled overpay tolerance", () => {
  const result = evaluateMDSTrade([pick(20)], [pick(24)], chart, { userTeam: ravens, cpuTeam: rams });
  assert.ok(result.leverageAssessment.requiredCpuEdgePercent < 0);
});

check("premium first-round asset adds protection", () => {
  const top10 = evaluateMDSTrade([pick(20)], [pick(8)], chart, { userTeam: rams, cpuTeam: steelers });
  const later = evaluateMDSTrade([pick(40, 2)], [pick(32)], chart, { userTeam: rams, cpuTeam: steelers });
  assert.ok(top10.leverageAssessment.requiredCpuEdgePercent > later.leverageAssessment.requiredCpuEdgePercent);
});

check("future-pick preference participates in policy", () => {
  const future = pick(1, 1, true);
  const ramsResult = evaluateMDSTrade([pick(32)], [future], chart, { userTeam: ravens, cpuTeam: rams });
  const steelersResult = evaluateMDSTrade([pick(32)], [future], chart, { userTeam: ravens, cpuTeam: steelers });
  assert.notEqual(
    ramsResult.leverageAssessment.requiredCpuEdgePercent,
    steelersResult.leverageAssessment.requiredCpuEdgePercent
  );
});

check("Trade Operations presents structured reasons", () => {
  assert.match(uiSource, /evaluation\.reasons/);
  assert.match(uiSource, /Trade Intelligence · Team Context/);
});

check("trade submission still honors acceptedByCpu", () => {
  assert.match(draftSource, /tradeEvaluation\.acceptedByCpu/);
});

console.log(`\nMDS-4F RC2 Team-Context Trade Intelligence diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed) process.exit(1);
console.log("MDS_4F_RC2_TEAM_CONTEXT_TRADE_INTELLIGENCE_READY");
