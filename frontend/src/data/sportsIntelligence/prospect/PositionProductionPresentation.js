export const POSITION_PRODUCTION_PRESENTATION_VERSION = "P35-1.0.0";

const POSITION_ALIASES = Object.freeze({ T:"OT", LT:"OT", RT:"OT", OL:"IOL", OG:"IOL", G:"IOL", LG:"IOL", RG:"IOL", C:"IOL", IOL:"IOL", DT:"DL", NT:"DL", DE:"EDGE", ER:"EDGE", DB:"CB", FS:"S", SS:"S", PK:"K" });
export const normalizeProductionPosition = value => POSITION_ALIASES[String(value || "").trim().toUpperCase()] || String(value || "").trim().toUpperCase();

const GROUPS = Object.freeze({
  QB: ["games","starts","completions","attempts","passingYards","passingTouchdowns","passingInterceptions","interceptions","completionPercentage","adjustedQbr","passerRating","rushingYards","rushingTouchdowns","gamesWithStats"],
  RB: ["games","starts","carries","rushingYards","yardsPerCarry","rushingTouchdowns","receptions","receivingYards","receivingTouchdowns","totalTouchdowns","gamesWithStats"],
  WR: ["games","starts","receptions","receivingYards","yardsPerReception","receivingTouchdowns","totalTouchdowns","gamesWithStats"],
  TE: ["games","starts","receptions","receivingYards","yardsPerReception","receivingTouchdowns","totalTouchdowns","gamesWithStats"],
  OT: ["games","starts","offensiveSnaps","passBlockingSnaps","runBlockingSnaps","pressuresAllowed","sacksAllowed","penalties","awards"],
  IOL: ["games","starts","offensiveSnaps","passBlockingSnaps","runBlockingSnaps","pressuresAllowed","sacksAllowed","penalties","awards"],
  EDGE: ["games","starts","tackles","soloTackles","sacks","tacklesForLoss","pressures","forcedFumbles","gamesWithStats"],
  DL: ["games","starts","tackles","soloTackles","sacks","tacklesForLoss","pressures","forcedFumbles","gamesWithStats"],
  LB: ["games","starts","tackles","soloTackles","tacklesForLoss","sacks","passesDefended","defensiveInterceptions","coverageSnaps","gamesWithStats"],
  CB: ["games","starts","defensiveInterceptions","interceptions","passesDefended","tackles","soloTackles","coverageSnaps","completionPercentageAllowed","gamesWithStats"],
  S: ["games","starts","defensiveInterceptions","interceptions","passesDefended","tackles","soloTackles","coverageSnaps","completionPercentageAllowed","gamesWithStats"],
  K: ["games","fieldGoalsMade","fieldGoalsAttempted","fieldGoalPercentage","longFieldGoal","extraPointsMade","extraPointsAttempted","gamesWithStats"],
  P: ["games","punts","puntYards","yardsPerPunt","longestPunt","inside20","touchbacks","gamesWithStats"],
});
const COUNTING = new Set(["games","gamesWithStats","starts","completions","attempts","passingYards","passingTouchdowns","passingInterceptions","interceptions","rushingYards","rushingTouchdowns","carries","receptions","receivingYards","receivingTouchdowns","totalTouchdowns","offensiveSnaps","passBlockingSnaps","runBlockingSnaps","pressuresAllowed","sacksAllowed","penalties","tackles","soloTackles","sacks","tacklesForLoss","pressures","forcedFumbles","passesDefended","defensiveInterceptions","coverageSnaps","fieldGoalsMade","fieldGoalsAttempted","extraPointsMade","extraPointsAttempted","punts","puntYards","inside20","touchbacks"]);
export const PRODUCTION_METRIC_LABELS = Object.freeze({ games:"Games",gamesWithStats:"Games with a stat",starts:"Starts",completions:"Completions",attempts:"Attempts",passingYards:"Passing yards",passingTouchdowns:"Passing TD",passingInterceptions:"Interceptions",interceptions:"Interceptions",completionPercentage:"Completion %",adjustedQbr:"Adjusted QBR",passerRating:"Passer rating",rushingYards:"Rushing yards",rushingTouchdowns:"Rushing TD",carries:"Carries",yardsPerCarry:"Yards / carry",receptions:"Receptions",receivingYards:"Receiving yards",yardsPerReception:"Yards / reception",receivingTouchdowns:"Receiving TD",totalTouchdowns:"Total TD",offensiveSnaps:"Offensive snaps",passBlockingSnaps:"Pass-block snaps",runBlockingSnaps:"Run-block snaps",pressuresAllowed:"Pressures allowed",sacksAllowed:"Sacks allowed",penalties:"Penalties",tackles:"Tackles",soloTackles:"Solo tackles",sacks:"Sacks",tacklesForLoss:"Tackles for loss",pressures:"Pressures",forcedFumbles:"Forced fumbles",passesDefended:"Passes defended",defensiveInterceptions:"Interceptions",coverageSnaps:"Coverage snaps",completionPercentageAllowed:"Completion % allowed",fieldGoalsMade:"FG made",fieldGoalsAttempted:"FG attempts",fieldGoalPercentage:"FG accuracy",longFieldGoal:"Long FG",extraPointsMade:"XP made",extraPointsAttempted:"XP attempts",punts:"Punts",puntYards:"Punt yards",yardsPerPunt:"Punt average",longestPunt:"Long punt",inside20:"Inside 20",touchbacks:"Touchbacks" });
const hasNumber = value => typeof value === "number" && Number.isFinite(value);
const seasonKey = season => `${Number(season.season)||0}|${String(season.school || season.institution || "").trim().toLowerCase()}`;
const asSeason = (season, source) => ({ ...season, school: season.school || season.institution || null, statistics:{...(season.statistics||{})}, sourceRefs:[...new Set([...(season.sourceRefs||[]),...(source?.sourceRefs||[])])], sourceClassification:season.sourceClassification||source?.sourceClassification||null });

