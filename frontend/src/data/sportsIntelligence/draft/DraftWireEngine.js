const CONTRACT_VERSION = "FIE-DRAFT-WIRE-2.1.0";
import { P27_EXTERNAL_DRAFT_WIRE_ITEMS_20261123 } from
  "../../footballIntelligence/prospectCatalog/P27ExternalEvidenceBatch20261123.js";
import P27_OPERATIONAL_DRAFT_WIRE_ITEMS from
  "../../footballIntelligence/prospectCatalog/generated/P27OperationalDraftWire.json" with { type: "json" };
import { P28_GATE_A_DRAFT_WIRE_ITEMS } from
  "../../footballIntelligence/market/P28GateADraftWire.js";
import { P28_CURRENT_FOOTBALL_NEWS } from
  "../../footballIntelligence/draftWire/P28CurrentFootballNews.js";

export const DRAFT_WIRE_ITEM_TYPES = Object.freeze({
  BREAKING: "breaking",
  DRAFT_ALERT: "draft-alert",
  LEAGUE_INTEL: "league-intel",
  PROSPECT: "prospect",
  TEAM: "team",
  RUMOR: "rumor",
  QUOTE: "quote",
  MEDICAL: "medical",
  EVENT: "event",
  LBHT_PROMO: "lbht-promo",
  SPONSOR: "sponsor",
});
export const DRAFT_WIRE_CATEGORY_COLORS=Object.freeze({DEFAULT:"#387E87",NFL:"#32669C",COLLEGE:"#287C60",PROSPECTS:"#DFBF83",SIMULATION:"#DFBF83",TRADE_ALERT:"#72D3CA",LBHT:"#7953A0",ADVERTISEMENT:"#B87948",BREAKING:"#B52136"});

const ALLOWED_TYPES = new Set(Object.values(DRAFT_WIRE_ITEM_TYPES));
const EXCLUDED_SOURCE_PATTERN = /(?:walterfootball|walter football|charlie campbell)/i;
export const DRAFT_WIRE_CATEGORIES = Object.freeze(["NFL", "COLLEGE", "PROSPECTS", "RUMORS", "SIMULATION", "LBHT", "ADVERTISEMENT"]);
export const DRAFT_WIRE_STATUSES = Object.freeze(["OFFICIALLY_CONFIRMED", "CREDIBLY_REPORTED", "RUMOR", "ANALYSIS_OPINION", "SIMULATED_DRAFT_EVENT", "PROMOTIONAL_CONTENT"]);

