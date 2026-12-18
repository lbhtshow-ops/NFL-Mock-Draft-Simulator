import { resolveSchoolLogo } from "../../data/schools/schoolLogos.js";
import { useEffect, useMemo, useRef, useState } from "react";
import operationalResearch from "../../data/footballIntelligence/prospectCatalog/generated/P27OperationalResearchSnapshot.json" with { type: "json" };
import evaluationIntelligence from "../../data/footballIntelligence/prospectCatalog/generated/P27EvaluationIntelligenceSnapshot.json" with { type: "json" };
import productionIntelligence from "../../data/footballIntelligence/prospectCatalog/generated/P27ProductionIntelligenceSnapshot.json" with { type: "json" };
import { P27_EXTERNAL_EVIDENCE_RECORDS_20261123 } from "../../data/footballIntelligence/prospectCatalog/P27ExternalEvidenceBatch20261123.js";
import { PRODUCTION_METRIC_LABELS } from "../../data/sportsIntelligence/prospect/PositionProductionPresentation.js";
import { resolveUnifiedProspectIntelligence } from "../../data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js";
import ContributorScoutingReports from "./ContributorScoutingReports.jsx";
import ProspectNews from "./ProspectNews.jsx";
import { useDeliveredProspectFacts } from "./useDeliveredProspectFacts.js";
import { resolveApplicationProspectResolution } from "../../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import { describeTeamSystem } from "../../engines/prospectIntelligence/ProspectSchemeFitSynthesis.js";

const TABS = [
  ["overview", "Overview"],
  ["scouting", "Scouting"],
  ["production", "Production"],
  ["athletic", "Athletic"],
  ["football", "Football IQ"],
  ["scheme", "Team Fit"]
];
const EXTERNAL_DISPLAY_NAME_BY_PLAYER_REF = new Map(
  P27_EXTERNAL_EVIDENCE_RECORDS_20261123
    .filter((record) => record.repositoryContext?.playerRef && record.repositoryContext?.displayName)
    .map((record) => [record.repositoryContext.playerRef, record.repositoryContext.displayName])
);

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}
function firstDefined(...values) { return values.find((value) => value !== null && value !== undefined && value !== ""); }

function nonEmptyEvidence(value) {
  if (Array.isArray(value)) return value.length ? value : null;
  if (!value || typeof value !== "object") return null;
  return Object.values(value).some(item => {
    if (item === null || item === undefined || item === "") return false;
    if (Array.isArray(item)) return item.length > 0;
    if (typeof item === "object") return Boolean(nonEmptyEvidence(item));
    return true;
  }) ? value : null;
}

function firstEvidence(...values) {
  return values.find(value => Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== "");
}
function mergeScoutingText(...groups) {
  const result = [];
  const seen = new Set();

  for (const group of groups) {
    for (const entry of asArray(group)) {
      const text = typeof entry === "string"
        ? entry
        : typeof entry?.summary === "string"
          ? entry.summary
          : null;

      if (!text || !text.trim()) continue;

      const clean = text.trim();
      const key = clean
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/[.!?]+$/, "");

      if (seen.has(key)) continue;

      seen.add(key);
      result.push(clean);
    }
  }

  return result;
}

