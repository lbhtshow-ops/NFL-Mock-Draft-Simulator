"""V25.7 release step A1: take a FRESH production backup and prove it restores. OWNER RUNS THIS against production.

What it does:
  1. Prompts for the production DATABASE_URL at a hidden prompt (never printed, logged, written or put on a command
     line: the PostgreSQL tools get it through PG* environment variables of their own process only).
  2. pg_dump (PostgreSQL 17 tools on D:) -> custom-format dump in --out.
  3. Starts a throwaway PostgreSQL cluster under --out, restores the dump into it, then compares the alembic revision
     and the row count of every table in the public schema with production.
  4. Writes a manifest (SHA-256 of the dump, counts, revision, time) next to the dump, stops the throwaway cluster
     and deletes it. The dump and the manifest stay.
The backup counts as verified only if the revision and every table's row count match. Nothing in production is
changed: the script only reads.

    python docs/v257/release/v257_verified_backup.py --out D:/LBHT/Backups/V25_7

Use the direct connection (port 5432), not the 6543 transaction pooler, which pg_dump cannot use.
Rehearsal only: --allow-local-source accepts a local database, and the URL may be piped on standard input.
"""
import argparse
import datetime as dt
import getpass
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from urllib.parse import parse_qs, unquote, urlparse

DEFAULT_PG_BIN = r"D:\Program Files\PostgreSQL\17\bin"
VERIFY_PORT = 55471
SUPABASE_ROLES = ("anon", "authenticated", "service_role", "authenticator", "supabase_admin")


def tool(bin_dir, name):
    path = os.path.join(bin_dir, name + (".exe" if os.name == "nt" else ""))
    if not os.path.isfile(path):
        raise SystemExit(f"PostgreSQL tool not found: {path} (use --pg-bin)")
    return path


def run(cmd, env=None, check=True):
    result = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if check and result.returncode != 0:
        raise SystemExit(f"Command failed ({os.path.basename(cmd[0])}, exit {result.returncode}). Output withheld in case it contains connection details.")
    return result


def libpq_env(url):
    """PG* variables for the PostgreSQL tools, so the URL never appears on a command line."""
    parsed = urlparse(url.replace("postgresql+psycopg2://", "postgresql://", 1))
    if parsed.scheme not in ("postgresql", "postgres") or not parsed.hostname:
        raise SystemExit("That does not look like a PostgreSQL URL.")
    env = {key: value for key, value in os.environ.items() if not key.startswith("PG")}
    env.update(PGHOST=parsed.hostname, PGPORT=str(parsed.port or 5432), PGDATABASE=unquote(parsed.path.lstrip("/")) or "postgres",
               PGCONNECT_TIMEOUT="20")
    if parsed.username:
        env["PGUSER"] = unquote(parsed.username)
    if parsed.password:
        env["PGPASSWORD"] = unquote(parsed.password)
    sslmode = parse_qs(parsed.query).get("sslmode")
    if sslmode:
        env["PGSSLMODE"] = sslmode[0]
    return parsed, env


def counts_sql():
    return ("select coalesce(string_agg(format('%s=%s', t.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t.relname), false, true, '')))[1]::text), ',' order by t.relname), '') "
            "from pg_class t join pg_namespace n on n.oid = t.relnamespace where n.nspname = 'public' and t.relkind in ('r', 'p')")


