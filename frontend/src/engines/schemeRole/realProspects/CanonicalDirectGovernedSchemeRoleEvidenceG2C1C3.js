import { createGovernedSchemeRoleEvidenceGapManifest } from "./CanonicalGovernedSchemeRoleEvidenceGapManifestG2C1C2.js";

export const G2C_1C3_DIRECT_GOVERNED_SCHEME_ROLE_EVIDENCE_VERSION =
  "FIE-G2C-1C3-DIRECT-GOVERNED-SCHEME-ROLE-EVIDENCE-1.0.0";

export const G2C_1C3_SOURCES = Object.freeze({
  JSM_LWOS: Object.freeze({
    sourceRef: "web:2026-05-18:lastwordonsports:jeremiah-smith-early-scouting-report",
    title: "Jeremiah Smith Early Scouting Report",
    publisher: "Last Word on Sports",
    url: "https://lastwordonsports.com/nfl/2026/05/18/jeremiah-smith-early-scouting-report/",
    publishedAt: "2026-05-18",
    acquiredAt: "2026-09-15",
    evidenceType: "REPUTABLE_SCOUTING_OR_ANALYSIS",
  }),
  CAM_LWOS: Object.freeze({
    sourceRef: "web:2026-05-28:lastwordonsports:cam-coleman-scouting-report",
    title: "Cam Coleman Early Scouting Report",
    publisher: "Last Word on Sports",
    url: "https://lastwordonsports.com/nfl/2026/05/28/cam-coleman-scouting-report/",
    publishedAt: "2026-05-28",
    acquiredAt: "2026-09-15",
    evidenceType: "REPUTABLE_SCOUTING_OR_ANALYSIS",
  }),
  DJ_SI_BAYLOR: Object.freeze({
    sourceRef: "web:2026-03-30:si-baylor:dj-lagway-offense-differences",
    title: "Former 5-Star QB DJ Lagway Explains Differences Between Offenses at Florida, Baylor",
    publisher: "Sports Illustrated / Baylor",
    url: "https://www.si.com/college/baylor/football/former-5-star-qb-dj-lagway-explains-differences-between-offenses-at-florida-baylor",
    publishedAt: "2026-03-30",
    acquiredAt: "2026-09-15",
    evidenceType: "COACH_OR_PLAYER_PRIMARY_SOURCE",
  }),
  DJ_SPARK: Object.freeze({
    sourceRef: "web:2026-07:sparkscouting:dj-lagway-2027-scouting",
    title: "DJ Lagway: 2027 NFL Draft Scouting Report",
    publisher: "SparkScouting",
    url: "https://sparkscouting.substack.com/p/dj-lagway-2027-nfl-draft-scouting",
    publishedAt: "2026-07",
    acquiredAt: "2026-09-15",
    evidenceType: "REPUTABLE_SCOUTING_OR_ANALYSIS",
  }),
  DJ_SECSTATCAT: Object.freeze({
    sourceRef: "web:2025:secstatcat:florida-passer-stats",
    title: "Florida Passer Stats — 2025",
    publisher: "SEC Stat Cat",
    url: "https://secstatcat.com/team/florida/passer-stats",
    publishedAt: "2025",
    acquiredAt: "2026-09-15",
    evidenceType: "CHARTING_OR_FILM_OBSERVATION_WITH_METHOD",
  }),
  SEATON_YAHOO: Object.freeze({
    sourceRef: "web:2026-08:yahoo-atoz:jordan-seaton-scouting",
    title: "Jordan Seaton 2027 NFL Draft: scouting report for LSU, OT",
    publisher: "Yahoo Sports / A to Z Sports",
    url: "https://sports.yahoo.com/articles/jordan-seaton-2027-nfl-draft-174245654.html",
    publishedAt: "2026-08",
    acquiredAt: "2026-09-15",
    evidenceType: "REPUTABLE_SCOUTING_OR_ANALYSIS",
  }),
  SEATON_SCOUTINGGRADE: Object.freeze({
    sourceRef: "web:2026-09-10:scoutinggrade:jordan-seaton",
    title: "Jordan Seaton Scouting Report & Draft Projection | 2027 OT",
    publisher: "Scouting Grade",
    url: "https://scoutinggrade.com/2027/players/jordan-seaton",
    publishedAt: "2026-09-10",
    acquiredAt: "2026-09-15",
    evidenceType: "CHARTING_OR_FILM_OBSERVATION_WITH_METHOD",
  }),
  SIMMONS_LWOS: Object.freeze({
    sourceRef: "web:2026-06-05:lastwordonsports:colin-simmons-early-scouting-report",
    title: "Colin Simmons Early Scouting Report",
    publisher: "Last Word on Sports",
    url: "https://lastwordonsports.com/nfl/2026/06/05/colin-simmons-early-scouting-report/",
    publishedAt: "2026-06-05",
    acquiredAt: "2026-09-15",
    evidenceType: "REPUTABLE_SCOUTING_OR_ANALYSIS",
  }),
  SIMMONS_SI: Object.freeze({
    sourceRef: "web:2026-09:si-texas:colin-simmons-new-role-film-room",
    title: "Texas Film Room: Colin Simmons Experiments in New Role for Longhorns Defense",
    publisher: "Sports Illustrated / Texas",
    url: "https://www.si.com/college/texas/football/texas-film-room-colin-simmons-experiments-in-new-role-for-longhorns-defense",
    publishedAt: "2026-09",
    acquiredAt: "2026-09-15",
    evidenceType: "CHARTING_OR_FILM_OBSERVATION_WITH_METHOD",
  }),
});