// BETA-13 V40 amendment: a rate is only meaningful when numerator and denominator describe the same games.
// When the shown half of a pair comes from a stronger source AND the third-party source recorded a different
// value for it (a different as-of snapshot, e.g. an older in-season retained line versus a newer provider line),
// the third-party partner is withheld from display and kept as an alternate, so no mixed-snapshot rate is shown
// or summed into career totals. Pairs with no conflict still enrich normally.
export const RATE_PAIRS = Object.freeze([["completions","attempts"],["rushingYards","carries"],["receivingYards","receptions"],["fieldGoalsMade","fieldGoalsAttempted"],["extraPointsMade","extraPointsAttempted"],["puntYards","punts"]]);
function withholdMismatchedRatePartners(season){const p=season.metricProvenance||{};for(const [a,b] of RATE_PAIRS){for(const [shown,partner] of [[a,b],[b,a]]){const ps=p[shown],pp=p[partner];if(!ps||!pp||!hasNumber(season.statistics[partner]))continue;if(pp.sourceClassification!=="THIRD_PARTY_REPORTED"||ps.sourceClassification==="THIRD_PARTY_REPORTED"||!ps.conflict)continue;p[partner]={...pp,withheld:"SNAPSHOT_MISMATCH_WITH_PAIRED_METRIC",pairedMetric:shown,alternateValue:season.statistics[partner]};delete season.statistics[partner];}}return season;}

