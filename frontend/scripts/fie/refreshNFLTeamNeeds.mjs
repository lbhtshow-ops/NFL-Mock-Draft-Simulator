// Build LBHT team needs from public NFL facts (nflverse): current starters, injured reserve,
// age, rookie-contract timing, 2025-26 production and play quality (Pro Football Reference advanced
// stats and NFL Next Gen Stats as published by nflverse), offensive-line pass protection and run
// blocking, games missed to injury, career honors and depth. Weekly, alongside the roster and depth refresh.
//
// Output: src/data/footballIntelligence/nfl/teamNeeds/team-needs.json
//   per team (nflverse code) and position group: need 1-10 (higher = bigger need) and plain reasons.
// Internal measures (production percentiles) are used only to choose reasons; no player grade or
// number about a player is written.
//
// Veteran contract terms are not used (OverTheCap data needs a license). Rookie contracts are
// derived from public draft facts: drafted players sign 4-year deals (first-round picks carry a
// fifth-year option); undrafted players usually sign 3-year deals.
//
// Usage (from frontend/): node scripts/fie/refreshNFLTeamNeeds.mjs [--dir <folder with cached csv files>]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const dirIndex = args.indexOf("--dir");
const SEASON = 2026;
const DRAFT_SEASON = SEASON + 1;
const OUTPUT = "src/data/footballIntelligence/nfl/teamNeeds/team-needs.json";
const DEPTH = "src/data/footballIntelligence/nfl/depthCharts/depth-charts.json";
const FILES = {
  roster: `rosters/roster_${SEASON}.csv`,
  picks: "draft_picks/draft_picks.csv",
  stats: `stats_player/stats_player_reg_${SEASON}.csv`,
  statsPrev: `stats_player/stats_player_reg_${SEASON - 1}.csv`,
  snaps: `snap_counts/snap_counts_${SEASON}.csv`,
  defAdv: "pfr_advstats/advstats_season_def.csv",
  passAdv: "pfr_advstats/advstats_season_pass.csv",
  rushAdv: "pfr_advstats/advstats_season_rush.csv",
  recAdv: "pfr_advstats/advstats_season_rec.csv",
  ngsPass: "nextgen_stats/ngs_passing.csv",
  ngsRec: "nextgen_stats/ngs_receiving.csv",
  ngsRush: "nextgen_stats/ngs_rushing.csv",
  injuries: `injuries/injuries_${SEASON}.csv`,
  injuriesPrev: `injuries/injuries_${SEASON - 1}.csv`,
};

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
async function load(key) {
  if (dirIndex >= 0) return parseCsv(readFileSync(path.join(args[dirIndex + 1], path.basename(FILES[key])), "utf8"));
  const url = `https://github.com/nflverse/nflverse-data/releases/download/${FILES[key]}`;
  const response = await fetch(url, { headers: { "User-Agent": "research-client/0.1" } });
  if (!response.ok) throw new Error(`${key} download HTTP ${response.status}`);
  return parseCsv(await response.text());
}

const KEYS = ["roster", "picks", "stats", "statsPrev", "snaps", "defAdv", "passAdv", "rushAdv", "recAdv", "ngsPass", "ngsRec", "ngsRush", "injuries", "injuriesPrev"];
const [rosterRows, pickRows, statRows, statPrevRows, snapRows, defAdvRows, passAdvRows, rushAdvRows, recAdvRows, ngsPassRows, ngsRecRows, ngsRushRows, injuryRows, injuryPrevRows] = await Promise.all(KEYS.map(load));
const depth = JSON.parse(readFileSync(DEPTH, "utf8"));

