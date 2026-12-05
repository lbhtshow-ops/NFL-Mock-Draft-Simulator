// LBHT MDS BETA-11 checks. Exits 1 on any failure.
// Usage (from frontend/): node scripts/runBeta11Checks.mjs
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); } catch (error) {
      if (!/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
      try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); }
    }
  },
});

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (relative) => readFileSync(path.join(root, "src", relative), "utf8");
const load = (relative) => import(pathToFileURL(path.join(root, "src", relative)).href);
let passed = 0; let failed = 0;
const check = (ok, label) => { if (ok) { passed += 1; console.log(`PASS  ${label}`); } else { failed += 1; console.log(`FAIL  ${label}`); } };

// ---- A. CPU selection ---------------------------------------------------------------------------
const { getPositionValue } = await load("engines/PositionValues.js");
const { resolveQuarterbackDraftNeed } = await load("engines/TeamFitEngine.js");
check(["K", "P", "LS"].every((p) => getPositionValue(p) > 0 && getPositionValue(p) < getPositionValue("RB")), "A: specialists have a positional value below every other position (still draftable)");
check(getPositionValue("QB") === 1.35 && getPositionValue("EDGE") === getPositionValue("DE"), "A: existing positional values unchanged");
const qb = (state, years, extra = {}) => ({ continuityState: state, activeQuarterbacks: [{ starter: true, yearsExperience: years }], ...extra });
const vet = resolveQuarterbackDraftNeed(qb("CURRENT_VETERAN_STARTER_PRESENT", 6), { qb: 5 });
const young = resolveQuarterbackDraftNeed(qb("RECENT_DEVELOPMENTAL_STARTER_INVESTMENT", 0), { qb: 5 });
const succession = resolveQuarterbackDraftNeed(qb("CURRENT_VETERAN_STARTER_PRESENT", 14), { qb: 5 });
const none = resolveQuarterbackDraftNeed(qb("NO_CURRENT_STARTER_IDENTIFIED", null), { qb: 9 });
check(vet.multiplier < 0.85 && young.multiplier < vet.multiplier, "A: an established or newly invested starter suppresses QB need");
check(succession.multiplier > vet.multiplier && succession.basis === "VETERAN_STARTER_SUCCESSION", "A: a veteran in year 12+ is a succession need");
check(none.multiplier > 1.1, "A: a club without a starter keeps a strong QB need");
check(resolveQuarterbackDraftNeed(qb("CURRENT_VETERAN_STARTER_PRESENT", 6), { qb: 9 }).multiplier > vet.multiplier, "A: the club's own QB need rating still moves the value (reaches stay possible)");
const teamFit = src("engines/TeamFitEngine.js");
check(teamFit.includes('SINGLE_SLOT_POSITIONS = new Set(["K", "P", "LS"])') && teamFit.includes("singleSlotPosition"), "A: one kicker/punter/snapper on the depth chart is not a need");
check(!/forceSelection|maxPerRound|positionCap|roundQuota/i.test(teamFit), "A: no positional quotas or forced selections");
const analysis = readFileSync(path.join(root, "scripts", "analyzeBeta10CpuSelectionReview.mjs"), "utf8");
check(analysis.includes("byId.get(") && analysis.includes("byNamePosition") && !analysis.includes("byName.get(s.player)"), "A: selection review joins by id (or name+position), not name alone");
const after = path.join(root, "data", "research-beta11", "cpu_selection_after.json");
if (existsSync(after)) {
  const report = JSON.parse(readFileSync(after, "utf8"));
  check(report.failures.length === 0 && report.picksSimulated === 257, "A: matched-seed simulation completes all 257 picks");
  check((report.metrics.round1Groups.QB || 0) <= 6 && report.metrics.specialists.length <= 6, "A: matched-seed outcome within the 2011-2025 historical range (R1 QBs <= 6, specialists <= 6)");
}

