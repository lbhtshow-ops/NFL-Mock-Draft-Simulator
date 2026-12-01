export const P27_EXTERNAL_EVIDENCE_BATCH_VERSION =
  "P27-EXTERNAL-EVIDENCE-20261123-1.0.0";

const ACQUIRED_AT = "2026-11-23T22:00:00.000Z";
const auth = sourceId => Object.freeze({
  sourceIdentityVerified: true,
  publisherIdentityVerified: true,
  reviewId: `authorized-read-only-fetch:${sourceId}`,
  reviewedAt: ACQUIRED_AT,
});

const prospects = Object.freeze({
  JEREMIAH_SMITH: "prospect:1ppZLnErfJ6R_dcAfpWZwg",
  DJ_LAGWAY: "prospect:QJn6Ps67ZYmIjMxBWhvTdw",
  JORDAN_SEATON: "prospect:yFOeBRxNK5a0gDL1kJDdoA",
  CAM_COLEMAN: "prospect:vosh_Q9l3OJZOmjUcbiYcw",
  COLIN_SIMMONS: "prospect:tLLmyDdUehZwZhxF5ICUqw",
});

function record({ id, playerRef, category, sourceId, publisherId, publisherGroup,
  url, publishedAt = null, observedAt = null, context }) {
  return Object.freeze({
    recordId: `p27-ext-20261123:${id}`,
    claimId: `${playerRef}::${category}`,
    sourceId,
    publisherId,
    publisherGroup,
    sourceReference: url,
    stance: "SUPPORTS",
    publishedAt,
    observedAt,
    acquiredAt: ACQUIRED_AT,
    authentication: auth(sourceId),
    repositoryContext: Object.freeze({
      playerRef,
      category,
      acquisitionMethod: "AUTHORIZED_READ_ONLY_PUBLIC_HTTPS",
      automatedSourceAuthentication: true,
      humanFootballClaimReviewPerformed: false,
      ...context,
    }),
  });
}

