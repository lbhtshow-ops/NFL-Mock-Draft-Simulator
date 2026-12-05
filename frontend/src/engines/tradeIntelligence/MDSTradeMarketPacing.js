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

// ---- incoming offer negotiation stance (BETA-11) -----------------------------------------------
// BETA-10 chose each club's package by the smallest value difference, so every proposal was the
// most even one available: 933 of 935 simulated offers were Fair and none favoured the CPU. A club
// proposes what it wants, within what it would accept:
// its negotiating stance is spread across the interquartile range of the value edge in completed
// NFL draft trades (2011-2025, 384 trades on this chart: the club moving down received between
// -6.3% and +5.5%, median about 0), never below the edge the club itself requires (its policy
// threshold: historical median for the pick range, willingness, aggression, protection).
// - Moving down, the requirement often binds, so proposals are Fair or favour the CPU.
// - Moving up, the requirement is the most it would overpay, so proposals span all bands.
// Prospect urgency is not added to the opening: in simulation it was nearly constant (4-5 points
// for most offers) and only shifted every proposal toward the user. It still ranks urgent clubs
// first among the proposals shown (incomingOfferNegotiationScore).
// The stance is stable per club and pick, so a replayed draft makes the same proposals.
// Acceptance (acceptedByCpu) and the bilateral market safeguard are unchanged.
export const HISTORICAL_TRADE_EDGE_INTERQUARTILE = Object.freeze({ p25: -6.3, p75: 5.5 });
export function incomingOfferTargetEdge({ evaluation, partnerKey, anchorKey }) {
  // The club's real floor is the stricter of its policy threshold and its strategic-capital
  // requirement; a target below that floor cannot be met by any acceptable package.
  // A CPU-initiated proposal must also fall in the engine's initiation range: a trade-up gives
  // at least equal value (edge <= 0); a trade-down by a club not inclined to move down asks >= 5%.
  const range = evaluation?.leverageAssessment?.cpuInitiationEdgeRange || {};
  const floors = [evaluation?.leverageAssessment?.requiredCpuEdgePercent, evaluation?.strategicCapitalAssessment?.adjustedRequiredEdge, range.min]
    .filter((value) => value !== null && value !== undefined).map(Number).filter(Number.isFinite);
  const floor = floors.length ? Math.max(...floors) : 0;
  const ceiling = range.max === null || range.max === undefined || !Number.isFinite(Number(range.max)) ? Infinity : Number(range.max);
  const stance = stableUnitInterval(`${partnerKey}:${anchorKey}:offer-stance`);
  const { p25, p75 } = HISTORICAL_TRADE_EDGE_INTERQUARTILE;
  const opening = p25 + (p75 - p25) * stance;
  return Math.min(Math.max(floor, opening), Math.max(floor, ceiling));
}

// Which package (and direction) a club proposes: nearest its own target, adjusted for package size,
// its historical trade direction and leadership tendencies. Prospect urgency is deliberately not
// part of this choice: it exists only for trade-ups, was 4-5 points for nearly every club, and so
// made almost every club propose a trade-up. A CPU trade-up must give at least equal value (engine
// safeguard), so CPU-favourable proposals come from clubs offering to move down.
export function incomingOfferPackageScore({ evaluation, partnerKey, anchorKey, assetCount = 2, priorDirection = 0, leadershipScoreAdjustment = 0 }) {
  const edge = Number(evaluation?.marketAssessment?.cpuEdgePercent);
  const target = incomingOfferTargetEdge({ evaluation, partnerKey, anchorKey });
  const direction = evaluation?.cpuMovesUp ? 1 : -1;
  const gap = Number.isFinite(edge) ? Math.abs(edge - target) : 100;
  return gap
    + (assetCount - 2) * 0.5
    - direction * Number(priorDirection || 0) * 2
    + Number(leadershipScoreAdjustment || 0);
}

// Order of the clubs' proposals: the package score, where only a miss of more than 2.5 points
// from the club's own target counts in full. Prospect urgency is not used for ordering either:
// it is reported only for trade-ups, so it ranked every trade-up ahead of every trade-down.
export function incomingOfferNegotiationScore(input) {
  const packageScore = incomingOfferPackageScore(input);
  const edge = Number(input?.evaluation?.marketAssessment?.cpuEdgePercent);
  const gap = Number.isFinite(edge) ? Math.abs(edge - incomingOfferTargetEdge(input)) : 100;
  return packageScore - gap + Math.min(gap, 2.5) + gap * 0.05;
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

// BETA-11: the cooldown applies to the club, not only the club-and-pick family. Since clubs can
// now propose in either direction, a declined club could otherwise come straight back with a
// proposal for the user's other pick.
const offerClub = (family) => String(family).split(":")[0];
export function filterSuppressedOffers(offers, rejectedFamilies, currentPickNumber) {
  if (!rejectedFamilies?.size) return offers;
  const lastRejectionByClub = new Map();
  for (const [family, pick] of rejectedFamilies) {
    const club = offerClub(family);
    if (!lastRejectionByClub.has(club) || pick > lastRejectionByClub.get(club)) lastRejectionByClub.set(club, pick);
  }
  return offers.filter((offer) => {
    const rejectedAt = lastRejectionByClub.get(offerClub(incomingOfferFamily(offer)));
    return rejectedAt === undefined || !Number.isFinite(currentPickNumber) || currentPickNumber - rejectedAt >= OFFER_REJECTION_COOLDOWN_PICKS;
  });
}

// Chooses at most one offer to announce. `announcedFamilies` holds families already
// announced this session; `lastAnnouncementPick` is the selection number of the last popup.
// BETA-12: context-sensitive spacing. Express is chosen for speed, so its popups (each pauses the
// draft) are twice as far apart; offers are still listed in the Trade Center at once, so no trade
// is restricted, only the interruption. The gap is per draft session, so a user controlling
// several clubs is never interrupted more often than a single-club user.
export const OFFER_ANNOUNCEMENT_MIN_GAP_BY_MODE = Object.freeze({ standard: OFFER_ANNOUNCEMENT_MIN_GAP_PICKS, express: OFFER_ANNOUNCEMENT_MIN_GAP_PICKS * 2 });
export function offerAnnouncementMinGap(draftMode) {
  return OFFER_ANNOUNCEMENT_MIN_GAP_BY_MODE[String(draftMode || "").toLowerCase()] ?? OFFER_ANNOUNCEMENT_MIN_GAP_PICKS;
}

export function selectOfferAnnouncement({ offers, announcedFamilies, dismissedIds, currentPickNumber, lastAnnouncementPick, minGapPicks = OFFER_ANNOUNCEMENT_MIN_GAP_PICKS }) {
  const candidates = offers.filter((offer) => !announcedFamilies.has(incomingOfferFamily(offer)) && !dismissedIds?.has?.(offer.id));
  if (!candidates.length) return { offer: null, additional: 0, waiting: 0 };
  const spacingOk = !Number.isFinite(lastAnnouncementPick) || !Number.isFinite(currentPickNumber) || currentPickNumber - lastAnnouncementPick >= minGapPicks;
  if (!spacingOk) return { offer: null, additional: 0, waiting: candidates.length };
  return { offer: candidates[0], additional: candidates.length - 1, waiting: 0 };
}
