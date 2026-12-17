// Build NFL team draft tendencies from public draft results (FIE organization behaviors).
//
// Source: Wikipedia's yearly "NFL draft" pages (CC BY-SA 4.0), read through the MediaWiki API.
// Only facts are kept (year, round, pick, team, position, whether the pick came from another
// team); the page text is not stored in the site. Raw page caches stay in FIE_PRIVATE_DIR.
//
// Usage (from frontend/): FIE_PRIVATE_DIR="D:/LBHT/FIE-private" node scripts/fie/buildDraftTendencies.mjs [firstYear] [lastYear]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const FIRST = Number(process.argv[2] || 2016);
const LAST = Number(process.argv[3] || 2026);
const privateDir = process.env.FIE_PRIVATE_DIR;
if (!privateDir) throw new Error("Set FIE_PRIVATE_DIR to the private FIE folder.");
const cacheDir = path.join(privateDir, "wikipedia-draft-pages");
mkdirSync(cacheDir, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pageWikitext(year) {
  const cached = path.join(cacheDir, `${year}_NFL_draft.json`);
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, "utf8")).parse.wikitext;
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${year}_NFL_draft&prop=wikitext|revid&format=json&formatversion=2`;
  const response = await fetch(url, { headers: { "User-Agent": "research-client/0.1", Accept: "application/json" } });
  if (!response.ok) throw new Error(`${year}: HTTP ${response.status}`);
  const body = await response.json();
  writeFileSync(cached, JSON.stringify(body));
  await sleep(1500);
  return body.parse.wikitext;
}

// Current franchise abbreviations; older names map to today's franchise.
const TEAM = {
  "Arizona Cardinals": "ARI", "Atlanta Falcons": "ATL", "Baltimore Ravens": "BAL", "Buffalo Bills": "BUF",
  "Carolina Panthers": "CAR", "Chicago Bears": "CHI", "Cincinnati Bengals": "CIN", "Cleveland Browns": "CLE",
  "Dallas Cowboys": "DAL", "Denver Broncos": "DEN", "Detroit Lions": "DET", "Green Bay Packers": "GB",
  "Houston Texans": "HOU", "Indianapolis Colts": "IND", "Jacksonville Jaguars": "JAX", "Kansas City Chiefs": "KC",
  "Las Vegas Raiders": "LV", "Oakland Raiders": "LV", "Los Angeles Chargers": "LAC", "San Diego Chargers": "LAC",
  "Los Angeles Rams": "LAR", "St. Louis Rams": "LAR", "Miami Dolphins": "MIA", "Minnesota Vikings": "MIN",
  "New England Patriots": "NE", "New Orleans Saints": "NO", "New York Giants": "NYG", "New York Jets": "NYJ",
  "Philadelphia Eagles": "PHI", "Pittsburgh Steelers": "PIT", "San Francisco 49ers": "SF", "Seattle Seahawks": "SEA",
  "Tampa Bay Buccaneers": "TB", "Tennessee Titans": "TEN", "Washington Commanders": "WAS", "Washington Football Team": "WAS",
  "Washington Redskins": "WAS", "Washington": "WAS",
};
const GROUP = {
  QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", OT: "OT", T: "OT", G: "IOL", OG: "IOL", C: "IOL", OL: "IOL",
  DT: "DL", NT: "DL", DL: "DL", DE: "EDGE", EDGE: "EDGE", OLB: "LB", ILB: "LB", LB: "LB", MLB: "LB",
  CB: "CB", DB: "S", S: "S", FS: "S", SS: "S", K: "ST", P: "ST", LS: "ST",
};
const GROUPS = ["QB", "RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S", "ST"];

function field(row, name) {
  const match = row.match(new RegExp(`\\|\\s*${name}\\s*=\\s*([^|}]*)`));
  return match ? match[1].trim() : null;
}

function parsePicks(year, wikitext) {
  const picks = new Map();
  for (const match of wikitext.matchAll(/\{\{NFLDraft-row([\s\S]*?)\n/g)) {
    const row = match[1];
    if (Number(field(row, "draftyear")) !== year) continue;
    const round = Number(field(row, "round")); const pick = Number(field(row, "picknum"));
    const team = TEAM[field(row, "team")];
    const position = String(field(row, "position") || "").toUpperCase();
    if (!round || !pick || !team || picks.has(pick)) continue;
    // "note=from Cleveland" or "note=from [[2018 Tennessee Titans season|Tennessee]]" (optionally
    // "... via ...") marks a pick acquired from another team.
    const acquired = /\|\s*note\s*=\s*(?:[^|{}]*?;\s*)?from\s+(?:\[\[|[A-Z])/.test(row);
    picks.set(pick, { year, round, pick, team, group: GROUP[position] || "OTHER", acquired });
  }
  return [...picks.values()];
}

const share = (count, total) => (total ? Math.round((count / total) * 1000) / 10 : 0);

function summarize(picks, years) {
  const byGroup = (list) => Object.fromEntries(GROUPS.map((group) => [group, list.filter((p) => p.group === group).length]));
  const band = (list) => { const counts = byGroup(list); return GROUPS.filter((g) => counts[g]).sort((a, b) => counts[b] - counts[a]).slice(0, 4).map((g) => ({ group: g, picks: counts[g], share: share(counts[g], list.length) })); };
  const r1 = picks.filter((p) => p.round === 1); const early = picks.filter((p) => p.round <= 3); const day3 = picks.filter((p) => p.round >= 4);
  const draftYears = years.length;
  const yearsWithR1 = new Set(r1.map((p) => p.year)).size;
  return {
    drafts: draftYears,
    picks: picks.length,
    picksPerDraft: Math.round((picks.length / draftYears) * 10) / 10,
    firstRoundPicks: r1.length,
    draftsWithoutFirstRoundPick: draftYears - yearsWithR1,
    acquiredPicks: picks.filter((p) => p.acquired).length,
    acquiredFirstRoundPicks: r1.filter((p) => p.acquired).length,
    firstRoundQuarterbacks: r1.filter((p) => p.group === "QB").length,
    positionMix: byGroup(picks),
    topPositions: { round1: band(r1), rounds1to3: band(early), rounds4to7: band(day3) },
    premiumPositionShareRounds1to2: share(picks.filter((p) => p.round <= 2 && ["QB", "OT", "EDGE", "CB", "WR"].includes(p.group)).length, picks.filter((p) => p.round <= 2).length),
    offenseShareRounds1to3: share(early.filter((p) => ["QB", "RB", "WR", "TE", "OT", "IOL"].includes(p.group)).length, early.length),
  };
}

const allPicks = [];
const pageInfo = [];
for (let year = FIRST; year <= LAST; year += 1) {
  const text = await pageWikitext(year);
  const picks = parsePicks(year, text);
  pageInfo.push({ year, picks: picks.length });
  allPicks.push(...picks);
  console.log(`${year}: ${picks.length} picks`);
}

const teams = [...new Set(Object.values(TEAM))].sort();
const allYears = [...new Set(allPicks.map((p) => p.year))].sort();
const recentYears = allYears.slice(-5);
const league = { all: summarize(allPicks, allYears) };
const output = {
  contract: "LBHT_NFL_DRAFT_TENDENCIES",
  version: 1,
  builtOn: new Date().toISOString().slice(0, 10),
  years: { first: allYears[0], last: allYears.at(-1), recent: recentYears },
  source: { name: "Wikipedia yearly NFL draft pages", license: "CC BY-SA 4.0", url: "https://en.wikipedia.org/wiki/NFL_draft", use: "Facts only: year, round, pick, team, position and whether the pick was acquired from another team." },
  method: "Counts and shares computed by LBHT from draft results. 'Acquired picks' are picks the team received from another team. Shares are percentages of the team's picks in that window.",
  pagePickCounts: pageInfo,
  league,
  teams: Object.fromEntries(teams.map((team) => {
    const mine = allPicks.filter((p) => p.team === team);
    return [team, { all: summarize(mine, allYears), recent: summarize(mine.filter((p) => recentYears.includes(p.year)), recentYears) }];
  })),
};
const outDir = path.resolve("src/data/footballIntelligence/nfl/draftTendencies");
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "draft-tendencies.json"), `${JSON.stringify(output, null, 1)}\n`);
console.log(`Wrote tendencies for ${teams.length} teams from ${allPicks.length} picks.`);
