"""V25.7 migration c4e6a8f0b2d7 and durable grading queue, against a disposable local PostgreSQL server.

Usage: V257_REHEARSAL_SERVER_URL=postgresql+psycopg2://user@127.0.0.1:PORT/postgres python backend/tests/test_v257_server_grading_queue.py
The test creates and drops its own databases on that server and refuses any non-loopback host.
"""
import gzip
import os
import subprocess
import sys
import traceback
import threading
from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
SERVER = os.environ.get("V257_REHEARSAL_SERVER_URL")
if not SERVER:
    print("SKIP: set V257_REHEARSAL_SERVER_URL to a disposable local PostgreSQL server")
    sys.exit(0)
if make_url(SERVER).host not in {"127.0.0.1", "localhost", "::1"}:
    raise SystemExit("Refusing: V257_REHEARSAL_SERVER_URL must be a loopback host")
os.environ.setdefault("DATABASE_URL", SERVER)
from backend.apps import evaluation_jobs as jobs  # noqa: E402

PREVIOUS, HEAD = "b7d41e9c2a60", "c4e6a8f0b2d7"
results = []


def check(name, condition):
    results.append((name, bool(condition)))
    print(("PASS " if condition else "FAIL ") + name)


def fresh_database(name):
    admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)"))
        conn.execute(text(f"CREATE DATABASE {name}"))
    admin.dispose()
    return make_url(SERVER).set(database=name).render_as_string(hide_password=False)


def drop_database(name):
    admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)"))
    admin.dispose()


def alembic(url, *args):
    env = {**os.environ, "DATABASE_URL": url, "LBHT_LOCAL_DATABASE_MODE": ""}
    done = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=ROOT, env=env, capture_output=True, text=True)
    return done.returncode, done.stdout + done.stderr


def seed_draft(conn, name="Test draft"):
    return conn.execute(text("INSERT INTO mock_drafts (name, num_rounds, year) VALUES (:n, 7, 2027) RETURNING id"), {"n": name}).scalar()


def seed_job(conn, draft_id, identity="a" * 64, kind="ORIGINAL", methodology="LBHT-DRAFT-EVALUATION-2.2.0", due=None):
    inventory = gzip.compress(b"[]")
    conn.execute(text("INSERT INTO evaluation_inventory_sets (sha256, rows_gzip, row_count) VALUES (:s, :g, 0) ON CONFLICT DO NOTHING"),
                 {"s": "f" * 64, "g": inventory})
    return conn.execute(text(
        """
        INSERT INTO draft_evaluation_inputs (mock_draft_id, identity_sha256, selection_fingerprint_sha256, trade_inputs_sha256,
          job_kind, methodology_version, record_gzip, record_sha256, inventory_sha256, evaluator_sha256, team_context_version,
          next_attempt_at)
        VALUES (:d, :i, :i, :t, :k, :m, :g, :rs, :inv, :e, 'needs-2026-w15', COALESCE(:due, now())) RETURNING id
        """
    ), {"d": draft_id, "i": identity, "t": "b" * 64, "k": kind, "m": methodology, "g": gzip.compress(b"{}"), "rs": "c" * 64,
        "inv": "f" * 64, "e": "e" * 64, "due": due}).scalar()


