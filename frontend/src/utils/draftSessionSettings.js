// BETA-08: restore a saved draft's simulation mode and speed when it is reopened.
//
// mock_drafts has no draft-mode column (the bootstrap request's draft_mode is echoed
// in the create response only), and no migration is authorized. The mode and speed
// chosen at creation are therefore remembered in this browser, keyed by draft id,
// and restored on reopen. Drafts reopened on another device or browser fall back to
// Standard until a server-side column is added (see the BETA-08 checkpoint).
// Only the mode, speed and incoming trade-offer preference are stored: no account,
// token or draft data.
import { defaultTradeOfferPreference, isTradeOfferPreference } from "../engines/tradeIntelligence/MDSTradeMarketPacing.js";
import { STANDARD_SPEED_DELAYS, normalizeStandardDelay } from "./draftSpeed.js";

export const DRAFT_MODES = Object.freeze(["broadcast", "standard", "express", "auto"]);
const BROADCAST_DELAYS = [8000, 4000, 2000];
const STANDARD_DELAYS = Object.values(STANDARD_SPEED_DELAYS);
const KEY = (draftId) => `lbht:draft-settings:v1:${draftId}`;

function storage(target) {
  if (target) return target;
  try { return globalThis.localStorage || null; } catch { return null; }
}

export const isDraftMode = (value) => DRAFT_MODES.includes(value);

export function isValidDelay(mode, delay) {
  const value = Number(delay);
  return mode === "broadcast" ? BROADCAST_DELAYS.includes(value) : STANDARD_DELAYS.includes(normalizeStandardDelay(value));
}

export function readDraftSettings(draftId, target) {
  const store = storage(target);
  if (!store || draftId === undefined || draftId === null || draftId === "") return null;
  try {
    const value = JSON.parse(store.getItem(KEY(draftId)) || "null");
    if (!value || typeof value !== "object" || !isDraftMode(value.draftMode)) return null;
    return {
      draftMode: value.draftMode,
      autoPickDelay: isValidDelay(value.draftMode, value.autoPickDelay) ? (value.draftMode === "broadcast" ? Number(value.autoPickDelay) : normalizeStandardDelay(value.autoPickDelay)) : null,
      // BETA-10: records written before the preference existed use the mode default.
      tradeOffers: resolveTradeOfferPreference(value.draftMode, value.tradeOffers),
    };
  } catch {
    return null;
  }
}

// BETA-10: incoming trade-offer preference. Auto has no Draft Room, so it never receives
// interactive offers whatever is requested.
export function resolveTradeOfferPreference(draftMode, requested) {
  if (draftMode === "auto") return "disabled";
  return isTradeOfferPreference(requested) ? requested : defaultTradeOfferPreference(draftMode);
}

export function writeDraftSettings(draftId, { draftMode, autoPickDelay, tradeOffers }, target) {
  const store = storage(target);
  if (!store || draftId === undefined || draftId === null || draftId === "" || !isDraftMode(draftMode)) return false;
  try {
    store.setItem(KEY(draftId), JSON.stringify({ draftMode, autoPickDelay: isValidDelay(draftMode, autoPickDelay) ? Number(autoPickDelay) : null, tradeOffers: resolveTradeOfferPreference(draftMode, tradeOffers) }));
    return true;
  } catch {
    return false;
  }
}

// The saved record wins: it is written on first entry and updated when the speed
// changes, while a browser reload replays the creation-time navigation state (which
// would otherwise reset the speed). Navigation state is used for a draft that has no
// record yet (just created). "unknown" means neither exists (e.g. a draft created
// before BETA-08 or on another device); such drafts open in Standard and their mode
// is not recorded as a guess.
export function resolveDraftSettings(draftId, navigationState, target) {
  const saved = readDraftSettings(draftId, target);
  if (saved) return { ...saved, source: "saved" };
  const requestedMode = navigationState?.draftMode;
  if (isDraftMode(requestedMode)) {
    const delay = Number(navigationState?.autoPickDelay);
    return { draftMode: requestedMode, autoPickDelay: isValidDelay(requestedMode, delay) ? delay : null, tradeOffers: resolveTradeOfferPreference(requestedMode, navigationState?.tradeOffers), source: "navigation" };
  }
  return { draftMode: "standard", autoPickDelay: null, tradeOffers: resolveTradeOfferPreference("standard"), source: "unknown" };
}
