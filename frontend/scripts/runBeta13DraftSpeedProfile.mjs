// LBHT MDS BETA-13 completion amendment D: draft speed profile (offline, read-only).
//
// Separates intentional waiting from processing for Standard Very Fast, Express and Auto.
// Processing per CPU selection is measured here for the client-side decision (the same
// resolveSportsDraftDecision call the Draft Room makes, over the production inventory and the full
// 7-round order). Selection persistence (PUT /mock_draft_picks/{id}) and network round trip are
// measured separately (backend harness and a read-only production RTT probe) and passed in with
// --put-ms and --rtt-ms so totals reflect the whole cycle. Rendering is not measured here.
//
// Usage (from frontend/): node scripts/runBeta13DraftSpeedProfile.mjs [report.json] [--put-ms N] [--rtt-ms N] [--label before|after]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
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
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const reportPath = args.find((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--")) || path.join(root, "data", "research-beta13", "draft_speed_profile.json");
const label = option("--label", "current");
const putMs = Number(option("--put-ms", 0));
const rttMs = Number(option("--rtt-ms", 0));

const { resolveSportsDraftDecision } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { registerMarketInventory } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { MODE_CPU_DELAY_MS } = await load("utils/draftSpeed.js");

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const players = readJson(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"))
  .filter((row) => !["app-prospect:2027:jamari-johnson:source-335", "app-prospect:2027:anthony-smith:source-336"].includes(row.application_prospect_ref));
const teams = readJson(path.join(root, "data", "research-beta10", "reference_teams_2026.json"));
const order = readJson(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json")).filter((p) => p.round <= 7).sort((a, b) => a.pick_number - b.pick_number);
const teamById = new Map(teams.map((t) => [t.id, t]));
registerMarketInventory(players);

// Warm module caches once (the browser has loaded the engine before the first CPU pick).
resolveSportsDraftDecision({ players: buildDraftableProspectPool(players, { draftYear: 2027 }), team: teamById.get(order[0].current_team_id), pick: { id: 1, draft_pick: { pick_number: 1, round: 1 } }, teamPicks: [] });

const median = (values) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const p95 = (values) => { const s = [...values].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]; };
const r1 = (n) => Math.round(n * 10) / 10;

function simulate(rounds) {
  const picks = order.filter((p) => p.round <= rounds).map((p) => ({ id: 5000 + p.pick_number, draft_pick: { pick_number: p.pick_number, round: p.round }, team: teamById.get(p.current_team_id), player: null }));
  const taken = new Set(); const decideMs = []; const selections = [];
  for (const pick of picks) {
    const t0 = performance.now();
    const pool = filterP27B2PendingIdentities(buildDraftableProspectPool(players.filter((p) => !taken.has(p.id)), { draftYear: 2027 }));
    const decision = resolveSportsDraftDecision({ players: pool, team: pick.team, pick, teamPicks: picks.filter((e) => e.team?.id === pick.team?.id), governedRecommendation: null });
    decideMs.push(performance.now() - t0);
    const chosen = decision?.execution?.player;
    if (!chosen) throw new Error(`no selection at pick ${pick.draft_pick.pick_number}`);
    taken.add(chosen.id); pick.player = chosen; selections.push(chosen.id);
  }
  return { picks: picks.length, decideMs, selections };
}

const modes = Object.entries(MODE_CPU_DELAY_MS).filter(([mode]) => ["standardVeryFast", "express", "auto"].includes(mode));
const result = { label, generatedAt: new Date().toISOString(), node: process.version, delays: MODE_CPU_DELAY_MS, putMs, rttMs, drafts: {} };
for (const rounds of [1, 3, 7]) {
  const run = simulate(rounds);
  const decideMedian = median(run.decideMs);
  const processingPerPick = decideMedian + putMs + rttMs;
  result.drafts[`${rounds}-round`] = {
    cpuSelections: run.picks,
    decisionMs: { median: r1(decideMedian), p95: r1(p95(run.decideMs)), total: r1(run.decideMs.reduce((s, v) => s + v, 0)) },
    selectionFingerprint: run.selections.join(","),
    modes: Object.fromEntries(modes.map(([mode, delay]) => {
      const waiting = delay * run.picks;
      const processing = run.decideMs.reduce((s, v) => s + v, 0) + (putMs + rttMs) * run.picks;
      return [mode, { intentionalDelayMs: delay, medianCpuSelectionLatencyMs: r1(delay + processingPerPick), intentionalWaitingSeconds: r1(waiting / 1000), processingSeconds: r1(processing / 1000), totalSeconds: r1((waiting + processing) / 1000) }];
    })),
  };
}
const previous = existsSync(reportPath) ? readJson(reportPath) : {};
const report = { ...previous, contract: "LBHT_B13_DRAFT_SPEED_PROFILE", [label]: result };
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
for (const [name, d] of Object.entries(result.drafts)) console.log(name, `decide median ${d.decisionMs.median} ms p95 ${d.decisionMs.p95} ms`, JSON.stringify(Object.fromEntries(Object.entries(d.modes).map(([m, v]) => [m, `${v.totalSeconds}s (wait ${v.intentionalWaitingSeconds}s, processing ${v.processingSeconds}s)`]))));
