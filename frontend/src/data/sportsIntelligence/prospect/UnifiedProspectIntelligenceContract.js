import productionSnapshot from "../../footballIntelligence/prospectCatalog/generated/P27ProductionIntelligenceSnapshot.json" with { type: "json" };
import { buildProspectFactSnapshot } from "../../../engines/prospectIntelligence/ProspectFactSnapshot.js";
import evaluationSnapshot from "../../footballIntelligence/prospectCatalog/generated/P27EvaluationIntelligenceSnapshot.json" with { type: "json" };
import operationalSnapshot from "../../footballIntelligence/prospectCatalog/generated/P27OperationalResearchSnapshot.json" with { type: "json" };
import factualSnapshot from "../../footballIntelligence/prospectCatalog/generated/P34ProspectFactualIntelligenceSnapshot.json" with { type: "json" };
import bulkFactsSnapshot from "../../footballIntelligence/prospectCatalog/generated/B13CFBDBulkFactsSnapshot.json" with { type: "json" };
import researchCacheMeasurements from "../../footballIntelligence/prospectCatalog/generated/B13ResearchCacheMeasurements.json" with { type: "json" };
import { P27_EXTERNAL_EVIDENCE_RECORDS_20261123 } from "../../footballIntelligence/prospectCatalog/P27ExternalEvidenceBatch20261123.js";
import { resolveApplicationProspectResolution } from "../../footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import { APPLICATION_PROSPECT_RESOLUTION_STATUS } from "../../footballIntelligence/prospectCatalog/UnifiedApplicationProspectResolver.js";
import { createPositionProductionPresentation, resolveMeasurementChronology } from "./PositionProductionPresentation.js";
import retainedScouting from "../../footballIntelligence/prospectCatalog/generated/P36RetainedScoutingObservations.json" with { type: "json" };
import { synthesizeScoutingReport } from "../../../engines/prospectIntelligence/ScoutingReportSynthesis.js";
import { synthesizeSchemeFit } from "../../../engines/prospectIntelligence/ProspectSchemeFitSynthesis.js";
import { evaluateProspectEvidence } from "../../../engines/prospectIntelligence/LBHTEvidenceEvaluation.js";

const GOVERNED_PUBLISHER_NAMES = { BLEACHER_REPORT: "Bleacher Report", NFL_MEDIA: "NFL.com", NFL_COM: "NFL.com", SCOUTINGGRADE_COM: "Scouting Grade", PROFOOTBALLNETWORK_COM: "Pro Football Network" };
export const UNIFIED_PROSPECT_INTELLIGENCE_CONTRACT = "UnifiedProspectIntelligencePresentation";
export const UNIFIED_PROSPECT_INTELLIGENCE_VERSION = "BETA-07D-1.0.0";
const hasValue = (value) => value !== null && value !== undefined && value !== "" && (!Array.isArray(value) || value.length > 0) && (typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 0);

export function mergeProspectEvidence(...values) {
  const usable = values.filter(hasValue);
  if (!usable.length) return null;
  if (usable.some(Array.isArray)) {
    const seen = new Set();
    return usable.flatMap((value) => Array.isArray(value) ? value : [value]).filter((value) => { const key = JSON.stringify(value); if (seen.has(key)) return false; seen.add(key); return true; });
  }
  if (usable.every((value) => typeof value === "object")) {
    const keys = new Set(usable.flatMap((value) => Object.keys(value)));
    return Object.fromEntries([...keys].map((key) => [key, mergeProspectEvidence(...usable.map((value) => value[key]))]).filter(([, value]) => hasValue(value)));
  }
  return usable[0];
}

const refsFor = (player, resolved) => new Set([player?.applicationProspectRef, player?.application_prospect_ref, player?.playerRef, player?.canonicalRef, resolved?.applicationProspectRef, resolved?.fidProspectRef, resolved?.canonicalProspectRef, resolved?.canonicalIdentifier].filter(Boolean));

