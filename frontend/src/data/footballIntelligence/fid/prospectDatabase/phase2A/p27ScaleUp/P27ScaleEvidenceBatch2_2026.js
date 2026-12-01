export const P27_EVIDENCE_BATCH2_VERSION = "P27-GOVERNED-EVIDENCE-SCALE-BATCH-2-1.0.0";
export const P27_EVIDENCE_BATCH2_CAPTURE_DATE = "2026-09-22";

const freeze=(v)=>{if(!v||typeof v!=="object"||Object.isFrozen(v))return v;Object.values(v).forEach(freeze);return Object.freeze(v);};
const src=(x)=>freeze({...x,accessedDate:P27_EVIDENCE_BATCH2_CAPTURE_DATE,reviewStatus:"ACCEPTED_WITH_LIMITATIONS"});
const ev=(x)=>freeze({
 evidenceId:x.evidenceId,sourceRefs:[x.sourceRef],state:"ACTIVE",
 verification:{state:"VERIFIED_WITH_LIMITATIONS"},
 review:{outcome:"ACCEPTED_WITH_LIMITATIONS",reviewedBy:"LBHT_RESEARCH"},
 conflicts:{state:"NONE"},
 targets:[{targetType:"SUBJECT",targetRef:x.subjectRef},{targetType:"OBSERVATION_FAMILY",targetRef:x.family}],
 classification:{domains:[x.domain||"playerTraits"],categories:["DIRECT_OBSERVATION","PUBLIC_SCOUTING_REPORT"],tags:[x.family]},
 boundedSummary:x.summary,
 interpretation:{role:"DIRECT",polarity:x.polarity,strength:x.strength,confidence:x.confidence,independenceGroup:x.independenceGroup,reviewedSignal:true},
 limitations:[
  "Secondary public scouting observation; LBHT did not independently chart the underlying film.",
  "Observation strength is bounded analyst encoding for evidence synthesis, not a player grade.",
  "External grades, ranks, draft ranges, comparisons, and mock-draft placement are not imported as LBHT authority.",
  "This artifact grants no eligibility, Player Evaluation scoring, ranking, recommendation, selection, or live-consumer authority."
 ]
});

const DYLAN="app-prospect:2027:dylan-stewart";
const TREVOR="app-prospect:2027:trevor-goosby";
const ELLIS="app-prospect:2027:ellis-robinson-iv";
const AMAURI="app-prospect:2027:a-mauri-washington";
const KEWAN="app-prospect:2027:kewan-lacy";
const CHARLIE="app-prospect:2027:charlie-becker";

