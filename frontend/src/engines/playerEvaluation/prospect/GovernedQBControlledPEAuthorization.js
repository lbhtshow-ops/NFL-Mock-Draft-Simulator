import {
  DATA_STATES,
  EVIDENCE_LEVELS,
  createIntelligenceResult,
} from "../../contracts/IntelligenceResultContract.js";
import { projectCanonicalPlayerDomainEvidence } from "../universal/CanonicalPlayerDomainEvidenceProjection.js";
import { deriveCanonicalPlayerTraitIntelligence } from "../universal/CanonicalPlayerTraitControlledDerivation.js";
import { getG2B3JQBCriticalObservationEvidence } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/sprintG2B_3J/GovernedQBCriticalObservationEvidence2026.js";

export const GOVERNED_QB_CONTROLLED_PE_AUTHORIZATION_VERSION =
  "FIE-G2B-3J-QB-CONTROLLED-PE-AUTHORIZATION-1.0.0";

const DJ = "app-prospect:2027:dj-lagway";
const MIN_GROUPS = 2;
const MIN_CONFIDENCE = 0.70;

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function uniqueStrings(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .filter((value) => typeof value === "string" && value.trim())
        .map((value) => value.trim())
    ),
  ];
}

function snapshot(result) {
  if (!result || typeof result !== "object") return null;
  return Object.freeze({
    available: result.available === true,
    score: finite(result.score) ? result.score : null,
    confidence: finite(result.confidence) ? result.confidence : null,
    status: result.status || result.modelStatus || null,
    evidenceRefs: Object.freeze(uniqueStrings(result.evidenceRefs)),
    sourceRefs: Object.freeze(uniqueStrings(result.sourceRefs || result.sources)),
    independentEvidenceGroups:
      Number.isInteger(result.independentEvidenceGroups)
        ? result.independentEvidenceGroups
        : null,
    directionalSpread: finite(result.directionalSpread)
      ? result.directionalSpread
      : 0,
    liveConsumerAuthorized: result.liveConsumerAuthorized === true,
  });
}

function buildUnavailable(status, blockers = []) {
  return Object.freeze({
    version: GOVERNED_QB_CONTROLLED_PE_AUTHORIZATION_VERSION,
    subjectRef: DJ,
    position: "QB",
    available: false,
    status,
    blockers: Object.freeze([...blockers]),
    canonicalResults: Object.freeze({}),
    playerEvaluationScoringAuthorized: false,
    liveConsumerAuthorized: false,
    gradeMutationAuthorized: false,
  });
}

function derivePocketPresence() {
  const evidence = getG2B3JQBCriticalObservationEvidence(DJ);
  const projection = projectCanonicalPlayerDomainEvidence({
    domain: "playerTraits",
    subjectRef: DJ,
    position: "QB",
    targetRefs: ["pocketPresence"],
    evidenceArtifacts: evidence.artifacts,
    derivationMethod: "QB_POCKET_PRESENCE_DIRECT_OBSERVATION_SYNTHESIS",
    derivationVersion: "FIE-G2B-3J-QB-POCKET-PRESENCE-DERIVATION-1.0.0",
    confidenceMethod: "FIE-CANONICAL-PLAYER-TRAIT-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
  });

  return deriveCanonicalPlayerTraitIntelligence({
    projection,
    evidenceSignals: evidence.signals,
    traitId: "pocketPresence",
  });
}

function validateSignal(label, result, blockers) {
  if (!(result?.available === true && finite(result?.score))) {
    blockers.push(`${label}:AVAILABLE_SCORE_REQUIRED`);
    return;
  }
  if (!finite(result.confidence) || result.confidence < MIN_CONFIDENCE) {
    blockers.push(`${label}:MINIMUM_CONFIDENCE_${MIN_CONFIDENCE}_REQUIRED`);
  }
  if (
    !Number.isInteger(result.independentEvidenceGroups) ||
    result.independentEvidenceGroups < MIN_GROUPS
  ) {
    blockers.push(`${label}:MINIMUM_${MIN_GROUPS}_INDEPENDENT_GROUPS_REQUIRED`);
  }
  if (result.liveConsumerAuthorized === true) {
    blockers.push(`${label}:UNEXPECTED_LIVE_CONSUMER_AUTHORIZATION`);
  }
}

