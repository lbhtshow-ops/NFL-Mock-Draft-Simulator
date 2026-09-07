import {
  PLAYER_EVALUATION_CONTRIBUTOR_ROLES,
  PLAYER_EVALUATION_DOMAIN_KINDS,
  PLAYER_EVALUATION_INFORMATION_CLASSES,
} from "./UniversalPlayerEvaluationArchitecture.js";
import {
  canContributeDirectlyToPlayerEvaluation,
  createPlayerEvaluationDomainContribution,
} from "./PlayerEvaluationDomainContributionContract.js";

export const CANONICAL_PLAYER_EVALUATION_DOMAIN_SET_VERSION =
  "FIE-CANONICAL-PLAYER-EVALUATION-DOMAIN-SET-1.0.0";

const DOMAIN_ORDER = Object.freeze([
  PLAYER_EVALUATION_DOMAIN_KINDS.PLAYER_TRAITS,
  PLAYER_EVALUATION_DOMAIN_KINDS.ATHLETICISM,
  PLAYER_EVALUATION_DOMAIN_KINDS.FOOTBALL_IQ,
  PLAYER_EVALUATION_DOMAIN_KINDS.PRODUCTION,
]);

const EXCLUDED_QUALITY_DOMAINS = Object.freeze([
  "schemeFit",
  "teamFit",
  "rosterValue",
  "draftValue",
  "consensus",
  "expectedAvailability",
]);

const array = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => typeof value === "number" && Number.isFinite(value);

function classifyCanonicalResult(domain, result) {
  if (!result || typeof result !== "object") {
    return createPlayerEvaluationDomainContribution({
      domain,
      informationClass: domain === PLAYER_EVALUATION_DOMAIN_KINDS.ATHLETICISM
        ? PLAYER_EVALUATION_INFORMATION_CLASSES.FACT
        : PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE,
      role: PLAYER_EVALUATION_CONTRIBUTOR_ROLES.SUPPORTING,
      available: false,
      score: null,
      missingEvidence: ["canonicalDomainResult"],
      rationale: ["No canonical domain result was supplied to the lifecycle integration boundary."],
      governance: { lifecycleSpecific: true },
    });
  }

  const evidenceRefs = array(result.evidenceRefs);
  const sourceRefs = array(result.sourceRefs?.length ? result.sourceRefs : result.sources);
  const canonicalDerivation = result.canonicalDerivation === true ||
    result?.governance?.canonicalDerivation === true ||
    (typeof result.methodId === "string" && result.methodId.length > 0);
  const provenanceComplete = sourceRefs.length > 0;
  const evidenceReferencesComplete = evidenceRefs.length > 0;
  const liveAuthorized = result.liveConsumerAuthorized === true;
  const qualityScore = finite(result.score) ? result.score : null;

  let informationClass = PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE;
  let role = PLAYER_EVALUATION_CONTRIBUTOR_ROLES.SUPPORTING;

  if (domain === PLAYER_EVALUATION_DOMAIN_KINDS.ATHLETICISM) {
    informationClass = PLAYER_EVALUATION_INFORMATION_CLASSES.FACT;
    role = PLAYER_EVALUATION_CONTRIBUTOR_ROLES.CONTEXT_ONLY;
  }

  return createPlayerEvaluationDomainContribution({
    domain,
    informationClass,
    role,
    available: result.available === true,
    score: qualityScore,
    value: result,
    confidence: finite(result.confidence) ? result.confidence : null,
    evidenceRefs,
    sourceRefs,
    missingEvidence: array(result.missingEvidence?.length ? result.missingEvidence : result.blockers),
    rationale: [
      liveAuthorized
        ? "Canonical domain result declares live-consumer authorization."
        : "Canonical domain result remains shadow/supporting until live-consumer authorization is explicitly granted.",
    ],
    governance: {
      canonicalDerivation,
      provenanceComplete,
      evidenceReferencesComplete,
      calibrationOnly: false,
      lifecycleSpecific: true,
    },
  });
}

function compatibilityContribution(domain, result) {
  return createPlayerEvaluationDomainContribution({
    domain,
    informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.CALIBRATION_CONTEXT,
    role: PLAYER_EVALUATION_CONTRIBUTOR_ROLES.CALIBRATION_ONLY,
    sourceResult: result || null,
    available: Boolean(result?.available),
    score: finite(result?.score) ? result.score : null,
    confidence: finite(result?.confidence) ? result.confidence : 0,
    sourceRefs: array(result?.sources),
    missingEvidence: array(result?.missingEvidence),
    rationale: ["Existing lifecycle input retained for compatibility/calibration visibility only."],
    governance: {
      canonicalDerivation: false,
      provenanceComplete: false,
      evidenceReferencesComplete: false,
      calibrationOnly: true,
      lifecycleSpecific: true,
    },
  });
}

export function createCanonicalPlayerEvaluationDomainSet({
  lifecycleTarget = null,
  canonicalResults = {},
  compatibilityResults = {},
} = {}) {
  const canonical = {};
  const compatibility = {};

  DOMAIN_ORDER.forEach((domain) => {
    canonical[domain] = classifyCanonicalResult(domain, canonicalResults?.[domain]);
    compatibility[domain] = compatibilityContribution(domain, compatibilityResults?.[domain]);
  });

  const directDomains = DOMAIN_ORDER.filter((domain) =>
    canContributeDirectlyToPlayerEvaluation(canonical[domain])
  );

  return Object.freeze({
    contract: "CanonicalPlayerEvaluationDomainSet",
    contractVersion: CANONICAL_PLAYER_EVALUATION_DOMAIN_SET_VERSION,
    lifecycleTarget,
    domains: DOMAIN_ORDER,
    canonical: Object.freeze(canonical),
    compatibility: Object.freeze(compatibility),
    excludedQualityDomains: EXCLUDED_QUALITY_DOMAINS,
    directDomains: Object.freeze([]),
    directEligibleDomains: Object.freeze(directDomains),
    liveCanonicalDomainScoringAuthorized: false,
    integrationMode: "SHADOW_ONLY",
    gradeMutationAuthorized: false,
  });
}

export function validateCanonicalPlayerEvaluationDomainSet(value) {
  const errors = [];
  if (value?.contract !== "CanonicalPlayerEvaluationDomainSet") errors.push("INVALID_DOMAIN_SET_CONTRACT");
  if (!Array.isArray(value?.domains) || value.domains.join("|") !== DOMAIN_ORDER.join("|")) {
    errors.push("PLAYER_QUALITY_DOMAIN_SET_MUST_CONTAIN_EXACTLY_FOUR_CANONICAL_DOMAINS");
  }
  if (value?.excludedQualityDomains?.some((domain) => value?.domains?.includes(domain))) {
    errors.push("EXCLUDED_DOMAIN_ENTERED_PLAYER_QUALITY_SET");
  }
  if (value?.gradeMutationAuthorized !== false) errors.push("SHADOW_INTEGRATION_MAY_NOT_MUTATE_GRADE");
  return Object.freeze({ valid: errors.length === 0, errors: Object.freeze(errors) });
}

export default {
  CANONICAL_PLAYER_EVALUATION_DOMAIN_SET_VERSION,
  createCanonicalPlayerEvaluationDomainSet,
  validateCanonicalPlayerEvaluationDomainSet,
};