// Latest roster listing per player.
const latestWeek = Math.max(...rosterRows.map((r) => Number(r.week) || 0));
const roster = new Map();
for (const r of rosterRows) {
  const w = Number(r.week) || 0;
  if (r.gsis_id && (!roster.has(r.gsis_id) || w > roster.get(r.gsis_id).w)) roster.set(r.gsis_id, { ...r, w });
}
const current = [...roster.values()].filter((r) => r.w === latestWeek);
const roundOf = new Map(pickRows.filter((p) => p.gsis_id).map((p) => [p.gsis_id, Number(p.round) || null]));
// Career honors (Pro Football Reference via nflverse draft facts): a proven player's down stretch counts less.
const honors = new Map(pickRows.filter((p) => p.gsis_id).map((p) => [p.gsis_id, { probowls: Number(p.probowls) || 0, allpro: Number(p.allpro) || 0 }]));
const stats = new Map(statRows.map((s) => [s.player_id, s]));
const statsPrev = new Map(statPrevRows.map((s) => [s.player_id, s]));
const snaps = new Map();
for (const s of snapRows) {
  if (s.game_type && s.game_type !== "REG") continue;
  const entry = snaps.get(s.pfr_player_id) || { games: 0, share: 0 };
  const share = Math.max(Number(s.offense_pct) || 0, Number(s.defense_pct) || 0);
  if (share > 0) { entry.games += 1; entry.share += share; }
  snaps.set(s.pfr_player_id, entry);
}
const snapShare = (r) => { const s = snaps.get(r?.pfr_id); return s?.games ? s.share / s.games : 0; };
const snapGames = (r) => snaps.get(r?.pfr_id)?.games || 0;
const num = (v) => Number(v) || 0;
const has = (v) => v !== "" && v != null && v !== "NA" && Number.isFinite(Number(v));

// Season-level advanced stats per player. A player traded mid-season has a combined "2TM" row and
// per-team rows; the row with the most games is the season total.
function bySeasonAndId(rows, idKey, seasonKey = "season", gamesKey = "g") {
  const map = new Map();
  for (const r of rows) {
    const key = `${r[seasonKey]}:${r[idKey]}`; if (!r[idKey]) continue;
    const prev = map.get(key); if (!prev || num(r[gamesKey]) > num(prev[gamesKey])) map.set(key, r);
  }
  return map;
}
const defAdv = bySeasonAndId(defAdvRows, "pfr_id");
const rushAdv = bySeasonAndId(rushAdvRows, "pfr_id");
const recAdv = bySeasonAndId(recAdvRows, "pfr_id");
// Next Gen Stats: week 0 is the regular-season total.
const ngsSeason = (rows) => new Map(rows.filter((r) => r.season_type === "REG" && Number(r.week) === 0).map((r) => [`${r.season}:${r.player_gsis_id}`, r]));
const ngsPass = ngsSeason(ngsPassRows), ngsRec = ngsSeason(ngsRecRows), ngsRush = ngsSeason(ngsRushRows);
const passAdv = new Map(passAdvRows.map((r) => [`${r.season}:${r.pfr_id}`, r]));

// Games a player was ruled out of (regular season injury reports).
function gamesOut(rows) {
  const out = new Map();
  for (const r of rows) if (r.game_type === "REG" && r.report_status === "Out" && r.gsis_id) out.set(r.gsis_id, (out.get(r.gsis_id) || 0) + 1);
  return out;
}
const outNow = gamesOut(injuryRows), outPrev = gamesOut(injuryPrevRows);

// Offensive line, team level (no public per-lineman measure): how often the team's quarterbacks were
// pressured, and rushing yards before contact. Percentiles among the 32 teams, two seasons together.
function teamLine(season) {
  const pass = {}, rush = {};
  for (const r of passAdvRows) {
    if (Number(r.season) !== season || !r.team || r.team === "2TM") continue;
    const t = (pass[r.team] ||= { pressured: 0, dropbacks: 0 });
    t.pressured += num(r.times_pressured); t.dropbacks += num(r.pass_attempts) + num(r.scrambles);
  }
  for (const r of rushAdvRows) {
    if (Number(r.season) !== season || !r.tm || r.tm === "2TM") continue;
    const t = (rush[r.tm] ||= { ybc: 0, att: 0 });
    t.ybc += num(r.ybc); t.att += num(r.att);
  }
  return { pass, rush };
}
const LINE = { [SEASON]: teamLine(SEASON), [SEASON - 1]: teamLine(SEASON - 1) };
function teamPct(values, team, higherIsBetter) {
  const entries = Object.entries(values).filter(([, v]) => Number.isFinite(v));
  if (entries.length < 24 || !Number.isFinite(values[team])) return null;
  const v = values[team]; const below = entries.filter(([, x]) => (higherIsBetter ? x < v : x > v)).length;
  return below / (entries.length - 1);
}
function lineProfile(team) {
  const pressure = [], runBlock = []; let pressureRate = null;
  for (const season of [SEASON, SEASON - 1]) {
    const { pass, rush } = LINE[season];
    const rate = Object.fromEntries(Object.entries(pass).filter(([, t]) => t.dropbacks >= 150).map(([k, t]) => [k, t.pressured / t.dropbacks]));
    const ybc = Object.fromEntries(Object.entries(rush).filter(([, t]) => t.att >= 120).map(([k, t]) => [k, t.ybc / t.att]));
    const p = teamPct(rate, team, false); if (p != null) pressure.push(p);
    const b = teamPct(ybc, team, true); if (b != null) runBlock.push(b);
    if (season === SEASON && Number.isFinite(rate[team])) pressureRate = rate[team];
  }
  const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  return { pass: avg(pressure), run: avg(runBlock), pressureRate };
}

