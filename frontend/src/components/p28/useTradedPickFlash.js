import { useEffect, useRef, useState } from "react";

// Trade flash on the Draft Timeline (owner-approved broadcast feature, 2026-12-16).
// Display only: it compares who owns each pick between renders and, when picks
// change hands, returns their ids for a few seconds so the timeline can flash them.
// It never changes picks or trades.
//
// It follows the app's existing announcement rule (BETA-09B3): CPU-to-CPU trades are
// shown only in Broadcast; in other modes only trades involving a user team flash.

const FLASH_MS = 4000;
const NONE = new Set();

export function useTradedPickFlash(picks = [], draftMode = "standard", userControlledTeams = []) {
  const previous = useRef(null);
  const [flash, setFlash] = useState(NONE);

  useEffect(() => {
    const owners = new Map(picks.map((pick) => [pick?.id, pick?.team?.id]));
    const before = previous.current;
    previous.current = owners;
    if (!before) return;
    const changed = picks.filter((pick) => before.has(pick?.id) && before.get(pick.id) !== pick?.team?.id);
    if (!changed.length) return;
    const userInvolved = changed.some((pick) => userControlledTeams.includes(pick?.team?.id) || userControlledTeams.includes(before.get(pick.id)));
    if (draftMode !== "broadcast" && !userInvolved) return;
    setFlash(new Set(changed.map((pick) => pick.id)));
    // Only a change in the picks should trigger a comparison.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks]);

  useEffect(() => {
    if (!flash.size) return undefined;
    const timer = window.setTimeout(() => setFlash(NONE), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [flash]);

  return flash;
}
