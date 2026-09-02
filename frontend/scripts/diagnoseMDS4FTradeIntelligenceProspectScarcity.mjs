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
const draft = fs.readFileSync(path.join(frontend, "src/pages/Draft.jsx"), "utf8");
const engine = fs.readFileSync(path.join(frontend, "src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js"), "utf8");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); console.log(`PASS ${name}`); passed += 1; }
  catch (error) { console.error(`FAIL ${name}: ${error.message}`); failed += 1; }
}

const chart = { 2025: {} };
for (let i = 1; i <= 260; i += 1) chart[2025][i] = Math.max(1, 1200 - (i - 1) * 8);
const pick = (number, round = 1) => ({
  id: `pick-${number}`,
  draft_pick: { pick_number: number, round },
});
const rams = { id: 1, name: "Rams", abbreviation: "LAR" };
const ravens = { id: 2, name: "Ravens", abbreviation: "BAL" };

const scarceBoard = [
  { id: "p1", name: "Target Edge", position: "DE", rank: 10, grade: "92.0" },
  { id: "p2", name: "Other Player", position: "WR", rank: 11, grade: "91.5" },
  { id: "p3", name: "Later Edge", position: "DE", rank: 31, grade: "87.0" },
];

const deepBoard = [
  { id: "p1", name: "Target Edge", position: "DE", rank: 10, grade: "92.0" },
  { id: "p2", name: "Comparable Edge", position: "DE", rank: 16, grade: "91.5" },
  { id: "p3", name: "Later Edge", position: "DE", rank: 24, grade: "90.5" },
];

check("RC3 versioned boundary", () => {
  assert.match(MDS_TRADE_INTELLIGENCE_VERSION, /V1\.2-RC1/);
});

check("Draft passes available prospect pool", () => {
  assert.match(draft, /availablePlayers:\s*players/);
});

check("engine remains MDS-owned and does not import canonical FIE", () => {
  assert.doesNotMatch(engine, /CanonicalNFL|FIEApplication|matchupIntelligence/);
});

check("CPU move-up resolves target prospect", () => {
  const result = evaluateMDSTrade([pick(10)], [pick(24)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: scarceBoard,
  });
  assert.equal(result.prospectOpportunityAssessment.available, true);
  assert.equal(result.prospectOpportunityAssessment.targetProspect.name, "Target Edge");
});

check("scarce premium position increases move-up tolerance", () => {
  const scarce = evaluateMDSTrade([pick(10)], [pick(24)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: scarceBoard,
  });
  const deep = evaluateMDSTrade([pick(10)], [pick(24)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: deepBoard,
  });
  assert.ok(
    scarce.prospectOpportunityAssessment.influencePercent >
    deep.prospectOpportunityAssessment.influencePercent
  );
});

check("comparable alternative is surfaced", () => {
  const result = evaluateMDSTrade([pick(10)], [pick(24)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: deepBoard,
  });
  assert.equal(result.prospectOpportunityAssessment.alternativeProspect.name, "Comparable Edge");
  assert.ok(result.reasons.some((reason) => reason.includes("comparable")));
});

check("scarcity assessment exposes bounded evidence", () => {
  const result = evaluateMDSTrade([pick(10)], [pick(24)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: scarceBoard,
  });
  assert.ok(result.prospectOpportunityAssessment.scarcity);
  assert.ok(result.prospectOpportunityAssessment.influencePercent <= 7);
  assert.ok(result.prospectOpportunityAssessment.influencePercent >= -3);
});

check("no CPU move-up produces no scarcity influence", () => {
  const result = evaluateMDSTrade([pick(24)], [pick(10)], chart, {
    userTeam: ravens, cpuTeam: rams, availablePlayers: scarceBoard,
  });
  assert.equal(result.prospectOpportunityAssessment.available, false);
  assert.equal(result.prospectOpportunityAssessment.influencePercent, 0);
});

check("legacy no-context behavior remains isolated", () => {
  const result = evaluateMDSTrade([pick(10)], [pick(24)], chart);
  assert.equal(result.prospectOpportunityAssessment.available, false);
});

check("bilateral market safeguard remains present", () => {
  assert.match(engine, /marketSafeguardSatisfied/);
  assert.match(engine, /legacyMarketTolerancePercent/);
});

console.log(`\nMDS-4F RC3 Prospect Scarcity diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed) process.exit(1);
console.log("MDS_4F_RC3_PROSPECT_SCARCITY_READY");
