import { useEffect, useRef, useState } from "react";
import { playAlertTone } from "./broadcastCues.js";

// "Still on the board" alert (owner-approved broadcast feature, 2026-12-16).
// Display only: it reads the Big Board rank the board already shows ("Overall #N")
// and the current pick number. It never changes picks, rankings or grades, and it
// states facts only (rank and pick), never an evaluation.
//
// It fires when a new pick comes on the clock and the highest-ranked available
// prospect is ranked well above that pick: at least 5 places, or 15% of the pick
// number later in the draft. Each prospect is announced at most once per draft.

const SHOW_MS = 5500;

function stillOnBoardGap(pickNumber) {
  return Math.max(5, Math.ceil(pickNumber * 0.15));
}

export default function P28StillOnBoardAlert({ draftId, players = [], picks = [], rankMap, currentPick, enabled = false, muted = false, volume = 0.7 }) {
  const [alert, setAlert] = useState(null);
  const announced = useRef(new Set());
  const pickId = currentPick?.id ?? null;

  useEffect(() => { announced.current = new Set(); setAlert(null); }, [draftId]);

  useEffect(() => {
    if (!enabled || pickId == null || !rankMap) return;
    const pickNumber = Number(currentPick?.draft_pick?.pick_number);
    if (!Number.isFinite(pickNumber)) return;
    const drafted = new Set(picks.filter((pick) => pick?.player?.id != null).map((pick) => String(pick.player.id)));
    let best = null;
    let bestRank = Infinity;
    for (const player of players) {
      if (player?.id == null || drafted.has(String(player.id))) continue;
      const rank = Number(rankMap.get(String(player.id)));
      if (Number.isFinite(rank) && rank < bestRank) { best = player; bestRank = rank; }
    }
    if (!best || announced.current.has(String(best.id))) return;
    if (pickNumber - bestRank < stillOnBoardGap(pickNumber)) return;
    announced.current.add(String(best.id));
    playAlertTone({ muted, volume });
    setAlert({ key: `${pickId}:${best.id}`, player: best, rank: bestRank, pickNumber, round: currentPick?.draft_pick?.round ?? null });
    // Only a new pick coming on the clock should trigger a check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickId, enabled]);

  // The alert says "still available", so it goes the moment that prospect is drafted.
  const alertedId = alert ? String(alert.player.id) : null;
  const alertedGone = alertedId != null && picks.some((pick) => pick?.player?.id != null && String(pick.player.id) === alertedId);
  useEffect(() => { if (alertedGone) setAlert(null); }, [alertedGone]);

  useEffect(() => {
    if (!alert) return undefined;
    const timer = window.setTimeout(() => setAlert(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [alert]);

  if (!alert || alertedGone) return null;
  const { player } = alert;
  const details = [player.position, player.school || player.college].filter(Boolean).join(" · ");
  return (
    <section key={alert.key} className="p28-still-on-board" role="status" aria-live="polite">
      <button type="button" onClick={() => setAlert(null)} aria-label="Dismiss alert">×</button>
      <span>STILL ON THE BOARD</span>
      <h2>{player.name}</h2>
      <p>Ranked No. {alert.rank} overall on the Big Board · still available at pick {alert.pickNumber}{alert.round ? ` (Round ${alert.round})` : ""}</p>
      {details ? <small>{details}</small> : null}
    </section>
  );
}