// ---- B. Incoming offer balance ----------------------------------------------------------------
const pacing = await load("engines/tradeIntelligence/MDSTradeMarketPacing.js");
const engineSource = src("engines/tradeIntelligence/MDSTradeIntelligenceEngine.js");
// BETA-12 bumped the engine to V1.13 (future-pick round layout); V1.12 or later satisfies this check.
check(/"MDS-TRADE-INTELLIGENCE-V1\.(1[2-9]|[2-9]\d)-BETA\d+"/.test(engineSource) && engineSource.includes("cpuInitiationEdgeRange,"), "B: engine V1.12+ reports the CPU initiation edge range");
check(engineSource.includes("cpuGivesValue >= userGivesValue") && engineSource.includes("uncompensatedCpuMoveUp"), "B: CPU trade-up compensation safeguards retained");
const evaluation = (cpuMovesUp, edge, range, required = 0) => ({ cpuMovesUp, userMovesUp: !cpuMovesUp, marketAssessment: { cpuEdgePercent: edge }, leverageAssessment: { requiredCpuEdgePercent: required, cpuInitiationEdgeRange: range } });
const upTargets = Array.from({ length: 60 }, (_, i) => pacing.incomingOfferTargetEdge({ evaluation: evaluation(true, 0, { min: -8, max: 0 }, -8), partnerKey: i, anchorKey: 7 }));
check(upTargets.every((t) => t >= -8 && t <= 0) && new Set(upTargets.map((t) => Math.round(t))).size > 3, "B: trade-up targets stay inside the acceptable range and vary by club");
const downTargets = Array.from({ length: 60 }, (_, i) => pacing.incomingOfferTargetEdge({ evaluation: evaluation(false, 0, { min: 5, max: null }, 1.5), partnerKey: i, anchorKey: 7 }));
check(downTargets.every((t) => t >= 5), "B: trade-down targets respect the club's floor");
check(pacing.incomingOfferTargetEdge({ evaluation: evaluation(true, 0, { min: -8, max: 0 }, -8), partnerKey: 3, anchorKey: 9 }) === pacing.incomingOfferTargetEdge({ evaluation: evaluation(true, 0, { min: -8, max: 0 }, -8), partnerKey: 3, anchorKey: 9 }), "B: negotiating stance is deterministic per club and pick");
const near = pacing.incomingOfferPackageScore({ evaluation: evaluation(false, 6, { min: 6, max: null }, 6), partnerKey: 1, anchorKey: 1 });
const far = pacing.incomingOfferPackageScore({ evaluation: evaluation(false, 12, { min: 6, max: null }, 6), partnerKey: 1, anchorKey: 1 });
check(near < far, "B: a club proposes the package nearest its own target");
const offer = (club, anchor, id) => ({ id, fromTeam: { id: club }, anchorAssetId: anchor });
const rejected = new Map([[pacing.incomingOfferFamily(offer(4, 11, "a")), 20]]);
check(pacing.filterSuppressedOffers([offer(4, 12, "b"), offer(5, 11, "c")], rejected, 24).map((o) => o.id).join() === "c" && pacing.filterSuppressedOffers([offer(4, 12, "b")], rejected, 28).length === 1, "B: a declined club waits 8 picks before proposing for any pick");
const draft = src("pages/Draft.jsx");
check(draft.includes("incomingOfferPackageScore(scoreInput)") && draft.includes("packageScore < best.packageScore") && draft.includes("incomingOfferNegotiationScore(scoreInput)"), "B: the Draft Room uses the club-target package choice");
check(!draft.includes("evaluation.percentDifference +\n            (yourPackage.length"), "B: the most-even package rule is no longer used");
const tradeAfter = path.join(root, "data", "research-beta11", "trade_simulation_after.json");
if (existsSync(tradeAfter)) {
  const t = JSON.parse(readFileSync(tradeAfter, "utf8"));
  const labels = t.incomingOffers.byLabel;
  check(labels.FAIR > 0 && labels.FAVORS_CPU > 0 && labels.FAVORS_USER > 0, "B: matched-seed incoming offers span all three fairness bands");
  check(t.userProposals.USER_MOVES_UP["-5..-2"].accepted === 0 && t.userProposals.USER_MOVES_UP["<-10"].accepted === 0, "B: underpaying user trade-ups are still never accepted");
  check(t.userProposals.USER_MOVES_UP["-2..+2 (Fair)"].accepted > 0 && t.userProposals.USER_MOVES_UP["-2..+2 (Fair)"].accepted < t.userProposals.USER_MOVES_UP["-2..+2 (Fair)"].n, "B: Fair trade-ups are sometimes accepted, never guaranteed");
  check(Math.abs(t.cpuToCpu.tradesPerDraft - 27.2) < 5, "B: CPU-to-CPU trades stay near the historical rate");
}

