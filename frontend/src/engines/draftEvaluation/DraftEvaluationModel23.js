// LBHT draft grading model 2.3 (CANDIDATE, not active). Nothing in the app calls this engine yet: it activates only
// with server-stored grades (V25.7), so no saved or previously shown grade can change. 2.2 stays the live model.
//
// What changes from 2.2 (GATE7_FINDINGS_20261215 §1.2 and §5):
// - Team need is dynamic. It starts from the public team needs (starters, injuries, age, rookie contracts,
//   production) and falls as the class fills a position: a first-round quarterback fills a one-starter group,
//   while a first-round receiver fills one of three receiver spots. The next pick at that position is judged
//   against what is left.
// - Repeated positions are judged by that remaining need, never by a fixed limit or a flat duplicate penalty.
//   A second pick at a position with real remaining need is fine; a second quarterback behind a new starter is not.
// - Need carries as much weight as board value, so best-player-available stays legitimate but cannot carry a
//   roster-blind class on its own.
// Unchanged from 2.2: draft value against the consensus board (market pick value), positional value scaled by
// round, trade and future-capital valuation, letter scale and the output shape.
import { evaluateControlledTeamDraft as evaluate22, letterGrade, needPosition, roundForOverallPick, slotMarketValue } from "./CanonicalDraftEvaluationEngine.js";

export const DRAFT_EVALUATION_VERSION_23 = "LBHT-DRAFT-EVALUATION-2.3.0-CANDIDATE";
export const PICK_WEIGHTS_23 = Object.freeze({ talent: .25, value: .35, need: .30, fit: .05, positional: .10, opportunity: .05 });
export const CLASS_WEIGHTS_23 = Object.freeze({ picks: .65, roster: .20, trades: .10, futureCapital: .05 });

// Starting spots per position group (same groups as the public team needs).
export const STARTER_SLOTS = Object.freeze({ QB: 1, RB: 1, WR: 3, TE: 1, OT: 2, IOL: 3, EDGE: 2, DT: 2, LB: 2, CB: 3, S: 2 });
// How much of a starting spot a pick in each round is expected to fill (rounds 1-7).
const ROUND_FILL = [1, .85, .6, .4, .25, .15, .15];
// Need (1-10) to pick score: an average need (about 3.5) scores like a neutral 2.2 need; a priority need near the top.
const NEED_CURVE = [[1, 45], [3.5, 78], [6, 90], [8, 97], [10, 99]];
const NEUTRAL_NEED = 3.5;

const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, Number(v)));
const r1 = (v) => Math.round(Number(v) * 10) / 10;
const pickNo = (p) => Number(p?.draft_pick?.pick_number);
const roundOf = (p) => Number(p?.draft_pick?.round) || roundForOverallPick(pickNo(p));
const groupOf = (p) => { const g = needPosition(p?.player?.position); return g === "DE" ? "EDGE" : g; };

export function needToScore(need) {
  const n = clamp(need, 1, 10);
  for (let i = 1; i < NEED_CURVE.length; i += 1) {
    const [x0, y0] = NEED_CURVE[i - 1]; const [x1, y1] = NEED_CURVE[i];
    if (n <= x1) return r1(y0 + (y1 - y0) * (n - x0) / (x1 - x0));
  }
  return 99;
}

const needWord = (need) => (need >= 7 ? "a priority need" : need >= 5 ? "a clear need" : need >= 3 ? "a moderate need" : "not a need");

// Walk the class in pick order, recording each pick's remaining need and then filling it.
export function dynamicNeeds(selections, startingNeed) {
  const remaining = {};
  const filledBy = {};
  return selections.map((s) => {
    const group = groupOf(s.pick);
    const start = startingNeed(group);
    if (!start) return { group, need: null, start: null, earlier: [] };
    if (!(group in remaining)) remaining[group] = start.need;
    const need = r1(remaining[group]);
    const earlier = filledBy[group] ? [...filledBy[group]] : [];
    const slots = STARTER_SLOTS[group] || 2;
    const fill = ROUND_FILL[clamp(roundOf(s.pick), 1, 7) - 1] / slots;
    remaining[group] = Math.max(1, remaining[group] - (remaining[group] - 1) * fill);
    (filledBy[group] = filledBy[group] || []).push(s.pick?.player?.name || "an earlier pick");
    return { group, need, start: start.need, reasons: start.reasons || [], earlier };
  });
}

