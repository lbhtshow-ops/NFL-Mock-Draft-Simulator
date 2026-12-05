// LBHT MDS BETA-13 completion amendment B: listed height and weight from pages the P27 research
// pipeline already acquired (data/p27-operational-research-cache.json + page cache). No network.
//
// Gap class addressed: ACQUIRED_NOT_MATERIALIZED. Sources:
//   * official school athletics player pages (Sidearm "Height:"/"Weight:" bio fields) -> OFFICIAL_ROSTER
//   * ESPN college player pages ("HT/WT" header)                                    -> THIRD_PARTY_REPORTED
// A page is attributed to a prospect only when it was acquired for that prospect AND the page's player
// slug matches the prospect's normalized name (protects against same-name or wrong-player pages).
// Values are as listed by the publisher (never estimated); the view's chronology keeps official and
// event-verified measurements ahead of these (authority, then recency).
//
// Usage (from frontend/): node scripts/runBeta13CachedMeasurementExtraction.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = JSON.parse(readFileSync(path.join(root, "data", "p27-operational-research-cache.json"), "utf8"));
const inventory = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"));
const byRef = new Map(inventory.map((r) => [r.application_prospect_ref, r]));
const out = path.join(root, "src", "data", "footballIntelligence", "prospectCatalog", "generated", "B13ResearchCacheMeasurements.json");

const slug = (value) => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.'’`]/g, "").replace(/\b(jr|sr|ii|iii|iv)\b/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const decode = (t) => String(t).replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const inches = (feet, inch) => Number(feet) * 12 + Number(inch);

