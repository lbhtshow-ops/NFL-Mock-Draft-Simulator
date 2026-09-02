/**
 * MDS Trade Intelligence Engine â€” RC2 team-context boundary.
 *
 * Ownership: Mock Draft Simulator.
 * FIE may supply football context in later governed integrations, but MDS owns
 * draft-asset valuation, trade leverage, acceptance, and draft-management decisions.
 */

import { defaultTeamAIProfile, getTeamAIProfile } from "../TeamProfiles.js";
import { getTeamProfile } from "../../components/draftV3/WarRoom/WarRoomData.js";

export const MDS_TRADE_INTELLIGENCE_VERSION = "MDS-TRADE-INTELLIGENCE-V1.1-RC1";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

function resolveTeamContext(team) {
  const ai = team ? getTeamAIProfile(team) : defaultTeamAIProfile;
  const abbreviation = team?.abbreviation || team?.abbr || team?.code || null;
  const warRoom = abbreviation ? getTeamProfile(abbreviation) : null;

  return {
    team: team?.name || warRoom?.name || "Unknown team",
    abbreviation: abbreviation || warRoom?.abbreviation || null,
    teamBuildingStyle: ai.teamBuildingStyle,
    competitiveWindow: ai.competitiveWindow,
    aggression: ai.aggression,
    tradeUpWillingness: ai.tradeUpWillingness,
    tradeDownWillingness: ai.tradeDownWillingness,
    premiumPickProtection: ai.premiumPickProtection,
    futurePickValue: ai.futurePickValue,
    positionalPriorities: ai.positionalPriorities || {},
    needs: Array.isArray(warRoom?.needs) ? warRoom.needs : [],
  };
}

export function getMDSTradePickValue(pick, tradeValueChart) {
  if (!pick?.draft_pick) return 0;

  if (pick.isFuturePick) {
    const futurePickValues = {
      1: 40, 2: 72, 3: 112, 4: 152, 5: 190, 6: 225, 7: 255,
    };
    const discountedPickNumber = futurePickValues[pick.draft_pick.round];
    return tradeValueChart?.[2025]?.[discountedPickNumber] || 0;
  }

  return tradeValueChart?.[2025]?.[pick.draft_pick.pick_number] || 0;
}

function bestCurrentPick(picks) {
  const values = picks
    .filter((pick) => !pick.isFuturePick && Number.isFinite(pick?.draft_pick?.pick_number))
    .map((pick) => pick.draft_pick.pick_number);
  return values.length ? Math.min(...values) : Infinity;
}

function futureAssetCount(picks) {
  return picks.filter((pick) => pick?.isFuturePick).length;
}

function buildCpuPolicy({
  cpuContext,
  cpuMovesUp,
  userMovesUp,
  cpuBestPick,
  userBestPick,
  cpuPicks,
  userPicks,
}) {
  const reasons = [];
  const moveDistance = Number.isFinite(cpuBestPick) && Number.isFinite(userBestPick)
    ? Math.abs(cpuBestPick - userBestPick)
    : 0;

  // Baseline market-value protection. Positive means CPU requires extra value.
  let requiredEdgePercent = 0;

  if (userMovesUp) {
    // CPU is being asked to move down. A team willing to move down asks for less
    // premium; premium-pick protection and large drops ask for more.
    requiredEdgePercent = 4;
    requiredEdgePercent += (cpuContext.premiumPickProtection - 6) * 0.8;
    requiredEdgePercent -= (cpuContext.tradeDownWillingness - 5) * 0.7;
    requiredEdgePercent += Math.min(4, moveDistance * 0.12);

    if (cpuBestPick <= 10) {
      requiredEdgePercent += 3;
      reasons.push("CPU is protecting a top-10 draft asset.");
    } else if (cpuBestPick <= 32) {
      requiredEdgePercent += 1.5;
      reasons.push("CPU is protecting a first-round draft asset.");
    }

    if (cpuContext.tradeDownWillingness >= 7) {
      reasons.push("CPU profile is comfortable trading down.");
    } else if (cpuContext.tradeDownWillingness <= 4) {
      reasons.push("CPU profile is reluctant to trade down.");
    }
  } else if (cpuMovesUp) {
    // CPU is the club moving up. Aggression and trade-up willingness permit a
    // controlled overpay, while premium-pick protection constrains it.
    const allowedOverpay =
      3 +
      (cpuContext.tradeUpWillingness - 5) * 1.0 +
      (cpuContext.aggression - 5) * 0.6 -
      (cpuContext.premiumPickProtection - 6) * 0.5;

    requiredEdgePercent = -clamp(allowedOverpay, 0, 10);

    if (cpuContext.tradeUpWillingness >= 7) {
      reasons.push("CPU profile supports an aggressive move up.");
    } else if (cpuContext.tradeUpWillingness <= 4) {
      reasons.push("CPU profile is conservative about moving up.");
    }
  }

  const cpuFutureOut = futureAssetCount(cpuPicks);
  const cpuFutureIn = futureAssetCount(userPicks);
  if (cpuFutureOut > cpuFutureIn) {
    const futureProtection = (cpuContext.futurePickValue - 5) * 0.6;
    requiredEdgePercent += futureProtection;
    if (cpuContext.futurePickValue >= 7) {
      reasons.push("CPU places elevated value on retaining future draft capital.");
    }
  } else if (cpuFutureIn > cpuFutureOut && cpuContext.futurePickValue >= 7) {
    requiredEdgePercent -= 1;
    reasons.push("Incoming future draft capital fits the CPU profile.");
  }

  if (cpuContext.competitiveWindow === "contender" && cpuContext.aggression >= 7 && cpuMovesUp) {
    requiredEdgePercent -= 1;
    reasons.push("Contender window increases tolerance for a targeted move up.");
  }

  return {
    requiredEdgePercent: round1(clamp(requiredEdgePercent, -10, 15)),
    moveDistance,
    reasons,
  };
}

