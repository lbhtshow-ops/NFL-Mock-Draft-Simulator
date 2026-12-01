import { evaluateCanonicalNFLCPUSelectionPolicy } from "./CanonicalNFLCPUSelectionPolicyService.js";
import { getCanonicalPlayerId } from "../shared/getCanonicalPlayerId.js";

function playerRef(value) {
  const raw = getCanonicalPlayerId(value) ??
    value?.fidProspectRef ?? value?.applicationProspectRef ?? null;
  return raw == null || String(raw).trim() === "" ? null : String(raw);
}

function teamAbbreviation(team) {
  return String(
    team?.abbreviation ??
    team?.abbr ??
    team?.short_name ??
    team?.code ??
    ""
  ).trim().toUpperCase();
}

function overallPick(pick) {
  const values = [
    pick?.overallPick,
    pick?.overall,
    pick?.draft_pick?.pick_number,
    pick?.pickNumber,
  ];
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isInteger(numeric) && numeric > 0) return numeric;
  }
  return null;
}

export function resolveCanonicalCPUSelectionForMDS({
  governedRecommendation = null,
  players = [],
  team = null,
  pick = null,
} = {}) {
  const available = Array.isArray(players) ? players : [];
  const policy = evaluateCanonicalNFLCPUSelectionPolicy({
    governedRecommendation,
    draftContext: {
      teamAbbreviation: teamAbbreviation(team),
      overallPick: overallPick(pick),
    },
    availablePlayerRefs: available,
  });

  const selectedPlayer =
    policy.selectionState === "SELECTION_AUTHORIZED"
      ? available.find((player) => playerRef(player) === (policy.selectedPlayerRef == null ? null : String(policy.selectedPlayerRef))) || null
      : null;

  const effectiveState =
    policy.selectionState === "SELECTION_AUTHORIZED" && !selectedPlayer
      ? "ABSTAIN"
      : policy.selectionState;

  return Object.freeze({
    contract: "MDSCanonicalCPUSelectionBridgeResult",
    contractVersion: "MDS-FIE-CPU-SELECTION-BRIDGE-1.0.0-RC2",
    selectionState: effectiveState,
    selectedPlayer,
    selectedPlayerRef: selectedPlayer ? playerRef(selectedPlayer) : null,
    policy,
    provenance: Object.freeze({
      footballReasoningOwner: "CANONICAL_FIE",
      draftRuntimeOwner: "LBHT_MOCK_DRAFT_SIMULATOR",
      canonicalSelectionAuthorized: effectiveState === "SELECTION_AUTHORIZED",
      legacyFallbackUsedAsCanonicalSelection: false,
      runtimeMutationPerformedHere: false,
    }),
  });
}

export function resolveTransitionalMDSSimulationFallback({
  legacyDecision = null,
  canonicalSelection = null,
} = {}) {
  const legacyPlayer = legacyDecision?.recommendation?.player || null;
  const canonicalState = canonicalSelection?.selectionState || "ABSTAIN";

  if (canonicalState === "SELECTION_AUTHORIZED") {
    return Object.freeze({
      allowed: false,
      player: null,
      classification: "NOT_NEEDED_CANONICAL_SELECTION_AUTHORIZED",
      canonical: false,
    });
  }

  if (!legacyPlayer) {
    return Object.freeze({
      allowed: false,
      player: null,
      classification: "NO_TRANSITIONAL_MDS_FALLBACK_AVAILABLE",
      canonical: false,
    });
  }

  return Object.freeze({
    allowed: true,
    player: legacyPlayer,
    classification: "TRANSITIONAL_MDS_SIMULATION_FALLBACK_NONCANONICAL",
    canonical: false,
  });
}

export default Object.freeze({
  resolveCanonicalCPUSelectionForMDS,
  resolveTransitionalMDSSimulationFallback,
});
