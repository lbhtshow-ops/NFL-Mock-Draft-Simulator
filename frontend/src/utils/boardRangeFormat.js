// BETA-07E: Big Board range display. Identical endpoints read as one value
// ("116", not "116–116"). Display only; rankings and projections are unchanged.
export function formatBoardRange(best, worst) {
  return String(best) === String(worst) ? String(best) : `${best}–${worst}`;
}