const finiteScore = (value) => Number.isFinite(Number(value));
// Sentence case with a closing period, so retained fragments read like the synthesized items.
const asSentence = (text) => { const value = text.charAt(0).toUpperCase() + text.slice(1); return /[.!?]$/.test(value) ? value : `${value}.`; };
const textList = (...values) => [...new Set(values.flatMap((value) => Array.isArray(value) ? value : []).map((value) => typeof value === "string" ? value.trim() : value?.summary?.trim()).filter(Boolean).map(asSentence))];
const componentHasEvidence = (component) => component?.available === true && finiteScore(component.score) && (component.evidenceRefs?.length || component.sourceRefs?.length);
const liveComponentAuthorized = (component) => componentHasEvidence(component) && component.liveConsumerAuthorized === true;
const authenticatedScoutingRecord = (record) => record?.repositoryContext?.category === "SCOUTING" && record?.stance === "SUPPORTS" && record?.authentication?.sourceIdentityVerified === true && record?.authentication?.publisherIdentityVerified === true && Boolean(record?.sourceReference);
const qualifiedCanonicalDomain = (...candidates) => candidates.map((candidate) => candidate?.value || candidate).find((candidate) => candidate?.available === true && candidate?.dataState !== "UNAVAILABLE" && (candidate?.data || candidate?.rawData || candidate?.summary || candidate?.evidence?.length || candidate?.evidenceRefs?.length)) || null;
const domainPresentation = (domain) => {
  if (!domain) return null;
  const data = domain.data || domain.rawData?.profile || domain.value?.data || {};
  return {
    ...data,
    summary: domain.summary || data.summary || null,
    score: domain.liveConsumerAuthorized === true && finiteScore(domain.score) ? Number(domain.score) : null,
    numericalScoreAuthorized: domain.liveConsumerAuthorized === true && finiteScore(domain.score),
    evidenceStatus: domain.liveConsumerAuthorized === true ? "LIVE_CONSUMER_AUTHORIZED" : "QUALIFIED_CONTEXT_ONLY",
    evidenceRefs: domain.evidenceRefs || domain.evidence?.map((item) => item?.ref).filter(Boolean) || [],
    sourceRefs: domain.sourceRefs || domain.sources || [],
    limitations: domain.limitations || domain.explanation?.limitingFactors || [],
  };
};


export function reconcileDisplayProduction(existing, acquired, identity) {
  if (!existing && !acquired?.seasons?.length) return null;
  const presentation=createPositionProductionPresentation({position:identity.identity?.officialPosition,existing,acquired});
  const latest=presentation.latestSeason;
  return {...(existing||{}),playerRef:identity.applicationProspectRef,displayName:identity.identity?.displayName,position:identity.identity?.officialPosition,season:latest?.season??null,school:latest?.school??null,statistics:latest?.statistics||{},seasons:presentation.seasons,careerTotals:presentation.career?.statistics||null,career:presentation.career,careerAggregationStatus:presentation.career?.coverageStatus||"UNAVAILABLE",sourceRefs:presentation.sourceRefs,presentation,evaluationStatus:existing?.evaluationStatus||"FACTUAL_PRODUCTION_ONLY"};
}

export function intakeProductionSeason(resolved, otherSeasons = []) {
  const summary = resolved?.normalizedProspectView?.productionSummary;
  const season = Number(summary?.season);
  const statistics = Object.fromEntries(Object.entries(summary?.statistics || {}).filter(([, value]) => Number.isFinite(value)));
  if (!Number.isFinite(season) || !Object.keys(statistics).length) return null;
  if (otherSeasons.some((row) => Number(row?.season) === season)) return null;
  return {
    season, school: resolved?.identity?.program?.displayName || null, statistics,
    sourceRefs: resolved?.sourceRefs || [], evidenceRefs: (resolved?.evidenceRefs || []).filter((ref) => /:production$/.test(ref)),
    sourceClassification: "FID_GOVERNED_INTAKE", completeness: summary?.completeness || null, verifiedAt: resolved?.mapping?.reviewedAt || null,
  };
}