export function evaluateMDSTrade(
  userPicks = [],
  cpuPicks = [],
  tradeValueChart = {},
  context = {}
) {
  const sumValues = (picks) =>
    picks.reduce((sum, pick) => sum + getMDSTradePickValue(pick, tradeValueChart), 0);

  const userGivesValue = sumValues(userPicks);
  const cpuGivesValue = sumValues(cpuPicks);
  const userBestPick = bestCurrentPick(userPicks);
  const cpuBestPick = bestCurrentPick(cpuPicks);

  const userMovesUp = Number.isFinite(userBestPick) && Number.isFinite(cpuBestPick) && cpuBestPick < userBestPick;
  const cpuMovesUp = Number.isFinite(userBestPick) && Number.isFinite(cpuBestPick) && userBestPick < cpuBestPick;
  const difference = Math.abs(userGivesValue - cpuGivesValue);
  const largerTotal = Math.max(userGivesValue, cpuGivesValue);
  const percentDifference = largerTotal === 0 ? 100 : (difference / largerTotal) * 100;

  const hasExplicitTeamContext = Boolean(
    context?.userTeam || context?.cpuTeam
  );

  const userContext = resolveTeamContext(context.userTeam);
  const cpuContext = resolveTeamContext(context.cpuTeam);

  const cpuPolicy = hasExplicitTeamContext
    ? buildCpuPolicy({
        cpuContext,
        cpuMovesUp,
        userMovesUp,
        cpuBestPick,
        userBestPick,
        cpuPicks,
        userPicks,
      })
    : {
        requiredEdgePercent: 0,
        moveDistance:
          Number.isFinite(cpuBestPick) &&
          Number.isFinite(userBestPick)
            ? Math.abs(cpuBestPick - userBestPick)
            : 0,
        reasons: [
          "Legacy market-value policy preserved because explicit team context was not supplied.",
        ],
      };

  const cpuNetValue = userGivesValue - cpuGivesValue;
  const cpuEdgePercent =
    cpuGivesValue > 0
      ? (cpuNetValue / cpuGivesValue) * 100
      : -100;

  /*
   * Bilateral market safeguard:
   *
   * A team moving up cannot use favorable-side value as justification
   * for an extreme underpayment. Team-context intelligence may create
   * controlled negotiating tolerance, but it cannot erase the market
   * value of the premium asset being acquired.
   */
  const legacyMarketTolerancePercent = 10;

  const withinBilateralMarketTolerance =
    percentDifference <= legacyMarketTolerancePercent;

  const contextualCpuMoveUpTolerance =
    hasExplicitTeamContext &&
    cpuMovesUp &&
    percentDifference <=
      clamp(
        legacyMarketTolerancePercent +
          Math.max(0, -cpuPolicy.requiredEdgePercent),
        legacyMarketTolerancePercent,
        20
      );

  const marketSafeguardSatisfied =
    withinBilateralMarketTolerance ||
    contextualCpuMoveUpTolerance;

  const meetsCpuPolicy =
    cpuEdgePercent >= cpuPolicy.requiredEdgePercent &&
    marketSafeguardSatisfied;

  let verdict = "Rejected";
  let acceptedByCpu = false;
  const reasons = [...cpuPolicy.reasons];

  if (!userPicks.length || !cpuPicks.length || userGivesValue <= 0 || cpuGivesValue <= 0) {
    reasons.push("Both teams must exchange valid draft value.");
  } else if (meetsCpuPolicy) {
    acceptedByCpu = true;
    if (Math.abs(cpuEdgePercent) <= 2) verdict = "Fair";
    else if (cpuEdgePercent > 2) verdict = "CPU Favored";
    else verdict = "Acceptable";
    reasons.push(
      `Offer clears the CPU decision threshold (${round1(cpuEdgePercent)}% value edge vs. ${cpuPolicy.requiredEdgePercent}% required).`
    );
  } else {
    reasons.push(
      `Offer misses the CPU decision threshold (${round1(cpuEdgePercent)}% value edge vs. ${cpuPolicy.requiredEdgePercent}% required).`
    );
  }

  return {
    team1Total: userGivesValue,
    team2Total: cpuGivesValue,
    userGivesValue,
    cpuGivesValue,
    userBestPick,
    cpuBestPick,
    userMovesUp,
    cpuMovesUp,
    difference,
    percentDifference,
    verdict,
    acceptedByCpu,
    decision: acceptedByCpu ? "ACCEPT" : "REJECT",
    marketAssessment: {
      cpuEdgePercent: round1(cpuEdgePercent),
      percentDifference: round1(percentDifference),
    },
    teamContextAssessment: {
      user: userContext,
      cpu: cpuContext,
    },
    leverageAssessment: {
      moveDirection: userMovesUp ? "USER_MOVES_UP" : cpuMovesUp ? "CPU_MOVES_UP" : "LATERAL_OR_FUTURE",
      moveDistance: cpuPolicy.moveDistance,
      requiredCpuEdgePercent: cpuPolicy.requiredEdgePercent,
      meetsCpuPolicy,
    },
    reasons,
  };
}
