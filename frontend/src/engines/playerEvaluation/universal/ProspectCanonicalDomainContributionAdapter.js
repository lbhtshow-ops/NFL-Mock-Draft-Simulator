import { PLAYER_EVALUATION_LIFECYCLE_TARGETS } from "./UniversalPlayerEvaluationArchitecture.js";
import { createCanonicalPlayerEvaluationDomainSet } from "./CanonicalPlayerEvaluationDomainSet.js";

export const PROSPECT_CANONICAL_DOMAIN_CONTRIBUTION_ADAPTER_VERSION =
  "FIE-PROSPECT-CANONICAL-DOMAIN-CONTRIBUTION-ADAPTER-1.0.0";

export function adaptProspectCanonicalDomainContributions({
  canonicalResults = {},
  compatibilityIntelligence = {},
} = {}) {
  const set = createCanonicalPlayerEvaluationDomainSet({
    lifecycleTarget: PLAYER_EVALUATION_LIFECYCLE_TARGETS.PROSPECT_PROJECTED_NFL_QUALITY,
    canonicalResults,
    compatibilityResults: {
      playerTraits: compatibilityIntelligence?.playerTraits || compatibilityIntelligence?.traits || null,
      athleticism: compatibilityIntelligence?.athleticism || compatibilityIntelligence?.athletics || null,
      footballIQ: compatibilityIntelligence?.footballIQ || null,
      production: compatibilityIntelligence?.production || null,
    },
  });

  return Object.freeze({
    adapter: "ProspectCanonicalDomainContributionAdapter",
    adapterVersion: PROSPECT_CANONICAL_DOMAIN_CONTRIBUTION_ADAPTER_VERSION,
    subjectKind: "PROSPECT",
    domainSet: set,
    positionModelInputChanged: false,
    overallGradeChanged: false,
    schemeFitExcludedFromPlayerQuality: true,
    liveMigrationAuthorized: false,
  });
}

export default { adaptProspectCanonicalDomainContributions };
