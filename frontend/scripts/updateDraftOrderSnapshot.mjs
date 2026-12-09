// Weekly draft-order refresh.
//
// Pulls final scores from nflverse, ranks teams with the NFL draft-order rules in
// DynamicNFLDraftOrderService (record, then strength of schedule; playoff teams
// last), keeps current first-round pick ownership, and rewrites
// CurrentDynamicDraftOrderSnapshot.js. That one file feeds both the home-page
// projection and the order the backend uses for new drafts.
//
// Usage (from frontend/):
//   node scripts/updateDraftOrderSnapshot.mjs            fetch scores and update
//   node scripts/updateDraftOrderSnapshot.mjs --dry-run  print, don't write
//   node scripts/updateDraftOrderSnapshot.mjs --input=games.csv [--through-week=11]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { projectNFLDraftOrder } from "../src/engines/draftOrder/DynamicNFLDraftOrderService.js";
import currentSnapshot from "../src/data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js";

const GAMES_URL = "https://github.com/nflverse/nfldata/raw/master/data/games.csv";
const SOURCE_PAGE = "https://github.com/nflverse/nfldata";
const SNAPSHOT_PATH = fileURLToPath(new URL("../src/data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js", import.meta.url));
// nflverse uses "LA" for the Rams; the app uses "LAR".
const CODE_ALIASES = { LA: "LAR", STL: "LAR", SD: "LAC", OAK: "LV" };
const POSTSEASON_EXIT = { WC: "WILD_CARD", DIV: "DIVISIONAL", CON: "CONFERENCE", SB: "SUPER_BOWL_LOSER" };

const args = Object.fromEntries(process.argv.slice(2).map((value) => {
  const [key, ...rest] = value.replace(/^--/, "").split("=");
  return [key, rest.join("=") || true];
}));
const season = Number(args.season || currentSnapshot.season);
const draftYear = season + 1;
const throughWeek = args["through-week"] ? Number(args["through-week"]) : Infinity;

const DIVISIONS = {
  AFC: { East: ["BUF", "MIA", "NE", "NYJ"], North: ["BAL", "CIN", "CLE", "PIT"], South: ["HOU", "IND", "JAX", "TEN"], West: ["DEN", "KC", "LAC", "LV"] },
  NFC: { East: ["DAL", "NYG", "PHI", "WAS"], North: ["CHI", "DET", "GB", "MIN"], South: ["ATL", "CAR", "NO", "TB"], West: ["ARI", "LAR", "SEA", "SF"] },
};
const TEAM_INFO = new Map(Object.entries(DIVISIONS).flatMap(([conference, divisions]) =>
  Object.entries(divisions).flatMap(([division, codes]) => codes.map((teamCode) => [teamCode, { conference, division: `${conference} ${division}` }]))));

function splitCsvLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted && character === '"' && line[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { cells.push(cell); cell = ""; }
    else cell += character;
  }
  cells.push(cell);
  return cells;
}

function parseCsv(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const columns = splitCsvLine(header);
  return lines.map((line) => {
    const cells = splitCsvLine(line);
    return Object.fromEntries(columns.map((column, index) => [column, cells[index] ?? ""]));
  });
}

const winPct = ({ wins, losses, ties }) => (wins + losses + ties ? (wins + ties / 2) / (wins + losses + ties) : 0);

