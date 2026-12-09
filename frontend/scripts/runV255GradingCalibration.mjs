// V25.5 targeted grading calibration (LBHT-DRAFT-EVALUATION-2.2.0).
// Deterministic fixtures for the owner's acceptance criteria. No quotas: each scenario asserts a direction or a
// grade band that follows from the football facts of that scenario.
import assert from "node:assert/strict";
import { evaluateControlledTeamDraft, letterGrade, DRAFT_EVALUATION_VERSION, slotMarketValue } from "../src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { loadEvaluationSnapshot, saveEvaluationSnapshot } from "../src/engines/draftEvaluation/DraftEvaluationSnapshotStore.js";

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`); };
const band = (grade, allowed) => allowed.includes(grade);

const NEEDS = {
  TEN: { code: "TEN", rows: [["OT", 88], ["EDGE", 84], ["WR", 80], ["CB", 74], ["S", 70], ["QB", 70], ["RB", 30], ["LB", 40], ["TE", 35], ["IOL", 20], ["DT", 45], ["K", 10], ["P", 10]].map(([position, score]) => ({ position, score, source: "TEAM_INTELLIGENCE_ENGINE" })) },
  NYJ: { code: "NYJ", rows: [["RB", 80], ["WR", 80], ["TE", 80], ["LB", 80], ["S", 76], ["IOL", 70], ["QB", 60], ["OT", 0], ["EDGE", 20], ["CB", 15], ["DT", 30]].map(([position, score]) => ({ position, score, source: "TEAM_INTELLIGENCE_ENGINE" })) },
};
const team = (code, id) => ({ id, name: code });
const roundOf = (n) => (n <= 32 ? 1 : n <= 64 ? 2 : n <= 100 ? 3 : n <= 138 ? 4 : n <= 180 ? 5 : n <= 216 ? 6 : 7);
let nextId = 1;
// spec: [overallPick, boardRank|null, position]
function draft(code, id, spec, extra = {}) {
  const ranks = new Map();
  const picks = spec.map(([overall, rank, pos], i) => {
    const player = { id: `p${nextId++}`, name: `${code} Prospect ${i + 1}`, position: pos };
    if (rank !== null) ranks.set(player.id, rank);
    return { id: 1000 + nextId, team: { id }, player, draft_pick: { round: roundOf(overall), pick_number: overall, year: 2027 } };
  });
  return evaluateControlledTeamDraft({ team: team(code, id), picks, getBoardRank: (p) => ranks.get(p.id) ?? null, draftYear: 2027, getTeamNeeds: (t) => NEEDS[t.name] || null, ...extra(picks) });
}
const plain = () => ({});

// 1. Exceptional class: value at every slot, priority needs met early, premium positions.
const exceptional = draft("TEN", 1, [[9, 3, "OT"], [41, 22, "EDGE"], [73, 50, "WR"], [108, 80, "CB"], [146, 110, "S"], [185, 150, "QB"], [220, 190, "TE"]], plain);
// V25.5 acceptance rule: without authorized talent evidence a class is Provisional and its top band is A-/A; A+ needs
// SUPPORTED talent evidence (an exceptional class is then exceptional on evidence, not on board position alone).
check("exceptional provisional class earns A- or better", band(exceptional.grade, ["A-", "A", "A+"]), `${exceptional.overallScore} ${exceptional.grade}`);
const elite = (score, fit) => (picks) => { for (const p of picks) p.player.gradingIntelligence = { talent: { authorized: true, score, confidence: 85, source: "calibration" }, schemeRoleRoster: { authorized: true, score: fit, confidence: 80, source: "calibration" } }; return {}; };
const exceptionalSupported = draft("TEN", 1, [[9, 3, "OT"], [41, 22, "EDGE"], [73, 50, "WR"], [108, 80, "CB"], [146, 110, "S"], [185, 150, "QB"], [220, 190, "TE"]], elite(97, 95));
check("exceptional class with authorized elite talent earns A and is SUPPORTED", ["A", "A+"].includes(exceptionalSupported.grade) && exceptionalSupported.status === "SUPPORTED", `${exceptionalSupported.overallScore} ${exceptionalSupported.grade} ${exceptionalSupported.status}`);
const historicSupported = draft("TEN", 1, [[9, 1, "OT"], [41, 6, "EDGE"], [73, 15, "WR"], [108, 30, "OT"], [146, 50, "EDGE"]], elite(99, 98));
const eliteModerate = draft("TEN", 1, [[9, 1, "OT"], [41, 6, "EDGE"], [73, 15, "WR"], [108, 30, "CB"], [146, 50, "S"], [185, 70, "QB"], [220, 90, "WR"]], elite(99, 98));

check("A+ is an engine outcome: elite verified talent falling to priority needs", historicSupported.grade === "A+", `${historicSupported.overallScore} ${historicSupported.grade}`);
check("need still counts: the same elite talent at moderate needs scores lower", eliteModerate.overallScore < historicSupported.overallScore, `${eliteModerate.overallScore} < ${historicSupported.overallScore}`);
check("exceptional Provisional class stays below A+ on real-scale needs (A+ observed only with authorized talent)", exceptional.overallScore < 97 && exceptional.status === "PROVISIONAL", `${exceptional.overallScore}`);

// 2. Strong value acquisition: best-available falls at mixed need.
const value = draft("TEN", 1, [[9, 2, "CB"], [41, 18, "DT"], [73, 44, "WR"], [108, 78, "LB"], [146, 120, "OT"]], plain);
check("strong value acquisition earns B+ or better", ["B+", "A-", "A", "A+"].includes(value.grade), `${value.overallScore} ${value.grade}`);
const valueAtNeeds = draft("TEN", 1, [[9, 2, "OT"], [41, 18, "EDGE"], [73, 44, "WR"], [108, 78, "CB"], [146, 120, "S"]], plain);
check("strong value at priority needs earns A- or better", ["A-", "A", "A+"].includes(valueAtNeeds.grade), `${valueAtNeeds.overallScore} ${valueAtNeeds.grade}`);

// 3. Average class: every pick near its board slot, mixed needs.
const average = draft("TEN", 1, [[9, 9, "DT"], [41, 42, "LB"], [73, 72, "WR"], [108, 110, "IOL"], [146, 145, "RB"]], plain);
check("at-expectation class lands in the B/C range", ["B+", "B", "B-", "C+", "C"].includes(average.grade), `${average.overallScore} ${average.grade}`);

// 4. Severe reaches: first-round prospect ranked 60th, second-round prospect ranked 130th.
const reaches = draft("TEN", 1, [[9, 60, "LB"], [41, 130, "RB"], [73, 160, "TE"], [108, 200, "K"], [146, 140, "S"]], plain);
check("severe-reach class earns D or F", ["D+", "D", "D-", "F"].includes(reaches.grade), `${reaches.overallScore} ${reaches.grade}`);
check("severe first-round reach is graded F on draft value", reaches.selections[0].factors.value.score < 60, `value ${reaches.selections[0].factors.value.score}`);
check("reaches are listed", reaches.reaches.length >= 3, `${reaches.reaches.length}`);

// 5. Poor roster construction at fair value: early RB/LB/S, duplicated LB, no priority need addressed.
const construction = draft("TEN", 1, [[9, 10, "RB"], [41, 40, "LB"], [73, 74, "LB"], [108, 106, "S"], [146, 146, "K"]], plain);
check("poor roster construction scores below 60 on construction", construction.categories.roster.score < 60, `${construction.categories.roster.score}: ${construction.categories.roster.summary}`);
check("poor roster construction class grades below the at-expectation class", construction.overallScore < average.overallScore - 4, `${construction.overallScore} vs ${average.overallScore}`);

// 6. Team-specific outcomes: identical selections graded for a team that needs them and a team that does not.
const spec = [[12, 12, "OT"], [44, 44, "EDGE"], [76, 76, "CB"]];
const tenFit = draft("TEN", 1, spec, plain);
const nyjFit = draft("NYJ", 2, spec, plain);
check("same picks grade higher for the team that needs them", tenFit.overallScore > nyjFit.overallScore + 3, `TEN ${tenFit.overallScore} vs NYJ ${nyjFit.overallScore}`);

// 7. Missing intelligence neither inflates nor suppresses.
const known = draft("TEN", 1, [[20, 20, "OT"]], plain);
const unknown = draft("TEN", 1, [[20, null, "OT"]], plain);
const knownReach = draft("TEN", 1, [[20, 70, "OT"]], plain);
check("unranked prospect is graded as at-expectation (not credited)", Math.abs(unknown.overallScore - known.overallScore) < .5, `${unknown.overallScore} vs ${known.overallScore}`);
check("unranked prospect grades below a known reach would not be hidden", unknown.selections[0].status === "PROVISIONAL" && unknown.selections[0].factors.value.assumed, "assumed + provisional");
check("known reach grades below unknown", knownReach.overallScore < unknown.overallScore - 5, `${knownReach.overallScore} < ${unknown.overallScore}`);
check("no authorized talent: every pick is PROVISIONAL", exceptional.selections.every((s) => s.status === "PROVISIONAL") && exceptional.status === "PROVISIONAL");
check("talent never inferred from rank", exceptional.selections.every((s) => s.factors.talent.available === false));

// 8. Elite authorized talent at slot vs the same player falling (talent path, explicit authorization).
const authorized = (score) => ({ gradingIntelligence: { talent: { authorized: true, score, confidence: 85, source: "test" } } });
const withTalent = (picks) => { for (const p of picks) Object.assign(p.player, authorized(95)); return {}; };
const eliteAtSlot = evaluateControlledTeamDraft({ team: team("TEN", 1), picks: [{ id: 1, team: { id: 1 }, player: { id: "e1", name: "Elite", position: "OT", ...authorized(95) }, draft_pick: { round: 1, pick_number: 10 } }], getBoardRank: () => 10, getTeamNeeds: () => NEEDS.TEN });
const eliteFall = evaluateControlledTeamDraft({ team: team("TEN", 1), picks: [{ id: 2, team: { id: 1 }, player: { id: "e2", name: "Elite", position: "OT", ...authorized(95) }, draft_pick: { round: 1, pick_number: 25 } }], getBoardRank: () => 10, getTeamNeeds: () => NEEDS.TEN });
check("authorized talent makes the pick SUPPORTED", eliteAtSlot.selections[0].status === "SUPPORTED");
check("elite prospect at a priority need at slot earns an A-range pick grade", ["A-", "A", "A+"].includes(eliteAtSlot.selections[0].grade), `${eliteAtSlot.selections[0].score}`);
check("elite prospect falling 15 slots grades higher", eliteFall.selections[0].score > eliteAtSlot.selections[0].score, `${eliteFall.selections[0].score} > ${eliteAtSlot.selections[0].score}`);
void withTalent;

// 9. Trades: draft-time valuation, rationale, anti-exploitation and future capital.
const tx = (uid, assets) => ({ transaction_uid: uid, transaction_type: "TRADE", participating_team_ids_json: "[1,9]", assets });
const sel = (ref, from, to, round, pickNumber) => ({ asset_type: "SELECTION", asset_ref: String(ref), previous_team_id: from, new_team_id: to, asset_metadata_json: JSON.stringify({ round, pickNumber, year: 2027 }) });
const cap = (from, to, round, year) => ({ asset_type: "CAPITAL", asset_ref: `c${round}${year}`, previous_team_id: from, new_team_id: to, asset_metadata_json: JSON.stringify({ round, year }) });
const tradeClass = (transactions) => draft("TEN", 1, [[20, 20, "OT"], [52, 52, "EDGE"], [84, 84, "WR"]], (picks) => ({ transactions }));
const fairDown = tradeClass([tx("d1", [sel(1, 1, 9, 1, 12), sel(2, 9, 1, 1, 20), sel(3, 9, 1, 2, 52)])]);
// Receives pick 3 (2200) for picks 9 and 20 plus 2028 and 2029 firsts: about 1.7x the market value surrendered.
const overpayUp = tradeClass([tx("u1", [sel(4, 9, 1, 1, 3), sel(5, 1, 9, 1, 9), sel(6, 1, 9, 1, 20), cap(1, 9, 1, 2028), cap(1, 9, 1, 2029)])]);
// Receives pick 3 for picks 20, 52, 84 and a 2028 first: market-fair under the chart.
const fairUp = tradeClass([tx("f1", [sel(10, 9, 1, 1, 3), sel(11, 1, 9, 1, 20), sel(12, 1, 9, 2, 52), sel(13, 1, 9, 3, 84), cap(1, 9, 1, 2028)])]);
check("market-fair trade-up is graded near neutral", Math.abs(fairUp.categories.trades.score - 84) <= 5, `${fairUp.categories.trades.score}`);
const exploit = tradeClass([tx("x1", [sel(8, 9, 1, 1, 1), sel(9, 1, 9, 7, 250)])]);
check("trade performance is scored from draft-time values (no fixed 80)", fairDown.categories.trades.applicable && fairDown.categories.trades.score !== 80, `${fairDown.categories.trades.score} ${fairDown.categories.trades.evidenceStatus}`);
check("valuation records the pinned chart version", fairDown.categories.trades.valuationModel?.chart === "MDS-TRADE-VALUE-CHART-2025-V1");
check("trade-down gaining value scores above an overpaying trade-up", fairDown.categories.trades.score > overpayUp.categories.trades.score + 8, `${fairDown.categories.trades.score} vs ${overpayUp.categories.trades.score}`);
check("severe overpay scores D range or lower on trades", overpayUp.categories.trades.score < 70, `${overpayUp.categories.trades.score}`);
check("future capital surrendered is evaluated separately", overpayUp.categories.futureCapital.applicable && overpayUp.categories.futureCapital.score < 75, `${overpayUp.categories.futureCapital.score}: ${overpayUp.categories.futureCapital.summary}`);
check("anti-exploitation: lopsided gain is capped and disclosed", exploit.categories.trades.trades[0].anomaly && exploit.categories.trades.score <= 100 && /market tolerance/.test(exploit.categories.trades.summary), exploit.categories.trades.summary);
const missingSlots = tradeClass([tx("m1", [{ asset_type: "SELECTION", asset_ref: "z", previous_team_id: 1, new_team_id: 9, asset_metadata_json: "{}" }])]);
check("trade without slot facts is unscored, not invented", !missingSlots.categories.trades.applicable && missingSlots.categories.trades.evidenceStatus === "VALUATION_INCOMPLETE");
check("no-trade class is not penalized", average.categories.trades.applicable === false);

// 10. Historical grades are preserved, never silently recalculated.
const memory = (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; })();
const histPicks = [{ id: 1, team: { id: 1 }, player: { id: "h1" }, draft_pick: { pick_number: 5 } }];
memory.setItem("lbht:draft-evaluation:77", JSON.stringify({ version: "LBHT-DRAFT-EVALUATION-1.0.0", fingerprint: "1:h1:1:5", evaluations: [{ grade: "B", overallScore: 84 }] }));
check("saved V1 grade is reused unchanged", loadEvaluationSnapshot(77, histPicks, memory)?.[0]?.grade === "B");
saveEvaluationSnapshot(78, histPicks, [{ grade: "A", overallScore: 93 }], memory);
check("new snapshots record the current (2.2.0) version", JSON.parse(memory.getItem("lbht:draft-evaluation:78")).version === DRAFT_EVALUATION_VERSION);

// 11. Grade scale reachability (no artificial ceiling or floor).
// (Previously this only checked the letter thresholds; it now requires actual engine outcomes.)
check("F is an engine outcome for a real severe-reach class", reaches.grade === "F", `${reaches.overallScore} ${reaches.grade}`);
check("market value curve is monotonic in slot", slotMarketValue(1) > slotMarketValue(32) && slotMarketValue(32) > slotMarketValue(100) && slotMarketValue(200) > 0);

const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ version: DRAFT_EVALUATION_VERSION, passed: results.length - failed.length, total: results.length, scenarios: { exceptional: [exceptional.overallScore, exceptional.grade], value: [value.overallScore, value.grade], average: [average.overallScore, average.grade], severeReaches: [reaches.overallScore, reaches.grade], poorConstruction: [construction.overallScore, construction.grade], teamSpecific: { TEN: tenFit.overallScore, NYJ: nyjFit.overallScore }, tradeDown: fairDown.categories.trades.score, tradeUpOverpay: overpayUp.categories.trades.score } }, null, 2));
assert.equal(failed.length, 0, `${failed.length} calibration checks failed`);
