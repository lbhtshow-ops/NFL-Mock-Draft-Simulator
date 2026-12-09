// V25.5 owner acceptance examples: real 2027 runtime board (445 prospects, MDS board order) + real War Room team needs.
import { readFileSync, writeFileSync } from "node:fs";
const { evaluateControlledTeamDraft, DRAFT_EVALUATION_VERSION } = await load("/src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js");
const { resolveTeamNeedEvidence } = await load("/src/engines/draftEvaluation/TeamNeedEvidence.js");
const board = JSON.parse(readFileSync(process.env.BOARD, "utf8"));
const roundOf = (n) => (n <= 32 ? 1 : n <= 64 ? 2 : n <= 100 ? 3 : n <= 138 ? 4 : n <= 180 ? 5 : n <= 216 ? 6 : 7);
function pickPlayer(used, positions, targetRank) {
  // positions === null: best available at the slot, any position (the true "average" draft).
  const pool = board.filter((p) => (positions === null || positions.includes(p.position)) && !used.has(p.name));
  pool.sort((a, b) => Math.abs(a.rank - targetRank) - Math.abs(b.rank - targetRank));
  const p = pool[0]; used.add(p.name); return p;
}
// spec rows: [overallPick, positions[], targetRank]
function run(label, teamName, spec, note) {
  const used = new Set(); const team = { id: 1, name: teamName };
  const chosen = spec.map(([slot, positions, target]) => ({ slot, p: pickPlayer(used, positions, target) }));
  const picks = chosen.map(({ slot, p }, i) => ({ id: i + 1, team: { id: 1 }, player: { id: p.name, name: p.name, position: p.position, college: p.college }, draft_pick: { round: roundOf(slot), pick_number: slot, year: 2027 } }));
  const rank = new Map(chosen.map(({ p }) => [p.name, p.rank]));
  const e = evaluateControlledTeamDraft({ team, picks, getBoardRank: (pl) => rank.get(pl.id) ?? null, draftYear: 2027, getTeamNeeds: resolveTeamNeedEvidence });
  return { label, team: teamName, note, grade: e.grade, score: e.overallScore, status: e.status,
    categories: Object.fromEntries(Object.entries(e.categories).map(([k, c]) => [k, c.available === false ? "N/A" : c.score])),
    picks: e.selections.map((s, i) => `${chosen[i].slot}. ${chosen[i].p.name} (${chosen[i].p.position}, ${chosen[i].p.college}; board #${chosen[i].p.rank}) ${s.grade} ${s.score}`),
    reaches: e.reaches.length, assessment: e.assessment };
}
const S = [9, 41, 73, 108, 146, 185, 220];
const out = [
  run("Exceptional — value at every slot, top needs first", "Tennessee Titans", [[9, ["OT"], 4], [41, ["EDGE"], 20], [73, ["WR"], 40], [108, ["TE"], 70], [146, ["LB"], 95], [185, ["QB"], 130], [220, ["CB"], 160]], "Each pick is a prospect who fell well past his board slot, at TEN's top needs in priority order."),
  run("Historic haul — extreme falls at premium needs", "Tennessee Titans", [[9, ["OT"], 1], [41, ["EDGE"], 6], [73, ["WR"], 12], [108, ["TE"], 25], [146, ["LB"], 40], [185, ["QB"], 60], [220, ["CB"], 80]], "Every pick fell 30–140 slots and fills a top need. Only possible if the CPU board collapses."),
  run("Average — best available at slot", "Tennessee Titans", S.map((s) => [s, null, s]), "Every pick is the board prospect closest to the slot, any position; fit is whatever falls."),
  run("Poor — reaches at positions TEN does not need", "Tennessee Titans", [[9, ["RB"], 30], [41, ["S"], 95], [73, ["OG", "C"], 150], [108, ["RB"], 200], [146, ["K"], 300], [185, ["P"], 380], [220, ["S"], 420]], "Reaches of 2–3x slot value at low needs."),
  run("Failing — severe reaches, wrong positions", "Tennessee Titans", [[9, ["RB"], 120], [41, ["K"], 330], [73, ["S"], 330], [108, ["P"], 400], [146, ["RB"], 430]], "First-round pick on the board's #120 RB, a kicker in round 2."),
  run("Same picks, different team (team-specific)", "New York Jets", [[9, ["OT"], 4], [41, ["EDGE"], 20], [73, ["WR"], 40], [108, ["TE"], 70], [146, ["LB"], 95], [185, ["QB"], 130], [220, ["CB"], 160]], "Same profile as the TEN exceptional class; NYJ need OT 0, EDGE 20."),
];
// Guard (fixes the 79.4/C+ discrepancy): the "average" example must really be at-slot, and land in the average cohort band.
const avg = out.find((x) => x.label.startsWith("Average"));
const offSlot = avg.picks.filter((s) => { const m = /^(\d+)\..*board #(\d+)\)/.exec(s); return Math.abs(Number(m[1]) - Number(m[2])) > 12; });
if (offSlot.length) throw new Error(`Average example has off-slot picks: ${offSlot.join("; ")}`);
if (!(avg.score >= 81 && avg.score <= 90)) throw new Error(`Average example ${avg.score} outside the average cohort range 81.0-90.0`);
writeFileSync(process.env.OUT, JSON.stringify({ version: DRAFT_EVALUATION_VERSION, examples: out }, null, 1));
for (const x of out) console.log(`${x.grade.padEnd(3)} ${String(x.score).padEnd(5)} ${x.status.padEnd(11)} ${x.team} — ${x.label} | ${JSON.stringify(x.categories)}`);
