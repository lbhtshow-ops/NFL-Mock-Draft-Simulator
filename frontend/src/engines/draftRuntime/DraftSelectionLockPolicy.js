// LBHT MDS BETA-13 Package K: user selection rights and clock safeguards for every draft mode.
//
// Reported release blocker (Broadcast): a user-controlled club was on the clock, every Draft button was
// disabled, the clock kept running and the CPU eventually made the pick. The exact trigger was not
// reproduced, so these rules close every path found in the runtime that can produce that sequence:
//   1. a manual selection whose request never settles (token acquisition ran before the HTTP timeout);
//   2. the visible clock running down while the user's own selection is in flight;
//   3. a clock that expires while the user could not select (in-flight operation, recovery);
//   4. a trade that "resets" the clock without moving the deadline the timer actually reads;
//   5. controlled-club ids that do not match pick club ids (type drift) or an empty controlled set.
// Legitimate expiry is preserved: when the user could select and did not, the clock still expires and the
// CPU selects for the user's club, exactly as before.

export const DRAFT_SELECTION_LOCK_POLICY_VERSION = "BETA13-K-1.0.0";
export const MANUAL_SELECTION_TIMEOUT_MS = 35000;
export const ACCESS_TOKEN_TIMEOUT_MS = 15000;

/** Controlled-club ids as integers (backend ids are integers; strings must never break `includes`). */
export function normalizeControlledTeamIds(rows) {
  const ids = (Array.isArray(rows) ? rows : [])
    .map((row) => Number(row && typeof row === "object" ? row.team_id ?? row.id : row))
    .filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}

export function isControlledTeam(controlledTeamIds, teamId) {
  const id = Number(teamId);
  return Number.isInteger(id) && (controlledTeamIds || []).some((entry) => Number(entry) === id);
}

/**
 * What blocks the user from selecting right now, or null when the user can select.
 * `paused` is not a block for clock purposes: a paused clock does not run.
 */
export function resolveUserSelectionBlock({ manualSelectionInFlight, tradeInFlight, recoveryRequired, recoveryInFlight, autoPickInFlight } = {}) {
  if (recoveryRequired) return "RECOVERY_REQUIRED";
  if (recoveryInFlight) return "RECOVERY_IN_FLIGHT";
  if (manualSelectionInFlight) return "USER_SELECTION_IN_FLIGHT";
  if (tradeInFlight) return "TRADE_IN_FLIGHT";
  if (autoPickInFlight) return "AUTO_PICK_IN_FLIGHT";
  return null;
}

/**
 * The visible clock is held (its deadline moves forward) while a user-controlled club is on the clock and
 * the user cannot act. Time spent waiting on the server is never charged to the user.
 */
export function shouldHoldUserClock({ isUserPick, autoMode, ...state } = {}) {
  if (!isUserPick || autoMode) return false;
  return resolveUserSelectionBlock(state) !== null;
}

/**
 * Decision at clock expiry.
 *   AUTO_SELECT  – CPU selects (CPU club, Auto mode, or a user club that could select and did not).
 *   HOLD         – do not select; the user's selection rights are protected (re-evaluated next tick).
 *   NONE         – nothing to do (pick already made or another operation owns it).
 */
export function resolveClockExpiryAction({ isUserPick, autoMode, pickAlreadyMade, ...state } = {}) {
  if (pickAlreadyMade) return { action: "NONE", reason: "PICK_ALREADY_MADE" };
  const block = resolveUserSelectionBlock(state);
  if (!isUserPick || autoMode) return block ? { action: "NONE", reason: block } : { action: "AUTO_SELECT", reason: isUserPick ? "AUTO_MODE" : "CPU_CLUB" };
  if (block) return { action: "HOLD", reason: block };
  return { action: "AUTO_SELECT", reason: "USER_CLOCK_EXPIRED_WITH_SELECTION_AVAILABLE" };
}

/** Runs `promiseFactory` with a hard deadline; the timeout rejects with code SELECTION_TIMEOUT. */
export function withDeadline(promise, ms, label = "operation") {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`${label} did not complete within ${ms} ms`);
      error.code = "SELECTION_TIMEOUT";
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Bounded in-memory + sessionStorage diagnostic ring for draft runtime decisions (no personal data). */
export function createDraftRuntimeDiagnostics({ draftId, storage = globalThis?.sessionStorage, limit = 200, now = () => new Date().toISOString() } = {}) {
  const key = `lbht-draft-runtime-diagnostics:${draftId}`;
  let events = [];
  try { events = JSON.parse(storage?.getItem(key) || "[]"); if (!Array.isArray(events)) events = []; } catch { events = []; }
  return Object.freeze({
    record(type, detail = {}) {
      events = [...events, { at: now(), type, ...detail }].slice(-limit);
      try { storage?.setItem(key, JSON.stringify(events)); } catch { /* storage full or unavailable */ }
      return events[events.length - 1];
    },
    list: () => [...events],
  });
}

/**
 * One visible-clock tick (Broadcast). Pure: Draft.jsx applies the result.
 *   { deadline, remaining, expiry }  expiry is null until the clock reaches zero.
 * While shouldHoldUserClock holds, the deadline moves forward by the elapsed tick so remaining is frozen.
 */
export function resolveClockTick({ deadline, now, previousRemaining, tickMs = 1000, pickAlreadyMade = false, ...lockState } = {}) {
  if (!Number.isFinite(deadline)) return { deadline, remaining: previousRemaining, expiry: null };
  if (shouldHoldUserClock(lockState)) return { deadline: deadline + tickMs, remaining: previousRemaining, expiry: null, held: true };
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (remaining > 0) return { deadline, remaining, expiry: null };
  return { deadline, remaining: 0, expiry: resolveClockExpiryAction({ ...lockState, pickAlreadyMade }) };
}
