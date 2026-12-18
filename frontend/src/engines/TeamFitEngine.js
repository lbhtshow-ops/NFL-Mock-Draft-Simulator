// src/engines/TeamFitEngine.js

import { getStandingPositionValue } from "./PositionValues";
import { getMarketOrdinal } from "../data/footballIntelligence/market/MarketOrdering.js";
import { getNeedMultiplier } from "./TeamNeeds";
import { getCurrentNeedMultiplier, getCurrentTeamPositionContext } from "./TeamContextEngine";
import { getTierMultiplier } from "./PlayerTiers";
import { getDerivedPositionNeed } from "./DerivedTeamNeedsEngine";
import { getPublicTeamNeed } from "./PublicTeamNeeds";
import { resolveP28CurrentTeamContext } from "../data/footballIntelligence/nfl/teamContext/P28CurrentTeamContext.js";
import { resolveNflFranchiseCode } from "../utils/nflTeamAbbreviations.js";

import {
  getArchetypeFitBonus,
  getPositionPreference,
} from "./FootballIdentityEngine";

// Recognized NFL franchise code (e.g. "LV"), resolved from abbreviation or nickname.
// Never falls back to the numeric database id, which matched no team data and
// silently dropped every team-specific need/preference lookup.
function getTeamAbbreviation(team) {
  return resolveNflFranchiseCode(team) || "UNKNOWN";
}

// Roster need comes from two overlapping sources (depth/derived need and current
// team context). Count it once: a QB-specific current-context multiplier is the most
// specific signal and is used alone; otherwise the stronger single signal is used.
// BETA-11: quarterback draft need from current-starter continuity.
// The P28 context multipliers (0.88-0.94) barely offset the 1.35 QB positional value, so every
// club with an established starter valued a QB like an EDGE (7 first-round QBs per simulated
// draft; 2011-2025 average about 3.4, maximum 6). A first-round QB premium is only realised by
// a club that will start him, so continuity now suppresses it more, most strongly right after a
// club invested in a young starter. Succession is evidence too: veterans in year 12+ are treated
// as a succession need. The club's own QB need rating (team.qb, 1-10) still moves the value, so
// a club that rates QB as a need can still reach. No quotas: this only changes the need input.
const QB_CONTINUITY_DRAFT_NEED = {
  NO_CURRENT_STARTER_IDENTIFIED: 1.12,
  RECENT_DEVELOPMENTAL_STARTER_INVESTMENT: 0.7,
  CURRENT_MULTIYEAR_STARTER_INVESTMENT: 0.74,
  CURRENT_VETERAN_STARTER_PRESENT: 0.8,
};
const QB_SUCCESSION_EXPERIENCE_YEARS = 12;

export function resolveQuarterbackDraftNeed(quarterback, team) {
  const base = QB_CONTINUITY_DRAFT_NEED[quarterback?.continuityState];
  if (!Number.isFinite(base)) return null;
  const starter = (quarterback.activeQuarterbacks || []).find((row) => row.starter);
  const succession = quarterback.continuityState === "CURRENT_VETERAN_STARTER_PRESENT"
    && Number(starter?.yearsExperience) >= QB_SUCCESSION_EXPERIENCE_YEARS;
  const continuity = succession ? 0.96 : base;
  const rating = Number(team?.qb);
  const ratingAdjustment = Number.isFinite(rating) ? Math.max(-0.08, Math.min(0.12, (rating - 5) * 0.03)) : 0;
  return {
    multiplier: Math.round(Math.max(0.6, Math.min(1.2, continuity + ratingAdjustment)) * 1000) / 1000,
    basis: succession ? "VETERAN_STARTER_SUCCESSION" : quarterback.continuityState,
    teamQbNeedRating: Number.isFinite(rating) ? rating : null,
  };
}

// BETA-11: clubs carry one kicker, one punter and one long snapper. A depth count of one is a
// filled position, not a need (the P28 depth heuristic scores it 6, i.e. a 1.08 multiplier for
// every club).
const SINGLE_SLOT_POSITIONS = new Set(["K", "P", "LS"]);

