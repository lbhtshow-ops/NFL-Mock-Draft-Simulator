"""Session-specific 2027 draft order from the projected snapshot shown on the home page.

Round 1 comes from the frontend's dynamic draft-order snapshot
(``CurrentDynamicDraftOrderSnapshot.js``), so the home-page preview and new drafts
share one source. Rounds 2-7 follow the same original-team order, with current
ownership taken from the draft-capital ownership artifact where it is resolved.
Compensatory picks (beyond the 32 regular picks of a round) keep the shared row's teams.

Nothing here writes to the database. ``resolve_projected_assignments`` returns the
teams each new session's ``MockDraftPick`` rows should start with; the shared
``draft_picks`` rows are left untouched, so:
  * saved drafts keep the teams they were created with (their MockDraftPick rows and
    ownership baselines are session-owned),
  * concurrent draft creation cannot race on shared rows,
  * a weekly snapshot refresh only affects drafts created afterwards.
Any invalid or incomplete snapshot raises ``ValueError`` before the caller writes
anything, so draft creation fails cleanly instead of producing a mixed order.
"""

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Tuple

from sqlalchemy.orm import Session

from .draft_capital_materializer import ARTIFACT_PATH, TEAM_NAMES, _team_ids

PROJECTED_YEAR = 2027
TEAMS_PER_ROUND = 32
SNAPSHOT_PATH = (
    Path(__file__).resolve().parents[2]
    / "frontend" / "src" / "data" / "footballIntelligence" / "nfl" / "draftOrder"
    / "CurrentDynamicDraftOrderSnapshot.js"
)
# Matches the first two entries of each slot: ["ORIGINAL","CURRENT", ...]
_SLOT_PATTERN = re.compile(r'\[\s*"([A-Z]{2,3})"\s*,\s*"([A-Z]{2,3})"')
_SNAPSHOT_ID_PATTERN = re.compile(r'snapshotId:\s*"([^"]+)"')


@dataclass(frozen=True)
class ProjectedOrder:
    snapshot_id: str
    # draft_pick.id -> (original_team_id, current_team_id)
    assignments: Dict[int, Tuple[int, int]]


def _read_snapshot():
    """Return (snapshot_id, [(original, current), ...]) or raise ValueError."""
    try:
        source = SNAPSHOT_PATH.read_text(encoding="utf-8")
    except OSError as error:
        raise ValueError(f"Projected draft-order snapshot is unavailable: {error}") from error
    if "const slots" not in source:
        raise ValueError("Projected draft-order snapshot has no slots block")
    block = source.split("const slots", 1)[1].split("];", 1)[0]
    slots = _SLOT_PATTERN.findall(block)
    originals = [original for original, _ in slots]
    if len(slots) != TEAMS_PER_ROUND or len(set(originals)) != TEAMS_PER_ROUND:
        raise ValueError("Projected draft-order snapshot must list 32 distinct original teams")
    unknown = sorted({code for slot in slots for code in slot} - set(TEAM_NAMES))
    if unknown:
        raise ValueError(f"Projected draft-order snapshot has unknown team codes: {unknown}")
    match = _SNAPSHOT_ID_PATTERN.search(source)
    if not match:
        raise ValueError("Projected draft-order snapshot has no snapshotId")
    return match.group(1), slots


def _later_round_owners():
    """Return {(round, original): current} for resolved 2027 ownership in rounds 2-7."""
    try:
        assets = json.loads(ARTIFACT_PATH.read_bytes()).get("assets", [])
    except (OSError, ValueError):
        return {}
    return {
        (asset["round"], asset["originalTeam"]): asset["currentTeam"]
        for asset in assets
        if asset.get("draftYear") == PROJECTED_YEAR
        and asset.get("round", 0) >= 2
        and asset.get("currentTeam") in TEAM_NAMES
    }


def resolve_projected_assignments(db: Session, picks, year: int):
    """Return a ProjectedOrder for a new session, or None when the year is not projected.

    Read-only: does not modify ``picks`` or any database row.
    """
    if int(year) != PROJECTED_YEAR or not picks:
        return None

    snapshot_id, first_round = _read_snapshot()
    owners = _later_round_owners()
    team_ids = _team_ids(db)

    by_round = {}
    for pick in sorted(picks, key=lambda row: int(row.pick_number)):
        by_round.setdefault(int(pick.round), []).append(pick)

    assignments = {}
    for round_number, round_picks in by_round.items():
        if len(round_picks) < TEAMS_PER_ROUND:
            raise ValueError(f"Round {round_number} has only {len(round_picks)} picks; expected at least 32")
        # Regular picks only; compensatory picks at the end of the round are untouched.
        for index, pick in enumerate(round_picks[:TEAMS_PER_ROUND]):
            original, projected_current = first_round[index]
            current = projected_current if round_number == 1 else owners.get((round_number, original), original)
            assignments[int(pick.id)] = (team_ids[original], team_ids[current])

    return ProjectedOrder(snapshot_id=snapshot_id, assignments=assignments)