const TYPE_LABELS = Object.freeze({
  [DRAFT_WIRE_ITEM_TYPES.BREAKING]: "Breaking",
  [DRAFT_WIRE_ITEM_TYPES.DRAFT_ALERT]: "Draft Alert",
  [DRAFT_WIRE_ITEM_TYPES.LEAGUE_INTEL]: "League Intel",
  [DRAFT_WIRE_ITEM_TYPES.PROSPECT]: "Prospect Update",
  [DRAFT_WIRE_ITEM_TYPES.TEAM]: "Team Intel",
  [DRAFT_WIRE_ITEM_TYPES.RUMOR]: "Draft Rumor",
  [DRAFT_WIRE_ITEM_TYPES.QUOTE]: "Quote",
  [DRAFT_WIRE_ITEM_TYPES.MEDICAL]: "Medical",
  [DRAFT_WIRE_ITEM_TYPES.EVENT]: "Draft Event",
  [DRAFT_WIRE_ITEM_TYPES.LBHT_PROMO]: "LBHT",
  [DRAFT_WIRE_ITEM_TYPES.SPONSOR]: "Sponsor",
});

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeItem(item, index, sourceClassification) {
  const type = cleanText(item?.type).toLowerCase();
  if (!ALLOWED_TYPES.has(type)) return null;

  const headline = cleanText(item?.headline || item?.message);
  if (!headline) return null;

  const sourceIdentity = `${item?.publisher || ""} ${item?.attribution || ""} ${item?.href || ""} ${item?.originalPublisher || ""}`;
  if (EXCLUDED_SOURCE_PATTERN.test(sourceIdentity)) return null;
  const commercial = type === DRAFT_WIRE_ITEM_TYPES.LBHT_PROMO ||
    type === DRAFT_WIRE_ITEM_TYPES.SPONSOR;

  const commercialSource =
    sourceClassification === "LBHT_PROMOTION" ||
    sourceClassification === "COMMERCIAL_INVENTORY";

  if (commercial !== commercialSource) return null;

  const advertisement=type===DRAFT_WIRE_ITEM_TYPES.SPONSOR;
  const category = advertisement ? "ADVERTISEMENT" : commercial ? "LBHT" :
    sourceClassification === "DRAFT_INTELLIGENCE_RUNTIME" ? "SIMULATION" :
    cleanText(item?.category).toUpperCase() ||
    (type === DRAFT_WIRE_ITEM_TYPES.PROSPECT ? "PROSPECTS" :
    type === DRAFT_WIRE_ITEM_TYPES.RUMOR ? "RUMORS" : "NFL");

  const verificationStatus = commercial ? "PROMOTIONAL_CONTENT" :
    sourceClassification === "DRAFT_INTELLIGENCE_RUNTIME" ? "SIMULATED_DRAFT_EVENT" :
    cleanText(item?.verificationStatus).toUpperCase() ||
    (type === DRAFT_WIRE_ITEM_TYPES.RUMOR ? "RUMOR" : "CREDIBLY_REPORTED");

  if (!commercial && (
    category === "LBHT" ||
    verificationStatus === "PROMOTIONAL_CONTENT"
  )) return null;

  if (sourceClassification === "DRAFT_RELEVANT_EXTERNAL_FEED" &&
    (category === "SIMULATION" ||
    verificationStatus === "SIMULATED_DRAFT_EVENT")) return null;
  if (!DRAFT_WIRE_CATEGORIES.includes(category) || !DRAFT_WIRE_STATUSES.includes(verificationStatus)) return null;
  const now=Date.now(),starts=Date.parse(item?.startsAt||item?.start_date||""),ends=Date.parse(item?.endsAt||item?.end_date||"");
  if(advertisement&&(!(item?.advertisementAuthorized===true||item?.status==="PUBLISHED")||(Number.isFinite(starts)&&starts>now)||(Number.isFinite(ends)&&ends<=now)||item?.paused===true))return null;
  return {
    id: item?.id || `${sourceClassification}-${type}-${index}`,
    type,
    label: cleanText(item?.label) || TYPE_LABELS[type] || "Draft Wire",
    headline,
    detail: cleanText(item?.detail),
    attribution: cleanText(item?.attribution),
    publisher: cleanText(item?.publisher),
    publishedAt: cleanText(item?.publishedAt),
    acquiredAt: cleanText(item?.acquiredAt),
    href: /^https?:\/\/[^\s]+$/i.test(cleanText(item?.href)) ? cleanText(item?.href) : "",
    subjectRefs: Object.freeze(Array.isArray(item?.subjectRefs) ? [...item.subjectRefs] : []),
    reportingClassification: cleanText(item?.reportingClassification) ||
      (type === DRAFT_WIRE_ITEM_TYPES.RUMOR ? "RUMOR" : "REPORTING"),
    category,
    verificationStatus,
    entities: Object.freeze(Array.isArray(item?.entities) ? [...item.entities] : []),
    relevanceSummary: cleanText(item?.relevanceSummary || item?.detail),
    correctionOf: cleanText(item?.correctionOf),
    retractionOf: cleanText(item?.retractionOf),
    canonicalStoryId: cleanText(item?.canonicalStoryId),
    fieMutationAuthorized: !commercial && verificationStatus === "OFFICIALLY_CONFIRMED" && item?.fieMutationAuthorized === true,
    sourceClassification,
    priority: Number.isFinite(Number(item?.priority)) ? Number(item.priority) : 50,
    commercial: type === DRAFT_WIRE_ITEM_TYPES.LBHT_PROMO || type === DRAFT_WIRE_ITEM_TYPES.SPONSOR,
    advertisement,
    sponsorName: advertisement?cleanText(item?.sponsorName||item?.sponsor_name):"",
  };
}

