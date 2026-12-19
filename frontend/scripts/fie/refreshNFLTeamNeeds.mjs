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
import { gunzipSync } from "node:zlib";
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
  snapsPrev: `snap_counts/snap_counts_${SEASON - 1}.csv`,
  defAdv: "pfr_advstats/advstats_season_def.csv",
  passAdv: "pfr_advstats/advstats_season_pass.csv",
  rushAdv: "pfr_advstats/advstats_season_rush.csv",
  recAdv: "pfr_advstats/advstats_season_rec.csv",
  ngsPass: "nextgen_stats/ngs_passing.csv",
  ngsRec: "nextgen_stats/ngs_receiving.csv",
  ngsRush: "nextgen_stats/ngs_rushing.csv",
  injuries: `injuries/injuries_${SEASON}.csv`,
  injuriesPrev: `injuries/injuries_${SEASON - 1}.csv`,
  pbp: `pbp/play_by_play_${SEASON}.csv.gz`,
  pbpPrev: `pbp/play_by_play_${SEASON - 1}.csv.gz`,
};

// Play-by-play is large (about 370 columns), so only the columns used here are kept.
const PBP_COLUMNS = ["game_id", "run_location", "run_gap", "success", "season_type", "posteam", "qb_dropback", "sack", "qb_hit", "rush", "qb_scramble", "qb_kneel", "yards_gained", "two_point_attempt", "aborted_play", "penalty_team", "penalty_type", "penalty_player_id"];
function splitCsvLine(line) {
  const out = []; let field = ""; let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) { if (ch === '"' && line[i + 1] === '"') { field += '"'; i += 1; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"') quoted = true; else if (ch === ",") { out.push(field); field = ""; } else field += ch;
  }
  out.push(field); return out;
}
async function loadPbp(key) {
  let buffer;
  if (dirIndex >= 0) buffer = readFileSync(path.join(args[dirIndex + 1], path.basename(FILES[key])));
  else {
    const response = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/${FILES[key]}`, { headers: { "User-Agent": "research-client/0.1" } });
    if (!response.ok) throw new Error(`${key} download HTTP ${response.status}`);
    buffer = Buffer.from(await response.arrayBuffer());
  }
  const lines = gunzipSync(buffer).toString("utf8").split(/\r?\n/);
  const header = splitCsvLine(lines[0]); const index = PBP_COLUMNS.map((c) => header.indexOf(c));
  if (index.some((i) => i < 0)) throw new Error(`${key}: missing play-by-play columns`);
  const rows = [];
  for (let k = 1; k < lines.length; k += 1) {
    if (!lines[k]) continue; const cells = splitCsvLine(lines[k]); if (cells.length !== header.length) continue;
    rows.push(Object.fromEntries(PBP_COLUMNS.map((c, i) => [c, cells[index[i]]])));
  }
  return rows;
}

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

const KEYS = ["roster", "picks", "stats", "statsPrev", "snaps", "snapsPrev", "defAdv", "passAdv", "rushAdv", "recAdv", "ngsPass", "ngsRec", "ngsRush", "injuries", "injuriesPrev"];
const [rosterRows, pickRows, statRows, statPrevRows, snapRows, snapPrevRows, defAdvRows, passAdvRows, rushAdvRows, recAdvRows, ngsPassRows, ngsRecRows, ngsRushRows, injuryRows, injuryPrevRows] = await Promise.all(KEYS.map(load));
const [pbpRows, pbpPrevRows] = await Promise.all(["pbp", "pbpPrev"].map(loadPbp));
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
// Play-by-play (regular season): sacks plus quarterback hits per dropback, and a run-blocking measure that
// credits the line for the first yards of each designed run (losses count extra, long gains are capped).
function pbpLine(rows) {
  const pass = {}, run = {};
  for (const r of rows) {
    if (r.season_type !== "REG" || !r.posteam || r.two_point_attempt === "1" || r.aborted_play === "1") continue;
    if (r.qb_dropback === "1") { const t = (pass[r.posteam] ||= { dropbacks: 0, hits: 0 }); t.dropbacks += 1; if (r.sack === "1" || r.qb_hit === "1") t.hits += 1; }
    if (r.rush === "1" && r.qb_scramble !== "1" && r.qb_kneel !== "1") {
      const y = Number(r.yards_gained); if (!Number.isFinite(y)) continue;
      const credit = y < 0 ? 1.2 * y : y <= 4 ? y : y <= 10 ? 4 + 0.5 * (y - 4) : 7;
      const t = (run[r.posteam] ||= { credit: 0, runs: 0 }); t.credit += credit; t.runs += 1;
    }
  }
  return { hitRate: Object.fromEntries(Object.entries(pass).filter(([, t]) => t.dropbacks >= 150).map(([k, t]) => [k, t.hits / t.dropbacks])),
    lineYards: Object.fromEntries(Object.entries(run).filter(([, t]) => t.runs >= 120).map(([k, t]) => [k, t.credit / t.runs])) };
}
const PBP = { [SEASON]: pbpLine(pbpRows), [SEASON - 1]: pbpLine(pbpPrevRows) };
// Time to throw (Next Gen Stats, attempt-weighted per team): a quarterback who holds the ball invites pressure
// the line is not responsible for.
function timeToThrow(season) {
  const t = {};
  for (const r of ngsPassRows) {
    if (Number(r.season) !== season || r.season_type !== "REG" || Number(r.week) !== 0 || !has(r.avg_time_to_throw)) continue;
    const e = (t[r.team_abbr] ||= { w: 0, sum: 0 }); e.w += num(r.attempts); e.sum += num(r.attempts) * num(r.avg_time_to_throw);
  }
  return Object.fromEntries(Object.entries(t).filter(([, e]) => e.w >= 150).map(([k, e]) => [k, e.sum / e.w]));
}
const TTT = { [SEASON]: timeToThrow(SEASON), [SEASON - 1]: timeToThrow(SEASON - 1) };
const LINE = { [SEASON]: teamLine(SEASON), [SEASON - 1]: teamLine(SEASON - 1) };

// Per-game offensive snap share by player (pfr id -> game id -> team and share), this season and last.
function gameShares(rows) {
  const byPlayer = new Map();
  for (const s of rows) {
    if (s.game_type && s.game_type !== "REG") continue;
    const share = Number(s.offense_pct) || 0; if (share <= 0) continue;
    if (!byPlayer.has(s.pfr_player_id)) byPlayer.set(s.pfr_player_id, new Map());
    byPlayer.get(s.pfr_player_id).set(s.game_id, { team: s.team, share });
  }
  return byPlayer;
}
const SHARES = { [SEASON]: gameShares(snapRows), [SEASON - 1]: gameShares(snapPrevRows) };
const weekOf = (gameId) => Number(String(gameId).split("_")[1]) || 0;

// Per team and game: dropbacks, sacks plus hits, and designed runs by lane. Lanes follow play-by-play
// run direction: off left tackle, left guard, the middle (center), right guard, right tackle.
const LANES = ["LT", "LG", "C", "RG", "RT"];
const LANE_TEXT = { LT: "left tackle", LG: "left guard", C: "the middle", RG: "right guard", RT: "right tackle" };
function laneOf(r) {
  if (r.run_location === "middle") return "C";
  if (r.run_location !== "left" && r.run_location !== "right") return null;
  if (r.run_gap === "tackle") return r.run_location === "left" ? "LT" : "RT";
  if (r.run_gap === "guard") return r.run_location === "left" ? "LG" : "RG";
  return null;
}
function gameLine(rows) {
  const games = {}; const league = Object.fromEntries(LANES.map((l) => [l, { runs: 0, success: 0 }]));
  for (const r of rows) {
    if (r.season_type !== "REG" || !r.posteam || !r.game_id || r.two_point_attempt === "1" || r.aborted_play === "1") continue;
    const team = (games[r.posteam] ||= new Map());
    if (!team.has(r.game_id)) team.set(r.game_id, { dropbacks: 0, hits: 0, lanes: Object.fromEntries(LANES.map((l) => [l, { runs: 0, success: 0 }])) });
    const g = team.get(r.game_id);
    if (r.qb_dropback === "1") { g.dropbacks += 1; if (r.sack === "1" || r.qb_hit === "1") g.hits += 1; }
    if (r.rush === "1" && r.qb_scramble !== "1" && r.qb_kneel !== "1") {
      const lane = laneOf(r); if (!lane) continue;
      const ok = r.success === "1" ? 1 : 0;
      g.lanes[lane].runs += 1; g.lanes[lane].success += ok; league[lane].runs += 1; league[lane].success += ok;
    }
  }
  return { games, league };
}
const GAMES = { [SEASON]: gameLine(pbpRows), [SEASON - 1]: gameLine(pbpPrevRows) };

// Run success behind one lineman: runs through his lane in games he played most snaps for this team
// (last season counts only if he played for the same team). Compared with the league rate for that lane.
function laneRecord(r, spot, team) {
  let runs = 0, success = 0, leagueRuns = 0, leagueSuccess = 0, seasons = 0;
  for (const season of [SEASON, SEASON - 1]) {
    const mine = SHARES[season].get(r.pfr_id); const teamGames = GAMES[season].games[team]; if (!mine || !teamGames) continue;
    let used = false;
    for (const [gameId, { team: t, share }] of mine) {
      if (t !== team || share < 0.5) continue; const g = teamGames.get(gameId); if (!g) continue;
      runs += g.lanes[spot].runs; success += g.lanes[spot].success; used = true;
    }
    if (used) { seasons += 1; leagueRuns += GAMES[season].league[spot].runs; leagueSuccess += GAMES[season].league[spot].success; }
  }
  if (runs < 40 || !leagueRuns) return null;
  const rate = success / runs, base = leagueSuccess / leagueRuns;
  return { runs, rate, base, seasons, z: (rate - base) / Math.sqrt((base * (1 - base)) / runs) };
}

// Protection with and without a lineman this season: games he did not play at all (after his first start
// for the team) against games he played most snaps.
function withWithout(r, team) {
  const mine = SHARES[SEASON].get(r.pfr_id); const teamGames = GAMES[SEASON].games[team]; if (!mine || !teamGames) return null;
  const played = [...mine].filter(([, v]) => v.team === team && v.share >= 0.5).map(([id]) => id);
  if (played.length < 4) return null;
  const first = Math.min(...played.map(weekOf));
  const missed = [...teamGames.keys()].filter((id) => !mine.has(id) && weekOf(id) > first);
  if (missed.length < 3) return null;
  const sum = (ids) => ids.reduce((t, id) => { const g = teamGames.get(id); if (g) { t.dropbacks += g.dropbacks; t.hits += g.hits; } return t; }, { dropbacks: 0, hits: 0 });
  const a = sum(played), b = sum(missed); if (a.dropbacks < 100 || b.dropbacks < 60) return null;
  const withRate = a.hits / a.dropbacks, withoutRate = b.hits / b.dropbacks;
  const pooled = (a.hits + b.hits) / (a.dropbacks + b.dropbacks);
  const z = (withoutRate - withRate) / Math.sqrt(pooled * (1 - pooled) * (1 / a.dropbacks + 1 / b.dropbacks));
  return { games: missed.length, withRate, withoutRate, z };
}

// Offensive-line penalties by player (this season): false starts, holding, illegal hands and blocks.
const LINE_PENALTIES = new Set(["False Start", "Offensive Holding", "Illegal Use of Hands", "Illegal Block Above the Waist"]);
const linePenalties = new Map();
for (const r of pbpRows) {
  if (r.season_type !== "REG" || !LINE_PENALTIES.has(r.penalty_type) || !r.penalty_player_id || r.penalty_team !== r.posteam) continue;
  linePenalties.set(r.penalty_player_id, (linePenalties.get(r.penalty_player_id) || 0) + 1);
}
function teamPct(values, team, higherIsBetter) {
  const entries = Object.entries(values).filter(([, v]) => Number.isFinite(v));
  if (entries.length < 24 || !Number.isFinite(values[team])) return null;
  const v = values[team]; const below = entries.filter(([, x]) => (higherIsBetter ? x < v : x > v)).length;
  return below / (entries.length - 1);
}
function lineProfile(team) {
  const pass = [], run = []; let pressureRate = null; let slowThrow = null;
  const avg = (list) => (list.length ? list.reduce((x, y) => x + y, 0) / list.length : null);
  for (const season of [SEASON, SEASON - 1]) {
    const { pass: p, rush } = LINE[season];
    const rate = Object.fromEntries(Object.entries(p).filter(([, t]) => t.dropbacks >= 150).map(([k, t]) => [k, t.pressured / t.dropbacks]));
    const ybc = Object.fromEntries(Object.entries(rush).filter(([, t]) => t.att >= 120).map(([k, t]) => [k, t.ybc / t.att]));
    // Pass protection: pressure rate (Pro Football Reference) and sacks plus hits per dropback (play-by-play).
    const passParts = [teamPct(rate, team, false), teamPct(PBP[season].hitRate, team, false)].filter((x) => x != null);
    if (passParts.length) pass.push(avg(passParts));
    // Run blocking: yards before contact and the play-by-play line credit.
    const runParts = [teamPct(ybc, team, true), teamPct(PBP[season].lineYards, team, true)].filter((x) => x != null);
    if (runParts.length) run.push(avg(runParts));
    // Higher = slower to throw. The current quarterback matters, so this season's number is used when there is one.
    const ttt = teamPct(TTT[season], team, true); if (ttt != null && slowThrow == null) slowThrow = ttt;
    if (season === SEASON && Number.isFinite(rate[team])) pressureRate = rate[team];
  }
  return { pass: avg(pass), run: avg(run), pressureRate, slowThrow };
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
  // Ranked by share of snaps in the games each player played, so a starter who missed games or arrived
  // mid-season is not displaced by his fill-in; a current depth-chart starter qualifies with fewer games.
  const lists = {};
  for (const g of GROUPS) {
    const charted = new Set(t.starters[g].map((s) => s.id));
    const regulars = teamRoster.filter((r) => groupOfPlayer(r) === g && snapShare(r) >= 0.45 && (snapGames(r) >= 4 || (charted.has(r.gsis_id) && snapGames(r) >= 1)))
      .sort((a, b) => snapShare(b) - snapShare(a) || snapGames(b) - snapGames(a)).slice(0, SLOTS[g]);
    lists[g] = regulars.map((r) => ({ id: r.gsis_id, name: r.full_name, injured: Boolean(RESERVE[r.status_description_abbr]) }));
  }
  // The depth chart fills open spots. A hybrid listed in a second group (a safety at nickel, say) fills that
  // spot too, but is judged only once, in the group his snaps show he plays ("shared" skips him elsewhere).
  const placed = new Set(GROUPS.flatMap((g) => lists[g].map((s) => s.id)));
  for (const g of GROUPS) {
    for (const s of t.starters[g]) if (lists[g].length < SLOTS[g] && !lists[g].some((x) => x.id === s.id)) { lists[g].push({ ...s, injured: false, shared: placed.has(s.id) }); placed.add(s.id); }
    t.starters[g] = lists[g];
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
    const r = roster.get(s.id); if (!r || s.shared) continue;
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

// Each lineman's spot from the depth chart (the first line slot he is listed in).
const SPOT = new Map();
for (const chart of Object.values(depth.teams)) for (const unit of chart.units) for (const slot of unit.slots) {
  if (!LANES.includes(slot.abbreviation)) continue;
  for (const p of slot.players) if (!SPOT.has(p.id)) SPOT.set(p.id, slot.abbreviation);
}
const LANE_POOL = Object.entries(teams).flatMap(([team, t]) => [...t.starters.OT, ...t.starters.IOL].filter((s) => !s.shared)
  .map((s) => { const r = roster.get(s.id); const spot = SPOT.get(s.id); return r && spot ? laneRecord(r, spot, team)?.z : null; })).filter((z) => z != null);

// Penalty rates (flags per game) of every starting lineman, for comparison.
const PENALTY_POOL = Object.values(teams).flatMap((t) => [...t.starters.OT, ...t.starters.IOL]).filter((s) => !s.shared)
  .map((s) => { const r = roster.get(s.id); return r ? (linePenalties.get(r.gsis_id) || 0) / (snapGames(r) || 1) : null; }).filter((x) => x != null);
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
      const r = roster.get(s.id); if (!r || s.shared) continue;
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
      // Penalties say little about an established star, so proven linemen who are not aging are skipped.
      if ((g === "OT" || g === "IOL") && PENALTY_POOL.length >= 40 && !(proven && !aging)) {
        const flags = linePenalties.get(r.gsis_id) || 0; const games = snapGames(r) || 1;
        const rank = PENALTY_POOL.filter((x) => x < flags / games).length / PENALTY_POOL.length;
        if (flags >= 7 && rank >= 0.9) { concern += 0.5; say(0.9, `${r.full_name} has been flagged ${flags} times this season for false starts, holding or illegal blocks, among the most of NFL starting linemen`); }
      }
      if ((g === "OT" || g === "IOL") && SPOT.has(s.id)) {
        // Run success through his lane: a hint about his run blocking (the tight end and back share it).
        const spot = SPOT.get(s.id); const lane = LANE_POOL.length >= 40 ? laneRecord(r, spot, team) : null;
        if (lane) {
          const rank = LANE_POOL.filter((z) => z < lane.z).length / LANE_POOL.length;
          const developing = Number(r.rookie_year) >= SEASON - 2 && (roundOf.get(r.gsis_id) || 9) <= 2;
          if (lane.z <= -1.65 && rank <= 0.15 && !(proven && !aging)) {
            concern += developing ? 0.35 : 0.75;
            say(developing ? 0.6 : 1, `Runs off ${LANE_TEXT[spot]}, where ${r.full_name} lines up, succeeded on ${pct(lane.rate)} of carries ${lane.seasons === 2 ? "over the last two seasons" : "this season"}, against ${pct(lane.base)} across the NFL${developing ? " (a recent early-round pick still developing)" : ""}`);
          } else if (lane.z >= 1.65 && rank >= 0.85) concern -= 0.5;
        }
        // When he is out now or may be soon, how the protection held up without him shows what is at stake.
        const absenceMatters = s.injured || aging || missedNow >= 4 || (deal && deal.end === SEASON && !deal.option);
        const ww = absenceMatters ? withWithout(r, team) : null;
        if (ww && ww.withoutRate - ww.withRate >= 0.04 && ww.z >= 1.28) {
          concern += 0.5;
          say(0.85, `In the ${ww.games} games ${r.full_name} missed, the team's quarterbacks were sacked or hit on ${pct(ww.withoutRate)} of dropbacks, against ${pct(ww.withRate)} with him`);
        }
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
      if (line.pass != null && line.pass <= 0.25) {
        // A quarterback who holds the ball shares the blame; a quick-throwing one makes it more clearly the line.
        const slow = line.slowThrow != null && line.slowThrow >= 0.75, quick = line.slowThrow != null && line.slowThrow <= 0.25;
        const w = passWeight * (slow ? 0.5 : quick ? 1.25 : 1); concern += w;
        const rate = line.pressureRate != null ? `${pct(line.pressureRate)} of dropbacks` : "a high share of dropbacks";
        const note = slow ? ", though the quarterback holds the ball longer than most, which adds to it" : quick ? " despite a quick-throwing quarterback" : "";
        say(w + 0.5, `The team's quarterbacks were pressured on ${rate}, among the most in the NFL${note}`);
      }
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
  source: { name: "nflverse", url: "https://github.com/nflverse/nflverse-data", note: "Rosters, injured reserve, injury reports, birth dates, draft facts and career honors, 2025-26 stats, 2026 snap counts, Pro Football Reference advanced stats, NFL Next Gen Stats and play-by-play. Veteran contract terms not included." },
  method: "Need 1-10 per position group from this season's starters (snap counts; depth chart for newcomers), injured starters, games missed to injury, age, rookie-contract timing, depth, and 2025-26 production and play quality relative to other NFL starters (coverage allowed, missed tackles, pressures, accuracy, yards over expected, drops); offensive line from team pass protection (pressure rate, sacks and hits per dropback, adjusted for how long the quarterback holds the ball) and run blocking (yards before contact and line yards from play-by-play), plus each starting lineman's penalties. Proven players' down stretches and young early-round players count less. Higher = bigger need.",
  teams: out,
})}\n`);
const flat = Object.values(out).flatMap((t) => Object.values(t).map((x) => x.need));
const dist = flat.reduce((m, n) => (m[n] = (m[n] || 0) + 1, m), {});
console.log(`Wrote ${OUTPUT}: ${Object.keys(out).length} teams, week ${latestWeek}. Need distribution:`, JSON.stringify(dist));
