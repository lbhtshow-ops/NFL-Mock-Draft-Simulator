import { PLAYER_EVALUATION_LIFECYCLE_TARGETS } from "./UniversalPlayerEvaluationArchitecture.js";
import { createCanonicalPlayerEvaluationDomainSet } from "./CanonicalPlayerEvaluationDomainSet.js";

export const NFL_CANONICAL_DOMAIN_CONTRIBUTION_ADAPTER_VERSION =
  "FIE-NFL-CANONICAL-DOMAIN-CONTRIBUTION-ADAPTER-1.0.0";

export function adaptNFLCanonicalDomainContributions({
  canonicalResults = {},
  nflEvaluation = null,
} = {}) {
  const set = createCanonicalPlayerEvaluationDomainSet({
    lifecycleTarget: PLAYER_EVALUATION_LIFECYCLE_TARGETS.NFL_PRESENT_PLAYING_QUALITY,
    canonicalResults,
    compatibilityResults: {},
  });

  return Object.freeze({
    adapter: "NFLCanonicalDomainContributionAdapter",
    adapterVersion: NFL_CANONICAL_DOMAIN_CONTRIBUTION_ADAPTER_VERSION,
    subjectKind: "NFL_PLAYER",
    domainSet: set,
    legacyEvaluator: "PlayerRosterEvaluationEngine",
    legacyPlayerQuality: typeof nflEvaluation?.playerQuality === "number"
      ? nflEvaluation.playerQuality
      : null,
    playerQualityChanged: false,
    liveMigrationAuthorized: false,
  });
}

export default { adaptNFLCanonicalDomainContributions };
