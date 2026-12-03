// BETA-10 Package B: CPU selection review metrics over a depletion-simulation report (read-only).
// Usage (from frontend/): node scripts/analyzeBeta10CpuSelectionReview.mjs <simulation.json> <players.json> <out.json>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, n) { try { return n(s, c); } catch (e) { if (!/^\.{1,2}\//.test(s) || path.extname(s)) throw e; try { return n(`${s}.js`, c); } catch { return n(`${s}/index.js`, c); } } } });
const here = path.dirname(fileURLToPath(import.meta.url));
const load = (r) => import(pathToFileURL(path.join(here, "..", "src", r)).href);
const { registerMarketInventory, getMarketOrdinal } = await load("data/footballIntelligence/market/MarketOrdering.js");
const [simPath, playersPath, outPath] = process.argv.slice(2);
const sim = JSON.parse(readFileSync(simPath, "utf8"));
const players = JSON.parse(readFileSync(playersPath, "utf8"));
registerMarketInventory(players);
// BETA-11: join by id when the simulation recorded one, otherwise by name AND position.
// A name-only join matched OT Carter Smith (ordinal 33) to the non-draftable QB duplicate
// (source-315, ordinal 415), which produced the false "Carter Smith at pick 21" finding.
const byId = new Map(players.map((p) => [p.id, p]));
const byNamePosition = new Map(players.map((p) => [`${p.name}|${p.position}`, p]));
const resolvePlayer = (s) => byId.get(s.playerId ?? s.player_id) || byNamePosition.get(`${s.player}|${s.position}`) || null;
const rows = sim.selections.map((s) => { const player = resolvePlayer(s); return { ...s, marketOrdinal: player ? getMarketOrdinal(player) : null, joined: Boolean(player) }; });
const median = (l) => { const a = [...l].sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };
const round = (r) => rows.filter((x) => x.round === r);
const reach = (x) => x.marketOrdinal - x.pick; // positive: taken earlier than the market ordinal
const perRound = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((r) => { const l = round(r); return [r, { picks: l.length, medianReach: median(l.map(reach)), reachesOver32: l.filter((x) => reach(x) > 32).length, fallsOver32: l.filter((x) => reach(x) < -32).length }]; }));
const specialists = rows.filter((x) => ["K", "P", "LS"].includes(String(x.position).toUpperCase()));
const qbR1 = round(1).filter((x) => x.group === "QB").length;
const report = { contract: "Beta10CpuSelectionReview", source: path.basename(simPath), picks: rows.length, perRound, r1ByGroup: sim.selectionsByRound?.[1], qbInRound1: qbR1, specialists: specialists.map((x) => ({ pick: x.pick, position: x.position, player: x.player, marketOrdinal: x.marketOrdinal })), round1: round(1).map((x) => ({ pick: x.pick, team: x.team, player: x.player, position: x.position, marketOrdinal: x.marketOrdinal })) };
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ perRound, qbInRound1: qbR1, specialists: report.specialists.length, specialistPicks: report.specialists.map((x) => `${x.pick}${x.position}`).join(","), round1: report.round1.map((x) => `${x.pick}:${x.position}#${x.marketOrdinal}`).join(" ") }, null, 1));