function combineNeedSignals({ position, needMultiplier, needSource, derivedNeedScore, currentNeedMultiplier, currentTeamContext, team }) {
  const need = Number.isFinite(needMultiplier) ? needMultiplier : 1;
  // Public team needs (starters, injuries, age, rookie contracts, production) are the newest
  // evidence; when present they replace the older static need rating instead of competing with it.
  const publicNeed = needSource === "publicTeamNeeds";
  const current = Number.isFinite(currentNeedMultiplier) ? currentNeedMultiplier : 1;
  const qbContext = String(position).toUpperCase() === "QB"
    && Number.isFinite(currentTeamContext?.quarterback?.draftNeedMultiplier);
  if (qbContext) {
    const draftNeed = resolveQuarterbackDraftNeed(currentTeamContext.quarterback, publicNeed ? { ...team, qb: derivedNeedScore } : team);
    if (draftNeed) return { combinedNeedMultiplier: draftNeed.multiplier, combinedNeedSource: `quarterbackDraftNeed:${draftNeed.basis}` };
    return { combinedNeedMultiplier: current, combinedNeedSource: "currentQuarterbackContext" };
  }
  if (SINGLE_SLOT_POSITIONS.has(String(position).toUpperCase())) {
    return { combinedNeedMultiplier: Math.min(1, Math.max(need, current)), combinedNeedSource: "singleSlotPosition" };
  }
  if (publicNeed) return { combinedNeedMultiplier: need, combinedNeedSource: "publicTeamNeeds" };
  return current >= need
    ? { combinedNeedMultiplier: current, combinedNeedSource: "currentTeamContext" }
    : { combinedNeedMultiplier: need, combinedNeedSource: "rosterNeed" };
}

// BETA-09B3E (owner-authorized): team needs, preferences and priorities are keyed by IOL
// and OT. Guards, centers and generic OL labels count toward IOL; LT/RT/T toward OT.
// Before this, OG/C/OL prospects matched no interior-line need.
const NEED_POSITION_ALIASES = { OL: "IOL", OG: "IOL", G: "IOL", LG: "IOL", RG: "IOL", C: "IOL", OC: "IOL", T: "OT", LT: "OT", RT: "OT" };

export function needPositionFor(position) {
  const key = String(position || "").trim().toUpperCase();
  return NEED_POSITION_ALIASES[key] || position;
}

function getPickRound(pick) {
  return pick?.round || pick?.draft_pick?.round || 1;
}

function convertNeedScoreToMultiplier(needScore) {
  if (typeof needScore !== "number") {
    return null;
  }

  return 1 + (needScore - 5) * 0.08;
}

// Public needs span 1-10 and average about 4 (most position groups are settled). Centered at 3.5
// with 0.05 per step, a typical group is neutral and the range (0.88-1.33) stays near the earlier signals.
const PUBLIC_NEED_CENTER = 3.5;
const PUBLIC_NEED_STEP = 0.05;

function getBestNeedMultiplier(position, teamAbbreviation) {
  const publicNeed = getPublicTeamNeed(position, teamAbbreviation);
  if (publicNeed) {
    return {
      needMultiplier: 1 + (publicNeed.need - PUBLIC_NEED_CENTER) * PUBLIC_NEED_STEP,
      derivedNeedScore: publicNeed.need,
      needSource: "publicTeamNeeds",
      needReasons: publicNeed.reasons,
    };
  }
  const currentContext = resolveP28CurrentTeamContext(teamAbbreviation);
  const currentDepthNeed = currentContext?.positionNeeds?.[position]?.needScore;
  if (typeof currentDepthNeed === "number") {
    return {
      needMultiplier: convertNeedScoreToMultiplier(currentDepthNeed),
      derivedNeedScore: currentDepthNeed,
      needSource: "currentRosterDepth",
    };
  }
  const derivedNeedScore = getDerivedPositionNeed(
    position,
    teamAbbreviation
  );

  if (typeof derivedNeedScore === "number") {
    return {
      needMultiplier: convertNeedScoreToMultiplier(derivedNeedScore),
      derivedNeedScore,
      needSource: "derivedRoster",
    };
  }

  return {
    needMultiplier: getNeedMultiplier(position, teamAbbreviation),
    derivedNeedScore: null,
    needSource: "staticFallback",
  };
}