const GROUPS = ["QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "DT", "LB", "CB", "S"];
const SLOTS = { QB: 1, RB: 1, WR: 3, TE: 1, OT: 2, IOL: 3, EDGE: 2, DT: 2, LB: 2, CB: 3, S: 2 };
const AGING = { QB: 36, RB: 29, WR: 31, TE: 31, OT: 33, IOL: 33, EDGE: 31, DT: 31, LB: 30, CB: 30, S: 31 };
const LABEL = { QB: "quarterback", RB: "running back", WR: "receiver", TE: "tight end", OT: "tackle", IOL: "interior lineman", EDGE: "edge rusher", DT: "defensive tackle", LB: "linebacker", CB: "cornerback", S: "safety" };
const RESERVE = { R01: "injured reserve", R48: "injured reserve", R04: "the PUP list", R05: "the non-football injury list" };

// An "OLB" is an edge rusher or an off-ball linebacker. Coverage targets tell them apart: off-ball linebackers
// are targeted dozens of times a season, edge rushers almost never. Falls back to pass-rush output without data.
function olbRole(r) {
  const a = defAdv.get(`${SEASON}:${r?.pfr_id}`) || defAdv.get(`${SEASON - 1}:${r?.pfr_id}`);
  if (!a || num(a.g) < 4) return null;
  if (num(a.tgt) >= 15) return "LB";
  if (num(a.tgt) <= 8) return "EDGE";
  return null;
}
function pressureRate(id, r) { const s = stats.get(id); const g = snapGames(r) || num(s?.games) || 1; return s ? (num(s.def_sacks) + 0.5 * num(s.def_qb_hits) + 0.5 * num(s.def_tackles_for_loss)) / g : 0; }
function groupOfSlot(slot, id, teamHasDE) {
  const a = slot.abbreviation;
  if (a === "QB") return "QB"; if (a === "RB") return "RB"; if (a === "WR") return "WR"; if (a === "TE") return "TE";
  if (a === "LT" || a === "RT") return "OT"; if (["LG", "C", "RG"].includes(a)) return "IOL";
  // Front seven: the player's own listed position decides (a 3-4 "DE" slot is often an interior lineman).
  const own = roster.get(id)?.depth_chart_position;
  if (["LDE", "RDE", "LDT", "RDT", "NT", "SLB", "WLB", "LILB", "RILB", "MLB"].includes(a)) {
    if (own === "DT" || own === "NT") return "DT";
    if (own === "DE") return "EDGE";
    if (own === "ILB" || own === "MLB") return "LB";
    if (own === "OLB") return olbRole(roster.get(id)) || (!teamHasDE || pressureRate(id, roster.get(id)) >= 0.35 ? "EDGE" : "LB");
    return ["LDE", "RDE"].includes(a) ? "EDGE" : ["LDT", "RDT", "NT"].includes(a) ? "DT" : "LB";
  }
  if (["LCB", "RCB", "NB"].includes(a)) return "CB"; if (a === "SS" || a === "FS") return "S";
  return null;
}
function groupOfPlayer(r) {
  const p = r.depth_chart_position || r.position;
  if (p === "QB") return "QB"; if (p === "RB" || p === "FB") return p === "RB" ? "RB" : null; if (p === "WR") return "WR"; if (p === "TE") return "TE";
  if (p === "T") return "OT"; if (p === "G" || p === "C") return "IOL";
  if (p === "DE") return "EDGE";
  if (p === "OLB") return olbRole(r) || (pressureRate(r.gsis_id, r) >= 0.3 ? "EDGE" : "LB"); if (p === "DT" || p === "NT") return "DT"; if (p === "ILB" || p === "MLB" || p === "LB") return "LB";
  if (p === "CB") return "CB"; if (["S", "FS", "SS"].includes(p)) return "S"; return null;
}

// Production measure per group (internal; higher is better). Null where public data says little (OL).
function production(group, id, r, source = stats) {
  const s = source.get(id); if (!s) return null;
  const g = source === stats ? (snapGames(r) || num(s.games)) : num(s.games);
  if (group === "QB") { const plays = num(s.attempts) + num(s.sacks_suffered); return plays >= 150 ? num(s.passing_epa) / plays : null; }
  if (group === "RB") { return num(s.carries) >= 60 ? (num(s.rushing_epa) + num(s.receiving_epa)) / (num(s.carries) + num(s.targets)) : null; }
  if (group === "WR" || group === "TE") { return num(s.targets) >= 30 ? num(s.receiving_epa) / num(s.targets) + 0.5 * num(s.target_share) : null; }
  if (group === "EDGE" || group === "DT") return g >= 6 ? pressureRate(id, r) : null;
  if (group === "LB") return g >= 6 ? (num(s.def_tackles_for_loss) + num(s.def_sacks) + num(s.def_pass_defended) + 2 * num(s.def_interceptions)) / g : null;
  if (group === "CB" || group === "S") return g >= 6 ? (num(s.def_pass_defended) + 2 * num(s.def_interceptions)) / g : null;
  return null;
}

const ageAt = (birth) => { if (!birth) return null; const b = new Date(birth); const ref = new Date(`${DRAFT_SEASON}-09-01`); return (ref - b) / (365.25 * 864e5); };
function rookieDealEnd(r) {
  const rookieYear = Number(r.rookie_year || r.entry_year); if (!rookieYear) return null;
  if (!r.draft_number) return { end: rookieYear + 2, option: false };
  const round = roundOf.get(r.gsis_id) || (Number(r.draft_number) <= 32 ? 1 : 2);
  return { end: rookieYear + 3, option: round === 1 };
}

// Starters per team and group from the depth chart.
const teams = {};
for (const [team, chart] of Object.entries(depth.teams)) {
  const slots = chart.units.filter((u) => u.unit !== "Special Teams").flatMap((u) => u.slots);
  const teamHasDE = slots.some((s) => s.abbreviation === "LDE" || s.abbreviation === "RDE");
  const starters = Object.fromEntries(GROUPS.map((g) => [g, []]));
  for (const slot of slots) {
    const first = slot.players.find((p) => roster.get(p.id)?.status_description_abbr === "A01" || roster.get(p.id)?.status === "ACT");
    if (!first) continue;
    const group = groupOfSlot(slot, first.id, teamHasDE);
    if (group && !starters[group].some((s) => s.id === first.id) && starters[group].length < SLOTS[group]) starters[group].push({ id: first.id, name: first.name });
  }
  teams[team] = { starters };
}

// Starters are the players who carried the role this season (most snaps), so an injured starter is
// still the starter and his fill-in is not judged as the long-term answer. Newcomers without
// snaps are taken from the current depth chart.
for (const [team, t] of Object.entries(teams)) {
  const teamRoster = current.filter((r) => r.team === team && (r.status_description_abbr === "A01" || RESERVE[r.status_description_abbr]));
  for (const g of GROUPS) {
    // Ranked by share of snaps in the games each player played, so a starter who missed games or arrived
    // mid-season is not displaced by his fill-in; a current depth-chart starter qualifies with fewer games.
    const charted = new Set(t.starters[g].map((s) => s.id));
    const regulars = teamRoster.filter((r) => groupOfPlayer(r) === g && snapShare(r) >= 0.45 && (snapGames(r) >= 4 || (charted.has(r.gsis_id) && snapGames(r) >= 1)))
      .sort((a, b) => snapShare(b) - snapShare(a) || snapGames(b) - snapGames(a)).slice(0, SLOTS[g]);
    const list = regulars.map((r) => ({ id: r.gsis_id, name: r.full_name, injured: Boolean(RESERVE[r.status_description_abbr]) }));
    for (const s of t.starters[g]) if (list.length < SLOTS[g] && !list.some((x) => x.id === s.id)) list.push({ ...s, injured: false });
    t.starters[g] = list;
  }
}

// Play-quality measures per group (internal; each returns higher-is-better or null when the sample is too small).
// Box-score production is one measure; advanced stats add how well the player actually played the snaps.
const MEASURES = {
  QB: [
    (season, r) => production("QB", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const n = ngsPass.get(`${season}:${r.gsis_id}`); return n && num(n.attempts) >= 150 && has(n.completion_percentage_above_expectation) ? num(n.completion_percentage_above_expectation) : null; },
    (season, r) => { const a = passAdv.get(`${season}:${r.pfr_id}`); return a && num(a.pass_attempts) >= 150 && has(a.on_tgt_pct) ? num(a.on_tgt_pct) : null; },
  ],
  RB: [
    (season, r) => production("RB", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const n = ngsRush.get(`${season}:${r.gsis_id}`); return n && num(n.rush_attempts) >= 60 && has(n.rush_yards_over_expected_per_att) ? num(n.rush_yards_over_expected_per_att) : null; },
    (season, r) => { const a = rushAdv.get(`${season}:${r.pfr_id}`); return a && num(a.att) >= 60 ? num(a.brk_tkl) / num(a.att) : null; },
  ],
  WR: [
    (season, r) => production("WR", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const a = recAdv.get(`${season}:${r.pfr_id}`); return a && num(a.tgt) >= 30 && has(a.rat) ? num(a.rat) : null; },
    (season, r) => { const a = recAdv.get(`${season}:${r.pfr_id}`); return a && num(a.tgt) >= 30 && has(a.drop_percent) ? -num(a.drop_percent) : null; },
    (season, r) => { const n = ngsRec.get(`${season}:${r.gsis_id}`); return n && num(n.targets) >= 30 && has(n.avg_yac_above_expectation) ? num(n.avg_yac_above_expectation) : null; },
  ],
  EDGE: [
    (season, r) => production("EDGE", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.g) >= 6 ? num(a.prss) / num(a.g) : null; },
  ],
  LB: [
    (season, r) => production("LB", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.comb) >= 30 && has(a.m_tkl_percent) ? -num(a.m_tkl_percent) : null; },
    (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.tgt) >= 15 && has(a.rat) ? -num(a.rat) : null; },
  ],
  CB: [
    (season, r) => production("CB", r.gsis_id, r, season === SEASON ? stats : statsPrev),
    (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.tgt) >= 20 && has(a.rat) ? -num(a.rat) : null; },
    (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.tgt) >= 20 && has(a.yds_tgt) ? -num(a.yds_tgt) : null; },
  ],
};
MEASURES.TE = MEASURES.WR;
MEASURES.DT = MEASURES.EDGE;
MEASURES.S = [...MEASURES.CB, (season, r) => { const a = defAdv.get(`${season}:${r.pfr_id}`); return a && num(a.comb) >= 20 && has(a.m_tkl_percent) ? -num(a.m_tkl_percent) : null; }];