function needFactor23(entry, teamCode) {
  if (entry.need == null) {
    return { key: "need", label: "Team need", score: needToScore(NEUTRAL_NEED), available: true, assumed: true, confidence: 30, reason: `No public need evidence for ${entry.group || "this position"}; an average need was assumed.`, source: "Neutral prior" };
  }
  const team = teamCode || "Team";
  const reason = entry.earlier.length
    ? `${team} ${entry.group}: ${needWord(entry.need)} after ${entry.earlier.join(" and ")} (was ${entry.start}/10, now ${entry.need}/10).`
    : `${team} ${entry.group}: ${needWord(entry.need)} (${entry.need}/10)${entry.reasons[0] ? `. ${entry.reasons[0]}` : ""}.`;
  return { key: "need", label: "Team need", score: needToScore(entry.need), available: true, assumed: false, confidence: 80, reason, source: "Public team needs (dynamic within the class)" };
}

function pickScore(factors) {
  const entries = Object.entries(factors).filter(([, x]) => x?.available && Number.isFinite(x.score));
  const w = ([k, x]) => PICK_WEIGHTS_23[k] * (Number.isFinite(x.weightScale) ? x.weightScale : 1);
  const total = entries.reduce((s, e) => s + w(e), 0);
  return total ? r1(entries.reduce((s, e) => s + e[1].score * w(e) / total, 0)) : null;
}

function capitalWeighted(selections) {
  const scored = selections.filter((x) => Number.isFinite(x.score));
  if (!scored.length) return null;
  const weights = scored.map((x) => Math.pow(Math.max(1, slotMarketValue(pickNo(x.pick)) || 1), .3));
  const total = weights.reduce((a, b) => a + b, 0);
  return r1(scored.reduce((s, x, i) => s + x.score * weights[i], 0) / total);
}

// Did the class meet the team's biggest needs early, and was each early pick at a position that still needed help?
function rosterConstruction23(selections, entries, startingNeed) {
  if (selections.length < 3) return { score: null, applicable: false, label: "Roster construction", summary: "Fewer than three selections; class-level roster construction not assessed." };
  const groups = Object.keys(STARTER_SLOTS).map((g) => ({ g, need: startingNeed(g)?.need })).filter((x) => Number.isFinite(x.need)).sort((a, b) => b.need - a.need);
  if (!groups.length) return { score: null, applicable: false, label: "Roster construction", summary: "No public need evidence for this team." };
  const top = groups.filter((x) => x.need >= 6).slice(0, 3);
  const priorities = top.length ? top : groups.slice(0, 2);
  const early = selections.map((s, i) => ({ s, e: entries[i] })).filter(({ s }) => roundOf(s.pick) <= 4);
  const addressed = priorities.filter((p) => early.some(({ e }) => e.group === p.g));
  let score = 70 + 26 * (addressed.length / priorities.length);
  const notes = [`Addressed ${addressed.length} of ${priorities.length} biggest needs (${priorities.map((p) => p.g).join(", ")}) by round 4.`];
  const unneededEarly = early.filter(({ e }) => Number.isFinite(e.need) && e.need <= 2.5);
  if (unneededEarly.length) {
    score -= 7 * unneededEarly.length;
    notes.push(`${unneededEarly.length} pick${unneededEarly.length === 1 ? "" : "s"} in rounds 1-4 at a position that no longer needed help (${unneededEarly.map(({ s, e }) => `${s.pick?.player?.name || "pick"}, ${e.group}`).join("; ")}).`);
  }
  const unneededLate = selections.map((s, i) => ({ s, e: entries[i] })).filter(({ s, e }) => roundOf(s.pick) > 4 && Number.isFinite(e.need) && e.need <= 1.5);
  if (unneededLate.length >= 2) { score -= 2 * unneededLate.length; notes.push(`${unneededLate.length} day-3 picks added depth where the roster was already full.`); }
  return { score: r1(clamp(score, 40, 98)), applicable: true, label: "Roster construction", summary: notes.join(" ") };
}

