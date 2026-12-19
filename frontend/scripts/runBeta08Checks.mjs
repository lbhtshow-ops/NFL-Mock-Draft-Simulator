// BETA-08 targeted checks (node, no browser, no network, no draft data).
// Run from frontend/:  node scripts/runBeta08Checks.mjs
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DRAFT_MODES, readDraftSettings, resolveDraftSettings, writeDraftSettings } from "../src/utils/draftSessionSettings.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replace(/\r\n/g, "\n");
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail });
class Memory { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
class Broken { getItem() { throw new Error("denied"); } setItem() { throw new Error("denied"); } }

// ---------- Saved draft mode restoration ----------
const store = new Memory();
for (const [mode, delay] of [["broadcast", 4000], ["standard", 800], ["express", 1400], ["auto", 2200]]) {
  const id = `fixture-${mode}`;
  const created = resolveDraftSettings(id, { draftMode: mode, autoPickDelay: delay }, store);
  check(`${mode}: new draft uses navigation state`, created.source === "navigation" && created.draftMode === mode);
  writeDraftSettings(id, { draftMode: mode, autoPickDelay: delay }, store);
  const reopened = resolveDraftSettings(id, null, store);
  check(`${mode}: reopened by URL keeps mode and speed`, reopened.source === "saved" && reopened.draftMode === mode && reopened.autoPickDelay === delay, JSON.stringify(reopened));
}
writeDraftSettings("speed", { draftMode: "broadcast", autoPickDelay: 4000 }, store);
const replay = resolveDraftSettings("speed", { draftMode: "broadcast", autoPickDelay: 1400 }, store);
check("reload replaying creation state keeps the changed speed", replay.autoPickDelay === 4000 && replay.source === "saved");
check("unknown/legacy draft opens Standard and is marked unknown", resolveDraftSettings("legacy", null, store).draftMode === "standard" && resolveDraftSettings("legacy", null, store).source === "unknown");
check("invalid mode rejected", !writeDraftSettings("bad", { draftMode: "turbo", autoPickDelay: 1 }, store) && readDraftSettings("bad", store) === null);
check("invalid speed for mode is dropped", (writeDraftSettings("d", { draftMode: "broadcast", autoPickDelay: 800 }, store), readDraftSettings("d", store).autoPickDelay === null));
store.setItem("lbht:draft-settings:v1:corrupt", "{oops");
check("corrupt record ignored", readDraftSettings("corrupt", store) === null);
let threw = false;
try { check("unavailable storage: read", readDraftSettings("x", new Broken()) === null); check("unavailable storage: write", writeDraftSettings("x", { draftMode: "auto", autoPickDelay: 350 }, new Broken()) === false); } catch { threw = true; }
check("storage failures never throw", !threw);
check("four modes supported", DRAFT_MODES.join() === "broadcast,standard,express,auto");
// BETA-10 adds the incoming trade-offer preference to the same record.
check("stored record holds only mode, speed and offer preference", Object.keys(JSON.parse(store.getItem("lbht:draft-settings:v1:fixture-auto"))).sort().join() === "autoPickDelay,draftMode,tradeOffers");

const draft = read("src/pages/Draft.jsx");
check("mode resolved synchronously before first render", draft.includes("const [initialDraftSettings] = useState(() => resolveDraftSettings(draftId, location.state));") && draft.includes("const [draftMode] = useState(initialDraftSettings.draftMode);"));
check("unknown mode is never recorded as a guess", draft.includes('if (initialDraftSettings.source === "unknown") return;'));
check("countdown stays Broadcast-only (unchanged policy)", draft.includes("const isBroadcastClock = hasDraftCountdown(draftMode);") && draft.includes("const shouldRunVisibleClock = isBroadcastClock;"));
check("saved Broadcast clock kept while the draft loads", draft.includes("if (!hasDraftCountdown(draftMode)) {\n        window.sessionStorage.removeItem(`p28-broadcast-clock:${draftId}`);\n        return;\n      }\n      if (!currentPick?.id || !Number.isFinite(timeLeft)) return;"));
check("pause persistence unchanged", draft.includes("const [paused, setPaused] = useState(() => readPersistedPause(draftId));"));

// ---------- Reference-data write protection (source contract) ----------
const main = readFileSync(resolve(root, "../backend/main.py"), "utf8").replace(/\r\n/g, "\n");
for (const fn of ["create_player", "update_player", "delete_player", "create_team", "update_team", "delete_team", "create_draft_pick", "update_draft_pick", "delete_draft_pick"]) {
  const line = main.split("\n").find((row) => row.startsWith(`def ${fn}(`)) || "";
  check(`${fn} requires a content administrator`, line.includes("identity=Depends(require_content_administrator)"), line);
}
for (const fn of ["get_teams", "get_draft_picks"]) {
  const line = main.split("\n").find((row) => row.startsWith(`def ${fn}(`)) || "";
  check(`${fn} stays public`, line && !line.includes("require_"), line);
}

// ---------- Owner acceptance corrections (BETA-08 A–D) ----------
const { getTutorialStatus, setTutorialStatus, tutorialScopeForUser, GUEST_SCOPE, TUTORIAL_IDS } = await import("../src/components/tutorial/tutorialPreferences.js");
const prefs = new Memory();
const acct = tutorialScopeForUser("33333333-3333-4333-8333-333333333333");
setTutorialStatus(GUEST_SCOPE, TUTORIAL_IDS.GETTING_STARTED, "skipped", prefs);
check("A: guest choice never suppresses a signed-in first-time tutorial", getTutorialStatus(acct, TUTORIAL_IDS.GETTING_STARTED, prefs) === null);
setTutorialStatus(acct, TUTORIAL_IDS.GETTING_STARTED, "completed", prefs);
check("A: account completion persists", getTutorialStatus(acct, TUTORIAL_IDS.GETTING_STARTED, prefs) === "completed");
check("A: account scope stores no raw id", !JSON.stringify([...prefs.m.keys()]).includes("33333333"));
const hook = read("src/components/tutorial/useTutorial.js");
check("A: tutorials wait for auth initialization (scope null)", hook.includes("const ready = scope !== null;"));
check("A: tutorials unavailable while signed out", hook.includes("const available = ready && scope !== GUEST_SCOPE;") && hook.includes("shouldPrompt: available && status === null"));
check("A: signed-out choices are never recorded", hook.includes("if (scope === null || scope === GUEST_SCOPE) return;"));
const landing = read("src/components/p28/P28LandingPage.jsx");
check("A: landing prompt and Help only when signed in", landing.includes("const showPrompt = signedIn && gettingStarted.shouldPrompt") && landing.includes("{signedIn && gettingStarted.available ? <button"));
const recap = read("src/components/p28/P28DraftRecap.jsx");
check("A: shared recaps never offer tutorials", recap.includes("const tourAvailable = !shared && resultsTour.available;") && recap.includes("{tourAvailable ? <button"));
const ops = read("src/components/p28/P28DraftOperationsCenter.jsx");
check("A: Draft Room Help hidden when signed out", (ops.match(/draftRoomTour\.available\?<button/g) || []).length === 2 && ops.includes("if(!draftRoomTour.available)return;"));

const d2 = read("src/pages/Draft.jsx");
check("B: one pause-hold registry for tour and offers", d2.includes("const pauseHoldsRef = useRef(new Set());") && d2.includes('acquire: () => ({ status: acquirePauseHold("tutorial") })') && d2.includes('release: () => releasePauseHold("tutorial")'));
check("B: hold resumes only a draft that was running (or paused by a trade save)", d2.includes("const draftIsRunning = () => !pausedRef.current || tradeExecutionRef.current;") && d2.includes("if (holds.size === 0) pauseHoldSessionRef.current = draftIsRunning() ? { resume: true } : null;"));
check("B: last hold resumes only its own running draft", d2.includes("if (!holds.delete(owner) || holds.size > 0) return false;") && d2.includes("if (!session?.resume) return false;"));
check("B: resume waits for in-flight work and never over a dialog", d2.includes("if (pauseHoldsRef.current.size > 0 || !pausedRef.current || blockingUiRef.current) return;") && d2.includes("window.setTimeout(() => resumeHeldDraft(attempt + 1), 250);"));
// V25.6.3 (Gate 7 B2): only Standard and Express pause to save a trade, so only they resume afterwards.
check("B: a completed trade no longer resumes a held draft", d2.includes("const pausedForTradeSave = !hasDraftCountdown(draftMode);") && d2.includes("if (pausedForTradeSave && (autonomous ? !blockingUiRef.current : tradeCenterResumeRef.current)) {") && d2.includes("if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); }\n          else pauseHoldSessionRef.current = { resume: true }; // the remaining hold resumes it"));
check("B: Resume is held during the tour", d2.includes('if (pauseHoldsRef.current.has("tutorial")) {') && d2.includes("The draft resumes when you finish or close the tour."));
check("B: restart never ends the tour's pause", d2.includes('pauseHoldsRef.current.delete("offer");\n        if (pauseHoldsRef.current.size === 0) { pauseHoldSessionRef.current = null; setPaused(false); }'));
check("B: tour holds before the welcome prompt", ops.includes('if(!holdDraftForTour())return; // no safe pause yet: offer the tour later\n    tourPromptedRef.current=true;\n    setTourPhase("prompt");'));
check("C: Standard/Express offers take a hold with the popup", d2.includes('if (draftMode === "standard" || draftMode === "express") acquirePauseHold("offer");\n          setTradeOfferNotice('));
check("C: no 12-second dismissal in Standard/Express; kept for Broadcast/Auto", d2.includes('if (draftMode === "standard" || draftMode === "express") return undefined;\n      const timeout = window.setTimeout(() => setTradeOfferNotice(null), 12000);'));
check("C: popup closing (Not now, close, invalid, finished) releases its hold, never in the render that raises it", d2.includes('if (!offerNoticeShownRef.current) return;\n      offerNoticeShownRef.current = false;\n      if (pauseHoldsRef.current.has("offer")) releasePauseHold("offer");'));
check("C: View offer transfers the pause without resuming", d2.includes('tradeCenterResumeRef.current = transferPauseHold("offer") && !broadcastRunning;\n            if (!broadcastRunning) pausedRef.current = true;'));
check("C: Trade Center close resumes only a draft that was running", d2.includes("if (tradeCenterResumeRef.current) {\n                if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); }") && d2.includes("tradeCenterResumeRef.current = !broadcastRunning && pauseHoldsRef.current.size === 0 && draftIsRunning();"));
check("C: resuming marks the draft running at once, so a same-tick offer hold resumes it on close", d2.includes("pausedRef.current = false; // see the completed-trade resume: a hold acquired in the same tick must see a running draft\n      setPaused(false);"));
check("C: notification dedup and sound pairing unchanged", d2.includes("const storageKey = `lbht:announced-trade-offers:${draftId}`;") && /type: "TRADE_OFFER", subjectId: (newestIds|covered\.map)/.test(d2));
check("C: Not now still never rejects the offer", read("src/components/p28/P28TradeOfferNotice.jsx").includes('<button type="button" onClick={onDismiss}>Not now</button>') && d2.includes("onDismiss={() => setTradeOfferNotice(null)}"));

const { summarizeTeamTrades } = await import("../src/utils/teamTradeSummary.js");
const tx = (assets, teams = [1, 2]) => ({ transaction_type: "TRADE", participating_team_ids_json: JSON.stringify(teams), assets: assets.map(([type, ref, from, to, meta]) => ({ asset_type: type, asset_ref: String(ref), previous_team_id: from, new_team_id: to, asset_metadata_json: JSON.stringify(meta) })) });
const none = summarizeTeamTrades({ transactions: [], teamId: 1, draftYear: 2027 });
check("D: no trades -> 0 and plain sentence", none.count === 0 && none.sentences[0] === "You completed your draft without making any trades.");
const upPicks = [{ draft_pick: { pick_number: 5 }, team: { id: 1 }, player: { name: "Test Prospect" } }];
const up = summarizeTeamTrades({ transactions: [tx([["SELECTION", 10, 1, 2, { round: 1, pickNumber: 12, year: 2027 }], ["SELECTION", 11, 1, 2, { round: 2, pickNumber: 44, year: 2027 }], ["SELECTION", 12, 2, 1, { round: 1, pickNumber: 5, year: 2027 }]])], teamId: 1, draftYear: 2027, picks: upPicks });
check("D: move up names the prospect selected", up.count === 1 && up.headline === "1 completed trade" && up.sentences[0] === "You moved up the board to select Test Prospect at No. 5.", JSON.stringify(up));
const down = summarizeTeamTrades({ transactions: [tx([["SELECTION", 10, 1, 2, { round: 1, pickNumber: 8, year: 2027 }], ["SELECTION", 11, 2, 1, { round: 1, pickNumber: 20, year: 2027 }], ["CAPITAL", "c1", 2, 1, { round: 1, overallPick: null, year: 2028 }]])], teamId: 1, draftYear: 2027 });
check("D: move down with extra capital and next year's pick", down.sentences.join(" ") === "You moved down the board and acquired additional draft capital. You added a pick in the 2028 draft or later.", JSON.stringify(down));
check("D: never claims trade value", ![none, up, down].some((item) => /value|won|lost|steal/i.test(item.sentences.join(" "))));
const other = summarizeTeamTrades({ transactions: [tx([["SELECTION", 10, 2, 3, { round: 1, pickNumber: 8, year: 2027 }]], [2, 3])], teamId: 1, draftYear: 2027 });
check("D: other teams' trades are not counted (mirrors engine)", other.count === 0);
const sharedSummary = summarizeTeamTrades({ transactions: [], teamId: 1, draftYear: 2027, historyAvailable: false, picks: [{ team: { id: 1 }, original_team: { id: 2 } }, { team: { id: 3 }, original_team: { id: 1 } }] });
check("D: shared recap describes visible pick movement without a count", sharedSummary.count === null && sharedSummary.sentences[0] === "This team acquired 1 pick and traded away 1 pick in this draft.");
check("D: technical engine summary no longer shown as Your Trades", recap.includes("{tradeSummary ? <TradeSummary summary={tradeSummary} />") && read("src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js").includes("asset history is verified, while draft-time value evidence is limited."));
check("D: grade explanation content", ["Your draft grade reflects how well you addressed team needs, found value and managed your draft capital.", 'title: "Draft Value"', 'title: "Team Needs"', 'title: "Roster Building"', 'title: "Trade Value"', "How well you balanced positional value and avoided unnecessary early selections at the same position.", "Your grade evaluates your draft-day decisions, not a prediction of each player's NFL career."].every((text) => recap.includes(text)));
check("D: no-trades and legacy notes preserved", recap.includes("If you didn't make any trades, trade value does not affect your overall grade.") && recap.includes('limitations.map((item) => <p className="p28-recap-limitation"'));
const css = read("src/styles/p28-beta08-results.css");
check("D: left-aligned content, divider, no font-size reductions", css.includes(".p28-recap-method__content{text-align:left") && css.includes("border-top:1px solid") && !/font-size:\s*\.[0-8]/.test(css));

// ---------- Draft mode functional correction (BETA-08) ----------
const d3 = read("src/pages/Draft.jsx");
const ops3 = read("src/components/p28/P28DraftOperationsCenter.jsx");
const land3 = read("src/components/p28/P28LandingPage.jsx");
const prog = read("src/components/p28/P28AutoDraftProgress.jsx");
check("Modes: Broadcast pacing untouched", d3.includes("resolveBroadcastCpuDeliberation({ pick, availablePlayers: players, speed: broadcastSpeedFromDelay(autoPickDelay) }).delayMs") && d3.includes('if (draftMode === "broadcast") return [8000, 4000, 2000].includes(requested) ? requested : 8000;'));
check("Modes: Standard keeps the chosen speed", d3.includes("      return autoPickDelay;\n"));
// BETA-13 amendment D: Express has its own fastest interactive delay (shared speed module, 50 ms).
check("Modes: Express runs at its fastest interactive pace with no speed choice", d3.includes("const EXPRESS_CPU_DELAY = EXPRESS_CPU_DELAY_MS;") && d3.includes('if (draftMode === "express") return EXPRESS_CPU_DELAY;\n      if (draftMode === "auto") return AUTO_CPU_DELAY_MS;') && d3.includes('if (draftMode === "express") return EXPRESS_CPU_DELAY;\n      return Number.isFinite') && ops3.includes('{draftMode==="express"?null:<select '));
check("Modes: Express still stops for the user's pick", d3.includes("const cpuOnClock = (!isUserPick || autoMode) && !currentPick.player && players.length > 0;"));
check("Modes: Auto picks for every team with the same engine call", d3.includes("if (!isBroadcastClock && cpuOnClock) {\n            timeoutRef.current = setTimeout(() => {\n                if (!autoPickInProgressRef.current.active) {\n                    handleAutoSelectPlayer(currentPick);"));
check("Modes: Auto never renders the Draft Room", /if \(autoMode\) \{\n\s*return <P28AutoDraftProgress/.test(d3) && d3.indexOf("if (autoMode) {\n      return <P28AutoDraftProgress") < d3.indexOf("<P28DraftOperationsCenter"));
check("Modes: Auto has no offers, popups, sounds or countdown", /if \(!draft \|\| autoMode( \|\| tradeOfferPreference === "disabled")?\) return \[\];/.test(d3) && d3.includes('draftMode === "auto" || // BETA-08: Auto has no Draft Room presentation') && read("src/engines/draftRuntime/BroadcastDraftRuntimePolicy.js").includes('=== "broadcast";'));
check("Modes: Auto keeps autonomous trade safeguards (user teams never auto-trade)", d3.includes("userControlledTeams.includes(onClockPick.team.id) ||") && d3.includes("const autonomousProposal = findAutonomousCpuTrade(pick);"));
check("Modes: Auto completion uses the existing Results redirect", d3.includes("navigate(`/results/${draftId}`, { state: { justCompleted: draftIncompleteOnOpenRef.current === true } });"));
check("Modes: Auto progress has safe recovery", prog.includes("Reload saved draft") && prog.includes("Continue simulation") && d3.includes("if (draftRecoveryRequiredRef.current || draftOperationInFlight()) return;"));
check("Modes: homepage descriptions", ["A traditional interactive mock draft at your preferred simulation speed.", "A fast-paced mock draft that gets you to your next selection as quickly as possible.", "Let the simulator make every selection and take you directly to your completed draft results."].every((text) => land3.includes(text)));
check("Modes: homepage hides speed for Express and Auto; Auto start label", land3.includes('{draftMode === "express" || draftMode === "auto" ? null : <fieldset data-tour="draft-speed">') && land3.includes('"Start Auto Draft"'));

// ---------- Closeout: grading consistency and Auto concurrency ----------
const { applicableDraftTransactions, tradeInputsFingerprint } = await import("../src/utils/draftTransactions.js");
const { loadEvaluationSnapshot, saveEvaluationSnapshot } = await import("../src/engines/draftEvaluation/DraftEvaluationSnapshotStore.js");
const trade = (id, teams) => ({ transaction_type: "TRADE", participating_team_ids_json: JSON.stringify(teams), assets: [{ asset_type: "SELECTION", previous_team_id: teams[0], new_team_id: teams[1], asset_metadata_json: `{"pickNumber":${id}}` }] });
const history = [trade(30, [1, 3]), { transaction_type: "RESTART" }, trade(10, [1, 2])]; // newest first, as the API returns
check("Restart: only trades after the latest restart apply", applicableDraftTransactions(history).length === 1 && applicableDraftTransactions(history)[0].assets[0].asset_metadata_json === '{"pickNumber":30}');
check("Restart: history without a restart is unchanged", applicableDraftTransactions([trade(1, [1, 2])]).length === 1);
check("Restart: a restart with no later trade leaves no trades", applicableDraftTransactions([{ transaction_type: "RESTART" }, trade(1, [1, 2])]).length === 0);
check("Trade input fingerprint ignores other teams' trades", tradeInputsFingerprint([trade(5, [2, 3])], [1]) === "none" && tradeInputsFingerprint([trade(5, [1, 3])], [1]) !== "none");
const snaps = new Memory();
const fpPicks = [{ id: 1, player: { id: 9 }, team: { id: 1 }, draft_pick: { pick_number: 1 } }];
snaps.setItem("lbht:draft-evaluation:legacy", JSON.stringify({ version: (await import("../src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js")).DRAFT_EVALUATION_VERSION, fingerprint: fpPicks.map((p) => `${p.id}:${p.player.id}:${p.team.id}:${p.draft_pick.pick_number}`).join("|"), evaluations: [{ grade: "B" }] }));
check("Snapshot: legacy snapshot reused when the draft never traded", loadEvaluationSnapshot("legacy", fpPicks, snaps, { tradeInputs: "none", rawTradeInputs: "none" })?.[0]?.grade === "B");
check("Snapshot: legacy snapshot recomputed when trades exist (may include pre-restart trades)", loadEvaluationSnapshot("legacy", fpPicks, snaps, { tradeInputs: "none", rawTradeInputs: "t1-abc" }) === null);
saveEvaluationSnapshot("new", fpPicks, [{ grade: "A" }], snaps, { tradeInputs: "t1-x" });
check("Snapshot: reused only for the same trade inputs", loadEvaluationSnapshot("new", fpPicks, snaps, { tradeInputs: "t1-x" })?.[0]?.grade === "A" && loadEvaluationSnapshot("new", fpPicks, snaps, { tradeInputs: "none" }) === null);
const results4 = read("src/pages/Results.jsx");
check("Shared recap: same board-rank source and trade evidence as the owner's Results", (results4.match(/loadBoardRanks\(apiURL, (bundle\.draft|draftResponse\.data)\?\.year/g) || []).length === 2 && results4.includes('setTransactions(asArray(bundle.trades, "trades"));') && results4.includes("transactions: applicableTransactions"));
// V25.7 (decision D2): shared recaps show only the grade made by LBHT's grader and grade nothing in the browser, so
// they keep no local copy and carry no owner-session note. Re-pinned.
check("Shared recap: new snapshot key, no owner-session note", results4.includes("planSharedGrade(sharedGrade)") && !results4.includes("shared-v2:") && !results4.includes("SHARED_RECAP"));
check("Shared recap: falls back to pick movement when the bundle has no trade list", results4.includes("setTradeHistoryAvailable(Array.isArray(bundle.trades));") && read("src/components/p28/P28DraftRecap.jsx").includes("historyAvailable: tradeHistoryAvailable"));
const d4 = read("src/pages/Draft.jsx");
// V25.6.7: the third stale-tab branch is the background CPU save (Very Fast, Express).
check("Concurrency: a stale tab stops and asks to reload (CPU, background CPU and manual picks)", (d4.match(/if \(isStaleDraftConflict\(err\)\)/g) || []).length === 2 && d4.includes("draftRecoveryRequiredRef.current = true;\n                  setTradeNotice(STALE_DRAFT_NOTICE);") && d4.includes("if (failures.some((entry) => isStaleDraftConflict(entry.err))) {\n        draftRecoveryRequiredRef.current = true;\n        setTradeNotice(STALE_DRAFT_NOTICE);\n        return;\n      }"));
const crud = readFileSync(resolve(root, "../backend/apps/crud.py"), "utf8").replace(/\r\n/g, "\n");
check("Concurrency: backend locks the pick row and refuses to overwrite a made pick", crud.includes(".filter(models.MockDraftPick.id == mock_draft_pick_id)\n        .with_for_update()") && crud.includes('detail="Pick already made; reload the saved draft"'));

let failed = 0;
for (const r of results) { if (!r.ok) failed += 1; console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok || !r.detail ? "" : `  (${r.detail})`}`); }
console.log(`\nBETA-08 checks: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
