// Intentional CPU pick delays by mode (the only waiting a non-Broadcast draft adds on purpose).
// Broadcast pacing is separate (resolveBroadcastCpuDeliberation) and is not configured here.
// BETA-13 completion amendment D: Very Fast 350 -> 100 ms, Express 350 -> 50 ms (owner targets).
// V25.6.3 (owner request): Very Fast 100 -> 25 ms. Express, Auto and Broadcast are unchanged.
// Slow, Normal and Fast are unchanged. The engine, seeds, trade window and safeguards do not read
// these values; only the wait before a CPU selection starts does.
export const STANDARD_SPEED_DELAYS = Object.freeze({ slow: 2200, normal: 1400, fast: 800, veryFast: 25 });
export const EXPRESS_CPU_DELAY_MS = 50;
export const AUTO_CPU_DELAY_MS = 0;
export const MODE_CPU_DELAY_MS = Object.freeze({
  standardSlow: STANDARD_SPEED_DELAYS.slow, standardNormal: STANDARD_SPEED_DELAYS.normal, standardFast: STANDARD_SPEED_DELAYS.fast,
  standardVeryFast: STANDARD_SPEED_DELAYS.veryFast, express: EXPRESS_CPU_DELAY_MS, auto: AUTO_CPU_DELAY_MS,
});
// Very Fast before BETA-13 (saved draft settings may still hold it); restored as the current Very Fast.
export const LEGACY_VERY_FAST_DELAYS = Object.freeze([350, 100]);
export const STANDARD_SPEED_OPTIONS = Object.freeze([
  { id: "slow", label: "Slow", delay: STANDARD_SPEED_DELAYS.slow },
  { id: "normal", label: "Normal", delay: STANDARD_SPEED_DELAYS.normal },
  { id: "fast", label: "Fast", delay: STANDARD_SPEED_DELAYS.fast },
  { id: "very-fast", label: "Very Fast", delay: STANDARD_SPEED_DELAYS.veryFast },
]);
export const normalizeStandardDelay = (value) => (LEGACY_VERY_FAST_DELAYS.includes(Number(value)) ? STANDARD_SPEED_DELAYS.veryFast : Number(value));
