import { getPositionValue } from "../PositionValues.js";
import { getMDSTradePickValue, TYPICAL_ROUND_LAYOUT } from "../tradeIntelligence/MDSTradeIntelligenceEngine.js";
import { MDS_TRADE_VALUE_CHART, MDS_TRADE_VALUE_CHART_VERSION } from "../tradeIntelligence/MDSTradeValueChart.js";
import { resolveProspectGradingIntelligence } from "./ProspectGradingIntelligence.js";

// V2.1 (Claude, inheriting Codex's V25.4 2.0.0 candidate). Weights are the owner-approved V25.4 weights.
// Changes from 2.0.0 (see LBHT_MDS_V25_5_GRADING_COMPLETION):
// - Draft value measured in market pick value (shared trade chart), asymmetric, so severe reaches can fail.
// - Team need from the team intelligence shown in the War Room (team-specific), not the flat depth context.
// - Positional value scaled by the round invested.
// - Missing rank/need use a neutral prior, are disclosed, and make the pick PROVISIONAL (never inflate).
// - Class pick quality weighted by draft capital invested; roster construction measured from need coverage.
// - Trades valued at draft time from persisted slot facts with a pinned chart version, with anti-exploitation caps.
export const DRAFT_EVALUATION_VERSION = "LBHT-DRAFT-EVALUATION-2.2.0";
export const PICK_WEIGHTS = Object.freeze({ talent: .30, value: .30, need: .15, fit: .10, positional: .10, opportunity: .05 });
export const CLASS_WEIGHTS = Object.freeze({ picks: .70, trades: .15, roster: .10, futureCapital: .05 });
export const VALUATION_MODEL = Object.freeze({ chart: MDS_TRADE_VALUE_CHART_VERSION, futureDiscount: .75 });

const EXPECTED_VALUE_SCORE = 86;   // selection at board expectation
const BOARD_NOISE = .10;           // log-value tolerance for normal board disagreement
// Need score used when a position's need is unavailable: the need level of a typical (at-expectation) selection, so
// missing need evidence neither lifts nor sinks a pick relative to an average class. Marked assumed and disclosed.
const NEUTRAL_NEED = 65;
// V25.5 calibration (owner acceptance, real board): need maps 0..100 -> 40..98 (slope .6). The former 60 floor let a pick at a
// position the team does not need at all score like a D-, so severe reaches could not reach F on real data.
// Up to a moderate need (70) the scale is linear (0 -> 40, 70 -> 82); a priority need (80+, War Room "High") scores
// near the top (80 -> 95, 100 -> 98), so filling a priority need with an elite talent can reach A+.
const needScore = (score) => { const s = clamp(Number(score), 0, 100); return r1(s <= 70 ? 40 + s * .6 : s <= 80 ? 82 + (s - 70) * 1.3 : 95 + (s - 80) * .15); };
const MARKET_TOLERANCE = .35;      // gains beyond this share of value surrendered are not credited (anti-exploitation)

const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, Number(v)));
const r1 = (v) => Math.round(Number(v) * 10) / 10;
const pickNo = (p) => Number(p?.draft_pick?.pick_number);
const position = (p) => String(p?.player?.position || "").trim().toUpperCase();
const finite = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const parse = (v, f) => { try { return JSON.parse(v || ""); } catch { return f; } };

export function letterGrade(score) {
  const v = Number(score);
  if (v >= 97) return "A+"; if (v >= 93) return "A"; if (v >= 90) return "A-"; if (v >= 87) return "B+"; if (v >= 83) return "B"; if (v >= 80) return "B-";
  if (v >= 77) return "C+"; if (v >= 73) return "C"; if (v >= 70) return "C-"; if (v >= 67) return "D+"; if (v >= 63) return "D"; if (v >= 60) return "D-"; return "F";
}

function factor(key, label, score, { available = Number.isFinite(score), assumed = false, confidence = null, reason = "", source = null } = {}) {
  return { key, label, score: available && Number.isFinite(score) ? r1(score) : null, available, assumed, confidence: Number.isFinite(confidence) ? r1(confidence) : null, reason, source };
}

