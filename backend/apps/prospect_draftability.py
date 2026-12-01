"""Single backend authority for whether a prospect can be selected in a draft session.

Used by both the pick endpoint (enforcement) and the player inventory API (the additive
``draftable`` field), so the frontend never has to re-derive eligibility. This module
does not change any policy: it packages the existing 2027 runtime authorization
(application inventory + identity reconciliation + pending identities) that
``crud.update_mock_draft_pick`` already enforced.
"""

from .application_inventory_2027 import runtime_inventory_rows
from .runtime_prospect_identity import is_runtime_identity_authorized

RUNTIME_AUTHORIZED_YEAR = 2027

# P27-B2: issued canonical identities that are not yet authorized for the runtime.
PENDING_APPLICATION_REFS = frozenset({
    "app-prospect:2027:keon-sabb",
    "app-prospect:2027:koi-perich",
    "app-prospect:2027:yhonzae-pierre",
    "app-prospect:2027:corey-myrick",
    "app-prospect:2027:t-j-moore",
})

NOT_AUTHORIZED_DETAIL = "Prospect is not authorized for the 2027 runtime pool"


class DraftabilityIndex:
    """Evaluates many players against one snapshot of the runtime inventory."""

    def __init__(self, inventory_rows=None):
        self.rows = list(runtime_inventory_rows() if inventory_rows is None else inventory_rows)
        self.refs = {row["application_prospect_ref"] for row in self.rows}

    def evaluate(self, player):
        """Return (draftable, reason). Non-2027 years are not governed here."""
        year = getattr(player, "year", None)
        if year != RUNTIME_AUTHORIZED_YEAR:
            return True, "NOT_GOVERNED_YEAR"
        ref = getattr(player, "application_prospect_ref", None)
        if not ref:
            return False, "NO_APPLICATION_REFERENCE"
        if ref in PENDING_APPLICATION_REFS:
            return False, "PENDING_IDENTITY_AUTHORIZATION"
        if ref not in self.refs:
            return False, "NOT_IN_RUNTIME_INVENTORY"
        identity = {
            "application_prospect_ref": ref,
            "name": player.name,
            "position": player.position,
            "college": player.college,
            "year": player.year,
        }
        matches = [row for row in self.rows if is_runtime_identity_authorized(row, identity)]
        if len(matches) != 1:
            return False, "IDENTITY_NOT_AUTHORIZED"
        return True, "AUTHORIZED"


def annotate_draftability(players):
    """Set transient ``draftable`` / ``draftability_reason`` on player rows (no DB writes)."""
    index = DraftabilityIndex()
    for player in players:
        draftable, reason = index.evaluate(player)
        player.draftable = draftable
        player.draftability_reason = reason
    return players
