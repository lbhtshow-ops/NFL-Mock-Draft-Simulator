// LBHT MDS BETA-10 Package B: matched-seed trade decision simulation (read-only).
//
// Exercises the real MDS Trade Intelligence Engine with the production pick chart, the 2026
// reference order (32 teams, 257 picks), 2027 future capital and the 435-prospect 2027 pool.
// The incoming-offer and CPU-to-CPU generators below mirror Draft.jsx (buildIncomingTradeOffers,
// findAutonomousCpuTrade); with --draft-source they are checked against the source text.
//
// Usage (from frontend/):
//   node scripts/runBeta10TradeCalibrationSimulation.mjs <report.json> [--engine path/to/MDSTradeIntelligenceEngine.js] [--seed 20261203]
// Pass the release-worktree engine as --engine to produce the "before" run.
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
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const reportPath = args.find((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!reportPath) { console.error("usage: <report.json> [--engine file] [--seed n]"); process.exit(2); }
const enginePath = path.resolve(option("--engine", path.join(root, "src", "engines", "tradeIntelligence", "MDSTradeIntelligenceEngine.js")));
const seed = Number(option("--seed", "20261203"));
const engine = await import(pathToFileURL(enginePath).href);
// --offer-scoring even reproduces the BETA-10 "most even package" selection for comparison.
const offerScoring = option("--offer-scoring", "target") === "target" ? await import(pathToFileURL(path.join(root, "src", "engines", "tradeIntelligence", "MDSTradeMarketPacing.js")).href) : {};
const pacing = option("--pacing", "on") === "on" ? await import(pathToFileURL(path.join(root, "src", "engines", "tradeIntelligence", "MDSTradeMarketPacing.js")).href) : null;
const { evaluateMDSTrade, getMDSTradePickValue, resolveMDSLeadershipPackageAdjustment } = engine;

// ---- deterministic RNG -------------------------------------------------------------------------
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rng = mulberry32(seed);
const pickOne = (list) => list[Math.floor(rng() * list.length)];

// ---- fixtures ----------------------------------------------------------------------------------
const draftSource = readFileSync(path.join(root, "src", "pages", "Draft.jsx"), "utf8");
const chartBody = draftSource.slice(draftSource.indexOf("const tradeValueChart = {"), draftSource.indexOf("};", draftSource.indexOf("const tradeValueChart = {")) + 2);
const tradeValueChart = Function(`${chartBody.replace("const tradeValueChart =", "return")}`)();
const teams = JSON.parse(readFileSync(path.join(root, "data", "research-beta10", "reference_teams_2026.json"), "utf8"));
const referencePicks = JSON.parse(readFileSync(path.join(root, "data", "research-beta10", "reference_draft_picks_2026.json"), "utf8"));
const allPlayers = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"))
  .filter((p) => p.draftable !== false)
  .sort((a, b) => (Number(a.rank) || 9999) - (Number(b.rank) || 9999));
const teamById = new Map(teams.map((t) => [t.id, t]));
const basePicks = referencePicks.filter((p) => p.round <= 7).sort((a, b) => a.pick_number - b.pick_number)
  .map((p) => ({ id: p.id, draft_pick: { pick_number: p.pick_number, round: p.round, year: 2026 }, team: teamById.get(p.current_team_id), player: null, isFuturePick: false }));
const futureCapital = teams.flatMap((team) => [1, 2, 3].map((round) => ({ id: `capital:2027-${team.id}-${round}`, assetUid: `2027-${team.id}-${round}`, isDraftCapitalAsset: true, isFuturePick: true, team, draft_pick: { round, pick_number: null, year: 2027 }, player: null })));

let REASONS = null;
// BETA-12: Draft.jsx tries anchor + two assets when no two-asset package fits; --cpu-packages 2 reproduces BETA-11.
const CPU_PACKAGE_ASSETS = Number(option("--cpu-packages", "3"));
const value = (asset) => getMDSTradePickValue(asset, tradeValueChart);
const position = (pick) => !pick.isFuturePick && Number.isInteger(pick?.draft_pick?.pick_number) ? pick.draft_pick.pick_number : Infinity;

// Draft state after `made` selections: best-ranked prospects taken (deterministic board proxy).
const stateAt = (made) => {
  const picks = basePicks.map((p, i) => (i < made ? { ...p, player: allPlayers[i] } : p));
  const available = allPlayers.slice(made);
  const assetsOf = (team) => [...picks.filter((p) => p.team.id === team.id && !p.player), ...futureCapital.filter((c) => c.team.id === team.id)];
  return { picks, available, assetsOf };
};
const evaluate = (state, userAssets, cpuAssets, userTeam, cpuTeam, proposalInitiator) => evaluateMDSTrade(userAssets, cpuAssets, tradeValueChart, {
  userTeam, cpuTeam, availablePlayers: state.available, proposalInitiator, cpuInventory: state.assetsOf(cpuTeam), draftYear: 2026,
});
const verdictLabel = (evaluation) => {
  const edge = Number(evaluation?.marketAssessment?.cpuEdgePercent);
  if (Math.abs(edge) <= 2) return "FAIR";
  return edge > 2 ? "FAVORS_CPU" : "FAVORS_USER";
};
const band = (edge) => edge < -10 ? "<-10" : edge < -5 ? "-10..-5" : edge < -2 ? "-5..-2" : edge <= 2 ? "-2..+2 (Fair)" : edge <= 5 ? "+2..+5" : edge <= 10 ? "+5..+10" : ">+10";
const BANDS = ["<-10", "-10..-5", "-5..-2", "-2..+2 (Fair)", "+2..+5", "+5..+10", ">+10"];
const tally = () => Object.fromEntries(BANDS.map((b) => [b, { n: 0, accepted: 0 }]));
const rate = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { n: v.n, accepted: v.accepted, rate: v.n ? Math.round((v.accepted / v.n) * 1000) / 10 : null }]));

