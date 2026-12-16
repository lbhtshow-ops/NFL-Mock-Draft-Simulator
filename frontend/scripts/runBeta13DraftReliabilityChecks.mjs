// LBHT MDS BETA-13 Package K: Draft Mode selection-lock reliability checks.
// Invariants, cross-mode rules, timer safeguards and fault injection (hung token, hung or failed selection
// request) against the same policy code Draft.jsx runs, plus static wiring checks on Draft.jsx.
// Usage (from frontend/): node scripts/runBeta13DraftReliabilityChecks.mjs   Exit 1 on any failure.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (rel) => import(pathToFileURL(path.join(root, "src", rel)).href);
const P = await load("engines/draftRuntime/DraftSelectionLockPolicy.js");
const { hasDraftCountdown, getDraftClockSeconds } = await load("engines/draftRuntime/BroadcastDraftRuntimePolicy.js");
const { createLBHTDraftApiClient } = await load("auth/LBHTDraftApiClient.js");

const results = [];
const check = async (name, fn) => { try { const ok = await fn(); results.push([ok === true, name, ok === true ? "" : String(ok)]); } catch (error) { results.push([false, name, error.message]); } };
const idle = { isUserPick: true, autoMode: false, manualSelectionInFlight: false, tradeInFlight: false, recoveryRequired: false, recoveryInFlight: false, autoPickInFlight: false };
const blocks = ["manualSelectionInFlight", "tradeInFlight", "recoveryRequired", "recoveryInFlight", "autoPickInFlight"];

// Simulated Broadcast clock: tick once a second; `events` toggles lock flags at given seconds.
function simulate({ clock = 10, seconds = 120, events = {}, base = idle }) {
  let now = 0, deadline = clock * 1000, remaining = clock; const state = { ...base }; const log = [];
  for (let t = 1; t <= seconds; t += 1) {
    now = t * 1000; Object.assign(state, events[t] || {});
    const tick = P.resolveClockTick({ deadline, now, previousRemaining: remaining, ...state });
    deadline = tick.deadline; remaining = tick.remaining;
    if (tick.expiry) { log.push({ t, ...tick.expiry }); if (tick.expiry.action !== "HOLD") break; }
  }
  return { remaining, log };
}

// --- cross-mode rules
await check("only Broadcast has a visible clock (Standard, Express, Auto do not)", () => hasDraftCountdown("broadcast") && !["standard", "express", "auto"].some(hasDraftCountdown) && getDraftClockSeconds({ draftMode: "standard", round: 1 }) === null || "countdown mode rules changed");
await check("Auto mode: the engine selects for the user's club at expiry", () => P.resolveClockExpiryAction({ ...idle, autoMode: true }).action === "AUTO_SELECT");
await check("Auto mode never holds the user's clock", () => P.shouldHoldUserClock({ ...idle, autoMode: true, manualSelectionInFlight: true }) === false);
await check("CPU club: expiry selects when nothing is in flight", () => P.resolveClockExpiryAction({ ...idle, isUserPick: false }).action === "AUTO_SELECT");
await check("CPU club: no second selection while another operation owns the pick", () => blocks.every((b) => P.resolveClockExpiryAction({ ...idle, isUserPick: false, [b]: true }).action === "NONE"));

// --- invariants for user-controlled clubs
await check("legitimate expiry preserved: user could select and did not -> CPU selects at 0", () => { const r = simulate({ clock: 10 }); return (r.log.length === 1 && r.log[0].t === 10 && r.log[0].action === "AUTO_SELECT" && r.log[0].reason === "USER_CLOCK_EXPIRED_WITH_SELECTION_AVAILABLE") || JSON.stringify(r.log); });
await check("every lock freezes the user's clock (no time charged)", () => blocks.every((b) => { const r = simulate({ clock: 10, seconds: 60, events: { 4: { [b]: true } } }); return r.log.length === 0 && r.remaining === 7; }) || "a lock let the clock run");
await check("a user club is never auto-selected while any lock is active", () => blocks.every((b) => P.resolveClockExpiryAction({ ...idle, [b]: true }).action === "HOLD"));
await check("a pick already made is never selected again", () => P.resolveClockExpiryAction({ ...idle, pickAlreadyMade: true }).action === "NONE");
await check("after a failed selection the user gets back exactly the time left when they clicked", () => { const r = simulate({ clock: 10, seconds: 40, events: { 7: { manualSelectionInFlight: true }, 30: { manualSelectionInFlight: false } } }); return (r.log[0]?.t === 33 && r.log[0].action === "AUTO_SELECT") || JSON.stringify(r.log); });
await check("trade clock reset: a moved deadline restarts the full clock", () => { const tick = P.resolveClockTick({ deadline: 5000 + 480000, now: 5000, previousRemaining: 2, ...idle }); return tick.remaining === 480 || tick.remaining; });

