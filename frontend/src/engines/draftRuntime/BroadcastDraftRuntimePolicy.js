export const BROADCAST_DRAFT_RUNTIME_POLICY_VERSION = "P34-BROADCAST-CLOCK-2.0.0";

export const DRAFT_CLOCK_CONFIG_BY_YEAR = Object.freeze({
  2027: Object.freeze({
    version: "NFL-DRAFT-CLOCK-2027-1.0.0",
    status: "OWNER_REQUIRED_CONFIGURATION_PENDING_OFFICIAL_2027_RULE_CHANGE",
    rounds: Object.freeze({
  1: 8 * 60,
  2: 7 * 60,
  3: 5 * 60,
  4: 5 * 60,
  5: 5 * 60,
  6: 5 * 60,
  7: 4 * 60,
    }),
  }),
});
export const CURRENT_OFFICIAL_DRAFT_CLOCK_SECONDS = DRAFT_CLOCK_CONFIG_BY_YEAR[2027].rounds;

export const OFFICIAL_DRAFT_CLOCK_SOURCE = Object.freeze({
  publisher: "NFL Football Operations",
  url: "https://operations.nfl.com/calendar-events/nfl-draft/nfl-draft-rules",
  status: "LATEST_PUBLISHED_RULES_PENDING_2027_CONFIRMATION",
  verifiedAt: "2026-11-27",
});

export const hasDraftCountdown = draftMode => String(draftMode || "").toLowerCase() === "broadcast";

export function getDraftClockConfiguration(draftYear = 2027) {
  return DRAFT_CLOCK_CONFIG_BY_YEAR[Number(draftYear)] || DRAFT_CLOCK_CONFIG_BY_YEAR[2027];
}

export function getDraftClockSeconds({ draftMode, round, draftYear = 2027 }) {
  if (!hasDraftCountdown(draftMode)) return null;
  const rounds = getDraftClockConfiguration(draftYear).rounds;
  return rounds[Number(round)] || rounds[7];
}

export function resolveBroadcastClockTransition({ previousPickId, currentPickId, persistedClock = null, currentRemaining = null, fullClock = null } = {}) {
  if (String(previousPickId ?? "") === String(currentPickId ?? "")) {
    return Number.isFinite(currentRemaining) ? Math.max(0, Number(currentRemaining)) : fullClock;
  }
  if (String(persistedClock?.pickId ?? "") === String(currentPickId ?? "") && Number.isFinite(persistedClock?.remaining)) {
    return Math.max(0, Number(persistedClock.remaining));
  }
  return fullClock;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hash = value => {
  let result = 2166136261;
  for (const character of String(value || "")) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};

export function resolveBroadcastCpuDeliberation({ pick, availablePlayers = [], speed = "REAL_TIME", draftYear = 2027 } = {}) {
  const round = Number(pick?.draft_pick?.round || 1);
  const rounds = getDraftClockConfiguration(draftYear).rounds;
  const clockSeconds = rounds[round] || rounds[7];
  const overall = Number(pick?.draft_pick?.pick_number || 0);
  const ranked = [...availablePlayers]
    .filter(player => Number.isFinite(Number(player?.rank)))
    .sort((a, b) => Number(a.rank) - Number(b.rank));
  const boardGap = ranked.length > 1 ? Number(ranked[1].rank) - Number(ranked[0].rank) : 0;

  // These bands are product pacing ranges, not claimed historical timing distributions.
  let classification = "COMPETING_EVALUATIONS";
  let band = [0.375, 0.625];
  const reasons = [];
  if (overall <= 3 && boardGap >= 2) {
    classification = "OBVIOUS_SELECTION";
    band = [0.0625, 0.1875];
    reasons.push("Early selection with a separated top available market tier.");
  } else if (boardGap >= 1) {
    classification = "CONFIDENT_SELECTION";
    band = [0.1875, 0.375];
    reasons.push("Available market board presents a leading prospect without a tied rank.");
  } else {
    reasons.push("Top available market candidates are not separated by the supported rank signal.");
  }

  const normalized = hash(`${pick?.id}|${pick?.team?.id}|${overall}|${classification}`) / 0xffffffff;
  const realTimeSeconds = Math.round(clockSeconds * (band[0] + ((band[1] - band[0]) * normalized)));
  const multiplier = ({ REAL_TIME: 1, ACCELERATED_2X: 0.5, ACCELERATED_4X: 0.25 })[speed] || 1;
  return Object.freeze({
    classification,
    delayMs: Math.max(350, Math.round(realTimeSeconds * 1000 * multiplier)),
    realTimeSeconds,
    clockSeconds,
    speed,
    reasons: Object.freeze(reasons),
    tradeNegotiationAssumed: false,
  });
}

// V25.6.3 (Gate 7 B1, B2): Broadcast playback speed and a clock that keeps running.
// - The speed is how fast the visible clock runs while a CPU club is on the clock: 2x and 4x run the clock two
//   and four times as fast, so a speed change is visible. A user-controlled club's clock always runs in real time.
// - A CPU club picks when its deliberation (in clock seconds, the REAL_TIME value) has elapsed on the clock since it
//   went on the clock. Because this is measured on the clock, a speed change, a pause and resume, or a re-render no
//   longer restarts deliberation, and the CPU's choice is unchanged by speed.
// - When the pick on the clock is traded, the clock keeps running for the new owner, as at the real draft. A
//   user-controlled club that receives the pick with less than BROADCAST_TRADE_GRACE_SECONDS left gets that much.
export const BROADCAST_TRADE_GRACE_SECONDS = 30;
export const broadcastSpeedFromDelay = autoPickDelay => (Number(autoPickDelay) === 2000 ? "ACCELERATED_4X" : Number(autoPickDelay) === 4000 ? "ACCELERATED_2X" : "REAL_TIME");
export function broadcastClockRate({ speed = "REAL_TIME", isUserPick = false } = {}) {
  if (isUserPick) return 1;
  return ({ REAL_TIME: 1, ACCELERATED_2X: 2, ACCELERATED_4X: 4 })[speed] || 1;
}
/** Converts a remaining clock between rates without losing time: remaining clock milliseconds are preserved. */
export function rescaleClockDeadline({ deadline, now, fromRate = 1, toRate = 1 }) {
  if (!Number.isFinite(deadline)) return deadline;
  return now + ((deadline - now) * fromRate) / toRate;
}
/** The clock reading (seconds remaining) at which a CPU club that went on the clock at ownerStartRemaining picks. */
export function resolveBroadcastCpuPickAt({ ownerStartRemaining, deliberationSeconds }) {
  if (!Number.isFinite(ownerStartRemaining) || !Number.isFinite(deliberationSeconds)) return null;
  return Math.max(0, ownerStartRemaining - Math.max(0, deliberationSeconds));
}
/** The clock a club receives when the pick on the clock changes owner. */
export function resolveBroadcastOwnerChangeClock({ remaining, isUserPick }) {
  if (!Number.isFinite(remaining)) return remaining;
  return isUserPick ? Math.max(remaining, BROADCAST_TRADE_GRACE_SECONDS) : remaining;
}

export default Object.freeze({ getDraftClockConfiguration, getDraftClockSeconds, hasDraftCountdown, resolveBroadcastClockTransition, resolveBroadcastCpuDeliberation, broadcastClockRate, broadcastSpeedFromDelay, rescaleClockDeadline, resolveBroadcastCpuPickAt, resolveBroadcastOwnerChangeClock });
