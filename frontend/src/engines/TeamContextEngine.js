// src/engines/TeamContextEngine.js

import { getTeamContext } from "../data/footballIntelligence/teamContext/teamContextIndex.js";
import { resolveP28CurrentTeamContext } from "../data/footballIntelligence/nfl/teamContext/P28CurrentTeamContext.js";
import { resolveNflFranchiseCode } from "../utils/nflTeamAbbreviations.js";

const teamNameToId = {
  Ravens: "BAL",
};

const normalizePosition = (position) => {
  if (position === "DE") return "EDGE";
  if (position === "DT") return "DL";
  return position;
};

export function getCurrentTeamNeed(position, team) {
  if (!position || !team) return 5;

  const teamId = teamNameToId[team?.name] || resolveNflFranchiseCode(team);
  const normalizedPosition = normalizePosition(position);

  if (teamId) {
    const context = getTeamContext(teamId);

    const urgentNeed = context.urgentNeeds?.find(
      (need) => need.position === normalizedPosition
    );

    if (urgentNeed) {
      return Math.max(1, urgentNeed.priority);
    }

    const futureNeed = context.futureNeeds?.find(
      (need) => need.position === normalizedPosition
    );

    if (futureNeed) {
      return Math.max(1, futureNeed.priority * 0.75);
    }
  }

  const rawNeed = team[position.toLowerCase()];

  if (typeof rawNeed === "number") {
    return rawNeed;
  }

  return 5;
}

export function getCurrentNeedMultiplier(position, team) {
  const teamId = teamNameToId[team?.name] || resolveNflFranchiseCode(team);
  const normalizedPosition = normalizePosition(position);
  const currentContext = resolveP28CurrentTeamContext(teamId);
  if (normalizedPosition === "QB" && Number.isFinite(currentContext?.quarterback?.draftNeedMultiplier)) {
    return currentContext.quarterback.draftNeedMultiplier;
  }
  const need = getCurrentTeamNeed(position, team);

  if (need >= 9) return 1.18;
  if (need >= 8) return 1.14;
  if (need >= 7) return 1.1;
  if (need >= 6) return 1.05;
  if (need <= 2) return 0.9;
  if (need <= 3) return 0.95;

  return 1;
}

export function getCurrentTeamPositionContext(position, team) {
  const teamId = teamNameToId[team?.name] || resolveNflFranchiseCode(team);
  const context = resolveP28CurrentTeamContext(teamId);
  if (!context) return null;
  return normalizePosition(position) === "QB"
    ? { team: context.team, throughWeek: context.throughWeek, quarterback: context.quarterback, provenance: context.provenance }
    : { team: context.team, throughWeek: context.throughWeek, rosterState: context.rosterState, depthState: context.depthState, provenance: context.provenance };
}

export function getTeamContextSummary(teamId) {
  return getTeamContext(teamId);
}
