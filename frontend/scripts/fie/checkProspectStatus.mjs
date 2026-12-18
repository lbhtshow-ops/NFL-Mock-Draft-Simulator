// Weekly prospect status check (FIE): who declared for the draft, who is returning to school.
//
// Discovery: GDELT news index (free, openly licensed with attribution). Only headlines, outlets,
// times and links are read; no article page is fetched. A finding is CONFIRMED when two
// independent reports (different outlets and headlines) carry it; otherwise NEEDS_REVIEW.
// Prospects: the public 2027 player list (read-only GET).
//
// Usage (from frontend/):
//   node scripts/fie/checkProspectStatus.mjs [--days 7] [--apply] [--report out.md]
//   --apply  adds CONFIRMED returns/withdrawals to src/.../prospect-status-updates.json for review.
// Environment: PLAYERS_URL (default: production public list), FIE_CACHE_DIR (bulk file cache).
import { readFileSync, writeFileSync } from "node:fs";
import { createGdeltAdapter, createGdeltBulkAdapter } from "./research/gdeltAdapters.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const DAYS = Number(value("--days", 7));
const REPORT = value("--report", null);
const PLAYERS_URL = process.env.PLAYERS_URL || "https://lbht-mds-api.onrender.com/players/by_year/?year=2027";
const STATUS_FILE = "src/data/footballIntelligence/prospectStatus/prospect-status-updates.json";
const EXCLUDED = /(^|\.)(walterfootball\.com|outkick\.com|barstoolsports\.com)$/i; // owner decision 2026-12-17

const QUERIES = [
  '("return to school" OR "returning to" OR "will return" OR "coming back" OR "bypass the draft" OR "forgo the draft" OR "skip the draft") (football OR quarterback OR draft)',
  '("declares for the nfl draft" OR "declare for the nfl draft" OR "declared for the nfl draft" OR "entering the nfl draft" OR "enter the nfl draft" OR "declares for the draft")',
];
const RETURNING = /\b(return(s|ing)? (to|for)|will return|coming back|staying (at|with|in)|stay(s)? (at|with|in)|bypass(es|ing)? (the )?(nfl )?draft|forgo(es|ing)? (the )?(nfl )?draft|skip(s|ping)? (the )?(nfl )?draft|back (at|with|for) (his|another))\b/i;
const DECLARED = /\b(declar(e|es|ed|ing) for the (nfl )?draft|enter(s|ing)? the (nfl )?draft|turn(s|ing)? pro)\b/i;

const norm = (text) => String(text || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]s\b/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

async function loadPlayers() {
  const response = await fetch(PLAYERS_URL, { headers: { Accept: "application/json", "User-Agent": "research-client/0.1" } });
  if (!response.ok) throw new Error(`player list HTTP ${response.status}`);
  const rows = await response.json();
  const byName = new Map();
  for (const row of Array.isArray(rows) ? rows : rows.data || []) {
    const key = norm(row.name);
    if (key.split(" ").length < 2) continue;
    (byName.get(key) || byName.set(key, []).get(key)).push(row);
  }
  // Ambiguous names (two prospects share a name) are never matched.
  return [...byName.entries()].filter(([, list]) => list.length === 1).map(([key, [row]]) => ({ key, name: row.name, school: row.college || row.school || "", ref: row.application_prospect_ref || null, position: row.position }));
}

async function discover() {
  const doc = createGdeltAdapter({ timespan: `${DAYS}d`, maxRecords: 250, log: (m) => console.error(`[doc] ${m}`) });
  const results = [];
  let docFailed = false;
  for (const query of QUERIES) {
    const found = await doc.search(query);
    if (!found.ok) { docFailed = true; break; }
    results.push(...found.results);
  }
  if (docFailed) {
    console.error("[doc] index busy; scanning the public 15-minute files instead");
    const bulk = createGdeltBulkAdapter({ hours: DAYS * 24, cacheDir: process.env.FIE_CACHE_DIR || null, log: (m) => console.error(`[bulk] ${m}`) });
    await bulk.prefetch(QUERIES);
    for (const query of QUERIES) results.push(...(await bulk.search(query)).results);
  }
  const seen = new Set();
  return results.filter((item) => item.url && item.title && !EXCLUDED.test(item.domain || "") && !seen.has(item.url) && seen.add(item.url));
}

