// LBHT MDS BETA-13 Package F: Restart variation epoch, engine-level verification (offline).
// Epoch 0 must reproduce the pre-epoch draft exactly; epoch N must be reproducible and differ from epoch 0
// only through the bounded variance (no hard rule changes). Usage (from frontend/): node scripts/runBeta13RestartVariation.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, n) { try { return n(s, c); } catch (e) { if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(e?.code) || !/^\.{1,2}\//.test(s) || path.extname(s)) throw e; try { return n(`${s}.js`, c); } catch { return n(`${s}/index.js`, c); } } } });
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (r) => import(pathToFileURL(path.join(root, "src", r)).href);
const { resolveSportsDraftDecision } = await load("data/sportsIntelligence/SportsIntelligenceEngine.js");
const { buildDraftableProspectPool } = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js");
const { filterP27B2PendingIdentities } = await load("data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js");
const { registerMarketInventory } = await load("data/footballIntelligence/market/MarketOrdering.js");
const { autonomousTradeWindowOpen } = await load("engines/tradeIntelligence/MDSTradeMarketPacing.js");
const rj = (f) => JSON.parse(readFileSync(f, "utf8"));
const players = rj(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json")).filter((r) => !/:source-33[56]$/.test(r.application_prospect_ref));
const teams = new Map(rj(path.join(root, "data", "research-beta10", "reference_teams_2026.json")).map((t) => [t.id, t]));
const order = rj(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json")).filter((p) => p.round <= 3).sort((a, b) => a.pick_number - b.pick_number);
registerMarketInventory(players);
function draft(epoch, rounds) {
  const picks = order.filter((p) => p.round <= rounds).map((p) => ({ id: 5000 + p.pick_number, draft_pick: { pick_number: p.pick_number, round: p.round }, team: teams.get(p.current_team_id), player: null }));
  const taken = new Set(); const ids = [];
  for (const pick of picks) {
    const pool = filterP27B2PendingIdentities(buildDraftableProspectPool(players.filter((p) => !taken.has(p.id)), { draftYear: 2027 }));
    const d = resolveSportsDraftDecision({ players: pool, team: pick.team, pick: epoch ? { ...pick, variationEpoch: epoch } : pick, teamPicks: picks.filter((e) => e.team?.id === pick.team?.id) });
    const chosen = d.execution.player; taken.add(chosen.id); pick.player = chosen; ids.push(chosen.id);
  }
  const windows = picks.map((p) => autonomousTradeWindowOpen({ sessionKey: epoch ? `777:e${epoch}` : "777", pickId: p.id, round: p.draft_pick.round }) ? 1 : 0).join("");
  return { ids, windows };
}
const profile = rj(path.join(root, "data", "research-beta13", "draft_speed_profile.json"));
const e0 = draft(0, 3), e0b = draft(0, 3), e1 = draft(1, 3), e1b = draft(1, 3), e2 = draft(2, 3);
const diff = (a, b) => a.ids.filter((id, i) => id !== b.ids[i]).length;
const result = {
  epoch0MatchesPreEpochEngine: e0.ids.join(",") === profile.after.drafts["3-round"].selectionFingerprint,
  epoch0Reproducible: e0.ids.join() === e0b.ids.join(), epoch1Reproducible: e1.ids.join() === e1b.ids.join() && e1.windows === e1b.windows,
  picksDifferingEpoch1vs0: diff(e1, e0), picksDifferingEpoch2vs1: diff(e2, e1), picks: e0.ids.length,
  tradeWindowsDiffer: e0.windows !== e1.windows,
};
writeFileSync(path.join(root, "data", "research-beta13", "restart_variation_engine.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
const ok = result.epoch0MatchesPreEpochEngine && result.epoch0Reproducible && result.epoch1Reproducible && result.picksDifferingEpoch1vs0 > 0 && result.tradeWindowsDiffer;
process.exit(ok ? 0 : 1);
