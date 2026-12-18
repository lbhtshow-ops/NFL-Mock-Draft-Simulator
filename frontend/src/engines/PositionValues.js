export const positionValues = {
  QB: 1.35,
  OT: 1.18,
  DE: 1.18,
  WR: 1.12,
  CB: 1.12,
  DT: 1.05,
  IOL: 1.0,
  TE: 0.92,
  S: 0.88,
  LB: 0.85,
  RB: 0.78,
  // BETA-11: specialists previously had no entry and defaulted to 1.0 (valued like a guard),
  // which let kickers and punters outrank every TE, S, LB and RB from round 5 on. Roughly 2-4
  // specialists are drafted per year (2016-2025), almost all on day 3, so their positional
  // value sits well below every non-specialist position. They remain draftable.
  K: 0.6,
  P: 0.58,
  LS: 0.5,
};

// Position aliases resolve to one canonical value so EDGE and DE (and OL/IOL/OG/C,
// DL/DT) are valued consistently.
const POSITION_VALUE_ALIASES = { EDGE: "DE", OLB: "DE", DL: "DT", IDL: "DT", NT: "DT", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL", OC: "IOL", T: "OT", FS: "S", SS: "S", DB: "CB", ILB: "LB", MLB: "LB", HB: "RB", PK: "K" };

export const getPositionValue = (position) => {
  const key = String(position || "").trim().toUpperCase();
  return positionValues[key] || positionValues[POSITION_VALUE_ALIASES[key]] || 1;
};
// Position premiums reflect the value of a starter at each position (a starting QB most of all).
// Lower-ranked prospects are mostly depth and developmental players, and NFL clubs draft those far
// more evenly: 2011-2025 averaged about 1.5 QBs per round from round 4 on, against 3.5-4.5 RBs and
// 6 CBs. So the premium (or discount) applies in full to prospects ranked in the top 64 of the
// board and narrows toward neutral below that, to 30% at rank 224 and beyond. A highly ranked
// prospect keeps his full premium whenever he is picked. Without a board rank, the pick's round
// stands in. Specialists keep their value.
const FULL_PREMIUM_RANK = 64;
const FLOOR_PREMIUM_RANK = 224;
const FLOOR_PREMIUM_SHARE = 0.3;
const ROUND_STAND_IN_RANK = { 1: 16, 2: 48, 3: 80, 4: 120, 5: 155, 6: 190, 7: 230 };
const SPECIALISTS = new Set(["K", "P", "LS", "PK"]);

export const getPremiumShare = (boardRank) => {
  if (!Number.isFinite(boardRank) || boardRank <= FULL_PREMIUM_RANK) return 1;
  if (boardRank >= FLOOR_PREMIUM_RANK) return FLOOR_PREMIUM_SHARE;
  return 1 - (1 - FLOOR_PREMIUM_SHARE) * ((boardRank - FULL_PREMIUM_RANK) / (FLOOR_PREMIUM_RANK - FULL_PREMIUM_RANK));
};

export const getStandingPositionValue = (position, { boardRank = null, round = null } = {}) => {
  const base = getPositionValue(position);
  const key = String(position || "").trim().toUpperCase();
  if (SPECIALISTS.has(key)) return base;
  const rank = Number.isFinite(boardRank) ? boardRank : ROUND_STAND_IN_RANK[Number(round)];
  return Math.round((1 + (base - 1) * getPremiumShare(rank)) * 1000) / 1000;
};
