// FIE autonomous research: open-web discovery adapters.
// GDELT DOC 2.0 (https://www.gdeltproject.org/): free, no key, no account; terms permit commercial use and
// redistribution with a citation and link. Only article METADATA is returned (URL, title, domain, date, language,
// country); no page is fetched. Requests carry a generic client name (no project or owner identity).
import https from "node:https";
import fs from "node:fs";
import path from "node:path";

const CLIENT = "research-client/0.1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function get(url, { timeoutMs = 90000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "user-agent": CLIENT, accept: "application/json,text/plain,*/*" }, timeout: timeoutMs }, (res) => {
      let body = ""; res.setEncoding("utf8"); res.on("data", (d) => { body += d; if (body.length > 4e6) req.destroy(new Error("response too large")); });
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout"))); req.on("error", reject);
  });
}

export function createGdeltAdapter({ minIntervalMs = 8000, maxRetries = 3, maxRecords = 50, timespan = "3months", log = () => {} } = {}) {
  let last = 0; let requests = 0;
  async function search(query) {
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&format=json&maxrecords=${maxRecords}&timespan=${timespan}&sort=datedesc`;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const wait = last + minIntervalMs * (attempt ? 2 ** attempt : 1) - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now(); requests++;
      let res;
      try { res = await get(url); } catch (e) { log(`search error (${e.message}); retry ${attempt + 1}`); continue; }
      if (/limit requests to one every/i.test(res.body)) { log(`rate limited; backing off (attempt ${attempt + 1})`); continue; }
      if (res.status !== 200) { log(`HTTP ${res.status}`); continue; }
      let j; try { j = JSON.parse(res.body || "{}"); } catch { log("unparseable response"); continue; }
      return { ok: true, results: (j.articles || []).map((a) => ({ url: a.url, title: a.title, domain: String(a.domain || "").toLowerCase(), seenAt: toIso(a.seendate), language: a.language, country: a.sourcecountry })) };
    }
    return { ok: false, results: [] };
  }
  return { id: "gdelt-doc-2.0", attribution: "Discovery via the GDELT Project (https://www.gdeltproject.org/)", search, stats: () => ({ requests }) };
}

// Replays responses captured by a previous live run (real data), so a cycle can be re-verified without network.
export function createReplayAdapter(captured) {
  return { id: "replay", attribution: captured.attribution, search: async (q) => captured.responses[q] || { ok: false, results: [] }, stats: () => ({ requests: 0 }) };
}

function toIso(s) { const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(s || "")); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null; }

// robots.txt evaluation for a newly discovered domain (would a future page fetch be permitted?). Generic agent "*".
export const robotsStats = { requests: 0 };
export async function robotsAllows(domain, path = "/") {
  try {
    robotsStats.requests++;
    const res = await get(`https://${domain}/robots.txt`, { timeoutMs: 20000 });
    if (res.status >= 400) return { checked: true, allowed: true, basis: `robots.txt HTTP ${res.status} (none published)` };
    let applies = false; const rules = [];
    for (const raw of res.body.split(/\r?\n/)) {
      const line = raw.replace(/#.*/, "").trim(); const [k, ...v] = line.split(":"); const val = v.join(":").trim();
      if (/^user-agent$/i.test(k)) applies = val === "*"; else if (applies && /^(dis)?allow$/i.test(k)) rules.push({ allow: /^allow$/i.test(k), path: val });
    }
    const match = rules.filter((r) => r.path && path.startsWith(r.path)).sort((a, b) => b.path.length - a.path.length)[0];
    return { checked: true, allowed: !match || match.allow, basis: match ? `${match.allow ? "Allow" : "Disallow"}: ${match.path}` : "no matching rule" };
  } catch (e) { return { checked: false, allowed: false, basis: `robots.txt unreachable (${e.message}); treated as not permitted` }; }
}

