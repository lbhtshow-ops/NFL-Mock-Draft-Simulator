"""Transactional BETA-13 Gate 5 inventory synchronization (four owner-authorized additions).

Derived from the approved BETA-09B3D materializer (materialize_beta09b3c_inventory.py, unchanged).
This tool writes only the missing Gate 5 rows to ``public.players``. It never updates or deletes an
existing player and never writes canonical FIE, scouting, contributor, draft, trade, projection or
historical snapshot data. It refuses to run unless the database already holds the complete pre-Gate-5
application inventory (the BETA-09B3C activation), so it can only be applied at the intended point.

Production use is a separately authorized owner step (see the V25 release plan).
"""

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import json
import os
import re
import socket
import sys
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import psycopg2
from psycopg2 import sql

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.apps.application_inventory_2027 import runtime_inventory_rows
from backend.apps.application_prospect_reference import resolve_application_prospect_ref

PACKAGE = ROOT / "frontend" / "data" / "beta13-gate5-inventory-additions.json"
EXPECTED_PACKAGE_SHA256 = "1A8C297E314F2ED8A73FBD4EBF37BC26F726D4DD056B060455238BDCC6BF24F6"
EXPECTED_ROWS = 4
REHEARSAL_NAME = re.compile(r"^lbht_beta13_inventory_rehearsal_\d{14}$")
PROTECTED_TABLES = (
    "draft_picks", "mock_drafts", "mock_draft_picks", "user_controlled_teams",
    "draft_capital_assets", "draft_ownership_baselines", "draft_transactions",
    "draft_transaction_assets", "draft_result_shares", "lbht_promotions",
    "scouting_contributor_organizations", "scouting_contributors",
    "contributor_scouting_reports", "contributor_scouting_report_revisions",
    "contributor_evidence_submissions", "contributor_scouting_audit", "teams",
    "fie_prospect_fact_projections",
)


def _json_value(value):
    if isinstance(value, (datetime, date, Decimal, UUID)):
        return str(value)
    if isinstance(value, bytes):
        return value.hex()
    return value


def _sha(path: Path) -> str:
    # V49: hash the LF-normalized content, so a Windows checkout (core.autocrlf, CRLF working copy)
    # of the approved package is accepted while any content change is still refused.
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest().upper()


def _fingerprint_rows(cursor, table: str) -> dict:
    cursor.execute(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_schema='public' AND table_name=%s ORDER BY ordinal_position",
        (table,),
    )
    columns = [row[0] for row in cursor.fetchall()]
    if not columns:
        return {"present": False, "rows": 0, "sha256": None}
    order = "id" if "id" in columns else columns[0]
    cursor.execute(
        sql.SQL("SELECT {} FROM public.{} ORDER BY {}").format(
            sql.SQL(",").join(map(sql.Identifier, columns)),
            sql.Identifier(table),
            sql.Identifier(order),
        )
    )
    digest = hashlib.sha256()
    count = 0
    for row in cursor:
        payload = json.dumps(
            [_json_value(value) for value in row],
            ensure_ascii=False,
            separators=(",", ":"),
            default=str,
        ).encode("utf-8")
        digest.update(payload + b"\n")
        count += 1
    return {"present": True, "rows": count, "sha256": digest.hexdigest().upper()}


def _player_rows(cursor) -> list[dict]:
    cursor.execute(
        "SELECT id,name,position,college,rank,year FROM public.players "
        "WHERE year=2027 ORDER BY id"
    )
    return [
        {"id": row[0], "name": row[1], "position": row[2], "college": row[3], "rank": row[4], "year": row[5]}
        for row in cursor.fetchall()
    ]


def _ref(row: dict) -> str | None:
    return resolve_application_prospect_ref(
        year=row["year"], name=row["name"], position=row["position"], college=row["college"]
    )


