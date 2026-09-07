import { getTraitsForPosition } from "../../../data/footballIntelligence/scouting/traitDefinitions.js";
import { deriveControlledCanonicalDomainSignal } from "./CanonicalControlledDomainDerivation.js";

export const CANONICAL_PLAYER_TRAIT_CONTROLLED_DERIVATION_VERSION =
  "FIE-CANONICAL-PLAYER-TRAIT-CONTROLLED-DERIVATION-1.0.0";
export const CANONICAL_PLAYER_TRAIT_CONFIDENCE_METHOD =
  "FIE-CANONICAL-PLAYER-TRAIT-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0";

function token(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function deriveCanonicalPlayerTraitIntelligence({
  projection,
  evidenceSignals = [],
  traitId,
} = {}) {
  const normalizedTrait = token(traitId);
  const position = token(projection?.position);
  const validTraits = position ? getTraitsForPosition(position) : [];
  const blockers = [];

  if (projection?.domain !== "playerTraits") blockers.push("PLAYER_TRAITS_PROJECTION_REQUIRED");
  if (!position) blockers.push("POSITION_REQUIRED");
  if (!normalizedTrait) blockers.push("TRAIT_ID_REQUIRED");
  if (normalizedTrait && position && !validTraits.includes(normalizedTrait)) {
    blockers.push("TRAIT_NOT_REGISTERED_FOR_POSITION");
  }
  if (
    normalizedTrait &&
    (!Array.isArray(projection?.targetRefs) ||
      !projection.targetRefs.some((value) => String(value).toLowerCase() === normalizedTrait.toLowerCase()))
  ) {
    blockers.push("TRAIT_TARGET_REQUIRED");
  }

  if (blockers.length > 0) {
    return Object.freeze({
      domain: "playerTraits",
      traitId: normalizedTrait,
      position,
      available: false,
      score: null,
      confidence: null,
      confidenceKnown: false,
      status: "INVALID_PLAYER_TRAIT_PROJECTION",
      blockers: Object.freeze(blockers),
      modelStatus: "PROVISIONAL_UNCALIBRATED",
      liveConsumerAuthorized: false,
    });
  }

  const methodId = `PLAYER_TRAIT_${position}_${normalizedTrait}_DIRECT_OBSERVATION_SYNTHESIS`;
  const result = deriveControlledCanonicalDomainSignal({
    projection,
    evidenceSignals,
    methodId,
    methodVersion: CANONICAL_PLAYER_TRAIT_CONTROLLED_DERIVATION_VERSION,
    confidenceMethod: CANONICAL_PLAYER_TRAIT_CONFIDENCE_METHOD,
    minimumEvidenceCount: 2,
    minimumIndependentGroups: 2,
  });

  return Object.freeze({
    domain: "playerTraits",
    traitId: normalizedTrait,
    position,
    registeredForPosition: true,
    evidenceInterpretation: "POSITION_AWARE_DIRECT_OBSERVATION_SYNTHESIS",
    prohibitedDirectInputs: Object.freeze([
      "LEGACY_AUTHORED_TRAIT_SCORE",
      "LEGACY_FOOTBALL_IQ_SCORE",
      "CONSENSUS_RANKING",
      "RECOGNITION_OR_AWARD",
      "RAW_PRODUCTION_STATISTIC",
      "TEAM_FIT_SCORE",
      "DRAFT_VALUE",
    ]),
    modelStatus: "PROVISIONAL_UNCALIBRATED",
    ...result,
  });
}

export default { deriveCanonicalPlayerTraitIntelligence };
