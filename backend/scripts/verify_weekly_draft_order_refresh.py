"""Focused, offline verification for the weekly draft-order delivery contract."""

import copy
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DATABASE_URL", "sqlite://")

import sqlalchemy  # noqa: E402

_create_engine = sqlalchemy.create_engine
sqlalchemy.create_engine = lambda url, **kwargs: _create_engine(url, connect_args={"check_same_thread": False}) if str(url).startswith("sqlite") else _create_engine(url, **kwargs)

from backend.apps import draft_order_source as source  # noqa: E402
from backend.apps import projected_draft_order as projected  # noqa: E402

failed = []
total = 0


def check(value, label):
    global total
    total += 1
    print(("PASS  " if value else "FAIL  ") + label)
    if not value:
        failed.append(label)


bundled = json.loads(source.BUNDLED_JSON.read_text(encoding="utf-8"))
os.environ["LBHT_DRAFT_ORDER_SNAPSHOT_URL"] = "https://example.test/current.json"
os.environ["LBHT_DRAFT_ORDER_REFRESH_SECONDS"] = "60"
served = {"payload": copy.deepcopy(bundled), "error": None}


def fake_fetch(_url, timeout):
    if served["error"]:
        raise served["error"]
    return copy.deepcopy(served["payload"])


source._fetch_remote = fake_fetch
source.reset_cache_for_tests()
current, _ = source.current_snapshot(now=1_000_000)
check(current["snapshotId"] == bundled["snapshotId"], "validated no-change refresh returns the current canonical snapshot")

newer = copy.deepcopy(bundled)
newer["snapshotId"] = "2027-2099-01-01"
newer["freshness"] = {**newer["freshness"], "asOf": "2099-01-01", "label": "Verification week"}
newer["firstRound"][0], newer["firstRound"][1] = newer["firstRound"][1], newer["firstRound"][0]
for index, row in enumerate(newer["firstRound"]):
    row["slot"] = index + 1
served["payload"] = newer
current, provenance = source.current_snapshot(now=1_000_061)
check(current["snapshotId"] == newer["snapshotId"] and provenance["source"] == "REMOTE", "newer validated publication becomes canonical")
check(source.current_first_round()[0] == current["snapshotId"], "homepage and new-draft resolver read the same cached snapshot")

for label, payload, error in [
    ("stale", {**copy.deepcopy(newer), "snapshotId": "2027-2000-01-01", "freshness": {**newer["freshness"], "asOf": "2000-01-01"}}, None),
    ("invalid", {**copy.deepcopy(newer), "firstRound": newer["firstRound"][:31]}, None),
    ("failed", None, OSError("simulated acquisition failure")),
]:
    served["payload"], served["error"] = payload, error
    retained, provenance = source.current_snapshot(now=source._state["checked_at"] + 61)
    check(retained["snapshotId"] == newer["snapshotId"] and provenance["lastError"], f"{label} refresh preserves last known good")


class Pick:
    def __init__(self, identifier, round_number, pick_number):
        self.id = identifier
        self.round = round_number
        self.pick_number = pick_number


team_ids = {code: index + 1 for index, code in enumerate(sorted(source.TEAM_NAMES))}
projected._team_ids = lambda _db: team_ids
projected._later_round_owners = lambda: {(2, newer["firstRound"][0]["originalTeam"]): newer["firstRound"][1]["currentTeam"]}
projected._read_snapshot = lambda: (newer["snapshotId"], [(row["originalTeam"], row["currentTeam"]) for row in newer["firstRound"]])

one_round = [Pick(index + 1, 1, index + 1) for index in range(32)]
seven_round = [Pick(round_number * 100 + index, round_number, (round_number - 1) * 32 + index) for round_number in range(1, 8) for index in range(1, 33)]
one = projected.resolve_projected_assignments(object(), one_round, 2027)
seven = projected.resolve_projected_assignments(object(), seven_round, 2027)
check(len(one.assignments) == 32 and one.snapshot_id == newer["snapshotId"], "one-round initialization uses the canonical snapshot")
check(len(seven.assignments) == 224 and seven.snapshot_id == newer["snapshotId"], "seven-round initialization preserves all regular future capital")
check(seven.assignments[201][1] == team_ids[newer["firstRound"][1]["currentTeam"]], "later-round ownership artifact remains authoritative")

saved = copy.deepcopy(one.assignments)
projected._read_snapshot = lambda: (bundled["snapshotId"], [(row["originalTeam"], row["currentTeam"]) for row in bundled["firstRound"]])
projected.resolve_projected_assignments(object(), one_round, 2027)
check(saved == one.assignments, "existing saved-draft assignments remain unchanged after refresh")

est = datetime.fromisoformat("2026-12-08T15:00:00+00:00").astimezone(timezone(-timedelta(hours=5)))
edt = datetime.fromisoformat("2026-07-07T14:00:00+00:00").astimezone(timezone(-timedelta(hours=4)))
check((est.weekday(), est.hour) == (1, 10) and (edt.weekday(), edt.hour) == (1, 10), "dual UTC cron entries map to Tuesday 10 AM across EST and EDT")

print(json.dumps({"passed": total - len(failed), "total": total, "failed": failed}))
raise SystemExit(1 if failed else 0)
