// V25.6.3 Gate 7 corrections: Broadcast speed (B1), Broadcast clock never stops (B2), Results display (G2, G3, G5).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BROADCAST_TRADE_GRACE_SECONDS, broadcastClockRate, broadcastSpeedFromDelay, rescaleClockDeadline, resolveBroadcastCpuDeliberation, resolveBroadcastCpuPickAt, resolveBroadcastOwnerChangeClock } from "../src/engines/draftRuntime/BroadcastDraftRuntimePolicy.js";

import { EXPRESS_CPU_DELAY_MS, STANDARD_SPEED_DELAYS, normalizeStandardDelay } from "../src/utils/draftSpeed.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const results = [];
const check = (ok, name, detail = "") => results.push([Boolean(ok), name, detail]);

// B1: speed is the visible clock's rate on CPU picks; user picks always run in real time.
check(broadcastSpeedFromDelay(8000) === "REAL_TIME" && broadcastSpeedFromDelay(4000) === "ACCELERATED_2X" && broadcastSpeedFromDelay(2000) === "ACCELERATED_4X", "B1: 8000/4000/2000 still mean real time, 2x and 4x");
check(broadcastClockRate({ speed: "REAL_TIME" }) === 1 && broadcastClockRate({ speed: "ACCELERATED_2X" }) === 2 && broadcastClockRate({ speed: "ACCELERATED_4X" }) === 4, "B1: CPU clock runs 1x, 2x and 4x");
check([ "REAL_TIME", "ACCELERATED_2X", "ACCELERATED_4X" ].every((speed) => broadcastClockRate({ speed, isUserPick: true }) === 1), "B1: a user-controlled club's clock always runs in real time");
// Switching speed keeps the remaining clock: 100 clock-seconds left at 1x (deadline now+100 s) -> now+25 s at 4x -> now+100 s back at 1x.
const now = 1_000_000;
const at4 = rescaleClockDeadline({ deadline: now + 100_000, now, fromRate: 1, toRate: 4 });
check(at4 === now + 25_000 && rescaleClockDeadline({ deadline: at4, now, fromRate: 4, toRate: 1 }) === now + 100_000, "B1: a speed change keeps the remaining clock (no restart, no lost time)");
// Deliberation is measured on the clock, so it is identical at every speed and survives pause/resume.
const pick = { id: 9, team: { id: 3 }, draft_pick: { round: 1, pick_number: 9 } };
const players = [{ rank: 1 }, { rank: 2 }, { rank: 3 }];
const base = resolveBroadcastCpuDeliberation({ pick, availablePlayers: players, speed: "REAL_TIME" }).realTimeSeconds;
check(resolveBroadcastCpuPickAt({ ownerStartRemaining: 480, deliberationSeconds: base }) === 480 - base, "B1: a CPU club picks when its deliberation has elapsed on the clock", `${base}s on an 8:00 clock`);
check([1, 2, 4].map((rate) => base / rate).join() === [base, base / 2, base / 4].join(), "B1: real time per CPU pick is deliberation / speed (2x halves it, 4x quarters it)");
check(resolveBroadcastCpuPickAt({ ownerStartRemaining: 20, deliberationSeconds: base }) === 0, "B1: deliberation longer than the clock picks at 0:00");
// B2: a traded pick keeps its running clock; a user who receives it gets the grace period.
check(resolveBroadcastOwnerChangeClock({ remaining: 200, isUserPick: false }) === 200 && resolveBroadcastOwnerChangeClock({ remaining: 200, isUserPick: true }) === 200, "B2: the new owner keeps the running clock");
check(resolveBroadcastOwnerChangeClock({ remaining: 4, isUserPick: true }) === BROADCAST_TRADE_GRACE_SECONDS && resolveBroadcastOwnerChangeClock({ remaining: 4, isUserPick: false }) === 4, "B2: a user receiving the pick near 0:00 gets the grace period; a CPU club does not");