// League-wide percentiles among starters, per measure and season; the player's quality is the mean of the
// measures he has, and two seasons together are steadier than one.
function buildPools(season) {
  const pools = Object.fromEntries(GROUPS.map((g) => [g, (MEASURES[g] || []).map(() => [])]));
  for (const t of Object.values(teams)) for (const g of GROUPS) for (const s of t.starters[g]) {
    const r = roster.get(s.id); if (!r) continue;
    (MEASURES[g] || []).forEach((m, i) => { const v = m(season, r); if (v != null && Number.isFinite(v)) pools[g][i].push(v); });
  }
  for (const g of GROUPS) for (const list of pools[g]) list.sort((a, b) => a - b);
  return pools;
}
const POOLS = { [SEASON]: buildPools(SEASON), [SEASON - 1]: buildPools(SEASON - 1) };
// Offense: efficiency (expected points per play, the first measure) decides, because accuracy, drops and
// yards-over-expected reflect style and role as much as quality; the other measures can only soften a weak
// efficiency number (a down year). Defense: box scores say little, so every measure counts equally.
const EFFICIENCY_LED = new Set(["QB", "RB", "WR", "TE"]);
function productionPercentile(g, id, r) {
  const blends = [], primaries = [];
  for (const season of [SEASON, SEASON - 1]) {
    const parts = [];
    (MEASURES[g] || []).forEach((m, i) => {
      const v = m(season, r); const list = POOLS[season][g][i];
      if (v == null || !Number.isFinite(v) || list.length < 12) { if (i === 0) parts.primaryMissing = true; return; }
      let k = 0; while (k < list.length && list[k] <= v) k += 1;
      if (i === 0) primaries.push(k / list.length);
      parts.push(k / list.length);
    });
    if (parts.length) blends.push(parts.reduce((a, b) => a + b, 0) / parts.length);
  }
  if (!blends.length) return null;
  const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const blend = avg(blends);
  if (!EFFICIENCY_LED.has(g) || !primaries.length) return { pct: blend, seasons: blends.length };
  const primary = avg(primaries);
  // A weak efficiency number the other measures do not confirm is treated as middle of the pack.
  const softened = primary <= 0.25 && blend > 0.35;
  return { pct: softened ? 0.4 : primary, seasons: primaries.length, softened };
}

