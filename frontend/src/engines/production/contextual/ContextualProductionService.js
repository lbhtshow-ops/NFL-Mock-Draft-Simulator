import { createProductionInput } from "../ProductionInputProjection.js";
import {
  CONTEXTUAL_PRODUCTION_STATUS,
  PRODUCTION_QUALITY_AUTHORIZATION,
  createContextualProductionResult,
} from "./ContextualProductionContract.js";
import {
  getPositionProductionSpecification,
  normalizeProductionPosition,
} from "./PositionProductionSpecificationRegistry.js";
import { deriveQBContextualProduction } from "./QBContextualProductionDerivation.js";
import { deriveFoundationPositionContextualProduction } from "./FoundationPositionContextualProductionDerivations.js";

export const CONTEXTUAL_PRODUCTION_SERVICE_VERSION =
  "FIE-CONTEXTUAL-PRODUCTION-SERVICE-1.1.0";

export function deriveContextualProduction(productionInput, options = {}) {
  const input = createProductionInput(productionInput);
  if (!input.validation.valid) {
    return createContextualProductionResult({
      status: CONTEXTUAL_PRODUCTION_STATUS.INVALID,
      position: input.playerContext?.position ?? null,
      playerId: input.playerContext?.playerId ?? null,
      qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
      limitations: ["Invalid Production input blocks contextual derivation."],
      validation: input.validation,
    });
  }

  const position = normalizeProductionPosition(input.playerContext.position);
  const spec = getPositionProductionSpecification(position);
  if (!spec) {
    return createContextualProductionResult({
      status: CONTEXTUAL_PRODUCTION_STATUS.UNAVAILABLE,
      position,
      playerId: input.playerContext.playerId,
      qualityAuthorization: PRODUCTION_QUALITY_AUTHORIZATION.FACTUAL_CONTEXT_ONLY,
      limitations: ["No supported position Production specification exists."],
    });
  }

  if (position === "QB") {
    return deriveQBContextualProduction(input, { benchmark: options?.benchmark ?? null });
  }

  return deriveFoundationPositionContextualProduction(input, {
    benchmark: options?.benchmark ?? null,
  });
}

export default { deriveContextualProduction };