// BETA-13 completion amendment B/C: bulk CollegeFootballData facts for the whole inventory
// (scripts/runBeta13CFBDBulkMaterialization.mjs). A season joins only when no other source already
// records that season, so transfers and differently spelled schools are never counted twice.
const bulkFactsByRef = new Map((bulkFactsSnapshot.profiles || []).map((profile) => [profile.applicationProspectRef, profile]));
// BETA-13 server-side delivery: the public build ships a withheld stub (CFBD terms forbid a bulk download), so
// the facts arrive per prospect from the authenticated API (ProspectFactDelivery.js) as the SAME record shape.
export const BUNDLED_PROSPECT_FACTS_AVAILABLE = bulkFactsByRef.size > 0;
// Listed height/weight extracted from pages the research pipeline already acquired
// (scripts/runBeta13CachedMeasurementExtraction.mjs): official school rosters and ESPN.
const cachedMeasurementsByRef = (researchCacheMeasurements.records || []).reduce((map, record) => {
  const { applicationProspectRef, ...measurement } = record;
  map.set(applicationProspectRef, [...(map.get(applicationProspectRef) || []), measurement]);
  return map;
}, new Map());
const SCHOOL_ALIASES = { "ole miss": "mississippi", "miami fl": "miami", "usc": "southern california", "pitt": "pittsburgh", "uconn": "connecticut", "ucf": "central florida", "smu": "southern methodist", "byu": "brigham young", "tcu": "texas christian", "lsu": "louisiana state", "nc state": "north carolina state" };
const schoolKey = (value) => { const s = String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/\buniversity( of)?\b/g, "").replace(/[()]/g, "").replace(/\s+/g, " ").trim(); return SCHOOL_ALIASES[s] || s.replace(/[^a-z0-9 ]/g, ""); };
// A season another source already records joins only when it is the same school: it then takes that
// source's school spelling so the presentation merges it metric by metric (the retained value wins a
// conflicting metric; CFBD fills metrics the other source lacks). A same season at a differently named
// school is dropped, so a season is never counted twice.
export function bulkProductionSeasons(bulk, otherSeasons = []) {
  const recorded = new Map();
  for (const row of otherSeasons) { const season = Number(row?.season); if (!Number.isFinite(season)) continue; (recorded.get(season) || recorded.set(season, []).get(season)).push(row.school || row.institution || ""); }
  return (bulk?.cfbdProduction?.seasons || []).flatMap((row) => {
    const season = Number(row.season);
    if (!Number.isFinite(season) || !Object.values(row.statistics || {}).some(Number.isFinite)) return [];
    const schools = recorded.get(season);
    if (!schools) return [row];
    const key = schoolKey(row.school);
    const same = key ? schools.find((school) => schoolKey(school) === key) : null;
    return same ? [{ ...row, school: same }] : [];
  });
}

