export const CONTEXTUAL_PRODUCTION_CONTRACT = "ContextualProductionIntelligence";
export const CONTEXTUAL_PRODUCTION_VERSION = "FIE-CONTEXTUAL-PRODUCTION-1.0.0";

export const CONTEXTUAL_PRODUCTION_STATUS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
  INVALID: "INVALID",
});

export const PRODUCTION_QUALITY_AUTHORIZATION = Object.freeze({
  FACTUAL_CONTEXT_ONLY: "FACTUAL_CONTEXT_ONLY",
  POSITION_RELATIVE_BENCHMARK_REQUIRED: "POSITION_RELATIVE_BENCHMARK_REQUIRED",
  PROVISIONAL_QUALITY_DERIVATION: "PROVISIONAL_QUALITY_DERIVATION",
  LIVE_AUTHORIZED: "LIVE_AUTHORIZED",
});

function isObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, clone(item)])
  );
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export function createContextualProductionResult(input = {}) {
  const status = Object.values(CONTEXTUAL_PRODUCTION_STATUS).includes(input.status)
    ? input.status
    : CONTEXTUAL_PRODUCTION_STATUS.INVALID;

  const qualityAuthorization = Object.values(PRODUCTION_QUALITY_AUTHORIZATION).includes(
    input.qualityAuthorization
  )
    ? input.qualityAuthorization
    : PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY;

  return deepFreeze({
    contract: CONTEXTUAL_PRODUCTION_CONTRACT,
    contractVersion: CONTEXTUAL_PRODUCTION_VERSION,
    domain: "production",
    position: input.position ?? null,
    playerId: input.playerId ?? null,
    available: status === CONTEXTUAL_PRODUCTION_STATUS.AVAILABLE || status === CONTEXTUAL_PRODUCTION_STATUS.PARTIAL,
    status,
    contextualMetrics: clone(input.contextualMetrics ?? {}),
    context: clone(input.context ?? {}),
    sample: clone(input.sample ?? {}),
    completeness: clone(input.completeness ?? {}),
    provenance: clone(input.provenance ?? {}),
    missingEvidence: Array.isArray(input.missingEvidence) ? [...input.missingEvidence] : [],
    limitations: Array.isArray(input.limitations) ? [...input.limitations] : [],
    quality: {
      score: null,
      confidence: null,
      confidenceKnown: false,
      authorization: qualityAuthorization,
      benchmarkRequired: qualityAuthorization === PRODUCTION_QUALITY_AUTHORIZATION.POSITION_RELATIVE_BENCHMARK_REQUIRED,
      liveConsumerAuthorized: false,
    },
    validation: clone(input.validation ?? { valid: true, errors: [] }),
  });
}

export function isContextualProductionResult(value) {
  return Boolean(
    value &&
      value.contract === CONTEXTUAL_PRODUCTION_CONTRACT &&
      value.contractVersion === CONTEXTUAL_PRODUCTION_VERSION &&
      value.domain === "production"
  );
}

export default {
  createContextualProductionResult,
  isContextualProductionResult,
  CONTEXTUAL_PRODUCTION_STATUS,
  PRODUCTION_QUALITY_AUTHORIZATION,
};
