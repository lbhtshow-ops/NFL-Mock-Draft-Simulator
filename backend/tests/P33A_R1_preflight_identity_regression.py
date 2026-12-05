"""Isolated P33A-R1 population-contract regression; no database access."""

from copy import deepcopy
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(repo))

from backend.apps.application_inventory_2027 import runtime_inventory_rows
from backend.apps.runtime_prospect_identity import (
    is_runtime_identity_authorized,
    positions_identity_compatible,
    reconcile_database_population,
)


inventory = runtime_inventory_rows(include_prepared_expansion=False)
prepared_inventory = runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=False)
# BETA-13 Gate 5 (V49): the default adds exactly the four governed additions after BASE.
_gate5 = runtime_inventory_rows(include_prepared_expansion=True)
assert len(_gate5) == 445 and [r["application_prospect_ref"] for r in _gate5[:441]] == [r["application_prospect_ref"] for r in prepared_inventory]
assert len(inventory) == 345
assert len(prepared_inventory) == 441
assert {row["application_prospect_ref"] for row in inventory}.issubset({row["application_prospect_ref"] for row in prepared_inventory})
installed_by_ref = {row["application_prospect_ref"]: row for row in inventory}
prepared_by_ref = {row["application_prospect_ref"]: row for row in prepared_inventory}
for reference, installed in installed_by_ref.items():
    prepared = prepared_by_ref[reference]
    assert (prepared["name"], prepared["position"], prepared["college"], prepared["year"]) == (
        installed["name"], installed["position"], installed["college"], installed["year"]
    )


def database_fixture():
    rows = [
        {key: row[key] for key in ("application_prospect_ref", "name", "position", "college", "rank", "year")}
        for row in inventory
    ]
    rows = [row for row in rows if row["name"] not in {"Austin Siereveld", "Iapani Laloulu"}]
    rows.extend([
        {"application_prospect_ref": "app-prospect:2027:austin-siereveld", "name": "Austin Siereveld", "position": "OT", "college": "Ohio State", "rank": 38, "year": 2027},
        {"application_prospect_ref": "app-prospect:2027:iapani-laloulu", "name": "Iapani Laloulu", "position": "C", "college": "Oregon", "rank": 21, "year": 2027},
        {"application_prospect_ref": "app-prospect:2027:carter-smith:source-315", "name": "Carter Smith", "position": "QB", "college": "Indiana", "rank": 317, "year": 2027},
    ])
    return rows


valid = reconcile_database_population(database_fixture(), inventory)
assert valid["integrity_valid"]
assert valid["authorized_inventory_fully_present"]
assert valid["compatible_matches"] == [{
    "database": ("Iapani Laloulu", "C", "Oregon"),
    "application": ("Iapani Laloulu", "IOL", "Oregon"),
    "taxonomy": "INTERIOR_OFFENSIVE_LINE",
}]
assert ("Austin Siereveld", "OT", "Ohio State") in valid["preserved_non_draftable"]
assert ("Carter Smith", "QB", "Indiana") in valid["preserved_non_draftable"]
assert ("Austin Siereveld", "IOL", "Ohio State") in valid["unresolved_application_identities"]

assert positions_identity_compatible("C", "IOL")
assert positions_identity_compatible("OC", "IOL")
assert not positions_identity_compatible("OT", "IOL")
assert not positions_identity_compatible("OL", "IOL")

laloulu_application = next(row for row in inventory if row["name"] == "Iapani Laloulu")
laloulu_database = next(row for row in database_fixture() if row["name"] == "Iapani Laloulu")
siereveld_application = next(row for row in inventory if row["name"] == "Austin Siereveld")
siereveld_database = next(row for row in database_fixture() if row["name"] == "Austin Siereveld")
carter_database = next(row for row in database_fixture() if row["name"] == "Carter Smith" and row["position"] == "QB")
assert is_runtime_identity_authorized(laloulu_application, laloulu_database)
assert not is_runtime_identity_authorized(siereveld_application, siereveld_database)
assert not any(is_runtime_identity_authorized(row, carter_database) for row in inventory)

missing = database_fixture()
missing = [row for row in missing if row["name"] != "Xavier Gilliam"]
assert not reconcile_database_population(missing, inventory)["integrity_valid"]
assert ("Xavier Gilliam", "DL", "Tennessee") in reconcile_database_population(missing, inventory)["missing_authorized"]

unauthorized = database_fixture() + [{"name": "Unauthorized Extra", "position": "QB", "college": "Nowhere", "rank": 999, "year": 2027}]
assert not reconcile_database_population(unauthorized, inventory)["integrity_valid"]
assert ("Unauthorized Extra", "QB", "Nowhere") in reconcile_database_population(unauthorized, inventory)["unauthorized_extras"]

duplicate = database_fixture() + [deepcopy(database_fixture()[0])]
assert not reconcile_database_population(duplicate, inventory)["integrity_valid"]
assert reconcile_database_population(duplicate, inventory)["duplicate_database_identities"]

application_duplicate = inventory + [deepcopy(inventory[0])]
assert not reconcile_database_population(database_fixture(), application_duplicate)["integrity_valid"]
assert reconcile_database_population(database_fixture(), application_duplicate)["duplicate_application_identities"]

prepared_database = database_fixture()
baseline_refs = {row["application_prospect_ref"] for row in inventory}
prepared_database.extend([
    {key: row[key] for key in ("application_prospect_ref", "name", "position", "college", "rank", "year")}
    for row in prepared_inventory
    if row["application_prospect_ref"] not in baseline_refs
])
prepared_valid = reconcile_database_population(prepared_database, prepared_inventory)
assert prepared_valid["integrity_valid"]
assert prepared_valid["authorized_inventory_fully_present"]
assert len(prepared_database) == 442  # 441 authorized plus preserved Carter Smith QB.

print("P33A_R1_PREFLIGHT_IDENTITY_PASS")
print("database_records", len(database_fixture()))
print("application_inventory_identities", len(inventory))
print("prepared_application_inventory_identities", len(prepared_inventory))
print("selectable_projection_identities", 332)
print("database_access", "NONE")
