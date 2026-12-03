import { buildTeamDraftBoard } from "../../../engines/DraftBoardEngine.js";
import {
  resolveCanonicalCPUSelectionForMDS,
  resolveTransitionalMDSSimulationFallback,
} from "../../../engines/cpuSelection/CanonicalMDSCPUSelectionBridge.js";
import { resolveCompositeMarketProfile } from "../../footballIntelligence/market/CompositeBigBoard.js";
import { buildMarketOrdering, getRegisteredMarketInventorySize, getMarketOrdinal } from "../../footballIntelligence/market/MarketOrdering.js";

const CONTRACT_VERSION = "SIE-DRAFT-DECISION-1.0.0";

function normalizePosition(position) {
  if (position === "DE") return "EDGE";
  if (position === "DL") return "DT";
  // BETA-09B3E: guards, centers and generic OL share the IOL need key; LT/RT/T map to OT.
  if (["OL", "OG", "G", "LG", "RG", "C", "OC"].includes(position)) return "IOL";
  if (["T", "LT", "RT"].includes(position)) return "OT";
  return position || null;
}

function pickNumber(pick) {
  return pick?.draft_pick?.pick_number ?? null;
}

function roundNumber(pick) {
  return pick?.draft_pick?.round ?? 1;
}

function candidatePoolSize({ pick, profile, availableCount }) {
  const base = roundNumber(pick) >= 4 ? 40 : 20;
  const bpaBoost = profile?.bpaPreference >= 8 ? 8 : 0;
  const aggressionBoost = profile?.aggression >= 8 ? 5 : 0;
  return Math.min(availableCount, base + bpaBoost + aggressionBoost);
}

// Candidate ordering uses the shared market ordinal (MarketOrdering.js), the same
// ordering the Big Board shows. Previously this used `compositeRank ?? legacyRank`,
// which let legacy-only prospects (e.g. legacy rank 13, board position ~138) into the
// top-20 candidate pool ahead of corroborated top-20 market prospects.
function marketOrdinalResolver(players) {
  if (getRegisteredMarketInventorySize() > 0) return (player) => getMarketOrdinal(player);
  const local = buildMarketOrdering(players);
  return (player) => local.get(String(player?.id)) ?? Number.POSITIVE_INFINITY;
}

function buildPositionsDrafted(teamPicks = []) {
  return new Set(
    teamPicks
      .filter((entry) => entry?.player)
      .map((entry) => normalizePosition(entry.player.position))
      .filter(Boolean)
  );
}

function buildTopCandidateSummary(player, index) {
  return {
    rank: index + 1,
    playerId: player?.id ?? null,
    name: player?.name ?? "Unknown prospect",
    position: normalizePosition(player?.position),
    school: player?.school || player?.college || null,
    decisionScore: Number.isFinite(player?.teamDraftScore)
      ? Math.round(player.teamDraftScore * 10) / 10
      : null,
    intelligenceScore: Number.isFinite(player?.intelligenceScore)
      ? player.intelligenceScore
      : null,
    teamFitScore: Number.isFinite(player?.teamFitScore)
      ? Math.round(player.teamFitScore * 10) / 10
      : null,
    consensusValue: Number.isFinite(player?.consensusValue)
      ? player.consensusValue
      : null,
    marketProfile: player?.marketProfile || resolveCompositeMarketProfile(player),
    confidence: player?.draftExplanation?.confidence ?? null,
    reasons: player?.draftExplanation?.reasons || [],
  };
}

function playerRef(player) {
  return player?.id ?? player?.applicationProspectRef ?? player?.fidProspectRef ?? null;
}

function evidenceReferences(player) {
  const intelligence = player?.prospectIntelligence || {};
  const candidates = [
    ...(Array.isArray(intelligence?.record?.evidenceReferences) ? intelligence.record.evidenceReferences : []),
    ...(Array.isArray(intelligence?.research?.evidenceReferences) ? intelligence.research.evidenceReferences : []),
    ...(Array.isArray(intelligence?.metadata?.evidenceReferences) ? intelligence.metadata.evidenceReferences : []),
  ];
  return [...new Set(candidates.map((value) => typeof value === "string" ? value : value?.id || value?.evidenceRef).filter(Boolean))];
}