function makePlayerTraits({ traits, pocketPresence }) {
  const vector = Object.freeze({
    Accuracy: traits.accuracy.score,
    ArmStrength: traits.armStrength.score,
    Processing: traits.processing.score,
    PocketPresence: pocketPresence.score,
  });

  const all = [traits.accuracy, traits.armStrength, traits.processing, pocketPresence];
  const evidenceRefs = uniqueStrings(all.flatMap((entry) => entry.evidenceRefs || []));
  const sourceRefs = uniqueStrings(all.flatMap((entry) => entry.sourceRefs || []));
  const confidence = Math.min(...all.map((entry) => entry.confidence));

  const result = createIntelligenceResult({
    domain: "playerTraits",
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    score: null,
    value: Object.freeze({
      type: "VECTOR",
      data: vector,
      coverage: Object.freeze(["Accuracy", "ArmStrength", "Processing", "PocketPresence"]),
      intentionallyOmitted: Object.freeze(["Anticipation", "Mobility", "Playmaking", "Creativity", "Mechanics"]),
    }),
    confidence,
    evidenceLevel: EVIDENCE_LEVELS.MODERATE,
    playerId: DJ,
    summary:
      "Controlled QB Player Traits vector authorized for subject-scoped internal provisional Player Evaluation. No overall Player Traits scalar is asserted.",
    explanation: {
      positiveFactors: [
        "Required Accuracy, Arm Talent support, Processing support, and Pocket Presence observations are governed and multi-source.",
      ],
      limitingFactors: [
        "The vector remains provisional and not outcome-calibrated.",
        "Optional QB traits remain intentionally absent rather than inferred.",
      ],
      contextualFactors: [
        "Pocket Presence is synthesized from two independent current observation groups.",
      ],
    },
    evidence: evidenceRefs.map((ref) => ({ ref })),
    sources: sourceRefs,
    rawData: Object.freeze({
      governance: Object.freeze({
        canonicalDerivation: true,
        subjectScopedAuthorization: true,
        playerEvaluationScoringAuthorized: true,
        gradeMutationAuthorized: true,
        liveConsumerAuthorized: false,
        calibrationStatus: "PROVISIONAL_UNCALIBRATED",
        noPlayerTraitsScalarAsserted: true,
      }),
      sourceRefs,
      evidenceRefs,
    }),
    frameworkVersion: GOVERNED_QB_CONTROLLED_PE_AUTHORIZATION_VERSION,
    modelVersion: "QB-PLAYER-TRAITS-CONTROLLED-VECTOR-1.0.0",
    dataVersion: "G2B-3J",
  });

  return Object.freeze({
    ...result,
    evidenceRefs: Object.freeze(evidenceRefs),
    sourceRefs: Object.freeze(sourceRefs),
    canonicalDerivation: true,
    methodId: "QB_REQUIRED_PLAYER_TRAITS_CONTROLLED_VECTOR",
    liveConsumerAuthorized: false,
    governance: Object.freeze({
      canonicalDerivation: true,
      provenanceComplete: sourceRefs.length > 0,
      evidenceReferencesComplete: evidenceRefs.length > 0,
      playerEvaluationScoringAuthorized: true,
      gradeMutationAuthorized: true,
      liveConsumerAuthorized: false,
      subjectScopedAuthorization: true,
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
    }),
  });
}

function makeFootballIQ({ decisionMaking }) {
  const evidenceRefs = uniqueStrings(decisionMaking.evidenceRefs);
  const sourceRefs = uniqueStrings(decisionMaking.sourceRefs);

  const result = createIntelligenceResult({
    domain: "footballIQ",
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    // The source adapter requires a scalar to authorize structured football-IQ
    // profile use. This scalar is exactly the one governed available subcomponent;
    // it is not represented as a complete Football IQ grade.
    score: decisionMaking.score,
    value: Object.freeze({
      type: "CONTROLLED_PARTIAL_DOMAIN_SCALAR",
      knownSubcomponents: Object.freeze(["decisionMaking"]),
      missingSubcomponents: Object.freeze(["anticipation", "situationalAwareness"]),
      scalarRepresentsOnlyKnownEvidence: true,
    }),
    confidence: decisionMaking.confidence,
    evidenceLevel: EVIDENCE_LEVELS.MODERATE,
    playerId: DJ,
    summary:
      "Controlled partial QB Football IQ result exposing only governed Decision Making evidence for the canonical QB model.",
    explanation: {
      positiveFactors: ["Decision Making has two independent governed direct-observation groups."],
      limitingFactors: [
        "This is not a complete Football IQ grade.",
        "Anticipation and situational-awareness fields remain missing and are not inferred.",
      ],
      contextualFactors: [
        "Processing remains supplied independently through the governed QB Player Traits vector.",
      ],
    },
    evidence: evidenceRefs.map((ref) => ({ ref })),
    sources: sourceRefs,
    rawData: Object.freeze({
      profile: Object.freeze({
        mentalProcessing: Object.freeze({
          decisionMaking: decisionMaking.score,
        }),
      }),
      governance: Object.freeze({
        canonicalDerivation: true,
        subjectScopedAuthorization: true,
        playerEvaluationScoringAuthorized: true,
        gradeMutationAuthorized: true,
        liveConsumerAuthorized: false,
        calibrationStatus: "PROVISIONAL_UNCALIBRATED",
        partialDomainScalar: true,
        knownSubcomponents: Object.freeze(["decisionMaking"]),
      }),
      sourceRefs,
      evidenceRefs,
    }),
    frameworkVersion: GOVERNED_QB_CONTROLLED_PE_AUTHORIZATION_VERSION,
    modelVersion: "QB-FOOTBALL-IQ-CONTROLLED-PARTIAL-1.0.0",
    dataVersion: "G2B-3G-R2",
  });

  return Object.freeze({
    ...result,
    evidenceRefs: Object.freeze(evidenceRefs),
    sourceRefs: Object.freeze(sourceRefs),
    canonicalDerivation: true,
    methodId: "QB_DECISION_MAKING_CONTROLLED_PARTIAL_FOOTBALL_IQ",
    liveConsumerAuthorized: false,
    governance: Object.freeze({
      canonicalDerivation: true,
      provenanceComplete: sourceRefs.length > 0,
      evidenceReferencesComplete: evidenceRefs.length > 0,
      playerEvaluationScoringAuthorized: true,
      gradeMutationAuthorized: true,
      liveConsumerAuthorized: false,
      subjectScopedAuthorization: true,
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      partialDomainScalar: true,
    }),
  });
}

