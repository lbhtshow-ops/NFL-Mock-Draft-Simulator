// One-tap sign-in from LBHT Members (same hand-off Pick'em uses).
// Members opens the simulator as https://draft.lbhtshow.com/#lbht_handoff=<one-time code>.
// index.html takes the code out of the address bar before anything else runs and leaves it in
// window.__lbhtHandoff. Here it is traded, once, for the simulator's own sign-in.
// If Members could not make a code it sends #lbht_signin=classic instead: the simulator then points
// the member at its own sign-in form, so nobody is sent round in a loop.

export const LBHT_MEMBERS_CONTINUE_URL = "https://members.lbhtshow.com/to/draft";
export const LBHT_MEMBERS_SIGN_UP_URL = `${LBHT_MEMBERS_CONTINUE_URL}?signup=1`;
export const HANDOFF_TIMEOUT_MS = 5000;

const browserWindow = () => (typeof window === "undefined" ? null : window);

export function hasLBHTHandoff(target = browserWindow()) {
  return typeof target?.__lbhtHandoff === "string" && target.__lbhtHandoff !== "";
}

export function needsClassicSignIn(target = browserWindow()) {
  return target?.__lbhtClassicSignIn === true;
}

// Returns true when the member is now signed in. Never throws, and never waits past the timeout.
// A failed trade leaves any sign-in already on this device as it was.
export async function consumeLBHTHandoff(auth, { target = browserWindow(), timeoutMs = HANDOFF_TIMEOUT_MS } = {}) {
  if (!hasLBHTHandoff(target)) return false;
  const code = target.__lbhtHandoff;
  target.__lbhtHandoff = undefined;

  let timer;
  let signedIn = false;
  try {
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), timeoutMs); });
    await Promise.race([auth.signInWithHandoff(code), timeout]);
    signedIn = true;
  } catch {
    signedIn = false;
  } finally {
    clearTimeout(timer);
  }

  if (!signedIn) target.__lbhtClassicSignIn = true;
  return signedIn;
}
