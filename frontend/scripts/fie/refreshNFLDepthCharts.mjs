// Refresh NFL depth charts from nflverse (latest daily snapshot per team).
//
// Writes src/data/footballIntelligence/nfl/depthCharts/depth-charts.json: per team, the offense, defense
// and special-teams slots in a fixed football order, each with its players in depth order (player id and
// name only). Also refreshes depth_chart_position / depth_chart_rank / starter in the roster file, which
// the CPU team-needs model reads: each player's best (lowest) rank across his slots.
//
// Usage (from frontend/): node scripts/fie/refreshNFLDepthCharts.mjs [season=2026] [--csv local.csv]
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const season = args.find((arg) => /^\d{4}$/.test(arg)) || "2026";
const csvIndex = args.indexOf("--csv");
const SOURCE_URL = `https://github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_${season}.csv`;
const DEPTH_FILE = "src/data/footballIntelligence/nfl/depthCharts/depth-charts.json";
const ROSTER_FILE = "src/data/footballIntelligence/nfl/rosters/sources/generatedNFLVerseRosterSource.json";

// Display order within each unit; slots not listed keep the provider's slot order after these.
const ORDER = {
  Offense: ["QB", "RB", "FB", "WR", "TE", "LT", "LG", "C", "RG", "RT"],
  Defense: ["LDE", "LDT", "NT", "RDT", "RDE", "DE", "DT", "LOLB", "WLB", "LILB", "MLB", "RILB", "SLB", "ROLB", "LB", "LCB", "RCB", "NB", "CB", "SS", "FS", "S"],
  "Special Teams": ["PK", "P", "LS", "H", "KR", "PR"],
};
const unitOf = (group) => (/special/i.test(group) ? "Special Teams" : /\bD\b|defen/i.test(group) ? "Defense" : "Offense");

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const split = (line) => { const out = []; let field = ""; let quoted = false; for (let i = 0; i < line.length; i += 1) { const ch = line[i]; if (quoted) { if (ch === '"' && line[i + 1] === '"') { field += '"'; i += 1; } else if (ch === '"') quoted = false; else field += ch; } else if (ch === '"') quoted = true; else if (ch === ",") { out.push(field); field = ""; } else field += ch; } out.push(field); return out; };
  const header = split(lines[0]);
  return lines.slice(1).map((line) => { const values = split(line); return Object.fromEntries(header.map((h, i) => [h, values[i] ?? ""])); });
}

const text = csvIndex >= 0 ? readFileSync(args[csvIndex + 1], "utf8")
  : await fetch(SOURCE_URL, { headers: { "User-Agent": "research-client/0.1" } }).then((r) => { if (!r.ok) throw new Error(`depth chart download HTTP ${r.status}`); return r.text(); });
const rows = parseCsv(text);
const latest = {};
for (const row of rows) if (row.dt > (latest[row.team] || "")) latest[row.team] = row.dt;
const current = rows.filter((row) => row.dt === latest[row.team]);

const teams = {};
for (const code of Object.keys(latest).sort()) {
  const teamRows = current.filter((row) => row.team === code);
  const slots = new Map();
  for (const row of teamRows) {
    const key = `${row.pos_grp}|${row.pos_slot}`;
    if (!slots.has(key)) slots.set(key, { unit: unitOf(row.pos_grp), formation: row.pos_grp, slot: Number(row.pos_slot), abbreviation: row.pos_abb, name: row.pos_name, players: [] });
    slots.get(key).players.push({ rank: Number(row.pos_rank), id: row.gsis_id || null, name: row.player_name });
  }
  const units = Object.keys(ORDER).map((unit) => {
    const list = [...slots.values()].filter((slot) => slot.unit === unit);
    const position = (slot) => { const i = ORDER[unit].indexOf(slot.abbreviation); return i < 0 ? 100 + slot.slot : i; };
    list.sort((a, b) => position(a) - position(b) || a.slot - b.slot);
    return { unit, formation: list[0]?.formation || null, slots: list.map(({ abbreviation, name, players }) => ({ abbreviation, name, players: players.sort((a, b) => a.rank - b.rank).map(({ id, name: player }) => ({ id, name: player })) })) };
  }).filter((unit) => unit.slots.length);
  teams[code] = { asOf: latest[code], units };
}

writeFileSync(DEPTH_FILE, `${JSON.stringify({
  contract: "LBHT_NFL_DEPTH_CHARTS", version: 2,
  source: { name: "nflverse", url: "https://github.com/nflverse/nflverse-data", note: "Depth order compiled by nflverse; displayed in LBHT's own layout." },
  retrievedOn: new Date().toLocaleDateString("en-CA"), teams,
})}\n`);

// Roster depth fields for the team-needs model: best rank across a player's slots.
const best = new Map();
for (const row of current) {
  if (!row.gsis_id || ["H", "KR", "PR"].includes(row.pos_abb)) continue; // return and holder roles are not positions
  const rank = Number(row.pos_rank);
  const prior = best.get(row.gsis_id);
  if (!prior || rank < prior.rank) best.set(row.gsis_id, { rank, abbreviation: row.pos_abb, team: row.team });
}
const roster = JSON.parse(readFileSync(ROSTER_FILE, "utf8"));
let updated = 0;
for (const record of roster) {
  const depth = best.get(record.player_id);
  if (depth && depth.team === record.team) {
    record.depth_chart_position = depth.abbreviation; record.depth_chart_rank = depth.rank; record.starter = depth.rank === 1; updated += 1;
  } else if (record.depth_chart_rank !== null || record.starter) {
    record.depth_chart_rank = null; record.starter = false;
  }
}
writeFileSync(ROSTER_FILE, `${JSON.stringify(roster, null, 2)}\n`);
console.log(JSON.stringify({ season, teams: Object.keys(teams).length, snapshot: Object.values(latest).sort().at(-1), slotRows: current.length, rosterDepthUpdated: updated }));
