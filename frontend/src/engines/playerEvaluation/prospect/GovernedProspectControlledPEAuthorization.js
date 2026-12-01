import { resolveGovernedQBControlledPEAuthorization } from "./GovernedQBControlledPEAuthorization.js";
import { resolveP27ControlledPEExpansion } from "./P27ControlledPEExpansion.js";
import { P27_PROPOSED_POSITION_POLICY_ACTIVE, P27_PROPOSED_POSITION_POLICY_VERSION, P27_PROPOSED_PLAYER_TRAITS_POLICIES } from "./P27ProposedPositionEvaluationPolicy.js";
import {
  DATA_STATES,
  EVIDENCE_LEVELS,
  createIntelligenceResult,
} from "../../contracts/IntelligenceResultContract.js";

export const GOVERNED_PROSPECT_CONTROLLED_PE_AUTHORIZATION_VERSION =
  "FIE-G2B-3J-CONTROLLED-PE-AUTHORIZATION-1.1.0";

const SUPPORTED_SUBJECTS = Object.freeze({
  "app-prospect:2027:jordan-seaton": Object.freeze({
    position: "OT",
    domain: "playerTraits",
    requiredTraits: Object.freeze(["passProtection", "anchor", "footwork", "handUsage"]),
    aggregationMethod: "EQUAL_WEIGHT_MEAN",
    minimumIndependentGroups: 2,
    minimumTraitConfidence: 0.7,
  }),
});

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

function collectRefs(vector, field) {
  return uniqueStrings(
    Object.values(vector || {}).flatMap((entry) =>
      Array.isArray(entry?.[field]) ? entry[field] : []
    )
  );
}

function buildUnavailable({ subjectRef, position = null, status, blockers = [] } = {}) {
  return Object.freeze({
    version: GOVERNED_PROSPECT_CONTROLLED_PE_AUTHORIZATION_VERSION,
    subjectRef: subjectRef || null,
    position,
    available: false,
    status,
    blockers: Object.freeze([...blockers]),
    canonicalResults: Object.freeze({}),
    playerEvaluationScoringAuthorized: false,
    liveConsumerAuthorized: false,
    gradeMutationAuthorized: false,
  });
}

