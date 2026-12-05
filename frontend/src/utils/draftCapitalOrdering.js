// BETA-13 Package C — shared chronological ordering and labels for draft capital.
//
// One rule everywhere (War Room, Trade Center, Draft Recap, capital views):
//   1. draft year  2. round  3. selection position within the round
//   4. overall selection number where established  5. deterministic fallback
//      (compensatory last, then original club id, then a stable id).
//
// Positions are never invented:
// - ESTABLISHED: the session's own pick rows fix the overall number (and so the slot in the round).
// - PROJECTED: a current-year pick in a round this session does not simulate. Its slot within the
//   round follows the session's own round-1 original-club order (the same rule the backend uses
//   for rounds 2-7). No overall number is shown because compensatory picks are unresolved.
// - TBD: future years, compensatory picks without a session row, or an original club that is not
//   in the session's round-1 order.

const num = (value) => (value === null || value === undefined || value === "" ? null : Number.isFinite(Number(value)) ? Number(value) : null);

export function pickYear(pick, draftYear) {
  return num(pick?.draft_pick?.year) ?? num(pick?.draft_year) ?? (pick?.isFuturePick ? (num(draftYear) ?? 0) + 1 : num(draftYear));
}
export function pickRound(pick) {
  return num(pick?.draft_pick?.round) ?? num(pick?.round);
}
export function pickOriginalTeamId(pick) {
  const legacyVirtual = typeof pick?.id === "string" ? pick.id.match(/^(?:future|current-generated)-(\d+)-\d+$/) : null;
  // Session-level ownership first: a session pick's draft_pick row is the shared base row, whose
  // original club can differ from the session's projected order (projected_draft_order.py).
  return pick?.originalTeamId ?? pick?.original_team_id ?? pick?.original_team?.id ?? pick?.originalTeam?.id ?? pick?.draft_pick?.original_team_id ?? pick?.draft_pick?.team_id ?? pick?.draft_pick?.team?.id ?? (legacyVirtual ? Number(legacyVirtual[1]) : null);
}
export function pickCurrentTeamId(pick) {
  return pick?.currentTeamId ?? pick?.team?.id ?? pick?.team_id ?? pick?.draft_pick?.current_team_id ?? null;
}

// Built once per render from the session's own pick rows (all clubs, current draft year).
export function buildDraftCapitalIndex(sessionPicks = [], draftYear) {
  const numbersByRound = new Map();
  const roundOneOrder = [];
  for (const pick of sessionPicks) {
    const round = pickRound(pick);
    const overall = num(pick?.draft_pick?.pick_number);
    if (round === null || overall === null) continue;
    if (!numbersByRound.has(round)) numbersByRound.set(round, []);
    numbersByRound.get(round).push(overall);
    if (round === 1) roundOneOrder.push([overall, String(pickOriginalTeamId(pick))]);
  }
  for (const list of numbersByRound.values()) list.sort((a, b) => a - b);
  roundOneOrder.sort((a, b) => a[0] - b[0]);
  return Object.freeze({
    draftYear: num(draftYear),
    numbersByRound,
    simulatedRounds: new Set(numbersByRound.keys()),
    roundOneSlot: new Map(roundOneOrder.map(([, team], index) => [team, index + 1])),
  });
}

export function describeDraftCapital(pick, index) {
  const year = pickYear(pick, index?.draftYear);
  const round = pickRound(pick);
  const overall = num(pick?.draft_pick?.pick_number) ?? num(pick?.overall_pick);
  const isCurrentYear = index?.draftYear != null && year === index.draftYear;
  const compensatory = Boolean(pick?.compensatory || pick?.draft_pick?.compensatory);
  // Legacy virtual future picks carry a placeholder overall number (round * 32); it is not a position.
  const placeholder = Boolean(pick?.isFuturePick && !pick?.isDraftCapitalAsset) || Boolean(pick?.isGeneratedCurrentPick);
  if (isCurrentYear && overall !== null && !placeholder) {
    const list = index.numbersByRound.get(round) || [];
    const at = list.indexOf(overall);
    return Object.freeze({ year, round, overall, roundPosition: at >= 0 ? at + 1 : null, status: "ESTABLISHED", compensatory });
  }
  if (isCurrentYear && round !== null && !compensatory && !index.simulatedRounds.has(round)) {
    const slot = index.roundOneSlot.get(String(pickOriginalTeamId(pick)));
    if (slot) return Object.freeze({ year, round, overall: null, roundPosition: slot, status: "PROJECTED", compensatory });
  }
  return Object.freeze({ year, round, overall: null, roundPosition: null, status: "TBD", compensatory });
}

export function compareDraftCapital(a, b, index) {
  const left = describeDraftCapital(a, index);
  const right = describeDraftCapital(b, index);
  const order = (value) => (value === null ? Number.POSITIVE_INFINITY : value);
  return (
    order(left.year) - order(right.year) ||
    order(left.round) - order(right.round) ||
    order(left.roundPosition) - order(right.roundPosition) ||
    order(left.overall) - order(right.overall) ||
    Number(left.compensatory) - Number(right.compensatory) ||
    String(pickOriginalTeamId(a) ?? "").localeCompare(String(pickOriginalTeamId(b) ?? ""), undefined, { numeric: true }) ||
    String(a?.assetUid ?? a?.id ?? "").localeCompare(String(b?.assetUid ?? b?.id ?? ""), undefined, { numeric: true })
  );
}

export function sortDraftCapital(picks = [], index) {
  return [...picks].sort((a, b) => compareDraftCapital(a, b, index));
}

// "Round 2 · Pick 5 · No. 37 overall" | "Round 2 · Projected pick 5" | "Round 2 · Pick TBD"
export function draftCapitalPositionLabel(pick, index, { withYear = false } = {}) {
  const d = describeDraftCapital(pick, index);
  const prefix = `${withYear && d.year ? `${d.year} · ` : ""}Round ${d.round ?? "TBD"}`;
  if (d.status === "ESTABLISHED") {
    return d.roundPosition ? `${prefix} · Pick ${d.roundPosition} · No. ${d.overall} overall` : `${prefix} · No. ${d.overall} overall`;
  }
  if (d.status === "PROJECTED") return `${prefix} · Projected pick ${d.roundPosition}`;
  return `${prefix} · Pick TBD${d.compensatory ? " (compensatory)" : ""}`;
}

// Original vs current ownership, from the perspective of `teamId`.
export function draftCapitalOwnership(pick, teamId, teamName = (id) => null) {
  const original = pickOriginalTeamId(pick);
  const current = pickCurrentTeamId(pick);
  if (original == null) return { kind: "UNKNOWN", label: "Original club not recorded" };
  if (String(original) === String(teamId) && String(current ?? teamId) === String(teamId)) return { kind: "ORIGINAL", label: "Original selection" };
  if (String(original) === String(teamId)) return { kind: "TRADED_AWAY", label: `Traded to ${teamName(current) || pick?.team?.name || "another club"}` };
  return { kind: "ACQUIRED", label: `Acquired from ${teamName(original) || pick?.originalTeamName || pick?.draft_pick?.team?.name || pick?.originalTeam?.name || "another club"}` };
}
