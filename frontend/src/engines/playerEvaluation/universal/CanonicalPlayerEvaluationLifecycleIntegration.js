import { adaptProspectCanonicalDomainContributions } from "./ProspectCanonicalDomainContributionAdapter.js";
import { adaptNFLCanonicalDomainContributions } from "./NFLCanonicalDomainContributionAdapter.js";

export const CANONICAL_PLAYER_EVALUATION_LIFECYCLE_INTEGRATION_VERSION =
  "FIE-CANONICAL-PLAYER-EVALUATION-LIFECYCLE-INTEGRATION-1.0.0";

export function createProspectEvaluationLifecycleIntegration(input = {}) {
  return Object.freeze({
    contract: "CanonicalPlayerEvaluationLifecycleIntegration",
    contractVersion: CANONICAL_PLAYER_EVALUATION_LIFECYCLE_INTEGRATION_VERSION,
    mode: "SHADOW_ONLY",
    lifecycle: "PROSPECT",
    ...adaptProspectCanonicalDomainContributions(input),
  });
}

export function createNFLEvaluationLifecycleIntegration(input = {}) {
  return Object.freeze({
    contract: "CanonicalPlayerEvaluationLifecycleIntegration",
    contractVersion: CANONICAL_PLAYER_EVALUATION_LIFECYCLE_INTEGRATION_VERSION,
    mode: "SHADOW_ONLY",
    lifecycle: "NFL_PLAYER",
    ...adaptNFLCanonicalDomainContributions(input),
  });
}

export default {
  createProspectEvaluationLifecycleIntegration,
  createNFLEvaluationLifecycleIntegration,
};