// Approximate NFL seeding tiebreakers: record, head-to-head, division record (same
// division only), conference record, strength of victory, strength of schedule.
function seedingOrder(candidates, results, teams) {
  const pctIn = (teamCode, opponentFilter) => {
    const record = { wins: 0, losses: 0, ties: 0 };
    results.forEach((game) => {
      if (game.home !== teamCode && game.away !== teamCode) return;
      const opponent = game.home === teamCode ? game.away : game.home;
      if (!opponentFilter(opponent)) return;
      if (game.winner === teamCode) record.wins += 1; else if (game.winner) record.losses += 1; else record.ties += 1;
    });
    return winPct(record);
  };
  const played = (a, b) => results.some((game) => (game.home === a && game.away === b) || (game.home === b && game.away === a));
  const allPlayed = (group) => group.every((a) => group.every((b) => a === b || played(a, b)));
  const division = (teamCode) => TEAM_INFO.get(teamCode)?.division;
  const conference = (teamCode) => TEAM_INFO.get(teamCode)?.conference;

  // Head-to-head only counts when every tied team played the others; for wild-card
  // ties across divisions the NFL also skips straight to conference record.
  const tieValues = (teamCode, group) => {
    const sameDivision = group.every((other) => division(other) === division(teamCode));
    return [
      sameDivision || allPlayed(group) ? pctIn(teamCode, (opponent) => group.includes(opponent)) : 0,
      sameDivision ? pctIn(teamCode, (opponent) => division(opponent) === division(teamCode)) : 0,
      pctIn(teamCode, (opponent) => conference(opponent) === conference(teamCode)),
      teams.get(teamCode).strengthOfVictory ?? 0,
      teams.get(teamCode).strengthOfSchedule ?? 0,
    ];
  };
  const best = (group) => {
    const values = new Map(group.map((teamCode) => [teamCode, tieValues(teamCode, group)]));
    return [...group].sort((a, b) => {
      for (let field = 0; field < 5; field += 1) {
        const difference = values.get(b)[field] - values.get(a)[field];
        if (difference) return difference;
      }
      return a.localeCompare(b);
    })[0];
  };
  // Pick the top team of a tied group: first the best team from each division,
  // then compare those division winners.
  const pickTop = (group) => {
    const divisionBest = [...new Set(group.map(division))].map((name) => best(group.filter((teamCode) => division(teamCode) === name)));
    return divisionBest.length === 1 ? divisionBest[0] : best(divisionBest);
  };

  const remaining = [...candidates];
  const ordered = [];
  while (remaining.length) {
    const topPct = Math.max(...remaining.map((teamCode) => winPct(teams.get(teamCode))));
    const group = remaining.filter((teamCode) => winPct(teams.get(teamCode)) === topPct);
    const top = group.length === 1 ? group[0] : pickTop(group);
    ordered.push(top);
    remaining.splice(remaining.indexOf(top), 1);
  }
  return ordered;
}

// During the regular season the NFL's projected order places every team currently
// in playoff position (4 division leaders + 3 wild cards per conference) last.
function currentPlayoffField(teams, results) {
  const field = new Set();
  Object.values(DIVISIONS).forEach((divisions) => {
    const leaders = Object.values(divisions).map((codes) => seedingOrder(codes, results, teams)[0]);
    leaders.forEach((teamCode) => field.add(teamCode));
    const others = Object.values(divisions).flat().filter((teamCode) => !leaders.includes(teamCode));
    seedingOrder(others, results, teams).slice(0, 3).forEach((teamCode) => field.add(teamCode));
  });
  return field;
}

async function loadGames() {
  if (args.input) return parseCsv(fs.readFileSync(path.resolve(String(args.input)), "utf8"));
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(GAMES_URL, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseCsv(await response.text());
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 2_000));
    }
  }
  throw new Error(`nflverse download failed after 3 attempts: ${lastError?.message || lastError}`);
}

const code = (value) => CODE_ALIASES[value] || value;