// BETA-13 N: freshness reconciliation. Retained values no longer win blindly. For one season and school, a newer
// third-party snapshot SUPERSEDES the retained line as a whole (never metric by metric, never "the higher number")
// only when every condition holds:
//   * observation order is verified: the provider line was observed after the retained snapshot was generated;
//   * the season was still in progress when the retained line was observed (for a finished season a difference
//     is a scope or definition difference, not staleness);
//   * the snapshots are compatible: no cumulative count is lower in the newer line, and at least one is higher;
//   * the newer line is complete enough: it carries at least 75% of the retained metrics.
// The superseded values stay in metricProvenance (supersededObservation / withheld), so history is preserved, and
// a retained-only metric from the older snapshot is withheld rather than mixed into the newer one. Otherwise the
// stronger source wins each metric and a disagreement is recorded as a definition/scope conflict (unchanged).
const NON_MONOTONE = new Set(["passingYards","rushingYards","receivingYards","puntYards","gamesWithStats"]);
const MONOTONE = [...COUNTING].filter(metric=>!NON_MONOTONE.has(metric));
const seasonEndsAt = season => Date.UTC(Number(season)+1,0,20);
const time = value => { const t = Date.parse(value||""); return Number.isFinite(t) ? t : null; };
export const FRESHNESS_MIN_COVERAGE = 0.75;
// Metrics the season-statistics provider does not publish. They neither count against the newer snapshot's
// completeness nor get replaced: when a line is superseded they stay shown, marked as from the older snapshot
// (no rate is ever computed from them).
export const OUTSIDE_PROVIDER_SCOPE = new Set(["games","starts","forcedFumbles","adjustedQbr","passerRating","completionPercentage","offensiveSnaps","passBlockingSnaps","runBlockingSnaps","pressuresAllowed","sacksAllowed","penalties","pressures","coverageSnaps","completionPercentageAllowed"]);
export function resolveSnapshotSupersession(retained, newer, { retainedObservedThrough = null } = {}) {
  const olderAt = time(retained?.observedThrough || retainedObservedThrough), newerAt = time(newer?.verifiedAt || newer?.observedThrough);
  if (olderAt === null || newerAt === null) return { supersede:false, reason:"OBSERVATION_DATE_UNVERIFIED" };
  if (newerAt <= olderAt) return { supersede:false, reason:"NOT_NEWER" };
  if (olderAt >= seasonEndsAt(retained.season)) return { supersede:false, reason:"SEASON_COMPLETE_AT_OBSERVATION" };
  const older = retained.statistics||{}, next = newer.statistics||{};
  // A provider category lists only players with a non-zero value (e.g. interceptions), so a retained zero with
  // no newer value is consistent and does not make the newer snapshot incomplete.
  const retainedMetrics = Object.keys(older).filter(metric=>hasNumber(older[metric])&&!OUTSIDE_PROVIDER_SCOPE.has(metric)&&!(older[metric]===0&&!hasNumber(next[metric])));
  if (!retainedMetrics.length) return { supersede:false, reason:"NOTHING_TO_SUPERSEDE" };
  const coverage = retainedMetrics.filter(metric=>hasNumber(next[metric])).length / retainedMetrics.length;
  if (coverage < FRESHNESS_MIN_COVERAGE) return { supersede:false, reason:"NEWER_SNAPSHOT_INCOMPLETE", coverage };
  const shared = MONOTONE.filter(metric=>hasNumber(older[metric])&&hasNumber(next[metric]));
  if (shared.some(metric=>next[metric]<older[metric])) return { supersede:false, reason:"INCOMPATIBLE_SNAPSHOTS" };
  if (!shared.some(metric=>next[metric]>older[metric])) return { supersede:false, reason:"NO_PROGRESSION" };
  return { supersede:true, reason:"NEWER_COHERENT_SNAPSHOT", coverage };
}

