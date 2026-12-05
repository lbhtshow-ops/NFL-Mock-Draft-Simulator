"""Offline BETA-09B3D activation-contract regression; no database access."""

import hashlib
import inspect
import os
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DATABASE_URL", "postgresql://127.0.0.1:1/fixture")

from backend.apps import crud
from backend.apps.application_inventory_2027 import runtime_inventory_rows
from backend.apps.application_prospect_reference import resolve_application_prospect_ref
from backend.apps.runtime_prospect_identity import reconcile_database_population
from backend.scripts.materialize_beta09b3c_inventory import (
    EXPECTED_PACKAGE_SHA256,
    PACKAGE,
    _catalog_contract,
    _is_expected_rehearsal_loopback,
    _loopback_endpoint,
)


class Query:
    def __init__(self, rows):
        self.rows = rows

    def filter(self, *_args):
        return self

    def order_by(self, *_args):
        return self

    def all(self):
        return list(self.rows)


class ReadOnlySession:
    def __init__(self, rows):
        self.rows = rows

    def query(self, _model):
        return Query(self.rows)


class PlayerFixture(SimpleNamespace):
    @property
    def application_prospect_ref(self):
        return resolve_application_prospect_ref(
            year=self.year, name=self.name, position=self.position, college=self.college
        )


prepared = runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=False)
# BETA-13 Gate 5 (V49): the default adds exactly the four governed additions after BASE.
_gate5 = runtime_inventory_rows(include_prepared_expansion=True)
assert len(_gate5) == 445 and [r["application_prospect_ref"] for r in _gate5[:441]] == [r["application_prospect_ref"] for r in prepared]
baseline = runtime_inventory_rows(include_prepared_expansion=False)
expansion, package_refs = _catalog_contract()
assert len(baseline) == 345
assert len(prepared) == 441
assert len(expansion) == len(package_refs) == 96
assert hashlib.sha256(PACKAGE.read_bytes()).hexdigest().upper() == EXPECTED_PACKAGE_SHA256

assert str(_loopback_endpoint("127.0.0.1")) == "127.0.0.1"
assert str(_loopback_endpoint("127.0.0.1/32")) == "127.0.0.1"
assert str(_loopback_endpoint("::1/128")) == "::1"
for rejected in ("127.0.0.1/24", "127.0.0.2/32", "192.168.1.10/32", "local", ""):
    assert _loopback_endpoint(rejected) is None or not _is_expected_rehearsal_loopback(rejected, "127.0.0.1")
assert _is_expected_rehearsal_loopback("127.0.0.1/32", "127.0.0.1")
assert not _is_expected_rehearsal_loopback("127.0.0.2/32", "127.0.0.1")
assert not _is_expected_rehearsal_loopback("::1/128", "127.0.0.1")
assert not _is_expected_rehearsal_loopback("127.0.0.1/32", "db.example.com")

# BETA-13 Gate 5 (V49): the V25 backend activates the 445-row inventory. A database holding
# only the 441 BETA-09B3 rows fails closed, so the governed sync must precede the backend.
pre_gate5_players = [PlayerFixture(**{key: row[key] for key in ("name", "position", "college", "rank", "year")}) for row in prepared]
try:
    crud._ensure_2027_application_inventory_players(ReadOnlySession(pre_gate5_players))
    raise AssertionError("a database without the Gate 5 additions must fail closed")
except ValueError as error:
    assert "4 approved prospect references are missing" in str(error)
players = [PlayerFixture(**{key: row[key] for key in ("name", "position", "college", "rank", "year")}) for row in _gate5]
resolved = crud._ensure_2027_application_inventory_players(ReadOnlySession(players))
assert len(resolved) == 445
try:
    crud._ensure_2027_application_inventory_players(ReadOnlySession(players[:-1]))
    raise AssertionError("incomplete activation must fail closed")
except ValueError as error:
    assert "not activated" in str(error)

source = inspect.getsource(crud._ensure_2027_application_inventory_players)
for forbidden in ("db.add", "db.delete", "db.flush", "db.commit"):
    assert forbidden not in source

database = [
    {key: row[key] for key in ("name", "position", "college", "rank", "year")}
    for row in prepared
]
database.append({"name": "Carter Smith", "position": "QB", "college": "Indiana", "rank": 317, "year": 2027})
reconciled = reconcile_database_population(database, prepared)
assert reconciled["integrity_valid"]
assert reconciled["authorized_inventory_fully_present"]

print("BETA09B3D_MATERIALIZATION_CONTRACT_PASS")
print("baseline", len(baseline), "prepared", len(prepared), "package", len(expansion), "database", len(database))