// ---- Scenario 1: user-built proposals across fairness bands ------------------------------------
const userProposals = { USER_MOVES_UP: tally(), USER_MOVES_DOWN: tally() };
const fairByTeam = {};
const state0 = stateAt(0);
for (let trial = 0; trial < 3000; trial += 1) {
  const made = pickOne([0, 0, 8, 16, 24, 40]);
  const state = made ? stateAt(made) : state0;
  const userTeam = pickOne(teams);
  const partner = pickOne(teams.filter((t) => t.id !== userTeam.id));
  const userAssets = state.assetsOf(userTeam).filter((a) => !a.isFuturePick && a.draft_pick.round <= 3);
  const partnerAssets = state.assetsOf(partner).filter((a) => !a.isFuturePick && a.draft_pick.round <= 3);
  if (!userAssets.length || !partnerAssets.length) continue;
  const mine = pickOne(userAssets);
  const theirs = pickOne(partnerAssets.filter((a) => Math.abs(position(a) - position(mine)) <= 32) || partnerAssets);
  if (!theirs || position(theirs) === position(mine)) continue;
  const userMovesUp = position(theirs) < position(mine);
  const upper = userMovesUp ? theirs : mine; // asset being acquired by the team moving up
  const lowerAnchor = userMovesUp ? mine : theirs;
  const pool = (userMovesUp ? state.assetsOf(userTeam) : state.assetsOf(partner)).filter((a) => a.id !== lowerAnchor.id && position(a) > position(upper));
  const extra = pickOne([null, ...pool]);
  const pkg = extra ? [lowerAnchor, extra] : [lowerAnchor];
  const evaluation = userMovesUp ? evaluate(state, pkg, [upper], userTeam, partner, "USER") : evaluate(state, [upper], pkg, userTeam, partner, "USER");
  const edge = Number(evaluation.marketAssessment.cpuEdgePercent);
  const bucket = userProposals[userMovesUp ? "USER_MOVES_UP" : "USER_MOVES_DOWN"][band(edge)];
  bucket.n += 1; if (evaluation.acceptedByCpu) bucket.accepted += 1;
  if (Math.abs(edge) <= 2) { const k = partner.name; fairByTeam[k] ||= { n: 0, accepted: 0 }; fairByTeam[k].n += 1; if (evaluation.acceptedByCpu) fairByTeam[k].accepted += 1; }
}

