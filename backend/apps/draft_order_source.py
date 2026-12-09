"""Current projected draft order, materialized at runtime (BETA-13 completion amendment A).

The weekly GitHub Action recomputes the order every Tuesday after Monday Night Football and
commits ``CurrentDynamicDraftOrderSnapshot.json`` to the repository's default branch. Production
runs from a release branch, so without a runtime path that refresh would only reach users after a
deploy. When ``LBHT_DRAFT_ORDER_SNAPSHOT_URL`` is set, this module fetches the published JSON
(no credentials: the repository is public), validates it and serves it to both:

* the homepage preview (``GET /draft-order/current``), and
* new draft sessions (``projected_draft_order.resolve_projected_assignments``).

Safety rules:
* A remote snapshot is used only if it passes the same validation as the bundled one
  (32 distinct known original clubs, slots 1-32, known owners, PROJECTED or FINAL) and is for the
  same draft year, and only if it is not older than the bundled snapshot.
* Any fetch or validation failure keeps the last good snapshot (or the bundled one). Draft
  creation never fails because the remote copy is unavailable.
* Saved and active sessions are unaffected: their MockDraftPick rows and ownership baselines are
  session-owned, and Restart restores those baselines, not the current order.
"""

import json
import os
import re
import threading
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from .draft_capital_materializer import TEAM_NAMES

TEAMS_PER_ROUND = 32
DRAFT_ORDER_DIR = (
    Path(__file__).resolve().parents[2]
    / "frontend" / "src" / "data" / "footballIntelligence" / "nfl" / "draftOrder"
)
BUNDLED_JSON = DRAFT_ORDER_DIR / "CurrentDynamicDraftOrderSnapshot.json"
BUNDLED_JS = DRAFT_ORDER_DIR / "CurrentDynamicDraftOrderSnapshot.js"
_SLOT_PATTERN = re.compile(r'\[\s*"([A-Z]{2,3})"\s*,\s*"([A-Z]{2,3})"')
_FIELD = lambda name: re.compile(name + r':\s*"([^"]+)"')
_lock = threading.Lock()
_state = {"snapshot": None, "source": None, "checked_at": 0.0, "last_error": None, "fetched_at": None}


