// LBHT MDS BETA-12 Package A: multi-seed, multi-configuration CPU selection robustness (offline).
//
// Same decision path as the Draft Room CPU pick (and runBeta11CpuSelectionSimulation.mjs):
// buildDraftableProspectPool -> filterP27B2PendingIdentities -> resolveSportsDraftDecision.
// Seeds: the only stochastic input in production is the per-draft pick id (DraftBoardEngine
// deterministicVariance hashes team|pick.id|player), so seed s gives every pick id s*1000+pick_number,
// exactly what a new saved draft does. Configurations: user-controlled clubs take the best available
// prospect by market ordinal (a consensus-following user), which changes what the CPU clubs see.
// No trades. Read-only. Exit 1 on a failed pick or a broken invariant.
//
// Usage (from frontend/): node scripts/runBeta12CpuSelectionRobustness.mjs <report.json> [--seeds 12] [--players file]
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

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const { resolveSportsDraftDecision } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { prospectPositionGroup } = await load("engines/draftRuntime/ProspectPositionGroups.js");

const args = process.argv.slice(2);
const option = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const reportPath = args.find((arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"));
if (!reportPath) { console.error("usage: <report.json> [--seeds n] [--players file]"); process.exit(2); }
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const players = readJson(option("--players", path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json")))
  // V16 production: the two duplicate base-source rows are not draftable (DUPLICATE_IDENTITY).
  .filter((row) => !["app-prospect:2027:jamari-johnson:source-335", "app-prospect:2027:anthony-smith:source-336"].includes(row.application_prospect_ref));
const teams = readJson(path.join(root, "data", "research-beta10", "reference_teams_2026.json"));
const referencePicks = readJson(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json")).filter((pick) => pick.round <= 7).sort((a, b) => a.pick_number - b.pick_number);
const teamById = new Map(teams.map((team) => [team.id, team]));
const teamByName = (fragment) => teams.find((team) => team.name.includes(fragment));
const SEEDS = Number(option("--seeds", 12));

registerMarketInventory(players);
const ordinalById = new Map(players.map((player) => [player.id, getMarketOrdinal(player)]));
const groupOf = (position) => prospectPositionGroup(position) || "OTHER";
const NEED_KEY = { QB: "qb", RB: "rb", WR: "wr", TE: "te", OT: "ot", IOL: "iol", EDGE: "de", DT: "dt", LB: "lb", CB: "cb", S: "s" };
const needOf = (team, group) => (NEED_KEY[group] ? Number(team?.[NEED_KEY[group]]) : null);

const CONFIGS = [
  { key: "all-cpu", user: [] },
  { key: "user-1-early", user: [referencePicks[2].current_team_id] },
  { key: "user-1-late", user: [referencePicks[27].current_team_id] },
  { key: "user-4-mixed", user: [referencePicks[0].current_team_id, referencePicks[9].current_team_id, referencePicks[18].current_team_id, referencePicks[30].current_team_id] },
];

function runDraft(seed, userTeamIds) {
  const picks = referencePicks.map((pick) => ({ id: seed * 1000 + pick.pick_number, draft_pick: { pick_number: pick.pick_number, round: pick.round }, team: teamById.get(pick.current_team_id), player: null }));
  const taken = new Set();
  const rows = [];
  let failures = 0;
  for (const pick of picks) {
    const available = players.filter((player) => !taken.has(player.id));
    const pool = filterP27B2PendingIdentities(buildDraftableProspectPool(available, { draftYear: 2027 }));
    const user = userTeamIds.includes(pick.team?.id);
    let player;
    if (user) {
      player = pool.reduce((best, row) => ((ordinalById.get(row.id) ?? 1e9) < (ordinalById.get(best?.id) ?? 1e9) ? row : best), null);
    } else {
      const teamPicks = picks.filter((entry) => entry.team?.id === pick.team?.id);
      player = resolveSportsDraftDecision({ players: pool, team: pick.team, pick, teamPicks, governedRecommendation: null })?.execution?.player;
    }
    if (!player) { failures += 1; continue; }
    taken.add(player.id);
    pick.player = player;
    const group = groupOf(player.position);
    rows.push({ pick: pick.draft_pick.pick_number, round: pick.draft_pick.round, team: pick.team?.name, user, playerId: player.id, player: player.name, position: player.position, group, market: ordinalById.get(player.id) ?? null, need: needOf(pick.team, group), poolAfter: pool.length - 1 });
  }
  return { rows, failures };
}

const mean = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100 : null);
const pct = (values, q) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
const qbMarket = players.filter((p) => groupOf(p.position) === "QB").map((p) => ({ id: p.id, name: p.name, market: ordinalById.get(p.id) })).filter((p) => Number.isFinite(p.market)).sort((a, b) => a.market - b.market);
const topQbs = qbMarket.filter((p) => p.market <= 40);

const results = {};
let invariantFailures = [];
for (const config of CONFIGS) {
  const drafts = [];
  for (let seed = 1; seed <= SEEDS; seed += 1) drafts.push({ seed, ...runDraft(seed, config.user) });
  const cpu = drafts.flatMap((draft) => draft.rows.map((row) => ({ ...row, seed: draft.seed }))).filter((row) => !row.user);
  const r1 = cpu.filter((row) => row.round === 1);
  const groups = [...new Set(cpu.map((row) => row.group))].sort();
  const r1GroupMeans = Object.fromEntries(groups.map((g) => [g, mean(drafts.map((d) => d.rows.filter((r) => !r.user && r.round === 1 && r.group === g).length))]));
  const r1QbPerDraft = drafts.map((d) => d.rows.filter((r) => r.round === 1 && r.group === "QB").length);
  const qbFalls = topQbs.map((qb) => {
    const landed = drafts.map((d) => d.rows.find((r) => r.playerId === qb.id)?.pick ?? 999);
    return { name: qb.name, market: qb.market, medianPick: pct(landed, 0.5), worstPick: Math.max(...landed), fellPastPick40: landed.filter((p) => p > 40).length, seeds: SEEDS };
  });
  const firstQbPick = drafts.map((d) => d.rows.find((r) => r.group === "QB")?.pick ?? 999);
  const deviation = cpu.filter((row) => Number.isFinite(row.market)).map((row) => ({ ...row, dev: row.market - row.pick }));
  const extremeReach = deviation.filter((row) => row.dev > Math.max(40, row.pick));
  const extremeSteal = deviation.filter((row) => row.dev < -Math.max(40, row.pick * 0.6));
  const withNeed = cpu.filter((row) => Number.isFinite(row.need));
  const specialists = cpu.filter((row) => ["K", "P", "LS"].includes(row.group));
  const specialistRounds = specialists.reduce((acc, row) => { acc[row.round] = (acc[row.round] || 0) + 1; return acc; }, {});
  const lowNeedEarly = withNeed.filter((row) => row.round <= 2 && row.need <= 3);
  const recurring = (list) => Object.entries(list.reduce((acc, row) => { const k = `${row.pick} ${row.team}: ${row.player} ${row.position} (mkt ${row.market}, need ${row.need ?? "-"})`; acc[k] = (acc[k] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} x${n}/${SEEDS}`);
  const minPoolAfter = Math.min(...drafts.flatMap((d) => d.rows.map((r) => r.poolAfter)));
  const lastRoundGroups = cpu.filter((row) => row.round === 7).reduce((acc, row) => { acc[row.group] = (acc[row.group] || 0) + 1; return acc; }, {});
  const distinctR1 = new Set(drafts.map((d) => d.rows.filter((r) => r.round === 1).map((r) => r.playerId).join(","))).size;

  const failures = drafts.reduce((sum, d) => sum + d.failures, 0);
  if (failures) invariantFailures.push(`${config.key}: ${failures} failed picks`);
  if (Math.max(...r1QbPerDraft) > 6) invariantFailures.push(`${config.key}: a draft took >6 R1 QBs`);
  if (specialists.some((row) => row.round <= 3)) invariantFailures.push(`${config.key}: specialist taken in rounds 1-3`);

  results[config.key] = {
    userTeams: config.user.map((id) => teamById.get(id)?.name),
    drafts: SEEDS, failedPicks: failures, distinctRound1Boards: distinctR1,
    round1GroupMeanPerDraft: r1GroupMeans,
    qb: { round1PerDraft: { mean: mean(r1QbPerDraft), min: Math.min(...r1QbPerDraft), max: Math.max(...r1QbPerDraft) }, firstQbPick: { median: pct(firstQbPick, 0.5), max: Math.max(...firstQbPick) }, consensusTopQbs: qbFalls },
    needAlignment: { meanNeed: mean(withNeed.map((r) => r.need)), round1MeanNeed: mean(withNeed.filter((r) => r.round === 1).map((r) => r.need)), lowNeedRounds1to2PerDraft: mean(drafts.map((d) => d.rows.filter((r) => !r.user && r.round <= 2 && Number.isFinite(r.need) && r.need <= 3).length)), recurringLowNeedEarly: recurring(lowNeedEarly) },
    reachesAndSteals: { extremeReachPerDraft: mean(drafts.map((d) => extremeReach.filter((r) => r.seed === d.seed).length)), extremeStealPerDraft: mean(drafts.map((d) => extremeSteal.filter((r) => r.seed === d.seed).length)), recurringReaches: recurring(extremeReach), recurringSteals: recurring(extremeSteal) },
    specialists: { perDraft: mean(drafts.map((d) => d.rows.filter((r) => !r.user && ["K", "P", "LS"].includes(r.group)).length)), byRound: specialistRounds },
    depletion: { minPoolRemaining: minPoolAfter, round7Groups: lastRoundGroups },
  };
}

const report = { contract: "Beta12CpuSelectionRobustness", generatedAt: new Date().toISOString(), seeds: SEEDS, prospects: players.length, consensusTopQbs: topQbs, invariantFailures, results };
writeFileSync(reportPath, JSON.stringify(report, null, 2));
for (const [key, value] of Object.entries(results)) {
  console.log(`\n== ${key} (${value.userTeams.join(", ") || "no user clubs"}) failed=${value.failedPicks} distinctR1=${value.distinctRound1Boards}/${SEEDS}`);
  console.log(" R1 groups/draft", JSON.stringify(value.round1GroupMeanPerDraft));
  console.log(" QB", JSON.stringify(value.qb.round1PerDraft), "firstQB", JSON.stringify(value.qb.firstQbPick));
  for (const qb of value.qb.consensusTopQbs) console.log(`   ${qb.name} mkt ${qb.market}: median ${qb.medianPick}, worst ${qb.worstPick}, past40 ${qb.fellPastPick40}/${SEEDS}`);
  console.log(" need", JSON.stringify(value.needAlignment));
  console.log(" reach/steal", JSON.stringify(value.reachesAndSteals));
  console.log(" specialists", JSON.stringify(value.specialists), "depletion", JSON.stringify(value.depletion));
}
console.log("\ninvariants:", invariantFailures.length ? invariantFailures : "PASS");
process.exit(invariantFailures.length ? 1 : 0);
