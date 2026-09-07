import { deriveControlledCanonicalDomainSignal } from "./CanonicalControlledDomainDerivation.js";

export const CANONICAL_FOOTBALL_IQ_CONTROLLED_DERIVATION_VERSION =
  "FIE-CANONICAL-FOOTBALL-IQ-CONTROLLED-DERIVATION-1.0.0";
export const CANONICAL_FOOTBALL_IQ_CONFIDENCE_METHOD =
  "FIE-CANONICAL-FOOTBALL-IQ-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0";

export const FOOTBALL_IQ_COMPONENT_REGISTRY = Object.freeze({
  processingSpeed: "Speed of identifying and interpreting football information within the responsibilities of the declared position.",
  playRecognition: "Ability to recognize opponent structure, concepts, and developing play information within the responsibilities of the declared position.",
  anticipation: "Ability to act on football information before the outcome is fully visible, within the responsibilities of the declared position.",
  decisionMaking: "Quality and timeliness of football decisions within the responsibilities of the declared position.",
  situationalAwareness: "Awareness of game, down, distance, clock, field, assignment, and contextual football conditions relevant to the declared position.",
  leadership: "Observable football leadership behavior relevant to communication, command, accountability, and team function.",
  communication: "Ability to communicate football information, adjustments, and responsibilities accurately and effectively.",
  coachability: "Observable responsiveness to instruction, correction, and football-learning demands.",
  competitiveToughness: "Observable competitive response under football stress, adversity, and physical or mental pressure.",
  discipline: "Consistency of assignment, rule, technique, and situational discipline in football contexts.",
});

function token(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function deriveCanonicalFootballIQIntelligence({
  projection,
  evidenceSignals = [],
  componentId,
} = {}) {
  const normalizedComponent = token(componentId);
  const position = token(projection?.position);
  const blockers = [];

  if (projection?.domain !== "footballIQ") blockers.push("FOOTBALL_IQ_PROJECTION_REQUIRED");
  if (!position) blockers.push("POSITION_REQUIRED");
  if (!normalizedComponent) blockers.push("FOOTBALL_IQ_COMPONENT_REQUIRED");
  if (normalizedComponent && !Object.prototype.hasOwnProperty.call(FOOTBALL_IQ_COMPONENT_REGISTRY, normalizedComponent)) {
    blockers.push("FOOTBALL_IQ_COMPONENT_NOT_REGISTERED");
  }
  if (
    normalizedComponent &&
    (!Array.isArray(projection?.targetRefs) ||
      !projection.targetRefs.some((value) => String(value).toLowerCase() === normalizedComponent.toLowerCase()))
  ) {
    blockers.push("FOOTBALL_IQ_COMPONENT_TARGET_REQUIRED");
  }

  if (blockers.length > 0) {
    return Object.freeze({
      domain: "footballIQ",
      componentId: normalizedComponent,
      position,
      available: false,
      score: null,
      confidence: null,
      confidenceKnown: false,
      status: "INVALID_FOOTBALL_IQ_PROJECTION",
      blockers: Object.freeze(blockers),
      modelStatus: "PROVISIONAL_UNCALIBRATED",
      liveConsumerAuthorized: false,
    });
  }

  const methodId = `FOOTBALL_IQ_${position}_${normalizedComponent}_DIRECT_OBSERVATION_SYNTHESIS`;
  const result = deriveControlledCanonicalDomainSignal({
    projection,
    evidenceSignals,
    methodId,
    methodVersion: CANONICAL_FOOTBALL_IQ_CONTROLLED_DERIVATION_VERSION,
    confidenceMethod: CANONICAL_FOOTBALL_IQ_CONFIDENCE_METHOD,
    minimumEvidenceCount: 2,
    minimumIndependentGroups: 2,
  });

  return Object.freeze({
    domain: "footballIQ",
    componentId: normalizedComponent,
    position,
    footballMeaning: FOOTBALL_IQ_COMPONENT_REGISTRY[normalizedComponent],
    positionAware: true,
    evidenceInterpretation: "POSITION_AWARE_DIRECT_OBSERVATION_SYNTHESIS",
    prohibitedDirectInputs: Object.freeze([
      "LEGACY_AUTHORED_FOOTBALL_IQ_SCORE",
      "LEGACY_AUTHORED_TRAIT_SCORE",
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

export default { deriveCanonicalFootballIQIntelligence, FOOTBALL_IQ_COMPONENT_REGISTRY };
