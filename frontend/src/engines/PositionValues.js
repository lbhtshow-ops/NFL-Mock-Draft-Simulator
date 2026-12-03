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