export function resolveUnifiedProspectIntelligence(player, { sports = null, teamContext = null, recommendation = null, market = null, deliveredFacts = null } = {}) {
  const identityResolution = resolveApplicationProspectResolution(player);
  const resolved = identityResolution.status === APPLICATION_PROSPECT_RESOLUTION_STATUS.RESOLVED ? identityResolution.prospect : null;
  const refs = refsFor(player, resolved);
  const matches = (ref) => Boolean(ref && refs.has(ref));
  const retainedProduction = (productionSnapshot.profiles || []).find((profile) => matches(profile.playerRef)) || null;
  const evaluation = (evaluationSnapshot.results || []).find((profile) => matches(profile.playerRef)) || null;
  const operational = (operationalSnapshot.prospectEvidenceProfiles || []).find((profile) => matches(profile.playerRef)) || null;
  
// P34-INT-C4-R2: bridge retained canonical factual records
// to their uniquely governed application identities.
const factualIdentityRefs = new Set(
  resolved
    ? [
        resolved.applicationProspectRef,
        resolved.canonicalIdentifier
      ].filter(value => typeof value === "string" && value.length)
    : []
);

const factualMatches = (factualSnapshot.profiles || []).filter(
  profile => factualIdentityRefs.has(profile.playerRef)
);

// Never select an ambiguous factual record.
const factual = factualMatches.length === 1
  ? factualMatches[0]
  : null;
  // BETA-06F-G: listed measurements from retained publisher pages (THIRD_PARTY_REPORTED).
  // They join the history and lose to official or more recent roster records per field.
  const listedMeasurements = (retainedScouting.measurements || []).filter((record) => matches(record.playerRef) || factualIdentityRefs.has(record.playerRef));
  const factualHistory = factual?.measurements?.history?.length ? factual.measurements.history : (factual?.measurements?.current ? [factual.measurements.current] : []);
  // A delivered record is used only for the prospect it names; otherwise the bundled record (development) applies.
  const delivered = resolved && deliveredFacts?.applicationProspectRef === resolved.applicationProspectRef ? deliveredFacts : null;
  const bulk = resolved ? delivered || bulkFactsByRef.get(resolved.applicationProspectRef) || null : null;
  const measurementHistory = [...factualHistory, ...(bulk?.measurements?.history || []), ...(resolved ? cachedMeasurementsByRef.get(resolved.applicationProspectRef) || [] : []), ...listedMeasurements.map((record) => Object.fromEntries(Object.entries({ ...record, sourceUrl: record.url }).filter(([key]) => key !== "playerRef" && key !== "url")))];
  const resolvedMeasurements = measurementHistory.length ? resolveMeasurementChronology({ ...(factual?.measurements || {}), history: measurementHistory }) : null;
  const measurements = resolvedMeasurements?.current ? resolvedMeasurements : null;
  // BETA-13: the governed FID intake record's production summary (official roster plus an
  // independent source, reviewed at mapping) was held in the catalog but never reached this view.
  // It joins only for a season no other source records, so a season is never counted twice
  // under differently spelled school names.
  const priorSeasons = [...(retainedProduction?.seasons || []), ...(retainedProduction?.season ? [retainedProduction] : []), ...(factual?.cfbdProduction?.seasons || [])];
  const intakeSeason = intakeProductionSeason(resolved, priorSeasons);
  const bulkSeasons = bulkProductionSeasons(bulk, [...priorSeasons, ...(intakeSeason ? [intakeSeason] : [])]);
  const addedSeasons = [...(intakeSeason ? [intakeSeason] : []), ...bulkSeasons];
  const acquiredProduction = addedSeasons.length
    ? { source: "CollegeFootballData", evaluationAuthorized: false, ...(factual?.cfbdProduction || {}), seasons: [...(factual?.cfbdProduction?.seasons || []), ...addedSeasons] }
    : factual?.cfbdProduction;
  const production = resolved
    ? reconcileDisplayProduction(
        // BETA-13 N: the retained snapshot's generation time bounds when its lines were observed.
        retainedProduction ? { ...retainedProduction, observedThrough: productionSnapshot.generatedAt || null } : retainedProduction,
        acquiredProduction,
        resolved
      )
    : retainedProduction;

  const external = P27_EXTERNAL_EVIDENCE_RECORDS_20261123.filter((record) => matches(record.repositoryContext?.playerRef));
  const official = external.find((record) => record.repositoryContext?.category === "OFFICIAL_PROFILE")?.repositoryContext || null;
  const scoutingRecords = external.filter(authenticatedScoutingRecord);
  const components = Object.entries(evaluation?.components || {}).filter(([, component]) => componentHasEvidence(component));
  const authorizedTraits = Object.fromEntries(components.filter(([, component]) => liveComponentAuthorized(component)).map(([key, component]) => [key, Number(component.score)]));
  const qualifiedTraitEvidence = components.map(([traitId, component]) => ({ traitId, domain: component.domain || "playerTraits", status: component.status || "QUALIFIED_EVIDENCE", numericalScoreAuthorized: liveComponentAuthorized(component), score: liveComponentAuthorized(component) ? Number(component.score) : null, evidenceRefs: component.evidenceRefs || [], sourceRefs: component.sourceRefs || [], limitations: component.limitations || [] }));
  const qualitative = evaluation?.qualitative || {};
  const scoutingStrengths = textList(qualitative.strengths, ...scoutingRecords.map((record) => record.repositoryContext?.strengths));
  const scoutingDevelopment = textList(qualitative.developmentalObservations, ...scoutingRecords.map((record) => record.repositoryContext?.development), ...scoutingRecords.map((record) => record.repositoryContext?.weaknesses), ...scoutingRecords.map((record) => record.repositoryContext?.concerns));
  const scoutingSources = scoutingRecords.map((record) => ({ url: record.sourceReference, publisher: record.publisherGroup || record.publisherId, analyst: record.repositoryContext?.analyst || null, date: record.publishedAt || record.observedAt || record.acquiredAt || null, classification: "SOURCE_AUTHENTICATED_EDITORIAL_OBSERVATION", numericalAuthority: false }));
  const sources = mergeProspectEvidence(external.map((record) => ({ url: record.sourceReference, title: record.repositoryContext?.title || record.repositoryContext?.headline, publisher: record.publisherId, analyst: record.repositoryContext?.analyst, date: record.publishedAt || record.observedAt || record.acquiredAt })), (operational?.sources || []).map((source) => ({ url: source.url, publisher: source.publisherId || source.publisherGroup }))) || [];
  const position = resolved?.identity?.officialPosition || official?.position || player?.position || null;
  // BETA-06F: FIE synthesis of retained, attributed scouting observations. Qualitative
  // only: no grade, score or decision input is produced.
  const retainedRecords = (retainedScouting.records || []).filter((record) => matches(record.playerRef));
  // BETA-06G: governed authenticated scouting records feed the same synthesis, so a
  // prospect has one report (a publisher repeated across records still counts once).
  const governedRecords = scoutingRecords.filter((record) => record.repositoryContext?.strengths?.length || record.repositoryContext?.development?.length || record.repositoryContext?.weaknesses?.length || record.repositoryContext?.concerns?.length).map((record) => ({
    playerRef: record.repositoryContext.playerRef, kind: "SCOUTING_REPORT", publisherId: record.publisherGroup || record.publisherId,
    publisherName: GOVERNED_PUBLISHER_NAMES[record.publisherGroup || record.publisherId] || record.publisherGroup || record.publisherId,
    analyst: record.repositoryContext.analyst || null, url: record.sourceReference, retrievedAt: record.acquiredAt || record.observedAt || null,
    strengths: record.repositoryContext.strengths || [], concerns: [...(record.repositoryContext.development || []), ...(record.repositoryContext.weaknesses || []), ...(record.repositoryContext.concerns || [])],
    context: [], projectedRole: null, extractionMethod: "GOVERNED_EVIDENCE_RECORD",
  }));
  const synthesisRecords = [...retainedRecords, ...governedRecords];
  const synthesized = synthesisRecords.length
    ? synthesizeScoutingReport({ displayName: resolved?.identity?.displayName || player?.name || player?.displayName || null, position, records: synthesisRecords })
    : null;
  const synthesis = synthesized?.available ? synthesized : null;
  // Publisher draft-round projections (attributed; not an LBHT grade or decision input).
  const draftProjections = retainedRecords.filter((record) => record.kind === "DRAFT_PROJECTION" && Number.isInteger(record.projectedRound)).map((record) => ({ source: record.publisherName, round: record.projectedRound, url: record.url, retrievedAt: record.retrievedAt || null }));
  const canonicalAthletic = qualifiedCanonicalDomain(sports?.intelligence?.athletics, sports?.intelligence?.athletic, sports?.athletics, sports?.athletic);
  const canonicalFootballIQ = qualifiedCanonicalDomain(sports?.intelligence?.footballIQ, sports?.intelligence?.football, sports?.footballIQ, sports?.football);
  const needPositions = (teamContext?.needs?.sorted || teamContext?.needs || []).map((need) => String(need?.position || need).toUpperCase());
  // BETA-07D: scheme/role fit and LBHT evidence evaluation from the same canonical evidence.
  const careerRecord = (retainedScouting.careerRecords || []).find((record) => matches(record.playerRef) || factualIdentityRefs.has(record.playerRef)) || null;
  const displayName = resolved?.identity?.displayName || player?.name || player?.displayName || null;
  const team = teamContext ? { name: teamContext.name || teamContext.identity?.name || null, offense: teamContext.identity?.offensiveScheme || null, defense: teamContext.identity?.defensiveScheme || null, needs: teamContext.needs?.sorted || teamContext.needs || [] } : null;
  const schemeFit = synthesizeSchemeFit({ position, report: synthesis, careerRecord, measurements, projectedRole: synthesis?.projection || null, team });
  const lbhtEvaluation = evaluateProspectEvidence({ displayName, report: synthesis, schemeFit: schemeFit.available ? schemeFit : null, careerRecord, market });
  // Prospects without enough scouting evidence get a plain-language snapshot from the facts held.
  const factSnapshot = lbhtEvaluation?.available ? null : buildProspectFactSnapshot({
    displayName, position, school: resolved?.identity?.program?.displayName || player?.school || player?.college || null,
    classYear: factual?.biography?.classYear || null, measurements, production, careerRecord, market,
  });
  const needRank = position ? needPositions.indexOf(String(position).toUpperCase()) : -1;
  return {
    contract: UNIFIED_PROSPECT_INTELLIGENCE_CONTRACT, contractVersion: UNIFIED_PROSPECT_INTELLIGENCE_VERSION,
    identity: { status: identityResolution.status, matchedBy: identityResolution.matchedBy, applicationProspectRef: resolved?.applicationProspectRef || null, displayName: resolved?.identity?.displayName || official?.displayName || player?.name || player?.displayName || null, position, program: resolved?.identity?.program?.displayName || official?.program || player?.school || player?.college || null, conference: resolved?.identity?.program?.conference || null },
    biography: mergeProspectEvidence(factual || measurements ? { heightInches: measurements?.current?.heightInches, weightPounds: measurements?.current?.weightPounds, classYear: factual?.biography?.classYear } : null, official ? { playerName: official.displayName, position: official.position, school: official.program, height: official.height, weight: official.weight, classYear: official.classYear } : null, resolved?.identity ? { playerName: resolved.identity.displayName, position: resolved.identity.officialPosition, school: resolved.identity.program?.displayName, conference: resolved.identity.program?.conference } : null, { evidenceStatus: factual || official || operational?.biographyEvidenceRefs?.length ? "VERIFIED_OR_SOURCE_QUALIFIED" : "BASE_IDENTITY_ONLY", evidenceRefs: operational?.biographyEvidenceRefs || [] }) || {},
    production,
    scouting: mergeProspectEvidence({ strengths: synthesis ? [] : scoutingStrengths, developmentAreas: synthesis ? [] : scoutingDevelopment, governedObservations: synthesis && (scoutingStrengths.length || scoutingDevelopment.length) ? { strengths: scoutingStrengths, development: scoutingDevelopment, displayedVia: "SYNTHESIS" } : null, roleFits: textList(qualitative.roleAnnotations), limitations: [...(qualitative.limitations || []), ...(scoutingRecords.some((record) => record.repositoryContext?.humanFootballClaimReviewPerformed !== true) ? ["Source-authenticated editorial observations remain qualitative and do not authorize numerical evaluation."] : [])], sources: scoutingSources, sourceCount: new Set(scoutingRecords.map((record) => record.publisherGroup || record.publisherId).filter(Boolean)).size, evidenceStatus: scoutingRecords.length ? "SOURCE_AUTHENTICATED_QUALITATIVE" : (scoutingStrengths.length || scoutingDevelopment.length ? "GOVERNED_QUALITATIVE" : (synthesis ? "ATTRIBUTED_QUALITATIVE" : "UNAVAILABLE")), numericalEvaluationAuthorized: false }, draftProjections.length ? { draftProjections } : null, synthesis ? { summary: synthesis.summary, basis: synthesis.basis, strengths: synthesis.strengths.map((item) => item.assessment), concerns: [...synthesis.concerns, ...synthesis.mixed].map((item) => item.assessment), projection: synthesis.projection, synthesizedReport: synthesis, sources: synthesis.sources, limitations: synthesis.limitations } : null) || {},
    traits: mergeProspectEvidence(authorizedTraits, qualifiedTraitEvidence.length ? { qualifiedEvidence: qualifiedTraitEvidence, evidenceStatus: Object.keys(authorizedTraits).length ? "LIVE_CONSUMER_AUTHORIZED" : "QUALIFIED_PROVISIONAL", numericalScoresAuthorized: Object.keys(authorizedTraits).length > 0 } : null) || {},
    athletics: mergeProspectEvidence(measurements ? { measurements, evidenceStatus: measurements.current?.sourceClassification === "THIRD_PARTY_REPORTED" ? "PUBLISHED_LISTED_MEASUREMENT" : "VERIFIED_MEASUREMENT", measurementValuesEstimated: false } : null, domainPresentation(canonicalAthletic)) || {},
    footballIQ: mergeProspectEvidence(synthesis?.footballIQ?.length ? { observations: synthesis.footballIQ, observationStatus: "ATTRIBUTED_QUALITATIVE", numericalScoreAuthorized: false } : null, domainPresentation(canonicalFootballIQ), qualifiedTraitEvidence.some((item) => item.domain === "footballIQ") ? { qualifiedEvidence: qualifiedTraitEvidence.filter((item) => item.domain === "footballIQ"), evidenceStatus: "QUALIFIED_PROVISIONAL", numericalScoreAuthorized: false } : null) || {},
    teamFit: { needAlignment: needRank >= 0 ? (needRank === 0 ? "Primary roster need" : "Identified roster need") : "Not identified as a current priority need", schemeFit, roleAndScheme: mergeProspectEvidence(sports?.intelligence?.schemeFit?.value?.data, sports?.schemeFit?.value?.data, sports?.schemeFit, evaluation?.schemeFit) || {}, team: { name: teamContext?.name || teamContext?.identity?.name || null, offense: teamContext?.identity?.offensiveScheme || null, defense: teamContext?.identity?.defensiveScheme || null, philosophy: teamContext?.identity?.teamBuildingStyle || null }, recommendation: recommendation || null, numericalEvaluationAuthorized: Boolean(recommendation && Number.isFinite(recommendation.decisionScore)) },
    // Qualitative LBHT evidence synthesis; numerical grade authorization is unchanged.
    lbhtEvaluation,
    factSnapshot: factSnapshot?.available ? factSnapshot : null,
    evaluation: { overallGrade: evaluation?.overallGradeAuthorized === true && finiteScore(evaluation.overallGrade) ? Number(evaluation.overallGrade) : null, overallGradeAuthorized: evaluation?.overallGradeAuthorized === true && finiteScore(evaluation.overallGrade), authorizedTraits: Object.keys(authorizedTraits), qualifiedTraitEvidence, decisionEligible: evaluation?.overallGradeAuthorized === true && finiteScore(evaluation.overallGrade), limitations: qualitative.limitations || [] },
    // BETA-06G-R1: official-bio career record (games, starts, earned honors), cited.
    careerRecord,
    factual: factual || null,
    provenance: { sources: mergeProspectEvidence(factual?.sources, sources) || [], operationalProfilePresent: Boolean(operational), factualProfilePresent: Boolean(factual), productionResolvedIndependently: Boolean(production), evaluationResolvedIndependently: Boolean(evaluation), scoutingEditorialSeparated: true, missingValuesPreserved: true, numericalAuthorizationEnforced: true },
  };
}

export default resolveUnifiedProspectIntelligence;
