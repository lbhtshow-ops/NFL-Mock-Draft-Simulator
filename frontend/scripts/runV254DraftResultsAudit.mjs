// SUPERSEDED (V25.5, 2026-12-09): this was the V25.4 gap audit. It asserted that the evaluation engine was insensitive
// to trade direction, future capital and scheme fit (the defects A1-A3 correct), so it now fails by design against
// LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE. Kept unchanged below as the record of the gaps. Use instead:
//   node scripts/runV255GradingCalibration.mjs   (31 calibration and acceptance checks)
//   node scripts/runV254CandidateRegression.mjs  (12 regression checks, updated for 2.1.0)
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateControlledTeamDraft } from "../src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { resolveSchoolLogo } from "../src/data/schools/schoolLogos.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const team = (id, name) => ({ id, name });
const Ravens = team(1, "Ravens");
const Rams = team(2, "Rams");
const Steelers = team(3, "Steelers");
const selection = ({ id, team: selectedTeam, pick, round, rank, position, name = `${position}-${pick}`, school = "Ole Miss" }) => ({
  id, team: selectedTeam, original_team: selectedTeam,
  draft_pick: { pick_number: pick, round },
  player: { id: `p-${id}`, name, position, college: school, rank },
});
const grade = (selectedTeam, picks, transactions = []) => evaluateControlledTeamDraft({
  team: selectedTeam, picks, transactions, getBoardRank: (player) => player.rank,
});
const one = (label, selectedTeam, data) => {
  const result = grade(selectedTeam, [selection({ id: label, team: selectedTeam, ...data })]);
  const item = result.selections[0];
  return { label, score: item.score, grade: item.grade, market: item.market.score, need: item.need.score, roster: item.rosterScore, overall: result.overallScore };
};

const decisions = [
  one("elite-at-slot", Ravens, { pick: 5, round: 1, rank: 5, position: "DE" }),
  one("elite-fall", Ravens, { pick: 20, round: 1, rank: 5, position: "DE" }),
  one("bpa-lesser-need", Ravens, { pick: 10, round: 1, rank: 10, position: "QB" }),
  one("need-reach", Ravens, { pick: 20, round: 1, rank: 60, position: "DE" }),
  one("late-developmental", Ravens, { pick: 200, round: 6, rank: 190, position: "WR" }),
  one("incomplete-intelligence", Ravens, { pick: 20, round: 1, rank: null, position: "DE" }),
  one("premium-position", Ravens, { pick: 25, round: 1, rank: 25, position: "QB" }),
  one("discounted-position", Ravens, { pick: 25, round: 1, rank: 25, position: "RB" }),
];

const classPicks = (selectedTeam, kind, length) => Array.from({ length }, (_, index) => {
  const round = Math.min(7, Math.floor(index / 2) + 1);
  const pick = 8 + index * 32;
  const positions = kind === "strong" ? ["DE", "CB", "OT", "WR", "IOL", "TE", "S"] : kind === "poor" ? ["RB", "RB", "LB", "RB", "K", "P", "RB"] : ["WR", "IOL", "DT", "S", "TE", "LB", "CB"];
  const rank = kind === "strong" ? Math.max(1, pick - 18) : kind === "poor" ? pick + 40 : pick + (index % 2 ? 8 : -5);
  return selection({ id: `${selectedTeam.id}-${kind}-${index}`, team: selectedTeam, pick, round, rank, position: positions[index % positions.length] });
});
const classResults = [
  [Ravens, "strong", 7], [Rams, "strong", 3], [Steelers, "strong", 1],
  [Ravens, "average", 7], [Rams, "average", 3], [Steelers, "average", 1],
  [Ravens, "poor", 7], [Rams, "poor", 3], [Steelers, "poor", 1],
].map(([selectedTeam, kind, length]) => {
  const result = grade(selectedTeam, classPicks(selectedTeam, kind, length));
  return { team: selectedTeam.name, kind, length, score: result.overallScore, grade: result.grade, categories: Object.fromEntries(Object.entries(result.categories).map(([key, value]) => [key, value.score])) };
});

const tradedPick = selection({ id: "trade", team: Ravens, pick: 32, round: 1, rank: 32, position: "DE" });
const trade = (description) => grade(Ravens, [tradedPick], [{ transaction_type: "TRADE", participating_team_ids_json: "[1,4]", description }]);
const tradeDown = trade("trade down and gain future capital");
const tradeUp = trade("expensive trade up and lose future capital");
assert.equal(tradeDown.categories.trades.score, 80);
assert.equal(tradeDown.overallScore, tradeUp.overallScore, "current engine must remain insensitive to trade direction and future capital");

const schemeA = grade(Ravens, [{ ...tradedPick, player: { ...tradedPick.player, schemeFit: "strong" } }]);
const schemeB = grade(Ravens, [{ ...tradedPick, player: { ...tradedPick.player, schemeFit: "poor" } }]);
assert.equal(schemeA.overallScore, schemeB.overallScore, "current engine must remain insensitive to scheme-fit fields");
assert.equal(resolveSchoolLogo("Ole Miss"), "/logos/college/Mississippi.png");
const recap = read("src/components/p28/P28DraftRecap.jsx");
const css = read("src/styles/p28-results.css");
assert.match(recap, /resolveSchoolLogo\(pick\?\.player\?\.college\)/);
assert.match(recap, /className="p28-recap-acquired"/);
assert.match(css, /\.p28-recap-acquired\{[^}]*grid-column:1\/-1[^}]*overflow-wrap:anywhere/);
assert.doesNotMatch(recap, /const collegeLogo/);

const scores = classResults.map((item) => item.score).sort((a, b) => a - b);
const summary = {
  decisions,
  classes: classResults,
  distribution: {
    count: scores.length,
    minimum: scores[0],
    maximum: scores.at(-1),
    median: scores[Math.floor(scores.length / 2)],
    average: Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length * 10) / 10,
    gradeCounts: Object.fromEntries(Object.entries(classResults.reduce((counts, item) => ({ ...counts, [item.grade]: (counts[item.grade] || 0) + 1 }), {})).sort()),
  },
  equivalence: { schemeStrong: schemeA.overallScore, schemePoor: schemeB.overallScore },
  trades: { tradeDown: tradeDown.overallScore, expensiveTradeUp: tradeUp.overallScore, fixedTradeCategory: 80 },
  responsiveContract: { acquiredOwnRow: true, wrapsLongLabels: true, oleMissLogo: resolveSchoolLogo("Ole Miss") },
};
console.log(JSON.stringify(summary, null, 2));
