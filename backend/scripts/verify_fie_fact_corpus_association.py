r"""BETA-13 Gate 5 (V49): read-only check that the private FIE fact corpus still matches the runtime inventory.

Checks the corpus file hash, record count, record shape, one record per prospect, and that every record's
application_prospect_ref is a current runtime-inventory reference (after the Gate 5 inventory and identity changes).
Prints counts and references only: never provider values. No database connection, no network, no CFBD request.

Usage (repository root):
    venv\Scripts\python.exe backend\scripts\verify_fie_fact_corpus_association.py "%LOCALAPPDATA%\LBHT\ProspectAcquisition\delivery\fie_prospect_facts.jsonl"
Exit 0 when every check passes, 1 otherwise.
"""
import hashlib
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused_never_connected")
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.apps.application_inventory_2027 import runtime_inventory_rows  # noqa: E402
from backend.scripts.materialize_fie_prospect_facts import load_records  # noqa: E402

EXPECTED_SHA256 = "AC98F45B9DB68462644B405F6E211AC5B605471A1120D409DB57931A1855C840"
EXPECTED_RECORDS = 435
GATE5_ADDITIONS = {
    "app-prospect:2027:jackson-harris",
    "app-prospect:2027:audavion-collins",
    "app-prospect:2027:fred-johnson",
    "app-prospect:2027:evan-johnson",
}


def main(path):
    fails = []

    def check(ok, label):
        print(("PASS  " if ok else "FAIL  ") + label)
        if not ok:
            fails.append(label)

    data = Path(path).read_bytes()
    digest = hashlib.sha256(data).hexdigest().upper()
    check(digest == EXPECTED_SHA256, f"corpus SHA-256 {digest[:12]}... matches the V49 record")
    records = load_records(path)  # validates shape, reference pattern, content hash format and uniqueness
    check(len(records) == EXPECTED_RECORDS, f"{len(records)} records (expected {EXPECTED_RECORDS}), one per prospect")
    inventory = {row["application_prospect_ref"] for row in runtime_inventory_rows()}
    orphaned = sorted(set(records) - inventory)
    check(not orphaned, f"every record maps to a current runtime-inventory reference ({len(orphaned)} orphaned)")
    for ref in orphaned:
        print("      orphaned:", ref)
    check(not (GATE5_ADDITIONS & set(records)), "no record is assumed for the four Gate 5 additions")
    print(f"runtime inventory {len(inventory)}; with a record {len(inventory & set(records))}; without a record {len(inventory - set(records))}")
    print(f"{len(fails)} failed")
    return 1 if fails else 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    sys.exit(main(sys.argv[1]))
