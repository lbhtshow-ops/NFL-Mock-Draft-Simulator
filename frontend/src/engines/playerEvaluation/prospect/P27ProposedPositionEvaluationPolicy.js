export const P27_PROPOSED_POSITION_POLICY_VERSION="P27-POSITION-EVALUATION-POLICY-2.0.0";
export const P27_PROPOSED_POSITION_POLICY_ACTIVE=true;

const policy=(traits,criticalTraits)=>Object.freeze({traits:Object.freeze(traits),criticalTraits:Object.freeze(criticalTraits),minimumSupportedWeight:0.60,minimumIndependentGroupsPerTrait:2,minimumTraitConfidence:0.70});
export const P27_PROPOSED_PLAYER_TRAITS_POLICIES=Object.freeze({
 QB:policy({accuracy:.25,processing:.20,decisionMaking:.20,pocketOperation:.15,armTalent:.12,creation:.08},["accuracy","processing","decisionMaking"]),
 EDGE:policy({getOffExplosiveness:.22,bendCornering:.18,handUsage:.18,rushPlanCounters:.17,runDefense:.15,pursuitMotor:.10},["getOffExplosiveness","handUsage"]),
 DL:policy({anchorRunDefense:.22,firstStep:.20,handUsage:.18,passRushPlan:.17,leverage:.13,pursuitMotor:.10},["anchorRunDefense","handUsage"]),
 DT:policy({anchorRunDefense:.22,firstStep:.20,handUsage:.18,passRushPlan:.17,leverage:.13,pursuitMotor:.10},["anchorRunDefense","handUsage"]),
 S:policy({coverageRange:.22,processing:.20,tackling:.18,manCoverage:.15,ballSkills:.15,versatility:.10},["processing","tackling"]),
 CB:policy({coverageMirror:.25,processing:.18,pressTechnique:.17,ballSkills:.15,recoveryAthleticism:.15,runSupportTackling:.10},["coverageMirror","processing"]),
 RB:policy({vision:.25,contactBalance:.20,burst:.18,receiving:.15,passProtection:.12,ballSecurity:.10},["vision","contactBalance"]),
 WR:policy({separation:.24,routeDetail:.20,releases:.16,ballSkills:.16,playStrength:.12,afterCatchValue:.12},["separation","ballSkills"]),
 TE:policy({receivingSeparation:.22,ballSkills:.18,inlineBlocking:.20,spaceBlocking:.12,release:.12,versatility:.16},["receivingSeparation","ballSkills"]),
 OT:policy({passSetFootwork:.24,anchor:.20,handUsage:.18,range:.14,runBlocking:.14,recovery:.10},["passSetFootwork","anchor"]),
 IOL:policy({anchor:.20,leverage:.18,handUsage:.18,processingAssignments:.18,movement:.14,finish:.12},["anchor","handUsage"]),
 LB:policy({processing:.22,coverage:.18,tackling:.18,blockDeconstruction:.16,range:.16,blitzValue:.10},["processing","tackling"]),
});

export const P27_PROPOSED_QB_DOMAIN_MODEL=Object.freeze({position:"QB",weights:Object.freeze({playerTraits:.40,footballIQ:.30,production:.20,athleticism:.10}),requiredDomains:Object.freeze(["playerTraits","footballIQ"]),criticalDomains:Object.freeze(["playerTraits","footballIQ"]),missingDataMethod:"EXCLUDE_AND_RENORMALIZE_ONLY_AFTER_REQUIRED_AND_CRITICAL_GATES",minimumSupportedDomainWeight:.70,outcomeCalibrated:false,active:true});

export const P27_QUALITATIVE_SCORING_ANCHORS=Object.freeze([
 Object.freeze({score:90,label:"RARE_DOMINANT",definition:"Repeatedly described as dominant or rare against high-quality competition, with a concrete trait-specific basis."}),
 Object.freeze({score:80,label:"CLEAR_PLUS",definition:"Consistently identified as a material strength that creates a repeatable advantage."}),
 Object.freeze({score:70,label:"ABOVE_AVERAGE",definition:"Positive, repeatable trait with limitations that do not erase its advantage."}),
 Object.freeze({score:60,label:"FUNCTIONAL",definition:"Meets the role requirement but is not described as a consistent advantage."}),
 Object.freeze({score:50,label:"MIXED_INCONSISTENT",definition:"Material positive and negative observations are both present or execution is inconsistent."}),
 Object.freeze({score:40,label:"BELOW_AVERAGE",definition:"A recurring limitation reduces effectiveness but is not an overriding liability."}),
 Object.freeze({score:30,label:"MATERIAL_LIABILITY",definition:"A repeated, trait-specific weakness materially constrains projection or role."}),
]);

export const P27_PROPOSED_POLICY_GOVERNANCE=Object.freeze({authorizationScope:"POSITION_COHORT_POLICY",ownerApprovalRecorded:true,subjectEvidenceChecksRemainIndividual:true,individualOwnerApprovalRequired:false,qualitativeSummariesAllowedWhenNumericAggregationUnavailable:true,roleAwarePositions:Object.freeze(["DL","DT","S","TE"]),roleSpecificWeightsAuthorized:false,confidenceIsAbilityScore:false,externalNumericGradesAccepted:false,policyActive:true,productionActivationAuthorized:false,publicGradePublicationAuthorized:false,rankingMutationAuthorized:false,outcomeCalibratedLabelAuthorized:false,cpuRecommendationAuthorizationGranted:false});

export default Object.freeze({P27_PROPOSED_POSITION_POLICY_VERSION,P27_PROPOSED_POSITION_POLICY_ACTIVE,P27_PROPOSED_PLAYER_TRAITS_POLICIES,P27_PROPOSED_QB_DOMAIN_MODEL,P27_QUALITATIVE_SCORING_ANCHORS,P27_PROPOSED_POLICY_GOVERNANCE});