// --- fault injection
await check("fault: selection request never settles -> hold for its whole life, no CPU pick", () => { const r = simulate({ clock: 5, seconds: 300, events: { 4: { manualSelectionInFlight: true } } }); return (r.log.length === 0 && r.remaining === 2) || JSON.stringify(r); });
await check("fault: timeout -> recovery required (draft paused) keeps the clock held", () => { const r = simulate({ clock: 5, seconds: 200, events: { 4: { manualSelectionInFlight: true }, 39: { manualSelectionInFlight: false, recoveryRequired: true } } }); return r.log.length === 0 || JSON.stringify(r.log); });
await check("fault: a trade in flight at 1 s left does not hand the user's pick to the CPU", () => { const r = simulate({ clock: 3, seconds: 60, events: { 2: { tradeInFlight: true } } }); return r.log.length === 0 || JSON.stringify(r.log); });
await check("withDeadline rejects a hung promise with SELECTION_TIMEOUT", async () => { try { await P.withDeadline(new Promise(() => {}), 30, "x"); return "resolved"; } catch (e) { return e.code === "SELECTION_TIMEOUT" || e.code; } });
await check("withDeadline passes through a settled promise and its rejection", async () => { const v = await P.withDeadline(Promise.resolve(7), 1000); let code = null; try { await P.withDeadline(Promise.reject(Object.assign(new Error("e"), { code: "E409" })), 1000); } catch (e) { code = e.code; } return (v === 7 && code === "E409") || `${v} ${code}`; });
await check("fault: a hung session token no longer hangs an authenticated request", async () => {
  const client = createLBHTDraftApiClient({ baseURL: "/api", trustedOrigin: "https://lbht-mds-api.onrender.com", development: true, tokenTimeoutMs: 40, sessionAdapter: { getAccessToken: () => new Promise(() => {}) } });
  const started = Date.now(); try { await client.put("/mock_draft_picks/1", { player_id: 1 }); return "resolved"; } catch (e) { return (/timeout/i.test(e.message) && Date.now() - started < 2000) || e.message; }
});

// --- identity of controlled clubs
await check("controlled club ids normalize to integers (strings and objects)", () => JSON.stringify(P.normalizeControlledTeamIds(["7", 7, { team_id: "3" }, { team_id: null }, "x", 0])) === "[7,3]");
await check("controlled-club test tolerates string/number drift", () => P.isControlledTeam(["7"], 7) && P.isControlledTeam([7], "7") && !P.isControlledTeam([7], 8) && !P.isControlledTeam([], 7));

// --- diagnostics
await check("diagnostics ring is bounded and persisted; broken storage is tolerated", () => {
  const store = new Map(); const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const d = P.createDraftRuntimeDiagnostics({ draftId: 9, storage, limit: 3 }); for (let i = 0; i < 5; i += 1) d.record("E", { i });
  const again = P.createDraftRuntimeDiagnostics({ draftId: 9, storage, limit: 3 });
  const broken = P.createDraftRuntimeDiagnostics({ draftId: 1, storage: { getItem: () => "{bad", setItem: () => { throw new Error("full"); } } }); broken.record("X");
  return (again.list().map((e) => e.i).join() === "2,3,4" && broken.list().length === 1) || again.list().map((e) => e.i).join();
});

// --- Draft.jsx wiring (the runtime must use the policy, not a parallel copy)
const draft = readFileSync(path.join(root, "src", "pages", "Draft.jsx"), "utf8");
const wiring = {
  "clock tick goes through resolveClockTick": /resolveClockTick\(\{ deadline: clockDeadline, now, previousRemaining: prev/.test(draft),
  "manual selection is deadline-bounded": /withDeadline\(lbhtApi\.put\(`\/mock_draft_picks\/\$\{currentPick\.id\}`/.test(draft),
  "selection lock is released in finally": /\} finally \{\s*manualSelectionRef\.current = false;\s*setIsSelecting\(false\);/.test(draft),
  // V25.6.3 (Gate 7 B2): a traded pick keeps its running clock; a user who receives it gets the grace period.
  "trade on the clock keeps the running clock (moves the deadline only for the grace period)": !/const resetClock = getPickClockSeconds/.test(draft) && /resolveBroadcastOwnerChangeClock\(\{ remaining, isUserPick/.test(draft) && /clockDeadlineRef\.current = Date\.now\(\) \+ \(granted \* 1000\) \/ clockRateRef\.current/.test(draft),
  "controlled clubs normalized at load; empty set stops the draft": /normalizeControlledTeamIds\(userTeamsData\)/.test(draft) && /CONTROLLED_TEAMS_EMPTY/.test(draft),
  "no raw includes() on pick club ids remains": !/userControlledTeams\.includes\(currentPick\.team\.id\)/.test(draft),
  "clock expiry is recorded for user clubs": /runtimeDiagnostics\.record\("CLOCK_EXPIRED"/.test(draft),
  "draft data load failure is recoverable (no silent empty room)": /DRAFT_DATA_LOAD_FAILED/.test(draft),
};
for (const [name, ok] of Object.entries(wiring)) await check(`Draft.jsx: ${name}`, () => ok);

for (const [ok, name, detail] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`);
const passed = results.filter(([ok]) => ok).length;
console.log(`BETA-13 Draft reliability: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
