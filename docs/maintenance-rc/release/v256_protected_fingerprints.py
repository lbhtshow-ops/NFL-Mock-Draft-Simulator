"""V25.6 release gate: prove the release changed no protected draft, pick, trade, draft-capital or grading-snapshot data.

    python v256_protected_fingerprints.py capture --out D:/LBHT/Backups/V25_6/fingerprints-before.json
    python v256_protected_fingerprints.py compare --baseline D:/LBHT/Backups/V25_6/fingerprints-before.json

The database URL is read at a hidden prompt (never printed or stored). Run `capture` right before the backend deploy and
`compare` after the migration (gate 5) and again after acceptance.

Production stays live during the release, so members may create drafts meanwhile. Each table is therefore fingerprinted
over the rows that existed at capture time (id <= captured max id). New rows are reported, not treated as changes.
STRICT tables are never modified by any MDS code path after insert; a difference there fails the gate. MEMBER tables can
legitimately be updated by members' own activity (a draft completed during the window); a difference is reported for
review with the changed-row count.
"""
import argparse
import getpass
import hashlib
import json
import sys
from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import UUID

import psycopg2
from psycopg2 import sql

STRICT = ("draft_capital_assets", "draft_ownership_baselines", "draft_transactions", "draft_transaction_assets",
          "draft_evaluation_snapshots", "draft_result_shares", "teams", "players", "draft_picks")
MEMBER = ("mock_drafts", "mock_draft_picks", "user_controlled_teams")


def _value(v):
    if isinstance(v, (datetime, date, Decimal, UUID)):
        return str(v)
    if isinstance(v, (bytes, memoryview)):
        return bytes(v).hex()
    return v


def _row_hashes(cur, table, max_id):
    cur.execute("select column_name from information_schema.columns where table_schema='public' and table_name=%s order by ordinal_position", (table,))
    cols = [r[0] for r in cur.fetchall()]
    if not cols:
        return None
    cur.execute(sql.SQL("select {} from public.{} where id <= %s order by id").format(sql.SQL(",").join(map(sql.Identifier, cols)), sql.Identifier(table)), (max_id,))
    idx = cols.index("id")
    return {row[idx]: hashlib.sha256(json.dumps([_value(v) for v in row], separators=(",", ":"), default=str).encode()).hexdigest() for row in cur}


def snapshot(cur, baseline=None):
    out = {}
    for table in STRICT + MEMBER:
        cur.execute("select to_regclass(%s)", (f"public.{table}",))
        if cur.fetchone()[0] is None:
            out[table] = {"present": False}
            continue
        cur.execute(sql.SQL("select coalesce(max(id),0), count(*) from public.{}").format(sql.Identifier(table)))
        max_id, rows = cur.fetchone()
        limit = baseline[table]["maxId"] if baseline and baseline.get(table, {}).get("present") else max_id
        hashes = _row_hashes(cur, table, limit)
        out[table] = {"present": True, "maxId": max_id, "rows": rows, "comparedMaxId": limit,
                      "sha256": hashlib.sha256("".join(f"{k}:{v}\n" for k, v in sorted(hashes.items())).encode()).hexdigest(),
                      "rowHashes": hashes}
    cur.execute("select version_num from alembic_version")
    return {"capturedAt": datetime.now(timezone.utc).isoformat(), "alembicRevision": cur.fetchone()[0], "tables": out}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["capture", "compare"])
    ap.add_argument("--out")
    ap.add_argument("--baseline")
    a = ap.parse_args()
    url = (getpass.getpass("DATABASE_URL (hidden): ") if sys.stdin.isatty() else sys.stdin.readline()).strip()
    with psycopg2.connect(url) as conn, conn.cursor() as cur:
        cur.execute("set transaction read only")
        if a.mode == "capture":
            snap = snapshot(cur)
            json.dump(snap, open(a.out, "w"), indent=1)
            print(json.dumps({"revision": snap["alembicRevision"], "tables": {t: v.get("rows") for t, v in snap["tables"].items()}}, indent=1))
            return
        base = json.load(open(a.baseline))
        now = snapshot(cur, base["tables"])
    report, failed = {}, False
    for t, b in base["tables"].items():
        n = now["tables"][t]
        if not b.get("present"):
            report[t] = "absent before"
            continue
        if not n.get("present"):
            report[t] = "TABLE MISSING"
            failed = True
            continue
        changed = [k for k, h in b["rowHashes"].items() if n["rowHashes"].get(int(k) if isinstance(k, str) else k) != h]
        status = "unchanged" if not changed else ("CHANGED" if t in STRICT else "member activity: review")
        failed |= bool(changed) and t in STRICT
        report[t] = {"status": status, "changedRows": len(changed), "newRowsSinceCapture": n["rows"] - b["rows"] + len([k for k in b["rowHashes"] if int(k) not in n["rowHashes"]])}
    print(json.dumps({"revisionBefore": base["alembicRevision"], "revisionNow": now["alembicRevision"], "tables": report, "verdict": "FAIL" if failed else "PASS"}, indent=1))
    if failed:
        sys.exit("PROTECTED DATA CHANGED: stop and roll back.")


if __name__ == "__main__":
    main()
