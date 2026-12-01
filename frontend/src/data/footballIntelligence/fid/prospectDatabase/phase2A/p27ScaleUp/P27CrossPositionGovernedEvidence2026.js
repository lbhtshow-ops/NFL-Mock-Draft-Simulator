export const P27_FIEE_CROSS_POSITION_EVIDENCE_VERSION =
  "P27-FIE-EVIDENCE-EXPANSION-CROSS-POSITION-1.1.0";
export const P27_FIEE_CROSS_POSITION_CAPTURE_DATE = "2026-09-22";

const freeze=(v)=>{if(!v||typeof v!=="object"||Object.isFrozen(v))return v;Object.values(v).forEach(freeze);return Object.freeze(v);};
const src=(x)=>freeze({...x,accessedDate:P27_FIEE_CROSS_POSITION_CAPTURE_DATE,reviewStatus:"ACCEPTED_WITH_LIMITATIONS"});
const ev=(x)=>freeze({
 evidenceId:x.evidenceId,sourceRefs:[x.sourceRef],state:"ACTIVE",
 verification:{state:"VERIFIED_WITH_LIMITATIONS"},
 review:{outcome:"ACCEPTED_WITH_LIMITATIONS",reviewedBy:"LBHT_RESEARCH"},
 conflicts:{state:"NONE"},
 targets:[{targetType:"SUBJECT",targetRef:x.subjectRef},{targetType:"OBSERVATION_FAMILY",targetRef:x.family}],
 classification:{domains:[x.domain],categories:["DIRECT_OBSERVATION","PUBLIC_SCOUTING_REPORT"],tags:[x.family]},
 boundedSummary:x.summary,
 interpretation:{role:"DIRECT",polarity:x.polarity,strength:x.strength,confidence:x.confidence,independenceGroup:x.independenceGroup,reviewedSignal:true},
 limitations:[
  "Secondary public scouting observation; LBHT did not independently chart the underlying film.",
  "Observation strength is a bounded analyst encoding for evidence synthesis, not a player grade.",
  "External grades, ranks, draft ranges, and comparisons are not imported as LBHT authority.",
  "This artifact grants no eligibility, Player Evaluation scoring, recommendation, selection, or live-consumer authority."
 ]
});

const LEONARD="app-prospect:2027:leonard-moore";
const JADAN="app-prospect:2027:jadan-baugh";
const DAVID="app-prospect:2027:david-stone";

export const P27_FIEE_CROSS_POSITION_SOURCES=freeze([
 src({sourceRef:"source:p27fiee:leonard:athlon",publisher:"Athlon Sports",title:"2027 NFL Draft Scouting Report: Notre Dame CB Leonard Moore",url:"https://athlonsports.com/nfl/leonard-moore-scouting-report-2027-nfl-draft-notre-dame-fighting-irish",publishedDate:"2026-09-11",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"ATHLON_SPORTS"}),
 src({sourceRef:"source:p27fiee:leonard:scoutinggrade",publisher:"Scouting Grade",title:"Leonard Moore Scouting Report | 2027 NFL Draft CB",url:"https://scoutinggrade.com/2027/players/leonard-moore",publishedDate:"2026-06-01",sourceType:"PUBLIC_CHARTED_SCOUTING_REPORT",independenceGroup:"SCOUTING_GRADE"}),
 src({sourceRef:"source:p27fiee:jadan:vikings-wire",publisher:"Vikings Wire / Yahoo Sports",title:"2027 NFL Draft Summer Scouting Report: Jadan Baugh, RB, Florida",url:"https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-224626833.html",publishedDate:"2026-06-04",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"VIKINGS_WIRE"}),
 src({sourceRef:"source:p27fiee:jadan:scoutinggrade",publisher:"Scouting Grade",title:"Jadan Baugh Scouting Report | 2027 NFL Draft RB",url:"https://scoutinggrade.com/2027/players/jadan-baugh",publishedDate:"2026-06-01",sourceType:"PUBLIC_CHARTED_SCOUTING_REPORT",independenceGroup:"SCOUTING_GRADE"}),
 src({sourceRef:"source:p27fiee:david:vikings-wire",publisher:"Vikings Wire / Yahoo Sports",title:"2027 NFL Draft Summer Scouting Report: David Stone, DT, Oklahoma",url:"https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-095520131.html",publishedDate:"2026-06-05",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"VIKINGS_WIRE"}),
 src({sourceRef:"source:p27fiee:david:scoutinggrade",publisher:"Scouting Grade",title:"David Stone Scouting Report | 2027 NFL Draft DT",url:"https://scoutinggrade.com/2027/players/david-stone",publishedDate:"2026-06-01",sourceType:"PUBLIC_CHARTED_SCOUTING_REPORT",independenceGroup:"SCOUTING_GRADE"})
]);