// ---- Scenario 2: incoming CPU offers (mirror of Draft.jsx buildIncomingTradeOffers) -------------
const buildIncomingTradeOffers = (state, tradeTeam, userControlledTeams) => {
  const yourAssets = state.assetsOf(tradeTeam);
  const yourAnchors = yourAssets.filter((p) => Number.isFinite(position(p))).sort((a, b) => position(a) - position(b)).slice(0, 2);
  if (!yourAnchors.length) return [];
  const total = (assets) => assets.reduce((sum, p) => sum + value(p), 0);
  const buildPackages = (anchor, assets, target, targetValue) => {
    const extras = assets.filter((p) => p.id !== anchor.id && position(p) > position(target));
    const candidates = [];
    const add = (pkg) => { const amount = total(pkg); const spread = Math.abs(amount - targetValue) / Math.max(amount, targetValue, 1) * 100; if (spread <= 12) candidates.push({ assets: pkg, spread, amount }); };
    for (let i = 0; i < extras.length; i++) { add([anchor, extras[i]]); for (let j = i + 1; j < extras.length; j++) add([anchor, extras[i], extras[j]]); }
    const ordered = candidates.sort((a, b) => a.spread - b.spread || a.assets.length - b.assets.length);
    const selected = new Set([...ordered.filter((c) => c.amount >= targetValue).slice(0, 4), ...ordered.filter((c) => c.amount < targetValue).slice(0, 4)]);
    for (const c of ordered) { if (selected.size >= 8) break; selected.add(c); }
    return [...selected].map((c) => c.assets);
  };
  const offers = [];
  for (const partner of teams) {
    if (userControlledTeams.includes(partner.id)) continue;
    const assets = state.assetsOf(partner);
    const partnerAnchors = assets.filter((p) => Number.isFinite(position(p))).sort((a, b) => position(a) - position(b));
    let best = null;
    const consider = (yourPackage, cpuPackage) => {
      const evaluation = evaluate(state, yourPackage, cpuPackage, tradeTeam, partner, "CPU");
      if (!evaluation.acceptedByCpu) return;
      const prior = evaluation.teamContextAssessment?.cpu?.historicalPrior;
      const leadershipPackage = resolveMDSLeadershipPackageAdjustment({ team: partner, moveDirection: evaluation.cpuMovesUp ? "UP" : evaluation.userMovesUp ? "DOWN" : "NEUTRAL", futureIn: yourPackage.filter((a) => a.isFuturePick).length, futureOut: cpuPackage.filter((a) => a.isFuturePick).length });
      const anchor = yourPackage.filter((a) => Number.isFinite(position(a))).sort((a, b) => position(a) - position(b))[0];
      // BETA-11 mirror of Draft.jsx: score against the club's own negotiating target.
      const scoreInput = { evaluation, partnerKey: partner.id, anchorKey: anchor?.id ?? yourPackage.map((a) => a.id).sort().join("|"), assetCount: yourPackage.length + cpuPackage.length, priorDirection: prior?.direction, leadershipScoreAdjustment: leadershipPackage.scoreAdjustment };
      const legacy = evaluation.percentDifference + (yourPackage.length + cpuPackage.length - 2) * 0.5 - (evaluation.cpuMovesUp ? 1 : -1) * Number(prior?.direction || 0) * 2 - Number(evaluation.prospectOpportunityAssessment?.influencePercent || 0) * 0.3 + leadershipPackage.scoreAdjustment;
      const score = offerScoring.incomingOfferNegotiationScore ? offerScoring.incomingOfferNegotiationScore(scoreInput) : legacy;
      const packageScore = offerScoring.incomingOfferPackageScore ? offerScoring.incomingOfferPackageScore(scoreInput) : legacy;
      const offer = { id: `incoming-${partner.id}-${yourPackage.map((a) => a.id).sort().join("|")}-${cpuPackage.map((a) => a.id).sort().join("|")}`, fromTeam: partner, anchorAssetId: anchor?.id ?? null, partner: partner.name, evaluation, negotiationScore: score, packageScore, yourPackage, cpuPackage };
      if (!best || packageScore < best.packageScore) best = offer;
    };
    for (const yours of yourAnchors) {
      const nearby = partnerAnchors.filter((p) => position(p) !== position(yours) && Math.abs(position(p) - position(yours)) <= 32).slice(0, 3);
      for (const theirs of nearby) {
        if (position(theirs) > position(yours)) for (const pkg of buildPackages(theirs, assets, yours, value(yours))) consider([yours], pkg);
        else for (const pkg of buildPackages(yours, yourAssets, theirs, value(theirs))) consider(pkg, [theirs]);
      }
    }
    if (best) offers.push(best);
  }
  return offers.sort((a, b) => a.negotiationScore - b.negotiationScore).slice(0, 5);
};
const incoming = { states: 0, offers: 0, byLabel: { FAIR: 0, FAVORS_CPU: 0, FAVORS_USER: 0 }, byDirection: { CPU_MOVES_UP: 0, USER_MOVES_UP: 0 }, edges: [], statesWithNoOffer: 0, statesWithUserFavorableOffer: 0 };
for (const made of [0, 6, 12, 20, 28, 40, 56]) {
  const state = stateAt(made);
  for (const team of teams) {
    if (!state.assetsOf(team).some((a) => Number.isFinite(position(a)) && a.draft_pick.round <= 2)) continue;
    const offers = buildIncomingTradeOffers(state, team, [team.id]);
    incoming.states += 1;
    if (!offers.length) incoming.statesWithNoOffer += 1;
    if (offers.some((o) => verdictLabel(o.evaluation) !== "FAVORS_CPU")) incoming.statesWithUserFavorableOffer += 1;
    for (const o of offers) {
      incoming.offers += 1;
      incoming.byLabel[verdictLabel(o.evaluation)] += 1;
      incoming.byDirection[o.evaluation.cpuMovesUp ? "CPU_MOVES_UP" : "USER_MOVES_UP"] += 1;
      incoming.edges.push(Number(o.evaluation.marketAssessment.cpuEdgePercent));
    }
  }
}
const sortedEdges = [...incoming.edges].sort((a, b) => a - b);
incoming.edgeMedian = sortedEdges.length ? sortedEdges[Math.floor(sortedEdges.length / 2)] : null;
incoming.edgeMean = sortedEdges.length ? Math.round((sortedEdges.reduce((a, b) => a + b, 0) / sortedEdges.length) * 10) / 10 : null;
delete incoming.edges;