def _validate(raw, origin):
    """Return a normalized snapshot dict or raise ValueError."""
    if not isinstance(raw, dict):
        raise ValueError(f"{origin}: snapshot is not an object")
    rows = raw.get("firstRound")
    if not isinstance(rows, list) or len(rows) != TEAMS_PER_ROUND:
        raise ValueError(f"{origin}: snapshot must list {TEAMS_PER_ROUND} first-round slots")
    slots = []
    for index, row in enumerate(sorted(rows, key=lambda r: int(r.get("slot", 0)))):
        if int(row.get("slot", 0)) != index + 1:
            raise ValueError(f"{origin}: slots must be numbered 1-{TEAMS_PER_ROUND}")
        slots.append((str(row.get("originalTeam")), str(row.get("currentTeam"))))
    originals = [original for original, _ in slots]
    if len(set(originals)) != TEAMS_PER_ROUND:
        raise ValueError(f"{origin}: snapshot must list {TEAMS_PER_ROUND} distinct original teams")
    unknown = sorted({code for slot in slots for code in slot} - set(TEAM_NAMES))
    if unknown:
        raise ValueError(f"{origin}: unknown team codes {unknown}")
    if raw.get("status") not in {"PROJECTED", "PROVISIONAL", "FINAL"}:
        raise ValueError(f"{origin}: status must be PROJECTED, PROVISIONAL or FINAL")
    as_of = (raw.get("freshness") or {}).get("asOf")
    if not isinstance(as_of, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", as_of):
        raise ValueError(f"{origin}: freshness.asOf must be YYYY-MM-DD")
    if not raw.get("snapshotId"):
        raise ValueError(f"{origin}: snapshotId is required")
    return {
        "contract": raw.get("contract"), "version": raw.get("version"), "snapshotId": raw["snapshotId"],
        "season": raw.get("season"), "draftYear": int(raw.get("draftYear") or 0), "status": raw["status"],
        "generatedAt": raw.get("generatedAt"), "freshness": raw.get("freshness"), "source": raw.get("source"),
        "unresolvedTies": raw.get("unresolvedTies") or [],
        "firstRound": [{"slot": i + 1, "round": 1, "originalTeam": o, "currentTeam": c,
                        "ownershipStatus": "ORIGINAL" if o == c else "CONFIRMED_TRADE",
                        "change": (rows[i] if int(rows[i].get("slot", 0)) == i + 1 else {}).get("change")}
                       for i, (o, c) in enumerate(slots)],
    }


def _bundled():
    if BUNDLED_JSON.exists():
        return _validate(json.loads(BUNDLED_JSON.read_text(encoding="utf-8")), "bundled JSON")
    # Fallback for trees without the JSON twin: parse the generated module.
    source = BUNDLED_JS.read_text(encoding="utf-8")
    if "const slots" not in source:
        raise ValueError("bundled module: no slots block")
    block = source.split("const slots", 1)[1].split("];", 1)[0]
    slots = _SLOT_PATTERN.findall(block)
    field = lambda name: (_FIELD(name).search(source) or [None, None])[1]
    draft_year = re.search(r"draftYear:\s*(\d{4})", source)
    return _validate({
        "snapshotId": field("snapshotId"), "status": field("status"), "draftYear": int(draft_year.group(1)) if draft_year else 0,
        "freshness": {"asOf": field("asOf"), "label": field("label")},
        "firstRound": [{"slot": i + 1, "originalTeam": o, "currentTeam": c} for i, (o, c) in enumerate(slots)],
    }, "bundled module")


def _fetch_remote(url, timeout):
    request = urllib.request.Request(url, headers={"User-Agent": "LBHT-MDS-draft-order/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 (configured https URL)
        if response.status != 200:
            raise ValueError(f"remote snapshot HTTP {response.status}")
        return json.loads(response.read(200_000).decode("utf-8"))


def current_snapshot(now=None):
    """Return (snapshot, provenance). Never raises for a remote failure; raises only if the
    bundled snapshot itself is invalid (a release defect)."""
    now = time.time() if now is None else now
    url = os.getenv("LBHT_DRAFT_ORDER_SNAPSHOT_URL", "").strip()
    ttl = max(60, int(os.getenv("LBHT_DRAFT_ORDER_REFRESH_SECONDS", "3600") or 3600))
    with _lock:
        if _state["snapshot"] is None:
            _state.update(snapshot=_bundled(), source="BUNDLED", checked_at=0.0)
        if url.startswith("https://") and now - _state["checked_at"] >= ttl:
            _state["checked_at"] = now
            try:
                remote = _validate(_fetch_remote(url, timeout=4), "remote")
                floor = _bundled()
                if remote["draftYear"] != floor["draftYear"]:
                    raise ValueError("remote snapshot is for a different draft year")
                if remote["freshness"]["asOf"] < floor["freshness"]["asOf"]:
                    raise ValueError("remote snapshot is older than the bundled snapshot")
                _state.update(snapshot=remote, source="REMOTE", last_error=None,
                              fetched_at=datetime.now(timezone.utc).isoformat())
            except Exception as error:  # keep the last good snapshot
                _state["last_error"] = f"{type(error).__name__}: {error}"[:300]
        provenance = {
            "source": _state["source"], "remoteConfigured": url.startswith("https://"), "fetchedAt": _state["fetched_at"],
            "lastError": _state["last_error"], "refreshSeconds": ttl,
        }
        return _state["snapshot"], provenance


def current_first_round():
    """(snapshot_id, [(original, current), ...]) for draft creation."""
    snapshot, _ = current_snapshot()
    return snapshot["snapshotId"], [(row["originalTeam"], row["currentTeam"]) for row in snapshot["firstRound"]]


def reset_cache_for_tests():
    with _lock:
        _state.update(snapshot=None, source=None, checked_at=0.0, last_error=None, fetched_at=None)
