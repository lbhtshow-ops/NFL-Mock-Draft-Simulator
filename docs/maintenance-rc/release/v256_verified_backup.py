"""V25.6 release gate: take a FRESH production backup and prove it restores. OWNER RUNS THIS; it is never run by Claude.

What it does:
  1. Prompts for the production DATABASE_URL at a hidden prompt (never printed, logged or written).
  2. pg_dump (PostgreSQL 17 client inside the local v255-forge-pg container) -> custom-format dump on D:.
  3. Restores the dump into a NEW database on the disposable local rehearsal cluster (127.0.0.1:55441).
  4. Compares the alembic revision and per-table row counts (public schema) between production and the restore.
  5. Writes a manifest (SHA-256 of the dump, counts, revision, timestamp) next to the dump.
The backup counts as verified only if every compared count and the revision match.

    python v256_verified_backup.py --out "D:/LBHT/Backups/V25_6"
"""
import argparse
import datetime as dt
import getpass
import hashlib
import json
import os
import subprocess
import sys
from urllib.parse import urlparse

CONTAINER = "v255-forge-pg"


def run(cmd, env=None, capture=True):
    result = subprocess.run(cmd, env=env, capture_output=capture, text=True)
    if result.returncode != 0:
        raise SystemExit(f"Command failed ({cmd[0]} ... exit {result.returncode}). Output withheld in case it contains connection details.")
    return result.stdout


def counts_sql():
    return ("select string_agg(format('%s=%s', t.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t.relname), false, true, '')))[1]::text), ',' order by t.relname) "
            "from pg_class t join pg_namespace n on n.oid = t.relnamespace where n.nspname = 'public' and t.relkind = 'r'")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    # Hidden console prompt for the owner; a piped value (rehearsal only) is read without echo as well.
    url = (getpass.getpass("Production DATABASE_URL (hidden): ") if sys.stdin.isatty() else sys.stdin.readline()).strip()
    parsed = urlparse(url)
    if parsed.hostname in (None, "127.0.0.1", "localhost"):
        raise SystemExit("That is not a production URL.")
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    os.makedirs(args.out, exist_ok=True)
    dump_name = f"mds-production-{stamp}.dump"
    env = {**os.environ, "PGURL": url}
    # The URL is passed to the container through an environment variable, never on a command line.
    run(["docker", "exec", "-e", "PGURL", CONTAINER, "sh", "-c", f'pg_dump --format=custom --no-owner --no-privileges --dbname="$PGURL" --file=/tmp/{dump_name}'], env=env)
    prod_rev = run(["docker", "exec", "-e", "PGURL", CONTAINER, "sh", "-c", 'psql "$PGURL" -Atc "select version_num from alembic_version"'], env=env).strip()
    prod_counts = run(["docker", "exec", "-e", "PGURL", CONTAINER, "sh", "-c", f'psql "$PGURL" -Atc "{counts_sql()}"'], env=env).strip()
    local_path = os.path.join(args.out, dump_name)
    run(["docker", "cp", f"{CONTAINER}:/tmp/{dump_name}", local_path])
    restore_db = f"lbht_backup_verify_{stamp.lower()}"
    run(["docker", "exec", CONTAINER, "sh", "-c", f'psql -U "$POSTGRES_USER" -d postgres -qc "create database {restore_db}"'])
    for role in ("anon", "authenticated", "service_role"):
        subprocess.run(["docker", "exec", CONTAINER, "sh", "-c", f'psql -U "$POSTGRES_USER" -d postgres -qc "create role {role} nologin"'], capture_output=True)
    subprocess.run(["docker", "exec", CONTAINER, "sh", "-c", f'pg_restore -U "$POSTGRES_USER" --no-owner --no-privileges -d {restore_db} /tmp/{dump_name}'], capture_output=True)
    run(["docker", "exec", CONTAINER, "rm", "-f", f"/tmp/{dump_name}"])
    restored_rev = run(["docker", "exec", CONTAINER, "sh", "-c", f'psql -U "$POSTGRES_USER" -d {restore_db} -Atc "select version_num from alembic_version"']).strip()
    restored_counts = run(["docker", "exec", CONTAINER, "sh", "-c", f'psql -U "$POSTGRES_USER" -d {restore_db} -Atc "{counts_sql()}"']).strip()
    parse = lambda s: dict(item.split("=", 1) for item in s.split(",") if "=" in item)
    p, r = parse(prod_counts), parse(restored_counts)
    mismatches = sorted(k for k in set(p) | set(r) if p.get(k) != r.get(k))
    sha = hashlib.sha256(open(local_path, "rb").read()).hexdigest()
    manifest = {"createdAt": stamp, "dump": dump_name, "sha256": sha, "bytes": os.path.getsize(local_path),
                "productionRevision": prod_rev, "restoredRevision": restored_rev, "tables": len(p),
                "rowCountMismatches": mismatches, "restoreDatabase": restore_db,
                "verified": prod_rev == restored_rev and not mismatches}
    json.dump(manifest, open(local_path + ".manifest.json", "w"), indent=2)
    print(json.dumps({k: manifest[k] for k in ("dump", "sha256", "productionRevision", "tables", "rowCountMismatches", "verified")}, indent=2))
    if not manifest["verified"]:
        sys.exit("BACKUP NOT VERIFIED: do not proceed with the migration.")


if __name__ == "__main__":
    main()
