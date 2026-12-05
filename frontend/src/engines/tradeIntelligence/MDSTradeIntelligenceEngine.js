import {
  resolveLeadershipTradePrior,
  leadershipTradeAdjustment
} from "./P28LeadershipTradeCalibration.js";
import {
  resolveNFLTeamOrganizationalKnowledge
} from "../teamIntelligence/context/organization/NFLTeamOrganizationalKnowledgeService.js";

/**
 * MDS Trade Intelligence Engine Ã¢â‚¬â€ RC2 team-context boundary.
 *
 * Ownership: Mock Draft Simulator.
 * FIE may supply football context in later governed integrations, but MDS owns
 * draft-asset valuation, trade leverage, acceptance, and draft-management decisions.
 */

import { defaultTeamAIProfile, getTeamAIProfile } from "../TeamProfiles.js";
import { getTeamProfile } from "../../components/draftV3/WarRoom/WarRoomData.js";

import {
  resolveHistoricalTradePrior,
  historicalTradeAdjustment
} from "./P28HistoricalTradeCalibration.js";

import {
  resolveMarketTradeThreshold
} from "./P28DraftDayMarketCalibration.js";

import { resolveNflFranchiseCode } from "../../utils/nflTeamAbbreviations.js";

export const MDS_TRADE_INTELLIGENCE_VERSION = "MDS-TRADE-INTELLIGENCE-V1.13-BETA12";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

/*
 * BETA-10: simulator team records carry the nickname only ("Eagles") and no
 * abbreviation. Without a franchise code the engine resolved no historical prior,
 * leadership-tenure prior, team needs or organizational context, so every CPU club
 * traded as a generic team and could never justify a move up. Resolve the code
 * strictly (never from a numeric id) and attach it before any lookup.
 */
export function withMDSFranchiseCode(team) {
  if (!team || typeof team !== "object" || team.abbreviation) return team;
  const code = resolveNflFranchiseCode(team);
  return code ? { ...team, abbreviation: code } : team;
}

export function resolveMDSLeadershipPackageAdjustment({ team, moveDirection = "NEUTRAL", futureIn = 0, futureOut = 0 }) {
  const code = String(resolveNflFranchiseCode(team) || team?.abbreviation || team?.abbr || team?.code || (typeof team === "string" ? team : "") || "").trim().toUpperCase();
  const prior = resolveLeadershipTradePrior(code);
  if (prior?.classification !== "OBSERVED_FRANCHISE_ACTIVITY_DURING_DOCUMENTED_GM_TENURE" || prior.sample < 5) {
    return Object.freeze({ scoreAdjustment: 0, prior, classification: "NEUTRAL_INSUFFICIENT_EVIDENCE" });
  }
  const weight = Math.min(0.65, prior.sample / (prior.sample + 10));
  const direction = moveDirection === "UP" ? 1 : moveDirection === "DOWN" ? -1 : 0;
  const boundedFutureDelta = clamp(Number(futureIn || 0) - Number(futureOut || 0), -3, 3);
  const scoreAdjustment = clamp(
    -direction * Number(prior.direction || 0) * 1.5 * weight -
      Number(prior.futurePreference || 0) * boundedFutureDelta * 0.75 * weight,
    -1.5,
    1.5
  );
  return Object.freeze({ scoreAdjustment, prior, weight, classification: "BOUNDED_DOCUMENTED_TENURE_ACTIVITY" });
}

/*
 * P28 organizational trade context.
 *
 * Leadership identity is not behavioral evidence.
 * Historical franchise behavior remains independently calibrated.
 * Unsupported current-regime numerical adjustments remain neutral.
 */

const organizationalTradeContextCache = new Map();