const E = (displayName, dimensionCode, sourceKey, claim, observedAtOrSeason, confidence, notes, state="SUPPORTED") => {
  const source = G2C_1C3_SOURCES[sourceKey];
  return Object.freeze({
    evidenceRef: `g2c-1c3:${displayName.toLowerCase().replaceAll(" ","-")}:${dimensionCode.toLowerCase()}:${sourceKey.toLowerCase()}`,
    displayName, dimensionCode, claim, sourceRef: source.sourceRef,
    observedAtOrSeason, evidenceType: source.evidenceType,
    supportDirection: "SUPPORTS", confidence, notes, resolutionContribution: state,
  });
};

export const G2C_1C3_EVIDENCE = Object.freeze([
  E("Jeremiah Smith","ALIGNMENT_ROLE","JSM_LWOS","Film review reports usage at X, Z, and slot, supporting multi-alignment receiver deployment.","2025 film sample",0.78,"Direct alignment statement from named games."),
  E("Jeremiah Smith","RELEASE_AND_PRESS_PROFILE","JSM_LWOS","Film review reports Smith uses quickness and strength to defeat press and stack the defender.","2025 film sample",0.78,"Direct press-release observation."),
  E("Jeremiah Smith","ROUTE_TREE_AND_BREAK_PROFILE","JSM_LWOS","Film review describes a wide route tree, sharp full-speed cuts, comeback and crossing-route separation, and a stop-go move.","2025 film sample",0.80,"Direct route-family and break observations."),
  E("Jeremiah Smith","VERTICAL_AND_CONTESTED_ROLE","JSM_LWOS","Film review identifies Smith as a deep threat and high-level contested-catch target.","2025 film sample",0.82,"Direct vertical and contested-role observations."),
  E("Jeremiah Smith","RUN_BLOCKING_ROLE","JSM_LWOS","Film review says blocking is an improvement area: he can execute but effort and initial punch are inconsistent.","2025 film sample",0.76,"Direct blocking-role observation.","PARTIALLY_SUPPORTED"),

  E("Cam Coleman","RELEASE_AND_PRESS_PROFILE","CAM_LWOS","Film review reports quickness to release against press but inconsistent initial footwork and difficulty against stronger press corners.","2025 Auburn film sample",0.80,"Direct press-release observations with positive and negative evidence.","PARTIALLY_SUPPORTED"),
  E("Cam Coleman","ROUTE_TREE_AND_BREAK_PROFILE","CAM_LWOS","Film review describes a wide route tree spanning deep and short/intermediate work, while noting rounded cuts and need for more route nuance.","2025 Auburn film sample",0.82,"Direct route-tree observation.","PARTIALLY_SUPPORTED"),
  E("Cam Coleman","VERTICAL_AND_CONTESTED_ROLE","CAM_LWOS","Film review identifies deep speed, over-the-shoulder ability, red-zone fade value, body adjustment, and a large catch radius.","2025 Auburn film sample",0.84,"Direct vertical/contested role observations."),
  E("Cam Coleman","RUN_BLOCKING_ROLE","CAM_LWOS","Film review reports significant swing-pass blocking experience and willingness, while noting added size/strength would help.","2025 Auburn film sample",0.78,"Direct blocking usage and quality observation.","PARTIALLY_SUPPORTED"),

  E("DJ Lagway","PLAY_ACTION_PROFILE","DJ_SPARK","Scouting projection identifies vertical play-action as a structure that matches Lagway's demonstrated strengths.","2024-2025 film synthesis",0.66,"Projection grounded in scouting synthesis; kept partial rather than treated as usage fact.","PARTIALLY_SUPPORTED"),
  E("DJ Lagway","RPO_QUICK_GAME_PROFILE","DJ_SI_BAYLOR","Lagway directly described Baylor's offense as containing many RPOs and discussed learning when to throw versus hand off.","2026 Baylor spring",0.90,"Player primary-source description of current offensive RPO responsibility."),
  E("DJ Lagway","RPO_QUICK_GAME_PROFILE","DJ_SECSTATCAT","2025 Florida charting records RPO usage on Lagway pass attempts, independently corroborating RPO exposure.","2025",0.86,"Charted usage corroboration."),
  E("DJ Lagway","MOVEMENT_BOOT_PROFILE","DJ_SPARK","Scouting report identifies broken-structure creation, pocket escape and movement-pocket usage as part of his functional profile.","2024-2025 film synthesis",0.74,"Direct movement-profile scouting observation."),
  E("DJ Lagway","FIELD_AREA_THROWING_PROFILE","DJ_SPARK","Scouting report emphasizes arm strength and vertical/outside-structure downfield attack.","2024-2025 film synthesis",0.70,"Useful field-area evidence but not a complete field-area chart.","PARTIALLY_SUPPORTED"),

  E("Jordan Seaton","PASS_SET_PROFILE","SEATON_SCOUTINGGRADE","Charted/scouting report describes controlled pass sets, range to protect the edge, recovery ability, and pass-blocking efficiency.","2025 charted sample",0.84,"Direct pass-set and pass-protection evidence."),
  E("Jordan Seaton","ANCHOR_POWER_PROTECTION_ROLE","SEATON_YAHOO","Scouting report describes an excellent anchor against bull rushes plus strong hands/grip, with some hand-placement inconsistency.","2024-2025 film synthesis",0.78,"Direct anchor/power-protection observation."),
  E("Jordan Seaton","SPACE_MOVEMENT_ROLE","SEATON_YAHOO","Scouting report describes elite movement in space and smooth climbing to the second level.","2024-2025 film synthesis",0.78,"Direct space-movement observation."),
  E("Jordan Seaton","PROTECTION_ALIGNMENT_VERSATILITY","SEATON_SCOUTINGGRADE","Current evidence supports a true tackle/left-tackle runway but does not establish guard/right-tackle versatility.","2025 charted sample",0.72,"Supports tackle alignment while leaving broader versatility unresolved.","PARTIALLY_SUPPORTED"),

  E("Colin Simmons","ALIGNMENT_PROFILE","SIMMONS_LWOS","Film review reports predominant edge alignment plus Joker usage in the A/B gap.","2025 film sample",0.84,"Direct multi-alignment observation."),
  E("Colin Simmons","PASS_RUSH_ROLE","SIMMONS_LWOS","Film review describes edge rushing, inside counter, speed rush, speed-to-power attempts and pass-rush sequencing.","2025 film sample",0.84,"Direct pass-rush role observation."),
  E("Colin Simmons","STUNT_GAME_ROLE","SIMMONS_LWOS","Film review explicitly reports designed stunts looping Simmons inside.","2025 film sample",0.84,"Direct stunt-game usage observation."),
  E("Colin Simmons","RUN_EDGE_ROLE","SIMMONS_LWOS","Film review notes issues against bigger blockers in run defense and inconsistent backside pursuit effort.","2025 film sample",0.78,"Direct run-role evidence; quality is mixed.","PARTIALLY_SUPPORTED"),
  E("Colin Simmons","COVERAGE_DROP_ROLE","SIMMONS_LWOS","Film review reports Texas dropping Simmons into mostly zone coverage and describes comfort gaining depth in space.","2025 film sample",0.84,"Direct coverage usage observation."),
  E("Colin Simmons","FRONT_VERSATILITY","SIMMONS_SI","Texas film review documents Jack and off-ball Money usage in mint fronts, with later Jack usage paired with blitz/stunt calls.","2026",0.88,"Direct current-season front/deployment evidence."),
]);

