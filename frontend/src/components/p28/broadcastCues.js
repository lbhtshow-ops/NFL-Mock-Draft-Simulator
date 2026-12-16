// Broadcast cues (owner-approved broadcast feature, 2026-12-16): a short synthesised
// tone for the "Still on the board" alert and a phone vibration when the user's team
// comes on the clock. No audio files. Both follow the Draft Room's existing Mute
// switch (and the tone its Volume slider), and both wait until the user has
// interacted with the page, as browsers require. The app's existing pick, on-the-clock
// and trade sounds are unchanged.

let context = null;

function hasInteracted() {
  return typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === true;
}

export function playAlertTone({ muted = false, volume = 0.7 } = {}) {
  const level = Math.min(1, Math.max(0, Number(volume) || 0));
  if (muted || level === 0 || !hasInteracted() || typeof window === "undefined") return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    context = context || new AudioContextClass();
    if (context.state !== "running") context.resume().catch(() => {});
    let start = context.currentTime + 0.02;
    for (const frequency of [988, 1319]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09 * level + 0.0001, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.23);
      start += 0.11;
    }
  } catch {
    // Audio is optional: a browser that refuses it simply stays silent.
  }
}

export function vibrateForTurn({ muted = false } = {}) {
  if (muted || !hasInteracted() || typeof navigator.vibrate !== "function") return;
  try { navigator.vibrate([90, 60, 140]); } catch { /* not supported */ }
}
