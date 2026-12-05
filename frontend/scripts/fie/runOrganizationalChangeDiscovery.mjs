// BETA-13 Package A — FIE organizational change discovery, validation and freshness.
//
// Usage (from frontend/; Windows PowerShell 5.1 and GitHub Actions friendly):
//   node scripts/fie/runOrganizationalChangeDiscovery.mjs --validate        ledger integrity (exit 1 on failure)
//   node scripts/fie/runOrganizationalChangeDiscovery.mjs --check           freshness (exit 2 when stale)
//   node scripts/fie/runOrganizationalChangeDiscovery.mjs --discover        news discovery -> review queue
//   node scripts/fie/runOrganizationalChangeDiscovery.mjs --discover --offline <rss.xml>   (test input)
//
// Pipeline: discovery (free public RSS, no key) -> review queue (data/fie-org-discovery/queue.json)
// -> human-verified ledger entry (src/data/.../NFLOrganizationalChangeLedger.js) -> --validate
// -> FIE registries apply it -> MDS surfaces show the current holder.
// Discovery never edits the ledger: a headline is not verified evidence.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueAfter = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const stateDir = path.join(root, "data", "fie-org-discovery");
const ledgerModule = pathToFileURL(path.join(root, "src", "data", "footballIntelligence", "nfl", "organizationalChanges", "NFLOrganizationalChangeLedger.js")).href;
const snapshotModule = pathToFileURL(path.join(root, "src", "data", "footballIntelligence", "nfl", "teamOrganization", "2026", "NFLTeamOrganizationalCoreSnapshot2026.js")).href;

const FEEDS = [
  { id: "espn-nfl-news", url: "https://www.espn.com/espn/rss/nfl/news" },
];
const PERSONNEL = /\b(fire[sd]?|firing|hire[sd]?|hiring|interim|coordinator|general manager|\bGM\b|play-?call(?:er|ing)|resign(?:s|ed)?|part(?:s|ed)? ways|promot(?:e|ed|es)|demot(?:e|ed))\b/i;
const TEAM_WORDS = {
  ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns",
  DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans", IND: "Colts", JAX: "Jaguars", KC: "Chiefs",
  LV: "Raiders", LAC: "Chargers", LAR: "Rams", MIA: "Dolphins", MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants",
  NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SF: "49ers", SEA: "Seahawks", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders",
};

const today = () => new Date().toISOString().slice(0, 10);
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

async function validate() {
  const ledger = await import(ledgerModule);
  const { NFL_TEAM_ORGANIZATIONAL_CORE_SNAPSHOT_2026: snapshot } = await import(snapshotModule);
  const failures = [];
  const ids = new Set();
  for (const change of ledger.NFL_ORGANIZATIONAL_CHANGES) {
    const where = change.id || "(missing id)";
    if (!change.id || ids.has(change.id)) failures.push(`${where}: id missing or duplicated`);
    ids.add(change.id);
    if (!TEAM_WORDS[change.team]) failures.push(`${where}: unknown team ${change.team}`);
    for (const key of ["role", "previousHolder", "newHolder", "newTitle", "appointment", "summary", "schemeReassessment"]) {
      if (typeof change[key] !== "string" || !change[key].trim()) failures.push(`${where}: ${key} required`);
    }
    for (const key of ["effectiveFrom", "verifiedAt"]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(change[key] || "")) failures.push(`${where}: ${key} must be YYYY-MM-DD`);
    }
    if (change.effectiveFrom > change.verifiedAt) failures.push(`${where}: effectiveFrom after verifiedAt`);
    if (!["INTERIM", "PERMANENT", "ROLE_CHANGE", "VACANT"].includes(change.appointment)) failures.push(`${where}: appointment invalid`);
    if (!Array.isArray(change.sources) || !change.sources.length || !change.sources.every((s) => /^https:\/\//.test(s.uri) && s.label && s.sourceType)) {
      failures.push(`${where}: at least one https source with label and sourceType required`);
    }
    if (change.sources?.some((s) => /walterfootball/i.test(s.uri))) failures.push(`${where}: prohibited source`);
    const row = snapshot[change.team];
    const previousKnown = row?.observations?.some((o) => o.displayName === change.previousHolder)
      || ledger.NFL_ORGANIZATIONAL_CHANGES.some((other) => other !== change && other.team === change.team && other.newHolder === change.previousHolder)
      || change.domain === "COACHING"; // coaching holders may come from the official staff registry
    if (!previousKnown) failures.push(`${where}: previous holder ${change.previousHolder} not found in snapshot or ledger`);
  }
  console.log(JSON.stringify({ suite: "FIE organizational change ledger validation", entries: ledger.NFL_ORGANIZATIONAL_CHANGES.length, failures }, null, 2));
  return failures.length ? 1 : 0;
}