export function roundForOverallPick(overall) {
  const index = TYPICAL_ROUND_LAYOUT.findIndex(([start, end]) => overall >= start && overall <= end);
  return index >= 0 ? index + 1 : 7;
}

// Market value of an overall slot (current draft), from the same chart the trade engine uses.
export function slotMarketValue(overall) {
  const n = Math.max(1, Math.round(Number(overall)));
  return getMDSTradePickValue({ draft_pick: { round: roundForOverallPick(n), pick_number: n } }, MDS_TRADE_VALUE_CHART);
}

// ---------- pick factors ----------

function valueFactor(pick, rank) {
  const slot = pickNo(pick);
  if (!Number.isFinite(slot)) return factor("value", "Draft value", null, { available: false, reason: "Selection slot unavailable." });
  if (!Number.isFinite(rank)) {
    return { ...factor("value", "Draft value", EXPECTED_VALUE_SCORE, { assumed: true, confidence: 30, reason: "Prospect is not on the composite board; value assumed at expectation (neither credited nor penalized).", source: "Neutral prior" }), delta: null };
  }
  const delta = slot - rank;
  const spent = slotMarketValue(slot);
  const expected = slotMarketValue(rank);
  const x = Math.log(spent / expected); // > 0: paid more than the prospect's board slot (reach)
  let score = EXPECTED_VALUE_SCORE;
  // V25.5 acceptance: reach scale widened (44/.6 -> 56/.75) so egregious reaches (several rounds early) reach F while
  // moderate reaches move by under 2 points.
  if (x > BOARD_NOISE) score = EXPECTED_VALUE_SCORE - 56 * Math.tanh((x - BOARD_NOISE) / .75);
  else if (-x > BOARD_NOISE) score = EXPECTED_VALUE_SCORE + 14 * Math.tanh((-x - BOARD_NOISE) / .5);
  const reason = delta > 2 ? `Selected ${delta} slots after board rank ${rank}.` : delta < -2 ? `Selected ${Math.abs(delta)} slots before board rank ${rank} (${Math.round((spent / expected - 1) * 100)}% more market value spent than the prospect's board slot).` : "Selected near board expectation.";
  return { ...factor("value", "Draft value", clamp(score, 30, 100), { confidence: 90, reason, source: `Composite Big Board; ${MDS_TRADE_VALUE_CHART_VERSION}` }), delta, marketValueSpent: spent, marketValueExpected: expected };
}