function match(players, stories) {
  const findings = new Map();
  for (const story of stories) {
    const title = norm(story.title);
    const status = RETURNING.test(story.title) ? "RETURNING_TO_SCHOOL" : DECLARED.test(story.title) ? "CONFIRMED_DECLARED" : null;
    if (!status) continue;
    for (const player of players) {
      if (!` ${title} `.includes(` ${player.key} `)) continue;
      const id = `${player.key}|${status}`;
      const finding = findings.get(id) || { ...player, status, stories: [] };
      if (!finding.stories.some((existing) => existing.domain === story.domain)) finding.stories.push({ domain: story.domain, url: story.url, title: story.title, seenAt: story.seenAt });
      findings.set(id, finding);
    }
  }
  // Syndicated copies (same headline on sister sites) count as one origin.
  const origins = (finding) => new Set(finding.stories.map((story) => norm(story.title))).size;
  return [...findings.values()].map((finding) => ({ ...finding, origins: origins(finding), confirmation: origins(finding) >= 2 ? "CONFIRMED" : "NEEDS_REVIEW" }))
    .sort((a, b) => (a.confirmation === b.confirmation ? a.name.localeCompare(b.name) : a.confirmation === "CONFIRMED" ? -1 : 1));
}

const players = await loadPlayers();
const stories = await discover();
const findings = match(players, stories);
const statusFile = JSON.parse(readFileSync(STATUS_FILE, "utf8"));
const recorded = new Set(statusFile.records.map((record) => `${norm(record.name)}|${record.status}`));
const fresh = findings.filter((finding) => !recorded.has(`${finding.key}|${finding.status}`));

const lines = [`# Prospect status check (${new Date().toISOString().slice(0, 10)}, last ${DAYS} days)`, "",
  `${stories.length} stories scanned; ${players.length} prospects checked; ${fresh.length} new findings (${findings.length - fresh.length} already recorded).`, ""];
for (const finding of fresh) {
  lines.push(`- **${finding.name}** (${finding.position}, ${finding.school}): ${finding.status === "RETURNING_TO_SCHOOL" ? "returning to school" : "declared for the draft"} - ${finding.confirmation === "CONFIRMED" ? `confirmed by ${finding.origins} independent reports (${finding.stories.length} outlets)` : "one outlet, needs review"}`);
  for (const story of finding.stories) lines.push(`  - ${story.domain}: [${story.title}](${story.url})`);
}
if (!fresh.length) lines.push("No new declarations or returns found.");
lines.push("", "Returns and withdrawals take the prospect off the Big Board once approved. Declared prospects who are not on the board need to be added to the player list (separate approval).", "", "Discovery via the GDELT Project (gdeltproject.org).");
const report = lines.join("\n");
console.log(report);
if (REPORT) writeFileSync(REPORT, `${report}\n`);

if (flag("--apply")) {
  const today = new Date().toISOString().slice(0, 10);
  let added = 0;
  for (const finding of fresh.filter((item) => item.confirmation === "CONFIRMED" && item.status === "RETURNING_TO_SCHOOL")) {
    statusFile.records.push({
      applicationProspectRef: finding.ref, name: finding.name, school: finding.school, position: finding.position,
      status: finding.status, confirmation: "CONFIRMED",
      basis: `Reported in ${finding.origins} independent reports (${finding.stories.length} outlets); found by the weekly check.`,
      announcedOn: (finding.stories.map((story) => story.seenAt).filter(Boolean).sort()[0] || today).slice(0, 10),
      recordedOn: today, approvedBy: "pending owner review (pull request)",
      sources: finding.stories.map((story) => ({ role: "CORROBORATION", publisher: story.domain, url: story.url })),
    });
    added += 1;
  }
  statusFile.checkedThrough = today;
  writeFileSync(STATUS_FILE, `${JSON.stringify(statusFile, null, 2)}\n`);
  console.error(`[apply] ${added} confirmed returns added for review; checkedThrough ${today}`);
}