export const P27_EVIDENCE_BATCH2_SOURCES=freeze([
 src({sourceRef:"source:p27evb2:dylan:athlon",publisher:"Athlon Sports",title:"2027 NFL Draft Scouting Report: South Carolina Edge Dylan Stewart",url:"https://athlonsports.com/nfl/dylan-stewart-scouting-report-2027-nfl-draft-south-carolina-gamecocks",publishedDate:"2026-09-02",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"ATHLON_SPORTS"}),
 src({sourceRef:"source:p27evb2:dylan:nfl",publisher:"NFL.com",title:"Senior Bowl Top 300 reveal: 2027 NFL Draft prospects to watch in 2026",url:"https://www.nfl.com/news/senior-bowl-top-300-reveal-2027-nfl-draft-prospects-to-watch-in-2026",publishedDate:"2026-08-01",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"NFL_MEDIA"}),
 src({sourceRef:"source:p27evb2:trevor:nfl",publisher:"NFL.com",title:"Senior Bowl Top 300 reveal: 2027 NFL Draft prospects to watch in 2026",url:"https://www.nfl.com/news/senior-bowl-top-300-reveal-2027-nfl-draft-prospects-to-watch-in-2026",publishedDate:"2026-08-01",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"NFL_MEDIA"}),
 src({sourceRef:"source:p27evb2:trevor:lwos",publisher:"Last Word on Sports",title:"Early 2027 NFL Draft Trevor Goosby Scouting Report",url:"https://lastwordonsports.com/nfl/2026/08/29/early-2027-nfl-draft-trevor-goosby-scouting-report/",publishedDate:"2026-08-29",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"LAST_WORD_ON_SPORTS"}),
 src({sourceRef:"source:p27evb2:ellis:yahoo",publisher:"Vikings Wire / Yahoo Sports",title:"2027 summer scouting report: Ellis Robinson IV, CB, Georgia",url:"https://sports.yahoo.com/articles/2027-summer-scouting-report-ellis-175526488.html",publishedDate:"2026-05-18",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"VIKINGS_WIRE"}),
 src({sourceRef:"source:p27evb2:ellis:lwos",publisher:"Last Word on Sports",title:"Ellis Robinson IV 2027 NFL Draft Early Scouting Report",url:"https://lastwordonsports.com/nfl/2026/06/26/ellis-robinson-iv-2027-nfl-draft-early-scouting-report/",publishedDate:"2026-06-26",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"LAST_WORD_ON_SPORTS"}),
 src({sourceRef:"source:p27evb2:amauri:yahoo",publisher:"Vikings Wire / Yahoo Sports",title:"2027 NFL Draft Summer Scouting Report: A'Mauri Washington, DT, Oregon",url:"https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-085650537.html",publishedDate:"2026-06-05",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"VIKINGS_WIRE"}),
 src({sourceRef:"source:p27evb2:amauri:lwos",publisher:"Last Word on Sports",title:"A'Mauri Washington Early Scouting Report",url:"https://lastwordonsports.com/nfl/2026/06/06/amauri-washington-early-scouting-report/",publishedDate:"2026-06-06",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"LAST_WORD_ON_SPORTS"}),
 src({sourceRef:"source:p27evb2:kewan:yahoo",publisher:"Vikings Wire / Yahoo Sports",title:"2027 NFL Draft Summer Scouting Report: Kewan Lacy, RB, Ole Miss",url:"https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-023329346.html",publishedDate:"2026-06-06",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"VIKINGS_WIRE"}),
 src({sourceRef:"source:p27evb2:kewan:scoutinggrade",publisher:"Scouting Grade",title:"Kewan Lacy Scouting Report | 2027 NFL Draft RB",url:"https://scoutinggrade.com/2027/players/kewan-lacy",publishedDate:"2026-06-01",sourceType:"PUBLIC_CHARTED_SCOUTING_REPORT",independenceGroup:"SCOUTING_GRADE"}),
 src({sourceRef:"source:p27evb2:charlie:lwos",publisher:"Last Word on Sports",title:"Early 2027 NFL Draft Charlie Becker Scouting Report",url:"https://lastwordonsports.com/nfl/2026/06/26/early-2027-nfl-draft-charlie-becker-scouting-report/",publishedDate:"2026-06-26",sourceType:"PUBLIC_SCOUTING_REPORT",independenceGroup:"LAST_WORD_ON_SPORTS"}),
 src({sourceRef:"source:p27evb2:charlie:scoutinggrade",publisher:"Scouting Grade",title:"Charlie Becker Scouting Report | 2027 NFL Draft WR",url:"https://scoutinggrade.com/2027/players/charlie-becker",publishedDate:"2026-06-01",sourceType:"PUBLIC_CHARTED_SCOUTING_REPORT",independenceGroup:"SCOUTING_GRADE"})
]);

