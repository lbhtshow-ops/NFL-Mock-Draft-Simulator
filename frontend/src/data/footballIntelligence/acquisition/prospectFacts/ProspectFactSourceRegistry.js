export const PROSPECT_FACT_SOURCE_REGISTRY_VERSION = "P34-INT-C2-1.0.0";

const source = (sourceId, publisher, fields, configuration) => Object.freeze({
  sourceId, publisher, fields: Object.freeze(fields), enabled: false,
  networkExecution: "DENIED_UNTIL_OWNER_ACTIVATION",
  access: configuration.access, rateLimit: configuration.rateLimit,
  cost: configuration.cost, freshness: configuration.freshness,
  acquisition: configuration.acquisition,
});

export const PROSPECT_FACT_SOURCES = Object.freeze([
  source("OFFICIAL_NCAA_STATISTICS", "NCAA", ["participation", "seasonProduction", "careerProduction"], { access: "Endpoint and terms review required", rateLimit: "OWNER_CONFIGURATION_REQUIRED", cost: "UNVERIFIED", freshness: "season/in-season", acquisition: "structured bulk by season/team when authorized" }),
  source("OFFICIAL_SCHOOL_ATHLETICS", "School athletics departments", ["identity", "biography", "height", "weight", "participation", "transfer"], { access: "Public page/API verified per school; robots/terms review required", rateLimit: "PER_HOST_CONFIGURATION_REQUIRED", cost: "PUBLIC_ACCESS_NOT_ASSUMED_FREE", freshness: "roster-season", acquisition: "team roster bulk preferred; individual profile fallback" }),
  source("OFFICIAL_CONFERENCE_STATISTICS", "NCAA conferences", ["identity", "participation", "seasonProduction"], { access: "Conference endpoint review required", rateLimit: "PER_HOST_CONFIGURATION_REQUIRED", cost: "UNVERIFIED", freshness: "in-season", acquisition: "conference/team bulk" }),
  source("ESPN_PLAYER_PROFILE", "ESPN", ["identity", "biography", "height", "weight", "participation", "seasonProduction"], { access: "Existing retained-cache use only until endpoint/license approval", rateLimit: "OWNER_CONFIGURATION_REQUIRED", cost: "UNVERIFIED", freshness: "in-season", acquisition: "bulk/team endpoint if licensed; profile fallback" }),
  Object.freeze({ ...source("COLLEGE_FOOTBALL_DATA", "CollegeFootballData", ["identity", "biography", "height", "weight", "participation", "seasonProduction", "transfer"], { access: "Bearer API key; server/local process only", rateLimit: "1 request/second conservative client pacing; account quota remains authoritative", cost: "OWNER_CONFIRMED_FREE_ALLOWANCE", freshness: "provider-defined", acquisition: "GET /roster by team/year and GET /stats/player/season by team/year; transfer portal only when required" }), enabled: true, networkExecution: "EXPLICIT_BOUNDED_OWNER_AUTHORIZATION_ONLY", baseUrl: "https://api.collegefootballdata.com", monthlySharedQuota: 1000, sharedQuotaProviders: ["CFBD","CBBD"], pilotMaximumRequests: 20, termsReviewedAt: "2026-11-28", redistribution: "RAW_RESPONSES_PRIVATE; APPLICATION_SPECIFIC_FACTS_ONLY" }),
  source("NFL_OFFICIAL_COMBINE", "NFL", ["height", "weight", "armLength", "handSize", "wingspan", "forty", "tenSplit", "vertical", "broadJump", "bench", "threeCone", "shortShuttle"], { access: "Official event publication required", rateLimit: "PER_HOST_CONFIGURATION_REQUIRED", cost: "UNVERIFIED", freshness: "event", acquisition: "event-class bulk preferred" }),
  // BETA-13 M: a school's own published pro day results (official athletics site or school release). Kept separate from
  // the Combine; results published only by media or scouting services are THIRD_PARTY_REPORTED, never OFFICIAL_PRO_DAY.
  source("OFFICIAL_SCHOOL_PRO_DAY", "School athletics departments (pro day results)", ["height", "weight", "armLength", "handSize", "wingspan", "forty", "tenSplit", "vertical", "broadJump", "bench", "threeCone", "shortShuttle"], { access: "School-published results only; robots/terms review per host", rateLimit: "PER_HOST_CONFIGURATION_REQUIRED", cost: "NO_COST_PUBLIC_PAGE", freshness: "event (March-April)", acquisition: "per-school event page after the event; no scraping of media aggregators" }),
  source("OFFICIAL_ALL_STAR_EVENT", "Authorized all-star event", ["height", "weight", "armLength", "handSize", "wingspan"], { access: "Official event source and usage approval required", rateLimit: "PER_HOST_CONFIGURATION_REQUIRED", cost: "UNVERIFIED", freshness: "event", acquisition: "event-class bulk preferred" }),
]);

export function getProspectFactSource(sourceId) { return PROSPECT_FACT_SOURCES.find((item) => item.sourceId === sourceId) || null; }
