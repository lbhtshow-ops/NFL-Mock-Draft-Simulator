export function getSessionPickNumber(pick) {
  return Number(pick?.draft_pick?.pick_number ?? pick?.pick_number);
}

export function sortSessionPicks(picks = []) {
  return [...picks].sort((left, right) => {
    const difference = getSessionPickNumber(left) - getSessionPickNumber(right);
    return difference || Number(left?.id ?? 0) - Number(right?.id ?? 0);
  });
}

export function buildRestartPicks(picks = [], teamLookup = {}) {
  return sortSessionPicks(picks).map((pick) => {
    const initialSessionOwnerId = Number(pick?.draft_pick?.current_team_id);
    const initialSessionOwner = teamLookup[initialSessionOwnerId];
    if (!Number.isInteger(initialSessionOwnerId) || !initialSessionOwner) {
      throw new Error(`Initial session owner is unavailable for pick ${pick?.id ?? "unknown"}.`);
    }
    return {
      ...pick,
      player: null,
      player_id: null,
      team: initialSessionOwner,
      team_id: initialSessionOwnerId,
    };
  });
}