// ---- GDELT GKG 2.1 bulk adapter (same provider and terms as the DOC API; used when the DOC API throttles). ----
// Streams the public 15-minute GKG files for a bounded window, keeps only rows whose page title / GDELT-extracted
// names match a research query, and discards everything else in memory (no raw text is stored). Incremental: a cursor
// records the newest file scanned, so the next cycle reads only files published since.
import zlib from "node:zlib";
const slot = (d) => { const t = new Date(Math.floor(d.getTime() / 900000) * 900000); return t.toISOString().replace(/[-:T]/g, "").slice(0, 14); };
const unzipFirst = (buf) => {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip");
  const cd = buf.readUInt32LE(e + 16), method = buf.readUInt16LE(cd + 10), csize = buf.readUInt32LE(cd + 20), lho = buf.readUInt32LE(cd + 42);
  const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
  const data = buf.subarray(start, start + csize);
  return method === 0 ? data : zlib.inflateRawSync(data);
};
// DOC-style query -> matcher: quoted phrases and bare words are ANDed; ( a OR b ) groups need one; sourcelang ignored.
export function queryMatcher(query) {
  const terms = []; const re = /\(([^)]*)\)|"([^"]+)"|(\S+)/g; let m;
  while ((m = re.exec(query))) {
    if (m[1]) terms.push(m[1].split(/\s+OR\s+/i).map((s) => s.replace(/"/g, "").trim().toLowerCase()).filter(Boolean));
    else if (m[2]) terms.push([m[2].toLowerCase()]);
    else if (!/^sourcelang:/i.test(m[3])) terms.push([m[3].toLowerCase()]);
  }
  const has = (hay, p) => new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(hay);
  return (hay) => terms.every((alts) => alts.some((p) => has(hay, p)));
}
// cacheDir (private store): a compact football index of each 15-minute file (time, domain, url, title and the
// matching text of rows that mention football terms). Later research batches (players, teams, prospects) reuse it
// instead of downloading the same file again. GDELT permits storage and reuse with attribution.
const FOOTBALL = /\b(nfl|ncaa|football|quarterback|draft|touchdown|linebacker|cornerback|receiver|bowl|heisman|all-america|injured reserve|depth chart|roster|coach)\b/;
export function createGdeltBulkAdapter({ hours = 24, log = () => {}, now = new Date(), cacheDir = null, maxDownloads = Infinity } = {}) {
  let requests = 0, bytes = 0, rowsScanned = 0, cursor = null, cacheHits = 0; const cache = new Map();
  if (cacheDir) fs.mkdirSync(cacheDir, { recursive: true });
  async function footballRows(s) {
    const file = cacheDir ? path.join(cacheDir, `${s}.football.json.gz`) : null;
    if (file && fs.existsSync(file)) { try { const rows = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8")); cacheHits++; return rows; } catch { /* re-download */ } }
    if (requests >= maxDownloads) { log(`bulk file ${s}: skipped (request cap ${maxDownloads})`); return null; }   // hard request cap (N2)
    const r = await get(`https://data.gdeltproject.org/gdeltv2/${s}.gkg.csv.zip`); requests++;
    if (r.status !== 200) { log(`bulk file ${s}: HTTP ${r.status || r.error}`); return null; }
    bytes += r.buf.length; let text; try { text = unzipFirst(r.buf).toString("utf8"); } catch { return null; }
    const rows = [];
    for (const line of text.split("\n")) {
      if (!line) continue; rowsScanned++;
      const c = line.split("\t"); const title = (/<PAGE_TITLE>([^<]*)/.exec(c[26] || "") || [])[1] || "";
      if (!title) continue;
      const names = (c[23] || "").replace(/,\d+/g, "").replace(/;/g, " | ");
      const hay = `${title} | ${names} | ${(c[13] || "").replace(/;/g, " | ")}`.toLowerCase();
      if (FOOTBALL.test(hay)) rows.push([c[1], c[3], c[4], title, hay]);
    }
    if (file) fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(rows)));
    return rows;
  }
  const get = (url) => new Promise((resolve) => {
    https.get(url, { headers: { "user-agent": CLIENT }, timeout: 120000 }, (res) => {
      const chunks = []; res.on("data", (c) => chunks.push(c)); res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(chunks) }));
    }).on("error", (e) => resolve({ status: 0, error: e.message })).on("timeout", function () { this.destroy(new Error("timeout")); });
  });
  async function prefetch(queries, since = null) {
    const matchers = queries.map((q) => [q, queryMatcher(q)]); for (const q of queries) cache.set(q, { ok: true, results: [] });
    const seen = new Map(queries.map((q) => [q, new Set()]));
    const newest = new Date(now.getTime() - 15 * 60000);
    const slots = []; for (let i = 0; i < hours * 4; i++) { const s = slot(new Date(newest.getTime() - i * 900000)); if (since && s <= since) break; slots.push(s); }
    let failures = 0;
    for (const s of slots.reverse()) {
      const rows = await footballRows(s);
      if (!rows) { failures++; continue; }
      for (const [d, rawDomain, url, title, hay] of rows) {
        for (const [q, match] of matchers) {
          if (!match(hay) || seen.get(q).has(url)) continue; seen.get(q).add(url);
          const domain = String(rawDomain || "").toLowerCase();
          cache.get(q).results.push({ url, title: title.trim(), domain, seenAt: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10)}:${d.slice(10, 12)}:${d.slice(12, 14)}Z`, language: "English", country: null });
        }
      }
      cursor = s;
    }
    if (!cursor) cursor = since;
    log(`bulk scan: ${slots.length} files, ${failures} failed, ${(bytes / 1048576).toFixed(0)} MB, ${rowsScanned} rows, ${[...cache.values()].reduce((n, x) => n + x.results.length, 0)} matches`);
    return { cursor, files: slots.length, failures };
  }
  return { id: "gdelt-gkg-2.1-bulk", attribution: "Discovery via the GDELT Project (https://www.gdeltproject.org/)", prefetch, search: async (q) => cache.get(q) || { ok: false, results: [] }, stats: () => ({ requests, cacheHits, megabytes: Number((bytes / 1048576).toFixed(1)), rowsScanned }) };
}