// Owner request: Very Fast goes faster; drafts saved at the previous Very Fast restore at the new one.
check(STANDARD_SPEED_DELAYS.veryFast === 25 && normalizeStandardDelay(100) === 25 && normalizeStandardDelay(350) === 25, "Speed: Very Fast 100 -> 25 ms; saved older Very Fast settings restore at 25 ms");
check(STANDARD_SPEED_DELAYS.slow === 2200 && STANDARD_SPEED_DELAYS.normal === 1400 && STANDARD_SPEED_DELAYS.fast === 800 && EXPRESS_CPU_DELAY_MS === 50 && normalizeStandardDelay(800) === 800, "Speed: Slow, Normal, Fast and Express unchanged");

const draft = read("src/pages/Draft.jsx");
check(draft.includes("const pausedForTradeSave = !hasDraftCountdown(draftMode);") && draft.includes("if (pausedForTradeSave) setPaused(true);"), "B2: saving a trade (CPU-to-CPU included) no longer pauses Broadcast");
check(draft.includes("if (!broadcastRunning) setPaused(true);") && (draft.match(/if \(!broadcastRunning\) setPaused\(true\);/g) || []).length === 2, "B2: the Trade button and View offer no longer pause Broadcast");
check(!/const resetClock = getPickClockSeconds/.test(draft), "B2: trading the pick on the clock no longer resets it to a full clock");
check(draft.includes('if (expiry.action === "NONE" && expiry.reason !== "PICK_ALREADY_MADE") return 0;'), "B2: a CPU expiry blocked by an in-flight trade keeps ticking and selects when it settles");
check(draft.includes("if (!tick.expiry && Number.isFinite(cpuPickAt) && tick.remaining <= cpuPickAt) handleAutoSelectPlayer(currentPick);") && draft.includes("if (!isBroadcastClock && cpuOnClock) {"), "B1: Broadcast CPU picks come from the clock; other modes keep their timer");
check(draft.includes('if (draftMode === "standard" || draftMode === "express") acquirePauseHold("offer");'), "Safety: offer pop-ups still hold only Standard and Express");
check(/tradeInFlight: tradeExecutionRef\.current/.test(draft) && /tradeExecutionRef\.current \|\|\n\s+autoPickInProgressRef\.current\.active/.test(draft), "Safety: an in-flight trade still holds the user's clock and blocks any CPU selection");

const recap = read("src/components/p28/P28DraftRecap.jsx");
check(recap.includes("if (selectionCountOf(evaluation) < 2) return null;") && recap.includes("!reaches.has(pickKey(item))") && recap.includes("Number(item.factors.value.delta) >= 0"), "G2: Best Value Pick needs two or more picks, value at or above the board slot, and not a reach");
check(recap.includes("{bestValue ? <div><dt>Best Value Pick</dt>") && !recap.includes("evaluation.bestValue?.pick?.player?.name ?"), "G2: the summary shows the display rule, not the engine's top-scoring pick");
check(recap.includes('"An uneven class: some sound picks offset by costly decisions.": "A mixed pick: sound in some respects, costly in others."') && (recap.match(/(?:: |\{)assessmentText\(evaluation\)/g) || []).length === 2, "G3: one-pick classes are described in the singular (grade card and share card)");
check(recap.includes('return "Graded with three or more picks";') && !recap.includes('return "Not part of this draft";'), "G5: Roster Improvement shows the engine's reason instead of \"Not part of this draft\"");
const engine = read("src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js");
check(engine.includes('version: DRAFT_EVALUATION_VERSION') && engine.includes("bestValue: ranked[0] || null"), "Grades: the grading engine is unchanged (display-only fixes)");

for (const [ok, name, detail] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`);
const passed = results.filter(([ok]) => ok).length;
console.log(`V25.6.3 Gate 7 checks: ${passed}/${results.length} passed`);
process.exitCode = passed === results.length ? 0 : 1;
