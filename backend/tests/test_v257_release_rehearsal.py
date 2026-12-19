"""V25.7 release rehearsal (docs/v257/V25_7_RELEASE_PLAN.md). Local only, against a disposable PostgreSQL server.

A stand-in for production is built at production's database revision (b7d41e9c2a60) and filled with real local test
data (teams, the 2027 players, draft picks, every local draft with its picks, controlled teams, draft capital and saved
browser grades). Then, as on release day:
- A1: docs/v257/release/v257_verified_backup.py backs it up, restores it into its own throwaway cluster and verifies
  it (revision and every table's row count); the throwaway cluster is deleted, the dump and manifest kept.
- A2: the real migration runs on that data; every existing row is kept and saved grades become browser originals.
- C2: docs/v257/release/v257_compare_grades.py finds an identical server grade, a server grade that differs (exit 1,
  draft id and field named), and a draft with no browser grade yet; with the difference removed it exits 0.
Everything it creates is removed again.

Usage: V257_REHEARSAL_SERVER_URL=postgresql+psycopg2://user@127.0.0.1:PORT/postgres V257_SOURCE_SQLITE=path.sqlite \
       V257_REHEARSAL_WORK=D:/LBHT/work/v257 python backend/tests/test_v257_release_rehearsal.py
"""
import gzip
import json
import os
import shutil
import subprocess
import sys

from sqlalchemy import Boolean, MetaData, create_engine, text
from sqlalchemy.engine import make_url

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SERVER = os.environ.get("V257_REHEARSAL_SERVER_URL")
SOURCE = os.environ.get("V257_SOURCE_SQLITE")
WORK = os.environ.get("V257_REHEARSAL_WORK")
if not SERVER or not SOURCE or not WORK:
    print("SKIP: set V257_REHEARSAL_SERVER_URL (disposable local PostgreSQL), V257_SOURCE_SQLITE and V257_REHEARSAL_WORK")
    sys.exit(0)
if make_url(SERVER).host not in {"127.0.0.1", "localhost", "::1"}:
    raise SystemExit("Refusing: V257_REHEARSAL_SERVER_URL must be a loopback host")
PRODUCTION, HEAD = "b7d41e9c2a60", "c4e6a8f0b2d7"
NAME = "v257_release_standin"
RELEASE = os.path.join(ROOT, "docs", "v257", "release")
results = []


def check(name, condition, detail=""):
    results.append(bool(condition))
    print(("PASS " if condition else "FAIL ") + name + (f" ({detail})" if detail and not condition else ""))


def alembic(url, *args):
    env = {**os.environ, "DATABASE_URL": url, "LBHT_LOCAL_DATABASE_MODE": ""}
    done = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=ROOT, env=env, capture_output=True, text=True)
    return done.returncode, done.stdout + done.stderr


def script(name, url, *args):
    done = subprocess.run([sys.executable, os.path.join(RELEASE, name), *args], input=url + "\n", capture_output=True, text=True, cwd=ROOT)
    return done.returncode, done.stdout + done.stderr


admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
with admin.connect() as conn:
    conn.execute(text(f"DROP DATABASE IF EXISTS {NAME} WITH (FORCE)"))
    conn.execute(text(f"CREATE DATABASE {NAME}"))