function resolvePositionCohortAuthorization({subjectRef,shadowMigration}={}) {
  const position=shadowMigration?.position||null,policy=P27_PROPOSED_PLAYER_TRAITS_POLICIES[position];
  if(!P27_PROPOSED_POSITION_POLICY_ACTIVE||!policy)return null;
  if(!subjectRef||!shadowMigration?.available)return buildUnavailable({subjectRef,position,status:"POSITION_COHORT_SUBJECT_EVIDENCE_REQUIRED",blockers:["SUBJECT_REF_AND_SHADOW_MIGRATION_REQUIRED"]});
  const vector=shadowMigration?.canonicalResults?.playerTraits?.value?.vector||{};
  const supported=Object.entries(policy.traits).filter(([trait])=>{const result=vector[trait];return result?.available===true&&finite(result.score)&&finite(result.confidence)&&result.confidence>=policy.minimumTraitConfidence&&Number.isInteger(result.independentEvidenceGroups)&&result.independentEvidenceGroups>=policy.minimumIndependentGroupsPerTrait;});
  const supportedWeight=supported.reduce((sum,[,weight])=>sum+weight,0);
  const missingCritical=policy.criticalTraits.filter(trait=>!supported.some(([name])=>name===trait));
  const sourceRefs=collectRefs(Object.fromEntries(supported.map(([trait])=>[trait,vector[trait]])),"sourceRefs");
  const evidenceRefs=collectRefs(Object.fromEntries(supported.map(([trait])=>[trait,vector[trait]])),"evidenceRefs");
  const blockers=[];
  if(supportedWeight+1e-9<policy.minimumSupportedWeight)blockers.push(`MINIMUM_SUPPORTED_TRAIT_WEIGHT_${policy.minimumSupportedWeight}_REQUIRED`);
  blockers.push(...missingCritical.map(trait=>`${trait}:CRITICAL_TRAIT_REQUIRED`));
  if(!sourceRefs.length)blockers.push("SOURCE_PROVENANCE_REQUIRED");if(!evidenceRefs.length)blockers.push("EVIDENCE_REFERENCES_REQUIRED");
  if(blockers.length)return buildUnavailable({subjectRef,position,status:"POSITION_COHORT_EVIDENCE_GATES_NOT_MET",blockers});
  const scalar=supported.reduce((sum,[trait,weight])=>sum+vector[trait].score*weight,0)/supportedWeight;
  const confidence=Math.min(...supported.map(([trait])=>vector[trait].confidence));
  const result=createIntelligenceResult({domain:"playerTraits",available:true,dataState:DATA_STATES.AVAILABLE,score:scalar,value:Object.freeze({type:"CONTROLLED_DOMAIN_SCALAR",aggregationMethod:"APPROVED_WEIGHTED_EXCLUDE_AND_RENORMALIZE",rawScalar:scalar,supportedWeight,minimumSupportedWeight:policy.minimumSupportedWeight,criticalTraits:policy.criticalTraits,vector,roleSpecificWeightsApplied:false}),confidence,evidenceLevel:EVIDENCE_LEVELS.MODERATE,playerId:subjectRef,summary:`Approved ${position} position-cohort player-traits scalar for provisional internal evaluation.`,explanation:{positiveFactors:["Approved position policy and subject-specific evidence gates satisfied."],limitingFactors:["Provisional and not outcome-calibrated."],contextualFactors:["Role annotations do not alter approved weights."]},evidence:evidenceRefs.map(ref=>({ref})),sources:sourceRefs,rawData:Object.freeze({governance:Object.freeze({authorizationScope:"POSITION_COHORT_POLICY",policyVersion:P27_PROPOSED_POSITION_POLICY_VERSION,subjectEvidenceValidated:true,gradeMutationAuthorized:true,liveConsumerAuthorized:false,publicGradePublicationAuthorized:false,cpuRecommendationAuthorizationGranted:false}),sourceRefs,evidenceRefs}),frameworkVersion:GOVERNED_PROSPECT_CONTROLLED_PE_AUTHORIZATION_VERSION,modelVersion:P27_PROPOSED_POSITION_POLICY_VERSION,dataVersion:"P27-2027"});
  const canonical=Object.freeze({...result,evidenceRefs:Object.freeze(evidenceRefs),sourceRefs:Object.freeze(sourceRefs),canonicalDerivation:true,methodId:`${position}_APPROVED_POSITION_COHORT_WEIGHTED_SCALAR`,liveConsumerAuthorized:false,governance:Object.freeze({authorizationScope:"POSITION_COHORT_POLICY",policyVersion:P27_PROPOSED_POSITION_POLICY_VERSION,subjectEvidenceValidated:true,provenanceComplete:true,playerEvaluationScoringAuthorized:true,gradeMutationAuthorized:true,liveConsumerAuthorized:false,calibrationStatus:"PROVISIONAL_UNCALIBRATED"})});
  return Object.freeze({version:GOVERNED_PROSPECT_CONTROLLED_PE_AUTHORIZATION_VERSION,policyVersion:P27_PROPOSED_POSITION_POLICY_VERSION,subjectRef,position,available:true,status:"POSITION_COHORT_PROVISIONAL_PE_AUTHORIZATION_GRANTED",canonicalResults:Object.freeze({playerTraits:canonical}),playerEvaluationScoringAuthorized:true,liveConsumerAuthorized:false,gradeMutationAuthorized:true,authorizationScope:"POSITION_COHORT_POLICY",calibrationStatus:"PROVISIONAL_UNCALIBRATED"});
}

