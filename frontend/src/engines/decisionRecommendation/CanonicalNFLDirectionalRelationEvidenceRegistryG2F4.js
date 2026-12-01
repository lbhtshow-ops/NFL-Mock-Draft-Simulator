export const G2F4_DIRECTIONAL_RELATION_EVIDENCE_REGISTRY_VERSION =
  "FIE-G2F-4-DIRECTIONAL-RELATION-EVIDENCE-REGISTRY-1.0.0-RC4";

const E=(x)=>Object.freeze({
  governed:true,
  relationClaim:"ALIGNED",
  evidenceBasis:"EXPLICIT_COMPARABLE_FOOTBALL_ROLE_SEMANTICS",
  ...x,
  prospectEvidenceRefs:Object.freeze([...x.prospectEvidenceRefs]),
  teamEvidenceRefs:Object.freeze([...x.teamEvidenceRefs]),
  prospectSemanticLabels:Object.freeze([...x.prospectSemanticLabels]),
  teamSemanticLabels:Object.freeze([...x.teamSemanticLabels]),
});

export const G2F4_DIRECTIONAL_RELATION_EVIDENCE_REGISTRY=Object.freeze([
 E({
  playerRef:"prospect:1ppZLnErfJ6R_dcAfpWZwg",prospectName:"Jeremiah Smith",teamAbbreviation:"ARI",
  prospectDimension:"ALIGNMENT_ROLE",semanticFamily:"RECEIVER_ALIGNMENT_USAGE",
  prospectSemanticLabels:["X","Z","SLOT"],teamSemanticLabels:["X","Z","SLOT"],
  prospectEvidenceRefs:["g2c-1c3:jeremiah-smith:alignment_role:jsm_lwos"],
  teamEvidenceRefs:["REVENGE_OF_BIRDS_2026_09_ARI_WR_ROLES:X_Z_SLOT"],
  rationale:"Prospect film evidence explicitly documents X, Z, and slot deployment; current Arizona scheme evidence explicitly documents distinct X, Z, and slot receiver roles."
 }),
 E({
  playerRef:"prospect:QJn6Ps67ZYmIjMxBWhvTdw",prospectName:"DJ Lagway",teamAbbreviation:"NO",
  prospectDimension:"RPO_QUICK_GAME_PROFILE",semanticFamily:"RPO_QUICK_GAME_USAGE",
  prospectSemanticLabels:["RPO_ROLE"],teamSemanticLabels:["RPO_ROLE"],
  prospectEvidenceRefs:["g2c-1c3:dj-lagway:rpo_quick_game_profile:dj_si_baylor","g2c-1c3:dj-lagway:rpo_quick_game_profile:dj_secstatcat"],
  teamEvidenceRefs:["PRIDE_OF_DETROIT_2026_W1_NO:RPO_HEAVY_PASSING_ATTACK"],
  rationale:"Prospect primary-source/charting evidence explicitly documents RPO responsibility and exposure; New Orleans current scheme reporting explicitly identifies an RPO-heavy passing attack."
 }),
 E({
  playerRef:"prospect:tLLmyDdUehZwZhxF5ICUqw",prospectName:"Colin Simmons",teamAbbreviation:"BAL",
  prospectDimension:"STUNT_GAME_ROLE",semanticFamily:"STUNT_GAME_USAGE",
  prospectSemanticLabels:["STUNT_GAME_ROLE"],teamSemanticLabels:["STUNT_GAME_ROLE"],
  prospectEvidenceRefs:["g2c-1c3:colin-simmons:stunt_game_role:simmons_lwos"],
  teamEvidenceRefs:["RAVENS_OFFICIAL_2026_09_10_PASS_RUSH:STUNTS_PRESSURES"],
  rationale:"Prospect film evidence explicitly documents designed stunt usage; Baltimore official reporting explicitly documents current stunt/pressure installation."
 }),
 E({
  playerRef:"prospect:tLLmyDdUehZwZhxF5ICUqw",prospectName:"Colin Simmons",teamAbbreviation:"NYJ",
  prospectDimension:"COVERAGE_DROP_ROLE",semanticFamily:"EDGE_COVERAGE_DROP_USAGE",
  prospectSemanticLabels:["EDGE_COVERAGE_DROP_ROLE"],teamSemanticLabels:["EDGE_COVERAGE_DROP_ROLE"],
  prospectEvidenceRefs:["g2c-1c3:colin-simmons:coverage_drop_role:simmons_lwos"],
  teamEvidenceRefs:["JETS_X_FACTOR_2026_08_27_MCDONALD:COVERAGE_DROP_ROLE"],
  rationale:"Prospect film evidence explicitly documents EDGE zone-coverage drops; Jets current scheme evidence explicitly documents EDGE coverage-drop responsibility."
 }),
 E({
  playerRef:"prospect:tLLmyDdUehZwZhxF5ICUqw",prospectName:"Colin Simmons",teamAbbreviation:"CIN",
  prospectDimension:"COVERAGE_DROP_ROLE",semanticFamily:"EDGE_COVERAGE_DROP_USAGE",
  prospectSemanticLabels:["EDGE_COVERAGE_DROP_ROLE"],teamSemanticLabels:["EDGE_COVERAGE_DROP_ROLE"],
  prospectEvidenceRefs:["g2c-1c3:colin-simmons:coverage_drop_role:simmons_lwos"],
  teamEvidenceRefs:["YAHOO_2026_07_31_CIN_MAFE:COVERAGE_DROP_USAGE"],
  rationale:"Prospect film evidence explicitly documents EDGE zone-coverage drops; Cincinnati current installation evidence explicitly documents EDGE coverage-drop work."
 }),
]);

export function getG2F4DirectionalRelationEvidence({playerRef,teamAbbreviation,prospectDimension,semanticFamily}={}){
 return Object.freeze(G2F4_DIRECTIONAL_RELATION_EVIDENCE_REGISTRY.filter(x=>
  x.playerRef===playerRef&&x.teamAbbreviation===teamAbbreviation&&
  x.prospectDimension===prospectDimension&&x.semanticFamily===semanticFamily));
}
