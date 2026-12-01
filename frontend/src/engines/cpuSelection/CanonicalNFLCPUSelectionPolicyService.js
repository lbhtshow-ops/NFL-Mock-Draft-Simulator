import {
  CANONICAL_NFL_CPU_SELECTION_POLICY_CONTRACT,
  CANONICAL_NFL_CPU_SELECTION_POLICY_VERSION,
  CANONICAL_NFL_CPU_SELECTION_POLICY_METHODOLOGY,
} from "./CanonicalNFLCPUSelectionPolicyContract.js";

const GOVERNED_RECOMMENDATION_CONTRACT =
  "CanonicalNFLGovernedRecommendationResult";
const GOVERNED_RECOMMENDATION_VERSION =
  "FIE-G2F-GOVERNED-RECOMMENDATION-1.0.0-RC2";
const GOVERNED_AUTHORIZATION_CONTRACT =
  "CanonicalNFLGovernedRecommendationAuthorizationResult";

function teamAbbreviation(value) {
  return String(
    value?.teamAbbreviation ??
    value?.abbreviation ??
    value?.abbr ??
    value?.short_name ??
    value?.code ??
    ""
  ).trim().toUpperCase();
}

function playerRef(value) {
  const raw =
    value?.recommendedPlayerRef ??
    value?.playerRef ??
    value?.canonicalId ??
    value?.playerId ??
    value?.prospectId ??
    value?.id ??
    null;
  return raw == null || String(raw).trim() === "" ? null : String(raw);
}

function result({
  selectionState,
  selectedPlayerRef = null,
  team = null,
  overallPick = null,
  rationale = [],
  limitations = [],
  sourceRecommendation = null,
}) {
  const selectionAuthorized = selectionState === "SELECTION_AUTHORIZED";
  return Object.freeze({
    contract: CANONICAL_NFL_CPU_SELECTION_POLICY_CONTRACT,
    contractVersion: CANONICAL_NFL_CPU_SELECTION_POLICY_VERSION,
    selectionState,
    selectionAuthorized,
    selectedPlayerRef: selectionAuthorized ? selectedPlayerRef : null,
    teamAbbreviation: team,
    overallPick,
    numericSelectionScore: null,
    rationale: Object.freeze([...rationale]),
    limitations: Object.freeze([...limitations]),
    sourceRecommendation,
    methodology: CANONICAL_NFL_CPU_SELECTION_POLICY_METHODOLOGY,
    governance: Object.freeze({
      governedRecommendationConsumed: Boolean(sourceRecommendation),
      legacyDraftBoardFallbackUsed: false,
      rankFallbackUsed: false,
      canonicalBpaFallbackUsed: false,
      numericSelectionScoreUsed: false,
      runtimeMutationPerformed: false,
      selectionPolicyAuthorized: selectionAuthorized,
      draftSelectionDerived: selectionAuthorized,
      cpuSelectionDerived: selectionAuthorized,
    }),
  });
}

export function evaluateCanonicalNFLCPUSelectionPolicy({
  governedRecommendation = null,
  draftContext = null,
  availablePlayerRefs = [],
} = {}) {
  const team = teamAbbreviation(draftContext);
  const overallPick = Number.isInteger(draftContext?.overallPick)
    ? draftContext.overallPick
    : Number.isInteger(draftContext?.overall)
      ? draftContext.overall
      : null;

  if (!team || overallPick === null) {
    return result({
      selectionState: "BLOCKED",
      team: team || null,
      overallPick,
      rationale: ["Explicit draft context is required before CPU selection can be authorized."],
      limitations: ["No fallback selection path is authorized."],
      sourceRecommendation: governedRecommendation,
    });
  }

  if (!governedRecommendation || typeof governedRecommendation !== "object") {
    return result({
      selectionState: "ABSTAIN",
      team,
      overallPick,
      rationale: ["No governed recommendation is available for this pick."],
      limitations: ["CPU selection must abstain rather than fall back to BPA, rank, or legacy board scoring."],
      sourceRecommendation: null,
    });
  }

  if (governedRecommendation.contract !== GOVERNED_RECOMMENDATION_CONTRACT ||
      governedRecommendation.contractVersion !== GOVERNED_RECOMMENDATION_VERSION) {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["The recommendation does not satisfy the canonical governed recommendation contract."],
      limitations: ["Uncontracted or version-mismatched recommendation objects cannot authorize CPU selection."],
      sourceRecommendation: governedRecommendation,
    });
  }

  const authorization = governedRecommendation.authorization;
  if (authorization?.contract !== GOVERNED_AUTHORIZATION_CONTRACT ||
      authorization?.authorizationState !== "AUTHORIZED") {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["Explicit canonical recommendation authorization is required before CPU selection."],
      limitations: ["Recommendation labels alone are not authorization evidence."],
      sourceRecommendation: governedRecommendation,
    });
  }

  if (governedRecommendation.governance?.draftSelectionDerived !== false ||
      governedRecommendation.governance?.cpuSelectionDerived !== false ||
      governedRecommendation.governance?.numericRecommendationScoreDerived !== false) {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["The recommendation governance invariants are missing or invalid."],
      limitations: ["The recommendation layer may not claim draft mutation, CPU selection, or an unauthorized numeric score."],
      sourceRecommendation: governedRecommendation,
    });
  }

  if (governedRecommendation.recommendationState === "BLOCKED") {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["The governed recommendation boundary is blocked."],
      limitations: ["Blocked recommendation evidence cannot produce a CPU selection."],
      sourceRecommendation: governedRecommendation,
    });
  }

  if (governedRecommendation.recommendationState !== "RECOMMENDED") {
    return result({
      selectionState: "ABSTAIN",
      team,
      overallPick,
      rationale: ["The governed recommendation layer did not recommend a candidate."],
      limitations: ["NO_RECOMMENDATION is a valid governed outcome and cannot be replaced by a legacy fallback."],
      sourceRecommendation: governedRecommendation,
    });
  }

  const recommendedRef = playerRef(governedRecommendation);
  if (!recommendedRef) {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["A RECOMMENDED result is missing its recommended player reference."],
      limitations: ["Malformed recommendation cannot authorize selection."],
      sourceRecommendation: governedRecommendation,
    });
  }

  const recommendationTeam = teamAbbreviation(governedRecommendation);
  if (recommendationTeam && recommendationTeam !== team) {
    return result({
      selectionState: "BLOCKED",
      team,
      overallPick,
      rationale: ["Recommendation team context does not match the current draft team."],
      limitations: [`Recommendation team ${recommendationTeam} does not match ${team}.`],
      sourceRecommendation: governedRecommendation,
    });
  }

  const available = new Set(
    (Array.isArray(availablePlayerRefs) ? availablePlayerRefs : [])
      .map((value) => playerRef(value))
      .filter(Boolean)
  );

  if (!available.has(recommendedRef)) {
    return result({
      selectionState: "ABSTAIN",
      team,
      overallPick,
      rationale: ["The governed recommended player is not in the current available-player set."],
      limitations: ["Stale recommendations cannot be converted into a selection and no fallback is authorized."],
      sourceRecommendation: governedRecommendation,
    });
  }

  return result({
    selectionState: "SELECTION_AUTHORIZED",
    selectedPlayerRef: recommendedRef,
    team,
    overallPick,
    rationale: ["A governed recommendation exists, matches the current draft context, and the candidate remains available."],
    limitations: ["This service authorizes the selection decision only; it does not mutate MDS draft runtime state."],
    sourceRecommendation: governedRecommendation,
  });
}

export default Object.freeze({ evaluateCanonicalNFLCPUSelectionPolicy });
