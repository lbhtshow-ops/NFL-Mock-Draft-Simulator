// P28 Gate A — compact, browser-safe market board projection.
//
// FIE permitted-sources change (2026-12-17): the site ships only LBHT's own derived values per
// prospect (combined rank = median across the public boards LBHT tracks, best and worst rank, and
// the number of independent analyst groups). The source boards themselves are held privately and
// are never shipped. Regenerate with scripts/fie/deriveMarketComposite.mjs.
import derived from "./derived-market-composite.json" with { type: "json" };

// Kept for the board header ("N ranked inputs · newest <date>"). Carries no lists or ranks.
export const P28_MARKET_BOARD_SOURCES = Object.freeze(
  Array.from({ length: Number(derived.boardCount) || 0 }, (_, index) => Object.freeze({
    id: `derived-board-${index + 1}`,
    publishedAt: derived.newestBoardPublishedAt,
  })),
);

const normalizeName = value => String(value || "")
  .normalize("NFKD")
  .replace(/[’‘]/g, "'")
  .replace(/[^a-zA-Z0-9]+/g, " ")
  .trim()
  .toLowerCase();
const normalizePosition = value => {
  const position = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (["DL", "DL1T", "DL3T"].includes(position)) return "DT";
  if (["DE"].includes(position)) return "EDGE";
  if (["OG", "OC", "OL"].includes(position)) return "IOL";
  return position;
};
const entries = derived.entries || {};

export function resolveCompositeMarketProfile(player) {
  const name = player?.name || player?.displayName;
  const nameKey = normalizeName(name);
  const positionKey = normalizePosition(player?.position);
  const entry = entries[`${nameKey}|${positionKey}`] || entries[nameKey] || null;
  if (!entry) {
    const legacyRank = Number(player?.rank || player?.rankings?.overall);
    return Object.freeze({
      status: "LEGACY_INVENTORY_ONLY",
      compositeRank: null,
      marketRange: null,
      sourceRanks: Object.freeze([]),
      independentGroupCount: 0,
      legacyRank: Number.isFinite(legacyRank) ? legacyRank : null,
      stockMovement: "UNAVAILABLE",
      eligibilityStatus: player?.eligibilityStatus || player?.draftEligibility || "NOT_ESTABLISHED_BY_MARKET_SOURCE",
    });
  }

  const [compositeRank, best, worst, independentGroupCount] = entry;
  return Object.freeze({
    status: independentGroupCount >= 2 ? "CORROBORATED_MARKET_COMPOSITE" : "SINGLE_SOURCE_MARKET_SIGNAL",
    compositeRank,
    marketRange: Object.freeze({ best, worst, spread: worst - best }),
    sourceRanks: Object.freeze([]),
    independentGroupCount,
    legacyRank: Number.isFinite(Number(player?.rank)) ? Number(player.rank) : null,
    stockMovement: "UNAVAILABLE",
    eligibilityStatus: player?.eligibilityStatus || player?.draftEligibility || "NOT_ESTABLISHED_BY_MARKET_SOURCE",
  });
}

export function compareByMarketBoard(left, right) {
  const a = resolveCompositeMarketProfile(left);
  const b = resolveCompositeMarketProfile(right);
  const order = { CORROBORATED_MARKET_COMPOSITE: 0, SINGLE_SOURCE_MARKET_SIGNAL: 1, LEGACY_INVENTORY_ONLY: 2 };
  return (order[a.status] - order[b.status])
    || ((a.compositeRank ?? a.legacyRank ?? 9999) - (b.compositeRank ?? b.legacyRank ?? 9999));
}

export function marketRankLabel(profile) {
  if (profile?.status === "CORROBORATED_MARKET_COMPOSITE") return String(profile.compositeRank).replace(".5", "½");
  if (profile?.status === "SINGLE_SOURCE_MARKET_SIGNAL") return `S${profile.compositeRank}`;
  return profile?.legacyRank ? `L${profile.legacyRank}` : "—";
}
