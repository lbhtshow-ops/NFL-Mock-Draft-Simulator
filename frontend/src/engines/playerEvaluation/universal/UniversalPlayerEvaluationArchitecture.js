export const UNIVERSAL_PLAYER_EVALUATION_ARCHITECTURE_VERSION =
  "FIE-UNIVERSAL-PLAYER-EVALUATION-ARCHITECTURE-1.0.0";

export const UNIVERSAL_PLAYER_SUBJECT_KINDS = Object.freeze({
  PROSPECT: "PROSPECT",
  NFL_PLAYER: "NFL_PLAYER",
});

export const PLAYER_EVALUATION_DOMAIN_KINDS = Object.freeze({
  PLAYER_TRAITS: "playerTraits",
  ATHLETICISM: "athleticism",
  FOOTBALL_IQ: "footballIQ",
  PRODUCTION: "production",
});

export const PLAYER_EVALUATION_INFORMATION_CLASSES = Object.freeze({
  FACT: "FACT",
  DERIVED_INTELLIGENCE: "DERIVED_INTELLIGENCE",
  CALIBRATION_CONTEXT: "CALIBRATION_CONTEXT",
  PRESENTATION: "PRESENTATION",
});

export const PLAYER_EVALUATION_CONTRIBUTOR_ROLES = Object.freeze({
  DIRECT: "DIRECT",
  SUPPORTING: "SUPPORTING",
  CONTEXT_ONLY: "CONTEXT_ONLY",
  CALIBRATION_ONLY: "CALIBRATION_ONLY",
  EXCLUDED: "EXCLUDED",
});

export const PLAYER_EVALUATION_LIFECYCLE_TARGETS = Object.freeze({
  PROSPECT_PROJECTED_NFL_QUALITY: "PROSPECT_PROJECTED_NFL_QUALITY",
  NFL_PRESENT_PLAYING_QUALITY: "NFL_PRESENT_PLAYING_QUALITY",
  NFL_HISTORICAL_AS_OF_QUALITY: "NFL_HISTORICAL_AS_OF_QUALITY",
});

export const UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS = Object.freeze({
  canonicalOverallBoundary: "CanonicalPlayerCaliberResult",
  intelligenceEnvelope: "IntelligenceResultContract",
  factsMayDirectlySetOverallGrade: false,
  calibrationMayDirectlySetOverallGrade: false,
  presentationMayDirectlySetOverallGrade: false,
  missingEvidenceImpliesPoorPerformance: false,
  confidenceIsPlayerQuality: false,
  teamFitIsPlayerQuality: false,
  rosterValueIsPlayerQuality: false,
  draftValueIsPlayerQuality: false,
  lifecycleAdaptersRequired: true,
  provenanceRequiredForDerivedIntelligence: true,
  evidenceReferencesRequiredForDerivedIntelligence: true,
});

export const UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY = Object.freeze({
  [PLAYER_EVALUATION_DOMAIN_KINDS.PLAYER_TRAITS]: Object.freeze({
    informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE,
    canonicalScoreRequired: false,
    vectorPermitted: true,
    directEvaluationUsePermittedWhenGoverned: true,
    currentState: "CONTROLLED_CANONICAL_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED",
  }),
  [PLAYER_EVALUATION_DOMAIN_KINDS.ATHLETICISM]: Object.freeze({
    informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.FACT,
    canonicalScoreRequired: false,
    vectorPermitted: true,
    directEvaluationUsePermittedWhenGoverned: false,
    currentState: "CANONICAL_FACTUAL_EVIDENCE_AVAILABLE_POSITION_RELATIVE_QUALITY_DERIVATION_PENDING",
  }),
  [PLAYER_EVALUATION_DOMAIN_KINDS.FOOTBALL_IQ]: Object.freeze({
    informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE,
    canonicalScoreRequired: false,
    vectorPermitted: true,
    directEvaluationUsePermittedWhenGoverned: true,
    currentState: "CONTROLLED_CANONICAL_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED",
  }),
  [PLAYER_EVALUATION_DOMAIN_KINDS.PRODUCTION]: Object.freeze({
    informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.FACT,
    canonicalScoreRequired: false,
    vectorPermitted: true,
    directEvaluationUsePermittedWhenGoverned: false,
    currentState: "CONTEXTUAL_POSITION_PRODUCTION_INTELLIGENCE_AVAILABLE_OVERALL_QUALITY_DISABLED",
  }),
});

export const UNIVERSAL_PLAYER_EVALUATION_LAYER_OWNERSHIP = Object.freeze({
  evidence: "FID_AND_GOVERNED_ACQUISITION",
  domainDerivation: "FIE_CANONICAL_DOMAIN_ENGINES",
  lifecycleEvaluation: "FIE_AUTHORIZED_PLAYER_EVALUATORS",
  sharedCaliberProjection: "CanonicalPlayerCaliberService",
  presentation: "APPLICATION_CONSUMERS",
});

export function getUniversalPlayerEvaluationArchitecture() {
  return Object.freeze({
    version: UNIVERSAL_PLAYER_EVALUATION_ARCHITECTURE_VERSION,
    pipeline: Object.freeze([
      "GOVERNED_EVIDENCE",
      "CANONICAL_DOMAIN_INTELLIGENCE",
      "LIFECYCLE_SPECIFIC_PLAYER_EVALUATION",
      "CANONICAL_PLAYER_CALIBER",
      "EXECUTIVE_SUMMARY_PRESENTATION",
    ]),
    guardrails: UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS,
    domainPolicy: UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY,
    ownership: UNIVERSAL_PLAYER_EVALUATION_LAYER_OWNERSHIP,
  });
}

export default {
  UNIVERSAL_PLAYER_EVALUATION_ARCHITECTURE_VERSION,
  UNIVERSAL_PLAYER_SUBJECT_KINDS,
  PLAYER_EVALUATION_DOMAIN_KINDS,
  PLAYER_EVALUATION_INFORMATION_CLASSES,
  PLAYER_EVALUATION_CONTRIBUTOR_ROLES,
  PLAYER_EVALUATION_LIFECYCLE_TARGETS,
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS,
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY,
  UNIVERSAL_PLAYER_EVALUATION_LAYER_OWNERSHIP,
  getUniversalPlayerEvaluationArchitecture,
};