export function reconcileProductionSeasons(existing, acquired) {
  const retainedObservedThrough = existing?.observedThrough || null;
  const rows=[...(existing?.seasons||[]).map(row=>asSeason({...row,observedThrough:row.observedThrough||retainedObservedThrough},{sourceClassification:"RETAINED_QUALIFIED"})),...(acquired?.seasons||[]).map(row=>asSeason(row,{sourceClassification:"THIRD_PARTY_REPORTED"}))];
  if(!rows.length && existing?.statistics) rows.push(asSeason({season:existing.season,school:existing.school||existing.institution,statistics:existing.statistics,sourceRefs:existing.sourceRefs,observedThrough:retainedObservedThrough},{sourceClassification:"RETAINED_QUALIFIED"}));
  const groups=new Map();
  for(const row of rows){const key=seasonKey(row);(groups.get(key)||groups.set(key,[]).get(key)).push(row);}
  const merged=[];
  for(const group of groups.values()){
    const retained=group.filter(row=>row.sourceClassification==="RETAINED_QUALIFIED");
    const third=group.filter(row=>row.sourceClassification==="THIRD_PARTY_REPORTED");
    if(retained.length===1&&third.length===1){
      const decision=resolveSnapshotSupersession(retained[0],third[0]);
      if(decision.supersede){
        const [older,newer]=[retained[0],third[0]];
        const season={...newer,statistics:{},metricProvenance:{},sourceRefs:[...new Set([...(newer.sourceRefs||[]),...(older.sourceRefs||[])])],freshness:{status:"SUPERSEDED_OLDER_SNAPSHOT",newerObservedAt:newer.verifiedAt||null,olderObservedThrough:older.observedThrough||null,coverage:decision.coverage}};
        for(const [metric,value] of Object.entries(newer.statistics||{})){if(!hasNumber(value))continue;season.statistics[metric]=value;season.metricProvenance[metric]={authority:1,sourceClassification:newer.sourceClassification,sourceRefs:newer.sourceRefs||[],...(hasNumber(older.statistics?.[metric])&&older.statistics[metric]!==value?{supersededObservation:{value:older.statistics[metric],sourceClassification:older.sourceClassification,observedThrough:older.observedThrough||null}}:{})};}
        for(const [metric,value] of Object.entries(older.statistics||{})){if(!hasNumber(value)||season.metricProvenance[metric])continue;if(OUTSIDE_PROVIDER_SCOPE.has(metric)||value===0){season.statistics[metric]=value;season.metricProvenance[metric]={authority:2,sourceClassification:older.sourceClassification,sourceRefs:older.sourceRefs||[],snapshotScope:"OLDER_SNAPSHOT_NOT_PUBLISHED_BY_NEWER_SOURCE",observedThrough:older.observedThrough||null};continue;}season.metricProvenance[metric]={authority:2,sourceClassification:older.sourceClassification,sourceRefs:older.sourceRefs||[],withheld:"SUPERSEDED_BY_NEWER_SNAPSHOT",alternateValue:value,observedThrough:older.observedThrough||null};}
        merged.push(season);continue;
      }
      group.freshnessDecision=decision;
    }
    const current={...group[0],statistics:{},metricProvenance:{},sourceRefs:[]};
    for(const row of group){for(const [metric,value] of Object.entries(row.statistics||{})){if(!hasNumber(value))continue;const authority=row.sourceClassification==="RETAINED_QUALIFIED"?2:1;const prior=current.metricProvenance[metric];if(!prior||authority>prior.authority){if(prior&&current.statistics[metric]!==value){current.statistics[metric]=value;current.metricProvenance[metric]={authority,sourceClassification:row.sourceClassification,sourceRefs:row.sourceRefs||[],conflict:true,alternateValue:prior.value??null};}else{current.statistics[metric]=value;current.metricProvenance[metric]={authority,sourceClassification:row.sourceClassification,sourceRefs:row.sourceRefs||[]};}current.metricProvenance[metric].value=value;}else if(current.statistics[metric]!==value){current.metricProvenance[metric].conflict=true;current.metricProvenance[metric].alternateValue=value;}}current.sourceRefs=[...new Set([...current.sourceRefs,...(row.sourceRefs||[])])];}
    if(group.freshnessDecision){current.freshness={status:"RETAINED_KEPT",reason:group.freshnessDecision.reason};for(const p of Object.values(current.metricProvenance))if(p.conflict)p.conflictType="DEFINITION_OR_SCOPE";}
    merged.push(current);
  }
  for(const season of merged)withholdMismatchedRatePartners(season);
  return merged.sort((a,b)=>Number(b.season)-Number(a.season)||String(a.school).localeCompare(String(b.school)));
}

function derivedCareer(statistics){if(hasNumber(statistics.completions)&&hasNumber(statistics.attempts)&&statistics.attempts>0)statistics.completionPercentage=statistics.completions/statistics.attempts*100;if(hasNumber(statistics.rushingYards)&&hasNumber(statistics.carries)&&statistics.carries>0)statistics.yardsPerCarry=statistics.rushingYards/statistics.carries;if(hasNumber(statistics.receivingYards)&&hasNumber(statistics.receptions)&&statistics.receptions>0)statistics.yardsPerReception=statistics.receivingYards/statistics.receptions;if(hasNumber(statistics.fieldGoalsMade)&&hasNumber(statistics.fieldGoalsAttempted)&&statistics.fieldGoalsAttempted>0)statistics.fieldGoalPercentage=statistics.fieldGoalsMade/statistics.fieldGoalsAttempted*100;if(hasNumber(statistics.puntYards)&&hasNumber(statistics.punts)&&statistics.punts>0)statistics.yardsPerPunt=statistics.puntYards/statistics.punts;return statistics;}

