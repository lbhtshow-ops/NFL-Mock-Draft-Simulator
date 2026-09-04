/**
 * MDS Trade Intelligence Engine Ã¢â‚¬â€ RC2 team-context boundary.
 *
 * Ownership: Mock Draft Simulator.
 * FIE may supply football context in later governed integrations, but MDS owns
 * draft-asset valuation, trade leverage, acceptance, and draft-management decisions.
 */

import { defaultTeamAIProfile, getTeamAIProfile } from "../TeamProfiles.js";
import { getTeamProfile } from "../../components/draftV3/WarRoom/WarRoomData.js";

export const MDS_TRADE_INTELLIGENCE_VERSION = "MDS-TRADE-INTELLIGENCE-V1.2-RC1";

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


function prospectName(player) {
  return player?.name || player?.player || "Unknown prospect";
}

function prospectRank(player, fallbackIndex) {
  const candidates = [
    player?.rank,
    player?.consensusRank,
    player?.consensus_rank,
    player?.bigBoardRank,
    player?.big_board_rank,
  ];
  const resolved = candidates.find((value) => Number.isFinite(Number(value)));
  return resolved == null ? fallbackIndex + 1 : Number(resolved);
}

function prospectGrade(player) {
  const value = Number(player?.grade ?? player?.overallGrade ?? player?.overall_grade);
  return Number.isFinite(value) ? value : null;
}

function normalizeProspectPosition(position) {
  if (position === "DE") return "EDGE";
  if (position === "DL") return "DT";
  if (position === "OL") return "IOL";
  return position || null;
}

function positionPriority(context, position) {
  if (!position) return 0;
  const priorities = context?.positionalPriorities || {};
  if (Number.isFinite(Number(priorities[position]))) return Number(priorities[position]);

  const aliases = {
    EDGE: ["DE"],
    DT: ["DL"],
    IOL: ["OL"],
  };
  for (const alias of aliases[position] || []) {
    if (Number.isFinite(Number(priorities[alias]))) return Number(priorities[alias]);
  }
  return 0;
}

function needPriority(context, position) {
  if (!position || !Array.isArray(context?.needs)) return 0;
  const index = context.needs.findIndex((need) => {
    const value = typeof need === "string"
      ? need
      : need?.position || need?.pos || need?.code || need?.name;
    return normalizeProspectPosition(value) === position;
  });
  if (index < 0) return 0;
  return Math.max(1, 5 - index);
}

function buildProspectOpportunity({
  availablePlayers = [],
  cpuContext,
  cpuMovesUp,
  cpuBestPick,
  userBestPick,
}) {
  if (!cpuMovesUp || !Array.isArray(availablePlayers) || !availablePlayers.length) {
    return {
      available: false,
      influencePercent: 0,
      targetProspect: null,
      alternativeProspect: null,
      reasons: [],
      limitations: ["Prospect opportunity requires a CPU move-up and an available prospect pool."],
    };
  }

  const ordered = availablePlayers
    .map((player, index) => ({
      player,
      rank: prospectRank(player, index),
      grade: prospectGrade(player),
      position: normalizeProspectPosition(player?.position),
    }))
    .sort((a, b) => a.rank - b.rank);

  const targetWindow = ordered.filter((entry) => entry.rank <= userBestPick);
  const target = targetWindow[targetWindow.length - 1] || ordered[0] || null;
  if (!target) {
    return {
      available: false,
      influencePercent: 0,
      targetProspect: null,
      alternativeProspect: null,
      reasons: [],
      limitations: ["No target prospect could be resolved for the acquired pick."],
    };
  }

  const samePositionAlternatives = ordered.filter(
    (entry) =>
      entry.position === target.position &&
      entry.rank > userBestPick &&
      entry.rank <= cpuBestPick
  );
  const alternative = samePositionAlternatives[0] || null;

  const priority = positionPriority(cpuContext, target.position);
  const need = needPriority(cpuContext, target.position);
  const gradeDrop = target.grade != null && alternative?.grade != null
    ? Math.max(0, target.grade - alternative.grade)
    : null;
  const rankGap = alternative ? Math.max(0, alternative.rank - target.rank) : null;

  let influencePercent = 0;
  const reasons = [];

  if (priority >= 8) {
    influencePercent += 2;
    reasons.push(`${target.position} is a premium organizational priority for the CPU.`);
  }
  if (need >= 3) {
    influencePercent += 2;
    reasons.push(`${target.position} addresses a high-priority team need.`);
  }

  if (!alternative) {
    influencePercent += 3;
    reasons.push(`No comparable ${target.position} prospect is projected to remain through the CPU's current pick.`);
  } else if ((gradeDrop != null && gradeDrop >= 2) || (rankGap != null && rankGap >= 8)) {
    influencePercent += 2;
    reasons.push(`The ${target.position} tier drops meaningfully before the CPU's current pick.`);
  } else {
    influencePercent -= 2;
    reasons.push(`A comparable ${target.position} option is projected to remain near the CPU's current pick.`);
  }

  influencePercent = clamp(influencePercent, -3, 7);

  return {
    available: true,
    influencePercent,
    targetProspect: {
      id: target.player?.id ?? null,
      name: prospectName(target.player),
      position: target.position,
      rank: target.rank,
      grade: target.grade,
    },
    alternativeProspect: alternative
      ? {
          id: alternative.player?.id ?? null,
          name: prospectName(alternative.player),
          position: alternative.position,
          rank: alternative.rank,
          grade: alternative.grade,
        }
      : null,
    scarcity: {
      samePositionAlternativesBeforeCurrentPick: samePositionAlternatives.length,
      rankGap,
      gradeDrop,
      positionPriority: priority,
      needPriority: need,
    },
    reasons,
    limitations: [
      "RC3 scarcity is derived from the current MDS available board, ranking/grade metadata, and existing team priorities.",
      "Canonical FIE does not select prospects or own trade acceptance.",
    ],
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

  const prospectOpportunity = buildProspectOpportunity({
    availablePlayers: context?.availablePlayers,
    cpuContext,
    cpuMovesUp,
    cpuBestPick,
    userBestPick,
  });

  if (prospectOpportunity.available) {
    if (prospectOpportunity.influencePercent !== 0) {
      cpuPolicy.requiredEdgePercent = round1(
        clamp(
          cpuPolicy.requiredEdgePercent - prospectOpportunity.influencePercent,
          -12,
          15
        )
      );
    }

    cpuPolicy.reasons.push(...prospectOpportunity.reasons);
  }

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

  /*
   * Proposal-direction safeguard:
   *
   * A user-initiated proposal may voluntarily give the CPU a large
   * market-value advantage. Once that offer clears the CPU policy
   * threshold, bilateral fairness must not reject it merely because
   * it is unusually favorable to the CPU.
   *
   * CPU-generated proposals retain bilateral protection so the CPU
   * cannot manufacture an extreme underpay to acquire a premium pick.
   */
  const userInitiatedProposal =
    context?.proposalInitiator === "USER";

  const favorableUserProposalClearsCpuPolicy =
    userInitiatedProposal &&
    cpuEdgePercent >= cpuPolicy.requiredEdgePercent;

  const marketSafeguardSatisfied =
    favorableUserProposalClearsCpuPolicy ||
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
    prospectOpportunityAssessment: prospectOpportunity,
    reasons,
  };
}