export function resolveMDSOrganizationalTradeContext(team) {
  const historicalPrior = resolveHistoricalTradePrior(team);

  const rawCode =
    historicalPrior.code ||
    team?.abbreviation ||
    team?.abbr ||
    team?.code ||
    "";

  const code = String(rawCode).trim().toUpperCase();

  if (organizationalTradeContextCache.has(code)) {
    return organizationalTradeContextCache.get(code);
  }

  let knowledge = null;

  if (code) {
    try {
      knowledge = resolveNFLTeamOrganizationalKnowledge({
        team: code,
        season: 2026
      });
    } catch {
      knowledge = null;
    }
  }

  const organization =
    knowledge?.team === code
      ? knowledge.organization
      : null;

  const leadership = organization?.leadership || {};

  const projectLeader = entry => {
    if (!entry?.displayName || !entry?.sourceId) {
      return null;
    }

    return {
      displayName: entry.displayName,
      personRef: entry.personRef ?? null,
      role: entry.role ?? null,
      title: entry.title ?? null,
      authorityScopes: entry.authorityScopes || [],
      effectiveFrom: entry.effectiveFrom ?? null,
      effectiveTo: entry.effectiveTo ?? null,
      verifiedAt: entry.verifiedAt ?? null,
      confidence: entry.confidence ?? null,
      sourceId: entry.sourceId,
      sourceType: entry.sourceType ?? null,
    };
  };

  const generalManager = projectLeader(
    leadership.generalManager
  );

  const headCoach = projectLeader(
    leadership.headCoach
  );

  const decisionMakers = Array.isArray(
    organization?.decisionMakers
  )
    ? organization.decisionMakers
        .map(projectLeader)
        .filter(Boolean)
    : [];

  const tenureTradePrior = resolveLeadershipTradePrior(code);
  const tenureSupported = tenureTradePrior?.classification === "OBSERVED_FRANCHISE_ACTIVITY_DURING_DOCUMENTED_GM_TENURE";
  const result = {
    version: "P28-ORGANIZATIONAL-TRADE-CONTEXT-V1",
    team: code || null,
    season: 2026,

    leadership: {
      generalManager,
      headCoach,
      decisionMakers,
    },

    evidenceStatus:
      knowledge?.evidenceStatus || "UNAVAILABLE",

    freshness: knowledge?.freshness ?? null,

    historicalFranchiseBehavior: {
      ...historicalPrior,
      classification: "HISTORICAL_FRANCHISE_PRIOR",
    },

    currentRegimeBehavior: {
      tenureTradePrior,
      classification: tenureSupported ? tenureTradePrior.classification : "INSUFFICIENT_BEHAVIORAL_EVIDENCE",
      verified: tenureSupported,
      thresholdAdjustment: 0,
      tradeUpAdjustment: 0,
      tradeDownAdjustment: 0,
      futureCapitalAdjustment: 0,
    },

    evidenceReferences: [...new Set(
      [
        generalManager?.sourceId,
        headCoach?.sourceId,
        ...decisionMakers.map(entry => entry.sourceId),
      ].filter(Boolean)
    )],

    limitations: [
      "Leadership identity does not establish trade behavior.",
      "Historical franchise behavior is not attributed to current executives.",
      "Documented tenure activity may inform bounded simulation preferences; individual executive intent is not established.",
    ],
  };

  organizationalTradeContextCache.set(code, result);

  return result;
}

function resolveTeamContext(team) {
  const ai = team
    ? getTeamAIProfile(team)
    : defaultTeamAIProfile;

  const organizationalContext =
    resolveMDSOrganizationalTradeContext(team);

  const historicalPrior =
    organizationalContext.historicalFranchiseBehavior;

  const abbreviation =
    organizationalContext.team ||
    team?.abbreviation ||
    team?.abbr ||
    team?.code ||
    null;

  const warRoom = abbreviation
    ? getTeamProfile(abbreviation)
    : null;

  // War Room has a default-team fallback.
  // Never use another franchise's needs.
  const matchingWarRoom =
    warRoom?.abbreviation === abbreviation
      ? warRoom
      : null;

  return {
    team:
      team?.name ||
      matchingWarRoom?.name ||
      "Unknown team",

    abbreviation,
    historicalPrior,
    leadershipPrior: organizationalContext.currentRegimeBehavior.tenureTradePrior,
    organizationalContext,

    teamBuildingStyle: ai.teamBuildingStyle,
    competitiveWindow: ai.competitiveWindow,

    // Unsupported personality ratings are not treated
    // as verified current-front-office preferences.
    aggression: 5,
    tradeUpWillingness: 5,
    tradeDownWillingness: 5,
    premiumPickProtection: 5,
    futurePickValue: 5,

    positionalPriorities: ai.positionalPriorities || {},

    needs: Array.isArray(matchingWarRoom?.needs)
      ? matchingWarRoom.needs
      : [],

    contextClassification: {
      leadership: "CANONICAL_ORGANIZATIONAL_CONTEXT",
      franchiseBehavior: "HISTORICAL_FRANCHISE_PRIOR",
      currentRegimeBehavior: "TENURE_ACTIVITY_WHEN_SUPPORTED",
      rosterContext: "TRANSITIONAL_SIMULATION_CONTEXT",
    },
  };
}

/*
 * P28 draft capital valuation.
 *
 * Known positions use the existing market chart.
 * Unknown positions use the average value of their round.
 * Future assets receive a time discount.
 * Positions beyond the chart use a positive declining tail.
 *
 * This is a provisional market baseline, not a historically
 * calibrated trade-price model or a prospect ability grade.
 */