const out = {};
const pct = (x) => `${Math.round(x * 100)}%`;
for (const [team, { starters }] of Object.entries(teams)) {
  const teamRoster = current.filter((r) => r.team === team);
  const line = lineProfile(team);
  out[team] = {};
  for (const g of GROUPS) {
    // Each reason carries a weight so the strongest one is listed first (Good Fits shows the first).
    const reasons = []; let concern = 0; let injuryConcern = 0;
    const say = (weight, text) => reasons.push({ weight, text });
    const list = starters[g];
    const missing = SLOTS[g] - list.length;
    if (missing > 0) { concern += missing * 2.5; say(missing * 2.5, "Fewer established starters than starting spots"); }
    for (const s of list) {
      const r = roster.get(s.id); if (!r) continue;
      const age = ageAt(r.birth_date); const aging = age != null && age >= AGING[g];
      const honor = honors.get(r.gsis_id) || { probowls: 0, allpro: 0 };
      const proven = honor.allpro >= 1 || honor.probowls >= 2;
      const honorText = honor.allpro >= 1 ? `${honor.allpro > 1 ? `a ${honor.allpro}-time` : "an"} All-Pro` : `a ${honor.probowls}-time Pro Bowler`;
      if (s.injured) {
        // Most players on injured reserve return the next season, so this is a modest signal unless age adds to it.
        const weight = aging ? 1.25 : 0.5; injuryConcern += weight;
        say(weight + 1, `Starter ${r.full_name} is on ${RESERVE[r.status_description_abbr]}${aging ? ` and will be ${Math.floor(age)} next season` : ""}`);
      }
      if (aging) { concern += 1.5; if (!s.injured) say(1.5, `Starting ${LABEL[g]} ${r.full_name} will be ${Math.floor(age)} next season`); }
      // Games ruled out on injury reports: missing time in both seasons points to a durability concern.
      const missedNow = outNow.get(r.gsis_id) || 0, missedPrev = outPrev.get(r.gsis_id) || 0;
      if (!s.injured && missedNow >= 4 && missedPrev >= 4) { const w = aging ? 1.25 : 0.75; concern += w; say(w + 0.5, `${r.full_name} has missed significant time to injuries in each of the last two seasons (${missedNow} games this season)`); }
      else if (!s.injured && missedNow >= 5) { const w = aging ? 0.75 : 0.25; concern += w; say(w + 0.25, `${r.full_name} missed ${missedNow} games to injuries this season`); }
      const deal = rookieDealEnd(r);
      if (deal && deal.end === SEASON) {
        if (deal.option) { concern += 0.4; say(0.4, `${r.full_name}'s rookie deal reaches its fifth-year-option point after this season`); }
        else { concern += 1; say(1, `${r.full_name}'s rookie contract ends after this season`); }
      }
      const prod = productionPercentile(g, s.id, r);
      // A recent first- or second-round pick still has time to develop, and a proven player (All-Pro, or
      // two or more Pro Bowls) who is not aging is more likely having a down stretch, so both count less.
      const recentHighPick = Number(r.rookie_year) >= SEASON - 2 && (roundOf.get(r.gsis_id) || 9) <= 2;
      const span = prod?.seasons === 2 ? "play over the last two seasons" : "2026 play";
      if (prod && prod.pct <= 0.25) {
        const w = recentHighPick ? 0.75 : proven && !aging ? 1 : 2; concern += w;
        const note = recentHighPick ? " (a recent early-round pick still developing)" : proven && !aging ? `, though he is ${honorText}` : "";
        say(w + 0.5, `${r.full_name}'s ${span} ranks in the bottom quarter of NFL starters at ${LABEL[g]}${note}`);
      } else if (prod && prod.pct <= 0.5) {
        const w = proven && !aging ? 0.25 : 0.5; concern += w;
        if (prod.softened) say(0.35, `${r.full_name}'s efficiency has dipped, but his other measures held up, so it may be a down stretch`);
        else if (!recentHighPick) say(0.35, `${r.full_name}'s ${span} ranks in the bottom half of NFL starters at ${LABEL[g]}`);
      }
      else if (prod && prod.pct >= 0.75) concern -= 1;
      if (!prod && !r.draft_number && Number(r.years_exp) <= 3) concern += 0.5;
    }
    // Offensive line: team pass protection and run blocking (no public per-lineman measure).
    if (g === "OT" || g === "IOL") {
      const passWeight = g === "OT" ? 1.5 : 1, runWeight = g === "IOL" ? 1.25 : 0.75;
      if (line.pass != null && line.pass <= 0.25) { concern += passWeight; say(passWeight + 0.5, `The team's quarterbacks were pressured on ${line.pressureRate != null ? pct(line.pressureRate) + " of dropbacks" : "a high share of dropbacks"}, among the most in the NFL`); }
      else if (line.pass != null && line.pass >= 0.75) concern -= passWeight / 2;
      if (line.run != null && line.run <= 0.25) { concern += runWeight; say(runWeight + 0.4, "The team's runners gained among the fewest yards before contact in the NFL, a sign of weak run blocking"); }
      else if (line.run != null && line.run >= 0.75) concern -= runWeight / 2;
    }
    // A young first- or second-round player behind the starters eases the need.
    const youngBackup = teamRoster.find((r) => groupOfPlayer(r) === g && !list.some((s) => s.id === r.gsis_id)
      && Number(r.rookie_year) >= SEASON - 1 && (roundOf.get(r.gsis_id) || 9) <= 2 && (r.status_description_abbr === "A01" || RESERVE[r.status_description_abbr]));
    if (youngBackup) { concern -= 1; say(0.3, `Young early-round pick ${youngBackup.full_name} is developing behind the starters`); }
    // Depth: no backup who has played meaningful snaps this season.
    const backups = teamRoster.filter((r) => groupOfPlayer(r) === g && !list.some((s) => s.id === r.gsis_id) && r.status_description_abbr === "A01" && snapGames(r) >= 4 && snapShare(r) >= 0.2);
    if (!backups.length && !youngBackup && g !== "QB") { concern += 0.5; say(0.5, "Little experienced depth behind the starters"); }
    const scale = SLOTS[g] === 1 ? (g === "QB" ? 2 : 1.6) : Math.max(0.6, 2 / SLOTS[g]);
    const need = Math.max(1, Math.min(10, Math.round(3 + concern * scale + injuryConcern)));
    out[team][g] = { need, reasons: reasons.sort((x, y) => y.weight - x.weight).slice(0, 4).map((x) => x.text) };
  }
}

