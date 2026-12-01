export const CANONICAL_NFL_CPU_SELECTION_POLICY_CONTRACT =
  "CanonicalNFLCPUSelectionPolicyResult";
export const CANONICAL_NFL_CPU_SELECTION_POLICY_VERSION =
  "FIE-CPU-SELECTION-POLICY-1.0.0-RC2";

export const CANONICAL_NFL_CPU_SELECTION_POLICY_STATES = Object.freeze({
  SELECTION_AUTHORIZED: "SELECTION_AUTHORIZED",
  ABSTAIN: "ABSTAIN",
  BLOCKED: "BLOCKED",
});

export const CANONICAL_NFL_CPU_SELECTION_POLICY_METHODOLOGY = Object.freeze({
  status: "CPU_SELECTION_POLICY_BOUNDARY_DEFINED_RUNTIME_MUTATION_NOT_INCLUDED",
  policies: Object.freeze({
    governedRecommendationRequired: true,
    canonicalRecommendationContractRequired: true,
    explicitRecommendationAuthorizationRequired: true,
    recommendationStateMustBeRecommended: true,
    recommendedPlayerMustRemainAvailable: true,
    explicitDraftContextRequired: true,
    teamContextMustMatch: true,
    recommendationIsNotSelectionUntilPolicyAuthorizes: true,
    noRecommendationRequiresAbstention: true,
    legacyDraftBoardFallbackAuthorized: false,
    rankFallbackAuthorized: false,
    canonicalBpaFallbackAuthorized: false,
    numericSelectionScoreAuthorized: false,
    draftRuntimeMutationAuthorizedHere: false,
    cpuRuntimeMutationAuthorizedHere: false,
  }),
});

export function validateCanonicalNFLCPUSelectionPolicyResult(value) {
  if (!value || typeof value !== "object") return false;
  if (value.contract !== CANONICAL_NFL_CPU_SELECTION_POLICY_CONTRACT) return false;
  if (value.contractVersion !== CANONICAL_NFL_CPU_SELECTION_POLICY_VERSION) return false;
  if (!Object.values(CANONICAL_NFL_CPU_SELECTION_POLICY_STATES).includes(value.selectionState)) return false;

  if (value.selectionState === "SELECTION_AUTHORIZED") {
    if (!value.selectedPlayerRef || value.selectionAuthorized !== true) return false;
  } else if (value.selectedPlayerRef !== null || value.selectionAuthorized !== false) {
    return false;
  }

  return (
    value.numericSelectionScore === null &&
    value.governance?.legacyDraftBoardFallbackUsed === false &&
    value.governance?.rankFallbackUsed === false &&
    value.governance?.canonicalBpaFallbackUsed === false &&
    value.governance?.runtimeMutationPerformed === false
  );
}

export default Object.freeze({
  CANONICAL_NFL_CPU_SELECTION_POLICY_CONTRACT,
  CANONICAL_NFL_CPU_SELECTION_POLICY_VERSION,
  CANONICAL_NFL_CPU_SELECTION_POLICY_STATES,
  CANONICAL_NFL_CPU_SELECTION_POLICY_METHODOLOGY,
  validateCanonicalNFLCPUSelectionPolicyResult,
});