function classWeighted(categories) {
  const entries = Object.entries(categories).filter(([, x]) => x?.applicable !== false && Number.isFinite(x?.score));
  const total = entries.reduce((s, [k]) => s + CLASS_WEIGHTS_23[k], 0);
  return total ? r1(entries.reduce((s, [k, x]) => s + x.score * CLASS_WEIGHTS_23[k] / total, 0)) : null;
}

function assessment(score) {
  if (score == null) return "This draft does not contain enough evidence for a complete grade.";
  if (score >= 93) return "An exceptional class: strong value, the biggest needs met and disciplined roster building.";
  if (score >= 87) return "A strong class with sound value and a clear roster plan.";
  if (score >= 80) return "A solid class with useful additions and a few debatable decisions.";
  if (score >= 70) return "An uneven class: some sound picks offset by costly or redundant decisions.";
  if (score >= 60) return "A poor class with significant reaches or picks the roster did not need.";
  return "A failing class: costly reaches and decisions that do not address the roster.";
}

// getStartingNeed(team) returns (group) => { need: 1-10, reasons } or null.
export function evaluateControlledTeamDraft23({ team, getStartingNeed = () => () => null, getTeamCode = () => null, ...rest } = {}) {
  const base = evaluate22({ team, ...rest });
  let startingNeed = () => null;
  try { startingNeed = (team && getStartingNeed(team)) || (() => null); } catch { startingNeed = () => null; }
  const teamCode = (() => { try { return getTeamCode(team); } catch { return null; } })();
  const entries = dynamicNeeds(base.selections, startingNeed);
  const selections = base.selections.map((s, i) => {
    const factors = { ...s.factors, need: needFactor23(entries[i], teamCode) };
    const score = pickScore(factors);
    return { ...s, factors, score, grade: score == null ? null : letterGrade(score), need: { score: factors.need.score, level: entries[i].need, startingLevel: entries[i].start, evidence: factors.need.assumed ? "assumed" : "available" } };
  });
  const pickQuality = capitalWeighted(selections);
  const roster = rosterConstruction23(selections, entries, startingNeed);
  const categories = {
    picks: { score: pickQuality, applicable: Number.isFinite(pickQuality), label: "Pick quality", summary: "Weighted by draft capital invested in each selection." },
    roster, trades: base.categories.trades, futureCapital: base.categories.futureCapital,
  };
  const overallScore = classWeighted(categories);
  const ranked = selections.filter((x) => x.score != null).slice().sort((a, b) => b.score - a.score);
  const limitations = base.limitations.filter((text) => !/need evidence/i.test(text));
  if (entries.some((e) => e.need == null)) limitations.push("Public need evidence was unavailable for some positions; an average need was assumed.");
  return {
    ...base, version: DRAFT_EVALUATION_VERSION_23, selections, categories, overallScore,
    grade: overallScore == null ? "Limited" : letterGrade(overallScore), assessment: assessment(overallScore),
    bestValue: ranked[0] || null,
    keyNeed: selections.find((x) => !x.factors.need.assumed && Number(x.need.level) >= 6) || null,
    limitations,
  };
}

export function evaluateDraft23({ picks = [], controlledTeams = [], prospectPool = [], ...rest } = {}) {
  const sorted = [...picks].sort((a, b) => pickNo(a) - pickNo(b));
  const availableFor = (pick) => {
    const before = new Set(sorted.filter((row) => pickNo(row) < pickNo(pick)).map((row) => String(row.player?.id)).filter(Boolean));
    return prospectPool.filter((player) => !before.has(String(player.id)) && String(player.id) !== String(pick.player?.id));
  };
  return controlledTeams.map((e) => e?.team || e).filter(Boolean).map((team) => evaluateControlledTeamDraft23({
    team, picks: picks.filter((p) => Number(p?.team?.id) === Number(team.id)), getAvailableAlternatives: availableFor, ...rest,
  }));
}
