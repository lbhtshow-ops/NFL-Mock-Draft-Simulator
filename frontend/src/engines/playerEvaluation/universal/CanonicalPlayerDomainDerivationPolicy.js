export const CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY_VERSION = "FIE-CANONICAL-PLAYER-DOMAIN-DERIVATION-POLICY-1.0.0";

export const CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY = Object.freeze({
  version: CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY_VERSION,
  principle: "EVIDENCE_IS_THE_ASSET_GRADES_ARE_OUTPUTS",
  pipeline: Object.freeze([
    "GOVERNED_EVIDENCE",
    "EVIDENCE_RESOLUTION",
    "CANONICAL_TRAIT_OR_DOMAIN_DERIVATION",
    "POSITION_INTELLIGENCE",
    "PLAYER_EVALUATION",
  ]),
  domains: Object.freeze({
    playerTraits: Object.freeze({
      targetClass: "DERIVED_INTELLIGENCE",
      currentAuthority: "TRANSITIONAL_AUTHORED_VECTOR_ONLY",
      canonicalDerivationReady: false,
      requiresTraitRegistryDefinition: true,
      requiresEvidenceLinks: true,
      requiresPositionRelevance: true,
      legacyScoresMayBeCalibrationOnly: true,
    }),
    athleticism: Object.freeze({
      targetClass: "DERIVED_INTELLIGENCE_FROM_FACTUAL_ATHLETIC_EVIDENCE",
      currentAuthority: "CANONICAL_FACTUAL_EVIDENCE_REPORT",
      canonicalDerivationReady: false,
      requiresVerifiedMeasurementsOrTesting: true,
      requiresTestingContext: true,
      legacyModeledScoresMayBeCalibrationOnly: true,
    }),
    footballIQ: Object.freeze({
      targetClass: "DERIVED_INTELLIGENCE",
      currentAuthority: "TRANSITIONAL_AUTHORED_SCORES_ONLY",
      canonicalDerivationReady: false,
      requiresEvidenceLinks: true,
      requiresPositionAwareComponents: true,
      legacyScoresMayBeCalibrationOnly: true,
    }),
  }),
  evidenceRules: Object.freeze({
    verificationRequiredForCanonicalDerivation: true,
    provenanceRequired: true,
    evidenceReferencesRequired: true,
    sourceIndependenceMustBeRepresentable: true,
    conflictsMustBeRepresentable: true,
    recencyMustBeRepresentable: true,
    missingEvidenceMayReduceConfidence: true,
    missingEvidenceMayDirectlyReduceQuality: false,
    consensusMayDirectlySetTraitScore: false,
    recognitionMayDirectlySetTraitScore: false,
  }),
  confidenceRules: Object.freeze({
    confidenceIsQuality: false,
    coverageInfluencesConfidence: true,
    confidenceRequiresGovernedMethod: true,
    unknownConfidenceMustRemainExplicit: true,
  }),
  ownership: Object.freeze({
    factsAndEvidence: "FID_AND_GOVERNED_ACQUISITION",
    evidenceResolution: "FIE_EVIDENCE_RESOLUTION",
    domainDerivation: "FIE_CANONICAL_DOMAIN_ENGINES",
    positionInterpretation: "FIE_POSITION_MODELS",
    overallEvaluation: "FIE_AUTHORIZED_PLAYER_EVALUATORS",
  }),
});

export function getCanonicalPlayerDomainDerivationPolicy() {
  return CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY;
}

export default CANONICAL_PLAYER_DOMAIN_DERIVATION_POLICY;