export function resolveGovernedQBControlledPEAuthorization({ subjectRef, shadowMigration } = {}) {
  if (subjectRef !== DJ) {
    return buildUnavailable("QB_SUBJECT_NOT_APPROVED", ["SUBJECT_NOT_DJ_LAGWAY"]);
  }
  if (!shadowMigration?.available || shadowMigration?.position !== "QB") {
    return buildUnavailable("QB_SHADOW_MIGRATION_REQUIRED", ["GOVERNED_QB_SHADOW_MIGRATION_REQUIRED"]);
  }

  const playerTraitsShadow = shadowMigration?.canonicalResults?.playerTraits?.value?.vector || {};
  const footballIqShadow = shadowMigration?.canonicalResults?.footballIQ?.value?.vector || {};
  const traits = {
    accuracy: snapshot(playerTraitsShadow.accuracy),
    armStrength: snapshot(playerTraitsShadow.armStrength),
    processing: snapshot(footballIqShadow.processing),
    decisionMaking: snapshot(playerTraitsShadow.decisionMaking),
  };
  const pocketPresence = snapshot(derivePocketPresence());
  const blockers = [];

  validateSignal("accuracy", traits.accuracy, blockers);
  validateSignal("armStrength", traits.armStrength, blockers);
  validateSignal("processing", traits.processing, blockers);
  validateSignal("decisionMaking", traits.decisionMaking, blockers);
  validateSignal("pocketPresence", pocketPresence, blockers);

  if (blockers.length) {
    return buildUnavailable("QB_CONTROLLED_PE_AUTHORIZATION_REQUIREMENTS_NOT_MET", blockers);
  }

  const playerTraits = makePlayerTraits({ traits, pocketPresence });
  const footballIQ = makeFootballIQ({ decisionMaking: traits.decisionMaking });
  const sourceRefs = uniqueStrings([
    ...(playerTraits.sourceRefs || []),
    ...(footballIQ.sourceRefs || []),
  ]);
  const evidenceRefs = uniqueStrings([
    ...(playerTraits.evidenceRefs || []),
    ...(footballIQ.evidenceRefs || []),
  ]);

  return Object.freeze({
    version: GOVERNED_QB_CONTROLLED_PE_AUTHORIZATION_VERSION,
    subjectRef: DJ,
    position: "QB",
    available: true,
    status: "QB_CONTROLLED_PROVISIONAL_PE_AUTHORIZATION_GRANTED",
    canonicalResults: Object.freeze({ playerTraits, footballIQ }),
    playerEvaluationScoringAuthorized: true,
    liveConsumerAuthorized: false,
    gradeMutationAuthorized: true,
    authorizationScope: "SUBJECT_SCOPED_INTERNAL_PLAYER_EVALUATION_ONLY",
    calibrationStatus: "PROVISIONAL_UNCALIBRATED",
    evidenceRefs: Object.freeze(evidenceRefs),
    sourceRefs: Object.freeze(sourceRefs),
    qbRequiredComponentCoverage: Object.freeze({
      accuracy: true,
      armTalent: true,
      processing: true,
      decisionMaking: true,
      pocketManagement: true,
    }),
    policy: Object.freeze({
      noDuplicatedFieldFabrication: true,
      noAnticipationInference: true,
      noSituationalAwarenessInference: true,
      noOptionalTraitFabrication: true,
      secondaryScoutingRequiresFutureFilmVerification: true,
    }),
  });
}

export default Object.freeze({ resolveGovernedQBControlledPEAuthorization });
