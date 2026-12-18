import { normalizeDraftWireHeadline } from "./DraftWireHeadline.js";
const CACHE_KEY = "lbht-live-wire-last-known-good-v1";
const EXCLUDED_SOURCE = /(?:walterfootball|walter football|charlie campbell)/i;
const ALLOWED_CATEGORIES = new Set(["NFL", "COLLEGE", "PROSPECTS", "RUMORS"]);
const ALLOWED_STATUSES = new Set(["OFFICIALLY_CONFIRMED", "CREDIBLY_REPORTED", "RUMOR", "ANALYSIS_OPINION"]);
// FIE permitted sources (2026-12-17): the browser never calls a news provider directly. Stories
// come only from the LBHT server's /live-wire route (GDELT news index, headline and link only).
export const DEFAULT_LIVE_WIRE_SOURCES = Object.freeze([]);
export const LIVE_WIRE_REFRESH_MS = 5 * 60 * 1000;
const text = (value, maximum = 500) => typeof value === "string" ? value.trim().slice(0, maximum) : "";

export function safeLiveWireUrl(value) {
  // A same-origin path ("/api/live-wire", used by local test builds) resolves against the page origin.
  const base = typeof window !== "undefined" && window.location?.origin && /^\/(?!\/)/.test(String(value || "")) ? window.location.origin : undefined;
  try { const url = new URL(text(value, 2048), base); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : ""; }
  catch { return ""; }
}

// BETA-13 Package C: links the backend made only when the full name and the school both appear in the story.
const PROSPECT_REF = /^app-prospect:\d{4}:[a-z0-9-]+(?::[a-z0-9-]+)?$/;
const NEWS_TYPES = new Set(["INJURY", "TRANSFER", "DECLARATION", "ELIGIBILITY", "ATHLETIC_TESTING", "PERFORMANCE", "SCOUTING_OR_GENERAL"]);
export function linkedProspects(value) {
  return (Array.isArray(value) ? value : []).filter(link => PROSPECT_REF.test(text(link?.applicationProspectRef, 120)) && text(link?.evidence, 60) === "FULL_NAME_AND_SCHOOL_IN_STORY")
    .slice(0, 10).map(link => ({ applicationProspectRef: text(link.applicationProspectRef, 120), name: text(link.name, 120), newsType: NEWS_TYPES.has(text(link.newsType, 40)) ? text(link.newsType, 40) : "SCOUTING_OR_GENERAL" }));
}

export function normalizeLiveWireFeed(payload, { now = Date.now() } = {}) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : Array.isArray(payload?.articles) ? payload.articles : [];
  const seen = new Set(); const items = [];
  for (const [index, row] of rows.entries()) {
    // BETA-13 L: ALL-CAPS publisher headlines are shown in title case; mixed-case headlines are unchanged.
    const headline = normalizeDraftWireHeadline(text(row?.headline || row?.title, 240)); const publisher = text(row?.publisher || row?.source?.name || payload?.publisher, 120);
    const href = safeLiveWireUrl(row?.href || row?.url || row?.link || row?.links?.web?.href); const timestamp = Date.parse(text(row?.publishedAt || row?.published_at || row?.published, 80));
    const category = text(row?.category, 30).toUpperCase() || "NFL"; const verificationStatus = text(row?.verificationStatus, 40).toUpperCase() || "CREDIBLY_REPORTED";
    if (!headline || !publisher || !href || !Number.isFinite(timestamp) || timestamp > now + 300000 || !ALLOWED_CATEGORIES.has(category) || !ALLOWED_STATUSES.has(verificationStatus) || EXCLUDED_SOURCE.test(`${publisher} ${href}`)) continue;
    const fingerprint = text(row?.canonicalStoryId, 180) || href.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
    if (seen.has(fingerprint)) continue; seen.add(fingerprint);
    items.push({ id: text(row?.id, 180) || `live-wire-${index}-${timestamp}`, type: text(row?.type, 40).toLowerCase() || (category === "PROSPECTS" ? "prospect" : "league-intel"), headline, detail: text(row?.detail || row?.summary, 1000), relevanceSummary: text(row?.relevanceSummary || row?.summary || row?.detail, 1000), attribution: text(row?.attribution, 160) || publisher, publisher, publishedAt: new Date(timestamp).toISOString(), href, category, verificationStatus, canonicalStoryId: fingerprint, reportingClassification: verificationStatus === "RUMOR" ? "RUMOR" : "REPORTING", prospects: linkedProspects(row?.prospects), fieMutationAuthorized: false });
  }
  return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function normalizeEspnSource(payload, source) {
  const articles = Array.isArray(payload?.articles) ? payload.articles : [];
  return {
    publisher: source.publisher,
    items: articles.map(article => {
      const draftRelated = /\b(draft|prospect|combine|senior bowl|mock draft)\b/i.test(`${article?.headline || ""} ${article?.description || ""}`);
      return {
        id: article?.id ? `espn-${article.id}` : undefined,
        canonicalStoryId: article?.id ? `espn-story-${article.id}` : undefined,
        headline: normalizeDraftWireHeadline(article?.headline || ""),
        detail: article?.description,
        publisher: source.publisher,
        attribution: article?.byline ? `${source.publisher} · ${article.byline}` : source.publisher,
        publishedAt: article?.published || article?.lastModified,
        href: article?.links?.web?.href,
        category: draftRelated ? "PROSPECTS" : source.category,
        verificationStatus: article?.type === "Opinion" ? "ANALYSIS_OPINION" : "CREDIBLY_REPORTED",
        type: draftRelated ? "prospect" : "league-intel"
      };
    })
  };
}

export async function loadLiveWireFeed({ endpoint = import.meta.env?.VITE_LBHT_LIVE_WIRE_FEED_URL, sources, signal, fetchImpl = fetch, now = Date.now(), storage = typeof window !== "undefined" ? window.localStorage : null } = {}) {
  const configuredEndpoint = safeLiveWireUrl(endpoint);
  const activeSources = configuredEndpoint ? [{ endpoint: configuredEndpoint, category: "NFL", publisher: "LBHT Live Wire" }] : (sources || DEFAULT_LIVE_WIRE_SOURCES);
  let cached = null;
  try { cached = JSON.parse(storage?.getItem(CACHE_KEY) || "null"); } catch {}
  try {
    const payloads = await Promise.all(activeSources.map(async source => {
      const response = await fetchImpl(source.endpoint, { method: "GET", headers: { Accept: "application/json" }, signal, cache: "no-store", credentials: "omit", redirect: "follow" });
      if (!response.ok) throw new Error(`${source.publisher} ${source.category} feed returned ${response.status}`);
      const payload = await response.json();
      return configuredEndpoint ? payload : normalizeEspnSource(payload, source);
    }));
    const items = normalizeLiveWireFeed({ items: payloads.flatMap(payload => payload.items || payload), publisher: configuredEndpoint ? "LBHT Live Wire" : "ESPN" }, { now });
    if (!items.length) throw new Error("Feed contained no valid current stories");
    const value = { items, fetchedAt: new Date(now).toISOString(), sources: activeSources.map(source => source.publisher) };
    try { storage?.setItem(CACHE_KEY, JSON.stringify(value)); } catch {}
    return { ...value, status: "LIVE", stale: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { items: cached?.items || [], status: cached ? "STALE_CACHE" : "UNAVAILABLE", fetchedAt: cached?.fetchedAt || null, stale: Boolean(cached), error: error.message };
  }
}
