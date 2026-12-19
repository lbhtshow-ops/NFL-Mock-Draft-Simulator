// BETA-07E targeted checks (node, no browser, no network, no draft data).
// Run from frontend/:  node scripts/runBeta07EChecks.mjs
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatBoardRange } from "../src/utils/boardRangeFormat.js";
import { readableTradeReason } from "../src/components/draftOperations/tradePresentation.js";
import {
  GUEST_SCOPE, TUTORIAL_IDS, getTutorialStatus, readTutorialPreferences, setTutorialStatus, tutorialScopeForUser,
} from "../src/components/tutorial/tutorialPreferences.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const sha = (path) => createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex");
const results = [];
const check = (name, condition, detail = "") => results.push({ name, ok: Boolean(condition), detail });

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
}
class BrokenStorage { getItem() { throw new Error("denied"); } setItem() { throw new Error("denied"); } }

// ---------- A. Big Board pagination and range ----------
const ops = read("src/components/p28/P28DraftOperationsCenter.jsx");
check("A: identical range endpoints show one value", formatBoardRange(116, 116) === "116", formatBoardRange(116, 116));
check("A: distinct range endpoints keep the range", formatBoardRange(12, 30) === "12–30", formatBoardRange(12, 30));
check("A: string/number endpoints compare by value", formatBoardRange("40", 40) === "40");
check("A: pager has its own class (not p28-row-actions)", ops.includes('className="p28-board-pager"') && !/p28-row-actions">\s*<button[^>]*Previous prospect page/.test(ops));
check("A: Prev and Next with page of pages", ops.includes(">Prev</button>") && ops.includes("Page {effectiveBoardPage} of {boardPageCount}") && ops.includes(">Next</button>"));
check("A: Prev disabled on first page, Next on last", ops.includes("disabled={effectiveBoardPage<=1}") && ops.includes("disabled={effectiveBoardPage>=boardPageCount}"));
check("A: 25/50/100 page sizes preserved", ops.includes("[25,50,100].map"));
check("A: page clamps when prospect count changes", ops.includes("setBoardPage(page=>Math.min(page,boardPageCount))") && ops.includes("Math.max(1,Math.min(page,boardPageCount))"));
check("A: paging returns to the top of the list", /goToBoardPage=page=>\{[\s\S]*?list\.scrollTop=0/.test(ops));
check("A: search/filter/sort reset page to 1 (unchanged)", ops.includes("useEffect(()=>setBoardPage(1),[searchQuery,positionFilter?.value,boardPageSize,boardSort]);"));
const css = read("src/styles/p28-beta07e.css");
check("A: mobile pager is two rows with 44px targets", /max-width: 760px[\s\S]*p28-board-pager__controls[\s\S]*grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\)/.test(css) && /p28-board-pager__controls > button \{ min-height: 44px/.test(css));

// ---------- B. Draft Results grading explanation ----------
const recap = read("src/components/p28/P28DraftRecap.jsx");
const results07e = read("src/pages/Results.jsx");
// Superseded by BETA-08 owner corrections (new explanation wording and layout).
check("B: natural explanation present (BETA-08 wording)", recap.includes("Your draft grade reflects how well you addressed team needs, found value and managed your draft capital."));
check("B: all four categories explained", ["How much value you found", "your team's biggest needs", "positional value", "managed draft capital through trades"].every((text) => recap.includes(text)));
check("B: no-trade line conditional on trades not applicable", recap.includes("trades?.applicable === false ? <p className=\"p28-recap-method__note\">If you didn't make any trades, trade value does not affect your overall grade.</p>"));
check("B: decisions-not-careers line (BETA-08 wording)", recap.includes("Your grade evaluates your draft-day decisions, not a prediction of each player's NFL career."));
check("B: collapsed details element kept", recap.includes('<details className="p28-recap-method">') && !recap.includes('<details className="p28-recap-method" open'));
check("B: technical persistence wording never rendered", !recap.includes("This saved draft predates") && !results07e.includes("server-persisted") && !/>[^<{]*server-persisted/.test(recap));
check("B: stored legacy wording mapped to the plain limitation", recap.includes("/predates server-persisted grading|first-view evaluation/i.test(value)) return LEGACY_DRAFT_LIMITATION"));
// BETA-08 closeout: same rule, now keyed on the stored evaluation basis (kept on recomputation).
// V25.7 (design §7): an earlier draft first viewed later is no longer graded at all ("original grade isn't available"),
// so the legacy note is gone; only a draft finished in this visit is graded in the browser. Re-pinned.
check("B: legacy limitation only for drafts not finished in this visit", results07e.includes('storedHistoricalBasis(draftId) || "COMPLETED_IN_SESSION"') && !results07e.includes("FIRST_VIEW_PRESERVED_SELECTIONS") && read("src/pages/Draft.jsx").includes("state: { justCompleted: draftIncompleteOnOpenRef.current === true }"));
check("B: grading engine unchanged", sha("src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js") === "5c868f5b7f6ccbe320de93fc022ab700a1690b9228e13b7ae29417ac5c3e1c84");

// ---------- C. Simulation Controls ----------
check("C: toggle has a settings icon and clear label", ops.includes('className="r6-controls-toggle__icon"') && ops.includes('"Simulation Controls"'));
check("C: blue accent, not gold", /r6-controls-toggle \{[\s\S]*?border: 1px solid #5fb0ff/.test(css) && !/r6-controls-toggle[^}]*gold/.test(css));
check("C: Broadcast-only countdown unchanged", ops.includes('{draftMode==="broadcast"?<div className={`p28-draft-clock'));

// ---------- D. War Room ----------
const war = read("src/components/p28/P28TeamWarRoomWorkspace.jsx");
check("D: default team is the user's, not the team on the clock", ops.includes("const team=explicitlySelectedTeam||myTeams[0]||currentTeam||null;") && !ops.includes("explicitlySelectedTeam||currentTeam||"));
check("D: controlled teams in configured order", ops.includes("userControlledTeams.map(id=>teams.find(item=>String(item.id)===String(id))).filter(Boolean)"));
check("D: My Team control (single and multiple)", war.includes(">My Team</button>") && war.includes('aria-label="My Teams"'));
check("D: My Team sits in the header (any subtab)", war.includes('<MyTeamControl team={team} myTeams={myTeams} onMyTeam={onMyTeam} />') && war.indexOf("<MyTeamControl") < war.indexOf('<nav className="p28-war-tabs"'));
check("D: subtab survives team and workspace changes", ops.includes("view={warRoomView} onViewChange={setWarRoomView}"));
check("D: War Room purple accent for My Team", /p28-my-team > button \{[\s\S]*?border: 1px solid #ac8ae2/.test(css));

// ---------- E. Incoming offers ----------
const draft = read("src/pages/Draft.jsx");
check("E: offers no longer gated on the Trade Center", !draft.includes("if (!showTradeModal || !tradeTeam) return [];") && draft.includes("if (!tradeTeam) return [];"));
check("E: one generation path (single builder)", (draft.match(/const buildIncomingTradeOffers = \(\)/g) || []).length === 1);
check("E: View offer opens the Trade Center on that offer", /onView=\{\(offer\) => \{[\s\S]*?setShowTradeModal\(true\);[\s\S]*?setActiveIncomingOfferId\(offer\.id\);[\s\S]*?setTradeCenterFocus/.test(draft));
check("E: per-draft announced-offer dedup kept", draft.includes("lbht:announced-trade-offers:${draftId}"));
check("E: silent baseline on load/refresh kept", draft.includes("if (knownIds === null) {"));
// BETA-08: the Standard/Express pause hold is taken between the sound and the popup (same tick).
check("E: sound and popup raised together", /p32QueueAudio\([\s\S]{0,200}TRADE_OFFER[\s\S]{0,120}\);\s*(\/\/[^\n]*\n\s*if \(draftMode === "standard" \|\| draftMode === "express"\) acquirePauseHold\("offer"\);\s*)?setTradeOfferNotice\(\{ offer: (fresh\[0\]|choice\.offer)/.test(draft.replace(/\r/g, "")));
check("E: popup never outlives its offer", draft.includes("if (!incomingTradeOffers.some((offer) => offer.id === offerId) || dismissedIncomingOfferIds.has(offerId)) setTradeOfferNotice(null);"));
// BETA-09B3 expressed the same gate as a named constant (announceTrade); both forms are accepted.
check("E: completed user trades announce in all modes; CPU-to-CPU Broadcast only", draft.includes('if (draftMode === "broadcast" || !autonomous) setBroadcastAnnouncement({ type: "TRADE_COMPLETED"') || (draft.includes('const announceTrade = draftMode === "broadcast" || !autonomous;') && draft.includes('if (announceTrade) setBroadcastAnnouncement({ type: "TRADE_COMPLETED"')));
// BETA-10 Package B recalibrated the engine (franchise identity, completed-trade baseline); re-pinned.
// BETA-11 Package B: V1.12 reports cpuInitiationEdgeRange (no decision change); re-pinned.
// BETA-12 Package B: V1.13 values future picks over the actual (compensatory) round layout; re-pinned.
check("E: trade engine unchanged", sha("src/engines/tradeIntelligence/MDSTradeIntelligenceEngine.js") === "79711bec2d1ed28d5e3b49494f6f14ecb153d0a622bb26c30a98fd56abc51db4");
check("E: CPU selection policy unchanged", sha("src/engines/cpuSelection/CanonicalNFLCPUSelectionPolicyService.js") === "0418d4e0dc0f89c1ee3ee21d3ff1ff34dbbe00bfef32f35261797d5f5839421f");

// ---------- F. Wording ----------
check("F: Broadcast pick popup has no 'Evaluation pending' fallback", !ops.includes("Evaluation pending; no unsupported grade is displayed."));
const wording = [
  ["CPU is protecting a first-round draft asset.", "Commanders", "The Commanders are protecting a first-round draft asset."],
  ["CPU is protecting a top-10 draft asset.", "49ers", "The 49ers are protecting a top-10 draft asset."],
  ["CPU profile is reluctant to trade down.", "Bears", "The Bears are reluctant to trade down."],
  ["CPU protects its roster-building flexibility: x.", "Jets", "The Jets protect their roster-building flexibility: x."],
  ["Incoming future draft capital fits the CPU profile.", "Bills", "Incoming future draft capital fits the Bills' approach."],
  ["No comparable QB prospect is projected to remain through the CPU's current pick.", "Lions", "No comparable QB prospect is projected to remain through the Lions' current pick."],
  ["Offer clears the CPU decision threshold (5.2% value edge vs. 3% required).", "Rams", "The Rams gain 5.2% in value, which meets the 3% they need to make this move."],
  ["CPU is protecting a first-round draft asset.", "", "The trade partner is protecting a first-round draft asset."],
];
for (const [input, team, expected] of wording) {
  const actual = readableTradeReason(input, team);
  check(`F: "${input.slice(0, 40)}…" (${team || "no team"})`, actual === expected, actual);
}

// ---------- G. Tutorial preferences ----------
const storage = new MemoryStorage();
const userId = "123e4567-e89b-42d3-a456-426614174000";
const scope = tutorialScopeForUser(userId);
check("G: account scope is hashed (no raw id)", scope.startsWith("acct-") && !scope.includes("123e4567") && scope === tutorialScopeForUser(userId.toUpperCase()));
check("G: different accounts get different scopes", scope !== tutorialScopeForUser("223e4567-e89b-42d3-a456-426614174000"));
check("G: signed-out scope is guest", tutorialScopeForUser(null) === GUEST_SCOPE);
check("G: first-time status is null (prompt)", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, storage) === null);
setTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, "completed", storage);
setTutorialStatus(scope, TUTORIAL_IDS.GETTING_STARTED, "skipped", storage);
check("G: completed is remembered", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, storage) === "completed");
check("G: skipped is remembered", getTutorialStatus(scope, TUTORIAL_IDS.GETTING_STARTED, storage) === "skipped");
check("G: tutorials tracked independently", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_RESULTS, storage) === null);
check("G: other account unaffected", getTutorialStatus(tutorialScopeForUser("223e4567-e89b-42d3-a456-426614174000"), TUTORIAL_IDS.DRAFT_ROOM, storage) === null);
setTutorialStatus(GUEST_SCOPE, TUTORIAL_IDS.DRAFT_RESULTS, "skipped", storage);
// Superseded by BETA-08: tutorials are signed-in only; a guest choice never suppresses an account's first-time tutorial.
check("G: guest choice does not suppress the signed-in tutorial (BETA-08)", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_RESULTS, storage) === null);
const stored = [...storage.map.values()].join("|");
check("G: stored data has no ids, tokens or emails", !stored.includes(userId) && !/token|bearer|@/i.test(stored));
storage.setItem(`lbht:tutorials:v1:${scope}`, "{corrupt");
check("G: corrupted storage reads as not seen", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, storage) === null && Object.keys(readTutorialPreferences(scope, storage)).length === 0);
storage.setItem(`lbht:tutorials:v1:${scope}`, JSON.stringify({ "draft-room.v1": { status: "hacked" }, "unknown.v9": { status: "completed" } }));
check("G: unknown ids and statuses ignored", Object.keys(readTutorialPreferences(scope, storage)).length === 0);
let threw = false;
try {
  check("G: unavailable storage never throws (read)", getTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, new BrokenStorage()) === null);
  check("G: unavailable storage never throws (write)", setTutorialStatus(scope, TUTORIAL_IDS.DRAFT_ROOM, "completed", new BrokenStorage()) === false);
} catch { threw = true; }
check("G: no exception from storage failures", !threw);
check("G: versioned tutorial ids", Object.values(TUTORIAL_IDS).every((id) => /\.v\d+$/.test(id)) && Object.values(TUTORIAL_IDS).length === 6); // BETA-10 added contributor-studio.v1 and scouting-admin.v1

const tour = read("src/components/tutorial/LBHTGuidedTour.jsx");
const landing = read("src/components/p28/P28LandingPage.jsx");
check("G: tour supports Back, Next, Finish, Skip tour, Close", ["Back</button>", "Next</button>", "Finish</button>", "Skip tour</button>", 'aria-label="Close tour"'].every((text) => tour.includes(text)));
check("G: Escape closes; focus restored; listeners cleaned up", tour.includes('event.key === "Escape"') && tour.includes("previous.focus(") && tour.includes('removeEventListener("scroll", onChange, true)') && tour.includes("observer?.disconnect()"));
check("G: missing targets fall back (bounded wait)", tour.includes("MAX_TARGET_WAIT_FRAMES") && tour.includes('placement: "center"'));
check("G: avoids mobile dock and sticky header", tour.includes("bottomReserve()") && tour.includes("topReserve()"));
check("G: reduced motion respected", tour.includes("prefers-reduced-motion") && read("src/styles/lbht-tutorial.css").includes("prefers-reduced-motion: reduce"));
check("G: no dimming overlay", !/background:\s*rgba\(0,\s*0,\s*0,\s*\.[5-9]/.test(read("src/styles/lbht-tutorial.css")));
check("G: semantic data-tour targets for every Draft Room step", ["current-selection", "big-board", "board-views", "workspace", "trade-center", "mobile-more", "help-menu"].every((id) => ops.includes(`data-tour="${id}"`)) && war.includes('data-tour="my-team"') && read("src/components/p28/P28DraftWire.jsx").includes('data-tour="draft-wire"'));
check("G: setup tour targets", ["team-selection", "draft-modes", "draft-rounds", "draft-speed", "draft-start"].every((id) => landing.includes(`data-tour="${id}"`)));
check("G: results tour targets", ["recap-grade", "recap-class", "recap-results", "recap-actions"].every((id) => recap.includes(`data-tour="${id}"`)));
check("G: welcome text", landing.includes("Welcome to the LBHT Mock Draft Simulator") && landing.includes("Take a quick tour to learn how to manage your team, evaluate prospects and make draft-day decisions."));
check("G: Auto mode not described as making the user's picks", !landing.includes("Let the simulator handle selections"));
check("G: Help & Tutorial on setup, Draft Room (desktop + More) and Results", landing.includes("Help &amp; Tutorial") && (ops.match(/Help &amp; Tutorial/g) || []).length >= 2 && recap.includes("Help &amp; Tutorial"));
check("G: shared results never prompt", recap.includes("const tourAvailable = !shared && resultsTour.available;") && recap.includes("const showTourPrompt = tourAvailable &&"));
// Tours must not call draft-mutating handlers.
const tourBlock = ops.slice(ops.indexOf("BETA-07E: Draft Room guided tour"), ops.indexOf("return <main"));
check("G: Draft Room tour calls no draft-mutating handler", !/onSelectPlayer|onUndo|onTrade|onRestart|onSimCpuPick|onPause|onAutoPickDelayChange|toggleQueue|setComparison|setTeamId/.test(tourBlock));
// Superseded by BETA-08 pause holds (shared by the tour and offer popups).
check("G: tour pause uses the existing pause and only resumes what it owns", draft.includes('return pauseHoldSessionRef.current ? "owned" : "already-paused";') && draft.includes("if (!session?.resume) return false;"));
check("G: no safe pause -> tour deferred", draft.includes('if (draftRecoveryRequiredRef.current || draftRecoveryRef.current) return "unavailable";') && ops.includes("if(!holdDraftForTour())return; // no safe pause yet"));
check("G: tour hidden while Trade Center or confirmations are open", draft.includes("tutorialSuspended={showTradeModal || showConfirmUndoModal || showConfirmRestartModal}") && ops.includes('open={tourPhase==="tour"&&!tutorialSuspended}'));
const notice = read("src/components/p28/P28TradeOfferNotice.jsx");
check("G4: trade tip lives inside the offer popup (no second dialog)", notice.includes('className="p28-trade-offer-tip"') && !notice.includes('role="dialog"'));

let failed = 0;
for (const result of results) {
  if (!result.ok) failed += 1;
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.ok || !result.detail ? "" : `  (${result.detail})`}`);
}
console.log(`\nBETA-07E checks: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