function buildInputs(rows) {
  const seasonRows = rows.filter((row) => Number(row.season) === season);
  const allRegular = seasonRows.filter((row) => row.game_type === "REG");
  const isFinal = (row) => row.home_score !== "" && row.away_score !== "";
  const seasonWeeks = new Set(allRegular.map((row) => Number(row.week))).size;
  // Only count fully finished weeks, so a mid-week run never mixes partial results.
  let lastFinishedWeek = 0;
  while (lastFinishedWeek < Math.min(seasonWeeks, throughWeek)
    && allRegular.some((row) => Number(row.week) === lastFinishedWeek + 1)
    && allRegular.filter((row) => Number(row.week) === lastFinishedWeek + 1).every(isFinal)) lastFinishedWeek += 1;
  const regular = allRegular.filter((row) => Number(row.week) <= lastFinishedWeek);
  const completed = regular;
  if (!completed.length) throw new Error(`No finished ${season} regular-season weeks found`);

  const teams = new Map();
  const team = (teamCode) => {
    if (!teams.has(teamCode)) teams.set(teamCode, { code: teamCode, wins: 0, losses: 0, ties: 0 });
    return teams.get(teamCode);
  };
  allRegular.forEach((row) => { team(code(row.home_team)); team(code(row.away_team)); });
  completed.forEach((row) => {
    const home = team(code(row.home_team));
    const away = team(code(row.away_team));
    const margin = Number(row.home_score) - Number(row.away_score);
    if (margin > 0) { home.wins += 1; away.losses += 1; }
    else if (margin < 0) { away.wins += 1; home.losses += 1; }
    else { home.ties += 1; away.ties += 1; }
  });

  const results = completed.map((row) => {
    const margin = Number(row.home_score) - Number(row.away_score);
    return { home: code(row.home_team), away: code(row.away_team), winner: margin > 0 ? code(row.home_team) : margin < 0 ? code(row.away_team) : null };
  });
  // Strength of victory / schedule for the seeding tiebreakers.
  teams.forEach((record, teamCode) => {
    const beaten = { wins: 0, losses: 0, ties: 0 };
    const faced = { wins: 0, losses: 0, ties: 0 };
    results.filter((game) => game.home === teamCode || game.away === teamCode).forEach((game) => {
      const opponent = teams.get(game.home === teamCode ? game.away : game.home);
      for (const key of ["wins", "losses", "ties"]) {
        faced[key] += opponent[key];
        if (game.winner === teamCode) beaten[key] += opponent[key];
      }
    });
    record.strengthOfVictory = winPct(beaten);
    record.strengthOfSchedule = winPct(faced);
  });

  // Once playoffs start, each team's exit round decides its place among playoff teams.
  const postseason = lastFinishedWeek < seasonWeeks ? [] : seasonRows.filter((row) => POSTSEASON_EXIT[row.game_type] && isFinal(row));
  postseason.forEach((row) => {
    const homeWon = Number(row.home_score) > Number(row.away_score);
    const winner = team(code(homeWon ? row.home_team : row.away_team));
    const loser = team(code(homeWon ? row.away_team : row.home_team));
    loser.postseasonResult = POSTSEASON_EXIT[row.game_type];
    if (row.game_type === "SB") winner.postseasonResult = "SUPER_BOWL_WINNER";
    else winner.playoffQualified = true;
  });

  if (!postseason.length) currentPlayoffField(teams, results).forEach((teamCode) => { teams.get(teamCode).playoffQualified = true; });

  const lastGameday = [...completed, ...postseason].map((row) => row.gameday).sort().pop();

  return {
    teams: [...teams.values()],
    games: completed.map((row) => ({ gameType: "REG", completed: true, homeTeam: code(row.home_team), awayTeam: code(row.away_team) })),
    postseasonStarted: postseason.length > 0,
    superBowlPlayed: postseason.some((row) => row.game_type === "SB"),
    regularSeasonWeeks: seasonWeeks,
    lastFinishedWeek,
    lastGameday,
  };
}

function freshnessLabel(inputs) {
  if (inputs.superBowlPlayed) return "Final order";
  if (inputs.postseasonStarted) return "During the playoffs";
  if (inputs.lastFinishedWeek >= inputs.regularSeasonWeeks) return "Regular season complete";
  return `Through Week ${inputs.lastFinishedWeek}`;
}

function renderSnapshot({ slots, status, label, asOf, generatedAt, unresolvedTies }) {
  const rows = [];
  for (let index = 0; index < slots.length; index += 8) {
    rows.push("  " + slots.slice(index, index + 8).map(([original, current, change]) => `["${original}","${current}",${change ?? "null"}]`).join(","));
  }
  return `// Generated by frontend/scripts/updateDraftOrderSnapshot.mjs. Do not edit by hand;
// rerun the script (or the weekly GitHub Action) to refresh it.
// [original team, current owner, slots moved since the previous snapshot]
const slots = [
${rows.join(",\n")},
];

export const currentDynamicDraftOrderSnapshot = Object.freeze({
  contract: "FIE_DYNAMIC_NFL_DRAFT_ORDER",
  version: "1.1.0",
  snapshotId: ${JSON.stringify(`${draftYear}-${asOf}`)},
  season: ${season},
  draftYear: ${draftYear},
  status: ${JSON.stringify(status)},
  generatedAt: ${JSON.stringify(generatedAt)},
  freshness: Object.freeze({ asOf: ${JSON.stringify(asOf)}, label: ${JSON.stringify(label)}, weeklyReconciliationRequired: true }),
  source: Object.freeze({ publisher: "nflverse", title: "NFL game results", url: ${JSON.stringify(SOURCE_PAGE)}, retrievedAt: ${JSON.stringify(generatedAt)}, dataThrough: ${JSON.stringify(asOf)} }),
  unresolvedTies: Object.freeze(${JSON.stringify(unresolvedTies)}),
  firstRound: Object.freeze(slots.map(([originalTeam,currentTeam,change], index) => Object.freeze({ slot:index+1,round:1,originalTeam,currentTeam,ownershipStatus:originalTeam===currentTeam?"ORIGINAL":"CONFIRMED_TRADE",change }))),
  sevenRoundOwnershipStatus: "FROM_DRAFT_CAPITAL_ARTIFACT",
  immutable: true,
});

export default currentDynamicDraftOrderSnapshot;
`;
}

