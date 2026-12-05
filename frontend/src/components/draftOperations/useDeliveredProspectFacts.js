// BETA-13: React binding for server-side prospect fact delivery (one shared client per session).
// Active when the bundle carries no CFBD facts (the public release ships a withheld stub), or when a local
// verification build sets VITE_LBHT_FORCE_FACT_DELIVERY=true.
import { useEffect, useState } from "react";
import { lbhtApi } from "../../auth/lbhtApi.js";
import { createProspectFactDelivery, FACT_DELIVERY_STATUS } from "../../data/sportsIntelligence/prospect/ProspectFactDelivery.js";
import { BUNDLED_PROSPECT_FACTS_AVAILABLE } from "../../data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js";

// Development builds only: the Prospect Intelligence preview may route delivery to the local verification backend.
const devGet = (path) => (import.meta.env?.DEV && typeof globalThis.__LBHT_DEV_FACT_GET__ === "function" ? globalThis.__LBHT_DEV_FACT_GET__(path) : null);
export const prospectFactDelivery = createProspectFactDelivery({ get: (path) => devGet(path) || lbhtApi.get(path) });
export const FACT_DELIVERY_ENABLED = !BUNDLED_PROSPECT_FACTS_AVAILABLE || import.meta.env?.VITE_LBHT_FORCE_FACT_DELIVERY === "true";

export function useDeliveredProspectFacts(applicationProspectRef) {
  const enabled = FACT_DELIVERY_ENABLED && Boolean(applicationProspectRef);
  const initial = () => (enabled ? prospectFactDelivery.peek(applicationProspectRef) || { status: FACT_DELIVERY_STATUS.LOADING } : null);
  const [state, setState] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) { setState(null); return undefined; }
    let live = true;
    setState(prospectFactDelivery.peek(applicationProspectRef) || { status: FACT_DELIVERY_STATUS.LOADING });
    (attempt ? prospectFactDelivery.retry(applicationProspectRef) : prospectFactDelivery.load(applicationProspectRef)).then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, [applicationProspectRef, enabled, attempt]);
  return state ? { ...state, retry: () => setAttempt((value) => value + 1) } : null;
}
