import { getTeamNeeds } from "../TeamNeeds.js";
import { getPositionValue } from "../PositionValues.js";

export const DRAFT_EVALUATION_VERSION = "LBHT-DRAFT-EVALUATION-1.0.0";
const BASE_WEIGHTS = Object.freeze({ value: 0.35, needs: 0.30, roster: 0.20, trades: 0.15 });
const clamp = (value, min = 40, max = 100) => Math.max(min, Math.min(max, Number(value)));
const round1 = (value) => Math.round(Number(value) * 10) / 10;
const position = (pick) => String(pick?.player?.position || "").trim().toUpperCase();
const pickNumber = (pick) => Number(pick?.draft_pick?.pick_number);

export function letterGrade(score) {
  const value = Number(score);
  if (value >= 97) return "A+"; if (value >= 93) return "A"; if (value >= 90) return "A-";
  if (value >= 87) return "B+"; if (value >= 83) return "B"; if (value >= 80) return "B-";
  if (value >= 77) return "C+"; if (value >= 73) return "C"; if (value >= 70) return "C-";
  if (value >= 67) return "D+"; if (value >= 63) return "D"; if (value >= 60) return "D-";
  return "F";
}

function marketEvaluation(pick, rank) {
  if (!Number.isFinite(rank) || !Number.isFinite(pickNumber(pick))) return { score: null, delta: null, evidence: "missing" };
  const delta = pickNumber(pick) - rank;
  const score = clamp(84 + Math.max(-32, Math.min(32, delta)) * 0.72, 45, 99);
  return { score: round1(score), delta, evidence: "available" };
}

function needEvaluation(pick, team) {
  if (!team || !position(pick)) return { score: null, tier: null, evidence: "missing" };
  const needs = getTeamNeeds(team);
  const pos = position(pick);
  if (needs.tier1.includes(pos)) return { score: 98, tier: 1, evidence: "available" };
  if (needs.tier2.includes(pos)) return { score: 90, tier: 2, evidence: "available" };
  if (needs.tier3.includes(pos)) return { score: 82, tier: 3, evidence: "available" };
  if (needs.avoidEarly.includes(pos) && Number(pick?.draft_pick?.round) <= 2) return { score: 62, tier: "early-avoid", evidence: "available" };
  return { score: 76, tier: "depth", evidence: "available" };
}

function rosterEvaluations(picks) {
  const counts = new Map();
  return picks.map((pick) => {
    const pos = position(pick);
    const prior = counts.get(pos) || 0;
    counts.set(pos, prior + 1);
    const positional = 76 + (getPositionValue(pos) - 1) * 32;
    const roundFactor = Math.max(0, 4 - Number(pick?.draft_pick?.round || 7));
    const duplicatePenalty = prior * (roundFactor >= 2 ? 9 : 5);
    return round1(clamp(positional - duplicatePenalty, 48, 96));
  });
}

function tradeEvaluation(transactions, teamId) {
  const trades = (transactions || []).filter((tx) => tx?.transaction_type === "TRADE" && (() => {
    try { return JSON.parse(tx.participating_team_ids_json || "[]").map(Number).includes(Number(teamId)); } catch { return false; }
  })());
  if (!trades.length) return { applicable: false, score: null, summary: "No trades were made, so trade value does not affect the grade." };
  // Durable transaction history proves participation and transferred assets but does not
  // persist the draft-time market valuation. Remain neutral instead of inventing value.
  return { applicable: true, score: 80, summary: `${trades.length} completed trade${trades.length === 1 ? "" : "s"}; asset history is verified, while draft-time value evidence is limited.` };
}

function weightedScore(categories) {
  const entries = Object.entries(categories).filter(([, item]) => item.applicable !== false && Number.isFinite(item.score));
  const totalWeight = entries.reduce((sum, [key]) => sum + BASE_WEIGHTS[key], 0);
  if (!totalWeight) return null;
  return round1(entries.reduce((sum, [key, item]) => sum + item.score * BASE_WEIGHTS[key] / totalWeight, 0));
}

function average(values) {
  const usable = values.filter(Number.isFinite);
  return usable.length ? round1(usable.reduce((a, b) => a + b, 0) / usable.length) : null;
}

export function evaluateControlledTeamDraft({ team, picks = [], getBoardRank = () => null, transactions = [] } = {}) {
  const ordered = picks.filter((pick) => pick?.player).slice().sort((a, b) => pickNumber(a) - pickNumber(b));
  const roster = rosterEvaluations(ordered);
  const selections = ordered.map((pick, index) => {
    const resolvedRank = Number(getBoardRank(pick.player));
    const rank = Number.isFinite(resolvedRank) && resolvedRank > 0 ? resolvedRank : null;
    const market = marketEvaluation(pick, rank);
    const need = needEvaluation(pick, team);
    const score = average([market.score, need.score, roster[index]]);
    return { pick, boardRank: rank, market, need, rosterScore: roster[index], score, grade: score == null ? null : letterGrade(score) };
  });
  const trade = tradeEvaluation(transactions, team?.id);
  const categories = {
    value: { score: average(selections.map((item) => item.market.score)), applicable: true, label: "Draft value" },
    needs: { score: average(selections.map((item) => item.need.score)), applicable: true, label: "Team needs" },
    roster: { score: average(selections.map((item) => item.rosterScore)), applicable: true, label: "Roster building" },
    trades: { ...trade, label: "Trade value" },
  };
  const overallScore = weightedScore(categories);
  const ranked = selections.filter((item) => item.score != null).slice().sort((a, b) => b.score - a.score);
  const reaches = selections.filter((item) => item.market.delta != null && item.market.delta < -12);
  const needHits = selections.filter((item) => item.need.tier === 1 || item.need.tier === 2);
  const assessment = overallScore == null
    ? "This draft does not contain enough preserved draft-time evidence for a complete grade."
    : overallScore >= 90 ? "An excellent class that combined value with disciplined roster building."
    : overallScore >= 83 ? "A strong class with sound value and a clear roster plan."
    : overallScore >= 75 ? "A solid class with useful additions and a few debatable decisions."
    : "An aggressive class with meaningful value or roster-fit concerns.";
  return {
    version: DRAFT_EVALUATION_VERSION, team, selectionCount: ordered.length, overallScore,
    grade: overallScore == null ? "Limited" : letterGrade(overallScore), assessment, categories, selections,
    bestValue: ranked[0] || null, reaches, keyNeed: needHits[0] || null,
    strategy: `${new Set(ordered.map(position)).size} position group${new Set(ordered.map(position)).size === 1 ? "" : "s"} addressed across ${ordered.length} selection${ordered.length === 1 ? "" : "s"}.`,
    limitations: selections.some((item) => item.market.evidence === "missing") ? ["Some draft-time market ranks were unavailable; missing evidence was excluded, not treated as positive value."] : [],
  };
}

export function evaluateDraft({ picks = [], controlledTeams = [], getBoardRank = () => null, transactions = [] } = {}) {
  return controlledTeams.map((entry) => entry?.team || entry).filter(Boolean).map((team) => evaluateControlledTeamDraft({
    team, picks: picks.filter((pick) => Number(pick?.team?.id) === Number(team.id)), getBoardRank, transactions,
  }));
}