const tradeChartEntriesCache = new WeakMap();

function getCachedTradeChartEntries(chart) {
  const cached = tradeChartEntriesCache.get(chart);
  if (cached) return cached;

  const entries = Object.entries(chart)
    .map(([position, value]) => [
      Number(position),
      Number(value)
    ])
    .filter(([position, value]) =>
      Number.isInteger(position) &&
      position > 0 &&
      Number.isFinite(value) &&
      value > 0
    )
    .sort((a, b) => a[0] - b[0]);

  tradeChartEntriesCache.set(chart, entries);
  return entries;
}

// Overall pick range of each round with compensatory picks (2026 reference order, 257 selections).
export const TYPICAL_ROUND_LAYOUT = Object.freeze([[1, 32], [33, 64], [65, 100], [101, 138], [139, 180], [181, 216], [217, 257]]);

export function getMDSTradePickValue(pick, tradeValueChart) {
  const asset = pick?.draft_pick;
  const chart = tradeValueChart?.[2025];

  if (!asset || !chart) return 0;

  const round = Number(asset.round);

  if (!Number.isInteger(round) || round < 1 || round > 7) {
    return 0;
  }

  const entries = getCachedTradeChartEntries(chart);

  if (!entries.length) return 0;

  const last = entries[entries.length - 1];

  const valueAtPosition = (position) => {
    const exact = Number(chart[position]);

    if (Number.isFinite(exact) && exact > 0) {
      return exact;
    }

    if (position > last[0]) {
      return Math.max(
        0.5,
        last[1] * Math.pow(0.985, position - last[0])
      );
    }

    return 0;
  };

  const knownPosition =
    asset.pick_number !== null &&
    asset.pick_number !== undefined &&
    Number.isInteger(Number(asset.pick_number)) &&
    Number(asset.pick_number) > 0;

  let value;

  if (knownPosition && !pick.isFuturePick) {
    value = valueAtPosition(Number(asset.pick_number));
  } else {
    // BETA-12: a pick without a known position (a future pick) is valued over its round's
    // actual layout. The former nominal 32-per-round layout ignored compensatory picks, so a
    // future 7th was averaged over picks 193-224 (actual 6th-round slots): 3.17x the current
    // 7th-round average instead of 0.75x, and a future 6th 1.30x. Rounds 1-2 are unchanged.
    const [start, end] = TYPICAL_ROUND_LAYOUT[round - 1];
    const values = [];

    for (let position = start; position <= end; position += 1) {
      values.push(valueAtPosition(position));
    }

    if (values.some(entry => entry <= 0)) return 0;

    value = values.reduce((sum, entry) => sum + entry, 0)
      / values.length;
  }

  if (pick.isFuturePick) {
    value *= 0.75;
  }

  if (!Number.isFinite(value) || value <= 0) return 0;

  return Math.max(0.5, round1(value));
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
    // CPU is being asked to move down. BETA-10: the baseline is the median value edge
    // the team moving down actually received in completed NFL draft trades (2011-2025,
    // 384 trades valued on this chart): top-10 targets +5.4%, picks 11-32 +1.4%, later
    // picks about 0%. Move distance showed no consistent premium. The previous fixed 4%
    // base, distance premium and stacked first-round premiums rejected 73% of real trades.
    requiredEdgePercent = cpuBestPick <= 10 ? 5 : cpuBestPick <= 32 ? 1.5 : 0;
    requiredEdgePercent += (cpuContext.premiumPickProtection - 5) * 0.8;
    requiredEdgePercent -= (cpuContext.tradeDownWillingness - 5) * 0.7;

    if (cpuBestPick <= 10) {
      reasons.push("CPU is protecting a top-10 draft asset.");
    } else if (cpuBestPick <= 32) {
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
      (cpuContext.premiumPickProtection - 5) * 0.5;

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
  const resolved = candidates.find((value) => value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) > 0);
  return resolved == null ? fallbackIndex + 1 : Number(resolved);
}

