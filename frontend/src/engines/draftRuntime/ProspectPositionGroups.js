// BETA-09B3C / BETA-09B3E: position filter groups for the Big Board and other MDS workspaces.
//
// Prospects keep their recorded position (OT, OG, C, EDGE, DE, DL, DB, ...); nothing is reassigned
// and no prospect record is duplicated. A filter selects every recorded label that belongs to it:
//   * Offensive line (owner-approved designations): OT for tackles, OG for guards, C for centers.
//     IOL is the combined interior filter: guards, centers and prospects recorded as IOL/OL.
//   * Defensive front: EDGE, DE, DT and LB stay distinct categories. A prospect appears under EDGE
//     when he is recorded as EDGE (or ED), not because he is listed as DE or OLB; a DE or OLB with
//     evidence of an edge role carries EDGE as a secondary position instead.
//   * Evidence-based secondary positions (player.secondaryPositions or player.secondary_positions)
//     make the same record appear under the secondary filter too.
// Before BETA-09B3C the Big Board matched labels exactly, so IOL showed only prospects labeled
// "IOL" (not guards or centers) and no EDGE option existed.
export const POSITION_FILTER_GROUPS = Object.freeze({
  QB: Object.freeze(["QB"]),
  RB: Object.freeze(["RB", "HB", "FB"]),
  WR: Object.freeze(["WR"]),
  TE: Object.freeze(["TE"]),
  OT: Object.freeze(["OT", "T", "LT", "RT"]),
  IOL: Object.freeze(["IOL", "OL", "OG", "G", "LG", "RG", "C", "OC"]),
  OG: Object.freeze(["OG", "G", "LG", "RG"]),
  C: Object.freeze(["C", "OC"]),
  EDGE: Object.freeze(["EDGE", "ED"]),
  DE: Object.freeze(["DE"]),
  // Interior defensive line: DT plus generic DL and nose tackles (FIE: DL -> DT).
  DT: Object.freeze(["DT", "DL", "NT", "IDL", "DI"]),
  LB: Object.freeze(["LB", "ILB", "MLB", "OLB"]),
  CB: Object.freeze(["CB", "DB"]),
  S: Object.freeze(["S", "FS", "SS", "SAF", "DB"]),
  K: Object.freeze(["K", "PK"]),
  P: Object.freeze(["P"]),
  LS: Object.freeze(["LS"]),
});

// Order of the Big Board's position menu. Specialist options are shown only when the pool has them.
export const POSITION_FILTER_ORDER = Object.freeze(["QB", "RB", "WR", "TE", "OT", "IOL", "OG", "C", "EDGE", "DE", "DT", "LB", "CB", "S", "K", "P", "LS"]);
const SPECIALIST_FILTERS = new Set(["K", "P", "LS"]);
// Filters always offered even when the current pool has none left (the owner relies on them).
const ALWAYS_OFFERED = new Set(["QB", "RB", "WR", "TE", "OT", "IOL", "OG", "C", "EDGE", "DE", "DT", "LB", "CB", "S"]);

const normalize = (position) => String(position || "").trim().toUpperCase();

// Recorded secondary positions of a prospect (evidence-based; never a second record).
export function prospectSecondaryPositions(prospect) {
  const raw = prospect?.secondaryPositions ?? prospect?.secondary_positions ?? null;
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,/]/) : [];
  return [...new Set(list.map(normalize).filter(Boolean))];
}

const labelMatches = (position, filter) => {
  const group = POSITION_FILTER_GROUPS[filter];
  return group ? group.includes(position) : position === filter;
};

// prospectOrPosition: a prospect object (primary + secondary positions) or a position string.
export function prospectMatchesPositionFilter(prospectOrPosition, filterValue) {
  const filter = normalize(filterValue);
  if (!filter || filter === "ALL") return true;
  const isProspect = prospectOrPosition !== null && typeof prospectOrPosition === "object";
  const primary = normalize(isProspect ? prospectOrPosition.position : prospectOrPosition);
  if (labelMatches(primary, filter)) return true;
  return isProspect && prospectSecondaryPositions(prospectOrPosition).some((position) => labelMatches(position, filter));
}

// The canonical group a recorded label belongs to, for same-position comparisons.
export function prospectPositionGroup(prospectPosition) {
  const position = normalize(prospectPosition);
  if (["EDGE", "ED", "DE"].includes(position)) return "EDGE"; // FIE convention for comparisons: DE -> EDGE
  if (position === "DB") return "DB";
  if (POSITION_FILTER_GROUPS.OT.includes(position)) return "OT";
  if (POSITION_FILTER_GROUPS.IOL.includes(position)) return "IOL";
  return POSITION_FILTER_ORDER.find((group) => POSITION_FILTER_GROUPS[group].includes(position)) || position || null;
}

export function buildPositionFilterOptions(prospects = []) {
  const present = new Set();
  for (const prospect of prospects) {
    present.add(normalize(prospect?.position));
    prospectSecondaryPositions(prospect).forEach((position) => present.add(position));
  }
  return [
    { value: "ALL", label: "ALL" },
    ...POSITION_FILTER_ORDER
      .filter((group) => ALWAYS_OFFERED.has(group) || (SPECIALIST_FILTERS.has(group) && POSITION_FILTER_GROUPS[group].some((label) => present.has(label))))
      .map((group) => ({ value: group, label: group })),
  ];
}

// Expected count per filter over a pool (used by acceptance checks and diagnostics).
export function countByPositionFilter(prospects = []) {
  return Object.fromEntries(POSITION_FILTER_ORDER.map((filter) => [filter, prospects.filter((prospect) => prospectMatchesPositionFilter(prospect, filter)).length]));
}