// BETA-12: a generic "DB" prospect (source lists him as DB, not CB or S) had no need key, so every
// club, CB need 10 or 3, scored him at neutral need 1.00. He is now evaluated against the club's
// stronger secondary need (CB or S). Position value stays the DB value; no position is invented.
const SECONDARY_NEED_POSITIONS = ["CB", "S"];

export function getTeamFitMultiplier(input) {
  const position = String(input?.evaluatedPlayer?.position || "").trim().toUpperCase();
  if (position !== "DB") return getSinglePositionTeamFit(input);
  const candidates = SECONDARY_NEED_POSITIONS.map((needPosition) => ({
    needPosition,
    fit: getSinglePositionTeamFit({ ...input, evaluatedPlayer: { ...input.evaluatedPlayer, position: needPosition } }),
  }));
  const needOf = (fit) => (Number.isFinite(fit.combinedNeedMultiplier) ? fit.combinedNeedMultiplier : fit.needMultiplier);
  const best = candidates.reduce((top, row) => (needOf(row.fit) > needOf(top.fit) ? row : top));
  const ownFit = getSinglePositionTeamFit(input);
  return {
    ...best.fit,
    positionValue: ownFit.positionValue,
    duplicatePositionMultiplier: Math.min(ownFit.duplicatePositionMultiplier, best.fit.duplicatePositionMultiplier),
    resolvedNeedPosition: best.needPosition,
  };
}

function getSinglePositionTeamFit({
  evaluatedPlayer,
  team,
  teamAIProfile,
  pick,
  positionsDrafted,
}) {
  const teamAbbreviation = getTeamAbbreviation(team);
  const position = evaluatedPlayer?.position || "UNKNOWN";
  const needPosition = needPositionFor(position);

  const boardRank = getMarketOrdinal(evaluatedPlayer);
  const positionValue = getStandingPositionValue(position, { boardRank: Number.isFinite(boardRank) ? boardRank : null, round: getPickRound(pick) });

  const {
    needMultiplier,
    derivedNeedScore,
    needSource,
    needReasons,
  } = getBestNeedMultiplier(needPosition, teamAbbreviation);

  const currentNeedMultiplier = getCurrentNeedMultiplier(
    needPosition,
    team
  );
  const currentTeamContext = getCurrentTeamPositionContext(needPosition, team);

  const tierMultiplier = getTierMultiplier(evaluatedPlayer);

  const positionPreference = getPositionPreference(
    teamAbbreviation,
    needPosition
  );

  const positionPreferenceMultiplier =
    1 + (positionPreference - 5) * 0.04;

  const archetypeMultiplier = getArchetypeFitBonus(
    teamAbbreviation,
    evaluatedPlayer
  );

  let duplicatePositionMultiplier = 1;

  const normalizedPosition = String(position).trim().toUpperCase();
  const positionAliases = { DE: "EDGE", DL: "DT", ...NEED_POSITION_ALIASES };
  const draftedPosition = positionAliases[normalizedPosition] || normalizedPosition;
  const drafted = positionsDrafted instanceof Set
    ? [...positionsDrafted].some((value) => {
        const key = String(value).trim().toUpperCase();
        return (positionAliases[key] || key) === draftedPosition;
      })
    : false;
  if (drafted) {
    const isPremiumPosition = [
      "QB",
      "WR",
      "OT",
      "DE",
      "DT",
      "EDGE",
      "CB",
    ].includes(position);

    duplicatePositionMultiplier =
      isPremiumPosition && teamAIProfile?.bpaPreference >= 8
        ? 0.65
        : 0.35;
  }

  const roundMultiplier = getPickRound(pick) >= 4 ? 0.96 : 1;
  const { combinedNeedMultiplier, combinedNeedSource } = combineNeedSignals({
    position: needPosition,
    needMultiplier,
    needSource,
    derivedNeedScore,
    currentNeedMultiplier,
    currentTeamContext,
    team,
  });

  return {
    teamAbbreviation,
    combinedNeedMultiplier,
    combinedNeedSource,
    positionValue,

    needMultiplier,
    derivedNeedScore,
    needSource,
    needReasons: needReasons || null,

    currentNeedMultiplier,
    currentTeamContext,
    tierMultiplier,
    positionPreferenceMultiplier,
    archetypeMultiplier,
    duplicatePositionMultiplier,
    roundMultiplier,
  };
}