export function resolveGovernedProspectControlledPEAuthorization({
  subjectRef,
  shadowMigration,
} = {}) {
  if (subjectRef === "app-prospect:2027:dj-lagway") {
    return resolveGovernedQBControlledPEAuthorization({ subjectRef, shadowMigration });
  }

  const p27Expansion = resolveP27ControlledPEExpansion({ subjectRef, shadowMigration });
  if (p27Expansion?.available === true) {
    return p27Expansion;
  }

  const cohortAuthorization=resolvePositionCohortAuthorization({subjectRef,shadowMigration});
  if(cohortAuthorization)return cohortAuthorization;

  const policy = SUPPORTED_SUBJECTS[subjectRef];
  if (!policy) {
    return buildUnavailable({
      subjectRef,
      position: shadowMigration?.position || null,
      status: "CONTROLLED_PE_AUTHORIZATION_NOT_APPROVED_FOR_SUBJECT",
      blockers: ["SUBJECT_NOT_IN_CONTROLLED_AUTHORIZATION_COHORT"],
    });
  }

  if (!shadowMigration?.available) {
    return buildUnavailable({
      subjectRef,
      position: policy.position,
      status: "SHADOW_MIGRATION_REQUIRED",
      blockers: ["GOVERNED_SHADOW_MIGRATION_REQUIRED"],
    });
  }

  const shadowDomain = shadowMigration?.canonicalResults?.[policy.domain];
  const vector = shadowDomain?.value?.vector || {};
  const blockers = [];
  const traits = policy.requiredTraits.map((traitId) => ({ traitId, result: vector?.[traitId] }));

  for (const { traitId, result } of traits) {
    if (!(result?.available === true && finite(result?.score))) {
      blockers.push(`${traitId}:AVAILABLE_SCORE_REQUIRED`);
      continue;
    }
    if (!finite(result?.confidence) || result.confidence < policy.minimumTraitConfidence) {
      blockers.push(`${traitId}:MINIMUM_CONFIDENCE_${policy.minimumTraitConfidence}_REQUIRED`);
    }
    if (
      !Number.isInteger(result?.independentEvidenceGroups) ||
      result.independentEvidenceGroups < policy.minimumIndependentGroups
    ) {
      blockers.push(`${traitId}:MINIMUM_${policy.minimumIndependentGroups}_INDEPENDENT_GROUPS_REQUIRED`);
    }
    if (result?.liveConsumerAuthorized === true) {
      blockers.push(`${traitId}:UNEXPECTED_LIVE_CONSUMER_AUTHORIZATION`);
    }
  }

  const sourceRefs = collectRefs(vector, "sourceRefs");
  const evidenceRefs = collectRefs(vector, "evidenceRefs");
  if (!sourceRefs.length) blockers.push("SOURCE_PROVENANCE_REQUIRED");
  if (!evidenceRefs.length) blockers.push("EVIDENCE_REFERENCES_REQUIRED");

  if (blockers.length) {
    return buildUnavailable({
      subjectRef,
      position: policy.position,
      status: "CONTROLLED_PE_AUTHORIZATION_REQUIREMENTS_NOT_MET",
      blockers,
    });
  }

  const rawScores = traits.map(({ result }) => result.score);
  const scalar = rawScores.reduce((sum, value) => sum + value, 0) / rawScores.length;
  const confidence = Math.min(...traits.map(({ result }) => result.confidence));
  const maxDirectionalSpread = Math.max(
    0,
    ...traits.map(({ result }) => (finite(result?.directionalSpread) ? result.directionalSpread : 0))
  );

  const result = createIntelligenceResult({
    domain: policy.domain,
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    score: scalar,
    value: Object.freeze({
      type: "CONTROLLED_DOMAIN_SCALAR",
      aggregationMethod: policy.aggregationMethod,
      rawScalar: scalar,
      requiredTraits: policy.requiredTraits,
      vector,
      disagreementPreserved: maxDirectionalSpread > 0,
      maxDirectionalSpread,
    }),
    confidence,
    evidenceLevel: EVIDENCE_LEVELS.MODERATE,
    playerId: subjectRef,
    summary:
      "Controlled OT Player Traits scalar authorized for internal provisional Player Evaluation only.",
    explanation: {
      positiveFactors: [
        "All required OT trait observations are available from at least two independent evidence groups.",
      ],
      limitingFactors: [
        "The scalar is provisional and not outcome-calibrated.",
        "Material source disagreement remains visible in the underlying trait vector.",
      ],
      contextualFactors: [
        "Equal weighting is used because no approved OT sub-trait weighting model exists yet.",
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
        aggregationMethod: policy.aggregationMethod,
        confidenceMethod: "MINIMUM_CONTRIBUTING_TRAIT_CONFIDENCE",
        disagreementHandling: "PRESERVE_IN_VECTOR_DO_NOT_SUPPRESS",
      }),
      sourceRefs,
      evidenceRefs,
    }),
    frameworkVersion: "FIE-G2B-3I-CONTROLLED-PE-AUTHORIZATION-1.0.0",
    modelVersion: "OT-PLAYER-TRAITS-CONTROLLED-SCALAR-1.0.0",
    dataVersion: "G2B-3G-R2",
  });

  // The lifecycle domain adapter looks for these top-level fields in addition to
  // the standardized IntelligenceResult contract. Keep them explicit.
  const canonicalPlayerTraits = Object.freeze({
    ...result,
    evidenceRefs: Object.freeze(evidenceRefs),
    sourceRefs: Object.freeze(sourceRefs),
    canonicalDerivation: true,
    methodId: "OT_PLAYER_TRAITS_EQUAL_WEIGHT_CONTROLLED_SCALAR",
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

  return Object.freeze({
    version: GOVERNED_PROSPECT_CONTROLLED_PE_AUTHORIZATION_VERSION,
    subjectRef,
    position: policy.position,
    available: true,
    status: "CONTROLLED_PROVISIONAL_PE_AUTHORIZATION_GRANTED",
    canonicalResults: Object.freeze({ playerTraits: canonicalPlayerTraits }),
    playerEvaluationScoringAuthorized: true,
    liveConsumerAuthorized: false,
    gradeMutationAuthorized: true,
    authorizationScope: "SUBJECT_SCOPED_INTERNAL_PLAYER_EVALUATION_ONLY",
    calibrationStatus: "PROVISIONAL_UNCALIBRATED",
  });
}

export default Object.freeze({ resolveGovernedProspectControlledPEAuthorization });
