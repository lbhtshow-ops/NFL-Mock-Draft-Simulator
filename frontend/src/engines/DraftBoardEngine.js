import { getTeamAIProfile } from "./TeamProfiles";
import { evaluatePlayer } from "./PlayerEvaluationEngine";
import { buildProspectIntelligence } from "./ProspectIntelligenceEngine";
import { getTeamFitMultiplier, needPositionFor } from "./TeamFitEngine";
import { explainDraftDecision } from "./ExplainabilityEngine";
import { resolveCompositeMarketProfile } from "../data/footballIntelligence/market/CompositeBigBoard";
import { getMarketOrdinal } from "../data/footballIntelligence/market/MarketOrdering.js";

// ---------------------------------------------------------------------------
// Transitional decision scoring (BETA-06C). Every contribution is bounded and
// reported so a selection can be explained. See the BETA-06C report for the
// before/after formula and calibration.
// ---------------------------------------------------------------------------
export const DECISION_SCORING_VERSION = "MDS-TRANSITIONAL-SCORING-2.0.0";
const FIT_CORE_BOUNDS = Object.freeze({ min: 0.75, max: 1.4 });
const FIT_SCALE = 62.5; // fit score range ~47..87.5 before the duplicate penalty
const PREMIUM_POSITIONS = new Set(["QB", "EDGE", "DE", "OT", "CB", "WR"]);
const REACH = Object.freeze({ premiumMultiple: 2.0, standardMultiple: 1.6, slack: 12, scale: 10, maxPenalty: 20, qualifiedIntelligence: 78 });
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Continuous market valuation from the shared market ordinal (1 = top of the full
// inventory). Replaces a step table that gave every prospect ranked 76+ the same 68.
// 1 -> 98, 3 -> 92, 10 -> 85.3, 25 -> 80.3, 75 -> 74.3, 150 -> 70.4, 340 -> 65.9.
export function marketValueForOrdinal(ordinal) {
  const value = Number.isFinite(ordinal) && ordinal > 0 ? ordinal : 400;
  return clamp(98 - 5.5 * Math.log(value), 40, 98);
}

function getIntelligenceScore(prospectIntelligence) {
  const evaluationResult = prospectIntelligence?.intelligence?.evaluation;
  const athleticsResult = prospectIntelligence?.intelligence?.athletics;
  const footballIQResult = prospectIntelligence?.intelligence?.footballIQ;
  const productionResult = prospectIntelligence?.intelligence?.production;
  const schemeFitResult = prospectIntelligence?.intelligence?.schemeFit;
  const evaluation = evaluationResult?.available === true ? evaluationResult.data || {} : {};
  const athletics = athleticsResult?.available === true ? athleticsResult.data?.scores || {} : {};
  const footballIQ = footballIQResult?.available === true ? footballIQResult.data?.scores || {} : {};
  const production = productionResult?.available === true ? productionResult.data?.productionScores || {} : {};
  const schemeFit = schemeFitResult?.available === true ? schemeFitResult.data?.versatility || {} : {};
  const finite = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
  const components = [
    [finite(evaluation.overallGrade ?? evaluation.grade), 0.35],
    [finite(footballIQ.overallFootballIQ), 0.18],
    [finite(production.overallProductionScore), 0.17],
    [finite(schemeFit.score), 0.17],
    [finite(athletics.overallAthleticScore), 0.13],
  ];
  const measured = components.filter(([score]) => score !== null);
  if (!measured.length) return null;
  const weight = measured.reduce((total, [, part]) => total + part, 0);
  return Math.round(measured.reduce((total, [score, part]) => total + score * part, 0) / weight);
}

// Bounded team fit. Market tier is excluded (market value is counted once, in the
// market component) and roster need is a single combined signal (TeamFitEngine).
// The multiplicative core is clamped, then the duplicate-position penalty applies.
// BETA-12: the market component is a consensus ordinal, and consensus boards already discount
// RB, LB, S and TE (a top-10 RB is ranked there despite the discount). Applying the league-wide
// discount again inside fit counted it twice: across 96 seeded drafts (24 seeds x 4 user-club
// configurations) no RB, LB or S went in round 1 although consensus has 4 of them in its top 32;
// RB #10 fell to pick 65 even for a club with maximum RB need, and LB #17 to 63. So the market
// carries the positional discount and fit carries need: below-neutral positions enter fit at 1.0.
// The premium side is unchanged and already bounded by FIT_CORE_BOUNDS.max. Specialists (K/P/LS,
// below 0.75) keep their full BETA-11 discount because consensus barely ranks them.
// Halving the discount (tested) still left RB #10 at a median pick of 40; a uniform compression
// (tested) made consensus top-20 QBs fall further. Both were rejected. See research-beta12.
const SPECIALIST_POSITION_VALUE_CEILING = 0.75;
export function fitPositionValue(positionValue) {
  const value = Number.isFinite(positionValue) ? positionValue : 1;
  if (value >= 1 || value < SPECIALIST_POSITION_VALUE_CEILING) return value;
  return 1;
}

function getTeamFitScore({ fit, teamPriorityMultiplier }) {
  const need = Number.isFinite(fit.combinedNeedMultiplier) ? fit.combinedNeedMultiplier : fit.needMultiplier;
  const core =
    fitPositionValue(fit.positionValue) *
    need *
    teamPriorityMultiplier *
    fit.positionPreferenceMultiplier *
    fit.archetypeMultiplier *
    fit.roundMultiplier;
  const boundedCore = clamp(core, FIT_CORE_BOUNDS.min, FIT_CORE_BOUNDS.max);
  return { score: FIT_SCALE * boundedCore * fit.duplicatePositionMultiplier, core, boundedCore };
}

// BPA-oriented organizations weight market value more; need-oriented ones weight fit
// more. Bounded to a 0.39..0.51 fit share around the neutral 0.45.
function fitShareForProfile(profile) {
  const bpa = Number(profile?.bpaPreference);
  const need = Number(profile?.needPreference);
  if (!Number.isFinite(bpa) || !Number.isFinite(need) || bpa + need <= 0) return 0.45;
  const needEmphasis = clamp(need / (bpa + need), 0.3, 0.7);
  return 0.45 + 0.3 * (needEmphasis - 0.5);
}

// Evidence-sensitive reach protection for all rounds: a prospect far below his market
// position for this pick loses points in proportion to the size of the reach. Premium
// positions get a wider allowance, and qualified intelligence halves the penalty.
const REACH_EVIDENCE_AUTHORIZED = new Set(["AUTHORIZED", "APPROVED", "QUALIFIED", "VERIFIED"]);

function evidenceRefs(prospectIntelligence) {
  const sources = [
    prospectIntelligence?.record?.evidenceReferences,
    prospectIntelligence?.record?.evidenceRefs,
    prospectIntelligence?.metadata?.evidenceReferences,
    prospectIntelligence?.metadata?.evidenceRefs,
    prospectIntelligence?.research?.evidenceReferences,
    prospectIntelligence?.research?.evidenceRefs,
  ];
  return [...new Set(sources.flatMap((values) => Array.isArray(values) ? values : [])
    .map((value) => typeof value === "string" ? value : value?.id || value?.evidenceRef)
    .filter(Boolean))];
}

export function qualifiesForReachProtectionRelaxation(prospectIntelligence, intelligenceScore) {
  const evaluation = prospectIntelligence?.intelligence?.evaluation;
  if (evaluation?.available !== true || !Number.isFinite(intelligenceScore) || intelligenceScore < REACH.qualifiedIntelligence) return false;
  if (evidenceRefs(prospectIntelligence).length === 0) return false;
  const states = [
    prospectIntelligence?.record?.authorizationState,
    prospectIntelligence?.record?.qualificationStatus,
    prospectIntelligence?.record?.reviewStatus,
    prospectIntelligence?.metadata?.authorizationState,
    prospectIntelligence?.metadata?.qualificationStatus,
    prospectIntelligence?.metadata?.reviewStatus,
    evaluation?.authorizationState,
    evaluation?.qualificationStatus,
    evaluation?.reviewStatus,
  ].map((value) => String(value || "").toUpperCase());
  return states.some((state) => REACH_EVIDENCE_AUTHORIZED.has(state));
}

export function getReachPenalty({ marketOrdinal, overallPick, position, intelligenceScore, prospectIntelligence }) {
  if (!Number.isFinite(marketOrdinal) || !Number.isFinite(overallPick) || overallPick <= 0) return 0;
  const multiple = PREMIUM_POSITIONS.has(String(position).toUpperCase()) ? REACH.premiumMultiple : REACH.standardMultiple;
  const allowance = overallPick * multiple + REACH.slack;
  if (marketOrdinal <= allowance) return 0;
  const penalty = Math.min(REACH.maxPenalty, REACH.scale * Math.log(marketOrdinal / allowance));
  const supported = qualifiesForReachProtectionRelaxation(prospectIntelligence, intelligenceScore);
  return supported ? penalty / 2 : penalty;
}

function stableHash(value) {
  const text = String(value || "");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function deterministicVariance({ player, team, pick }) {
  const seed = [
    team?.id || team?.name || "team",
    // BETA-13: a Restart's variation epoch joins the pick key; epoch 0 keeps the original key.
    `${pick?.id || pick?.draft_pick?.pick_number || "pick"}${Number(pick?.variationEpoch) > 0 ? `:e${Number(pick.variationEpoch)}` : ""}`,
    player?.id || player?.name || "player",
  ].join("|");
  const normalized = stableHash(seed) / 0xffffffff;
  return 0.97 + normalized * 0.06;
}

export const scorePlayerForTeam = ({ player, team, pick, positionsDrafted, teamAIProfile: suppliedTeamAIProfile }) => {
  const teamAIProfile = suppliedTeamAIProfile || getTeamAIProfile(team);
  const prospectIntelligence = buildProspectIntelligence(player);

  const evaluatedPlayer = {
    ...evaluatePlayer(player),
    prospectIntelligence,
  };

  const fit = getTeamFitMultiplier({
    evaluatedPlayer,
    team,
    teamAIProfile,
    pick,
    positionsDrafted,
  });

  const positionPriority = teamAIProfile?.positionalPriorities?.[needPositionFor(evaluatedPlayer.position)] || 5;
  const teamPriorityMultiplier = 1 + (positionPriority - 5) * 0.08;
  const intelligenceScore = getIntelligenceScore(prospectIntelligence);
  const marketProfile = resolveCompositeMarketProfile(player);
  const marketOrdinal = Number.isFinite(player?.marketOrdinal) ? player.marketOrdinal : getMarketOrdinal(player);
  const consensusValue = marketValueForOrdinal(marketOrdinal);
  const fitResult = getTeamFitScore({ fit, teamPriorityMultiplier });
  const teamFitScore = fitResult.score;
  const fitShare = fitShareForProfile(teamAIProfile);

  // No invented intelligence score: when governed evidence is unavailable the decision
  // uses only fit and market value. Qualified intelligence, when present, takes 45%.
  const fitAndMarket = teamFitScore * fitShare + consensusValue * (1 - fitShare);
  const baseScore = intelligenceScore === null
    ? fitAndMarket
    : intelligenceScore * 0.45 + fitAndMarket * 0.55;
  const overallPick = Number(pick?.draft_pick?.pick_number ?? pick?.pick_number);
  const reachPenalty = getReachPenalty({ marketOrdinal, overallPick, position: evaluatedPlayer.position, intelligenceScore, prospectIntelligence });
  const decisionScore = baseScore - reachPenalty;

  // Draft simulations need some organizational variation, but the same inputs must
  // remain reproducible. Use a stable, bounded variance instead of Math.random().
  const varianceFactor = deterministicVariance({ player, team, pick });
  const finalScore = decisionScore * varianceFactor;

  return {
    score: finalScore,
    decisionScore,
    intelligenceScore,
    teamFitScore,
    consensusValue,
    marketProfile,
    marketOrdinal,
    varianceFactor,
    contributions: {
      scoringVersion: DECISION_SCORING_VERSION,
      intelligenceScore,
      fitCore: Math.round(fitResult.core * 1000) / 1000,
      fitCoreBounded: Math.round(fitResult.boundedCore * 1000) / 1000,
      duplicatePositionMultiplier: fit.duplicatePositionMultiplier,
      teamFitScore: Math.round(teamFitScore * 10) / 10,
      fitShare: Math.round(fitShare * 1000) / 1000,
      marketOrdinal,
      marketValue: Math.round(consensusValue * 10) / 10,
      reachPenalty: Math.round(reachPenalty * 10) / 10,
      reachProtectionRelaxed: qualifiesForReachProtectionRelaxation(prospectIntelligence, intelligenceScore),
      combinedNeedSource: fit.combinedNeedSource || null,
      teamAbbreviation: fit.teamAbbreviation || null,
    },
    fit,
    teamAIProfile,
    prospectIntelligence,
    explanation: explainDraftDecision({
      player,
      team,
      evaluation: evaluatedPlayer,
      fit,
      prospectIntelligence,
    }),
  };
};

export const buildTeamDraftBoard = ({ players, team, pick, positionsDrafted, teamAIProfile }) => {
  return [...players]
    .map((player) => {
      const result = scorePlayerForTeam({ player, team, pick, positionsDrafted, teamAIProfile });

      return {
        ...player,
        prospectIntelligence: result.prospectIntelligence,
        teamDraftScore: result.score,
        decisionScore: result.decisionScore,
        intelligenceScore: result.intelligenceScore,
        teamFitScore: result.teamFitScore,
        consensusValue: result.consensusValue,
        marketProfile: result.marketProfile,
        marketOrdinal: result.marketOrdinal,
        decisionContributions: result.contributions,
        varianceFactor: result.varianceFactor,
        draftFit: result.fit,
        draftTeamProfile: result.teamAIProfile,
        draftExplanation: result.explanation,
      };
    })
    .sort((a, b) => b.teamDraftScore - a.teamDraftScore);
};
