// BETA-13 server-side delivery client: per-prospect FIE statistical facts from the authenticated API.
// * One request per prospect at a time (in-flight requests are shared), results cached for the session.
// * Explicit states: LOADING, AVAILABLE, UNAVAILABLE (no record), LIMITED (extraction guard), FAILED.
// * Failures are cached briefly so a broken network is not hammered; LIMITED honors Retry-After.
// The provider is never contacted from the browser: the backend serves previously acquired records only.

export const FACT_DELIVERY_STATUS = Object.freeze({ LOADING: "LOADING", AVAILABLE: "AVAILABLE", UNAVAILABLE: "UNAVAILABLE", LIMITED: "LIMITED", FAILED: "FAILED" });
const REF = /^app-prospect:[0-9]{4}:[a-z0-9-]+(?::[a-z0-9-]+)?$/;
const AVAILABLE_TTL_MS = 30 * 60 * 1000;
const UNAVAILABLE_TTL_MS = 10 * 60 * 1000;
const FAILED_TTL_MS = 30 * 1000;

export function createProspectFactDelivery({ get, now = () => Date.now() } = {}) {
  if (typeof get !== "function") throw new Error("An authenticated GET function is required");
  const cache = new Map();
  const inflight = new Map();
  const listeners = new Set();
  const notify = (ref) => listeners.forEach((listener) => listener(ref));

  function peek(ref) {
    const entry = cache.get(ref);
    if (!entry) return null;
    if (now() >= entry.expiresAt) { cache.delete(ref); return null; }
    return entry.state;
  }

  function store(ref, state, ttl) {
    cache.set(ref, { state, expiresAt: now() + ttl });
    notify(ref);
    return state;
  }

  function load(ref) {
    if (!REF.test(String(ref || ""))) return Promise.resolve({ status: FACT_DELIVERY_STATUS.UNAVAILABLE, record: null, reason: "INVALID_REFERENCE" });
    const cached = peek(ref);
    if (cached) return Promise.resolve(cached);
    if (inflight.has(ref)) return inflight.get(ref);
    const request = Promise.resolve()
      .then(() => get(`/prospect-intelligence/facts/${ref}`))
      .then((response) => {
        const body = response?.data || {};
        if (body.status === "AVAILABLE" && body.record?.applicationProspectRef === ref) {
          return store(ref, { status: FACT_DELIVERY_STATUS.AVAILABLE, record: body.record, freshness: body.freshness || null, attribution: body.attribution || null }, AVAILABLE_TTL_MS);
        }
        return store(ref, { status: FACT_DELIVERY_STATUS.UNAVAILABLE, record: null }, UNAVAILABLE_TTL_MS);
      })
      .catch((error) => {
        const status = error?.response?.status;
        if (status === 429) {
          const retry = Number(error?.response?.headers?.["retry-after"]) || 60;
          return store(ref, { status: FACT_DELIVERY_STATUS.LIMITED, record: null, reason: error?.response?.data?.detail || "RATE_LIMITED" }, Math.min(retry, 3600) * 1000);
        }
        return store(ref, { status: FACT_DELIVERY_STATUS.FAILED, record: null, reason: status ? `HTTP_${status}` : "NETWORK" }, FAILED_TTL_MS);
      })
      .finally(() => inflight.delete(ref));
    inflight.set(ref, request);
    return request;
  }

  return Object.freeze({
    load,
    peek,
    retry(ref) { cache.delete(ref); return load(ref); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    stats: () => ({ cached: cache.size, inflight: inflight.size }),
  });
}
