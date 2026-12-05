import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTutorial } from "../tutorial/useTutorial.js";
import { TUTORIAL_IDS } from "../tutorial/tutorialPreferences.js";

// BETA-07D: incoming trade offer notification. Reuses the Broadcast announcement
// visual language (p28-broadcast-announcement) in every draft mode. It is a status
// message, not a dialog: nothing behind it is blocked, and dismissing it never rejects
// the offer (the offer stays in the Trade Center's Incoming Offers list).
// Rendered in a portal so it sits above the Trade Center overlay, where offers arrive.
const teamLogo = (name = "") => `/logos/nfl/${String(name).toLowerCase().replaceAll(" ", "_")}.png`;

// BETA-13 Gate 5 (G1): "Disable" closes this popup and switches the draft to Silent offers,
// so later offers are still generated and listed in the Trade Center without a popup.
// It is saved with the draft settings; the Draft Room's Offers control turns popups back on.
export default function P28TradeOfferNotice({ notice, onView, onDismiss, onDisable }) {
  // BETA-07E: one-time trade tip shown inside this popup (no second dialog). It is
  // recorded as seen the first time an offer popup appears with it.
  const tip = useTutorial(TUTORIAL_IDS.TRADE_OFFER_TIP);
  const offerId = notice?.offer?.id || null;
  const tipOfferRef = useRef(null);
  if (offerId && tip.shouldPrompt && tipOfferRef.current === null) tipOfferRef.current = offerId;
  const showTip = Boolean(offerId) && tipOfferRef.current === offerId;
  const { markCompleted } = tip;
  useEffect(() => {
    if (showTip) markCompleted();
    // Record once per tip display.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTip]);

  if (!notice?.offer || typeof document === "undefined") return null;
  const { offer, additional = 0 } = notice;
  const team = offer.fromTeam || {};
  return createPortal(
    <section className="p28-broadcast-announcement is-trade_offer" role="status" aria-live="polite" aria-label={`Trade offer from ${team.name || "another team"}`}>
      <button type="button" onClick={onDismiss} aria-label="Dismiss trade offer notification">×</button>
      <span>TRADE OFFER</span>
      <div className="p28-trade-offer-team">
        {team.name ? <img src={teamLogo(team.name)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} /> : null}
        <h2>{team.name ? `The ${team.name} want to make a deal` : "You have a new trade offer"}</h2>
      </div>
      {/* Summary reads "<their picks> for <your picks>". */}
      {offer.summary ? <p>Offering {offer.summary}</p> : null}
      {additional > 0 ? <small>{additional === 1 ? "1 more new offer is waiting." : `${additional} more new offers are waiting.`}</small> : null}
      {showTip ? <small className="p28-trade-offer-tip">Tip: Select View offer to review the proposal, counter it or accept it.</small> : null}
      <div className="p28-trade-offer-actions">
        <button type="button" className="is-primary" onClick={() => onView(offer)}>View offer</button>
        <button type="button" onClick={onDismiss}>Not now</button>
        {onDisable ? <button type="button" onClick={onDisable} title="Stop offer popups for this draft. Offers stay in the Trade Center; turn popups back on with the Offers control.">Disable</button> : null}
      </div>
    </section>,
    document.body
  );
}