// ---- D. Contributor Studio and administration tutorials --------------------------------------
const studioPage = src("pages/ContributorScoutingWorkspace.jsx");
const adminPage = src("pages/ContributorScoutingAdmin.jsx");
const tourComponent = src("components/tutorial/LBHTGuidedTour.jsx");
const stepsOf = (text, name) => {
  const block = text.slice(text.indexOf(`const ${name} = [`), text.indexOf("];", text.indexOf(`const ${name} = [`)));
  return [...block.matchAll(/\{ id: "([^"]+)", target: "([^"]+)", title: "([^"]+)"/g)].map((m) => ({ id: m[1], target: m[2], title: m[3], text: block.slice(m.index, block.indexOf("] },", m.index)) }));
};
const declaredTargets = (text) => new Set([...text.matchAll(/data-tour="([^"]+)"/g)].map((m) => m[1]).concat(text.includes("data-tour={`studio-field-${section.key}`}") ? ["overview", "strengths", "development_areas", "position_traits"].map((key) => `studio-field-${key}`) : []));
const studioSteps = stepsOf(studioPage, "STUDIO_TOUR_STEPS");
const adminSteps = stepsOf(adminPage, "ADMIN_TOUR_STEPS");
const studioTargets = declaredTargets(studioPage);
const adminTargets = declaredTargets(adminPage);
check(studioSteps.length >= 10 && studioSteps.every((step) => studioTargets.has(step.target)), `D: every Studio tour step highlights a real element (${studioSteps.length} steps)`);
const studioTopics = { navigation: /Back to the simulator/, search: /two letters/, required: /Required.*Optional|Required and optional/, core: /Summary.*Strengths|strengths and development/i, position: /position/i, save: /Save draft/, submit: /submit/i, feedback: /Returned.*note|Resubmit/, publication: /Withdraw/ };
const studioText = studioSteps.map((step) => `${step.title} ${step.text}`).join("\n");
check(Object.values(studioTopics).every((pattern) => pattern.test(studioText)), "D: the Studio tour covers all nine amendment topics");
check(/EDGE|offensive tackle|Ohio State|Mensah/.test(studioText), "D: the Studio tour uses football examples");
check(adminSteps.every((step) => adminTargets.has(step.target)) && ["permissions", "queue", "return", "publish", "feature", "archive"].every((id) => adminSteps.some((step) => step.id === id)), "D: the admin tour covers permissions, review, revision requests, publishing, featuring and archival on real elements");
check(/Back<\/button>/.test(tourComponent) && /Next<\/button>/.test(tourComponent) && /Finish<\/button>/.test(tourComponent) && /Skip tour/.test(tourComponent) && /Step \$\{index \+ 1\} of \$\{steps\.length\}/.test(tourComponent), "D: Back, Next, Skip, Finish and progress (Step N of M)");
check(!/lbhtApi|fetch\(|\.post\(|\.put\(/.test(tourComponent) && !/onFinish=\{[^}]*(save|transition)\(/.test(studioPage) && !/onFinish=\{[^}]*(transition|saveReport)\(/.test(adminPage), "D: the tours never save, submit, publish or modify a report");
check(/LBHTTourPrompt open=\{tutorial\.shouldPrompt/.test(studioPage) && /LBHTTourPrompt open=\{tutorial\.shouldPrompt/.test(adminPage) && /data-tour="studio-help"/.test(studioPage) && /data-tour="admin-help"/.test(adminPage), "D: first-visit offer and a persistent Tutorial button on both pages");
const tutorialIds = (await load("components/tutorial/tutorialPreferences.js")).TUTORIAL_IDS;
check(tutorialIds.CONTRIBUTOR_STUDIO === "contributor-studio.v2" && tutorialIds.SCOUTING_ADMIN === "scouting-admin.v2", "D: expanded tours are versioned v2 (completion remembered per account)");

console.log(`BETA-11 checks: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
