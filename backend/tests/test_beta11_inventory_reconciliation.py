"""BETA-11 Package E offline acceptance: duplicate base-source identities.

No database, no network. Exits nonzero on failure.

    DATABASE_URL=postgresql://unused@127.0.0.1:1/unused venv/Scripts/python.exe backend/tests/test_beta11_inventory_reconciliation.py
"""

import os
import sys
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.apps.application_inventory_2027 import runtime_inventory_rows  # noqa: E402
from backend.apps.prospect_draftability import DUPLICATE_IDENTITY_APPLICATION_REFS, DraftabilityIndex  # noqa: E402
from backend.apps import contributor_workflow as workflow  # noqa: E402


def player(ref, name, position, college, year=2027):
    return SimpleNamespace(application_prospect_ref=ref, name=name, position=position, college=college, year=year)


def main():
    passed = 0
    failed = 0

    def check(ok, label):
        nonlocal passed, failed
        if ok:
            passed += 1
            print(f"PASS  {label}")
        else:
            failed += 1
            print(f"FAIL  {label}")

    rows = runtime_inventory_rows()
    refs = {row["application_prospect_ref"] for row in rows}
    index = DraftabilityIndex()

    check(set(DUPLICATE_IDENTITY_APPLICATION_REFS) == {
        "app-prospect:2027:jamari-johnson:source-335",
        "app-prospect:2027:anthony-smith:source-336",
    }, "exactly the two evidenced duplicate rows are listed")
    check(all(primary in refs for primary in DUPLICATE_IDENTITY_APPLICATION_REFS.values()), "each duplicate points at a primary row in the inventory")
    check(all(dup in refs for dup in DUPLICATE_IDENTITY_APPLICATION_REFS), "duplicate rows are preserved in the inventory (provenance, saved drafts)")

    check(index.evaluate(player("app-prospect:2027:jamari-johnson:source-335", "Jamari Johnson", "CB", "Oregon")) == (False, "DUPLICATE_IDENTITY"), "Jamari Johnson CB (source-335) is not selectable")
    check(index.evaluate(player("app-prospect:2027:anthony-smith:source-336", "Anthony Smith", "DL", "Minnesota")) == (False, "DUPLICATE_IDENTITY"), "Anthony Smith DL (source-336) is not selectable")
    check(index.evaluate(player("app-prospect:2027:jamari-johnson", "Jamari Johnson", "TE", "Oregon"))[0] is True, "Jamari Johnson TE stays draftable")
    check(index.evaluate(player("app-prospect:2027:anthony-smith", "Anthony Smith", "EDGE", "Minnesota"))[0] is True, "Anthony Smith EDGE stays draftable")
    check(index.evaluate(player("app-prospect:2027:carter-smith", "Carter Smith", "OT", "Indiana"))[0] is True, "Carter Smith OT stays draftable")
    check("app-prospect:2027:carter-smith:source-315" not in refs, "Carter Smith QB (source-315, NOT_ELIGIBLE) stays excluded")

    workflow._AUTHORIZED_PROSPECT_REFS = None
    studio = workflow._authorized_prospect_refs()
    check(not (set(DUPLICATE_IDENTITY_APPLICATION_REFS) & studio), "Contributor Studio does not offer duplicate rows")
    check(len(studio) == len(refs) - 2, f"Studio list = inventory minus 2 duplicates ({len(studio)})")

    # Package D finding: the evidence route must be matched before the generic /{action} route.
    import backend.main as app_main
    paths = [getattr(route, "path", "") for route in app_main.app.routes if "POST" in (getattr(route, "methods", None) or set())]
    evidence = paths.index("/admin/scouting/reports/{report_id}/evidence")
    generic = paths.index("/admin/scouting/reports/{report_id}/{action}")
    check(evidence < generic, "admin evidence route is reachable (registered before /{action})")

    print(f"BETA-11 inventory reconciliation: {passed}/{passed + failed} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