function prospectGrade(player) {
  const value = Number(
    player?.canonicalIntelligence?.evaluation?.grade ??
    player?.evaluation?.grade ??
    player?.grade ?? player?.overallGrade ?? player?.overall_grade
  );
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

  const ordered = availablePlayers.filter(player => player && player.available !== false && player.drafted !== true)
    .map((player, index) => ({
      player,
      rank: prospectRank(player, index),
      grade: prospectGrade(player),
      position: normalizeProspectPosition(player?.position),
    }))
    .sort((a, b) => a.rank - b.rank);

  const targetWindow = ordered.filter((entry) => entry.rank <= userBestPick);
  const target = [...targetWindow].sort((a, b) => {
    const score = entry =>
      needPriority(cpuContext, entry.position) * 3 +
      positionPriority(cpuContext, entry.position) * 0.5 -
      entry.rank * 0.15;
    return score(b) - score(a) || a.rank - b.rank;
  })[0] || null;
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

  if (!alternative && need >= 3) {
    influencePercent += 3;
    reasons.push(`No comparable ${target.position} prospect is projected to remain through the CPU's current pick.`);
  } else if (alternative && ((gradeDrop != null && gradeDrop >= 2) || (rankGap != null && rankGap >= 8))) {
    influencePercent += 2;
    reasons.push(`The ${target.position} tier drops meaningfully before the CPU's current pick.`);
  } else {
    influencePercent -= 2;
    if (alternative) {
      reasons.push(`A comparable ${target.position} option is projected to remain near the CPU's current pick.`);
    } else {
      reasons.push("Insufficient strategic justification for paying a move-up premium.");
    }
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

/*
 * P28 strategic capital protection.
 *
 * Provisional simulation policy, not an empirical historical model.
 * Market valuation remains authoritative for asset prices.
 * This policy evaluates the strategic burden of a package.
 *
 * No universal maximum number of traded assets is imposed.
 */
export function assessMDSStrategicCapital({
  incoming = [],
  outgoing = [],
  valueOf,
  futureCount,
  cpuMovesUp = false,
  userMovesUp = false,
  moveDistance = 0,
  opportunity = {},
  cpuContext = {},
  cpuEdgePercent = 0,
  requiredEdgePercent = 0,
  hasExplicitTeamContext = false,
} = {}) {
  const reasons = [];

  const incomingCount = incoming.length;
  const outgoingCount = outgoing.length;
  const netAssetsLost = Math.max(0, outgoingCount - incomingCount);

  const incomingValues = incoming.map(valueOf);
  const outgoingValues = outgoing.map(valueOf);

  const incomingValue = incomingValues.reduce((a, b) => a + b, 0);
  const outgoingValue = outgoingValues.reduce((a, b) => a + b, 0);

  const futureIn = futureCount(incoming);
  const futureOut = futureCount(outgoing);
  const netFutureLost = Math.max(0, futureOut - futureIn);

  const largestOutgoing = Math.max(0, ...outgoingValues);
  const largestIncoming = Math.max(0, ...incomingValues);

  const supplementalOutgoingValue = Math.max(
    0,
    outgoingValue - largestOutgoing
  );

  const supplementalShare = outgoingValue > 0
    ? supplementalOutgoingValue / outgoingValue
    : 0;

  const futurePremiumOut = outgoing.filter(asset => {
    if (futureCount([asset]) === 0) return false;

    const round = Number(
      asset?.draft_pick?.round ??
      asset?.round ??
      asset?.draft_round ??
      asset?.draftRound
    );

    return round === 1;
  }).length;

  const futurePremiumIn = incoming.filter(asset => {
    if (futureCount([asset]) === 0) return false;

    const round = Number(
      asset?.draft_pick?.round ??
      asset?.round ??
      asset?.draft_round ??
      asset?.draftRound
    );

    return round === 1;
  }).length;

  const netFuturePremiumLost = Math.max(
    0,
    futurePremiumOut - futurePremiumIn
  );

  const opportunityStrength = opportunity.available
    ? Math.max(0, Number(opportunity.influencePercent) || 0)
    : 0;

  const needPriority = Number(
    opportunity.scarcity?.needPriority || 0
  );

  const materialOpportunity =
    cpuMovesUp &&
    opportunity.available === true &&
    opportunityStrength > 0 &&
    needPriority >= 3;

  let burden = 0;

  // Increasing concentration cost rather than an asset-count cap.
  if (netAssetsLost > 1) {
    burden += (netAssetsLost - 1) * 2;
  }

  if (netAssetsLost > 3) {
    burden += (netAssetsLost - 3) * 2;
  }

  // Future capital creates additional planning exposure.
  burden += Math.min(6, netFutureLost * 1.5);
  burden += Math.min(8, netFuturePremiumLost * 4);

  // Expensive supplemental compensation is particularly relevant
  // when moving only a few positions.
  if (
    cpuMovesUp &&
    moveDistance <= 5 &&
    supplementalShare > 0.25
  ) {
    burden += Math.min(
      5,
      (supplementalShare - 0.25) * 20
    );
  }

  // Organizational preferences remain bounded.
  const futurePreference = Number(
    cpuContext.futurePickValue || 5
  );

  if (netFutureLost > 0) {
    burden += Math.max(
      -1,
      Math.min(1, (futurePreference - 5) * 0.5)
    );
  }

  // Prospect opportunity can justify investment, but cannot
  // eliminate substantial strategic capital exposure.
  const opportunityRelief = materialOpportunity
    ? Math.min(
        burden * 0.4,
        5,
        opportunityStrength * 0.6
      )
    : 0;

  const strategicPremium = Math.max(
    0,
    Math.min(24, burden - opportunityRelief)
  );

  const adjustedRequiredEdge =
    requiredEdgePercent + strategicPremium;

  const validValues =
    incomingValues.every(v => Number.isFinite(v) && v > 0) &&
    outgoingValues.every(v => Number.isFinite(v) && v > 0);

  // A major concentration of assets requires football rationale,
  // not merely equivalent aggregate chart value.
  const concentrationConcern =
    netAssetsLost >= 3 &&
    supplementalShare >= 0.25;

  const unsupportedConcentration =
    concentrationConcern &&
    !materialOpportunity &&
    cpuEdgePercent < Math.max(8, adjustedRequiredEdge);

  // Protect future first-round capital for small move-ups unless
  // the opportunity and compensation justify that investment.
  const unsupportedPremiumExposure =
    cpuMovesUp &&
    moveDistance <= 5 &&
    netFuturePremiumLost > 0 &&
    !materialOpportunity &&
    cpuEdgePercent < Math.max(8, adjustedRequiredEdge);

  const passes =
    !hasExplicitTeamContext ||
    (
      validValues &&
      !unsupportedConcentration &&
      !unsupportedPremiumExposure &&
      cpuEdgePercent + 0.000001 >= adjustedRequiredEdge
    );

  if (hasExplicitTeamContext && strategicPremium > 0) {
    reasons.push(
      `Strategic capital assessment adds ${round1(strategicPremium)} percentage points to the CPU compensation requirement.`
    );
  }

  if (hasExplicitTeamContext && unsupportedConcentration) {
    reasons.push(
      "CPU protects its roster-building flexibility: the concentration of surrendered draft assets lacks sufficient strategic justification."
    );
  }

  if (hasExplicitTeamContext && unsupportedPremiumExposure) {
    reasons.push(
      "CPU protects future first-round capital against an insufficiently justified short move-up."
    );
  }

  if (hasExplicitTeamContext && materialOpportunity && opportunityRelief > 0) {
    reasons.push(
      "A material prospect opportunity partially offsets the strategic capital burden."
    );
  }

  return {
    policyVersion: "P28-STRATEGIC-CAPITAL-V1",
    classification: "PROVISIONAL_SIMULATION_POLICY",
    applied: hasExplicitTeamContext,
    passes,
    incomingCount,
    outgoingCount,
    netAssetsLost,
    futureIn,
    futureOut,
    netFutureLost,
    netFuturePremiumLost,
    incomingValue,
    outgoingValue,
    largestIncoming,
    largestOutgoing,
    supplementalShare: round1(supplementalShare * 100),
    materialOpportunity,
    opportunityRelief: round1(opportunityRelief),
    strategicPremium: round1(strategicPremium),
    adjustedRequiredEdge: round1(adjustedRequiredEdge),
    unsupportedConcentration,
    unsupportedPremiumExposure,
    reasons,
  };
}

/*
 * P28 cumulative capital protection.
 * Uses actual remaining franchise inventory when supplied.
 * Provisional simulation policy, not historical calibration.
 */
export function assessMDSCumulativeCapital({
  inventory,
  incoming = [],
  outgoing = [],
  draftYear,
  valueOf,
  cpuEdgePercent = 0,
  requiredEdgePercent = 0,
  materialOpportunity = false,
} = {}) {
  const reasons = [];

  const neutral = {
    policyVersion: "P28-CUMULATIVE-CAPITAL-V1",
    applied: false,
    passes: true,
    additionalPremium: 0,
    reasons,
  };

  if (
    !Array.isArray(inventory) ||
    !Number.isInteger(Number(draftYear)) ||
    typeof valueOf !== "function"
  ) return neutral;

  const year = Number(draftYear);

  const eligible = asset =>
    asset &&
    asset.id != null &&
    !asset.player &&
    (
      Number.isInteger(asset.id) ||
      (
        asset.isDraftCapitalAsset === true &&
        typeof asset.assetUid === "string" &&
        asset.id === `capital:${asset.assetUid}`
      )
    );

  const unique = assets =>
    [...new Map(
      assets.filter(eligible).map(asset => [
        asset.id,
        asset
      ])
    ).values()];

  const before = unique(inventory);
  const beforeIds = new Set(before.map(asset => asset.id));
  const outgoingIds = new Set(outgoing.map(asset => asset.id));

  if (
    before.length === 0 ||
    outgoing.some(asset => !beforeIds.has(asset.id))
  ) {
    return {
      ...neutral,
      inventoryStatus: "INCOMPLETE",
    };
  }

  const after = unique([
    ...before.filter(asset => !outgoingIds.has(asset.id)),
    ...incoming
  ]);

  const assetYear = asset =>
    Number(asset.draft_pick?.year || year);

  const assetRound = asset =>
    Number(asset.draft_pick?.round);

  const future = assets =>
    assets.filter(asset => assetYear(asset) > year);

  const premium = assets =>
    assets.filter(asset => {
      const round = assetRound(asset);
      return Number.isInteger(round) &&
        round >= 1 &&
        round <= 2;
    });

  const sum = assets =>
    assets.reduce((total, asset) => {
      const value = Number(valueOf(asset));

      return total +
        (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);

  const beforeFuture = future(before);
  const afterFuture = future(after);

  const beforeFutureValue = sum(beforeFuture);
  const afterFutureValue = sum(afterFuture);

  const futureLossRatio = beforeFutureValue > 0
    ? Math.max(
        0,
        (beforeFutureValue - afterFutureValue) /
          beforeFutureValue
      )
    : 0;

  const beforePremium = premium(before);
  const afterPremium = premium(after);

  const affectedYears = [...new Set(
    outgoing.map(assetYear).filter(y => y > year)
  )];

  const depletedYears = affectedYears.filter(y => {
    const previous = before.filter(asset =>
      assetYear(asset) === y &&
      assetRound(asset) === 1
    );

    const remaining = after.filter(asset =>
      assetYear(asset) === y &&
      assetRound(asset) === 1
    );

    return previous.length > 0 &&
      remaining.length === 0;
  });

  let burden = 0;

  // Protect remaining future capital as it becomes scarce.
  if (futureLossRatio > 0.20) {
    burden += Math.min(
      6,
      (futureLossRatio - 0.20) * 12
    );
  }

  // Losing the final first-round asset in a future year
  // requires additional strategic justification.
  burden += Math.min(8, depletedYears.length * 4);

  // Do not penalize a team merely because it started
  // the simulation with a limited inventory.
  if (
    beforePremium.length > 0 &&
    afterPremium.length === 0
  ) {
    burden += 5;
  }

  const relief = materialOpportunity
    ? Math.min(3, burden * 0.30)
    : 0;

  const additionalPremium = Math.max(
    0,
    Math.min(15, burden - relief)
  );

  const adjustedRequiredEdge =
    requiredEdgePercent + additionalPremium;

  const passes =
    additionalPremium === 0 ||
    cpuEdgePercent + 0.000001 >= adjustedRequiredEdge;

  if (additionalPremium > 0) {
    reasons.push(
      `Remaining franchise capital adds ${round1(additionalPremium)} percentage points of strategic compensation protection.`
    );
  }

  if (depletedYears.length) {
    reasons.push(
      `The proposed trade removes the franchise's remaining first-round capital for ${depletedYears.join(", ")}.`
    );
  }

  if (!passes) {
    reasons.push(
      "The proposed package does not sufficiently compensate the franchise for its remaining draft capital exposure."
    );
  }

  return {
    policyVersion: "P28-CUMULATIVE-CAPITAL-V1",
    classification: "PROVISIONAL_SIMULATION_POLICY",
    inventoryStatus: "AVAILABLE",
    applied: true,
    passes,
    beforeCount: before.length,
    afterCount: after.length,
    beforePremiumCount: beforePremium.length,
    afterPremiumCount: afterPremium.length,
    beforeFutureCount: beforeFuture.length,
    afterFutureCount: afterFuture.length,
    beforeFutureValue,
    afterFutureValue,
    futureLossPercent: round1(futureLossRatio * 100),
    depletedYears,
    additionalPremium: round1(additionalPremium),
    adjustedRequiredEdge: round1(adjustedRequiredEdge),
    reasons,
  };
}

export function evaluateMDSTrade(
  userPicks = [],
  cpuPicks = [],
  tradeValueChart = {},
  rawContext = {}
) {
  const context = {
    ...rawContext,
    userTeam: withMDSFranchiseCode(rawContext?.userTeam),
    cpuTeam: withMDSFranchiseCode(rawContext?.cpuTeam),
  };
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

  const franchiseAdjustment = historicalTradeAdjustment({
    prior: cpuContext.historicalPrior,
    cpuMovesUp,
    userMovesUp,
    futureIn: futureAssetCount(userPicks),
    futureOut: futureAssetCount(cpuPicks)
  });

  const tenurePrior =
    cpuContext.organizationalContext?.currentRegimeBehavior?.tenureTradePrior;

  const tenureAdjustment = leadershipTradeAdjustment({
    prior: tenurePrior,
    cpuMovesUp,
    userMovesUp,
    futureIn: futureAssetCount(userPicks),
    futureOut: futureAssetCount(cpuPicks)
  });

  const tenureSupported =
    tenurePrior?.classification ===
    "OBSERVED_FRANCHISE_ACTIVITY_DURING_DOCUMENTED_GM_TENURE";

  const tenureWeight = tenureSupported
    ? Math.min(0.65, tenurePrior.sample / (tenurePrior.sample + 10))
    : 0;

  const historicalAdjustment =
    franchiseAdjustment * (1 - tenureWeight) +
    tenureAdjustment * tenureWeight;

  if (tenureSupported) {
    cpuPolicy.reasons.push(
      `Documented leadership-tenure activity: ${tenurePrior.sample} directional trades; bounded historical influence, not verified individual executive intent.`
    );
  }

  if (historicalAdjustment !== 0) {
    cpuPolicy.requiredEdgePercent = round1(clamp(
      cpuPolicy.requiredEdgePercent + historicalAdjustment,
      -12,
      15
    ));

    cpuPolicy.reasons.push(
      `Historical franchise activity modestly influences negotiation (${round1(historicalAdjustment)} percentage points).`
    );
  }

  const historicalMarket = resolveMarketTradeThreshold({
    userMovesUp,
    cpuMovesUp,
    userBestPick,
    cpuBestPick
  });

  // BETA-10: when the CPU moves down, the baseline above already is the completed-trade
  // median on this chart, so the band premium is not added a second time.
  if (
    hasExplicitTeamContext &&
    !userMovesUp &&
    historicalMarket.cpuThresholdAdjustment !== 0
  ) {
    cpuPolicy.requiredEdgePercent = round1(clamp(
      cpuPolicy.requiredEdgePercent +
        historicalMarket.cpuThresholdAdjustment,
      -12,
      15
    ));

    cpuPolicy.reasons.push(
      `Draft-day market evidence: ${historicalMarket.sample} historical trades in the target range; modest compensation adjustment applied.`
    );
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

  // An initiating CPU must offer compensation when acquiring
  // a better known current-year selection. Strategic context
  // cannot turn an uncompensated move-up into a valid offer.
  const uncompensatedCpuMoveUp =
    context?.proposalInitiator === "CPU" &&
    cpuMovesUp &&
    cpuPicks.length === 1 &&
    userPicks.length === 1 &&
    cpuGivesValue < userGivesValue;

  const initiatingCpu = context?.proposalInitiator === "CPU";

  const cpuInitiationReasonable =
    !initiatingCpu ||
    (
      cpuMovesUp &&
      prospectOpportunity.available &&
      prospectOpportunity.scarcity?.needPriority >= 3 &&
      prospectOpportunity.influencePercent > 0 &&
      cpuGivesValue >= userGivesValue &&
      percentDifference <= 12
    ) ||
    (
      userMovesUp &&
      userPicks.length > cpuPicks.length &&
      cpuEdgePercent >= Math.max(0, cpuPolicy.requiredEdgePercent) &&
      percentDifference <= 10 &&
      (
        cpuContext.tradeDownWillingness > 5 || cpuEdgePercent >= 5 ||
        (cpuContext.historicalPrior?.direction || 0) * (1 - tenureWeight) + (tenurePrior?.direction || 0) * tenureWeight < -0.15
      )
    );
  // BETA-11 (reporting only; no decision change): the value-edge range a CPU-initiated proposal
  // in this direction must fall within, so the offer builder can aim inside it.
  const tradeDownInclined =
    cpuContext.tradeDownWillingness > 5 ||
    (cpuContext.historicalPrior?.direction || 0) * (1 - tenureWeight) + (tenurePrior?.direction || 0) * tenureWeight < -0.15;
  const cpuInitiationEdgeRange = cpuMovesUp
    ? { min: cpuPolicy.requiredEdgePercent, max: 0 }
    : userMovesUp
      ? { min: Math.max(0, cpuPolicy.requiredEdgePercent, tradeDownInclined ? 0 : 5), max: null }
      : { min: cpuPolicy.requiredEdgePercent, max: null };

  const strategicCapital = assessMDSStrategicCapital({
    incoming: userPicks,
    outgoing: cpuPicks,
    valueOf: pick => getMDSTradePickValue(pick, tradeValueChart),
    futureCount: futureAssetCount,
    cpuMovesUp,
    userMovesUp,
    moveDistance: cpuPolicy.moveDistance,
    opportunity: prospectOpportunity,
    cpuContext,
    cpuEdgePercent,
    requiredEdgePercent: cpuPolicy.requiredEdgePercent,
    hasExplicitTeamContext,
  });

  const cumulativeCapital = assessMDSCumulativeCapital({
    inventory: context.cpuInventory,
    incoming: userPicks,
    outgoing: cpuPicks,
    draftYear: context.draftYear,
    valueOf: pick => getMDSTradePickValue(pick, tradeValueChart),
    cpuEdgePercent,
    requiredEdgePercent: strategicCapital.adjustedRequiredEdge,
    materialOpportunity: strategicCapital.materialOpportunity,
  });

  const meetsCpuPolicy =
    cumulativeCapital.passes &&
    strategicCapital.passes &&
    cpuInitiationReasonable &&
    !uncompensatedCpuMoveUp &&
    cpuEdgePercent >= cpuPolicy.requiredEdgePercent &&
    marketSafeguardSatisfied;

  const assistedTrade = context?.canonicalTradeEvidenceVerified === true && prospectOpportunity.available &&
    prospectOpportunity.influencePercent !== 0 &&
    prospectOpportunity.reasons.length > 0;

  let verdict = "Rejected";
  let acceptedByCpu = false;
  const reasons = [...cpuPolicy.reasons, ...strategicCapital.reasons, ...cumulativeCapital.reasons];

  if (
    !userPicks.length ||
    !cpuPicks.length ||
    userGivesValue <= 0 ||
    cpuGivesValue <= 0 ||
    [...userPicks, ...cpuPicks].some(
      pick => getMDSTradePickValue(pick, tradeValueChart) <= 0
    )
  ) {
    reasons.push("Both teams must exchange valid draft value.");
  } else if (!cumulativeCapital.passes) {
    reasons.push(
      "Offer does not clear cumulative franchise capital protection."
    );
  } else if (!strategicCapital.passes) {
    reasons.push(
      `Offer does not clear strategic capital protection (${round1(cpuEdgePercent)}% value edge vs. ${strategicCapital.adjustedRequiredEdge}% adjusted requirement).`
    );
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
      historicalCalibration: historicalMarket,
      leadershipTenureAssessment: {
        prior: tenurePrior,
        tenureWeight,
        tenureAdjustment,
        franchiseAdjustment,
        combinedAdjustment: historicalAdjustment
      },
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
      cpuInitiationEdgeRange,
      meetsCpuPolicy,
    },
    cumulativeCapitalAssessment: cumulativeCapital,
    strategicCapitalAssessment: strategicCapital,
    prospectOpportunityAssessment: prospectOpportunity,
    execution: {
      classification: assistedTrade
        ? "FIE_ASSISTED_DECISION"
        : "TRANSITIONAL_MDS_SIMULATION_FALLBACK_NONCANONICAL",
      outcome: acceptedByCpu ? "ACCEPT" : "REJECT",
      reason: assistedTrade
        ? "SUPPORTED_TEAM_NEED_AND_PROSPECT_SCARCITY_MATERIALLY_CHANGED_CPU_TRADE_THRESHOLD"
        : "NO_ELIGIBLE_CANONICAL_INTELLIGENCE_MATERIALLY_CHANGED_TRADE_POLICY",
      materialIntelligenceFactors: assistedTrade
        ? [
            ...prospectOpportunity.reasons,
            `Trade threshold influence: ${prospectOpportunity.influencePercent} percentage points.`,
          ]
        : [],
      evidenceReferences: assistedTrade
        ? [
            cpuContext.abbreviation ? `team:${cpuContext.abbreviation}` : null,
            prospectOpportunity.targetProspect?.id
              ? (String(prospectOpportunity.targetProspect.id).startsWith("prospect:")
                  ? String(prospectOpportunity.targetProspect.id)
                  : `prospect:${prospectOpportunity.targetProspect.id}`)
              : null,
          ].filter(Boolean)
        : [],
      confidence: null,
      completeness: prospectOpportunity.available ? "PARTIAL" : "UNAVAILABLE",
      evaluatorMutatedDraftState: false,
    },
    reasons,
  };
}