export const P27_EVIDENCE_BATCH2_ARTIFACTS=freeze([
 ev({evidenceId:"evidence:p27evb2:dylan:rush:athlon",subjectRef:DYLAN,sourceRef:"source:p27evb2:dylan:athlon",family:"EDGE_EXPLOSIVE_PASS_RUSH",summary:"Report describes rare explosiveness and game-disrupting edge-rush ability.",polarity:"POSITIVE",strength:.72,confidence:.80,independenceGroup:"ATHLON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:dylan:rush:nfl",subjectRef:DYLAN,sourceRef:"source:p27evb2:dylan:nfl",family:"EDGE_EXPLOSIVE_PASS_RUSH",summary:"NFL scouting report describes explosive first steps, sudden change of direction and disruptive speed-rush ability.",polarity:"POSITIVE",strength:.74,confidence:.84,independenceGroup:"NFL_MEDIA"}),
 ev({evidenceId:"evidence:p27evb2:dylan:run:nfl",subjectRef:DYLAN,sourceRef:"source:p27evb2:dylan:nfl",family:"EDGE_RUN_DEFENSE",summary:"Report describes disruption against the run while noting continued physical edge-setting development.",polarity:"MIXED",strength:.48,confidence:.80,independenceGroup:"NFL_MEDIA"}),
 ev({evidenceId:"evidence:p27evb2:dylan:hands:nfl",subjectRef:DYLAN,sourceRef:"source:p27evb2:dylan:nfl",family:"PASS_RUSH_COUNTER_PLAN",summary:"Report identifies hand work at the top of the rush as an area for further development.",polarity:"MIXED",strength:.34,confidence:.80,independenceGroup:"NFL_MEDIA"}),

 ev({evidenceId:"evidence:p27evb2:trevor:pass:nfl",subjectRef:TREVOR,sourceRef:"source:p27evb2:trevor:nfl",family:"PASS_PROTECTION_RANGE",summary:"NFL scouting report describes athleticism and length to meet speed rushers and widen the pocket.",polarity:"POSITIVE",strength:.66,confidence:.82,independenceGroup:"NFL_MEDIA"}),
 ev({evidenceId:"evidence:p27evb2:trevor:pass:lwos",subjectRef:TREVOR,sourceRef:"source:p27evb2:trevor:lwos",family:"PASS_PROTECTION_RANGE",summary:"Report describes dependable pass protection, length and athletic movement skills.",polarity:"POSITIVE",strength:.64,confidence:.78,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:trevor:run:lwos",subjectRef:TREVOR,sourceRef:"source:p27evb2:trevor:lwos",family:"RUN_BLOCKING_POWER_MOVEMENT",summary:"Report describes power at the point of attack plus movement ability to sustain and finish blocks.",polarity:"POSITIVE",strength:.62,confidence:.78,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:trevor:tech:nfl",subjectRef:TREVOR,sourceRef:"source:p27evb2:trevor:nfl",family:"PROTECTION_TECHNIQUE_DISCIPLINE",summary:"NFL report identifies waist-bending and twist/blitz recognition as areas requiring improvement.",polarity:"MIXED",strength:.36,confidence:.82,independenceGroup:"NFL_MEDIA"}),

 ev({evidenceId:"evidence:p27evb2:ellis:coverage:yahoo",subjectRef:ELLIS,sourceRef:"source:p27evb2:ellis:yahoo",family:"COVERAGE_TECHNIQUE",summary:"Report describes zone closing ability, boundary bump-and-run capability and inside/outside coverage versatility.",polarity:"POSITIVE",strength:.62,confidence:.78,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27evb2:ellis:coverage:lwos",subjectRef:ELLIS,sourceRef:"source:p27evb2:ellis:lwos",family:"COVERAGE_TECHNIQUE",summary:"Report describes smooth mirroring speed and comfort in man, press-man and zone coverage.",polarity:"POSITIVE",strength:.64,confidence:.78,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:ellis:run:yahoo",subjectRef:ELLIS,sourceRef:"source:p27evb2:ellis:yahoo",family:"PERIMETER_RUN_SUPPORT",summary:"Report describes plus tackling in run support with room to grow as a blitzer.",polarity:"POSITIVE",strength:.46,confidence:.74,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27evb2:ellis:physical:yahoo",subjectRef:ELLIS,sourceRef:"source:p27evb2:ellis:yahoo",family:"CONTACT_DISCIPLINE",summary:"Report notes that a lighter frame can create problems when stronger receivers defeat his press contact.",polarity:"MIXED",strength:.34,confidence:.76,independenceGroup:"VIKINGS_WIRE"}),

 ev({evidenceId:"evidence:p27evb2:amauri:run:yahoo",subjectRef:AMAURI,sourceRef:"source:p27evb2:amauri:yahoo",family:"INTERIOR_RUN_DEFENSE",summary:"Summer scouting report presents Washington as a large interior defender returning for the 2026 season after strong draft interest.",polarity:"POSITIVE",strength:.48,confidence:.74,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27evb2:amauri:run:lwos",subjectRef:AMAURI,sourceRef:"source:p27evb2:amauri:lwos",family:"INTERIOR_RUN_DEFENSE",summary:"Film-based report describes unusual movement ability for a very large interior defender and a physical run-defense profile.",polarity:"POSITIVE",strength:.60,confidence:.78,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:amauri:athletic:lwos",subjectRef:AMAURI,sourceRef:"source:p27evb2:amauri:lwos",family:"INTERIOR_ATHLETIC_PROFILE",summary:"Report cites exceptional GPS speed and vertical-explosion measurements for Washington's size.",polarity:"POSITIVE",strength:.64,confidence:.76,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:amauri:rush:lwos",subjectRef:AMAURI,sourceRef:"source:p27evb2:amauri:lwos",family:"INTERIOR_PASS_RUSH",summary:"The evaluation treats interior disruption as a developmental area relative to his run-defense tools.",polarity:"MIXED",strength:.34,confidence:.74,independenceGroup:"LAST_WORD_ON_SPORTS"}),

 ev({evidenceId:"evidence:p27evb2:kewan:balance:yahoo",subjectRef:KEWAN,sourceRef:"source:p27evb2:kewan:yahoo",family:"CONTACT_BALANCE_POWER",summary:"Report describes contact balance between the tackles, missed-tackle creation and durability under a large workload.",polarity:"POSITIVE",strength:.64,confidence:.80,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27evb2:kewan:balance:scoutinggrade",subjectRef:KEWAN,sourceRef:"source:p27evb2:kewan:scoutinggrade",family:"CONTACT_BALANCE_POWER",summary:"Charted profile describes a high-volume runner with useful yards-after-contact and tackle-breaking production.",polarity:"POSITIVE",strength:.60,confidence:.82,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27evb2:kewan:vision:yahoo",subjectRef:KEWAN,sourceRef:"source:p27evb2:kewan:yahoo",family:"RUN_VISION_PATIENCE",summary:"Report identifies vision and patience to allow lanes to develop before creating chunk gains.",polarity:"POSITIVE",strength:.58,confidence:.78,independenceGroup:"VIKINGS_WIRE"}),
 ev({evidenceId:"evidence:p27evb2:kewan:third:scoutinggrade",subjectRef:KEWAN,sourceRef:"source:p27evb2:kewan:scoutinggrade",family:"THIRD_DOWN_VALUE",summary:"Report identifies pass protection and receiving detail as the major remaining questions for complete-drive usage.",polarity:"MIXED",strength:.34,confidence:.80,independenceGroup:"SCOUTING_GRADE"}),

 ev({evidenceId:"evidence:p27evb2:charlie:route:lwos",subjectRef:CHARLIE,sourceRef:"source:p27evb2:charlie:lwos",family:"ROUTE_WINNING_PROFILE",summary:"Report attributes Becker's breakout to a large athletic frame and developing receiving skill set across a full 2025 season.",polarity:"POSITIVE",strength:.54,confidence:.74,independenceGroup:"LAST_WORD_ON_SPORTS"}),
 ev({evidenceId:"evidence:p27evb2:charlie:route:scoutinggrade",subjectRef:CHARLIE,sourceRef:"source:p27evb2:charlie:scoutinggrade",family:"ROUTE_WINNING_PROFILE",summary:"Charted report says Becker's breakout was built on route wins and strong production per route rather than empty target volume.",polarity:"POSITIVE",strength:.66,confidence:.82,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27evb2:charlie:press:scoutinggrade",subjectRef:CHARLIE,sourceRef:"source:p27evb2:charlie:scoutinggrade",family:"RELEASE_AND_PRESS_PROFILE",summary:"Report identifies handling earlier press contact and safety help as an important 2026 verification point.",polarity:"MIXED",strength:.36,confidence:.80,independenceGroup:"SCOUTING_GRADE"}),
 ev({evidenceId:"evidence:p27evb2:charlie:vertical:lwos",subjectRef:CHARLIE,sourceRef:"source:p27evb2:charlie:lwos",family:"VERTICAL_RECEIVING_PROFILE",summary:"Background and film report describe a tall receiver with track background and impact production during Indiana's late-season run.",polarity:"POSITIVE",strength:.50,confidence:.72,independenceGroup:"LAST_WORD_ON_SPORTS"})
]);

export const P27_EVIDENCE_BATCH2_SUBJECTS=freeze([
 {subjectRef:DYLAN,displayName:"Dylan Stewart",position:"EDGE",program:"South Carolina"},
 {subjectRef:TREVOR,displayName:"Trevor Goosby",position:"OT",program:"Texas"},
 {subjectRef:ELLIS,displayName:"Ellis Robinson IV",position:"CB",program:"Georgia"},
 {subjectRef:AMAURI,displayName:"A'Mauri Washington",position:"DL",program:"Oregon"},
 {subjectRef:KEWAN,displayName:"Kewan Lacy",position:"RB",program:"Ole Miss"},
 {subjectRef:CHARLIE,displayName:"Charlie Becker",position:"WR",program:"Indiana"}
]);

export function getP27EvidenceBatch2(subjectRef){
 const artifacts=P27_EVIDENCE_BATCH2_ARTIFACTS.filter(e=>e.targets.some(t=>t.targetType==="SUBJECT"&&t.targetRef===subjectRef));
 const refs=new Set(artifacts.flatMap(e=>e.sourceRefs));
 return freeze({subjectRef,sources:P27_EVIDENCE_BATCH2_SOURCES.filter(s=>refs.has(s.sourceRef)),artifacts});
}
export default freeze({version:P27_EVIDENCE_BATCH2_VERSION,subjects:P27_EVIDENCE_BATCH2_SUBJECTS,sources:P27_EVIDENCE_BATCH2_SOURCES,evidenceArtifacts:P27_EVIDENCE_BATCH2_ARTIFACTS});