function buildRuntimeItems({ draft, currentTeam, currentPick, cpuDecision, fieApplicationContext, queueCount = 0 }) {
  const items = [];
  const pick = currentPick?.draft_pick;
  const teamName = currentTeam?.name;

  if (teamName && pick?.pick_number) {
    items.push({
      id: `on-clock-${currentPick?.id || pick.pick_number}`,
      type: DRAFT_WIRE_ITEM_TYPES.TEAM,
      priority: 20,
      headline: `The ${teamName} are on the clock at Pick ${pick.pick_number}.`,
      detail: `Round ${pick.round || 1} · ${draft?.year || 2027} NFL Draft simulation`,
    });
  }

  if (cpuDecision?.available && cpuDecision?.recommendation?.name) {
    const recommendation = cpuDecision.recommendation;
    // The decision belongs to the team that just picked, not the team now on
    // the clock. Team nicknames are plural, so the possessive is "Chiefs'".
    const decisionTeam = cpuDecision.decisionTeamName || "";
    const possessive = decisionTeam ? `the ${decisionTeam}${/s$/i.test(decisionTeam) ? "'" : "'s"}` : "the last CPU team's";
    items.push({
      id: `decision-${currentPick?.id || recommendation.playerId || recommendation.name}`,
      type: DRAFT_WIRE_ITEM_TYPES.LEAGUE_INTEL,
      priority: 25,
      headline: `${recommendation.name} topped ${possessive} Draft Intelligence board.`,
      detail: Number.isFinite(recommendation.confidence)
        ? `${cpuDecision?.execution?.classification || "UNCLASSIFIED"} · Decision confidence ${recommendation.confidence}% · ${recommendation.position || "Prospect"}`
        : `${cpuDecision?.execution?.classification || "UNCLASSIFIED"} · ${recommendation.position || "Prospect"} · Draft Intelligence decision support`,
    });
  }

  const canonicalFIE = fieApplicationContext?.application?.fie?.teamIntelligence || null;
  if (canonicalFIE?.teamAbbreviation) {
    const evidencePercent = Number.isFinite(canonicalFIE.evidenceCompleteness)
      ? Math.round(canonicalFIE.evidenceCompleteness * 100)
      : null;
    const strength = canonicalFIE.overallStrength ?? "Model pending";
    items.push({
      id: `canonical-fie-${currentPick?.id || canonicalFIE.teamAbbreviation}`,
      type: DRAFT_WIRE_ITEM_TYPES.TEAM,
      priority: 30,
      label: "Canonical FIE",
      headline: `${canonicalFIE.teamAbbreviation} team intelligence: ${canonicalFIE.state || "UNAVAILABLE"}.`,
      detail: `Team strength ${strength} · Evidence ${evidencePercent === null ? "pending" : `${evidencePercent}%`} · ${canonicalFIE.summary || "Canonical team context available."}`,
      attribution: "LBHT Football Intelligence Engine",
    });
  }

  if (queueCount > 0) {
    items.push({
      id: `queue-${queueCount}`,
      type: DRAFT_WIRE_ITEM_TYPES.DRAFT_ALERT,
      priority: 60,
      headline: `${queueCount} ${queueCount === 1 ? "prospect is" : "prospects are"} currently prioritized in your Draft Queue.`,
    });
  }

  return items;
}

const DEFAULT_LBHT_PROMOS = Object.freeze([]);

/**
 * Draft Wire is a presentation output of Sports / Draft Intelligence.
 * It does not calculate football grades, team needs, rankings, trade values, or decisions.
 * External items must already be draft-relevant and are filtered to the governed item taxonomy.
 */
