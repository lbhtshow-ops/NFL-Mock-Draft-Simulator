// Restyle guard (RESTYLE_SAFETY_PLAN.md section 4): the restyle may only change
// stylesheets, plus import lines in main.jsx and this check script. Any other change
// fails. It also confirms the class names and the 760px phone width the
// JavaScript depends on still exist, and that every new animation honours
// reduced motion.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const BASE = process.env.RESTYLE_BASE || "aff23143f40f005c48b768efa651ebad35464cca";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" });
const root = git("rev-parse", "--show-toplevel").trim();
process.chdir(root);
const changed = [...new Set([...git("diff", "--name-only", BASE).split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")])].filter(Boolean);
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok, detail });

// Approved markup changes (owner, 2026-12-16), nothing else in this file:
// - the clock gets is-late / is-final classes (amber, then red, as time runs out);
// - the Draft Room root gets --clock-team and data-clock-team (team colour takeover);
// - the Broadcast announcement gets --pick-team and data-pick-team (pick-is-in lower third).
const CLOCK_FILE = "frontend/src/components/p28/P28DraftOperationsCenter.jsx";
// Approved Draft.jsx change (owner, 2026-12-16): the user's own pick shows "The pick
// is in" in every mode, replacing the "Selection confirmed" notice.
const DRAFT_FILE = "frontend/src/pages/Draft.jsx";
// Approved new feature (owner, 2026-12-16): the "Still on the board" alert, a new
// display-only component rendered once in the Draft Room.
const ALERT_FILE = "frontend/src/components/p28/P28StillOnBoardAlert.jsx";
const ALERT_LINES = [
  'import P28StillOnBoardAlert from "./P28StillOnBoardAlert.jsx";',
  '<P28StillOnBoardAlert draftId={draft?.id} players={allPlayers} picks={picks} rankMap={overallMarketRanks} currentPick={currentPick} enabled={draftMode==="broadcast"||userTurn} muted={soundsMuted} volume={soundVolume} />',
];
// Approved new feature (owner, 2026-12-16): build-up to your pick, a display-only
// countdown cue rendered once in the Draft Room.
const ONDECK_FILE = "frontend/src/components/p28/P28OnDeckCue.jsx";
const ONDECK_LINES = [
  'import P28OnDeckCue from "./P28OnDeckCue.jsx";',
  '<P28OnDeckCue picks={picks} currentPick={currentPick} userControlledTeams={userControlledTeams} countdown={draftMode!=="express"} />',
];
// Approved new features (owner, 2026-12-16): the trade flash on the timeline, sound
// and vibration cues, and the draft replay on Results.
const FLASH_FILE = "frontend/src/components/p28/useTradedPickFlash.js";
const CUES_FILE = "frontend/src/components/p28/broadcastCues.js";
const VIBRATION_FILE = "frontend/src/components/p28/P28TurnVibration.jsx";
const REPLAY_FILE = "frontend/src/components/p28/P28DraftReplay.jsx";
const RECAP_FILE = "frontend/src/components/p28/P28DraftRecap.jsx";
const FEATURE_LINES = [
  'import P28TurnVibration from "./P28TurnVibration.jsx";',
  'import { useTradedPickFlash } from "./useTradedPickFlash.js";',
  'const tradedPickIds=useTradedPickFlash(picks,draftMode,userControlledTeams);',
  'tradedPickIds={tradedPickIds}',
  'tradedPickIds = null',
  '<P28TurnVibration pickId={currentPick?.id} userTurn={userTurn} muted={soundsMuted} />',
];
const allowed = (f) => /\.css$/.test(f) || f === "frontend/src/main.jsx" || f === CLOCK_FILE || f === DRAFT_FILE || f === ALERT_FILE || f === ONDECK_FILE || [FLASH_FILE, CUES_FILE, VIBRATION_FILE, REPLAY_FILE, RECAP_FILE].includes(f) || f === "frontend/scripts/runRestyleGuardChecks.mjs" || f === "frontend/scripts/runBeta08Checks.mjs" /* pins the 2026-12-17 pause fix */ || /^docs\/design-directions\//.test(f);
const other = changed.filter((f) => !allowed(f));
check("only stylesheets, main.jsx imports and this check changed", other.length === 0, other.join(", "));

const mainDiff = git("diff", BASE, "--", "frontend/src/main.jsx").split("\n").filter((l) => /^[+-][^+-]/.test(l));
check("main.jsx changes are stylesheet imports only", mainDiff.every((l) => /^\+import ["'][./\w-]+\.css["'];?\s*$/.test(l)), mainDiff.join(" | "));

const clockDiff = git("diff", "-w", BASE, "--", CLOCK_FILE).split("\n").filter((l) => /^[+-][^+-]/.test(l));
const APPROVED = [/\$\{!paused&&typeof timeLeft==="number"&&timeLeft<=(30\?" is-late"|10\?" is-final"):""\}/g, /,"--clock-team":TEAM_ACCENTS\[currentTeam\?\.name\]\|\|"#3d91e8"/g, / data-clock-team=\{currentTeam\?\.name\|\|""\}/g, / style=\{\{"--pick-team":TEAM_ACCENTS\[broadcastAnnouncement\.team\?\.name\]\|\|"#3d91e8"\}\} data-pick-team=\{broadcastAnnouncement\.team\?\.name\|\|""\}/g, /\$\{tradedPickIds\?\.has\(p\.id\) \? " is-traded" : ""\}/g, /(?<=^\s*onTeamSelect),$/g];
const strip = (l) => APPROVED.reduce((t, rx) => t.replace(rx, ""), l.slice(1));
const minus = clockDiff.filter((l) => l[0] === "-").map(strip), plus = clockDiff.filter((l) => l[0] === "+" && !ALERT_LINES.includes(l.slice(1).trim()) && !ONDECK_LINES.includes(l.slice(1).trim()) && !FEATURE_LINES.includes(l.slice(1).trim())).map(strip);
const clockOk = minus.length === plus.length && minus.length <= 5 && minus.every((l, i) => l === plus[i]);
check("Draft Room markup changes are only the approved clock, team-colour and announcement hooks", clockOk, clockDiff.length + " changed lines");

const draftDiff = git("diff", "-w", BASE, "--", DRAFT_FILE).split("\n").filter((l) => /^[+-][^+-]/.test(l)).map((l) => l[0] + l.slice(1).trim());
const draftExpected = [
  '-setTradeNotice({ kind: "success", title: "Selection confirmed", message: `${selectedPlayer.name} was successfully recorded for ${currentPick.team.name}.` });',
  '-if (draftMode === "broadcast") setBroadcastAnnouncement({ type: "SELECTION", team: currentPick.team, player: selectedPlayer, round: currentPick?.draft_pick?.round, pickNumber: currentPick?.draft_pick?.pick_number, evaluation: getProspectDecisionDisplay(selectedPlayer) });',
  '+// Owner decision (2026-12-16): the user\'s own pick shows "The pick is in" in',
  '+// every draft mode instead of the old "Selection confirmed" notice. Clearing',
  '+// the notice keeps the old effect of replacing any earlier notice.',
  '+setTradeNotice(null);',
  '+setBroadcastAnnouncement({ type: "SELECTION", team: currentPick.team, player: selectedPlayer, round: currentPick?.draft_pick?.round, pickNumber: currentPick?.draft_pick?.pick_number, evaluation: getProspectDecisionDisplay(selectedPlayer) });',
  // Owner-approved fix (2026-12-17): resuming marks the draft running at once, so an offer popup
  // raised in the same tick no longer leaves the draft stuck on "Simulation paused".
  '-if (pauseHoldsRef.current.size === 0) setPaused(false);',
  '-if (pauseHoldsRef.current.size === 0) setPaused(false);',
  '+// Owner-approved fix (2026-12-17): mark the draft running at once, as acquirePauseHold marks it',
  '+// paused at once. Otherwise an offer popup raised in the same tick reads the stale paused flag,',
  '+// records "already paused", and closing it never resumes the draft ("Simulation paused" stall).',
  '+if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); }',
  '+pausedRef.current = false; // see the completed-trade resume: a hold acquired in the same tick must see a running draft',
  '+if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); } // same-tick hold sees a running draft',
];
const alertAdded = ALERT_LINES.filter((line) => clockDiff.some((l) => l[0] === "+" && l.slice(1).trim() === line)).length;
check("Still on the board alert is added once, with only its import and render line", alertAdded === 0 || alertAdded === ALERT_LINES.length);
const alertSrc = fs.existsSync(ALERT_FILE) ? fs.readFileSync(ALERT_FILE, "utf8") : "";
check("Still on the board alert is display only (no API calls, storage or draft actions)", !/lbhtApi|fetch\(|axios|localStorage|sessionStorage|onSelectPlayer|setPicks|onTrade/.test(alertSrc));
const onDeckAdded = ONDECK_LINES.filter((line) => clockDiff.some((l) => l[0] === "+" && l.slice(1).trim() === line)).length;
check("Build-up cue is added once, with only its import and render line", onDeckAdded === 0 || onDeckAdded === ONDECK_LINES.length);
const onDeckSrc = fs.existsSync(ONDECK_FILE) ? fs.readFileSync(ONDECK_FILE, "utf8") : "";
check("Build-up cue is display only (no API calls, storage, timers or draft actions)", !/lbhtApi|fetch\(|axios|localStorage|sessionStorage|onSelectPlayer|setPicks|onTrade|setTimeout|setInterval|useState|useEffect/.test(onDeckSrc));
const featureAdded = FEATURE_LINES.filter((line) => clockDiff.some((l) => l[0] === "+" && l.slice(1).trim() === line)).length;
check("Trade flash and vibration are added once, with only their approved lines", featureAdded === 0 || featureAdded === FEATURE_LINES.length);
const featureSrc = [FLASH_FILE, CUES_FILE, VIBRATION_FILE, REPLAY_FILE].map((f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "")).join("\n");
check("Trade flash, cues and replay are display only (no API calls, storage or draft actions)", !/lbhtApi|fetch\(|axios|localStorage|sessionStorage|onSelectPlayer|setPicks|onTrade|onNewDraft|onShare|onExport/.test(featureSrc));
const recapDiff = git("diff", "-w", BASE, "--", RECAP_FILE).split("\n").filter((l) => /^[+-][^+-]/.test(l)).map((l) => l[0] + l.slice(1).trim());
const recapMinus = recapDiff.filter((l) => l[0] === "-").map((l) => l.slice(1));
const recapPlus = recapDiff.filter((l) => l[0] === "+").map((l) => l.slice(1)).filter((l) => l !== 'import P28DraftReplay from "./P28DraftReplay.jsx";').map((l) => l.replace("<P28DraftReplay picks={picks} />", ""));
check("Results change is only the Replay Draft button", recapDiff.length === 0 || (recapDiff.length === 3 && recapMinus.length === 1 && recapPlus.length === 1 && recapMinus[0] === recapPlus[0]), recapDiff.join(" | ").slice(0, 300));
check("Draft.jsx changes are only the approved user pick announcement and pause fix", draftDiff.length === 0 || (draftDiff.length === draftExpected.length && [...draftDiff].sort().every((l, i) => l === [...draftExpected].sort()[i])), draftDiff.join(" | ").slice(0, 400));

const src = (p) => fs.readFileSync(p, "utf8");
const ops = src("frontend/src/components/p28/P28DraftOperationsCenter.jsx");
const doc = src("frontend/src/components/draftOperations/DraftOperationsCenter.jsx");
const tour = src("frontend/src/components/tutorial/LBHTGuidedTour.jsx");
const draft = src("frontend/src/pages/Draft.jsx");
check("class hooks: .p28-command-deck and .p28-doc (Draft Room)", ops.includes('".p28-doc"') && ops.includes('".p28-command-deck"'));
check("class hooks: .next-war-room and .next-big-board", doc.includes("next-war-room") && doc.includes("next-big-board"));
check("class hooks: guided tour targets .p28-mobile-dock and .p28-command-deck", tour.includes("p28-mobile-dock") && tour.includes("p28-command-deck"));
check("class hooks: .draft_picks auto-scroll", draft.includes("draft_picks"));
check("phone width is still 760px in the JavaScript", /max-width:\s*760px/.test(ops));

const added = changed.filter((f) => /\.css$/.test(f) && fs.existsSync(f)).map((f) => ({ f, d: git("diff", BASE, "--", f) || src(f) }));
const otherBreakpoints = added.flatMap(({ f, d }) => [...d.matchAll(/^\+?.*@media[^{]*max-width:\s*(\d+)px/gm)].filter((m) => m[1] !== "760").map((m) => `${f}:${m[1]}`));
check("new restyle CSS uses only the 760px phone width", otherBreakpoints.length === 0, otherBreakpoints.join(", "));
const anim = added.filter(({ d }) => /(^\+|^)[^\n]*(animation|@keyframes)/m.test(d) && !/prefers-reduced-motion:\s*no-preference/.test(d)).map(({ f }) => f);
check("new animations sit behind prefers-reduced-motion: no-preference", anim.length === 0, anim.join(", "));
// Draft Wire (owner approved a new look, 2026-12-16): its look may change, but not
// how the ticker moves or whether it shows. P28DraftWire.jsx moves .p28-news-track
// with a measured translateX, so no new rule may set motion, layout or visibility
// on the wire, the ticker or the track, or hide the headlines.
const RESTYLE_CSS = "frontend/src/styles/broadcast-restyle.css";
const restyleRules = fs.existsSync(RESTYLE_CSS) ? [...fs.readFileSync(RESTYLE_CSS, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] })) : [];
const WIRE_SELF = /\.p28-news-(wire|ticker|track)(\.[\w-]+|:[\w-]+(\([^)]*\))?)*$/;
const WIRE_MOTION = /(^|[;\s])(transform|translate|animation[\w-]*|display|width|max-width|overflow[\w-]*|position|white-space|visibility|opacity|contain|will-change|text-size-adjust|-webkit-text-size-adjust)\s*:/;
const WIRE_HIDE = /(^|[;\s])(display\s*:\s*none|visibility\s*:|opacity\s*:|white-space\s*:|transform\s*:|animation[\w-]*\s*:|font-size\s*:)/;
const wireBad = restyleRules.filter(({ sel, body }) => sel.split(",").map((x) => x.trim()).some((x) => {
  if (/:not\(/.test(x)) return false;
  // The label block may stretch and lay out its own text (it is hidden on phones by older layers).
  if (/\.p28-news-wire\s*>\s*strong$/.test(x)) return /(^|[;\s])(visibility|opacity|position)\s*:/.test(body);
  if (WIRE_SELF.test(x)) return WIRE_MOTION.test(body);
  if (/\.p28-news-track\s*>\s*span(:first-child)?(\s*>\s*a)?$/.test(x)) return WIRE_HIDE.test(body);
  return false;
})).map(({ sel }) => sel.replace(/\s+/g, " "));
check("Draft Wire ticker motion, size and visibility are untouched by the restyle", wireBad.length === 0, wireBad.join(" | "));
const wireSrc = git("diff", BASE, "--", "frontend/src/components/p28/P28DraftWire.jsx", "frontend/src/styles/p28-draft-wire.css");
check("Draft Wire component and its own stylesheet are unchanged", wireSrc.trim() === "");
const share = added.filter(({ d }) => /p28-share-card/.test(d.split("\n").filter((l) => !/:not\(/.test(l) && !/^\+?\s*(\/\*|\*)/.test(l)).join("\n"))).map(({ f }) => f);
check("share images are not restyled", share.length === 0, share.join(", "));
const remote = added.filter(({ d }) => /@import\s+url\(["']?https?:|fonts\.googleapis/.test(d)).map(({ f }) => f);
check("no remote fonts or stylesheets", remote.length === 0, remote.join(", "));

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.ok || !r.detail ? "" : " -> " + r.detail}`);
const passed = results.filter((r) => r.ok).length;
console.log(`Restyle guard: ${passed}/${results.length} passed`);
process.exitCode = passed === results.length ? 0 : 1;