function numberValue(value) {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function displayScore(value) {
  const n = numberValue(value);
  return n === null ? "--" : Number.isInteger(n) ? n : n.toFixed(1);
}
function normalizePercent(value) {
  const n = numberValue(value);
  if (n === null) return 0;
  return Math.max(0, Math.min(100, n <= 1 ? n * 100 : n));
}
function labelize(value) {
  return String(value || "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (m) => m.toUpperCase());
}
function footballFacingEvaluationNeeds(values){const labels={passSetFootwork:"pass protection footwork",anchor:"anchor strength",handUsage:"hand usage",coverageMirror:"coverage mirror ability",processing:"processing and recognition",ballSkills:"ball skills",tackling:"tackling"};return [...new Set(asArray(values).map(value=>{const match=String(value||"").match(/^([^:]+):CRITICAL_TRAIT_REQUIRED$/);return match?labels[match[1]]||null:null}).filter(Boolean))];}

function displayEvaluationStatus(value) {
  const status = String(value || "").trim();
  if (!status) return "Evaluation pending";

  const labels = {
    "CONNECTED": "Scouting data available",
    "FIE CONNECTED": "Scouting data available",
    "MODEL PENDING": "Evaluation pending",
    "COVERAGE PENDING": "Limited scouting data",
    "PARTIAL": "Partially evaluated",
    "LIMITED SCOUTING DATA": "Limited scouting data",
    "UNAVAILABLE": "Evaluation unavailable",
    "PENDING": "Evaluation pending",
    "NOT YET ESTABLISHED": "Evaluation pending"
  };

  return labels[status.replace(/_/g, " ").toUpperCase()]
    || labelize(status);
}
function sourceLabel(item) {
  if (item?.title || item?.label || item?.publisher) return item.title || readablePublisher(item.label || item.publisher);
  try {
    const host = new URL(item?.url).hostname.replace(/^www\./, "");
    return PUBLISHER_NAMES[host.toUpperCase().replace(/[.-]/g, "_")] || host;
  } catch { return "Source"; }
}
function readableSourceClassification(value){const labels={OFFICIAL_COMBINE:"Official combine",OFFICIAL_PRO_DAY:"Official pro day",OFFICIAL_ALL_STAR:"Official all-star event",OFFICIAL_ROSTER:"Official team roster",THIRD_PARTY_REPORTED:"Published report",RETAINED_QUALIFIED:"Verified record"};return labels[String(value||"").toUpperCase()]||labelize(value);}
function inchesLabel(value) {
  const inches = numberValue(value);
  if (inches === null) return null;
  return `${Math.floor(inches / 12)}′ ${Math.round(inches % 12)}″`;
}
function normalizedName(value) { return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function playerReferences(player) {
  return [player?.playerRef, player?.applicationProspectRef, player?.application_prospect_ref, player?.canonicalRef, player?.canonical_prospect_ref].filter(Boolean);
}

const PRODUCTION_STAT_LABELS = {
  games:"GP",starts:"GS",gamesWithStats:"G W/ STAT",fieldGoalsMade:"FGM",fieldGoalsAttempted:"FGA",longFieldGoal:"FG LNG",extraPointsMade:"XPM",extraPointsAttempted:"XPA",punts:"PUNTS",puntYards:"P YDS",yardsPerPunt:"P AVG",longestPunt:"P LNG",inside20:"IN 20",touchbacks:"TB",completions:"CMP",attempts:"ATT",passingYards:"PASS YDS",passingTouchdowns:"PASS TD",passingInterceptions:"INT",interceptions:"INT",completionPercentage:"CMP%",adjustedQbr:"QBR",passerRating:"RTG",rushingYards:"RUSH YDS",rushingTouchdowns:"RUSH TD",carries:"CAR",yardsPerCarry:"YPC",receptions:"REC",receivingYards:"REC YDS",yardsPerReception:"YPR",receivingTouchdowns:"REC TD",totalTouchdowns:"TD",offensiveSnaps:"OFF SNAPS",passBlockingSnaps:"PB SNAPS",runBlockingSnaps:"RB SNAPS",pressuresAllowed:"PRESS ALW",sacksAllowed:"SACK ALW",penalties:"PEN",tackles:"TOT",totalTackles:"TOT",soloTackles:"SOLO",sacks:"SACK",tacklesForLoss:"TFL",pressures:"PRESS",forcedFumbles:"FF",passBreakups:"PBU",passesDefended:"PD",defensiveInterceptions:"INT",coverageSnaps:"COV SNAPS",completionPercentageAllowed:"CMP% ALW",snaps:"SNAPS"
};
const PRODUCTION_STAT_DEFINITIONS={games:"Games played",starts:"Games started",gamesWithStats:"Games with a recorded statistic (not games played)",completions:"Pass completions",attempts:"Pass attempts",passingYards:"Passing yards",passingTouchdowns:"Passing touchdowns",passingInterceptions:"Passing interceptions",interceptions:"Interceptions",completionPercentage:"Completion percentage",adjustedQbr:"Adjusted quarterback rating",passerRating:"Passer rating",rushingYards:"Rushing yards",rushingTouchdowns:"Rushing touchdowns",carries:"Rushing attempts",yardsPerCarry:"Yards per carry",receptions:"Receptions",receivingYards:"Receiving yards",yardsPerReception:"Yards per reception",receivingTouchdowns:"Receiving touchdowns",totalTouchdowns:"Total touchdowns",offensiveSnaps:"Offensive snaps",passBlockingSnaps:"Pass-blocking snaps",runBlockingSnaps:"Run-blocking snaps",pressuresAllowed:"Pressures allowed",sacksAllowed:"Sacks allowed",penalties:"Penalties",tackles:"Total tackles",totalTackles:"Total tackles",soloTackles:"Solo tackles",sacks:"Sacks",tacklesForLoss:"Tackles for loss",pressures:"Quarterback pressures",forcedFumbles:"Forced fumbles",passBreakups:"Pass breakups",passesDefended:"Passes defended",defensiveInterceptions:"Defensive interceptions",coverageSnaps:"Coverage snaps",completionPercentageAllowed:"Completion percentage allowed",snaps:"Snaps played"};

function factualProductionRows(profile) {
  return Object.entries(profile?.statistics || {})
    .filter(([, value]) =>
      typeof value === "number" &&
      Number.isFinite(value)
    )
    .map(([key, value]) => [
      PRODUCTION_STAT_LABELS[key] || labelize(key),
      value.toLocaleString("en-US", {
        maximumFractionDigits: 3
      })
    ]);
}

function Metric({ label, value, accent = false, percent = null }) {
  const safePercent = numberValue(percent);
  const showMeter = safePercent !== null && safePercent >= 0 && safePercent <= 100;
  return <div className={`dpi-metric${accent ? " is-accent" : ""}`}>
    <span>{label}</span><strong>{value ?? "--"}</strong>
    {showMeter ? <div className="dpi-summary-track" role="meter" aria-label={`${label} percentage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={safePercent}><i style={{width:`${safePercent}%`}} /></div> : null}
  </div>;
}
function SectionTitle({ eyebrow, title, note }) {
  return <div className="dpi-section-title"><div>{eyebrow ? <span>{eyebrow}</span> : null}<h3>{title}</h3></div>{note ? <p>{note}</p> : null}</div>;
}
function Empty({ children }) { return <div className="dpi-empty">{children}</div>; }
function Bullets({ items, empty = "Scouting information is not available yet." }) {
  const values = asArray(items).filter((item) => typeof item === "string" || typeof item === "number").slice(0, 6);
  return values.length ? <ul className="dpi-bullets">{values.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <Empty>{empty}</Empty>;
}
// BETA-13 M: each measurement event is shown on its own; values from different events are never combined.
const MEASUREMENT_FIELD_LABELS = [["heightInches","Height"],["weightPounds","Weight"],["armLengthInches","Arm length"],["handSizeInches","Hand size"],["wingspanInches","Wingspan"],["fortySeconds","40-yard dash"],["tenSplitSeconds","10-yard split"],["verticalInches","Vertical jump"],["broadJumpInches","Broad jump"],["benchReps","Bench press"],["threeConeSeconds","3-cone drill"],["shortShuttleSeconds","20-yard shuttle"]];
function measurementValueLabel(field, value) {
  if (field === "heightInches" || field === "broadJumpInches") return inchesLabel(value);
  if (field === "weightPounds") return `${value} lb`;
  if (field === "benchReps") return `${value} reps`;
  if (/Seconds$/.test(field)) return `${Number(value).toFixed(2)} s`;
  return `${value}″`;
}
function MeasurementEvents({ events }) {
  // Listings (school roster or publisher) repeat each season: the most recent one per source is shown and the earlier
  // seasons are named; tested events (Combine, Pro Day, all-star) are each shown.
  const all = asArray(events);
  const listingKey = (item) => /_LISTED$/.test(item.type) ? `${item.type}|${item.sourceId || ""}` : null;
  const earlier = new Map();
  const list = all.filter((item) => { const key = listingKey(item); if (!key) return true; if (!earlier.has(key)) { earlier.set(key, []); return true; } if (item.season) earlier.get(key).push(item.season); return false; });
  const has = (type) => all.some((item) => item.type === type);
  return <>
    {list.map((item) => {
      const when = item.eventDate || (item.observedAt ? new Date(item.observedAt).toLocaleDateString() : null);
      const note = [readableSourceClassification(item.sourceClassification), item.season && !String(item.event || "").includes(String(item.season)) ? String(item.season) : null, when ? `as of ${when}` : null, earlier.get(listingKey(item))?.length ? `earlier listings: ${earlier.get(listingKey(item)).join(", ")}` : null].filter(Boolean).join(" · ");
      return <div className="dpi-measurement-event" key={`${item.type}-${item.event || ""}-${item.season || ""}-${item.sourceId || ""}`}>
        <SectionTitle eyebrow={item.label} title={item.event || item.label} note={note} />
        <KeyValues rows={MEASUREMENT_FIELD_LABELS.filter(([field]) => field in (item.values || {})).map(([field, label]) => [label, measurementValueLabel(field, item.values[field])])} empty="No measurements recorded for this event." />
      </div>;
    })}
    {!has("COMBINE") ? <Empty>No NFL Combine results have been published for this prospect.</Empty> : null}
    {!has("PRO_DAY") ? <Empty>No pro day results have been published for this prospect.</Empty> : null}
  </>;
}
function KeyValues({ rows, empty = "Scouting information is not available yet." }) {
  const usable = rows.filter(([, value]) => {
    if (value === null || value === undefined) return false;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value !== "string") return false;

    const text = value.trim();

    return Boolean(text) &&
      !/^(pending|unavailable|not yet graded|not evaluated|not established|not yet established|school pending|model n\/a|n\/a|[-—]+)$/i.test(text);
  });
  return usable.length ? <dl className="dpi-kv">{usable.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl> : <Empty>{empty}</Empty>;
}
function TraitRows({ values, scale, empty = "Trait grades are not available yet." }) {
  // Booleans and metadata (e.g. numericalScoresAuthorized: false) are never grades.
  const rows = Object.entries(values || {}).filter(([, value]) => typeof value !== "boolean" && numberValue(value) !== null).slice(0, 12);
  if (!rows.length) return <Empty>{empty}</Empty>;
  const scaleVerified = scale === "0-100" || scale === 100 || scale === "percent";
  return <div className="dpi-traits dpi-traits--visual">
    <div className="dpi-traits-context">{scaleVerified ? "Grades · 0–100 scale" : "Scores as recorded · scale not confirmed"}</div>
    {rows.map(([key, value]) => {
      const score = numberValue(value);
      const canMeter = scaleVerified && score >= 0 && score <= 100;
      return <div className="dpi-trait dpi-trait--visual" key={key}>
        <div className="dpi-trait-line"><span>{labelize(key)}</span><strong>{displayScore(value)}{canMeter ? <small> / 100</small> : null}</strong></div>
        {canMeter ? <div className="dpi-trait-track" role="meter" aria-label={`${labelize(key)} grade`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}><i style={{ width: `${score}%` }} /></div> : <div className="dpi-trait-unscaled">Scale not confirmed</div>}
      </div>;
    })}
  </div>;
}
function Chips({ items, empty }) {
  const values = asArray(items).filter(Boolean).slice(0, 10);
  return values.length ? <div className="dpi-chip-list">{values.map((item, index) => <span className="dpi-chip" key={`${item}-${index}`}>{String(item)}</span>)}</div> : <Empty>{empty}</Empty>;
}
// Readable publisher names instead of internal source registry ids (ESPN_COM, ...).
const PUBLISHER_NAMES = { ESPN_COM: "ESPN", BLEACHER_REPORT: "Bleacher Report", OURLADS_COM: "Ourlads", NFL_MEDIA: "NFL.com", NFL_COM: "NFL.com", SCOUTINGGRADE_COM: "Scouting Grade", WIKIPEDIA_ORG: "Wikipedia", EN_WIKIPEDIA_ORG: "Wikipedia", SPORTS_YAHOO_COM: "Yahoo Sports", YAHOO_COM: "Yahoo Sports", DRAFTSCOUT_COM: "DraftScout", PROFOOTBALLNETWORK_COM: "Pro Football Network", ON3_COM: "On3", _247SPORTS_COM: "247Sports", CBSSPORTS_COM: "CBS Sports", THEATHLETIC_COM: "The Athletic", COLLEGEFOOTBALLDATA: "CollegeFootballData", COLLEGEFOOTBALLDATA_COM: "CollegeFootballData", API_COLLEGEFOOTBALLDATA_COM: "CollegeFootballData", SPORTS_REFERENCE_COM: "Sports Reference" };
function readablePublisher(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (PUBLISHER_NAMES[text.toUpperCase()]) return PUBLISHER_NAMES[text.toUpperCase()];
  // Unknown registry ids show their domain; "official" is not assumed (e.g. thetwodeep.com is not a school site).
  if (/^[A-Z0-9_]+_(COM|ORG|NET|EDU)$/.test(text)) return text.toLowerCase().replace(/_(com|org|net|edu)$/, ".$1").replace(/_/g, ".");
  if (/^[A-Z0-9_]+$/.test(text)) return text.split("_").map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(" ");
  return text;
}
const readableDate = (value) => {
  if (!value || value === "None") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const SCOUTING_PUBLISHERS = new Set(["SCOUTINGGRADE_COM", "BLEACHER_REPORT", "NFL_MEDIA", "NFL_COM", "DRAFTSCOUT_COM", "PROFOOTBALLNETWORK_COM", "THEATHLETIC_COM", "CBSSPORTS_COM"]);
const STATISTICAL_PUBLISHERS = new Set(["COLLEGEFOOTBALLDATA", "SPORTS_REFERENCE_COM", "PFF_COM"]);
function sourceKind(item) {
  const publisher = String(item?.publisher || item?.label || "").toUpperCase();
  if (STATISTICAL_PUBLISHERS.has(publisher)) return "statistical";
  if (SCOUTING_PUBLISHERS.has(publisher)) return "scouting";
  if (/draft|big-board|scouting|prospect-rank/i.test(String(item?.url || ""))) return "scouting";
  return "biographical";
}
function Sources({ items }) {
  const sources = asArray(items).filter(item=>{
    try {
      const url=new URL(item?.url);
      return url.protocol==="https:"||url.protocol==="http:";
    } catch { return false; }
  }).slice(0,10);
  return sources.length ? <ul className="dpi-bullets dpi-source-list">{sources.map((item) => <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{sourceLabel(item)}</a><small>{[readablePublisher(item.publisher) === sourceLabel(item) ? null : readablePublisher(item.publisher), item.analyst, readableDate(item.date)].filter(Boolean).join(" · ")}</small></li>)}</ul> : <Empty>No sources are available for this section.</Empty>;
}

// BETA-13 N: the approved compact table shows six statistics; every available statistic stays one tap away.
const COMPACT_SEASON_COLUMNS = 6;
function SeasonHistory({ presentation }) {
  const [expanded, setExpanded] = useState(false);
  const all = [...new Set(presentation.seasons.flatMap((season) => Object.keys(season.statistics || {})))];
  const metrics = expanded ? all : all.slice(0, COMPACT_SEASON_COLUMNS);
  const hidden = all.length - COMPACT_SEASON_COLUMNS;
  return <section className="p29-dossier-section"><h3>Season history</h3><div className={`p35-production-table-wrap${expanded ? " is-expanded" : ""}`}><table className="p35-production-table"><thead><tr><th>Season</th><th>School</th>{metrics.map((metric) => <th key={metric}><abbr title={PRODUCTION_STAT_DEFINITIONS[metric] || labelize(metric)}>{PRODUCTION_STAT_LABELS[metric] || labelize(metric)}</abbr></th>)}</tr></thead><tbody>{presentation.seasons.map((season, index) => <tr key={`${season.season}-${season.school}-${index}`}><td>{season.season || "—"}</td><td title={season.school || ""}>{season.school || "—"}</td>{metrics.map((metric) => <td key={metric}>{numberValue(season.statistics?.[metric]) === null ? "—" : Number(season.statistics[metric]).toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>)}</tr>)}</tbody></table></div>{hidden > 0 ? <button type="button" className="p35-production-expand" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? "Show key statistics" : `Show all ${all.length} statistics`}</button> : null}</section>;
}

function FactDeliveryNotice({ delivery, hasProduction }) {
  if (!delivery) return null;
  if (delivery.status === "LOADING") return <p className="p35-fact-delivery" role="status">Loading college statistics…</p>;
  if (delivery.status === "AVAILABLE") return <p className="p35-fact-delivery">{delivery.attribution || "Data provided by CollegeFootballData.com"}{delivery.freshness?.observedThrough ? ` · Statistics as of ${new Date(delivery.freshness.observedThrough).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}</p>;
  if (delivery.status === "UNAVAILABLE") return hasProduction ? null : <p className="p35-fact-delivery">No additional college statistics are available for this prospect.</p>;
  if (delivery.status === "LIMITED") return <p className="p35-fact-delivery" role="status">College statistics are paused for this account after many profiles in a short time. Try again later.</p>;
  return <p className="p35-fact-delivery" role="status">College statistics could not be loaded. <button type="button" className="p35-fact-delivery-retry" onClick={delivery.retry}>Try again</button></p>;
}

export default function DraftProspectIntelligenceWorkspace({ player, intelligence, decisionContext, marketRank, marketProfile, queued = false, onToggleQueue, onClose, onPrevious, onNext, hasPrevious = false, hasNext = false }) {
  const [activeTab, setActiveTab] = useState("overview");
  const shellRef = useRef(null);
  const stickyRef = useRef(null);

  useEffect(() => {
    const shell = shellRef.current;
    const sticky = stickyRef.current;
    if (!shell || !sticky) return undefined;

    const handleStickyWheel = (event) => {
      if (!event.deltaY) return;
      const maxScrollTop = Math.max(0, shell.scrollHeight - shell.clientHeight);
      if (maxScrollTop <= 0) return;

      const nextScrollTop = Math.max(0, Math.min(maxScrollTop, shell.scrollTop + event.deltaY));
      if (nextScrollTop === shell.scrollTop) return;

      event.preventDefault();
      event.stopPropagation();
      shell.scrollTop = nextScrollTop;
    };

    sticky.addEventListener("wheel", handleStickyWheel, { passive: false });
    return () => sticky.removeEventListener("wheel", handleStickyWheel);
  }, []);

  // BETA-13: CFBD-derived facts arrive per prospect from the authenticated API in the public build.
  const factRef = useMemo(() => { const resolution = resolveApplicationProspectResolution(player); return resolution?.status === "RESOLVED" ? resolution.prospect?.applicationProspectRef || null : null; }, [player]);
  const factDelivery = useDeliveredProspectFacts(factRef);
  const deliveredFacts = factDelivery?.status === "AVAILABLE" ? factDelivery.record : null;
  const model = useMemo(() => {
    const sports = intelligence || {};
    const unified = resolveUnifiedProspectIntelligence(player, { deliveredFacts, sports, teamContext: { ...(decisionContext?.teamIntelligence || { needs: decisionContext?.needs, identity: { offensiveScheme: decisionContext?.offense, defensiveScheme: decisionContext?.defense, teamBuildingStyle: decisionContext?.teamBuildingStyle } }), name: decisionContext?.teamName || decisionContext?.teamIntelligence?.name || null }, recommendation: decisionContext?.recommendation || null, market: { rank: numberValue(marketRank), best: numberValue(marketProfile?.marketRange?.best), worst: numberValue(marketProfile?.marketRange?.worst) } });
    // P29: Resolve one canonical research identity.
    // Never select an ambiguous name-only match.

    const researchProfiles =
      operationalResearch?.prospectEvidenceProfiles || [];

    const refs = playerReferences(player);

    const explicitMatches = researchProfiles.filter(
      profile => refs.includes(profile.playerRef)
    );

    const normalizeIdentity = value =>
      normalizedName(value).replace(/\s+/g, "");

    const playerName = normalizeIdentity(
      player?.name || player?.displayName
    );

    const playerSchool = normalizeIdentity(
      player?.school || player?.college || player?.program
    );

    const playerPosition = normalizeIdentity(player?.position);

    const qualifiedMatches =
      playerName && playerSchool && playerPosition
        ? researchProfiles.filter(profile =>
            normalizeIdentity(profile.displayName) === playerName &&
            normalizeIdentity(profile.program) === playerSchool &&
            normalizeIdentity(profile.position) === playerPosition
          )
        : [];

    const hasExplicitApplicationRef = refs.some(
      ref => String(ref).startsWith("app-prospect:")
    );

    const resolvedResearchProfile =
      explicitMatches.length === 1
        ? explicitMatches[0]
        : explicitMatches.length === 0 &&
          !hasExplicitApplicationRef &&
          qualifiedMatches.length === 1
          ? qualifiedMatches[0]
          : null;

    const resolvedResearchRef =
      resolvedResearchProfile?.playerRef || null;

    const matchesIdentity = recordRef =>
      Boolean(resolvedResearchRef) &&
      recordRef === resolvedResearchRef;
    const operationalProfile = (operationalResearch?.prospectEvidenceProfiles || []).find((profile) =>
      matchesIdentity(profile.playerRef, profile.displayName)
    ) || null;
    const operationalEvaluation=(evaluationIntelligence?.results||[]).find(result=>matchesIdentity(result.playerRef))||null;
    const productionProfile=(productionIntelligence?.profiles||[]).find(result=>matchesIdentity(result.playerRef,result.displayName))||null;
    const externalRecords=P27_EXTERNAL_EVIDENCE_RECORDS_20261123.filter(record=>matchesIdentity(record.repositoryContext?.playerRef,record.repositoryContext?.displayName||EXTERNAL_DISPLAY_NAME_BY_PLAYER_REF.get(record.repositoryContext?.playerRef)));
    const officialRecord=externalRecords.find(record=>record.repositoryContext?.category==="OFFICIAL_PROFILE")||null;
    const scoutingRecords=externalRecords.filter(record=>record.repositoryContext?.category==="SCOUTING");
    const official=officialRecord?.repositoryContext||{};
    const bio = {...(operationalProfile ? { playerName: operationalProfile.displayName, position: operationalProfile.position, school: operationalProfile.program } : {}),...(sports?.profile?.bio||{}),...(officialRecord?{playerName:official.displayName,position:official.position,school:official.program,height:official.height,weight:official.weight,classYear:official.classYear}: {}),...(unified.biography||{})};
    const evaluationSummary = sports?.intelligence?.evaluation || sports?.evaluation || {};
    const evaluationRoot = evaluationSummary?.value?.data || evaluationSummary?.data || {};
    const evaluation = evaluationRoot?.evaluation || evaluationRoot || {};
    const development = sports?.developmentProjection || {};
    const status = sports?.sportsIntelligence || {};
    const canonical = sports?.canonicalProspectModelResult || {};
    const displayPlayer = {
      ...(player || {}),
      name: firstDefined(bio.playerName, bio.name, development?.subject?.name, player?.name, "Selected prospect"),
      position: firstDefined(bio.position, development?.subject?.position, player?.position, "--"),
      school: firstDefined(bio.school, development?.subject?.school, player?.school, player?.college, "School pending"),
    };
    const unavailable = status.canonicalProspectConnected && !status.canonicalProspectAvailable;
    const gradeAuthorized = unified.evaluation?.overallGradeAuthorized === true;
    const grade = gradeAuthorized ? firstDefined(numberValue(unified.evaluation?.overallGrade), "--") : "--";
    const tier = firstDefined(evaluation.tier, unavailable ? "Not yet graded" : "Pending");
    const projection = firstDefined(evaluation.draftProjection, evaluation.projection, unavailable ? "Not yet graded" : "Pending");
    const confidenceRaw = gradeAuthorized ? numberValue(evaluationSummary.confidence) : null;
    const confidence = confidenceRaw === null ? "Pending" : `${Math.round(normalizePercent(confidenceRaw))}%`;

    return {
      sports, status, displayPlayer, evaluation, evaluationSummary, grade, gradeAuthorized, tier, projection, confidence, confidencePercent: confidenceRaw === null ? null : normalizePercent(confidenceRaw),
      readiness: status.canonicalProspectConnected ? (status.canonicalProspectAvailable ? status.canonicalProspectReadiness || "Connected" : "Model pending") : (status.footballIntelligenceAvailable ? "FIE connected" : "Limited scouting data"),
      traits: nonEmptyEvidence(unified.traits) || nonEmptyEvidence(sports?.intelligence?.traits?.value?.data) || nonEmptyEvidence(sports?.traits?.value?.data) || nonEmptyEvidence(sports?.traits) || nonEmptyEvidence(evaluation?.traits) || Object.fromEntries(Object.entries(operationalEvaluation?.components||{}).filter(([,value])=>value?.available===true && value?.liveConsumerAuthorized===true).map(([key,value])=>[key,value.score])),
      traitScale: firstDefined(sports?.intelligence?.traits?.scale, sports?.intelligence?.traits?.value?.scale, sports?.traits?.scale, evaluation?.traitScale, operationalEvaluation?"0-100":null),
      scouting: nonEmptyEvidence(unified.scouting) || nonEmptyEvidence(sports?.intelligence?.scouting?.value?.data) || nonEmptyEvidence(sports?.scouting?.value?.data) || nonEmptyEvidence(sports?.scouting) || nonEmptyEvidence(evaluation?.scouting) || {},
      applicationProspectRef: unified.identity?.applicationProspectRef || player?.applicationProspectRef || null,
      photoUrl: unified.biography?.photoUrl || unified.biography?.photo_url || null,
      athletic: unified.athletics || {},
      football: unified.footballIQ || {},
      scheme: unified.teamFit?.roleAndScheme || {},
      schemeFit: unified.teamFit?.schemeFit || null,
      lbhtEvaluation: unified.lbhtEvaluation?.available ? unified.lbhtEvaluation : null,
      factSnapshot: unified.factSnapshot || null,
      teamFit: unified.teamFit,
      supportingScouting: {
        strengths: mergeScoutingText(
          operationalEvaluation?.qualitative?.strengths,
          ...scoutingRecords.map(
            record => record.repositoryContext?.strengths
          )
        ),
        concerns: mergeScoutingText(
          operationalEvaluation?.qualitative?.weaknesses,
          ...scoutingRecords.map(
            record => record.repositoryContext?.weaknesses
          ),
          ...scoutingRecords.map(
            record => record.repositoryContext?.concerns
          )
        ),
        development: mergeScoutingText(
          operationalEvaluation?.qualitative?.developmentalObservations,
          ...scoutingRecords.map(
            record => record.repositoryContext?.development
          )
        )
      },
      production: unified.production || productionProfile,
      careerRecord: unified.careerRecord || null,
      biography: bio,
      productionFacts: official.productionFacts||[],
      athleticFacts: official.athleticFacts||[],
      sources: [
        ...externalRecords.map(record=>({url:record.sourceReference,title:record.repositoryContext?.title||record.repositoryContext?.headline,label:record.publisherId,publisher:record.publisherId,analyst:record.repositoryContext?.analyst,date:record.publishedAt||record.observedAt||record.acquiredAt})),
        ...(operationalProfile?.sources||[]).map(source=>({url:source.url,label:source.publisherId||source.publisherGroup,publisher:source.publisherId||source.publisherGroup,date:null})),
        ...(unified.provenance?.sources||[]),
      ].filter((source,index,all)=>all.findIndex(candidate=>candidate.url===source.url)===index),
    };
  }, [player, intelligence, decisionContext, marketRank, marketProfile, deliveredFacts]);

  const recommendation = decisionContext?.recommendation || null;
  const teamFit = numberValue(recommendation?.components?.teamFitScore)===null?"Not yet graded":displayScore(recommendation.components.teamFitScore);
  const strengths = mergeScoutingText(
    model.scouting?.strengths,
    model.evaluation?.strengths,
    model.supportingScouting?.strengths,
    model.scheme?.strengths
  );

  const concerns = mergeScoutingText(
    model.scouting?.weaknesses,
    model.scouting?.concerns,
    model.evaluation?.weaknesses,
    model.supportingScouting?.concerns,
    model.scheme?.concerns
  );

  const development = mergeScoutingText(
    model.scouting?.developmentAreas,
    model.scouting?.development,
    model.evaluation?.developmentAreas,
    model.supportingScouting?.development
  );
  const overviewSummary = firstDefined(model.evaluation?.summary, model.evaluation?.scoutingSummary, model.scouting?.summary, model.sports?.developmentProjection?.summary);

  const renderOverview = () => (
    <div className="p29-dossier-view">
      {[
        model.biography?.classYear,
        model.biography?.height,
        model.biography?.heightInches,
        model.biography?.weight,
        model.biography?.weightPounds
      ].some(value =>
        value !== null &&
        value !== undefined &&
        value !== ""
      ) ? (
        <section className="p29-dossier-section">
          <h3>Prospect Profile</h3>
          <KeyValues rows={[
            ["Class", model.biography?.classYear],
            ["Height", firstDefined(
              inchesLabel(model.biography?.heightInches),
              model.biography?.height
            )],
            ["Weight", firstDefined(
              model.biography?.weightPounds
                ? `${model.biography.weightPounds} lb`
                : null,
              /^d+$/.test(String(model.biography?.weight || "")) ? `${model.biography.weight} lb` : model.biography?.weight
            )]
          ]}/>
        </section>
      ) : null}

      {lbhtSection}

      {!lbht && overviewSummary ? (
        <section className="p29-dossier-section">
          <h3>Scouting Snapshot</h3>
          <p className="p29-scouting-copy">{overviewSummary}</p>
        </section>
      ) : null}

      {!lbht && asArray(strengths).length > 0 ? (
        <section className="p29-dossier-section p29-strength-section">
          <h3>Key Strengths</h3>
          <Bullets items={asArray(strengths).slice(0,3)}/>
          <button
            type="button"
            className="p29-report-link"
            onClick={() => setActiveTab("scouting")}
          >
            View full scouting report
          </button>
        </section>
      ) : null}

      {outlookRows.some(([, value]) => value) ? (
        <section className="p29-dossier-section">
          <h3>Draft Outlook</h3>
          {outlookBody}
        </section>
      ) : null}

      {scoutingReferences}
      {model.sources.some(item => sourceKind(item) === "biographical") ? (
        <details className="p29-dossier-references">
          <summary>Player information sources</summary>
          <Sources items={model.sources.filter(item => sourceKind(item) === "biographical")}/>
        </details>
      ) : null}
    </div>
  );


  // Only authorized numeric trait scores; evidence metadata on model.traits is not a grade.
  const traitValues = Object.fromEntries(Object.entries(model.traits?.scores || model.traits?.traitScores || model.traits || {}).filter(([, value]) => typeof value === "number" && Number.isFinite(value)));
  const traits = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Player Evaluation" title="Trait Board" note="Position-specific scouting grades." /><TraitRows values={traitValues} scale={model.traitScale} /></section><section className="dpi-section"><SectionTitle eyebrow="Coverage" title="Evaluation Status" /><KeyValues rows={[["Evaluation", displayEvaluationStatus(model.readiness)], ["Position", model.displayPlayer.position], ["Confidence", model.confidence]]} /></section></div>;
  const productionPresentation = model.production?.presentation || null;
  const productionSeasons = asArray(productionPresentation?.seasons).length
    ? asArray(productionPresentation.seasons)
    : asArray(model.production?.seasons).length ? asArray(model.production.seasons) : model.production ? [model.production] : [];
  const productionRows = productionSeasons.flatMap(factualProductionRows);

  const productionSources = [
    ...new Set(
      productionSeasons.flatMap(season => asArray(season?.sourceRefs))
        .filter(value => typeof value === "string")
    )
  ].map(url => ({ url }));

  const production = (
    <div className="p29-dossier-view p35-production">
      {productionPresentation?.hasRelevantProduction ? <section className="p29-dossier-section p35-production-summary"><SectionTitle eyebrow={`${productionPresentation.position} production`} title={`${productionPresentation.latestSeason?.season || "Latest"} · ${productionPresentation.latestSeason?.school || "School unavailable"}`} note=""/><div className="p29-dossier-metrics">{productionPresentation.headline.map(item=><Metric key={item.metric} label={item.label} value={Number(item.value).toLocaleString("en-US",{maximumFractionDigits:2})}/>)}</div></section> : null}
      {productionPresentation?.hasRelevantProduction ? <SeasonHistory presentation={productionPresentation}/> : null}
      <FactDeliveryNotice delivery={factDelivery} hasProduction={Boolean(productionPresentation?.hasRelevantProduction)}/>
      {productionPresentation?.career && asArray(productionPresentation.seasons).length > 1 ? <section className="p29-dossier-section p35-production-summary"><SectionTitle eyebrow="Production totals" title={productionPresentation.career.coverageStatus==="COMPLETE"?"Career totals":"Totals for seasons shown"} note={productionPresentation.career.coverageStatus==="COMPLETE"?"Complete verified career record.":"Totals reflect the verified seasons shown."}/><div className="p29-dossier-metrics">{Object.entries(productionPresentation.career.statistics||{}).filter(([,value])=>numberValue(value)!==null).slice(0,8).map(([metric,value])=><Metric key={metric} label={PRODUCTION_METRIC_LABELS[metric]||labelize(metric)} value={Number(value).toLocaleString("en-US",{maximumFractionDigits:1})}/>)}</div></section> : null}
      {model.careerRecord && (asArray(model.careerRecord.seasons).length || model.careerRecord.careerTotals || asArray(model.careerRecord.honors).length) ? <section className="p29-dossier-section"><h3>College career</h3>{model.careerRecord.careerTotals ? <KeyValues rows={[["Career games", model.careerRecord.careerTotals.games], ["Career starts", model.careerRecord.careerTotals.starts]]}/> : null}{asArray(model.careerRecord.seasons).length ? <KeyValues rows={model.careerRecord.seasons.map((row) => [String(row.season), row.note || [row.games !== undefined && row.games !== null ? `${row.games} games` : null, row.starts !== undefined && row.starts !== null ? `${row.starts} starts` : null, row.position || null].filter(Boolean).join(" · ")])}/> : null}{asArray(model.careerRecord.honors).length ? <Bullets items={model.careerRecord.honors.map((item) => `${item.season}: ${item.text}`)}/> : null}</section> : null}
      {productionPresentation?.awards?.length ? <section className="p29-dossier-section"><h3>Awards & honors</h3><Bullets items={productionPresentation.awards}/></section> : null}

      {asArray(model.productionFacts).length > 0 ? (
        <section className="p29-dossier-section">
          <h3>Production Notes</h3>
          <Bullets items={model.productionFacts}/>
        </section>
      ) : null}

      {!productionPresentation?.hasRelevantProduction &&
        !asArray(model.productionFacts).length && !model.careerRecord ? (
          <p className="p29-dossier-empty">
            Position-relevant college production is not available yet.
          </p>
      ) : null}
      {model.careerRecord?.url ? <details className="p29-dossier-references"><summary>Career record source</summary><Sources items={[{ url: model.careerRecord.url, label: "Official team biography" }]}/></details> : null}
      {productionSources.length > 0 ? <details className="p29-dossier-references"><summary>Statistical sources</summary><Sources items={productionSources}/></details> : null}
    </div>
  );


  const evaluationNeeds=footballFacingEvaluationNeeds(model.scouting?.limitations);
  const roundOf = (pick) => numberValue(pick) === null ? null : Math.min(7, Math.max(1, Math.ceil(numberValue(pick) / 32)));
  const bestRound = roundOf(marketProfile?.marketRange?.best);
  const worstRound = roundOf(marketProfile?.marketRange?.worst);
  const projectedRound = bestRound && worstRound ? (bestRound === worstRound ? `Round ${bestRound}` : `Rounds ${bestRound}–${worstRound}`) : null;
  // Consensus round first; each publisher's own round projection stays separately named.
  const outlookRows = [
    ["Projected Round", projectedRound],
    ...asArray(model.scouting?.draftProjections).map((item) => [item.source, `Round ${item.round}`]),
  ];
  const outlookBody = <><KeyValues rows={outlookRows} />{evaluationNeeds.length ? <p className="dpi-body">Still to be confirmed on film: {evaluationNeeds.join(" and ")}.</p> : null}</>;
  const lbht = model.lbhtEvaluation;
  const lbhtSection = lbht ? <section className="p29-dossier-section p29-lbht-evaluation">
    <h3>LBHT Evaluation</h3>
    <p className="p29-scouting-copy">{lbht.outlook}</p>
    <KeyValues rows={[["Projected NFL role", lbht.nflRole], ["Readiness", lbht.readiness], ["Scheme fit", lbht.schemeCompatibility]]} />
    {asArray(lbht.strengths).length ? <><h4>Most valuable strengths</h4><Bullets items={lbht.strengths} /></> : null}
    {asArray(lbht.concerns).length ? <><h4>Primary development areas</h4><Bullets items={lbht.concerns} /></> : null}
    {asArray(lbht.draftConsiderations).length ? <><h4>Draft considerations</h4><Bullets items={lbht.draftConsiderations} /></> : null}
    <button type="button" className="p29-report-link" onClick={() => setActiveTab("scouting")}>View full scouting report</button>
  </section> : model.factSnapshot ? <section className="p29-dossier-section p29-lbht-evaluation p29-prospect-snapshot">
    <h3>Prospect Snapshot</h3>
    <p className="p29-scouting-copy">{model.factSnapshot.bottomLine}</p>
    <Bullets items={model.factSnapshot.facts} />
    <p className="p29-snapshot-note">{model.factSnapshot.disclosure}</p>
  </section> : null;
  // Attribution, method and evaluation limits live in one expandable references section.
  const methodNotes = [model.scouting?.basis?.note, lbht?.disclosure, model.schemeFit?.available ? "Scheme and team fit are based on the scouting traits in this report, not on film study of this team's scheme." : null].filter(Boolean);
  const scoutingSourceItems = model.sources.filter(item => sourceKind(item) === "scouting");
  const scoutingReferences = scoutingSourceItems.length || methodNotes.length ? <details className="p29-dossier-references"><summary>Scouting references</summary>{scoutingSourceItems.length ? <Sources items={scoutingSourceItems}/> : null}{methodNotes.map((note) => <p key={note} className="p29-dossier-empty p29-report-basis">{note}</p>)}</details> : null;

  const scouting = (
    <div className="p29-dossier-view">
      <ContributorScoutingReports applicationProspectRef={model.applicationProspectRef}/>
      <ProspectNews applicationProspectRef={model.applicationProspectRef}/>
      {overviewSummary ? (
        <section className="p29-dossier-section">
          <h3>Scouting Report</h3>
          <p className="p29-scouting-copy">{overviewSummary}</p>
        </section>
      ) : null}

      {asArray(strengths).length > 0 ? (
        <section className="p29-dossier-section p29-strength-section">
          <h3>Strengths</h3>
          <Bullets items={strengths}/>
        </section>
      ) : null}

      {asArray(concerns).length > 0 ? (
        <section className="p29-dossier-section p29-concern-section">
          <h3>Areas for Improvement</h3>
          <Bullets items={concerns}/>
        </section>
      ) : null}

      {asArray(development).length > 0 ? (
        <section className="p29-dossier-section">
          <h3>Development Outlook</h3>
          <Bullets items={development}/>
        </section>
      ) : null}

      {traitValues && Object.keys(traitValues).length > 0 ? (
        <section className="p29-dossier-section">
          <h3>Position-Specific Traits</h3>
          <TraitRows values={traitValues} scale={model.traitScale}/>
        </section>
      ) : null}

      {!overviewSummary &&
        !asArray(strengths).length &&
        !asArray(concerns).length &&
        !asArray(development).length &&
        !Object.keys(traitValues || {}).length ? (
          <p className="p29-dossier-empty">
            A scouting report is not available yet.
          </p>
      ) : null}

      {scoutingReferences}
      {model.sources.some(item => sourceKind(item) === "biographical") ? (
        <details className="p29-dossier-references">
          <summary>Player information sources</summary>
          <Sources items={model.sources.filter(item => sourceKind(item) === "biographical")}/>
        </details>
      ) : null}
    </div>
  );


  const athleticScores = model.athletic?.scores || model.athletic?.athleticScores || {};
  const measurementSet = model.athletic?.testing || model.athletic?.measurements || {};
  const measurements = measurementSet.current || measurementSet;
  const athletic = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Athletic Evaluation" title="Athletic Profile" /><TraitRows values={athleticScores} empty="Athletic trait grades are not available yet." /></section><section className="dpi-section"><SectionTitle eyebrow="Player Profile" title="Measurables & Testing" />
{asArray(measurementSet.events).length ? <MeasurementEvents events={measurementSet.events} /> : <KeyValues rows={[
  ["Height",firstDefined(model.biography?.height,inchesLabel(model.biography?.heightInches))],
  ["Weight",firstDefined(model.biography?.weight,model.biography?.weightPounds?`${model.biography.weightPounds} lb`:null)],
  ...Object.entries(measurements).filter(([k,v]) => !["heightInches","weightPounds","sourceId","sourceClassification","observedAt","event"].includes(k) && (typeof v === "string" || typeof v === "number")).slice(0,12).map(([k,v])=>[labelize(k),v]),
  ["Measurement source", measurements.sourceClassification ? readableSourceClassification(measurements.sourceClassification) : null],
  [measurements.event ? "Measurement event" : "Retrieved", measurements.event || (measurements.observedAt ? new Date(measurements.observedAt).toLocaleDateString() : null)]
]} empty="Measurements and testing results are not available yet." />}
{asArray(model.athleticFacts).length ? <Bullets items={model.athleticFacts} /> : null}</section><section className="dpi-section"><SectionTitle eyebrow="Projection" title="Athletic Translation" />{model.athletic?.notes || model.athletic?.summary ? <p className="dpi-body">{model.athletic.notes || model.athletic.summary}</p> : <Empty>Athletic projection is not available yet.</Empty>}</section></div>;

  const footballScores = { ...(model.football?.scores || {}), ...(model.football?.mentalProcessing || {}) };
  const footballObservations = asArray(model.football?.observations);
  const hasScores = (values) => Object.values(values || {}).some((value) => numberValue(value) !== null);
  const footballNotes = model.football?.notes || model.football?.summary || null;
  const footballHasContent = footballObservations.length || hasScores(footballScores) || hasScores(model.football?.footballCharacter) || footballNotes;
  const iqStrengths = footballObservations.filter((item) => item.polarity === "strength").map((item) => item.assessment);
  const iqImprove = footballObservations.filter((item) => item.polarity !== "strength").map((item) => item.assessment);
  const football = <div className="dpi-view">{iqStrengths.length ? <section className="dpi-section"><SectionTitle title="Football IQ Strengths" /><Bullets items={iqStrengths} /></section> : null}{iqImprove.length ? <section className="dpi-section"><SectionTitle title="Football IQ: Areas for Improvement" /><Bullets items={iqImprove} /></section> : null}{hasScores(footballScores) ? <section className="dpi-section"><SectionTitle eyebrow="Processing" title="Football IQ Profile" /><TraitRows values={footballScores} /></section> : null}{hasScores(model.football?.footballCharacter) ? <section className="dpi-section"><SectionTitle eyebrow="Character" title="Football Character" /><TraitRows values={model.football.footballCharacter} /></section> : null}{footballNotes ? <section className="dpi-section"><SectionTitle title="Scouting Notes" /><p className="dpi-body">{footballNotes}</p></section> : null}{footballHasContent ? null : <section className="dpi-section"><SectionTitle title="Football IQ" /><Empty>Football IQ observations (reading defenses, instincts, decision-making) are not available yet for this prospect.</Empty></section>}{footballObservations.length ? scoutingReferences : null}</div>;

  const roleFits = firstDefined(model.scheme?.roleFits, [...asArray(model.scheme?.offensiveSchemes), ...asArray(model.scheme?.defensiveSchemes)]);
  const fit = model.schemeFit;
  const fitTeam = fit?.team || null;
  const COMPATIBILITY_LABELS = { GOOD: "Good scheme fit", MIXED: "Fit with reservations", CONCERN: "Scheme concerns", NEUTRAL: "No clear scheme advantage" };
  const fitChips = [...asArray(fit?.bestFits).map((item) => item.label.charAt(0).toUpperCase() + item.label.slice(1)), ...asArray(roleFits)];
  const scheme = <div className="dpi-view">
    {fit?.role || asArray(fit?.usage).length ? <section className="dpi-section"><SectionTitle title="Role & Usage" />{fit.role ? <p className="dpi-body"><strong>{fit.role}</strong></p> : null}{asArray(fit.usage).length ? <Bullets items={fit.usage} /> : null}{model.lbhtEvaluation?.readiness ? <KeyValues rows={[["Early-career role", model.lbhtEvaluation.readiness]]} /> : null}</section> : null}
    <section className="dpi-section"><SectionTitle title="Best Scheme Fits" /><Chips items={fitChips} empty="Scheme fit has not been evaluated yet." /></section>
    {asArray(fit?.strengths).length || asArray(fit?.limitations).length || asArray(model.scheme?.strengths).length || asArray(model.scheme?.concerns).length ? <div className="dpi-split-sections"><section className="dpi-section"><SectionTitle title="Scheme Strengths" /><Bullets items={[...asArray(fit?.strengths).map((item) => item.text), ...asArray(model.scheme?.strengths)]} empty="No scheme-specific strengths are documented yet." /></section><section className="dpi-section"><SectionTitle title="Potential Limitations" /><Bullets items={[...asArray(fit?.limitations).map((item) => item.text), ...asArray(model.scheme?.concerns)]} empty="The available reports do not point to a scheme limitation." /></section></div> : null}
    <section className="dpi-section"><SectionTitle title={`Fit with ${fitTeam?.name || decisionContext?.teamName || "the current team"}`} />{fitTeam && COMPATIBILITY_LABELS[fitTeam.compatibility] ? <p className="dpi-body"><strong>{COMPATIBILITY_LABELS[fitTeam.compatibility]}.</strong> {fitTeam.summary}</p> : fitTeam?.summary ? <p className="dpi-body">{fitTeam.summary}</p> : <Empty>A player-specific scheme evaluation is not available yet.</Empty>}{fitTeam?.needText ? <p className="dpi-body">{fitTeam.needText}</p> : null}{[model.scheme?.notes, model.scheme?.summary].find((text) => typeof text === "string" && text.trim() && !/not (currently |yet )?available|pending/i.test(text)) ? <p className="dpi-body">{[model.scheme.notes, model.scheme.summary].find((text) => typeof text === "string" && text.trim() && !/not (currently |yet )?available|pending/i.test(text))}</p> : null}</section>
  </div>;


  const sources = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="References" title="Research Sources" note="Scouting reports, player information and statistics are listed separately." /><Sources items={model.sources} /></section><section className="dpi-section"><SectionTitle eyebrow="Availability" title="Coverage" /><KeyValues rows={[["Scouting sources",model.sources.filter(item=>sourceKind(item)==="scouting").length],["Evaluation status",displayEvaluationStatus(model.readiness)],["Evaluation confidence",model.confidence],["Independent scouting groups",model.scouting?.sourceCount]]} /></section></div>;

  const overview = renderOverview();

  const teamFitView = (
    <div className="p29-dossier-view">
      <section className="p29-dossier-section">
        <h3>{decisionContext?.teamName || "Team"} Draft Context</h3>
        <KeyValues rows={[
          ["Top need", decisionContext?.topNeed],
          ["Need alignment", model.teamFit?.needAlignment],
          ["Current pick", decisionContext?.pickNumber],
          ["Round", decisionContext?.round],
          ["Offensive scheme", describeTeamSystem(decisionContext?.offense)],
          ["Defensive scheme", describeTeamSystem(decisionContext?.defense)]
        ]}/>
      </section>

      {numberValue(recommendation?.decisionScore) !== null ? (
        <section className="p29-dossier-section">
          <h3>Draft Recommendation</h3>
          <div className="p29-decision-value">
            {displayScore(recommendation.decisionScore)}
          </div>
          {recommendation?.summary || recommendation?.headline ? (
            <p className="p29-scouting-copy">
              {recommendation.summary || recommendation.headline}
            </p>
          ) : null}
          {asArray(recommendation?.reasons).length > 0 ? (
            <Bullets items={recommendation.reasons}/>
          ) : null}
        </section>
      ) : null}

      {scheme}
    </div>
  );

  const views = {
    overview,
    scouting,
    production,
    athletic,
    football,
    scheme: teamFitView
  };

  return <div ref={shellRef} className="dpi-shell dpi-shell--single-scroll dpi-dossier p29-structured-dossier">
    <div ref={stickyRef} className="dpi-sticky-stack">
      <header className="dpi-command dpi-dossier-command">
        <div className="dpi-command-top">
          <span className="dpi-kicker">Prospect Intelligence</span>
          {onToggleQueue ? <button type="button" className="dpi-queue-action" aria-pressed={queued} onClick={onToggleQueue}>{queued ? "Remove from Queue" : "Add to Queue"}</button> : null}
          <button type="button" className="dpi-close" onClick={onClose} aria-label="Close Prospect Intelligence and return to War Room" title="Close scouting report">×</button>
        </div>
        <div className="dpi-dossier-identity">
          <span className="dpi-position">{model.displayPlayer.position}</span>
          <div className="dpi-dossier-nameblock"><h2 className="dpi-player-name">{model.displayPlayer.name}</h2><p className="dpi-player-meta">{model.displayPlayer.school} </p></div>
          {model.photoUrl ? <img className="p34-prospect-photo" src={model.photoUrl} alt={`${model.displayPlayer.name} portrait`} loading="lazy"/> : resolveSchoolLogo(model.displayPlayer.school)
  ? <img className="p29-prospect-school-logo" src={resolveSchoolLogo(model.displayPlayer.school)} alt="" onError={event=>{event.currentTarget.hidden=true;}}/>
  : <span className="dpi-identity-spacer" aria-hidden="true" />}
          <nav className="p35-prospect-nav" aria-label="Prospect navigation"><button type="button" disabled={!hasPrevious} onClick={onPrevious}>Previous</button><button type="button" disabled={!hasNext} onClick={onNext}>Next</button></nav>
        </div>
        <div className="dpi-dossier-summary p29-dossier-metrics">
  {numberValue(marketRank) !== null &&
    numberValue(marketRank) > 0 ? (
      <Metric label="Overall Rank" value={`#${marketRank}`}/>
  ) : null}

  {numberValue(marketProfile?.marketRange?.best) !== null &&
    numberValue(marketProfile?.marketRange?.worst) !== null ? (
      <Metric
        label="Projected Pick Range"
        value={marketProfile.marketRange.best === marketProfile.marketRange.worst ? `${marketProfile.marketRange.best}` : `${marketProfile.marketRange.best}–${marketProfile.marketRange.worst}`}
      />
  ) : null}

  {numberValue(marketProfile?.independentGroupCount) !== null &&
    numberValue(marketProfile?.independentGroupCount) > 0 ? (
      <Metric
        label="Ranking Sources"
        value={marketProfile.independentGroupCount}
      />
  ) : null}
  {numberValue(model.grade) !== null ? (
    <Metric label="LBHT Grade" value={model.grade} accent/>
  ) : null}

  {numberValue(recommendation?.components?.teamFitScore) !== null ? (
    <Metric label="Team Fit" value={teamFit}/>
  ) : null}

  {numberValue(model.grade) !== null &&
    numberValue(model.confidencePercent) !== null ? (
      <Metric
        label="Confidence"
        value={model.confidence}
        percent={model.confidencePercent}
      />
  ) : null}

  {model.projection &&
    !/^(pending|unavailable|not yet graded|not evaluated|not established|n\/a|[-—]+)$/i.test(
      String(model.projection).trim()
    ) ? (
      <div className="dpi-projection-line">
        <span>Draft Projection</span>
        <strong>{model.projection}</strong>
      </div>
  ) : null}
</div>
      </header>
      <nav className="dpi-tabs dpi-dossier-tabs" aria-label="Prospect intelligence categories">{TABS.map(([id, label]) => <button type="button" key={id} className={`dpi-tab${activeTab === id ? " is-active" : ""}`} onClick={() => setActiveTab(id)}>{label}</button>)}</nav>
    </div>
    <main className="dpi-content dpi-dossier-content">{views[activeTab] || overview}</main>
  </div>;
}