export function resolveDraftWireItems({
  draft,
  currentTeam,
  currentPick,
  cpuDecision,
  fieApplicationContext = null,
  queueCount = 0,
  externalItems = [...P28_CURRENT_FOOTBALL_NEWS, ...P28_GATE_A_DRAFT_WIRE_ITEMS, ...P27_EXTERNAL_DRAFT_WIRE_ITEMS_20261123, ...P27_OPERATIONAL_DRAFT_WIRE_ITEMS],
  asOf = new Date().toISOString(),
  maxExternalAgeDays = 30,
  commercialItems = [],
  myTeamRefs = [],
  includeLbhtPromos = true,
  feedFreshness = null,
} = {}) {
  const runtimeItems = buildRuntimeItems({ draft, currentTeam, currentPick, cpuDecision, fieApplicationContext, queueCount });
  const candidates = [
    ...runtimeItems.map((item) => ({ item, source: "DRAFT_INTELLIGENCE_RUNTIME" })),
    ...externalItems.map((item) => ({ item, source: "DRAFT_RELEVANT_EXTERNAL_FEED" })),
    ...(includeLbhtPromos ? DEFAULT_LBHT_PROMOS : []).map((item) => ({ item, source: "LBHT_PROMOTION" })),
    ...commercialItems.map((item) => ({ item, source: "COMMERCIAL_INVENTORY" })),
  ];

  const asOfTime = Date.parse(asOf);
  const effectiveAsOf = Number.isFinite(asOfTime) ? asOfTime : Date.now();
  const effectiveMaxAgeDays = Number.isFinite(Number(maxExternalAgeDays)) && Number(maxExternalAgeDays) > 0
    ? Number(maxExternalAgeDays)
    : 30;
  const cutoff = effectiveAsOf - effectiveMaxAgeDays * 24 * 60 * 60 * 1000;
  const seen = new Set();
  const items = candidates
    .map(({ item, source }, index) => normalizeItem(item, index, source))
    .filter(Boolean)
    .filter(item => {
      if (item.sourceClassification !== "DRAFT_RELEVANT_EXTERNAL_FEED") return true;
      const timestamp = Date.parse(item.publishedAt);
      if (!item.publisher || !item.href || !Number.isFinite(timestamp) || timestamp < cutoff) return false;
      const canonicalUrl = item.href.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
      const headlineFingerprint = item.headline.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0,12).sort().join("-");
      const key = item.canonicalStoryId || headlineFingerprint || canonicalUrl;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const sourceRank = (item) => item.sourceClassification === "DRAFT_RELEVANT_EXTERNAL_FEED" ? 0 : item.sourceClassification === "DRAFT_INTELLIGENCE_RUNTIME" ? 1 : 2;
      return sourceRank(a) - sourceRank(b) || b.publishedAt.localeCompare(a.publishedAt) || a.priority - b.priority;
    });

  return {
    available: items.length > 0,
    contractVersion: CONTRACT_VERSION,
    capability: "DRAFT_WIRE_PRESENTATION",
    items,
    categories: DRAFT_WIRE_CATEGORIES,
    myTeamRefs: Object.freeze([...myTeamRefs]),
    freshness: Object.freeze({ asOf: new Date(effectiveAsOf).toISOString(), retainedLastVerifiedOnFailure: true, feedStatus: feedFreshness?.status || "RETAINED_STATIC", fetchedAt: feedFreshness?.fetchedAt || null, stale: feedFreshness?.stale === true }),
    policy: {
      scope: "NFL_AND_COLLEGE_DRAFT_RELEVANT_FOOTBALL_INTELLIGENCE",
      allowedTypes: [...ALLOWED_TYPES],
      generalSportsNewsAllowed: false,
      commercialInventoryAllowed: true,
      footballEvaluationCalculatedHere: false,
      canonicalFIEContextPassedThrough: Boolean(fieApplicationContext),
      canonicalFIEReasoningRecomputedHere: false,
      externalFreshnessAsOf: new Date(effectiveAsOf).toISOString(),
      maxExternalAgeDays: effectiveMaxAgeDays,
      refreshScheduleActivated: false,
      rumorMayMutateCanonicalFIE: false,
      sourceExclusions: Object.freeze(["WalterFootball", "Charlie Campbell", "indirect republication"]),
    },
  };
}

export function selectDraftWireTickerItems(items = [], limit = 12) {
  const maximum = Math.max(0, Math.min(50, Math.floor(Number(limit) || 0)));
  const groups = {
    news: [],
    simulation: [],
    commercial: []
  };
  const seen = new Set();

  for (const item of Array.isArray(items) ? items : []) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);

    if (item.commercial || item.category === "LBHT") {
      groups.commercial.push(item);
    } else if (item.sourceClassification === "DRAFT_INTELLIGENCE_RUNTIME") {
      groups.simulation.push(item);
    } else {
      groups.news.push(item);
    }
  }

  const result = [];
  const rotation = [
    "news", "news", "simulation",
    "news", "news", "commercial"
  ];

  while (result.length < maximum) {
    let added = false;

    for (const group of rotation) {
      if (result.length >= maximum) break;
      if (!groups[group].length) continue;
      result.push(groups[group].shift());
      added = true;
    }

    if (!added) break;
  }

  return result;
}
export default { resolveDraftWireItems, selectDraftWireTickerItems, DRAFT_WIRE_ITEM_TYPES };