def _catalog_contract() -> tuple[list[dict], set[str]]:
    if _sha(PACKAGE) != EXPECTED_PACKAGE_SHA256:
        raise RuntimeError("BETA-13 Gate 5 package hash does not match the prepared release")
    package = json.loads(PACKAGE.read_text(encoding="utf-8"))
    package_rows = package.get("rows")
    if package.get("canonicalIdentityAuthority") is not False or not isinstance(package_rows, list) or len(package_rows) != EXPECTED_ROWS:
        raise RuntimeError("BETA-13 Gate 5 package contract is invalid")
    package_refs = {row.get("applicationProspectRef") for row in package_rows}
    if None in package_refs or len(package_refs) != EXPECTED_ROWS:
        raise RuntimeError("BETA-13 Gate 5 package references are incomplete or duplicated")
    prepared = runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=True)
    selected = [row for row in prepared if row["application_prospect_ref"] in package_refs]
    if len(selected) != EXPECTED_ROWS or {row["application_prospect_ref"] for row in selected} != package_refs:
        raise RuntimeError("Prepared runtime inventory does not map exactly to the Gate 5 package")
    prerequisite = {row["application_prospect_ref"] for row in runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=False)}
    if prerequisite & package_refs:
        raise RuntimeError("Gate 5 additions overlap the existing inventory")
    return selected, package_refs, prerequisite


def _connection_from_environment():
    required = ("PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD")
    missing = [name for name in required if not os.environ.get(name)]
    if missing:
        raise RuntimeError("Missing database environment settings: " + ", ".join(missing))
    return psycopg2.connect(
        host=os.environ["PGHOST"], port=int(os.environ["PGPORT"]),
        dbname=os.environ["PGDATABASE"], user=os.environ["PGUSER"],
        password=os.environ["PGPASSWORD"], sslmode=os.environ.get("PGSSLMODE", "prefer"),
        connect_timeout=10, application_name="lbht-beta13-gate5-inventory-sync",
    )