const NEED_ALIASES = { DE: "EDGE", OLB: "EDGE", DL: "DT", IDL: "DT", NT: "DT", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL", T: "OT", FS: "S", SS: "S", DB: "CB", ILB: "LB", MLB: "LB", HB: "RB", PK: "K" };
export const needPosition = (pos) => { const key = String(pos || "").trim().toUpperCase(); return NEED_ALIASES[key] || key; };

// Team needs are supplied by the caller (TeamNeedEvidence.resolveTeamNeedEvidence in the app) so this engine stays
// free of the large intelligence graph. Without a supplier every need is a disclosed neutral assumption.
export const normalizeTeamNeedRows = (code, sorted = []) => ({ code: code || null, rows: sorted.filter((row) => row && row.source !== "UNAVAILABLE" && Number.isFinite(Number(row.score))).map((row) => ({ position: needPosition(row.position), score: Number(row.score), source: row.source, reason: row.reason || null })) });

function needFactor(pick, needs) {
  const row = needs?.rows?.find((entry) => entry.position === needPosition(position(pick)));
  if (!row) {
    return factor("need", "Team need", needScore(NEUTRAL_NEED), { assumed: true, confidence: 30, reason: `No team-specific need evidence for ${position(pick) || "this position"}; neutral need assumed.`, source: "Neutral prior" });
  }
  const label = row.score >= 80 ? "a priority need" : row.score >= 60 ? "a moderate need" : row.score >= 30 ? "a depth need" : "not a current need";
  return factor("need", "Team need", needScore(row.score), { confidence: 80, reason: `${needs.code || "Team"} ${row.position}: ${label} (${row.score}/100).`, source: row.source });
}

function talentFactor(player) {
  const value = resolveProspectGradingIntelligence(player).talent;
  if (!value) return factor("talent", "Prospect talent", null, { available: false, reason: "No authorized FIE talent evaluation; talent was not inferred from rank." });
  return factor("talent", "Prospect talent", clamp(value.score, 40, 100), { confidence: value.confidence ?? null, reason: "Authorized FIE prospect evaluation.", source: value.source });
}

function fitFactor(player) {
  const value = resolveProspectGradingIntelligence(player).schemeRoleRoster;
  if (!value) return factor("fit", "Scheme, role and roster fit", null, { available: false, reason: "No authorized scheme/role fit evaluation for this team." });
  return factor("fit", "Scheme, role and roster fit", clamp(value.score, 40, 100), { confidence: value.confidence ?? null, reason: "Authorized team-context fit evaluation.", source: value.source });
}

const ROUND_INVESTMENT = [1, .8, .6, .4, .25, .25, .25];
function positionalFactor(pick) {
  const value = getPositionValue(position(pick));
  const round = Number(pick?.draft_pick?.round) || roundForOverallPick(pickNo(pick));
  const weight = ROUND_INVESTMENT[clamp(round, 1, 7) - 1];
  // V25.5 acceptance: the score states the position's value; the round sets how much it counts (weightScale). It
  // previously shrank later-round scores toward 82, which capped every late pick regardless of its quality.
  const score = clamp(82 + (value - 1) * 35, 62, 96);
  const reason = value >= 1.1 ? `${position(pick)} is a premium position${weight < .5 ? " (less weight on day 3)" : ""}.` : value < .9 ? `${position(pick)} is a lower-value position${weight < .5 ? "; day-3 investment limits the cost" : " for this investment"}.` : `${position(pick)} carries standard positional value.`;
  return { ...factor("positional", "Positional value", score, { confidence: 90, reason, source: "Shared position-value taxonomy" }), weightScale: weight };
}

function opportunityFactor(player, alternatives = []) {
  const selected = resolveProspectGradingIntelligence(player).talent;
  if (!selected) return factor("opportunity", "Opportunity cost", null, { available: false, reason: "Authorized selected-prospect talent is unavailable." });
  const available = alternatives.map((p) => ({ player: p, talent: resolveProspectGradingIntelligence(p).talent })).filter((x) => x.talent).sort((a, b) => b.talent.score - a.talent.score);
  if (!available.length) return factor("opportunity", "Opportunity cost", null, { available: false, reason: "No authorized alternative evaluations were available at the selection." });
  const best = available[0];
  const gap = best.talent.score - selected.score;
  return factor("opportunity", "Opportunity cost", clamp(90 - gap * 1.25, 55, 98), { confidence: Math.min(selected.confidence ?? 80, best.talent.confidence ?? 80), reason: gap > 1 ? `Best authorized alternative (${best.player?.name || "available prospect"}) evaluated ${r1(gap)} points higher.` : "Selection matched the best authorized available talent.", source: "Selection-time authorized alternatives" });
}

function weightedFactors(factors) {
  const entries = Object.entries(factors).filter(([, x]) => x.available && Number.isFinite(x.score));
  if (!entries.length) return { score: null, confidence: 0, coverage: 0 };
  const w = ([k, x]) => PICK_WEIGHTS[k] * (Number.isFinite(x.weightScale) ? x.weightScale : 1);
  const weight = entries.reduce((s, e) => s + w(e), 0);
  const score = r1(entries.reduce((s, e) => s + e[1].score * w(e) / weight, 0));
  // Coverage counts only evidence actually observed; assumed (neutral prior) factors do not count.
  const coverage = r1(entries.filter(([, x]) => !x.assumed).reduce((s, [k]) => s + PICK_WEIGHTS[k], 0) * 100);
  const known = entries.filter(([, x]) => Number.isFinite(x.confidence));
  const confidence = known.length ? r1(known.reduce((s, [k, x]) => s + x.confidence * PICK_WEIGHTS[k], 0) / known.reduce((s, [k]) => s + PICK_WEIGHTS[k], 0)) : coverage;
  return { score, confidence, coverage };
}

// SUPPORTED requires an authorized talent evaluation and observed (not assumed) value and need.
function evaluationStatus(factors) {
  if (factors.talent.available && !factors.value.assumed && !factors.need.assumed) return "SUPPORTED";
  return "PROVISIONAL";
}

// ---------- trades ----------

function teamTrades(transactions, teamId) {
  return (transactions || []).filter((tx) => tx?.transaction_type === "TRADE" && parse(tx.participating_team_ids_json, []).map(Number).includes(Number(teamId)));
}

// Draft-time market value of a traded asset, reconstructed from server-persisted slot facts (round, overall
// pick, year) with the pinned chart. These are the inputs the trade engine priced when the trade was accepted.
export function draftTimeAssetValue(meta = {}, draftYear) {
  const explicit = finite(meta.draftTimeValue ?? meta.tradeValue ?? meta.marketValue);
  if (explicit !== null) return { value: explicit, basis: "PERSISTED_DRAFT_TIME_VALUE" };
  const year = finite(meta.year);
  const future = year !== null && draftYear !== null && year > Number(draftYear);
  const overall = finite(meta.pickNumber ?? meta.overallPick);
  const round = finite(meta.round) ?? (overall !== null ? roundForOverallPick(overall) : null);
  if (round === null) return { value: null, basis: "SLOT_FACTS_MISSING" };
  const value = getMDSTradePickValue({ isFuturePick: future || overall === null, draft_pick: { round, pick_number: future ? null : overall } }, MDS_TRADE_VALUE_CHART);
  return value > 0 ? { value, basis: "RECONSTRUCTED_FROM_PERSISTED_SLOTS", future: future || overall === null } : { value: null, basis: "SLOT_FACTS_MISSING" };
}

function tradeAssets(tx, teamId, draftYear) {
  return (tx.assets || []).map((asset) => {
    const meta = parse(asset.asset_metadata_json, {});
    const inbound = Number(asset.new_team_id) === Number(teamId);
    const outbound = Number(asset.previous_team_id) === Number(teamId);
    return { asset, meta, inbound, outbound, ...draftTimeAssetValue(meta, draftYear) };
  }).filter((x) => x.inbound || x.outbound);
}

function tradeEvaluation(transactions, teamId, draftYear, selections) {
  const trades = teamTrades(transactions, teamId);
  if (!trades.length) return { applicable: false, score: null, label: "Trade performance", summary: "No trades made; trade performance does not affect the grade.", evidenceStatus: "NOT_APPLICABLE", trades: [] };
  const evaluated = trades.map((tx) => {
    const assets = tradeAssets(tx, teamId, draftYear);
    if (!assets.length || assets.some((x) => x.value === null)) return { transactionUid: tx.transaction_uid, valued: false };
    const received = assets.filter((x) => x.inbound).reduce((s, x) => s + x.value, 0);
    const sent = assets.filter((x) => x.outbound).reduce((s, x) => s + x.value, 0);
    const rawRatio = sent > 0 ? (received - sent) / sent : received > 0 ? MARKET_TOLERANCE : 0;
    const anomaly = rawRatio > MARKET_TOLERANCE;
    const ratio = Math.min(rawRatio, MARKET_TOLERANCE);
    let score = 84 + 20 * Math.tanh(ratio / .3);
    // Football rationale: how the acquired current-year selections were used.
    const acquiredPickIds = new Set(assets.filter((x) => x.inbound && x.asset.asset_type === "SELECTION").map((x) => String(x.asset.asset_ref)));
    const usage = selections.filter((s) => acquiredPickIds.has(String(s.pick?.id)));
    let rationale = null;
    if (usage.length) {
      const best = Math.max(...usage.map((s) => s.factors.value.available && !s.factors.value.assumed ? s.factors.value.score : 0));
      const needHit = usage.some((s) => !s.factors.need.assumed && s.factors.need.score >= 88);
      if (best >= 92 || needHit) { score += 4; rationale = "Acquired pick used on a value or priority-need selection."; }
      else if (best > 0 && best < 66) { score -= 4; rationale = "Acquired pick used on a significant reach."; }
    }
    return { transactionUid: tx.transaction_uid, valued: true, received: r1(received), sent: r1(sent), ratio: r1(rawRatio * 100) / 100, anomaly, score: clamp(score, 50, 100), rationale, basis: [...new Set(assets.map((x) => x.basis))] };
  });
  if (evaluated.some((x) => !x.valued)) {
    return { applicable: false, score: null, label: "Trade performance", summary: `${trades.length} trade${trades.length === 1 ? "" : "s"} verified, but slot facts needed for draft-time valuation are incomplete; no trade score was invented.`, evidenceStatus: "VALUATION_INCOMPLETE", trades: evaluated };
  }
  const received = evaluated.reduce((s, x) => s + x.received, 0);
  const sent = evaluated.reduce((s, x) => s + x.sent, 0);
  // Weight each trade by the capital involved so a large trade matters more than a late-round swap.
  const weight = evaluated.reduce((s, x) => s + x.received + x.sent, 0) || 1;
  const score = r1(evaluated.reduce((s, x) => s + x.score * (x.received + x.sent), 0) / weight);
  const anomalies = evaluated.filter((x) => x.anomaly).length;
  return {
    applicable: true, score, label: "Trade performance",
    summary: `Draft-time market value: ${r1(received)} received, ${r1(sent)} sent across ${evaluated.length} trade${evaluated.length === 1 ? "" : "s"}.${anomalies ? ` ${anomalies} trade${anomalies === 1 ? "" : "s"} exceeded the market tolerance; gains beyond it were not credited.` : ""}`,
    evidenceStatus: evaluated.every((x) => x.basis.every((b) => b === "PERSISTED_DRAFT_TIME_VALUE")) ? "PERSISTED_DRAFT_TIME_VALUE" : "RECONSTRUCTED_FROM_PERSISTED_SLOTS",
    valuationModel: VALUATION_MODEL, trades: evaluated,
  };
}

function futureCapitalEvaluation(transactions, teamId, draftYear) {
  const future = teamTrades(transactions, teamId).flatMap((tx) => tradeAssets(tx, teamId, draftYear)).filter((x) => x.future);
  if (!future.length) return { applicable: false, score: null, label: "Future capital", summary: "No future capital changed hands." };
  if (future.some((x) => x.value === null)) return { applicable: false, score: null, label: "Future capital", summary: "Future capital changed hands, but its round is not recorded; not scored." };
  const gained = future.filter((x) => x.inbound).reduce((s, x) => s + x.value, 0);
  const spent = future.filter((x) => x.outbound).reduce((s, x) => s + x.value, 0);
  const base = Math.max(gained, spent, 1);
  const score = clamp(84 + 16 * Math.tanh(((gained - spent) / base) / .5), 55, 100);
  const years = [...new Set(future.map((x) => x.meta.year).filter(Boolean))].sort().join(", ");
  return { applicable: true, score: r1(score), label: "Future capital", summary: `${years || "Future"} capital at draft-time value (${VALUATION_MODEL.futureDiscount}x discount): ${r1(gained)} gained, ${r1(spent)} surrendered.` };
}

// ---------- class ----------

// Roster construction: did the class address the team's priority needs, and did it avoid early investment in
// low-value or duplicated positions? Uses only observed team-need evidence; N/A for classes under 3 picks.
function rosterConstruction(selections, needs) {
  if (selections.length < 3 || !needs?.rows?.length) return { score: null, applicable: false, label: "Roster construction", summary: selections.length < 3 ? "Fewer than three selections; class-level roster construction not assessed." : "No team-specific need evidence." };
  const priorities = needs.rows.filter((row) => row.score >= 70).sort((a, b) => b.score - a.score).slice(0, 3);
  const early = selections.filter((s) => (Number(s.pick?.draft_pick?.round) || roundForOverallPick(pickNo(s.pick))) <= 4);
  const addressed = priorities.filter((need) => early.some((s) => needPosition(position(s.pick)) === need.position));
  let score = priorities.length ? 70 + 26 * (addressed.length / priorities.length) : 84;
  const notes = [];
  if (priorities.length) notes.push(`Addressed ${addressed.length} of ${priorities.length} priority needs (${priorities.map((p) => p.position).join(", ")}) by round 4.`);
  const dayOne = selections.filter((s) => (Number(s.pick?.draft_pick?.round) || roundForOverallPick(pickNo(s.pick))) <= 2);
  const lowValueEarly = dayOne.filter((s) => getPositionValue(position(s.pick)) < .8);
  if (lowValueEarly.length) { score -= 8 * lowValueEarly.length; notes.push(`${lowValueEarly.length} low-value position${lowValueEarly.length === 1 ? "" : "s"} taken in rounds 1-2.`); }
  const counts = {};
  for (const s of early) { const p = needPosition(position(s.pick)); counts[p] = (counts[p] || 0) + 1; }
  const duplicated = Object.entries(counts).filter(([p, n]) => n >= 2 && !(needs.rows.find((r) => r.position === p)?.score >= 80));
  if (duplicated.length) { score -= 6 * duplicated.length; notes.push(`Repeated early investment at ${duplicated.map(([p]) => p).join(", ")} without a priority need.`); }
  return { score: r1(clamp(score, 40, 98)), applicable: true, label: "Roster construction", summary: notes.join(" ") };
}

function classWeighted(categories) {
  const entries = Object.entries(categories).filter(([, x]) => x.applicable !== false && Number.isFinite(x.score));
  const total = entries.reduce((s, [k]) => s + CLASS_WEIGHTS[k], 0);
  return total ? r1(entries.reduce((s, [k, x]) => s + x.score * CLASS_WEIGHTS[k] / total, 0)) : null;
}

// Pick quality weighted by draft capital invested (market value ^ 0.3): a first-round decision matters more than
// a seventh-round one, without making late rounds irrelevant.
function capitalWeightedPickQuality(selections) {
  const scored = selections.filter((x) => Number.isFinite(x.score));
  if (!scored.length) return null;
  const weights = scored.map((x) => Math.pow(Math.max(1, slotMarketValue(pickNo(x.pick)) || 1), .3));
  const total = weights.reduce((a, b) => a + b, 0);
  return r1(scored.reduce((s, x, i) => s + x.score * weights[i], 0) / total);
}

function assessment(score) {
  if (score == null) return "This draft does not contain enough evidence for a complete grade.";
  if (score >= 93) return "An exceptional class: strong value, priority needs met and disciplined roster building.";
  if (score >= 87) return "A strong class with sound value and a clear roster plan.";
  if (score >= 80) return "A solid class with useful additions and a few debatable decisions.";
  if (score >= 70) return "An uneven class: some sound picks offset by costly decisions.";
  if (score >= 60) return "A poor class with significant reaches or roster-building errors.";
  return "A failing class: costly reaches and decisions that do not address the roster.";
}

export function evaluateControlledTeamDraft({ team, picks = [], getBoardRank = () => null, transactions = [], draftYear = null, getAvailableAlternatives = () => [], getTeamNeeds = () => null } = {}) {
  const ordered = picks.filter((p) => p?.player).slice().sort((a, b) => pickNo(a) - pickNo(b));
  let needs = null;
  try { needs = team ? getTeamNeeds(team) : null; } catch { needs = null; }
  const selections = ordered.map((p) => {
    const rank = finite(getBoardRank(p.player));
    const factors = {
      talent: talentFactor(p.player), value: valueFactor(p, rank), need: needFactor(p, needs),
      fit: fitFactor(p.player), positional: positionalFactor(p), opportunity: opportunityFactor(p.player, getAvailableAlternatives(p) || []),
    };
    const result = weightedFactors(factors);
    return {
      pick: p, boardRank: rank, factors, score: result.score, grade: result.score == null ? null : letterGrade(result.score),
      status: evaluationStatus(factors), confidence: result.confidence, evidenceCoverage: result.coverage,
      market: { score: factors.value.score, delta: factors.value.delta ?? null, evidence: factors.value.assumed ? "assumed" : factors.value.available ? "available" : "missing" },
      need: { score: factors.need.score, tier: null, evidence: factors.need.assumed ? "assumed" : "available" },
      rosterScore: factors.fit.score,
    };
  });
  const pickQuality = capitalWeightedPickQuality(selections);
  const fitEvidence = selections.filter((x) => x.factors.fit.available);
  const construction = rosterConstruction(selections, needs);
  const roster = fitEvidence.length
    ? { score: r1((fitEvidence.reduce((s, x) => s + x.factors.fit.score, 0) / fitEvidence.length + (construction.score ?? 0)) / (construction.applicable ? 2 : 1)), applicable: true, label: "Roster improvement", summary: `Authorized fit evidence${construction.applicable ? ` and roster construction. ${construction.summary}` : "."}` }
    : { ...construction, label: "Roster construction" };
  const trade = tradeEvaluation(transactions, team?.id, draftYear, selections);
  const future = futureCapitalEvaluation(transactions, team?.id, draftYear);
  const categories = { picks: { score: pickQuality, applicable: Number.isFinite(pickQuality), label: "Pick quality", summary: "Weighted by draft capital invested in each selection." }, trades: trade, roster, futureCapital: future };
  const overallScore = classWeighted(categories);
  const ranked = selections.filter((x) => x.score != null).slice().sort((a, b) => b.score - a.score);
  const reaches = selections.filter((x) => !x.factors.value.assumed && x.factors.value.score != null && x.factors.value.score < 72 && x.factors.value.delta < 0);
  const coverage = selections.length ? r1(selections.reduce((s, x) => s + x.evidenceCoverage, 0) / selections.length) : null;
  const supported = selections.filter((x) => x.status === "SUPPORTED").length;
  const limitations = [];
  if (selections.some((x) => !x.factors.talent.available)) limitations.push("Authorized FIE talent evaluations were unavailable for some selections; talent was not inferred from rank, so those pick grades are provisional.");
  if (selections.some((x) => x.factors.value.assumed)) limitations.push("Some selections were not on the composite board; their draft value was assumed at expectation.");
  if (selections.some((x) => x.factors.need.assumed)) limitations.push("Team-specific need evidence was unavailable for some positions; a neutral need was assumed.");
  if (trade.evidenceStatus === "VALUATION_INCOMPLETE") limitations.push("Some trades lack the slot facts needed for draft-time valuation, so trade performance is unscored.");
  const positionsAddressed = new Set(ordered.map(position)).size;
  return {
    version: DRAFT_EVALUATION_VERSION, valuationModel: VALUATION_MODEL, team, selectionCount: ordered.length, overallScore,
    grade: overallScore == null ? "Limited" : letterGrade(overallScore), assessment: assessment(overallScore),
    status: selections.length && supported === selections.length ? "SUPPORTED" : "PROVISIONAL",
    categories, selections, bestValue: ranked[0] || null, reaches,
    keyNeed: selections.find((x) => !x.factors.need.assumed && Number(x.factors.need.score) >= 88) || null,
    strategy: `${positionsAddressed} position group${positionsAddressed === 1 ? "" : "s"} addressed across ${ordered.length} selection${ordered.length === 1 ? "" : "s"}.`,
    confidence: { score: selections.length ? r1(selections.reduce((s, x) => s + x.confidence, 0) / selections.length) : null, evidenceCoverage: coverage, label: coverage >= 85 ? "High" : coverage >= 55 ? "Moderate" : "Limited", supportedSelections: supported },
    limitations,
  };
}

export function evaluateDraft({ picks = [], controlledTeams = [], getBoardRank = () => null, transactions = [], draftYear = null, prospectPool = [], getTeamNeeds } = {}) {
  const sorted = [...picks].sort((a, b) => pickNo(a) - pickNo(b));
  const availableFor = (pick) => {
    const before = new Set(sorted.filter((row) => pickNo(row) < pickNo(pick)).map((row) => String(row.player?.id)).filter(Boolean));
    return prospectPool.filter((player) => !before.has(String(player.id)) && String(player.id) !== String(pick.player?.id));
  };
  return controlledTeams.map((e) => e?.team || e).filter(Boolean).map((team) => evaluateControlledTeamDraft({
    team, picks: picks.filter((p) => Number(p?.team?.id) === Number(team.id)), getBoardRank, transactions, draftYear, getAvailableAlternatives: availableFor,
    ...(getTeamNeeds ? { getTeamNeeds } : {}),
  }));
}