export const P27_EXTERNAL_EVIDENCE_RECORDS_20261123 = Object.freeze([
  record({ id:"jeremiah-smith-official", playerRef:prospects.JEREMIAH_SMITH, category:"OFFICIAL_PROFILE", sourceId:"OHIO_STATE_JEREMIAH_SMITH_2026", publisherId:"OHIO_STATE_ATHLETICS", publisherGroup:"OHIO_STATE_ATHLETICS", url:"https://ohiostatebuckeyes.com/sports/football/roster/jeremiah-smith/13335", observedAt:ACQUIRED_AT, context:{ displayName:"Jeremiah Smith", program:"Ohio State", position:"WR", classYear:"Junior", height:"6-4", weight:"222", productionFacts:["2026 career high: 12 receptions, 217 yards and four touchdowns versus Illinois"] } }),
  record({ id:"dj-lagway-official", playerRef:prospects.DJ_LAGWAY, category:"OFFICIAL_PROFILE", sourceId:"BAYLOR_DJ_LAGWAY_2026", publisherId:"BAYLOR_ATHLETICS", publisherGroup:"BAYLOR_ATHLETICS", url:"https://baylorbears.com/sports/football/roster/lagway-dj/15606", observedAt:ACQUIRED_AT, context:{ displayName:"DJ Lagway", program:"Baylor", position:"QB", classYear:"Junior", height:"6-3", weight:"237", productionFacts:["Florida career through 2025: 4,179 passing yards, 28 touchdowns and 23 interceptions in 24 games"] } }),
  record({ id:"jordan-seaton-official", playerRef:prospects.JORDAN_SEATON, category:"OFFICIAL_PROFILE", sourceId:"LSU_JORDAN_SEATON_2026", publisherId:"LSU_ATHLETICS", publisherGroup:"LSU_ATHLETICS", url:"https://lsusports.net/sports/fb/roster/player/jordan-seaton", observedAt:ACQUIRED_AT, context:{ displayName:"Jordan Seaton", program:"LSU", position:"OT", classYear:"Junior", height:"6-5", weight:"311", productionFacts:["22 starts and 1,421 offensive snaps at left tackle across 2024-25", "Allowed one sack and five pressures in 561 snaps during 2025"] } }),
  record({ id:"cam-coleman-official", playerRef:prospects.CAM_COLEMAN, category:"OFFICIAL_PROFILE", sourceId:"TEXAS_CAM_COLEMAN_2026", publisherId:"TEXAS_ATHLETICS", publisherGroup:"TEXAS_ATHLETICS", url:"https://texaslonghorns.com/sports/football/roster/cam-coleman/16950", observedAt:ACQUIRED_AT, context:{ displayName:"Cam Coleman", program:"Texas", position:"WR", classYear:"Junior", height:"6-3", weight:"204", productionFacts:["32 career games and 31 starts", "Three career 100-yard receiving games"] } }),
  record({ id:"colin-simmons-official", playerRef:prospects.COLIN_SIMMONS, category:"OFFICIAL_PROFILE", sourceId:"TEXAS_COLIN_SIMMONS_2026", publisherId:"TEXAS_ATHLETICS", publisherGroup:"TEXAS_ATHLETICS", url:"https://texaslonghorns.com/sports/football/roster/colin-simmons/16936", observedAt:ACQUIRED_AT, context:{ displayName:"Colin Simmons", program:"Texas", position:"EDGE", classYear:"Junior", height:"6-3", weight:"246", athleticFacts:["335-pound power clean at 1.4 meters per second", "20.22 mph in-game maximum speed"] } }),
  record({ id:"jeremiah-smith-br", playerRef:prospects.JEREMIAH_SMITH, category:"SCOUTING", sourceId:"BR_DAMIAN_PARSON_JEREMIAH_SMITH_20261117", publisherId:"DAMIAN_PARSON", publisherGroup:"BLEACHER_REPORT", url:"https://bleacherreport.com/articles/25496213-nfl-draft-2027-scouting-report-ohio-state-wr-jeremiah-smith", publishedAt:"2026-11-17T00:00:00.000Z", context:{ analyst:"Damian Parson", strengths:["changes speed and tempo to create separation", "accelerates and decelerates effectively", "coverage recognition", "reliable hands"], development:["develop more finesse answers against physical press coverage"] } }),
  record({ id:"jordan-seaton-br", playerRef:prospects.JORDAN_SEATON, category:"SCOUTING", sourceId:"BR_BRANDON_THORN_JORDAN_SEATON_20261117", publisherId:"BRANDON_THORN", publisherGroup:"BLEACHER_REPORT", url:"https://bleacherreport.com/articles/25504220-nfl-draft-2027-scouting-report-lsu-ot-jordan-seaton", publishedAt:"2026-11-17T00:00:00.000Z", context:{ analyst:"Brandon Thorn", strengths:["lateral range", "grip strength", "recovery ability in pass protection"], development:["initial firmness against long-arm power", "run-game timing and body control consistency"] } }),
  record({ id:"cam-coleman-br", playerRef:prospects.CAM_COLEMAN, category:"SCOUTING", sourceId:"BR_DAMIAN_PARSON_CAM_COLEMAN_20261117", publisherId:"DAMIAN_PARSON", publisherGroup:"BLEACHER_REPORT", url:"https://bleacherreport.com/articles/25496238-nfl-draft-2027-scouting-report-texas-wr-cam-coleman", publishedAt:"2026-11-17T00:00:00.000Z", context:{ analyst:"Damian Parson", strengths:["body control", "catch radius", "contested-catch ball skills", "red-zone utility"], development:[] } }),
  record({ id:"colin-simmons-br", playerRef:prospects.COLIN_SIMMONS, category:"SCOUTING", sourceId:"BR_MATT_HOLDER_COLIN_SIMMONS_20261117", publisherId:"MATT_HOLDER", publisherGroup:"BLEACHER_REPORT", url:"https://bleacherreport.com/articles/25504821-nfl-draft-2027-scouting-report-texas-edge-colin-simmons", publishedAt:"2026-11-17T00:00:00.000Z", context:{ analyst:"Matt Holder", strengths:["burst off the line", "quickness to cross offensive tackles' faces", "pass-rush development tools"], development:["size disadvantage against bigger physical tackles"] } }),
]);