// BETA-06F-F: for quarterbacks, sources report thrown interceptions as either
// `passingInterceptions` or `interceptions`. Show one field: the passing value wins and a
// differing alternate is kept as a recorded conflict instead of a second "Interceptions".
function unifyQuarterbackInterceptions(season){const statistics={...(season.statistics||{})};if(!hasNumber(statistics.interceptions))return season;const metricProvenance={...(season.metricProvenance||{})};if(hasNumber(statistics.passingInterceptions)){if(statistics.interceptions!==statistics.passingInterceptions)metricProvenance.passingInterceptions={...(metricProvenance.passingInterceptions||{}),conflict:true,alternateValue:statistics.interceptions,alternateMetric:"interceptions"};}else{statistics.passingInterceptions=statistics.interceptions;if(metricProvenance.interceptions)metricProvenance.passingInterceptions=metricProvenance.interceptions;}delete statistics.interceptions;delete metricProvenance.interceptions;return {...season,statistics,metricProvenance};}

export function createPositionProductionPresentation({position,existing,acquired}={}){
  const normalizedPosition=normalizeProductionPosition(position);const allowed=new Set(GROUPS[normalizedPosition]||[]);const seasons=reconcileProductionSeasons(existing,acquired).map(season=>normalizedPosition==="QB"?unifyQuarterbackInterceptions(season):season);const displayedSeasons=seasons.map(season=>{const relevant={};const incidental={};for(const [metric,value] of Object.entries(season.statistics||{})){if(!hasNumber(value))continue;(allowed.has(metric)?relevant:incidental)[metric]=value;}return {...season,statistics:relevant,incidentalStatistics:incidental};});
  const careerStatistics={};const careerProvenance={};for(const season of displayedSeasons)for(const [metric,value] of Object.entries(season.statistics)){if(!COUNTING.has(metric))continue;careerStatistics[metric]=(careerStatistics[metric]||0)+value;(careerProvenance[metric]||=[]).push({season:season.season,school:season.school,sources:season.metricProvenance?.[metric]?.sourceRefs||season.sourceRefs||[]});}derivedCareer(careerStatistics);
  const coverageComplete=Boolean(existing?.careerCoverageComplete||acquired?.careerCoverageComplete);const latest=displayedSeasons[0]||null;const headline=(GROUPS[normalizedPosition]||[]).filter(metric=>hasNumber(latest?.statistics?.[metric])).slice(0,6).map(metric=>({metric,label:PRODUCTION_METRIC_LABELS[metric]||metric,value:latest.statistics[metric]}));
  return {contract:"PositionProductionPresentation",contractVersion:POSITION_PRODUCTION_PRESENTATION_VERSION,position:normalizedPosition,latestSeason:latest,headline,seasons:displayedSeasons,career:displayedSeasons.length?{statistics:careerStatistics,metricProvenance:careerProvenance,coverageStatus:coverageComplete?"COMPLETE":"PARTIAL",label:coverageComplete?"Career totals":"Recorded-season totals",limitations:coverageComplete?[]:["Available seasons do not establish complete career coverage."]}:null,awards:[...new Set(displayedSeasons.flatMap(season=>Array.isArray(season.awards)?season.awards:[]))],sourceRefs:[...new Set(displayedSeasons.flatMap(season=>season.sourceRefs||[]))],hasRelevantProduction:displayedSeasons.some(season=>Object.keys(season.statistics).length>0),incidentalEvidenceRetained:displayedSeasons.some(season=>Object.keys(season.incidentalStatistics).length>0)};
}

