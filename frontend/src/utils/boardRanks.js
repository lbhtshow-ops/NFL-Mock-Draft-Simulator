import { compareByMarketBoard } from "../data/footballIntelligence/market/CompositeBigBoard.js";
import { getRegisteredMarketInventorySize, getMarketOrdinal } from "../data/footballIntelligence/market/MarketOrdering.js";

// Board rank = the prospect's market ordinal in the full governed inventory (shared
// with the CPU decision path; see MarketOrdering.js). Filtering, non-draftable
// prospects and previous selections do not move anyone up. If no inventory has been
// registered yet, rank the class we can see (available + drafted) the same way.
export function buildBoardRankMap(availablePlayers = [], picks = []) {
  const pool = new Map();
  availablePlayers.forEach((player) => {
    if (player?.id != null) pool.set(String(player.id), player);
  });
  picks.forEach((pick) => {
    if (pick?.player?.id != null && !pool.has(String(pick.player.id))) pool.set(String(pick.player.id), pick.player);
  });
  if (getRegisteredMarketInventorySize() > 0) {
    return new Map([...pool.values()].map((player) => [String(player.id), getMarketOrdinal(player)])
      .filter(([, ordinal]) => Number.isFinite(ordinal)));
  }
  return new Map([...pool.values()].sort(compareByMarketBoard).map((player, index) => [String(player.id), index + 1]));
}