url = make_url(SERVER).set(database=NAME).render_as_string(hide_password=False)
backups = os.path.join(WORK, "backup-rehearsal")
try:
    code, out = alembic(url, "upgrade", PRODUCTION)
    check("stand-in built at production's revision", code == 0, out[-300:])
    engine = create_engine(url)
    source = create_engine(f"sqlite:///{SOURCE}")
    meta = MetaData()
    meta.reflect(bind=engine)
    copied = {}
    for table in ("teams", "players", "draft_picks", "mock_drafts", "mock_draft_picks", "user_controlled_teams", "draft_capital_assets", "draft_evaluation_snapshots"):
        target = meta.tables[table]
        with source.connect() as src:
            source_columns = [r[1] for r in src.execute(text(f"PRAGMA table_info({table})"))]
            names = [n for n in source_columns if n in target.c]
            rows = [dict(zip(names, row)) for row in src.execute(text(f"SELECT {', '.join(names)} FROM {table}"))]
        for row in rows:
            for name, value in row.items():
                kind = target.c[name].type
                if isinstance(kind, Boolean) and value is not None:
                    row[name] = bool(value)
                elif kind.__class__.__name__ == "ARRAY" and isinstance(value, str):
                    row[name] = json.loads(value)
        if rows:
            with engine.begin() as conn:
                conn.execute(target.insert(), rows)
                if "id" in target.c:
                    conn.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"))
        copied[table] = len(rows)
    # Saved browser grades, written as the V25.6 backend writes them (the local data has none).
    with engine.begin() as conn:
        drafts = conn.execute(text("SELECT id FROM mock_drafts ORDER BY id LIMIT 4")).scalars().all()
        for index, draft_id in enumerate(drafts):
            body = json.dumps([{"teamId": 10 + index, "grade": "B+", "picks": [{"pick": n, "value": 0.5 + n / 10} for n in range(3)]}], separators=(",", ":"), sort_keys=True)
            conn.execute(text(
                """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256, trade_inputs_sha256,
                   payload_json, payload_sha256) VALUES (:d, :v, :s, :t, :b, :h)"""),
                {"d": draft_id, "v": "LBHT-DRAFT-EVALUATION-2.2.0" if index % 2 == 0 else "LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE",
                 "s": f"{index:064x}", "t": f"{index + 100:064x}", "b": body, "h": f"{index + 200:064x}"})
    copied["draft_evaluation_snapshots"] = len(drafts)
    print("info: stand-in rows " + ", ".join(f"{t} {n}" for t, n in copied.items()))
    check("stand-in has drafts, picks and saved browser grades", copied["mock_drafts"] > 0 and copied["mock_draft_picks"] > 0 and copied["draft_evaluation_snapshots"] > 0)

    # ---- A1: verified backup ----
    shutil.rmtree(backups, ignore_errors=True)
    code, out = script("v257_verified_backup.py", url, "--out", backups, "--allow-local-source")
    manifests = [f for f in os.listdir(backups) if f.endswith(".manifest.json")] if os.path.isdir(backups) else []
    manifest = json.load(open(os.path.join(backups, manifests[0]))) if manifests else {}
    check("A1 backup verified: revision and every table's row count match", code == 0 and manifest.get("verified") is True
          and manifest.get("productionRevision") == PRODUCTION and manifest.get("rows", 0) > 0, out[-500:])
    check("A1 backup: dump and manifest kept, throwaway cluster deleted",
          len(os.listdir(backups)) == 2 and os.path.isfile(os.path.join(backups, manifest.get("dump", "-"))), f"{os.listdir(backups) if os.path.isdir(backups) else None}")
    check("A1 backup: the connection string is never printed", "lbht_rehearsal@" not in out and "postgresql://" not in out)
    code, out = script("v257_verified_backup.py", url, "--out", backups)
    check("A1 backup refuses a local database without the rehearsal flag", code != 0 and "not a production URL" in out)
    code, out = script("v257_verified_backup.py", url.replace(":55457/", ":6543/"), "--out", backups, "--allow-local-source")
    check("A1 backup refuses the 6543 pooler", code != 0 and "6543" in out)

    # ---- A2: the migration on real data ----
    with engine.connect() as conn:
        before = {t: conn.execute(text(f"SELECT count(*) FROM {t}")).scalar() for t in copied}
    code, out = alembic(url, "upgrade", HEAD)
    check("A2 migration on real data", code == 0 and f"Running upgrade {PRODUCTION} -> {HEAD}" in out, out[-400:])
    with engine.connect() as conn:
        after = {t: conn.execute(text(f"SELECT count(*) FROM {t}")).scalar() for t in copied}
        kinds = conn.execute(text("SELECT count(*) FROM draft_evaluation_snapshots WHERE provenance = 'MEMBER_BROWSER_ORIGINAL' AND methodology_version = evaluation_version")).scalar()
        current = conn.execute(text("SELECT version_num FROM alembic_version")).scalar()
    check("A2 every existing row kept", before == after, f"{before} vs {after}")
    check("A2 saved grades are browser originals with their own version", kinds == after["draft_evaluation_snapshots"])
    check("A2 database now at the V25.7 revision", current == HEAD)

    # ---- C2: comparison ----
    with engine.begin() as conn:
        grades = conn.execute(text("SELECT id, mock_draft_id, evaluation_version, selection_fingerprint_sha256, trade_inputs_sha256, payload_json "
                                   "FROM draft_evaluation_snapshots ORDER BY id LIMIT 2")).all()
        other = conn.execute(text("SELECT id FROM mock_drafts WHERE id NOT IN (SELECT mock_draft_id FROM draft_evaluation_snapshots) ORDER BY id LIMIT 1")).scalar()
        conn.execute(text("INSERT INTO evaluation_inventory_sets (sha256, rows_gzip, row_count) VALUES (:s, :g, 0)"), {"s": "f" * 64, "g": gzip.compress(b"[]")})

        def server_grade(draft_id, version, selection, trades, body):
            job = conn.execute(text(
                """INSERT INTO draft_evaluation_inputs (mock_draft_id, identity_sha256, selection_fingerprint_sha256, trade_inputs_sha256, job_kind,
                   methodology_version, record_gzip, record_sha256, inventory_sha256, evaluator_sha256, team_context_version, job_state)
                   VALUES (:d, :i, :s, :t, 'ORIGINAL', :v, :g, :i, :inv, :e, 'team-needs:test', 'READY') RETURNING id"""),
                {"d": draft_id, "i": os.urandom(32).hex(), "s": selection, "t": trades, "v": version, "g": gzip.compress(b"{}"), "inv": "f" * 64, "e": "e" * 64}).scalar()
            conn.execute(text(
                """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256, trade_inputs_sha256, payload_json,
                   payload_sha256, created_by, provenance, methodology_version, evaluator_sha256, inputs_id, team_context_version)
                   VALUES (:d, :v, :s, :t, :b, :h, 'server-grader', 'SERVER_VERIFIED', :v, :e, :j, 'team-needs:test')"""),
                {"d": draft_id, "v": version, "s": selection, "t": trades, "b": body, "h": "0" * 64, "e": "e" * 64, "j": job})

        same, changed = grades[0], grades[1]
        server_grade(same.mock_draft_id, same.evaluation_version, same.selection_fingerprint_sha256, same.trade_inputs_sha256, same.payload_json)
        altered = json.loads(changed.payload_json)
        altered.append({"changed": True}) if isinstance(altered, list) else altered.update(changed=True)
        server_grade(changed.mock_draft_id, changed.evaluation_version, changed.selection_fingerprint_sha256, changed.trade_inputs_sha256, json.dumps(altered))
        server_grade(other, "LBHT-DRAFT-EVALUATION-2.2.0", "1" * 64, "2" * 64, "[]")
    code, out = script("v257_compare_grades.py", url)
    check("C2 a difference is found: exit 1, draft and field named, grading-off advice", code == 1 and f"draft {changed.mock_draft_id}: first difference at" in out
          and "different: 1" in out and "identical: 1" in out and "DIFFERENCES FOUND" in out, out[-600:])
    check("C2 a server grade with no browser grade is counted, not judged", "without a browser grade yet (the member has not opened Results): 1" in out)
    check("C2 the queue is summarised", "ORIGINAL READY: 3" in out)
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM draft_evaluation_snapshots WHERE provenance = 'SERVER_VERIFIED' AND mock_draft_id = :d"), {"d": changed.mock_draft_id})
    code, out = script("v257_compare_grades.py", url)
    check("C2 all identical: exit 0", code == 0 and "Every compared grade is identical." in out and "different: 0" in out, out[-400:])
    with engine.connect() as conn:
        check("C2 the comparison wrote nothing", conn.execute(text("SELECT count(*) FROM draft_evaluation_snapshots WHERE provenance = 'SERVER_VERIFIED'")).scalar() == 2)
    engine.dispose()
finally:
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {NAME} WITH (FORCE)"))
    admin.dispose()
    shutil.rmtree(backups, ignore_errors=True)
passed = sum(results)
print(f"V25.7 release rehearsal: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