const inputs = buildInputs(await loadGames());
// First-round trades carry over from the current snapshot.
const ownership = currentSnapshot.firstRound
  .filter((row) => row.originalTeam !== row.currentTeam)
  .map((row) => ({ round: 1, originalTeam: row.originalTeam, currentTeam: row.currentTeam, status: "CONFIRMED_TRADE" }));
const projection = projectNFLDraftOrder({ season, draftYear, teams: inputs.teams, games: inputs.games, ownership, previousSnapshot: currentSnapshot });
if (projection.status === "UNAVAILABLE") throw new Error(`Draft order unavailable: ${projection.reason}`);

const label = freshnessLabel(inputs);
const unchanged = label === currentSnapshot.freshness.label
  && projection.firstRound.every((row, index) => row.originalTeam === currentSnapshot.firstRound[index]?.originalTeam
    && row.currentTeam === currentSnapshot.firstRound[index]?.currentTeam);
const generatedAt = new Date().toISOString();
const asOf = inputs.lastGameday;
const slots = projection.firstRound.map((row) => [row.originalTeam, row.currentTeam, unchanged ? currentSnapshot.firstRound[row.slot - 1]?.change ?? null : row.change]);
const output = renderSnapshot({ slots, status: projection.status, label, asOf, generatedAt, unresolvedTies: projection.unresolvedTies });

const summary = {
  label,
  status: projection.status,
  changed: !unchanged,
  unresolvedTies: projection.unresolvedTies,
  firstRound: projection.firstRound.map((row) => {
    const record = row.record;
    const team = row.currentTeam === row.originalTeam ? row.originalTeam : `${row.currentTeam} (via ${row.originalTeam})`;
    return `${row.slot}. ${team} ${record.wins}-${record.losses}${record.ties ? `-${record.ties}` : ""}`;
  }),
};
console.log(JSON.stringify(summary, null, 2));

if (args["dry-run"]) process.exit(0);
if (unchanged) {
  console.log("Draft order unchanged; snapshot left as is.");
} else {
  fs.writeFileSync(SNAPSHOT_PATH, output, "utf8");
  console.log(`Updated ${path.relative(process.cwd(), SNAPSHOT_PATH)}`);
}

// BETA-13: a data-only JSON twin for runtime materialization. The production backend can read it
// from the repository's default branch (LBHT_DRAFT_ORDER_SNAPSHOT_URL), so a weekly refresh reaches
// the homepage and new drafts without a deploy. It is derived from the module just written, so the
// two can never disagree; it is (re)written whenever it is missing or differs.
const written = (await import(`${pathToFileURL(SNAPSHOT_PATH).href}?t=${Date.now()}`)).currentDynamicDraftOrderSnapshot;
const jsonTwin = `${JSON.stringify({
  contract: written.contract, version: written.version, snapshotId: written.snapshotId, season: written.season, draftYear: written.draftYear,
  status: written.status, generatedAt: written.generatedAt, freshness: written.freshness, source: written.source, unresolvedTies: written.unresolvedTies,
  firstRound: written.firstRound.map(({ slot, originalTeam, currentTeam, ownershipStatus, change }) => ({ slot, originalTeam, currentTeam, ownershipStatus, change })),
}, null, 2)}
`;
const JSON_PATH = SNAPSHOT_PATH.replace(/\.js$/, ".json");
if (!fs.existsSync(JSON_PATH) || fs.readFileSync(JSON_PATH, "utf8") !== jsonTwin) {
  fs.writeFileSync(JSON_PATH, jsonTwin, "utf8");
  console.log(`Updated ${path.relative(process.cwd(), JSON_PATH)}`);
}
