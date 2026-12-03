/*
 * BETA-10: trade market pacing. Pure functions shared by the Draft Room and the
 * matched-seed simulation (scripts/runBeta10TradeCalibrationSimulation.mjs).
 *
 * Pacing decides how often trade activity surfaces. It never creates a trade, never
 * changes valuation, and never makes an offer acceptable: every trade still has to pass
 * the MDS Trade Intelligence Engine for both clubs.
 */

// Completed NFL draft-day trades per selection, by the round of the pick acquired,
// 2016-2025 (272 trades in P28_HISTORICAL_TRADE_EVIDENCE_V2; 32 selections per round).
// R1 5.1, R2 6.1, R3 4.8, R4 3.7, R5 3.6, R6 2.4, R7 1.5 trades per draft.
export const HISTORICAL_DRAFT_TRADE_RATE_BY_ROUND = Object.freeze({
  1: 0.159, 2: 0.191, 3: 0.15, 4: 0.116, 5: 0.113, 6: 0.075, 7: 0.047,
});

// FNV-1a: a stable value in [0, 1) for a key. The same draft and pick always give the
// same answer, so a resumed or replayed draft makes the same pacing decision.
export function stableUnitInterval(key) {
  let hash = 0x811c9dc5;
  const text = String(key);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 4294967296;
}

// A CPU club on the clock looks for a move only as often as clubs actually traded in
// that round. Without this, once team needs resolve, a qualifying package exists for
// most selections (52-100% of picks in rounds 1-3 in the simulation).
export function autonomousTradeWindowOpen({ sessionKey, pickId, round }) {
  const rate = HISTORICAL_DRAFT_TRADE_RATE_BY_ROUND[Number(round)] ?? HISTORICAL_DRAFT_TRADE_RATE_BY_ROUND[7];
  return stableUnitInterval(`${sessionKey}:${pickId}:cpu-trade-window`) < rate;
}

// ---- incoming offers to the user's front office -----------------------------------------------

export const TRADE_OFFER_PREFERENCES = Object.freeze(["show", "silent", "disabled"]);
export const TRADE_OFFER_PREFERENCE_LABELS = Object.freeze({
  show: "Show notifications",
  silent: "Silent offers",
  disabled: "Disable incoming offers",
});
export const isTradeOfferPreference = (value) => TRADE_OFFER_PREFERENCES.includes(value);
export function defaultTradeOfferPreference(draftMode) {
  if (draftMode === "express") return "silent";
  if (draftMode === "auto") return "disabled";
  return "show";
}

// Product pacing choices, validated with the simulation (not external evidence):
// - a rejected club does not come back with a reshuffled package for 8 selections;
// - popups are at least 3 selections apart;
// - a club's offer for the same pick of yours is announced once; package tweaks only
//   update the Trade Center listing.
export const OFFER_REJECTION_COOLDOWN_PICKS = 8;
export const OFFER_ANNOUNCEMENT_MIN_GAP_PICKS = 3;

// The pick of yours that an offer is built around: the best current-year pick you would send
// (or, when the club moves up, the pick it wants). Offers from one club for the same pick are
// one negotiation, whatever the surrounding package.
export function incomingOfferFamily(offer) {
  return `${offer?.fromTeam?.id ?? offer?.partnerId ?? "?"}:${offer?.anchorAssetId ?? "?"}`;
}

// An offer stays available until the first current-year pick in it is used.
export function incomingOfferExpiryPick(assets = []) {
  const numbers = assets
    .filter((asset) => !asset?.isFuturePick && Number.isInteger(asset?.draft_pick?.pick_number))
    .map((asset) => asset.draft_pick.pick_number);
  return numbers.length ? Math.min(...numbers) : null;
}

export function filterSuppressedOffers(offers, rejectedFamilies, currentPickNumber) {
  if (!rejectedFamilies?.size) return offers;
  return offers.filter((offer) => {
    const rejectedAt = rejectedFamilies.get(incomingOfferFamily(offer));
    return rejectedAt === undefined || !Number.isFinite(currentPickNumber) || currentPickNumber - rejectedAt >= OFFER_REJECTION_COOLDOWN_PICKS;
  });
}

// Chooses at most one offer to announce. `announcedFamilies` holds families already
// announced this session; `lastAnnouncementPick` is the selection number of the last popup.
export function selectOfferAnnouncement({ offers, announcedFamilies, dismissedIds, currentPickNumber, lastAnnouncementPick }) {
  const candidates = offers.filter((offer) => !announcedFamilies.has(incomingOfferFamily(offer)) && !dismissedIds?.has?.(offer.id));
  if (!candidates.length) return { offer: null, additional: 0, waiting: 0 };
  const spacingOk = !Number.isFinite(lastAnnouncementPick) || !Number.isFinite(currentPickNumber) || currentPickNumber - lastAnnouncementPick >= OFFER_ANNOUNCEMENT_MIN_GAP_PICKS;
  if (!spacingOk) return { offer: null, additional: 0, waiting: candidates.length };
  return { offer: candidates[0], additional: candidates.length - 1, waiting: 0 };
}
