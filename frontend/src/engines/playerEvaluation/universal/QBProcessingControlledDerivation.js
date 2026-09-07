import { deriveControlledCanonicalDomainSignal } from "./CanonicalControlledDomainDerivation.js";

export const QB_PROCESSING_CONTROLLED_DERIVATION_VERSION =
  "FIE-QB-PROCESSING-CONTROLLED-DERIVATION-1.0.0";
export const QB_PROCESSING_CONFIDENCE_METHOD =
  "FIE-QB-PROCESSING-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0";

export function deriveQBProcessingIntelligence({ projection, evidenceSignals = [] } = {}) {
  const blockers = [];
  if (projection?.domain !== "playerTraits") blockers.push("PLAYER_TRAITS_PROJECTION_REQUIRED");
  if (projection?.position !== "QB") blockers.push("QB_POSITION_REQUIRED");
  if (!Array.isArray(projection?.targetRefs) || !projection.targetRefs.some((value) => String(value).toLowerCase() === "processing")) {
    blockers.push("PROCESSING_TARGET_REQUIRED");
  }

  if (blockers.length > 0) {
    return Object.freeze({
      traitId: "processing",
      position: "QB",
      available: false,
      score: null,
      confidence: null,
      confidenceKnown: false,
      status: "INVALID_PROCESSING_PROJECTION",
      blockers: Object.freeze(blockers),
      modelStatus: "PROVISIONAL_UNCALIBRATED",
      liveConsumerAuthorized: false,
    });
  }

  const result = deriveControlledCanonicalDomainSignal({
    projection,
    evidenceSignals,
    methodId: "QB_PROCESSING_DIRECT_OBSERVATION_SYNTHESIS",
    methodVersion: QB_PROCESSING_CONTROLLED_DERIVATION_VERSION,
    confidenceMethod: QB_PROCESSING_CONFIDENCE_METHOD,
    minimumEvidenceCount: 2,
    minimumIndependentGroups: 2,
  });

  return Object.freeze({
    traitId: "processing",
    position: "QB",
    footballMeaning: "Speed and accuracy of identifying, interpreting, and responding to football information before and after the snap.",
    directEvidencePolicy: Object.freeze([
      "VERIFIED_FILM_OBSERVATION",
      "VERIFIED_SCOUTING_OBSERVATION",
    ]),
    prohibitedDirectInputs: Object.freeze([
      "LEGACY_AUTHORED_TRAIT_SCORE",
      "LEGACY_FOOTBALL_IQ_SCORE",
      "CONSENSUS_RANKING",
      "RECOGNITION_OR_AWARD",
      "RAW_PRODUCTION_STATISTIC",
    ]),
    modelStatus: "PROVISIONAL_UNCALIBRATED",
    ...result,
  });
}

export default { deriveQBProcessingIntelligence };