def parse_counts(text):
    return dict(item.split("=", 1) for item in text.split(",") if "=" in item)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True)
    parser.add_argument("--pg-bin", default=DEFAULT_PG_BIN)
    parser.add_argument("--verify-port", type=int, default=VERIFY_PORT)
    parser.add_argument("--allow-local-source", action="store_true", help="rehearsal only")
    args = parser.parse_args()
    pg_dump, pg_restore, psql = (tool(args.pg_bin, n) for n in ("pg_dump", "pg_restore", "psql"))
    initdb, pg_ctl = tool(args.pg_bin, "initdb"), tool(args.pg_bin, "pg_ctl")

    url = (getpass.getpass("Production DATABASE_URL, direct port 5432 (hidden): ") if sys.stdin.isatty() else sys.stdin.readline()).strip()
    parsed, source_env = libpq_env(url)
    del url
    if parsed.hostname in ("127.0.0.1", "localhost", "::1") and not args.allow_local_source:
        raise SystemExit("That is not a production URL.")
    if parsed.port == 6543:
        raise SystemExit("Port 6543 is the transaction pooler; pg_dump needs the direct connection (port 5432).")

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    os.makedirs(args.out, exist_ok=True)
    dump_name = f"mds-production-{stamp}.dump"
    dump_path = os.path.join(args.out, dump_name)
    print("Reading the production revision and row counts...")
    prod_rev = run([psql, "-X", "-Atc", "select version_num from alembic_version"], env=source_env).stdout.strip()
    prod_counts = parse_counts(run([psql, "-X", "-Atc", counts_sql()], env=source_env).stdout.strip())
    print(f"Production revision {prod_rev}, {len(prod_counts)} tables. Dumping (this can take a few minutes)...")
    run([pg_dump, "--format=custom", "--no-owner", "--no-privileges", f"--file={dump_path}"], env=source_env)
    after_counts = parse_counts(run([psql, "-X", "-Atc", counts_sql()], env=source_env).stdout.strip())
    changed_during_dump = sorted(k for k in set(prod_counts) | set(after_counts) if prod_counts.get(k) != after_counts.get(k))
    del source_env

    cluster = os.path.join(args.out, f"verify-cluster-{stamp}")
    local_env = {key: value for key, value in os.environ.items() if not key.startswith("PG")}
    local_env.update(PGHOST="127.0.0.1", PGPORT=str(args.verify_port), PGUSER="lbht_verify", PGDATABASE="postgres")
    print("Restoring into a throwaway local database to prove the backup works...")
    run([initdb, "-D", cluster, "-U", "lbht_verify", "-A", "trust", "-E", "UTF8", "--no-locale"])
    subprocess.run([pg_ctl, "-D", cluster, "-o", f"-p {args.verify_port} -c listen_addresses=127.0.0.1", "-l", os.path.join(cluster, "server.log"), "-w", "start"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    try:
        for _ in range(30):
            if run([psql, "-X", "-Atc", "select 1"], env=local_env, check=False).returncode == 0:
                break
            time.sleep(1)
        for role in SUPABASE_ROLES:
            run([psql, "-X", "-qc", f"create role {role} nologin"], env=local_env, check=False)
        run([psql, "-X", "-qc", "create database lbht_restore"], env=local_env)
        restore_env = {**local_env, "PGDATABASE": "lbht_restore"}
        # Supabase's own schemas and extensions do not exist locally; those errors are expected. Only the public
        # schema's tables and the revision are compared below.
        run([pg_restore, "--no-owner", "--no-privileges", "-d", "lbht_restore", dump_path], env=restore_env, check=False)
        restored_rev = run([psql, "-X", "-Atc", "select version_num from alembic_version"], env=restore_env).stdout.strip()
        restored_counts = parse_counts(run([psql, "-X", "-Atc", counts_sql()], env=restore_env).stdout.strip())
    finally:
        subprocess.run([pg_ctl, "-D", cluster, "-m", "fast", "-w", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
        shutil.rmtree(cluster, ignore_errors=True)

    mismatches = sorted(k for k in set(prod_counts) | set(restored_counts) if prod_counts.get(k) != restored_counts.get(k))
    with open(dump_path, "rb") as handle:
        sha = hashlib.sha256(handle.read()).hexdigest()
    manifest = {"createdAt": stamp, "dump": dump_name, "sha256": sha, "bytes": os.path.getsize(dump_path),
                "productionRevision": prod_rev, "restoredRevision": restored_rev, "tables": len(prod_counts),
                "rows": sum(int(v) for v in prod_counts.values()), "rowCountMismatches": mismatches,
                "changedDuringDump": changed_during_dump,
                "verified": bool(prod_rev) and prod_rev == restored_rev and not mismatches and bool(prod_counts)}
    with open(dump_path + ".manifest.json", "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, indent=2)
    print(json.dumps({k: manifest[k] for k in ("dump", "sha256", "productionRevision", "tables", "rows", "rowCountMismatches", "changedDuringDump", "verified")}, indent=2))
    if not manifest["verified"]:
        if changed_during_dump:
            print("Members changed data while the backup ran; run it again at a quieter moment.")
        sys.exit("BACKUP NOT VERIFIED: do not run the migration.")
    print("Backup verified. It is safe to continue with the migration (step A2).")


if __name__ == "__main__":
    main()