export function createG2C1C3DirectEvidenceLedger() { return G2C_1C3_EVIDENCE; }

export function createG2C1C3AcquisitionState() {
  const manifest=createGovernedSchemeRoleEvidenceGapManifest();
  return Object.freeze(manifest.map(item=>{
    const evidence=G2C_1C3_EVIDENCE.filter(e=>e.displayName===item.displayName && e.dimensionCode===item.dimensionCode);
    let state="UNRESOLVED";
    if(evidence.some(e=>e.resolutionContribution==="SUPPORTED")) state="SUPPORTED";
    else if(evidence.length) state="PARTIALLY_SUPPORTED";
    return Object.freeze({...item,currentResolutionState:state,acquisitionStatus:evidence.length?"ACQUIRED_WAVE_1":"REMAINS_REQUIRED",evidenceRefs:Object.freeze(evidence.map(e=>e.evidenceRef))});
  }));
}

export function summarizeG2C1C3DirectEvidenceAcquisition() {
  const items=createG2C1C3AcquisitionState();
  const counts=items.reduce((a,x)=>(a[x.currentResolutionState]=(a[x.currentResolutionState]??0)+1,a),{});
  return Object.freeze({
    contract:"G2C1C3DirectGovernedSchemeRoleEvidenceAcquisitionSummary",
    version:G2C_1C3_DIRECT_GOVERNED_SCHEME_ROLE_EVIDENCE_VERSION,
    sourceCount:Object.keys(G2C_1C3_SOURCES).length,
    evidenceRecordCount:G2C_1C3_EVIDENCE.length,
    acquisitionTargetCount:items.length,
    resolutionCounts:Object.freeze(counts),
    unresolvedTargets:Object.freeze(items.filter(x=>x.currentResolutionState==="UNRESOLVED").map(x=>x.acquisitionKey)),
    governance:Object.freeze({
      sourceAndEvidenceTraceabilityPreserved:true,
      observationsSeparatedFromFitInference:true,
      noNumericSchemeFit:true,
      noTeamCompatibility:true,
      noDraftDecisionInference:true,
      noCpuDecisionInference:true,
    }),
    nextGate:"G2C-1C4_EVIDENCE_NORMALIZATION_AND_PROVENANCE",
  });
}