function espn(body) {
  const m = decode(body).match(/>HT\/WT<\/div><div class="PlayerHeader__Bio_Value"><div>(\d)'\s*(\d{1,2})",\s*(\d{3})\s*lbs/);
  return m ? { heightInches: inches(m[1], m[2]), weightPounds: Number(m[3]) } : null;
}
function sidearm(body, urlSlug) {
  // Structured data: a schema.org Person whose own url is this player's roster page.
  for (const m of body.matchAll(/"height":"(\d)ft (\d{1,2})in","weight":"(\d{3}) lbs","url":"([^"]+)"/g)) {
    if (m[4].includes(`/roster/${urlSlug}/`) || m[4].endsWith(`/roster/${urlSlug}`)) return { heightInches: inches(m[1], m[2]), weightPounds: Number(m[3]) };
  }
  // Nextgen profile fields (first block on an individual player page belongs to that player).
  const ph = body.match(/profile-fields-item__label">Height<\/small><span class="profile-fields-item__value">(\d)-(\d{1,2})</);
  const pw = body.match(/profile-fields-item__label">Weight<\/small><span class="profile-fields-item__value">(\d{3})\s*lbs</);
  if (ph || pw) return { heightInches: ph ? inches(ph[1], ph[2]) : null, weightPounds: pw ? Number(pw[1]) : null };
  // Classic bio fields.
  const h = body.match(/>Height:\s*<\/dt>\s*<dd[^>]*>\s*(\d)-(\d{1,2})\s*<\/dd>/) || body.match(/>Height<\/span>\s*<span[^>]*>\s*(\d)-(\d{1,2})\s*</) || decode(body).match(/>Height:?\s*<\/[a-z]+>\s*<[a-z]+[^>]*>\s*(\d)'\s*(\d{1,2})"?\s*</);
  const w = body.match(/>Weight:\s*<\/dt>\s*<dd[^>]*>\s*(\d{3})(?:\s*lbs)?\s*<\/dd>/) || body.match(/>Weight<\/span>\s*<span[^>]*>\s*(\d{3})/) || decode(body).match(/>Weight:?\s*<\/[a-z]+>\s*<[a-z]+[^>]*>\s*(\d{3})/);
  if (!h && !w) return null;
  return { heightInches: h ? inches(h[1], h[2]) : null, weightPounds: w ? Number(w[1]) : null };
}
const plausible = (m) => m && (m.heightInches == null || (m.heightInches >= 64 && m.heightInches <= 83)) && (m.weightPounds == null || (m.weightPounds >= 150 && m.weightPounds <= 400));

const records = []; const skipped = { slugMismatch: 0, noValues: 0, implausible: 0, missingBody: 0 }; const seen = new Set();
for (const [key, entry] of Object.entries(cache.entries || {})) {
  const ref = key.startsWith("priority:") ? key.slice(9) : (entry.observations?.[0]?.claimId || "").split("::")[0];
  const prospect = byRef.get(ref);
  if (!prospect) continue;
  const nameSlug = slug(prospect.name);
  for (const obs of entry.observations || []) {
    const url = obs.sourceReference; if (!url || seen.has(`${ref}|${url}`)) continue;
    const isEspn = /espn\.com\/college-football\/player\/_\/id\/\d+\//.test(url);
    const isRoster = /\/sports\/football\/roster\/(?:player\/)?[a-z0-9-]+(?:\/\d+)?\/?$/.test(url) && !/espn|247sports|on3|rivals/.test(url);
    if (!isEspn && !isRoster) continue;
    seen.add(`${ref}|${url}`);
    const urlSlug = isEspn ? url.split("/").filter(Boolean).pop() : (url.match(/\/roster\/(?:player\/)?([a-z0-9-]+)/) || [])[1];
    if (slug(urlSlug) !== nameSlug) { skipped.slugMismatch += 1; continue; }
    const page = cache.pageCache?.[url]; const file = page?.bodyRef && path.join(root, "data", page.bodyRef);
    if (!file || !existsSync(file)) { skipped.missingBody += 1; continue; }
    const body = readFileSync(file, "utf8");
    const values = isEspn ? espn(body) : sidearm(body, urlSlug);
    if (!values || (values.heightInches == null && values.weightPounds == null)) { skipped.noValues += 1; continue; }
    if (!plausible(values)) { skipped.implausible += 1; continue; }
    const host = new URL(url).hostname.replace(/^www\./, "");
    const fetched = page.fetchedAt || obs.acquiredAt || null;
    records.push({ applicationProspectRef: ref, ...values, sourceId: isEspn ? "ESPN" : host.toUpperCase(), sourceClassification: isEspn ? "THIRD_PARTY_REPORTED" : "OFFICIAL_ROSTER",
      observedAt: fetched, event: `${isEspn ? "ESPN listed" : "Official school roster"} ${String(fetched || "").slice(0, 4)}`, sourceUrl: url });
  }
}
// One official page per prospect per school site: Sidearm player-page ids increase with each roster
// season and /roster/player/<slug> is the current page, so older roster seasons are superseded.
const rosterOrder = (url) => (/\/roster\/player\//.test(url) ? Number.MAX_SAFE_INTEGER : Number((url.match(/\/(\d+)\/?$/) || [])[1] || 0));
const newestOfficial = new Map();
for (const r of records.filter((x) => x.sourceClassification === "OFFICIAL_ROSTER")) {
  const key = `${r.applicationProspectRef}|${r.sourceId}`; const best = newestOfficial.get(key);
  if (!best || rosterOrder(r.sourceUrl) > rosterOrder(best.sourceUrl)) newestOfficial.set(key, r);
}
const kept = new Set(newestOfficial.values());
skipped.supersededRosterSeason = records.filter((r) => r.sourceClassification === "OFFICIAL_ROSTER" && !kept.has(r)).length;
records.splice(0, records.length, ...records.filter((r) => r.sourceClassification !== "OFFICIAL_ROSTER" || kept.has(r)));
records.sort((a, b) => a.applicationProspectRef.localeCompare(b.applicationProspectRef) || a.sourceUrl.localeCompare(b.sourceUrl));
const prospects = new Set(records.map((r) => r.applicationProspectRef));
writeFileSync(out, JSON.stringify({ contract: "LBHT_B13_RESEARCH_CACHE_MEASUREMENTS", version: 1, source: "data/p27-operational-research-cache.json (already acquired pages; no new requests)", records }, null, 2) + "\n");
console.log(JSON.stringify({ records: records.length, prospects: prospects.size, official: records.filter((r) => r.sourceClassification === "OFFICIAL_ROSTER").length, espn: records.filter((r) => r.sourceId === "ESPN").length, skipped }));