export const P27_EXTERNAL_EVIDENCE_ACCESS_FAILURES_20261123 = Object.freeze([
  Object.freeze({ playerRef: prospects.DJ_LAGWAY, category:"SCOUTING", state:"UNRESOLVED", reason:"No dated substantive public scouting observation was normalized from the accessed results." }),
]);

export const P27_EXTERNAL_DRAFT_WIRE_ITEMS_20261123 = Object.freeze([
  Object.freeze({ id:"wire-br-jeremiah-smith-20261117", type:"prospect", headline:"Damian Parson publishes Jeremiah Smith scouting report", detail:"Report highlights separation through tempo changes, coverage recognition and reliable hands; press-coverage counters remain a development point.", publisher:"Bleacher Report", attribution:"Damian Parson · Bleacher Report", publishedAt:"2026-11-17T00:00:00.000Z", href:"https://bleacherreport.com/articles/25496213-nfl-draft-2027-scouting-report-ohio-state-wr-jeremiah-smith", subjectRefs:Object.freeze([prospects.JEREMIAH_SMITH]), reportingClassification:"PUBLISHED_SCOUTING_REPORT_NOT_BREAKING_NEWS", priority:35 }),
  Object.freeze({ id:"wire-br-jordan-seaton-20261117", type:"prospect", headline:"Brandon Thorn publishes Jordan Seaton scouting report", detail:"Report identifies lateral range, grip strength and pass-protection recovery, with power-anchor and run-game consistency as development areas.", publisher:"Bleacher Report", attribution:"Brandon Thorn · Bleacher Report", publishedAt:"2026-11-17T00:00:00.000Z", href:"https://bleacherreport.com/articles/25504220-nfl-draft-2027-scouting-report-lsu-ot-jordan-seaton", subjectRefs:Object.freeze([prospects.JORDAN_SEATON]), reportingClassification:"PUBLISHED_SCOUTING_REPORT_NOT_BREAKING_NEWS", priority:35 }),
  Object.freeze({ id:"wire-br-cam-coleman-20261117", type:"prospect", headline:"Damian Parson publishes Cam Coleman scouting report", detail:"Report emphasizes body control, catch radius, contested-catch ability and red-zone utility.", publisher:"Bleacher Report", attribution:"Damian Parson · Bleacher Report", publishedAt:"2026-11-17T00:00:00.000Z", href:"https://bleacherreport.com/articles/25496238-nfl-draft-2027-scouting-report-texas-wr-cam-coleman", subjectRefs:Object.freeze([prospects.CAM_COLEMAN]), reportingClassification:"PUBLISHED_SCOUTING_REPORT_NOT_BREAKING_NEWS", priority:35 }),
  Object.freeze({ id:"wire-br-colin-simmons-20261117", type:"prospect", headline:"Matt Holder publishes Colin Simmons scouting report", detail:"Report highlights first-step burst and inside quickness while noting size-related challenges against larger tackles.", publisher:"Bleacher Report", attribution:"Matt Holder · Bleacher Report", publishedAt:"2026-11-17T00:00:00.000Z", href:"https://bleacherreport.com/articles/25504821-nfl-draft-2027-scouting-report-texas-edge-colin-simmons", subjectRefs:Object.freeze([prospects.COLIN_SIMMONS]), reportingClassification:"PUBLISHED_SCOUTING_REPORT_NOT_BREAKING_NEWS", priority:35 }),
]);

export default Object.freeze({
  P27_EXTERNAL_EVIDENCE_BATCH_VERSION,
  P27_EXTERNAL_EVIDENCE_RECORDS_20261123,
  P27_EXTERNAL_EVIDENCE_ACCESS_FAILURES_20261123,
  P27_EXTERNAL_DRAFT_WIRE_ITEMS_20261123,
});
