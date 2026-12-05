// LBHT MDS BETA-13 Package H: contextual draft variability study (offline, read-only).
//
// Question: does the selection engine's variation concentrate where a club's decision is genuinely
// close (low confidence) and stay small where the choice is clear (high confidence)?
//
// Method (fixed-state): play one all-CPU reference draft (seed 1). At every selection, hold that exact
// state (available prospects, the club's earlier picks) and re-decide it under N session seeds
// (pick id = seed * 1000 + overall, as in production where pick ids are per-session rows).
// The variance-free margin between the club's two best candidates (decisionScore, before the bounded
// organizational variance) classifies each decision:
//   HIGH confidence  margin >= 6%   (the +/-3% variance band cannot reorder them)
//   MEDIUM           2% <= margin < 6%
//   LOW              margin < 2%
// Usage (from frontend/): node scripts/runBeta13DraftVariability.mjs <report.json> [--seeds 24]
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

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
const { resolveSportsDraftDecision } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { scorePlayerForTeam } = await load("engines/DraftBoardEngine.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const reportPath = args.find((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!reportPath) { console.error("usage: <report.json> [--seeds 24]"); process.exit(2); }
const SEEDS = Number(option("--seeds", 24));
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const players = readJson(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"))
  .filter((row) => !["app-prospect:2027:jamari-johnson:source-335", "app-prospect:2027:anthony-smith:source-336"].includes(row.application_prospect_ref));
const teams = readJson(path.join(root, "data", "research-beta10", "reference_teams_2026.json"));
const referencePicks = readJson(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json")).filter((p) => p.round <= 7).sort((a, b) => a.pick_number - b.pick_number);
const teamById = new Map(teams.map((t) => [t.id, t]));
registerMarketInventory(players);
const ordinal = new Map(players.map((p) => [p.id, getMarketOrdinal(p)]));

const picks = referencePicks.map((p) => ({ id: 1000 + p.pick_number, draft_pick: { pick_number: p.pick_number, round: p.round }, team: teamById.get(p.current_team_id), player: null }));
const taken = new Set();
const decisions = [];
for (const pick of picks) {
  const pool = filterP27B2PendingIdentities(buildDraftableProspectPool(players.filter((p) => !taken.has(p.id)), { draftYear: 2027 }));
  const teamPicks = picks.filter((entry) => entry.team?.id === pick.team?.id);
  const positionsDrafted = new Set(teamPicks.filter((e) => e.player).map((e) => String(e.player.position || "").toUpperCase()));
  const counts = new Map();
  const candidateIds = new Set();
  let reference = null;
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const probe = { ...pick, id: seed * 1000 + pick.draft_pick.pick_number };
    const decision = resolveSportsDraftDecision({ players: pool, team: pick.team, pick: probe, teamPicks, governedRecommendation: null });
    const chosen = decision?.execution?.player;
    if (!chosen) continue;
    counts.set(chosen.id, (counts.get(chosen.id) || 0) + 1);
    (decision.rankedCandidates || []).forEach((c) => candidateIds.add(c.playerId));
    if (seed === 1) reference = chosen;
  }
  // Variance-free scores for every candidate any seed ranked in its top five.
  const scored = [...candidateIds].map((id) => pool.find((p) => p.id === id)).filter(Boolean)
    .map((p) => ({ id: p.id, name: p.name, position: p.position, market: ordinal.get(p.id) ?? null, d: scorePlayerForTeam({ player: p, team: pick.team, pick, positionsDrafted }).decisionScore }))
    .sort((a, b) => b.d - a.d);
  const margin = scored.length > 1 && scored[0].d > 0 ? (scored[0].d - scored[1].d) / scored[0].d : 1;
  const modal = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const varianceFreeTop = scored[0];
  const deviating = [...counts.entries()].filter(([id]) => id !== varianceFreeTop?.id);
  decisions.push({
    pick: pick.draft_pick.pick_number, round: pick.draft_pick.round, team: pick.team?.name,
    margin: Math.round(margin * 10000) / 100,
    confidence: margin >= 0.06 ? "HIGH" : margin >= 0.02 ? "MEDIUM" : "LOW",
    distinct: counts.size, modalShare: modal ? modal[1] / SEEDS : 0,
    deviationRate: deviating.reduce((s, [, n]) => s + n, 0) / SEEDS,
    varianceFreeTop: varianceFreeTop ? `${varianceFreeTop.name} ${varianceFreeTop.position} (mkt ${varianceFreeTop.market})` : null,
    deviationMarketShift: deviating.map(([id, n]) => ({ shift: (ordinal.get(id) ?? 0) - (varianceFreeTop?.market ?? 0), n })),
  });
  taken.add(reference.id);
  pick.player = reference;
}

const mean = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 1000) / 1000 : null);
const summarize = (rows) => {
  const shifts = rows.flatMap((r) => r.deviationMarketShift.flatMap((d) => Array(d.n).fill(Math.abs(d.shift))));
  return {
    decisions: rows.length,
    meanDistinctChoices: mean(rows.map((r) => r.distinct)),
    meanModalShare: mean(rows.map((r) => r.modalShare)),
    meanDeviationFromVarianceFreeChoice: mean(rows.map((r) => r.deviationRate)),
    decisionsWithAnyVariation: rows.filter((r) => r.distinct > 1).length,
    meanAbsMarketShiftWhenDeviating: mean(shifts),
    maxAbsMarketShiftWhenDeviating: shifts.length ? Math.max(...shifts) : 0,
  };
};
const byConfidence = Object.fromEntries(["HIGH", "MEDIUM", "LOW"].map((k) => [k, summarize(decisions.filter((d) => d.confidence === k))]));
const byRound = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((r) => [r, { ...summarize(decisions.filter((d) => d.round === r)), lowConfidenceShare: mean(decisions.filter((d) => d.round === r).map((d) => (d.confidence === "LOW" ? 1 : 0))) }]));
const bands = [[0, 0.5], [0.5, 1], [1, 2], [2, 4], [4, 6], [6, 100]].map(([lo, hi]) => ({ marginPct: `${lo}-${hi}`, ...summarize(decisions.filter((d) => d.margin >= lo && d.margin < hi)) }));
const report = {
  contract: "Beta13DraftVariability", generatedAt: new Date().toISOString(), seeds: SEEDS, prospects: players.length,
  method: "fixed-state re-decision of every selection of one all-CPU reference draft under N session seeds",
  byConfidence, byRound, byMarginBand: bands,
  highConfidenceExamples: decisions.filter((d) => d.confidence === "HIGH" && d.round === 1).slice(0, 5),
  lowConfidenceExamples: decisions.filter((d) => d.confidence === "LOW" && d.round <= 2).slice(0, 8),
  decisions,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ byConfidence, byMarginBand: bands }, null, 2));