def _loopback_endpoint(address: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    """Return an exact loopback host, accepting PostgreSQL's /32 or /128 text."""
    value = str(address or "").strip()
    try:
        interface = ipaddress.ip_interface(value if "/" in value else value + ("/128" if ":" in value else "/32"))
    except ValueError:
        return None
    if interface.network.prefixlen != interface.max_prefixlen or not interface.ip.is_loopback:
        return None
    return interface.ip


def _is_expected_rehearsal_loopback(address: str, configured_host: str) -> bool:
    endpoint = _loopback_endpoint(address)
    if endpoint is None:
        return False
    host = str(configured_host or "").strip().lower()
    if host == "localhost":
        return True
    try:
        return endpoint == ipaddress.ip_address(host)
    except ValueError:
        return False


def run(args) -> dict:
    selected, package_refs, prerequisite_refs = _catalog_contract()
    connection = _connection_from_environment()
    try:
        connection.autocommit = False
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT current_database(),current_user,COALESCE(inet_server_addr()::text,'local'),inet_server_port()"
            )
            database, user, address, port = cursor.fetchone()
            if database != args.expected_database:
                raise RuntimeError("Authenticated database does not match --expected-database")
            configured_host = os.environ["PGHOST"]
            local_endpoint = _loopback_endpoint(address) is not None
            expected_rehearsal_endpoint = _is_expected_rehearsal_loopback(address, configured_host)
            if args.scope == "rehearsal":
                if not expected_rehearsal_endpoint or not REHEARSAL_NAME.fullmatch(database):
                    raise RuntimeError("Rehearsal requires a loopback database with the approved disposable name")
            elif local_endpoint or configured_host.lower() == "localhost":
                raise RuntimeError("Production scope refuses a loopback database")
            if args.mode == "apply" and args.confirmation != f"SYNC BETA13 GATE5 INVENTORY INTO {database}":
                raise RuntimeError("Exact materialization confirmation was not supplied")

            cursor.execute("LOCK TABLE public.players IN SHARE ROW EXCLUSIVE MODE")
            before_players = _player_rows(cursor)
            before_by_ref: dict[str, list[dict]] = {}
            for row in before_players:
                before_by_ref.setdefault(_ref(row), []).append(row)
            duplicate_refs = sorted(ref for ref, rows in before_by_ref.items() if ref and len(rows) > 1)
            if duplicate_refs:
                raise RuntimeError(f"Database has {len(duplicate_refs)} duplicate application references")
            protected_before = {table: _fingerprint_rows(cursor, table) for table in PROTECTED_TABLES}
            cursor.execute(
                "SELECT relrowsecurity,relacl::text FROM pg_class "
                "WHERE oid='public.players'::regclass"
            )
            security_before = cursor.fetchone()

            missing_prerequisite = sorted(prerequisite_refs - set(before_by_ref))
            if missing_prerequisite:
                raise RuntimeError(f"Database lacks {len(missing_prerequisite)} pre-Gate-5 inventory references; sync refused")
            additions = [row for row in selected if row["application_prospect_ref"] not in before_by_ref]
            conflicts = []
            for row in selected:
                existing = before_by_ref.get(row["application_prospect_ref"])
                if existing and len(existing) != 1:
                    conflicts.append(row["application_prospect_ref"])
            if conflicts:
                raise RuntimeError("Expansion references do not resolve uniquely")

            inserted = 0
            if args.mode == "apply":
                for row in additions:
                    cursor.execute(
                        "INSERT INTO public.players(name,position,college,rank,year) VALUES(%s,%s,%s,%s,%s)",
                        (row["name"], row["position"], row["college"], row["rank"], row["year"]),
                    )
                    inserted += 1
                if args.inject_failure:
                    raise RuntimeError("Injected failure after inserts; transaction must roll back")

            after_players = _player_rows(cursor)
            after_by_ref = {_ref(row): row for row in after_players if _ref(row)}
            if args.mode == "apply":
                if any(after_players[index] != row for index, row in enumerate(before_players)):
                    raise RuntimeError("A pre-existing player row changed")
                if not package_refs.issubset(after_by_ref):
                    raise RuntimeError("Materialized package is incomplete")
            protected_after = {table: _fingerprint_rows(cursor, table) for table in PROTECTED_TABLES}
            if protected_before != protected_after:
                raise RuntimeError("Protected draft, trade, scouting, contributor, promotion, or team data changed")
            cursor.execute(
                "SELECT relrowsecurity,relacl::text FROM pg_class WHERE oid='public.players'::regclass"
            )
            if cursor.fetchone() != security_before:
                raise RuntimeError("players security boundary changed")

            result = {
                "contract": "LBHT_BETA13_GATE5_INVENTORY_SYNC_V1",
                "mode": args.mode,
                "scope": args.scope,
                "database": database,
                "user": user,
                "serverAddress": address,
                "serverPort": port,
                "packageSha256": EXPECTED_PACKAGE_SHA256,
                "canonicalFieMutation": False,
                "expectedPackageRows": EXPECTED_ROWS,
                "before2027Players": len(before_players),
                "plannedAdditions": len(additions),
                "inserted": inserted,
                "after2027Players": len(after_players),
                "packageRefsPresent": len(package_refs & set(after_by_ref)),
                "protectedFingerprintsUnchanged": protected_before == protected_after,
                "securityBoundaryUnchanged": True,
                "idempotent": args.mode == "apply" and len(additions) == 0,
            }
            if args.mode == "inspect":
                connection.rollback()
            else:
                connection.commit()
            return result
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("inspect", "apply"), required=True)
    parser.add_argument("--scope", choices=("rehearsal", "production"), required=True)
    parser.add_argument("--expected-database", required=True)
    parser.add_argument("--confirmation")
    parser.add_argument("--inject-failure", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--output")
    args = parser.parse_args()
    try:
        result = run(args)
        payload = json.dumps(result, indent=2, sort_keys=True)
        print(payload)
        if args.output:
            Path(args.output).write_text(payload + "\n", encoding="utf-8")
        return 0
    except Exception as error:
        print(f"BETA-13 Gate 5 inventory sync stopped safely: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
