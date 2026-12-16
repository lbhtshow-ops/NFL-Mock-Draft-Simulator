import { useEffect } from "react";
import { vibrateForTurn } from "./broadcastCues.js";

// Vibrates the phone once each time one of the user's picks comes on the clock
// (owner-approved broadcast feature, 2026-12-16). Renders nothing and changes nothing.
// Skipped when the Draft Room's sound is muted.
export default function P28TurnVibration({ pickId = null, userTurn = false, muted = false }) {
  useEffect(() => {
    if (userTurn && pickId != null) vibrateForTurn({ muted });
    // Only a new user pick coming on the clock should vibrate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickId, userTurn]);
  return null;
}