completed = False
try:
    # 1. Upgrade keeps an existing browser grade and gives it the right provenance.
    url = fresh_database("v257_migration")
    code, out = alembic(url, "upgrade", PREVIOUS)
    check("upgrade to the production head", code == 0)
    engine = create_engine(url)
    with engine.begin() as conn:
        draft = seed_draft(conn)
        conn.execute(text(
            """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256,
               trade_inputs_sha256, payload_json, payload_sha256) VALUES (:d, 'LBHT-DRAFT-EVALUATION-2.2.0', :s, :t, '[]', :p)"""
        ), {"d": draft, "s": "1" * 64, "t": "2" * 64, "p": "3" * 64})
    code, out = alembic(url, "upgrade", HEAD)
    check("upgrade to V25.7", code == 0)
    with engine.connect() as conn:
        row = conn.execute(text("SELECT provenance, methodology_version, payload_json FROM draft_evaluation_snapshots")).one()
        check("existing grade kept as MEMBER_BROWSER_ORIGINAL 2.2.0", tuple(row) == ("MEMBER_BROWSER_ORIGINAL", "LBHT-DRAFT-EVALUATION-2.2.0", "[]"))
        check("completed_at added, null for existing drafts", conn.execute(text("SELECT completed_at FROM mock_drafts")).scalar() is None)
    # The V25.6 backend stays live for a few minutes after the migration; its browser-grade save (no
    # methodology_version, no provenance) must still work, and the row must carry its own version.
    with engine.begin() as conn:
        conn.execute(text(
            """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256,
               trade_inputs_sha256, payload_json, payload_sha256) VALUES (:d, 'LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE', :s, :t, '[]', :p)"""
        ), {"d": draft, "s": "4" * 64, "t": "5" * 64, "p": "6" * 64})
    with engine.begin() as conn:
        row = conn.execute(text("SELECT provenance, methodology_version FROM draft_evaluation_snapshots WHERE selection_fingerprint_sha256 = :s"), {"s": "4" * 64}).one()
        check("V25.6 backend's save still works after the migration, with its own version", tuple(row) == ("MEMBER_BROWSER_ORIGINAL", "LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE"))
        conn.execute(text("DELETE FROM draft_evaluation_snapshots WHERE selection_fingerprint_sha256 = :s"), {"s": "4" * 64})

    # 2. One grade per provenance: a server grade can sit beside the member's browser grade; duplicates are refused.
    with engine.connect() as conn:
        tx = conn.begin()
        job = seed_job(conn, draft, identity="1" * 64)
        conn.execute(text("UPDATE draft_evaluation_inputs SET trade_inputs_sha256 = :t WHERE id = :j"), {"t": "2" * 64, "j": job})
        tx.commit()
    Session = sessionmaker(bind=engine)
    db = Session()
    claimed = jobs.claim_next_job(db, "worker-a")
    check("claim returns the due job", claimed is not None and claimed.id == job)
    check("completion stored", jobs.complete_job(db, claimed, "worker-a", "LBHT-DRAFT-EVALUATION-2.2.0", [{"score": 85}]))
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT provenance FROM draft_evaluation_snapshots WHERE mock_draft_id = :d ORDER BY id"), {"d": draft}).scalars().all()
        check("server grade stored beside the browser grade", rows == ["MEMBER_BROWSER_ORIGINAL", "SERVER_VERIFIED"])
        check("job marked READY", conn.execute(text("SELECT job_state FROM draft_evaluation_inputs WHERE id = :j"), {"j": job}).scalar() == "READY")
        refused = False
        try:
            with conn.begin():
                conn.execute(text(
                    """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256,
                       trade_inputs_sha256, payload_json, payload_sha256, provenance, methodology_version, evaluator_sha256, inputs_id)
                       VALUES (:d, 'v', :s, :t, '[9]', 'x', 'SERVER_VERIFIED', 'v', :e, :j)"""
                ), {"d": draft, "s": "1" * 64, "t": "2" * 64, "e": "e" * 64, "j": job})
        except Exception:
            refused = True
        check("second SERVER_VERIFIED for the same draft identity refused", refused)
        refused = False
        try:
            with conn.begin():
                conn.execute(text(
                    """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256,
                       trade_inputs_sha256, payload_json, payload_sha256, provenance, methodology_version)
                       VALUES (:d, 'v', 'z', 'z', '[]', 'x', 'SERVER_VERIFIED', 'v')"""
                ), {"d": draft})
        except Exception:
            refused = True
        check("server grade without inputs and evaluator refused", refused)

    # 3. A re-run of a finished job stores nothing new (first write wins) and a lost lease stores nothing.
    with engine.begin() as conn:
        conn.execute(text("UPDATE draft_evaluation_inputs SET job_state = 'PENDING' WHERE id = :j"), {"j": job})
    again = jobs.claim_next_job(db, "worker-b")
    jobs.complete_job(db, again, "worker-b", "LBHT-DRAFT-EVALUATION-2.2.0", [{"score": 10}])
    with engine.connect() as conn:
        payload = conn.execute(text("SELECT payload_json FROM draft_evaluation_snapshots WHERE provenance = 'SERVER_VERIFIED'")).scalar()
        check("first stored server grade wins", payload == '[{"score":85}]')
    with engine.begin() as conn:
        lost = seed_job(conn, draft, identity="4" * 64)
    taken = jobs.claim_next_job(db, "worker-a")
    with engine.begin() as conn:
        conn.execute(text("UPDATE draft_evaluation_inputs SET lease_owner = 'worker-z' WHERE id = :j"), {"j": lost})
    check("completion with a lost lease stores nothing", jobs.complete_job(db, taken, "worker-a", "v", [{"score": 1}]) is False)
    with engine.connect() as conn:
        check("no grade written for the lost lease",
              conn.execute(text("SELECT count(*) FROM draft_evaluation_snapshots WHERE inputs_id = :j"), {"j": lost}).scalar() == 0)

    # 4. Expired leases are picked up again (a crash mid-job loses nothing).
    with engine.begin() as conn:
        conn.execute(text("UPDATE draft_evaluation_inputs SET lease_expires_at = now() - interval '1 second' WHERE id = :j"), {"j": lost})
    resumed = jobs.claim_next_job(db, "worker-c")
    check("expired lease reclaimed by another worker", resumed is not None and resumed.id == lost)

    # 5. Retries: 1, 5, 30, 120 minutes, then FAILED after 5 attempts; owner retry puts it back.
    delays = []
    now = datetime.now(timezone.utc)
    current = resumed
    for attempt in range(1, 6):
        state = jobs.fail_job(db, current, "worker-c", "TIMEOUT", now=now)
        with engine.connect() as conn:
            info = conn.execute(text("SELECT job_state, attempts, next_attempt_at, last_error_code FROM draft_evaluation_inputs WHERE id = :j"), {"j": lost}).one()
        delays.append(round((info.next_attempt_at - now).total_seconds() / 60))
        if state == "PENDING":
            with engine.begin() as conn:
                conn.execute(text("UPDATE draft_evaluation_inputs SET next_attempt_at = now() - interval '1 second' WHERE id = :j"), {"j": lost})
            current = jobs.claim_next_job(db, "worker-c")
    check("retry delays 1, 5, 30, 120 minutes", delays[:4] == [1, 5, 30, 120])
    check("FAILED after 5 attempts with error code", (info.job_state, info.attempts, info.last_error_code) == ("FAILED", 5, "TIMEOUT"))
    check("FAILED job is not claimed", jobs.claim_next_job(db, "worker-c") is None)
    check("owner retry re-queues the failed job", jobs.retry_failed_jobs(db) == 1 and jobs.claim_next_job(db, "worker-c").id == lost)
    db.close()

    # 6. SKIP LOCKED: a job locked by one worker is skipped by another; a race never claims a job twice.
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM draft_evaluation_inputs WHERE job_state <> 'READY'"))
        ids = [seed_job(conn, seed_draft(conn, f"race {n}"), identity=f"{n:064x}") for n in range(30)]
    holder = engine.connect()
    holder_tx = holder.begin()
    locked = holder.execute(text("SELECT id FROM draft_evaluation_inputs WHERE job_state = 'PENDING' ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE")).scalar()
    other = Session()
    skipped = jobs.claim_next_job(other, "worker-b")
    check("row locked by one worker is skipped by another", skipped is not None and skipped.id != locked)
    holder_tx.rollback()
    holder.close()
    other.close()
    claims, lock = [], threading.Lock()

    def worker(name):
        session = Session()
        while True:
            got = jobs.claim_next_job(session, name)
            if got is None:
                break
            with lock:
                claims.append(got.id)
        session.close()

    threads = [threading.Thread(target=worker, args=(f"w{n}",)) for n in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    check("8 concurrent workers: every job claimed exactly once", sorted(claims) == sorted(set(ids) - {skipped.id}) and len(claims) == len(set(claims)))

    # 7. Deleting a draft deletes its inputs; its snapshots go with it.
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM draft_evaluation_snapshots WHERE mock_draft_id = :d"), {"d": draft})
        conn.execute(text("DELETE FROM mock_drafts WHERE id = :d"), {"d": draft})
        check("inputs deleted with the draft", conn.execute(text("SELECT count(*) FROM draft_evaluation_inputs WHERE mock_draft_id = :d"), {"d": draft}).scalar() == 0)

    # 8. Downgrade refuses while server-made grades exist, then works and restores the old rule.
    with engine.begin() as conn:
        d2 = seed_draft(conn)
        j2 = seed_job(conn, d2, identity="9" * 64)
        conn.execute(text(
            """INSERT INTO draft_evaluation_snapshots (mock_draft_id, evaluation_version, selection_fingerprint_sha256,
               trade_inputs_sha256, payload_json, payload_sha256, provenance, methodology_version, evaluator_sha256, inputs_id)
               VALUES (:d, 'v', 's', 't', '[]', 'x', 'SERVER_VERIFIED', 'v', :e, :j)"""
        ), {"d": d2, "e": "e" * 64, "j": j2})
    engine.dispose()
    code, out = alembic(url, "downgrade", PREVIOUS)
    check("downgrade refused while server grades exist", code != 0 and "ServerGradingDowngradeRefused" in out)
    engine = create_engine(url)
    with engine.connect() as conn:
        check("refused downgrade changed nothing", conn.execute(text("SELECT version_num FROM alembic_version")).scalar() == HEAD)
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM draft_evaluation_snapshots WHERE provenance <> 'MEMBER_BROWSER_ORIGINAL'"))
    engine.dispose()
    code, out = alembic(url, "downgrade", PREVIOUS)
    check("downgrade succeeds once no server grades exist", code == 0)
    engine = create_engine(url)
    with engine.connect() as conn:
        tables = set(conn.execute(text("SELECT tablename FROM pg_tables WHERE schemaname = current_schema()")).scalars())
        check("downgrade removed the V25.7 tables", not tables & {"evaluation_activations", "evaluation_inventory_sets", "evaluation_capture_requests", "draft_evaluation_inputs"})
        check("downgrade removed the compatibility trigger", conn.execute(text("SELECT count(*) FROM pg_proc WHERE proname = 'lbht_fill_snapshot_methodology_version'")).scalar() == 0)
        check("downgrade restored the old uniqueness rule", conn.execute(text(
            "SELECT count(*) FROM pg_constraint WHERE conname = 'uq_draft_evaluation_snapshot_inputs'")).scalar() == 1)
    engine.dispose()
    code, out = alembic(url, "upgrade", HEAD)
    check("upgrade again after downgrade", code == 0)
    drop_database("v257_migration")

    # 9. Supabase-style roles: the new tables get RLS and no Data API privileges.
    admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        for role in ("anon", "authenticated"):
            if not conn.execute(text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": role}).scalar():
                conn.execute(text(f"CREATE ROLE {role} NOLOGIN"))
    admin.dispose()
    url = fresh_database("v257_supabase_roles")
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text("GRANT ALL ON SCHEMA public TO anon, authenticated"))
        conn.execute(text("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated"))
        conn.execute(text("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated"))
    engine.dispose()
    code, out = alembic(url, "upgrade", HEAD)
    check("upgrade with Data API roles present", code == 0 and "protected from the Data API roles" in out)
    engine = create_engine(url)
    with engine.connect() as conn:
        exposed = conn.execute(text(
            """SELECT count(*) FROM pg_class c, unnest(ARRAY['anon','authenticated']) r
               WHERE c.relname IN ('evaluation_activations','evaluation_inventory_sets','evaluation_capture_requests','draft_evaluation_inputs')
               AND (NOT c.relrowsecurity OR has_table_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,DELETE'))"""
        )).scalar()
        check("new tables unreachable by anon and authenticated", exposed == 0)
    engine.dispose()
    drop_database("v257_supabase_roles")
    completed = True
except Exception:
    traceback.print_exc()
finally:
    passed = sum(1 for _, ok in results if ok)
    if completed:
        print(f"V25.7 server grading queue and migration: {passed}/{len(results)} passed")
    else:
        print(f"V25.7 server grading queue and migration: INCOMPLETE, stopped by an error after {len(results)} checks ({passed} passed)")
    sys.exit(0 if completed and results and passed == len(results) else 1)