async function check() {
  const ledger = await import(ledgerModule);
  const report = ledger.getNFLOrganizationalFreshness(valueAfter("--now") || today());
  console.log(JSON.stringify(report, null, 2));
  return report.stale ? 2 : 0;
}

function parseRss(xml) {
  const items = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const field = (name) => (match[1].match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${name}>`)) || [])[1]?.trim() || "";
    items.push({ title: field("title"), link: field("link"), description: field("description"), pubDate: field("pubDate") });
  }
  return items;
}

async function fetchWithRetry(url, attempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "LBHT-FIE-discovery/1.0" }, signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  throw lastError;
}

async function discover() {
  mkdirSync(stateDir, { recursive: true });
  const seenFile = path.join(stateDir, "seen.json");
  const queueFile = path.join(stateDir, "queue.json");
  const runsFile = path.join(stateDir, "runs.json");
  const seen = new Set(readJson(seenFile, []));
  const queue = readJson(queueFile, []);
  const runs = readJson(runsFile, []);
  const run = { runAt: new Date().toISOString(), feeds: [], newCandidates: 0, status: "OK" };
  const offline = valueAfter("--offline");
  for (const feed of FEEDS) {
    try {
      const xml = offline ? readFileSync(offline, "utf8") : await fetchWithRetry(feed.url);
      const items = parseRss(xml);
      let added = 0;
      for (const item of items) {
        const text = `${item.title} ${item.description}`;
        if (!PERSONNEL.test(text)) continue;
        const teams = Object.entries(TEAM_WORDS).filter(([, word]) => text.includes(word)).map(([code]) => code);
        if (!teams.length) continue;
        const fingerprint = createHash("sha256").update(`${item.link}|${item.title}`).digest("hex").slice(0, 16);
        if (seen.has(fingerprint)) continue; // unchanged material is never reprocessed
        seen.add(fingerprint);
        queue.push({ fingerprint, feed: feed.id, teams, title: item.title, link: item.link, pubDate: item.pubDate, status: "NEEDS_REVIEW", discoveredAt: run.runAt });
        added += 1;
      }
      run.feeds.push({ id: feed.id, items: items.length, added });
      run.newCandidates += added;
    } catch (error) {
      run.feeds.push({ id: feed.id, error: String(error?.message || error) });
      run.status = "FEED_FAILURE";
    }
  }
  runs.push(run);
  writeFileSync(seenFile, JSON.stringify([...seen], null, 2) + "\n");
  writeFileSync(queueFile, JSON.stringify(queue, null, 2) + "\n");
  writeFileSync(runsFile, JSON.stringify(runs.slice(-60), null, 2) + "\n");
  console.log(JSON.stringify({ ...run, pendingReview: queue.filter((q) => q.status === "NEEDS_REVIEW").length }, null, 2));
  return run.status === "OK" ? 0 : 3;
}

let code = 0;
if (has("--validate")) code = Math.max(code, await validate());
if (has("--check")) code = Math.max(code, await check());
if (has("--discover")) code = Math.max(code, await discover());
if (!has("--validate") && !has("--check") && !has("--discover")) {
  console.log("Usage: --validate | --check [--now YYYY-MM-DD] | --discover [--offline file.xml]");
  code = 1;
}
process.exit(code);
