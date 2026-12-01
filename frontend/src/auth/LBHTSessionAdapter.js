const REFRESH_MARGIN_SECONDS = 60;

export function createLBHTSessionAdapter(supabase, {
  now = () => Date.now(),
} = {}) {
  if (
    typeof supabase?.auth?.getSession !== "function" ||
    typeof supabase?.auth?.refreshSession !== "function" ||
    typeof supabase?.auth?.onAuthStateChange !== "function"
  ) {
    throw new Error("LBHT authentication client required");
  }

  async function readSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data?.session ?? null;
  }

  async function getAccessToken() {
    let session = await readSession();

    if (!session?.user?.id || !session?.access_token) {
      throw new Error("LBHT member authentication required");
    }

    const expiresAt = Number(session.expires_at);
    const currentTime = Math.floor(now() / 1000);

    if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
      throw new Error("LBHT session expiration unavailable");
    }

    if (expiresAt <= currentTime + REFRESH_MARGIN_SECONDS) {
      const { data, error } = await supabase.auth.refreshSession();

      if (error) throw error;

      session = data?.session;

      const refreshedExpiry = Number(session?.expires_at);

      if (
        !session?.user?.id ||
        !session?.access_token ||
        !Number.isFinite(refreshedExpiry) ||
        refreshedExpiry <= currentTime + REFRESH_MARGIN_SECONDS
      ) {
        throw new Error("LBHT session refresh failed");
      }
    }

    return session.access_token;
  }

  return Object.freeze({
    getSession: readSession,
    getAccessToken,

    subscribe(callback) {
      if (typeof callback !== "function") {
        throw new Error("Session callback required");
      }

      const { data } = supabase.auth.onAuthStateChange(
        (event, session) => callback(event, session)
      );

      return () => data?.subscription?.unsubscribe();
    },
  });
}