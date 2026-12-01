import {
  DATA_STATES,
  EVIDENCE_LEVELS,
  createIntelligenceResult,
} from "../../contracts/IntelligenceResultContract.js";

export const P27_CONTROLLED_PE_EXPANSION_VERSION =
  "P27-CONTROLLED-PE-EXPANSION-1.0.0";

const POLICIES=Object.freeze({
 "app-prospect:2027:trevor-goosby":Object.freeze({position:"OT",domain:"playerTraits",requiredTraits:Object.freeze(["passProtection"]),minimumIndependentGroups:2,minimumTraitConfidence:0.70,methodId:"OT_PASS_PROTECTION_CONTROLLED_SCALAR"}),
 "app-prospect:2027:ellis-robinson-iv":Object.freeze({position:"CB",domain:"playerTraits",requiredTraits:Object.freeze(["coverage"]),minimumIndependentGroups:2,minimumTraitConfidence:0.70,methodId:"CB_COVERAGE_CONTROLLED_SCALAR"}),
 "app-prospect:2027:a-mauri-washington":Object.freeze({position:"DL",domain:"playerTraits",requiredTraits:Object.freeze(["runDefense"]),minimumIndependentGroups:2,minimumTraitConfidence:0.70,methodId:"DL_RUN_DEFENSE_CONTROLLED_SCALAR"}),
});

const finite=v=>typeof v==="number"&&Number.isFinite(v);
const unique=a=>[...new Set((a||[]).filter(v=>typeof v==="string"&&v.trim()).map(v=>v.trim()))];
const refs=(vector,field)=>unique(Object.values(vector||{}).flatMap(v=>Array.isArray(v?.[field])?v[field]:[]));

function unavailable(subjectRef,position,status,blockers=[]){
 return Object.freeze({
  version:P27_CONTROLLED_PE_EXPANSION_VERSION,subjectRef,position:position||null,
  available:false,status,blockers:Object.freeze([...blockers]),canonicalResults:Object.freeze({}),
  playerEvaluationScoringAuthorized:false,gradeMutationAuthorized:false,liveConsumerAuthorized:false
 });
}

export function resolveP27ControlledPEExpansion({subjectRef,shadowMigration}={}){
 const policy=POLICIES[subjectRef];
 if(!policy)return unavailable(subjectRef,shadowMigration?.position,"P27_CONTROLLED_PE_NOT_APPROVED_FOR_SUBJECT",["SUBJECT_NOT_IN_P27_CONTROLLED_PE_COHORT"]);
 if(!shadowMigration?.available)return unavailable(subjectRef,policy.position,"SHADOW_MIGRATION_REQUIRED",["GOVERNED_SHADOW_MIGRATION_REQUIRED"]);
 const domain=shadowMigration?.canonicalResults?.[policy.domain];
 const vector=domain?.value?.vector||{};
 const selected=policy.requiredTraits.map(traitId=>({traitId,result:vector?.[traitId]}));
 const blockers=[];
 for(const {traitId,result} of selected){
  if(!(result?.available===true&&finite(result?.score))){blockers.push(`${traitId}:AVAILABLE_SCORE_REQUIRED`);continue;}
  if(!finite(result?.confidence)||result.confidence<policy.minimumTraitConfidence)blockers.push(`${traitId}:MINIMUM_CONFIDENCE_${policy.minimumTraitConfidence}_REQUIRED`);
  if(!Number.isInteger(result?.independentEvidenceGroups)||result.independentEvidenceGroups<policy.minimumIndependentGroups)blockers.push(`${traitId}:MINIMUM_${policy.minimumIndependentGroups}_INDEPENDENT_GROUPS_REQUIRED`);
  if(result?.liveConsumerAuthorized===true)blockers.push(`${traitId}:UNEXPECTED_LIVE_CONSUMER_AUTHORIZATION`);
 }
 const sourceRefs=refs(vector,"sourceRefs"), evidenceRefs=refs(vector,"evidenceRefs");
 if(!sourceRefs.length)blockers.push("SOURCE_PROVENANCE_REQUIRED");
 if(!evidenceRefs.length)blockers.push("EVIDENCE_REFERENCES_REQUIRED");
 if(blockers.length)return unavailable(subjectRef,policy.position,"P27_CONTROLLED_PE_REQUIREMENTS_NOT_MET",blockers);

 const scores=selected.map(x=>x.result.score);
 const scalar=scores.reduce((a,b)=>a+b,0)/scores.length;
 const confidence=Math.min(...selected.map(x=>x.result.confidence));
 const result=createIntelligenceResult({
  domain:policy.domain,available:true,dataState:DATA_STATES.AVAILABLE,score:scalar,
  value:Object.freeze({type:"CONTROLLED_DOMAIN_SCALAR",aggregationMethod:"SUBJECT_SCOPED_REQUIRED_TRAIT_MEAN",rawScalar:scalar,requiredTraits:policy.requiredTraits,vector}),
  confidence,evidenceLevel:EVIDENCE_LEVELS.MODERATE,playerId:subjectRef,
  summary:`Controlled ${policy.position} Player Traits scalar authorized for internal provisional Player Evaluation only.`,
  explanation:{
   positiveFactors:["All subject-scoped required trait observations satisfy the governed two-independent-group minimum."],
   limitingFactors:["The scalar is provisional and not outcome-calibrated.","Authorization is limited to internal Player Evaluation; live consumers remain prohibited."],
   contextualFactors:["Only the explicitly approved trait family is authorized; unbound observations are not converted into scores."]
  },
  evidence:evidenceRefs.map(ref=>({ref})),sources:sourceRefs,
  rawData:Object.freeze({governance:Object.freeze({
   canonicalDerivation:true,subjectScopedAuthorization:true,playerEvaluationScoringAuthorized:true,
   gradeMutationAuthorized:true,liveConsumerAuthorized:false,calibrationStatus:"PROVISIONAL_UNCALIBRATED"
  }),sourceRefs,evidenceRefs}),
  frameworkVersion:P27_CONTROLLED_PE_EXPANSION_VERSION,
  modelVersion:`${policy.position}-P27-SUBJECT-SCOPED-CONTROLLED-SCALAR-1.0.0`,
  dataVersion:"P27-EVB2-1.0.0"
 });
 const canonical=Object.freeze({...result,evidenceRefs:Object.freeze(evidenceRefs),sourceRefs:Object.freeze(sourceRefs),
  canonicalDerivation:true,methodId:policy.methodId,liveConsumerAuthorized:false,
  governance:Object.freeze({canonicalDerivation:true,provenanceComplete:true,evidenceReferencesComplete:true,
   playerEvaluationScoringAuthorized:true,gradeMutationAuthorized:true,liveConsumerAuthorized:false,
   subjectScopedAuthorization:true,calibrationStatus:"PROVISIONAL_UNCALIBRATED"})});
 return Object.freeze({
  version:P27_CONTROLLED_PE_EXPANSION_VERSION,subjectRef,position:policy.position,available:true,
  status:"P27_CONTROLLED_PROVISIONAL_PE_AUTHORIZATION_GRANTED",
  canonicalResults:Object.freeze({playerTraits:canonical}),playerEvaluationScoringAuthorized:true,
  gradeMutationAuthorized:true,liveConsumerAuthorized:false,
  authorizationScope:"SUBJECT_SCOPED_INTERNAL_PLAYER_EVALUATION_ONLY",calibrationStatus:"PROVISIONAL_UNCALIBRATED"
 });
}
export default Object.freeze({resolveP27ControlledPEExpansion});
