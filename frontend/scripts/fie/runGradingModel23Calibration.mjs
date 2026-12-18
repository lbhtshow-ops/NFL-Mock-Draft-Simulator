import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); } catch (error) {
      if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error?.code) || !/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
      try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); }
    }
  },
});

// LBHT grading model 2.3 calibration (offline). Grades the same classes with live model 2.2 and candidate 2.3 for
// several teams on the real 2027 consensus board. Each scenario is defined by its football premise; acceptance is the
// expected ORDER between scenarios, not target grades. The Ravens-style class is a holdout check, not a tuning target.
// Other teams pick strictly by consensus order, so best-available at a slot is the at-expectation "average" class.
// Usage (from frontend/): node scripts/fie/runGradingModel23Calibration.mjs [out.json]
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { evaluateControlledTeamDraft } = await load("engines/draftEvaluation/CanonicalDraftEvaluationEngine.js");
const { evaluateControlledTeamDraft23, STARTER_SLOTS } = await load("engines/draftEvaluation/DraftEvaluationModel23.js");
const { resolveTeamNeedEvidence } = await load("engines/draftEvaluation/TeamNeedEvidence.js");
const { resolveSportsTeamIntelligence } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { getPublicTeamNeed } = await load("engines/PublicTeamNeeds.js");

