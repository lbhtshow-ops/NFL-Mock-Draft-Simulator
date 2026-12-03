// BETA-09B3C: actual output level for the four LBHT draft sounds.
//
// iOS and iPadOS Safari ignore HTMLMediaElement.volume (it is not settable from script and
// always reads 1), so on iPhone and iPad the Volume slider changed the saved setting but never
// the sound. Where Web Audio is available the sounds are routed through one GainNode, which
// every browser honours; the element volume is then held at 1 so the level is applied once.
// Where Web Audio is unavailable, or an element cannot be routed, the element volume is used,
// exactly as before. Mute is level 0. Nothing here starts playback.
export function createDraftAudioOutput() {
  const elements = new Set();
  const routed = new WeakSet();
  let context = null;
  let gain = null;
  let level = 0.7;

  const clamp = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0.7;
  };

  const apply = () => {
    for (const audio of elements) {
      try { audio.volume = routed.has(audio) ? 1 : level; } catch { /* read-only volume (iOS) */ }
    }
    if (gain) gain.gain.value = level;
  };

  const route = (audio) => {
    if (!context || !gain || routed.has(audio)) return;
    try {
      context.createMediaElementSource(audio).connect(gain);
      routed.add(audio);
    } catch {
      // Not routable (for example already attached elsewhere): it keeps element volume.
    }
  };

  return {
    register(audio) {
      if (!audio) return;
      elements.add(audio);
      route(audio);
      apply();
    },
    unregister(audio) {
      elements.delete(audio);
    },
    setLevel(muted, volume) {
      level = muted ? 0 : clamp(volume);
      apply();
    },
    // Call from a user gesture: browsers only start an AudioContext after one.
    unlock() {
      if (!context) {
        const AudioContextClass = typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
        if (!AudioContextClass) return;
        try {
          context = new AudioContextClass();
          gain = context.createGain();
          gain.connect(context.destination);
          for (const audio of elements) route(audio);
        } catch {
          context = null;
          gain = null;
        }
      }
      if (context && context.state !== "running") context.resume().catch(() => {});
      apply();
    },
    // Before each sound: a suspended or interrupted context (backgrounded tab, iOS call) is resumed.
    async prepare() {
      if (context && context.state !== "running") {
        try { await context.resume(); } catch { /* playback falls back to silence for this sound */ }
      }
      apply();
    },
    get level() { return level; },
    get isRouted() { return Boolean(gain); },
    isElementRouted(audio) { return routed.has(audio); },
  };
}