export const P27_FIEE_CROSS_POSITION_EVIDENCE_ARTIFACTS=freeze([
 ev({evidenceId:"evidence:p27fiee:leonard:coverage:athlon",subjectRef:LEONARD,sourceRef:"source:p27fiee:leonard:athlon",domain:"playerTraits",family:"COVERAGE_TECHNIQUE",summary:"Report describes size, length, fluidity, press disruption, route-timing disruption and ability to stay attached across outside and slot assignments.",polarity:"POSITIVE",strength:.72,confidence:.82,independenceGroup:"ATHLON_SPORTS"}),
 ev({evidenceId:"evidence:p27fiee:leonard:coverage:scoutinggrade",subjectRef:LEONARD,sourceRef:"source:p27fiee:leonard:scoutinggrade",domain:"playerTraits",family:"COVERAGE_TECHNIQUE",summary:"Charted profile describes high-end coverage consistency, route connection and catch-point disruption while identifying layered releases as a continued test.",polarity:"POSITIVE",strength:.70,confidence:.82,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27fiee:leonard:run:athlon",subjectRef:LEONARD,sourceRef:"source:p27fiee:leonard:athlon",domain:"playerTraits",family:"PERIMETER_RUN_SUPPORT",summary:"Report describes willingness to take on blocks and tackle on the perimeter.",polarity:"POSITIVE",strength:.46,confidence:.76,independenceGroup:"ATHLON_SPORTS"}),
 ev({evidenceId:"evidence:p27fiee:leonard:discipline:scoutinggrade",subjectRef:LEONARD,sourceRef:"source:p27fiee:leonard:scoutinggrade",domain:"playerTraits",family:"CONTACT_DISCIPLINE",summary:"Report identifies contact discipline and perimeter tackling consistency as areas that remain important to verify.",polarity:"MIXED",strength:.30,confidence:.76,independenceGroup:"SCOUTING_GRADE"}),

 ev({evidenceId:"evidence:p27fiee:jadan:contact:vikings",subjectRef:JADAN,sourceRef:"source:p27fiee:jadan:vikings-wire",domain:"playerTraits",family:"CONTACT_BALANCE_POWER",summary:"Summer scouting report identifies Baugh as a large, physical back with the frame and running profile to handle substantial work.",polarity:"POSITIVE",strength:.58,confidence:.76,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27fiee:jadan:contact:scoutinggrade",subjectRef:JADAN,sourceRef:"source:p27fiee:jadan:scoutinggrade",domain:"playerTraits",family:"CONTACT_BALANCE_POWER",summary:"Charted profile describes strong balance and yards-after-contact production across a high-volume 2025 workload.",polarity:"POSITIVE",strength:.68,confidence:.82,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27fiee:jadan:third-down:scoutinggrade",subjectRef:JADAN,sourceRef:"source:p27fiee:jadan:scoutinggrade",domain:"playerTraits",family:"THIRD_DOWN_VALUE",summary:"Report identifies protection recognition and receiving detail as areas that need additional verification for a complete third-down role.",polarity:"MIXED",strength:.34,confidence:.78,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27fiee:jadan:explosive:scoutinggrade",subjectRef:JADAN,sourceRef:"source:p27fiee:jadan:scoutinggrade",domain:"playerTraits",family:"EXPLOSIVE_RUN_CREATION",summary:"Charted profile describes Baugh as steadier than purely explosive and treats big-play finishing as an area to monitor.",polarity:"MIXED",strength:.28,confidence:.76,independenceGroup:"SCOUTING_GRADE"}),

 ev({evidenceId:"evidence:p27fiee:david:run:vikings",subjectRef:DAVID,sourceRef:"source:p27fiee:david:vikings-wire",domain:"playerTraits",family:"INTERIOR_RUN_DEFENSE",summary:"Summer scouting report describes Stone's length, interior physical tools and ability to affect blocks from defensive tackle alignments.",polarity:"POSITIVE",strength:.56,confidence:.76,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27fiee:david:run:scoutinggrade",subjectRef:DAVID,sourceRef:"source:p27fiee:david:scoutinggrade",domain:"playerTraits",family:"INTERIOR_RUN_DEFENSE",summary:"Charted profile describes dependable run defense, quick recognition and strength to maintain gap integrity.",polarity:"POSITIVE",strength:.66,confidence:.82,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27fiee:david:rush:vikings",subjectRef:DAVID,sourceRef:"source:p27fiee:david:vikings-wire",domain:"playerTraits",family:"INTERIOR_PASS_RUSH",summary:"Summer scouting report identifies athletic interior disruption potential while noting that the profile remains developmental.",polarity:"POSITIVE",strength:.42,confidence:.74,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27fiee:david:rush:scoutinggrade",subjectRef:DAVID,sourceRef:"source:p27fiee:david:scoutinggrade",domain:"playerTraits",family:"INTERIOR_PASS_RUSH",summary:"Charted profile says first-step penetration has not yet become consistent pocket disruption and identifies counter development as a need.",polarity:"MIXED",strength:.36,confidence:.80,independenceGroup:"SCOUTING_GRADE"})
]);

export function getP27FIEECrossPositionEvidence(subjectRef){
 const artifacts=P27_FIEE_CROSS_POSITION_EVIDENCE_ARTIFACTS.filter(e=>e.targets.some(t=>t.targetType==="SUBJECT"&&t.targetRef===subjectRef));
 const refs=new Set(artifacts.flatMap(e=>e.sourceRefs));
 return freeze({subjectRef,sources:P27_FIEE_CROSS_POSITION_SOURCES.filter(s=>refs.has(s.sourceRef)),artifacts});
}
export default freeze({version:P27_FIEE_CROSS_POSITION_EVIDENCE_VERSION,sources:P27_FIEE_CROSS_POSITION_SOURCES,evidenceArtifacts:P27_FIEE_CROSS_POSITION_EVIDENCE_ARTIFACTS});
