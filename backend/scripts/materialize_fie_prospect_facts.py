"""BETA-13 server-side delivery, step 2 of 2: incremental materialization into fie_prospect_fact_projections.

Usage:
    python backend/scripts/materialize_fie_prospect_facts.py <fie_prospect_facts.jsonl> <database_url> [--prune] [--dry-run]

Reads FIE canonical records produced by frontend/scripts/runBeta13FIEFactRecordExport.mjs (private root) and
upserts them by content hash: unchanged records are not rewritten; changed records replace the projection row;
--prune removes rows whose prospect no longer has a record. Prints counts only (no provider values).
Refuses a remote database unless LBHT_FACTS_MATERIALIZE_REMOTE=YES (production writes are owner-authorized only).
Exit 0 on success, 1 on any validation or database error (the transaction is rolled back).
"""
from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timezone

import sqlalchemy as sa

REF = re.compile(r"^app-prospect:\d{4}:[a-z0-9-]{1,120}(?::[a-z0-9-]{1,40})?$")
REQUIRED = ("canonical_record_id", "target_contract", "contract_version", "record_payload", "content_hash", "attribution", "publication_scope", "materialized_at")
TABLE = sa.table(
    "fie_prospect_fact_projections",
    sa.column("application_prospect_ref"), sa.column("fie_record_id"), sa.column("fie_contract"), sa.column("fie_contract_version"),
    sa.column("content_hash"), sa.column("payload_json"), sa.column("attribution"), sa.column("publication_scope"),
    sa.column("observed_through"), sa.column("materialized_at"), sa.column("updated_at"),
)


def _ts(value):
    if not value:
        return None
    return datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def load_records(path):
    records = {}
    with open(path, encoding="utf-8") as handle:
        for number, line in enumerate(handle, 1):
            if not line.strip():
                continue
            record = json.loads(line)
            missing = [k for k in REQUIRED if record.get(k) in (None, "")]
            ref = (record.get("record_payload") or {}).get("applicationProspectRef", "")
            if missing or not REF.match(str(ref)) or not re.fullmatch(r"[0-9a-f]{64}", str(record.get("content_hash"))):
                raise ValueError(f"line {number}: invalid record ({missing or 'reference or hash'})")
            if ref in records:
                raise ValueError(f"line {number}: duplicate prospect {ref}")
            records[ref] = record
    return records


def materialize(records, url, prune=False, dry_run=False):
    local = re.search(r"(sqlite:|@(127\.0\.0\.1|localhost|\[::1\])[:/])", url) is not None
    if not local and os.getenv("LBHT_FACTS_MATERIALIZE_REMOTE") != "YES":
        raise PermissionError("Refusing a non-local database (set LBHT_FACTS_MATERIALIZE_REMOTE=YES only with owner authorization)")
    engine = sa.create_engine(url)
    counts = {"inserted": 0, "updated": 0, "unchanged": 0, "pruned": 0}
    now = datetime.now(timezone.utc)
    with engine.begin() as conn:
        # A row is unchanged only when its hash AND its stored payload match, so a damaged row is rewritten.
        existing = {row.application_prospect_ref: (row.content_hash, row.payload_json) for row in conn.execute(sa.select(TABLE.c.application_prospect_ref, TABLE.c.content_hash, TABLE.c.payload_json))}
        for ref, record in records.items():
            values = dict(
                fie_record_id=record["canonical_record_id"], fie_contract=record["target_contract"], fie_contract_version=record["contract_version"],
                content_hash=record["content_hash"], payload_json=json.dumps(record["record_payload"], separators=(",", ":")),
                attribution=record["attribution"], publication_scope=record["publication_scope"],
                observed_through=_ts(record.get("observed_through")), materialized_at=_ts(record["materialized_at"]), updated_at=now,
            )
            if ref not in existing:
                counts["inserted"] += 1
                if not dry_run:
                    conn.execute(sa.insert(TABLE).values(application_prospect_ref=ref, **values))
            elif existing[ref] != (record["content_hash"], values["payload_json"]):
                counts["updated"] += 1
                if not dry_run:
                    conn.execute(sa.update(TABLE).where(TABLE.c.application_prospect_ref == ref).values(**values))
            else:
                counts["unchanged"] += 1
        if prune:
            stale = sorted(set(existing) - set(records))
            counts["pruned"] = len(stale)
            if stale and not dry_run:
                conn.execute(sa.delete(TABLE).where(TABLE.c.application_prospect_ref.in_(stale)))
    return counts


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 1
    try:
        records = load_records(argv[1])
        counts = materialize(records, argv[2], prune="--prune" in argv, dry_run="--dry-run" in argv)
    except Exception as error:  # noqa: BLE001 - report and fail closed
        print(json.dumps({"status": "FAILED", "error": f"{type(error).__name__}: {error}"}))
        return 1
    print(json.dumps({"status": "DRY_RUN" if "--dry-run" in argv else "MATERIALIZED", "records": len(records), **counts}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