function resolveAssistedSelection({ selected, deterministicFallback, teamIntelligence }) {
  if (!selected || playerRef(selected) === playerRef(deterministicFallback)) {
    return { eligible: false, materialFactors: [], evidenceReferences: [], reason: "SUPPORTED_INTELLIGENCE_DID_NOT_CHANGE_DETERMINISTIC_FALLBACK" };
  }

  const materialFactors = [];
  if (Number.isFinite(selected.intelligenceScore)) {
    materialFactors.push({ factor: "SUPPORTED_PROSPECT_INTELLIGENCE", value: selected.intelligenceScore });
  }
  if (selected?.draftFit?.needSource === "derivedRoster" && Number.isFinite(selected?.draftFit?.derivedNeedScore)) {
    materialFactors.push({ factor: "ROSTER_DERIVED_POSITIONAL_NEED", value: selected.draftFit.derivedNeedScore });
  }
  if (teamIntelligence?.sportsIntelligence?.canonicalIdentityAvailable && selected?.draftFit?.archetypeMultiplier !== 1) {
    materialFactors.push({ factor: "SUPPORTED_SCHEME_OR_ARCHETYPE_COMPATIBILITY", value: selected.draftFit.archetypeMultiplier });
  }
  if (teamIntelligence?.sportsIntelligence?.canonicalOrganizationAvailable) {
    materialFactors.push({ factor: "CANONICAL_ORGANIZATIONAL_CONTEXT", value: teamIntelligence.abbreviation || null });
  }
  if (selected?.position === "QB" && selected?.draftFit?.currentTeamContext?.quarterback) {
    const quarterback = selected.draftFit.currentTeamContext.quarterback;
    materialFactors.push({
      factor: "CURRENT_QUARTERBACK_CONTINUITY_CONTEXT",
      value: quarterback.continuityState,
      starter: quarterback.starter,
      draftNeedMultiplier: quarterback.draftNeedMultiplier,
      performanceVerified: quarterback.performanceVerified,
      contractVerified: quarterback.contractVerified,
    });
  }
  if (selected?.marketProfile?.status === "CORROBORATED_MARKET_COMPOSITE") {
    materialFactors.push({
      factor: "CORROBORATED_MARKET_COMPOSITE",
      value: selected.marketProfile.compositeRank,
      independentGroupCount: selected.marketProfile.independentGroupCount,
      sourceIds: selected.marketProfile.sourceRanks.map(item => item.sourceId),
    });
  }

  return {
    eligible: materialFactors.length > 0,
    materialFactors,
    evidenceReferences: evidenceReferences(selected),
    reason: materialFactors.length > 0
      ? "SUPPORTED_INTELLIGENCE_CHANGED_SELECTION_RELATIVE_TO_DETERMINISTIC_FALLBACK"
      : "RANKING_CHANGED_WITHOUT_ELIGIBLE_CANONICAL_INTELLIGENCE_FACTOR",
  };
}

