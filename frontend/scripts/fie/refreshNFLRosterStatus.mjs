// Refresh NFL roster membership and status from the nflverse weekly roster file (league roster facts).
//
// Updates team, status, reserve type, position and years of experience for every player in
// generatedNFLVerseRosterSource.json and adds players who joined a roster since the last refresh.
// Depth fields (depth_chart_position, depth_chart_rank, starter) are kept only while a player stays
// on the same team; after a move they are cleared, because the stored depth order no longer applies.
// A player whose latest listing is older than the current week is no longer on a current roster and
// is marked OFF (never shown as active).
//
// Usage (from frontend/): node scripts/fie/refreshNFLRosterStatus.mjs [season=2026] [--csv local.csv]
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const season = args.find((arg) => /^\d{4}$/.test(arg)) || "2026";
const csvIndex = args.indexOf("--csv");
const OUTPUT = "src/data/footballIntelligence/nfl/rosters/sources/generatedNFLVerseRosterSource.json";
const URL_ = `https://github.com/nflverse/nflverse-data/releases/download/rosters/roster_${season}.csv`;

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i += 1; row.push(field); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

const text = csvIndex >= 0 ? readFileSync(args[csvIndex + 1], "utf8")
  : await fetch(URL_, { headers: { "User-Agent": "research-client/0.1" } }).then((r) => { if (!r.ok) throw new Error(`roster download HTTP ${r.status}`); return r.text(); });
const latest = new Map();
for (const row of parseCsv(text)) {
  const id = row.gsis_id; if (!id) continue;
  const week = Number(row.week) || 0;
  if (!latest.has(id) || week > latest.get(id).week) latest.set(id, { ...row, week });
}
const currentWeek = Math.max(...[...latest.values()].map((row) => row.week));
const today = new Date().toLocaleDateString("en-CA"); // local calendar date
const statusOf = (row) => (row.week < currentWeek && !["CUT", "RET"].includes(row.status) ? "OFF" : row.status);
const years = (value) => (value === "" || value === undefined ? null : Number(value));

const existing = JSON.parse(readFileSync(OUTPUT, "utf8"));
const seen = new Set();
const counts = { updated: 0, teamChanged: 0, statusChanged: 0, added: 0, notListed: 0 };
const refreshed = existing.map((record) => {
  const row = latest.get(record.player_id);
  if (!row) { counts.notListed += 1; return record; }
  seen.add(record.player_id);
  const status = statusOf(row);
  const moved = row.team !== record.team;
  counts.updated += 1; if (moved) counts.teamChanged += 1; if (status !== record.status) counts.statusChanged += 1;
  return {
    ...record,
    position: row.position || record.position,
    team: row.team || record.team,
    years_exp: years(row.years_exp) ?? record.years_exp,
    status,
    status_detail: row.status_description_abbr || null,
    rosterPhase: "regularSeason",
    ...(moved ? { depth_chart_position: row.depth_chart_position || row.position, depth_chart_rank: null, starter: false } : {}),
    source: "nflverse weekly roster (status) and depth charts",
    lastUpdated: today,
    rosterWeek: row.week,
  };
});
for (const [id, row] of latest) {
  if (seen.has(id) || !row.team) continue;
  counts.added += 1;
  refreshed.push({
    player_id: id, player_name: row.full_name || `${row.first_name} ${row.last_name}`.trim(), position: row.position, team: row.team,
    age: null, years_exp: years(row.years_exp), status: statusOf(row), status_detail: row.status_description_abbr || null, rosterPhase: "regularSeason",
    depth_chart_position: row.depth_chart_position || row.position, depth_chart_rank: null, starter: false,
    source: "nflverse weekly roster (status)", confidence: 0.82, lastUpdated: today, rosterWeek: row.week,
  });
}
writeFileSync(OUTPUT, `${JSON.stringify(refreshed, null, 2)}\n`);
console.log(JSON.stringify({ season, currentWeek, rows: refreshed.length, ...counts }));
