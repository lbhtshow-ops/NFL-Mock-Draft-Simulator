// Shared, deterministic market ordering for the Big Board and the CPU decision path.
//
// Terms (kept distinct on purpose):
//   - source ranks:      per-publisher ranks (CompositeBigBoard sourceRanks)
//   - composite rank:    median of source ranks (CompositeBigBoard compositeRank)
//   - market ordinal:    1..N position of a prospect in the FULL governed inventory,
//                        ordered by compareByMarketBoard (corroborated composite,
//                        then single-source, then legacy-only), ties broken by stable id.
//                        This is the market valuation input for CPU decisions and the
//                        "Board Rank" shown to users.
//   - displayed position: the row index in whatever filtered list the UI is showing.
//   - team decision rank: a team's own ordering after fit/need/reach (DraftBoardEngine).
//
// The ordinal is computed once from the full inventory (draftable and non-draftable,
// available and drafted), so filtering or previous selections never move a
// prospect up the market.
import { compareByMarketBoard } from "./CompositeBigBoard.js";

const stableKey = (player) => String(player?.application_prospect_ref || player?.id || player?.name || "");

export function buildMarketOrdering(players = []) {
  const unique = new Map();
  for (const player of players) {
    if (player?.id != null && !unique.has(String(player.id))) unique.set(String(player.id), player);
  }
  const ordered = [...unique.values()].sort(
    (left, right) => compareByMarketBoard(left, right) || stableKey(left).localeCompare(stableKey(right))
  );
  return new Map(ordered.map((player, index) => [String(player.id), index + 1]));
}

// The inventory registered by the page that loaded it (Draft room / Results).
let registeredOrdering = null;
let registeredSize = 0;

export function registerMarketInventory(players = []) {
  registeredOrdering = buildMarketOrdering(players);
  registeredSize = registeredOrdering.size;
  return registeredOrdering;
}

export function getRegisteredMarketInventorySize() {
  return registeredSize;
}

// Market ordinal for one prospect. Uses the registered full-inventory ordering; if a
// prospect is not in it (or nothing was registered), falls back to its position in
// `fallbackPool` ordered the same way, so callers always get a deterministic value.
export function getMarketOrdinal(player, fallbackPool = null) {
  const key = player?.id != null ? String(player.id) : null;
  if (key && registeredOrdering?.has(key)) return registeredOrdering.get(key);
  if (Array.isArray(fallbackPool) && fallbackPool.length) {
    const local = buildMarketOrdering(fallbackPool);
    if (key && local.has(key)) return local.get(key);
  }
  return Number.POSITIVE_INFINITY;
}

export function compareByMarketOrdinal(left, right) {
  return getMarketOrdinal(left) - getMarketOrdinal(right)
    || compareByMarketBoard(left, right)
    || stableKey(left).localeCompare(stableKey(right));
}

export default { buildMarketOrdering, registerMarketInventory, getMarketOrdinal, compareByMarketOrdinal };