export function resolveSportsDraftDecision({
  players = [],
  team,
  pick,
  teamPicks = [],
  teamIntelligence = null,
  decisionProfile = null,
  fieApplicationContext = null,
  governedRecommendation = null,
} = {}) {
  if (!team || !pick || !Array.isArray(players) || players.length === 0) {
    return {
      available: false,
      contractVersion: CONTRACT_VERSION,
      recommendation: null,
      rankedCandidates: [],
      limitations: ["A team, active pick, and available prospect pool are required."],
    };
  }

  const poolSize = candidatePoolSize({
    pick,
    profile: decisionProfile,
    availableCount: players.length,
  });
  const marketOrdinal = marketOrdinalResolver(players);
  const orderedPlayers = [...players]
    .map((player) => (Number.isFinite(player?.marketOrdinal) ? player : { ...player, marketOrdinal: marketOrdinal(player) }))
    .sort((left, right) =>
      left.marketOrdinal - right.marketOrdinal || String(playerRef(left)).localeCompare(String(playerRef(right)))
    );
  const candidatePool = orderedPlayers.slice(0, poolSize);
  const positionsDrafted = buildPositionsDrafted(teamPicks);

  const board = buildTeamDraftBoard({
    players: candidatePool,
    team,
    pick,
    positionsDrafted,
    teamAIProfile: decisionProfile,
  });

  const selected = board[0] || null;
  const rankedCandidates = board.slice(0, 5).map(buildTopCandidateSummary);
  const canonicalSelection = resolveCanonicalCPUSelectionForMDS({
    governedRecommendation,
    players,
    team,
    pick,
  });
  const transitionalFallback = resolveTransitionalMDSSimulationFallback({
    legacyDecision: { recommendation: selected ? { player: selected } : null },
    canonicalSelection,
  });
  const assistedSelection = resolveAssistedSelection({
    selected,
    deterministicFallback: candidatePool[0] || null,
    teamIntelligence,
  });
  const decisionClassification = canonicalSelection.selectionState === "SELECTION_AUTHORIZED"
    ? "CANONICAL_FIE_DECISION"
    : assistedSelection.eligible
      ? "FIE_ASSISTED_DECISION"
      : "TRANSITIONAL_MDS_SIMULATION_FALLBACK_NONCANONICAL";
  const executionPlayer =
    canonicalSelection.selectionState === "SELECTION_AUTHORIZED"
      ? canonicalSelection.selectedPlayer
      : assistedSelection.eligible
        ? selected
        : transitionalFallback.allowed
          ? transitionalFallback.player
        : null;

  return {
    available: Boolean(selected),
    contractVersion: CONTRACT_VERSION,
    engine: "LBHT Sports Intelligence Engine",
    capability: "DRAFT_DECISION_SUPPORT",
    pick: {
      id: pick.id ?? null,
      overall: pickNumber(pick),
      round: roundNumber(pick),
    },
    team: {
      id: team.id ?? null,
      name: team.name ?? null,
      abbreviation: teamIntelligence?.abbreviation || null,
      intelligenceSource: teamIntelligence?.sourceClassification || "UNAVAILABLE",
    },
    recommendation: selected
      ? {
          player: selected,
          playerId: selected.id ?? null,
          name: selected.name ?? null,
          position: normalizePosition(selected.position),
          decisionScore: Number.isFinite(selected.teamDraftScore)
            ? Math.round(selected.teamDraftScore * 10) / 10
            : null,
          confidence: selected?.draftExplanation?.confidence ?? null,
          reasons: selected?.draftExplanation?.reasons || [],
          components: {
            intelligenceScore: selected?.intelligenceScore ?? null,
            teamFitScore: Number.isFinite(selected?.teamFitScore)
              ? Math.round(selected.teamFitScore * 10) / 10
              : null,
            consensusValue: selected?.consensusValue ?? null,
            marketProfile: selected?.marketProfile || null,
          },
        }
      : null,
    rankedCandidates,
    candidatePool: {
      availableCount: players.length,
      evaluatedCount: candidatePool.length,
      ordering: "SHARED_MARKET_ORDINAL_FULL_INVENTORY",
      boundedByExistingTeamProfilePolicy: true,
    },
    selectionPolicy: canonicalSelection,
    execution: {
      player: executionPlayer,
      playerId: executionPlayer?.id ?? null,
      canonical: canonicalSelection.selectionState === "SELECTION_AUTHORIZED",
      classification: decisionClassification,
      outcome: executionPlayer ? "SELECTION_READY" : "NO_EXECUTABLE_SELECTION",
      decisionIntelligence: {
        materialFactors: assistedSelection.materialFactors,
        evidenceReferences: assistedSelection.evidenceReferences,
        confidence: selected?.draftExplanation?.confidence ?? null,
        completeness: selected?.prospectIntelligence?.metadata?.completeness ?? null,
        reason: canonicalSelection.selectionState === "SELECTION_AUTHORIZED"
          ? "FULLY_AUTHORIZED_GOVERNED_CANONICAL_RECOMMENDATION"
          : assistedSelection.reason,
        deterministicFallbackPlayerRef: playerRef(candidatePool[0] || null),
        selectedPlayerRef: playerRef(executionPlayer),
      },
    },
    teamIntelligence,
    canonicalFIE: {
      state: fieApplicationContext?.application?.fie?.teamIntelligence?.state || "UNAVAILABLE",
      teamAbbreviation: fieApplicationContext?.application?.fie?.teamIntelligence?.teamAbbreviation || null,
      overallStrength: fieApplicationContext?.application?.fie?.teamIntelligence?.overallStrength ?? null,
      confidence: fieApplicationContext?.application?.fie?.teamIntelligence?.confidence ?? null,
      confidenceKnown: Boolean(fieApplicationContext?.application?.fie?.teamIntelligence?.confidenceKnown),
      evidenceCompleteness: fieApplicationContext?.application?.fie?.teamIntelligence?.evidenceCompleteness ?? null,
      summary: fieApplicationContext?.application?.fie?.teamIntelligence?.summary || null,
      limitingFactors: fieApplicationContext?.application?.fie?.teamIntelligence?.explanation?.limitingFactors || [],
      influence: "CONTEXT_ONLY_NO_PROSPECT_SELECTION",
    },
    provenance: {
      prospectDecisionPath: "FOOTBALL_INTELLIGENCE_ENGINE",
      teamDecisionPath: teamIntelligence?.sourceClassification || "UNAVAILABLE",
      profilePath: decisionProfile ? "TRANSITIONAL_TEAM_DECISION_PROFILE" : "DEFAULT_TEAM_DECISION_PROFILE",
      applicationCalculatedFootballIntelligence: false,
      canonicalFIEFootballReasoningOwner: "CANONICAL_FIE",
      mdsDraftSelectionOwner: "LBHT_MOCK_DRAFT_SIMULATOR",
      canonicalFIEUsedForProspectRanking: false,
      canonicalFIESelectionPolicyApplied: true,
      transitionalFallbackClassification:
        decisionClassification !== "TRANSITIONAL_MDS_SIMULATION_FALLBACK_NONCANONICAL"
          ? null
          : "TRANSITIONAL_MDS_SIMULATION_FALLBACK_NONCANONICAL",
      ownerAuthorizedLocalFIEAssistance: true,
      reproducibleVariance: true,
    },
    limitations: [
      "Team decision profiles remain transitional until governed executive/coach/team decision profiles are fully connected.",
      "The current development prospect projection may not contain complete governed evaluation coverage for every candidate.",
      "Canonical FIE team intelligence is context-only in this sprint and does not select or re-rank prospects.",
      "This result is application decision support and does not modify canonical football knowledge.",
    ],
  };
}

export default { resolveSportsDraftDecision };
