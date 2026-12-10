"""V25.6 rollback helper: export / restore uploaded scouting images (table scouting_media_assets).

    python v256_media_rows.py export  --file D:/LBHT/Backups/V25_6/scouting_media_assets.copy
    python v256_media_rows.py restore --file D:/LBHT/Backups/V25_6/scouting_media_assets.copy

Export BEFORE `alembic downgrade e3a9c5d7f1b8` (the downgrade drops the table). Restore after re-upgrading to
b7d41e9c2a60. Image *references* (organization logo_url, analyst avatar_url) live in other tables and are kept by the
downgrade, so after a restore every reference resolves again. The URL is read at a hidden prompt and never printed.
"""
import argparse
import getpass
import hashlib
import sys

import psycopg2

TABLE = "public.scouting_media_assets"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["export", "restore"])
    ap.add_argument("--file", required=True)
    a = ap.parse_args()
    url = (getpass.getpass("DATABASE_URL (hidden): ") if sys.stdin.isatty() else sys.stdin.readline()).strip()
    with psycopg2.connect(url) as conn, conn.cursor() as cur:
        if a.mode == "export":
            cur.execute(f"select count(*), coalesce(md5(string_agg(sha256, '' order by id)), '') from {TABLE}")
            rows, digest = cur.fetchone()
            with open(a.file, "wb") as fh:
                cur.copy_expert(f"copy {TABLE} to stdout with (format binary)", fh)
            sha = hashlib.sha256(open(a.file, "rb").read()).hexdigest()
            print(f"exported {rows} image(s); content digest {digest}; file sha256 {sha}")
            return
        cur.execute(f"select count(*), count(*) filter (where encode(sha256(data), 'hex') <> sha256) from {TABLE}")
        if cur.fetchone()[0]:
            sys.exit("Table already holds images; restore refuses to overwrite.")
        with open(a.file, "rb") as fh:
            cur.copy_expert(f"copy {TABLE} from stdin with (format binary)", fh)
        cur.execute(f"select count(*), coalesce(md5(string_agg(sha256, '' order by id)), '') from {TABLE}")
        rows, digest = cur.fetchone()
        cur.execute(f"select count(*) from {TABLE} where encode(sha256(data), 'hex') <> sha256")
        if cur.fetchone()[0]:
            sys.exit("Restored image bytes do not match their recorded SHA-256; rolling back the restore.")
        print(f"restored {rows} image(s); content digest {digest} (must equal the export digest)")


if __name__ == "__main__":
    main()