mkdirSync(path.dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify({
  contract: "LBHT_TEAM_NEEDS", version: 1, season: SEASON, draftSeason: DRAFT_SEASON, throughWeek: latestWeek,
  retrievedOn: new Date().toLocaleDateString("en-CA"),
  source: { name: "nflverse", url: "https://github.com/nflverse/nflverse-data", note: "Rosters, injured reserve, injury reports, birth dates, draft facts and career honors, 2025-26 stats, 2026 snap counts, Pro Football Reference advanced stats and NFL Next Gen Stats. Veteran contract terms not included." },
  method: "Need 1-10 per position group from this season's starters (snap counts; depth chart for newcomers), injured starters, games missed to injury, age, rookie-contract timing, depth, and 2025-26 production and play quality relative to other NFL starters (coverage allowed, missed tackles, pressures, accuracy, yards over expected, drops); offensive line from team pass protection and run blocking. Proven players' down stretches and young early-round players count less. Higher = bigger need.",
  teams: out,
})}\n`);
const flat = Object.values(out).flatMap((t) => Object.values(t).map((x) => x.need));
const dist = flat.reduce((m, n) => (m[n] = (m[n] || 0) + 1, m), {});
console.log(`Wrote ${OUTPUT}: ${Object.keys(out).length} teams, week ${latestWeek}. Need distribution:`, JSON.stringify(dist));