const players = readJson("data/research-beta09b3e/production_players_2027_snapshot_20261203.json").filter((p) => p.draftable !== false);
const teams = readJson("data/research-beta10/reference_teams_2026.json");
const refPicks = readJson("data/research-beta10/reference_draft_picks_2026.json").filter((p) => p.round <= 7);
registerMarketInventory(players);
const board = players.map((p) => ({ ...p, ord: getMarketOrdinal(p) })).filter((p) => Number.isFinite(p.ord)).sort((a, b) => a.ord - b.ord);
const GROUP = { DE: "EDGE", OLB: "EDGE", EDGE: "EDGE", DL: "DT", IDL: "DT", NT: "DT", DT: "DT", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL", IOL: "IOL", T: "OT", OT: "OT", ILB: "LB", MLB: "LB", LB: "LB", FS: "S", SS: "S", S: "S", SAF: "S", CB: "CB", DB: "CB", QB: "QB", RB: "RB", HB: "RB", WR: "WR", TE: "TE" };
const group = (p) => GROUP[String(p.position).toUpperCase()] || String(p.position).toUpperCase();
const codeOf = (team) => resolveSportsTeamIntelligence(team)?.abbreviation;
const startingNeedFor = (team) => { const code = codeOf(team); return (g) => getPublicTeamNeed(g, code); };
const FILL = [1, .85, .6, .4, .25, .15, .15];

// Build a class. choose(available, slot, round, remainingNeed, made) returns a prospect.
function buildClass(team, slots, choose) {
  const taken = new Set(); const made = []; const need = {}; const start = startingNeedFor(team);
  for (const { pick_number: slot, round } of slots) {
    // Other teams take the consensus order up to this slot.
    let others = slot - 1 - taken.size;
    for (const p of board) { if (others <= 0) break; if (!taken.has(p.id)) { taken.add(p.id); others -= 1; } }
    const available = board.filter((p) => !taken.has(p.id));
    const remaining = (g) => (g in need ? need[g] : start(g)?.need ?? 3.5);
    const p = choose(available, slot, round, remaining, made);
    if (!p) throw new Error(`no pick at ${slot} round ${round} available ${available.length}`);
    taken.add(p.id); made.push({ p, slot, round });
    const g = group(p); const r = remaining(g); need[g] = Math.max(1, r - (r - 1) * FILL[round - 1] / (STARTER_SLOTS[g] || 2));
  }
  return made;
}
const bpa = (available) => available[0];
const balanced = (available, slot, round, remaining) => available.slice(0, round <= 2 ? 6 : 10).slice().sort((a, b) => remaining(group(b)) - remaining(group(a)) || a.ord - b.ord)[0];
const needOnly = (available, slot, round, remaining) => { const g = Object.keys(STARTER_SLOTS).sort((a, b) => remaining(b) - remaining(a))[0]; return available.find((p) => group(p) === g) || available[0]; };
// Two picks at one multi-starter need in rounds 1-3, each within normal value range; other picks balanced elsewhere.
const doubleDip = (g) => (available, slot, round, remaining, made) => {
  const window = available.slice(0, round <= 2 ? 8 : 12);
  const count = made.filter((m) => group(m.p) === g).length;
  if (round <= 3 && count < 2) { const hit = window.find((p) => group(p) === g); if (hit) return hit; }
  return balanced(available.filter((p) => group(p) !== g), slot, round, remaining);
};
const forced = (plan) => (available, slot, round, remaining, made) => { const g = plan[made.length]; return (g && available.find((p) => group(p) === g)) || (g === null ? balanced(available, slot, round, remaining) : available[0]); };

function grade(team, made) {
  const picks = made.map(({ p, slot, round }, i) => ({ id: i + 1, team: { id: team.id }, player: { id: p.id, name: p.name, position: p.position, college: p.college, application_prospect_ref: p.application_prospect_ref }, draft_pick: { round, pick_number: slot, year: 2027 } }));
  const common = { team, picks, getBoardRank: (pl) => board.find((x) => x.id === pl.id)?.ord ?? null, draftYear: 2027 };
  const a = evaluateControlledTeamDraft({ ...common, getTeamNeeds: resolveTeamNeedEvidence });
  const b = evaluateControlledTeamDraft23({ ...common, getStartingNeed: startingNeedFor, getTeamCode: codeOf });
  return { g22: a.grade, s22: a.overallScore, g23: b.grade, s23: b.overallScore, roster23: b.categories.roster.summary,
    picks: made.map(({ p, slot }, i) => `${slot}. ${p.name} ${group(p)} #${p.ord} | 2.3 need ${b.selections[i].need.level ?? "?"} ${b.selections[i].grade}`) };
}

const TEAMS = ["Ravens", "Titans", "Jets", "Chiefs", "Browns", "Raiders", "Eagles", "Giants"];
const results = []; const checks = [];
for (const name of TEAMS) {
  const team = teams.find((t) => t.name === name); if (!team) { console.log("no team", name); continue; }
  const slots = refPicks.filter((p) => p.current_team_id === team.id).sort((a, b) => a.pick_number - b.pick_number).slice(0, 7);
  const code = codeOf(team); const start = startingNeedFor(team);
  const qbNeed = start("QB")?.need ?? null;
  const byNeed = Object.keys(STARTER_SLOTS).sort((a, b) => (start(b)?.need ?? 0) - (start(a)?.need ?? 0));
  const lowNeed = byNeed.at(-1);
  const multiNeed = byNeed.find((g) => STARTER_SLOTS[g] >= 2);
  const S = {
    "Balanced (value within a few spots, biggest remaining need)": buildClass(team, slots, balanced),
    "Blind best player available": buildClass(team, slots, bpa),
    "Need only (best player at the biggest need, any cost)": buildClass(team, slots, needOnly),
    "QB in rounds 1 and 2, then best available": buildClass(team, slots, forced(["QB", "QB"])),
    "Ravens-style: QB, QB, TE, TE, TE, then best available": buildClass(team, slots, forced(["QB", "QB", "TE", "TE", "TE"])),
    [`Justified double-dip: two ${multiNeed} picks in rounds 1-3 (multi-starter need)`]: buildClass(team, slots, doubleDip(multiNeed)),
    [`Concentration: four ${lowNeed} picks in rounds 1-4 (lowest need)`]: buildClass(team, slots, forced([lowNeed, lowNeed, lowNeed, lowNeed])),
  };
  const row = { team: name, code, qbNeed, topNeeds: byNeed.slice(0, 3).map((g) => `${g} ${start(g)?.need}`), scenarios: {} };
  for (const [label, made] of Object.entries(S)) row.scenarios[label] = grade(team, made);
  results.push(row);
  const s = (k) => row.scenarios[Object.keys(S).find((x) => x.startsWith(k))];
  const check = (id, ok, detail) => checks.push({ team: name, id, ok, detail });
  check("balanced >= blind BPA", s("Balanced").s23 >= s("Blind").s23 - 0.5, `${s("Balanced").s23} vs ${s("Blind").s23}`);
  check("blind BPA > Ravens-style", s("Blind").s23 > s("Ravens").s23, `${s("Blind").s23} vs ${s("Ravens").s23}`);
  check("balanced > concentration", s("Balanced").s23 > s("Concentration").s23, `${s("Balanced").s23} vs ${s("Concentration").s23}`);
  check("Ravens-style below B (83)", s("Ravens").s23 < 83, `${s("Ravens").g23} ${s("Ravens").s23} (2.2: ${s("Ravens").g22} ${s("Ravens").s22})`);
  // Blind BPA is legitimate but no longer rewarded on value alone: C to B depending on how well it happened to fit.
  check("blind BPA between C and B (73-86)", s("Blind").s23 >= 73 && s("Blind").s23 < 87, `${s("Blind").g23} ${s("Blind").s23}`);
  check("justified double-dip >= blind BPA", s("Justified").s23 >= s("Blind").s23, `${s("Justified").s23} vs ${s("Blind").s23}`);
  if (qbNeed != null && qbNeed <= 3) check("2 QBs below balanced when QB is not a need", s("QB in").s23 < s("Balanced").s23 - 3, `${s("QB in").s23} vs ${s("Balanced").s23}`);
}
const out = process.argv[2];
if (out) writeFileSync(out, JSON.stringify({ results, checks }, null, 1));
for (const r of results) {
  console.log(`\n== ${r.team} (${r.code}) top needs ${r.topNeeds.join(", ")}; QB need ${r.qbNeed}`);
  for (const [label, x] of Object.entries(r.scenarios)) console.log(`  ${String(x.g22).padEnd(3)} ${String(x.s22).padEnd(5)} -> ${String(x.g23).padEnd(3)} ${String(x.s23).padEnd(5)} ${label}`);
}
const failed = checks.filter((c) => !c.ok);
console.log(`\nOrdering checks: ${checks.length - failed.length}/${checks.length} passed`);
for (const c of failed) console.log(`FAIL ${c.team}: ${c.id} (${c.detail})`);
process.exitCode = failed.length ? 1 : 0;