// ---- Scenario 3: CPU-to-CPU trades (mirror of Draft.jsx findAutonomousCpuTrade) ----------------
const findAutonomousCpuTrade = (state, onClockPick, userControlledTeams) => {
  const seller = onClockPick.team;
  if (userControlledTeams.includes(seller.id)) return null;
  const targetPosition = position(onClockPick);
  const targetValue = value(onClockPick);
  const buyerTeams = new Map();
  for (const entry of state.picks) {
    const p = position(entry);
    if (entry.player || entry.team.id === seller.id || userControlledTeams.includes(entry.team.id) || p <= targetPosition || p > targetPosition + 16) continue;
    const prev = buyerTeams.get(entry.team.id);
    if (!prev || p < prev.draft_pick.pick_number) buyerTeams.set(entry.team.id, entry);
  }
  const candidates = [];
  for (const anchor of [...buyerTeams.values()].slice(0, 8)) {
    const buyer = anchor.team;
    const extras = state.assetsOf(buyer).filter((a) => a.id !== anchor.id && (a.isDraftCapitalAsset || a.draft_pick.pick_number > anchor.draft_pick.pick_number))
      .map((asset) => ({ asset, amount: value(asset) })).filter((e) => e.amount > 0)
      .sort((a, b) => Math.abs(targetValue - value(anchor) - a.amount) - Math.abs(targetValue - value(anchor) - b.amount)).slice(0, 12);
    // Mirror of Draft.jsx (BETA-12): anchor + two extras when no two-asset package fits this anchor.
    const shapes = extras.map((extra) => [extra]);
    if (CPU_PACKAGE_ASSETS >= 3) for (let i = 0; i < extras.length; i += 1) for (let j = i + 1; j < extras.length; j += 1) shapes.push([extras[i], extras[j]]);
    const before = candidates.length;
    for (const shape of shapes) {
      if (shape.length > 1 && candidates.length > before) break;
      const pkg = [anchor, ...shape.map((e) => e.asset)];
      const amount = value(anchor) + shape.reduce((sum, e) => sum + e.amount, 0);
      const spread = Math.abs(amount - targetValue) / Math.max(amount, targetValue) * 100;
      if (!Number.isFinite(spread) || spread > 12) { REASONS && (REASONS.spread += 1); continue; }
      const sellerEvaluation = evaluate(state, pkg, [onClockPick], buyer, seller, "CPU_RESPONSE");
      const buyerEvaluation = evaluate(state, [onClockPick], pkg, seller, buyer, "CPU");
      const opportunity = Number(buyerEvaluation.prospectOpportunityAssessment?.influencePercent || 0);
      if (REASONS) { if (!sellerEvaluation.acceptedByCpu) REASONS.sellerRejects += 1; if (!buyerEvaluation.acceptedByCpu) REASONS.buyerRejects += 1; if (opportunity <= 0) REASONS.noOpportunity += 1; }
      if (!sellerEvaluation.acceptedByCpu || !buyerEvaluation.acceptedByCpu || !buyerEvaluation.cpuMovesUp || !sellerEvaluation.userMovesUp || opportunity <= 0) continue;
      candidates.push({ seller: seller.name, buyer: buyer.name, sellerEdge: sellerEvaluation.marketAssessment.cpuEdgePercent, score: spread - Math.min(opportunity, 5) * 0.3 });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0] || null;
};
// Candidate existence is computed once per selection (7 rounds); the pacing window is then
// applied for 50 independent draft sessions, giving expected CPU-to-CPU trades per draft.
const SESSIONS = 50;
const cpuToCpu = { picksExamined: 0, picksWithQualifyingTrade: 0, qualifyingByRound: {}, sessions: SESSIONS, tradesPerDraftByRound: {}, tradesPerDraft: 0, historicalPerDraftByRound: { 1: 5.1, 2: 6.1, 3: 4.8, 4: 3.7, 5: 3.6, 6: 2.4, 7: 1.5 }, sellerEdgeMedian: null };
const userTeamForCpuRun = teams.find((t) => t.name === "Titans") || teams[0];
const qualifying = [];
for (let made = 0; made < basePicks.length && made < allPlayers.length; made += 1) {
  const state = stateAt(made);
  const onClock = state.picks[made];
  if (!onClock || onClock.team.id === userTeamForCpuRun.id) continue;
  cpuToCpu.picksExamined += 1;
  REASONS = process.env.BETA12_TRADE_DEBUG && [1, 7].includes(onClock.draft_pick.round) ? { spread: 0, sellerRejects: 0, buyerRejects: 0, noOpportunity: 0 } : null;
  const trade = findAutonomousCpuTrade(state, onClock, [userTeamForCpuRun.id]);
  if (REASONS && !trade) console.error(`no trade R${onClock.draft_pick.round} #${position(onClock)} ${onClock.team.name} ${JSON.stringify(REASONS)}`);
  if (!trade) continue;
  cpuToCpu.picksWithQualifyingTrade += 1;
  const round = onClock.draft_pick.round;
  cpuToCpu.qualifyingByRound[round] = (cpuToCpu.qualifyingByRound[round] || 0) + 1;
  qualifying.push({ pickId: onClock.id, round, sellerEdge: trade.sellerEdge });
}
for (let s = 0; s < SESSIONS; s += 1) {
  for (const entry of qualifying) {
    if (pacing && !pacing.autonomousTradeWindowOpen({ sessionKey: `sim-${seed}-${s}`, pickId: entry.pickId, round: entry.round })) continue;
    cpuToCpu.tradesPerDraftByRound[entry.round] = (cpuToCpu.tradesPerDraftByRound[entry.round] || 0) + 1 / SESSIONS;
    cpuToCpu.tradesPerDraft += 1 / SESSIONS;
  }
}
cpuToCpu.tradesPerDraftByRound = Object.fromEntries(Object.entries(cpuToCpu.tradesPerDraftByRound).map(([k, v]) => [k, Math.round(v * 10) / 10]));
cpuToCpu.tradesPerDraft = Math.round(cpuToCpu.tradesPerDraft * 10) / 10;
const sellerEdges = qualifying.map((q) => Number(q.sellerEdge)).sort((a, b) => a - b);
cpuToCpu.sellerEdgeMedian = sellerEdges.length ? sellerEdges[Math.floor((sellerEdges.length - 1) / 2)] : null;

// ---- Scenario 2b: sequential offer announcements (picks 1-96, user rejects every popup) ---------
const announcements = { teams: [], before: { popups: 0, sameClubRepeats: 0 }, after: { popups: 0, sameClubRepeats: 0, waitedForSpacing: 0 }, afterExpress: { popups: 0 } };
for (const userTeam of [...teams].sort(() => rng() - 0.5).slice(0, 4)) {
  announcements.teams.push(userTeam.name);
  const sim = { before: { known: null, dismissed: new Set(), lastClub: new Map() }, after: { known: null, families: new Set(), rejected: new Map(), last: null, lastClub: new Map() }, express: { known: null, families: new Set(), rejected: new Map(), last: null } };
  for (let made = 0; made < 96; made += 1) {
    const state = stateAt(made);
    const pickNumber = made + 1;
    if (!state.assetsOf(userTeam).some((a) => Number.isFinite(position(a)))) break;
    const offers = buildIncomingTradeOffers(state, userTeam, [userTeam.id]);
    // before: Draft.jsx V14 logic - any offer id not seen before raises a popup.
    {
      const b = sim.before; const ids = offers.map((o) => o.id);
      if (b.known === null) b.known = new Set(ids);
      else {
        const fresh = offers.filter((o) => !b.known.has(o.id) && !b.dismissed.has(o.id));
        ids.forEach((id) => b.known.add(id));
        if (fresh.length) {
          announcements.before.popups += 1;
          const club = fresh[0].fromTeam.id;
          if (b.lastClub.has(club) && pickNumber - b.lastClub.get(club) < 8) announcements.before.sameClubRepeats += 1;
          b.lastClub.set(club, pickNumber);
          b.dismissed.add(fresh[0].id);
        }
      }
    }
    if (!pacing) continue;
    {
      const a = sim.after;
      const visible = pacing.filterSuppressedOffers(offers, a.rejected, pickNumber);
      if (a.known === null) { a.known = true; visible.forEach((o) => a.families.add(pacing.incomingOfferFamily(o))); continue; }
      const choice = pacing.selectOfferAnnouncement({ offers: visible, announcedFamilies: a.families, dismissedIds: new Set(), currentPickNumber: pickNumber, lastAnnouncementPick: a.last });
      if (choice.waiting) announcements.after.waitedForSpacing += 1;
      if (choice.offer) {
        announcements.after.popups += 1;
        visible.forEach((o) => a.families.add(pacing.incomingOfferFamily(o)));
        a.last = pickNumber;
        const club = choice.offer.fromTeam.id;
        if (a.lastClub.has(club) && pickNumber - a.lastClub.get(club) < 8) announcements.after.sameClubRepeats += 1;
        a.lastClub.set(club, pickNumber);
        a.rejected.set(pacing.incomingOfferFamily(choice.offer), pickNumber);
      }
    }
    {
      const x = sim.express;
      const visible = pacing.filterSuppressedOffers(offers, x.rejected, pickNumber);
      if (x.known === null) { x.known = true; visible.forEach((o) => x.families.add(pacing.incomingOfferFamily(o))); continue; }
      const choice = pacing.selectOfferAnnouncement({ offers: visible, announcedFamilies: x.families, dismissedIds: new Set(), currentPickNumber: pickNumber, lastAnnouncementPick: x.last, minGapPicks: pacing.offerAnnouncementMinGap("express") });
      if (choice.offer) { announcements.afterExpress.popups += 1; visible.forEach((o) => x.families.add(pacing.incomingOfferFamily(o))); x.last = pickNumber; x.rejected.set(pacing.incomingOfferFamily(choice.offer), pickNumber); }
    }
  }
}

// ---- Scenario 2c (BETA-12): one user controlling several clubs, picks 1-96 ---------------------
// "first": offers follow the first controlled club (Draft.jsx before BETA-12, unless the user
// switches the Trade Center club). "next": offers follow the controlled club picking soonest.
// Same once-per-negotiation rule, club cooldown and session-wide popup spacing; the user rejects every popup.
const multiTeam = {};
for (const [rule, mode] of [["first", "standard"], ["next", "standard"], ["next", "express"]]) {
  const clubs = [...teams].sort((a, b) => a.name.localeCompare(b.name)).filter((_, i) => i % 8 === 0).slice(0, 4);
  const sim = { known: null, families: new Set(), rejected: new Map(), last: null };
  const out = { clubs: clubs.map((c) => c.name), popups: 0, popupsByClub: {}, clubsWithOffers: new Set() };
  for (let made = 0; made < 96; made += 1) {
    const state = stateAt(made);
    const pickNumber = made + 1;
    const upcoming = (club) => Math.min(...state.assetsOf(club).map(position).filter(Number.isFinite));
    const active = rule === "first" ? clubs[0] : [...clubs].sort((a, b) => upcoming(a) - upcoming(b))[0];
    if (!Number.isFinite(upcoming(active))) continue;
    const offers = buildIncomingTradeOffers(state, active, clubs.map((c) => c.id));
    if (offers.length) out.clubsWithOffers.add(active.name);
    const visible = pacing ? pacing.filterSuppressedOffers(offers, sim.rejected, pickNumber) : offers;
    if (sim.known === null) { sim.known = true; visible.forEach((o) => sim.families.add(`${active.id}>${pacing.incomingOfferFamily(o)}`)); continue; }
    const fams = new Set([...sim.families].filter((f) => f.startsWith(`${active.id}>`)).map((f) => f.split(">")[1]));
    const choice = pacing.selectOfferAnnouncement({ offers: visible, announcedFamilies: fams, dismissedIds: new Set(), currentPickNumber: pickNumber, lastAnnouncementPick: sim.last, minGapPicks: pacing.offerAnnouncementMinGap(mode) });
    if (choice.offer) {
      out.popups += 1; out.popupsByClub[active.name] = (out.popupsByClub[active.name] || 0) + 1;
      visible.forEach((o) => sim.families.add(`${active.id}>${pacing.incomingOfferFamily(o)}`));
      sim.last = pickNumber;
      sim.rejected.set(pacing.incomingOfferFamily(choice.offer), pickNumber);
    }
  }
  out.clubsWithOffers = [...out.clubsWithOffers];
  multiTeam[`${rule}-${mode}`] = out;
}

// ---- Scenario 4: replay of completed NFL draft trades (2011-2025) -------------------------------
// Every trade here was agreed by the team moving down, so the engine (seller = CPU, buyer = user)
// should accept most of them. Valued with the simulator's own chart; conditional picks excluded.
const { resolveNflFranchiseCode } = await import(pathToFileURL(path.join(root, "src", "utils", "nflTeamAbbreviations.js")).href);
const history = JSON.parse(readFileSync(path.join(root, "data", "p28-historical-trade-evidence", "20261127-193925", "historical-trade-evidence-v2.json"), "utf8"));
const teamByCode = new Map(teams.map((t) => [resolveNflFranchiseCode(t), t]));
const ALIAS = { OAK: "LV", SD: "LAC", STL: "LAR", LA: "LAR", JAC: "JAX", WSH: "WAS" };
const replay = { trades: 0, accepted: 0, byBand: {}, byDistance: {}, sellerEdges: [] };
for (const trade of history.transactions) {
  if (trade.season < 2011 || !trade.tradeUpTeam || !trade.tradeDownTeam || trade.teams.length !== 2) continue;
  if (trade.assets.some((a) => a.conditional || !Number.isInteger(a.round) || a.round > 7)) continue;
  const buyer = teamByCode.get(ALIAS[trade.tradeUpTeam] || trade.tradeUpTeam);
  const seller = teamByCode.get(ALIAS[trade.tradeDownTeam] || trade.tradeDownTeam);
  if (!buyer || !seller) continue;
  const asAsset = (a, i) => {
    const future = a.pickYear > trade.season;
    if (!future && !Number.isInteger(a.overallPick)) return null;
    return { id: `h${trade.tradeId}-${i}`, isFuturePick: future, draft_pick: { round: a.round, pick_number: future ? null : a.overallPick, year: a.pickYear } };
  };
  const assets = trade.assets.map(asAsset);
  if (assets.some((a) => !a)) continue;
  const buyerGives = assets.filter((_, i) => trade.assets[i].fromTeam === trade.tradeUpTeam);
  const sellerGives = assets.filter((_, i) => trade.assets[i].fromTeam === trade.tradeDownTeam);
  if (!buyerGives.length || !sellerGives.length) continue;
  const evaluation = evaluateMDSTrade(buyerGives, sellerGives, tradeValueChart, { userTeam: buyer, cpuTeam: seller, availablePlayers: [], proposalInitiator: "USER" });
  const target = Number(trade.targetPick);
  const tband = target <= 10 ? "01-10" : target <= 32 ? "11-32" : target <= 64 ? "33-64" : target <= 100 ? "65-100" : "101+";
  replay.byBand[tband] ||= { n: 0, accepted: 0 };
  replay.trades += 1; replay.byBand[tband].n += 1;
  if (evaluation.acceptedByCpu) { replay.accepted += 1; replay.byBand[tband].accepted += 1; }
  replay.sellerEdges.push(Number(evaluation.marketAssessment.cpuEdgePercent));
  (replay.byBand[tband].edges ||= []).push(Number(evaluation.marketAssessment.cpuEdgePercent));
  const dband = trade.slotsMoved <= 5 ? "move<=5" : trade.slotsMoved <= 12 ? "move6-12" : "move13+";
  (replay.byDistance[dband] ||= []).push(Number(evaluation.marketAssessment.cpuEdgePercent));
}
const se = [...replay.sellerEdges].sort((a, b) => a - b);
const q = (p) => se[Math.floor(p * (se.length - 1))];
replay.sellerEdgeQuartiles = { p10: q(0.1), p25: q(0.25), median: q(0.5), p75: q(0.75), p90: q(0.9) };
replay.acceptanceRate = Math.round((replay.accepted / replay.trades) * 1000) / 10;
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
for (const b of Object.values(replay.byBand)) { b.medianSellerEdge = median(b.edges); delete b.edges; }
replay.byDistance = Object.fromEntries(Object.entries(replay.byDistance).map(([k, v]) => [k, { n: v.length, medianSellerEdge: median(v) }]));
delete replay.sellerEdges;

const fairTeamsNeverAccepting = Object.entries(fairByTeam).filter(([, v]) => v.n >= 3 && v.accepted === 0).map(([k]) => k);
const report = {
  contract: "Beta10TradeCalibrationSimulation",
  generatedAt: new Date().toISOString(),
  seed,
  engine: path.relative(path.join(root, ".."), enginePath),
  engineVersion: engine.MDS_TRADE_INTELLIGENCE_VERSION,
  pool: allPlayers.length,
  userProposals: { USER_MOVES_UP: rate(userProposals.USER_MOVES_UP), USER_MOVES_DOWN: rate(userProposals.USER_MOVES_DOWN) },
  fairTradeAcceptanceByPartner: Object.fromEntries(Object.entries(fairByTeam).sort().map(([k, v]) => [k, `${v.accepted}/${v.n}`])),
  fairTeamsNeverAccepting,
  incomingOffers: incoming,
  cpuToCpu,
  historicalReplay: replay,
  announcements,
  multiTeamAnnouncements: multiTeam,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ engineVersion: report.engineVersion, userProposals: report.userProposals, fairTeamsNeverAccepting: fairTeamsNeverAccepting.length, incomingOffers: incoming, cpuToCpu: { ...cpuToCpu, sellerEdges: undefined }, historicalReplay: replay, announcements }, null, 1));
