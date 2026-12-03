// src/engines/TeamFitEngine.js

import { getPositionValue } from "./PositionValues";
import { getNeedMultiplier } from "./TeamNeeds";
import { getCurrentNeedMultiplier, getCurrentTeamPositionContext } from "./TeamContextEngine";
import { getTierMultiplier } from "./PlayerTiers";
import { getDerivedPositionNeed } from "./DerivedTeamNeedsEngine";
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
function combineNeedSignals({ position, needMultiplier, currentNeedMultiplier, currentTeamContext }) {
  const need = Number.isFinite(needMultiplier) ? needMultiplier : 1;
  const current = Number.isFinite(currentNeedMultiplier) ? currentNeedMultiplier : 1;
  const qbContext = String(position).toUpperCase() === "QB"
    && Number.isFinite(currentTeamContext?.quarterback?.draftNeedMultiplier);
  if (qbContext) return { combinedNeedMultiplier: current, combinedNeedSource: "currentQuarterbackContext" };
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

function getBestNeedMultiplier(position, teamAbbreviation) {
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

export function getTeamFitMultiplier({
  evaluatedPlayer,
  team,
  teamAIProfile,
  pick,
  positionsDrafted,
}) {
  const teamAbbreviation = getTeamAbbreviation(team);
  const position = evaluatedPlayer?.position || "UNKNOWN";
  const needPosition = needPositionFor(position);

  const positionValue = getPositionValue(position);

  const {
    needMultiplier,
    derivedNeedScore,
    needSource,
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
    currentNeedMultiplier,
    currentTeamContext,
  });

  return {
    teamAbbreviation,
    combinedNeedMultiplier,
    combinedNeedSource,
    positionValue,

    needMultiplier,
    derivedNeedScore,
    needSource,

    currentNeedMultiplier,
    currentTeamContext,
    tierMultiplier,
    positionPreferenceMultiplier,
    archetypeMultiplier,
    duplicatePositionMultiplier,
    roundMultiplier,
  };
}
