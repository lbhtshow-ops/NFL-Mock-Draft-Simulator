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

# P27-B2: the five issued canonical identities (P27B_B2_RC4 issuance reconciliation; RC5 review).
P27B2_ISSUED_APPLICATION_REFS = frozenset({
    "app-prospect:2027:keon-sabb",
    "app-prospect:2027:koi-perich",
    "app-prospect:2027:yhonzae-pierre",
    "app-prospect:2027:corey-myrick",
    "app-prospect:2027:t-j-moore",
})

# BETA-13 Gate 5 (owner authorization 2026-12-05): each mapping reviewed against official roster
# evidence, eligibility, collisions and duplicates (LBHT_MDS_P27B2_IDENTITY_RESOLUTION_20261205.md).
# Runtime draftability only: the canonical FID issuance itself is unchanged and was not re-read from
# the issuer (no production contact). Any ref removed from this set fails closed again.
P27B2_AUTHORIZED_APPLICATION_REFS = frozenset({
    "app-prospect:2027:yhonzae-pierre",
    "app-prospect:2027:keon-sabb",
    "app-prospect:2027:koi-perich",
    "app-prospect:2027:t-j-moore",
    "app-prospect:2027:corey-myrick",
})

# Issued identities not (yet) authorized for the runtime remain non-draftable.
PENDING_APPLICATION_REFS = P27B2_ISSUED_APPLICATION_REFS - P27B2_AUTHORIZED_APPLICATION_REFS

# BETA-11 Package E: base-source rows that duplicate a player already in the inventory. The rows
# and their provenance are kept (saved drafts that hold them still resolve); they cannot be
# selected again. Not an eligibility finding: each player stays draftable under his primary row.
DUPLICATE_IDENTITY_APPLICATION_REFS = {
    # "Jamari Johnson, CB, Oregon" (source ordinal 335). Oregon's 2026 roster lists Jamari Johnson
    # only as a tight end (goducks.com roster 18309; primary row app-prospect:2027:jamari-johnson);
    # the "CB Oregon" listing came from an NFL Draft Buzz profile of a Cincinnati cornerback.
    "app-prospect:2027:jamari-johnson:source-335": "app-prospect:2027:jamari-johnson",
    # "Anthony Smith, DL, Minnesota" (source ordinal 336) is Minnesota's Anthony Smith, listed as
    # EDGE by NFL Draft Buzz, DraftTek, PFN and A to Z Sports and on the official roster as DL 6-6
    # 280 (primary row app-prospect:2027:anthony-smith).
    "app-prospect:2027:anthony-smith:source-336": "app-prospect:2027:anthony-smith",
}

NOT_AUTHORIZED_DETAIL = "Prospect is not authorized for the 2027 runtime pool"


class DraftabilityIndex:
    """Evaluates many players against one snapshot of the runtime inventory."""

    def __init__(self, inventory_rows=None):
        self.rows = list(runtime_inventory_rows() if inventory_rows is None else inventory_rows)
        self.refs = {row["application_prospect_ref"] for row in self.rows}
        # A row can only match a player with the same reference (is_runtime_identity_authorized requires it), so
        # each player is checked against the rows for its own reference instead of every row: same answer,
        # one pass over the inventory instead of one per player.
        self.rows_by_ref = {}
        for row in self.rows:
            self.rows_by_ref.setdefault(row["application_prospect_ref"], []).append(row)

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
        if ref in DUPLICATE_IDENTITY_APPLICATION_REFS:
            return False, "DUPLICATE_IDENTITY"
        if ref not in self.refs:
            return False, "NOT_IN_RUNTIME_INVENTORY"
        identity = {
            "application_prospect_ref": ref,
            "name": player.name,
            "position": player.position,
            "college": player.college,
            "year": player.year,
        }
        matches = [row for row in self.rows_by_ref.get(ref, ()) if is_runtime_identity_authorized(row, identity)]
        if len(matches) != 1:
            return False, "IDENTITY_NOT_AUTHORIZED"
        return True, "AUTHORIZED"


_runtime_index = None


def runtime_draftability_index():
    """The index for the inventory shipped with this release. It cannot change while the process runs."""
    global _runtime_index
    if _runtime_index is None:
        _runtime_index = DraftabilityIndex()
    return _runtime_index


def annotate_draftability(players):
    """Set transient ``draftable`` / ``draftability_reason`` on player rows (no DB writes)."""
    index = runtime_draftability_index()
    for player in players:
        draftable, reason = index.evaluate(player)
        player.draftable = draftable
        player.draftability_reason = reason
    return players