const eventSeason = record => Number(String(record?.event||"").match(/(?:19|20)\d{2}/)?.[0])||0;
export function resolveMeasurementChronology(measurements){const history=[...(measurements?.history||[])];const current=measurements?.current;if(current&&!history.length)history.push(current);const authority={OFFICIAL_COMBINE:5,OFFICIAL_PRO_DAY:4,OFFICIAL_ALL_STAR:3,OFFICIAL_ROSTER:2,THIRD_PARTY_REPORTED:1};const fields=["heightInches","weightPounds","armLengthInches","handSizeInches","wingspanInches","fortySeconds","tenSplitSeconds","verticalInches","broadJumpInches","benchReps","threeConeSeconds","shortShuttleSeconds"];const resolved={fieldProvenance:{}};for(const field of fields){const candidates=history.filter(record=>hasNumber(record[field])).sort((a,b)=>(authority[b.sourceClassification]||0)-(authority[a.sourceClassification]||0)||eventSeason(b)-eventSeason(a)||String(b.observedAt||"").localeCompare(String(a.observedAt||"")));const winner=candidates[0];if(winner){resolved[field]=winner[field];resolved.fieldProvenance[field]={sourceId:winner.sourceId,sourceClassification:winner.sourceClassification,observedAt:winner.observedAt,event:winner.event,rosterSeason:eventSeason(winner)||null};}}const primary=resolved.fieldProvenance.heightInches||resolved.fieldProvenance.weightPounds||Object.values(resolved.fieldProvenance)[0];if(primary)Object.assign(resolved,{sourceId:primary.sourceId,sourceClassification:primary.sourceClassification,observedAt:primary.observedAt,event:primary.event});return {...measurements,current:Object.keys(resolved.fieldProvenance).length?resolved:null,events:resolveMeasurementEvents(history)};}

// BETA-13 M: event-separated measurements. Each event (NFL Combine, a school pro day, an all-star game, a school
// roster season, a publisher listing) is its own row; values are never combined across events, and no percentile or
// projected result is derived. Within one event the most recently observed record wins field by field.
export const MEASUREMENT_EVENT_TYPES=Object.freeze([
  {type:"COMBINE",label:"NFL Combine",classes:["OFFICIAL_COMBINE"]},
  {type:"PRO_DAY",label:"Pro Day",classes:["OFFICIAL_PRO_DAY"]},
  {type:"ALL_STAR",label:"All-Star Event",classes:["OFFICIAL_ALL_STAR"]},
  {type:"SCHOOL_LISTED",label:"School-Listed",classes:["OFFICIAL_ROSTER"]},
  {type:"PUBLISHER_LISTED",label:"Publisher-Listed",classes:["THIRD_PARTY_REPORTED"]},
]);
const MEASUREMENT_EVENT_FIELDS=["heightInches","weightPounds","armLengthInches","handSizeInches","wingspanInches","fortySeconds","tenSplitSeconds","verticalInches","broadJumpInches","benchReps","threeConeSeconds","shortShuttleSeconds"];
export function resolveMeasurementEvents(history=[]){
  const groups=new Map();
  for(const record of history||[]){
    const kind=MEASUREMENT_EVENT_TYPES.find(item=>item.classes.includes(record?.sourceClassification));
    if(!kind)continue;
    const values=Object.fromEntries(MEASUREMENT_EVENT_FIELDS.filter(field=>hasNumber(record[field])).map(field=>[field,Number(record[field])]));
    if(!Object.keys(values).length)continue;
    const season=Number(record.eventSeason)||eventSeason(record)||null;
    const key=`${kind.type}|${record.event||""}|${kind.type==="PUBLISHER_LISTED"?record.sourceId||"":""}|${season||""}`;
    const group=groups.get(key)||{type:kind.type,label:kind.label,event:record.event||null,season,sourceClassification:record.sourceClassification,records:[]};
    group.records.push({...record,values});
    groups.set(key,group);
  }
  const order=Object.fromEntries(MEASUREMENT_EVENT_TYPES.map((item,index)=>[item.type,index]));
  return [...groups.values()].map(group=>{
    const sorted=group.records.sort((a,b)=>String(b.observedAt||"").localeCompare(String(a.observedAt||"")));
    const values={};const fieldProvenance={};
    for(const field of MEASUREMENT_EVENT_FIELDS){const winner=sorted.find(record=>field in record.values);if(winner){values[field]=winner.values[field];fieldProvenance[field]={sourceId:winner.sourceId||null,observedAt:winner.observedAt||null,sourceUrl:winner.sourceUrl||null};}}
    const latest=sorted[0];
    return {type:group.type,label:group.label,event:group.event,season:group.season,sourceClassification:group.sourceClassification,sourceId:latest.sourceId||null,observedAt:latest.observedAt||null,eventDate:latest.eventDate||null,values,fieldProvenance,recordCount:sorted.length};
  }).sort((a,b)=>order[a.type]-order[b.type]||(b.season||0)-(a.season||0));
}
