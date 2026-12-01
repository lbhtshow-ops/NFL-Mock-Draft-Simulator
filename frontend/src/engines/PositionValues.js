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
};

// Position aliases resolve to one canonical value so EDGE and DE (and OL/IOL/OG/C,
// DL/DT) are valued consistently.
const POSITION_VALUE_ALIASES = { EDGE: "DE", OLB: "DE", DL: "DT", IDL: "DT", NT: "DT", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL", OC: "IOL", T: "OT", FS: "S", SS: "S", DB: "CB", ILB: "LB", MLB: "LB", HB: "RB" };

export const getPositionValue = (position) => {
  const key = String(position || "").trim().toUpperCase();
  return positionValues[key] || positionValues[POSITION_VALUE_ALIASES[key]] || 1;
};