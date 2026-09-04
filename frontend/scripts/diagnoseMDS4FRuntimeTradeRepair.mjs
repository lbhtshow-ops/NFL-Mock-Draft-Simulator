import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { evaluateMDSTrade } from "../src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "..");
const draftSource = fs.readFileSync(path.join(frontend, "src/pages/Draft.jsx"), "utf8");
const engineSource = fs.readFileSync(path.join(frontend, "src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js"), "utf8");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); console.log(`PASS ${name}`); passed += 1; }
  catch (error) { console.error(`FAIL ${name}: ${error.message}`); failed += 1; }
}

const chart = { 2025: { 10: 1300, 19: 875, 20: 850, 27: 680 } };
const pick = (number) => ({
  id: `pick-${number}`,
  isFuturePick: false,
  draft_pick: { id: number, round: 1, pick_number: number },
});
const CAR = { name: "Carolina Panthers", abbreviation: "CAR" };
const SF = { name: "San Francisco 49ers", abbreviation: "SF" };

check("active current picks use canonical physical-slot identity", () => {
  assert.match(draftSource, /activePhysicalPickIdentities/);
  assert.match(draftSource, /getCurrentPhysicalPickIdentity/);
});
check("reference current picks exclude already-active physical slots", () => {
  assert.match(
    draftSource,
    /!activePhysicalPickIdentities\.has\(getCurrentPhysicalPickIdentity\(pick\)\)/
  );
});
check("trade inventory deduplicates by physical pick identity", () => {
  assert.match(draftSource, /getTradeAssetIdentity/);
  assert.match(draftSource, /current-slot:/);
  const physicalIndex = draftSource.indexOf("const physicalIdentity = getCurrentPhysicalPickIdentity(asset)");
  const idIndex = draftSource.indexOf("return `current-id:${String(asset.draft_pick.id)}`", physicalIndex);
  assert.ok(physicalIndex >= 0);
  assert.ok(idIndex > physicalIndex);
});
check("live Trade Center marks proposals as USER initiated", () => {
  assert.match(draftSource, /proposalInitiator:\s*"USER"/);
});
check("engine supports proposal-direction safeguard", () => {
  assert.match(engineSource, /userInitiatedProposal/);
  assert.match(engineSource, /favorableUserProposalClearsCpuPolicy/);
});
check("recording scenario accepts favorable user proposal", () => {
  const result = evaluateMDSTrade([pick(19)], [pick(27)], chart, {
    userTeam: CAR, cpuTeam: SF, proposalInitiator: "USER",
  });
  assert.equal(result.cpuMovesUp, true);
  assert.ok(result.marketAssessment.cpuEdgePercent > 0);
  assert.equal(result.acceptedByCpu, true);
  assert.equal(result.decision, "ACCEPT");
});
check("same CPU underpay remains rejected when CPU initiated", () => {
  const result = evaluateMDSTrade([pick(19)], [pick(27)], chart, {
    userTeam: CAR, cpuTeam: SF, proposalInitiator: "CPU",
  });
  assert.equal(result.cpuMovesUp, true);
  assert.equal(result.acceptedByCpu, false);
  assert.equal(result.decision, "REJECT");
});
check("user underpay for better pick remains rejected", () => {
  const result = evaluateMDSTrade([pick(27)], [pick(19)], chart, {
    userTeam: CAR, cpuTeam: SF, proposalInitiator: "USER",
  });
  assert.ok(result.marketAssessment.cpuEdgePercent < 0);
  assert.equal(result.acceptedByCpu, false);
  assert.equal(result.decision, "REJECT");
});
check("legacy no-context CPU underpay protection remains", () => {
  const result = evaluateMDSTrade([pick(10)], [pick(20)], chart);
  assert.equal(result.cpuMovesUp, true);
  assert.equal(result.acceptedByCpu, false);
});

console.log(`\nMDS-4F Runtime Trade Repair diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed > 0) process.exit(1);
console.log("MDS_4F_RUNTIME_TRADE_REPAIR_READY");
