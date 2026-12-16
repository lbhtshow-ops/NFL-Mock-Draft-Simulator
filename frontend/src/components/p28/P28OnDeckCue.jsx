// Build-up to your pick (owner-approved broadcast feature, 2026-12-16).
// Display only: it reads the pick order the timeline already shows and says how
// many picks remain before one of the user's teams is on the clock. It never
// changes picks, the clock or the board.
//
// It renders a screen-reader announcement plus a data-away hook (3, 2, 1, or 0 when
// the user is on the clock). The stylesheet uses that hook to show the visible
// "You're up in 3 / 2 / You're next / You're on the clock" tag on the current
// selection panel and to pulse the user's next pick on the timeline, so nothing
// in the page layout moves.

const COUNTDOWN_PICKS = 3;

function announcement(away, teamName) {
  const team = teamName || "Your team";
  if (away === 0) return `${team}: you're on the clock.`;
  if (away === 1) return `${team}: you're next.`;
  return `${team}: you're up in ${away} picks.`;
}

export default function P28OnDeckCue({ picks = [], currentPick, userControlledTeams = [], countdown = true }) {
  if (!currentPick || !userControlledTeams.length) return null;
  const order = [...picks].sort((a, b) => Number(a?.draft_pick?.pick_number) - Number(b?.draft_pick?.pick_number));
  const start = order.findIndex((pick) => pick?.id === currentPick.id);
  if (start < 0) return null;
  let away = -1;
  for (let index = start; index < order.length && index - start <= COUNTDOWN_PICKS; index += 1) {
    const pick = order[index];
    if (!pick?.player && userControlledTeams.includes(pick?.team?.id)) { away = index - start; break; }
  }
  if (away < 0 || (away > 0 && !countdown)) return null;
  return (
    <span className="p28-on-deck" data-away={away} role="status" aria-live="polite">
      {announcement(away, order[start + away]?.team?.name)}
    </span>
  );
}
