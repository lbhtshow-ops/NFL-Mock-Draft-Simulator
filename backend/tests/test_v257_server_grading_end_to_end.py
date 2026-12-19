"""V25.7 end to end: completion capture -> durable job -> worker -> stored grade equals the browser's grade.

Against a disposable local PostgreSQL server, using real local test drafts copied from a seeded SQLite file:
- plain completed drafts are finished again through the real pick-save code (crud.update_mock_draft_pick);
- other drafts get a trade through the real trade code before their remaining picks are made;
- the worker grades every queued job with the committed evaluator file in a Node grader process;
- each stored SERVER_VERIFIED grade must equal the Results page's grade computed from frontend SOURCE on the same
  captured inputs (scripts/v257/browserGradeRecord.mjs), and the server's fingerprints must match the page's.
Also: capture off by default, a failing capture never blocks the pick, bad bundle and fingerprint mismatches fail
safely, a timed-out grade is retried, and the worker thread drains the queue.
Then what the Results page and shared links read (design §7, §8.1): the rules follow completion time vs activation,
a grade is "being prepared" or "isn't available yet" until stored, earlier drafts keep their browser grade, only the
owner writes, a current-model request is graded through the queue and labelled separately, shared links carry the
verified grade only, and restarting a draft clears its completion time.

Usage: V257_REHEARSAL_SERVER_URL=postgresql+psycopg2://user@127.0.0.1:PORT/postgres V257_SOURCE_SQLITE=path.sqlite \
       python backend/tests/test_v257_server_grading_end_to_end.py
"""
import gzip
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid

from sqlalchemy import Boolean, create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
SERVER = os.environ.get("V257_REHEARSAL_SERVER_URL")
SOURCE = os.environ.get("V257_SOURCE_SQLITE")
if not SERVER or not SOURCE:
    print("SKIP: set V257_REHEARSAL_SERVER_URL (disposable local PostgreSQL) and V257_SOURCE_SQLITE")
    sys.exit(0)
if make_url(SERVER).host not in {"127.0.0.1", "localhost", "::1"}:
    raise SystemExit("Refusing: V257_REHEARSAL_SERVER_URL must be a loopback host")
DB_NAME = "v257_end_to_end"
URL = make_url(SERVER).set(database=DB_NAME).render_as_string(hide_password=False)
os.environ["DATABASE_URL"] = URL
os.environ["LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED"] = "true"
os.environ.pop("EVALUATION_SERVER_CAPTURE", None)

admin = create_engine(SERVER, isolation_level="AUTOCOMMIT")
with admin.connect() as conn:
    conn.execute(text(f"DROP DATABASE IF EXISTS {DB_NAME} WITH (FORCE)"))
    conn.execute(text(f"CREATE DATABASE {DB_NAME}"))
done = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT, capture_output=True, text=True,
                      env={**os.environ, "LBHT_LOCAL_DATABASE_MODE": ""})
if done.returncode:
    raise SystemExit(done.stdout + done.stderr)

from backend.apps import crud, evaluation_capture, evaluation_worker, models, schemas  # noqa: E402

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition)))
    print(("PASS " if condition else "FAIL ") + name + (f" ({detail})" if detail and not condition else ""))


engine = create_engine(URL)
Session = sessionmaker(bind=engine)
source = create_engine(f"sqlite:///{SOURCE}")

# ---- copy reference data and a sample of real local test drafts ----
with source.connect() as src:
    completed = [row[0] for row in src.execute(text(
        "SELECT m.id FROM mock_drafts m JOIN mock_draft_picks p ON p.mock_draft_id = m.id GROUP BY m.id "
        "HAVING sum(p.player_id IS NULL) = 0 ORDER BY count(p.id) DESC, m.id"))]
plain = completed[:6] + completed[-4:]
traded = completed[6:10]
chosen = plain + traded
pg = inspect(engine)


def copy(table, where="", params=None):
    columns = {c["name"]: c for c in pg.get_columns(table)}
    with source.connect() as src:
        source_columns = [r[1] for r in src.execute(text(f"PRAGMA table_info({table})"))]
        names = [name for name in source_columns if name in columns]
        rows = [dict(zip(names, row)) for row in src.execute(text(f"SELECT {', '.join(names)} FROM {table} {where}"), params or {})]
    for row in rows:
        for name, value in row.items():
            kind = columns[name]["type"]
            if isinstance(kind, Boolean) and value is not None:
                row[name] = bool(value)
            elif kind.__class__.__name__ == "ARRAY" and isinstance(value, str):
                row[name] = json.loads(value)
    if rows:
        with engine.begin() as conn:
            conn.execute(models.Base.metadata.tables[table].insert(), rows)
            if "id" in columns:
                conn.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"))
    return len(rows)


ids = ",".join(str(i) for i in chosen)
copy("teams")
copy("players", "WHERE year = 2027")
copy("draft_picks")
copy("mock_drafts", f"WHERE id IN ({ids})")
copy("mock_draft_picks", f"WHERE mock_draft_id IN ({ids})")
copy("user_controlled_teams", f"WHERE mock_draft_id IN ({ids})")
copy("draft_capital_assets", f"WHERE mock_draft_id IN ({ids})")
check("copied local test drafts", len(chosen) == 14, f"{len(chosen)} drafts")


def ordered_picks(db, draft_id):
    return crud.get_mock_draft_picks(db, draft_id, limit=300)


def save_pick(draft_id, pick_id, player_id):
    db = Session()
    try:
        crud.update_mock_draft_pick(db, pick_id, schemas.MockDraftPickUpdate(player_id=player_id))
    finally:
        db.close()


def reopen(draft_id, count):
    """Clear the last `count` picks (as if they had not been made yet) and return [(pick_id, player_id)] in order."""
    db = Session()
    picks = ordered_picks(db, draft_id)[-count:]
    made = [(pick.id, pick.player_id) for pick in picks]
    for pick in picks:
        pick.player_id = None
    db.commit()
    db.close()
    return made


def inputs_count(draft_id=None):
    with engine.connect() as conn:
        return conn.execute(text("SELECT count(*) FROM draft_evaluation_inputs WHERE (CAST(:d AS integer) IS NULL OR mock_draft_id = :d)"), {"d": draft_id}).scalar()


def capture_requests(draft_id, state=None):
    with engine.connect() as conn:
        return conn.execute(text("SELECT count(*) FROM evaluation_capture_requests WHERE mock_draft_id = :d AND (CAST(:s AS text) IS NULL OR state = :s)"),
                            {"d": draft_id, "s": state}).scalar()


def finish_captures():
    """What the worker does first on each pass: capture every waiting completed draft."""
    db = Session()
    results = []
    while (result := evaluation_capture.finish_next_capture(db)) is not None:
        results.append(result)
    db.close()
    return results


# ---- capture is off unless switched on ----
made = reopen(plain[0], 1)
save_pick(plain[0], *made[0])
check("capture off by default: final pick saved, no job queued", inputs_count() == 0)
with engine.connect() as conn:
    check("capture off: completion time still recorded (the page's rules never depend on the flag)", conn.execute(text("SELECT completed_at FROM mock_drafts WHERE id = :d"), {"d": plain[0]}).scalar() is not None)

# ---- a failing capture never blocks the pick ----
os.environ["EVALUATION_SERVER_CAPTURE"] = "on"
made = reopen(plain[1], 1)
original = evaluation_capture.current_evaluator
evaluation_capture.current_evaluator = lambda: (_ for _ in ()).throw(RuntimeError("simulated capture failure"))
save_pick(plain[1], *made[0])
evaluation_capture.current_evaluator = original
with engine.connect() as conn:
    saved = conn.execute(text("SELECT player_id FROM mock_draft_picks WHERE id = :p"), {"p": made[0][0]}).scalar()
check("failed capture: pick still saved, nothing captured", saved == made[0][1] and inputs_count(plain[1]) == 0 and capture_requests(plain[1]) == 0)

# ---- baseline: a final save with capture off (to measure what capture adds) ----
baseline = []
os.environ["EVALUATION_SERVER_CAPTURE"] = "off"
for draft_id in plain[2:6]:
    made = reopen(draft_id, 1)
    began = time.perf_counter()
    save_pick(draft_id, *made[0])
    baseline.append(time.perf_counter() - began)
os.environ["EVALUATION_SERVER_CAPTURE"] = "on"

# ---- plain drafts: finish them through the real pick-save code ----
start = time.perf_counter()
timings = []
for draft_id in plain:
    if draft_id == plain[1]:
        made = reopen(draft_id, 2)  # completed_at was set by the failed capture; this completion captures normally
    else:
        made = reopen(draft_id, 2)
    for pick_id, player_id in made[:-1]:
        save_pick(draft_id, pick_id, player_id)
    began = time.perf_counter()
    save_pick(draft_id, *made[-1])
    timings.append(time.perf_counter() - began)
check("the final pick only records a capture request; nothing heavy happens in the request",
      all(inputs_count(d) == 0 and capture_requests(d, "PENDING") == 1 for d in plain))
finished = finish_captures()
check("the worker captures each waiting draft", finished == ["CAPTURED"] * len(plain) and all(capture_requests(d, "DONE") == 1 for d in plain), f"{finished}")
check("every completed plain draft queued one ORIGINAL job", all(inputs_count(d) == 1 for d in plain))
with engine.connect() as conn:
    check("completed_at set on completion", conn.execute(text(f"SELECT count(*) FROM mock_drafts WHERE id IN ({','.join(map(str, plain))}) AND completed_at IS NOT NULL")).scalar() == len(plain))
    sets = conn.execute(text("SELECT count(*) FROM evaluation_inventory_sets")).scalar()
check("drafts completed against one inventory share one inventory set", sets == 1, f"{sets} sets")

# ---- re-saving the same final pick queues nothing new ----
with engine.connect() as conn:
    last = conn.execute(text("SELECT p.id, p.player_id FROM mock_draft_picks p JOIN draft_picks d ON d.id = p.draft_pick_id WHERE p.mock_draft_id = :d ORDER BY d.pick_number DESC LIMIT 1"), {"d": plain[2]}).one()
save_pick(plain[2], last.id, last.player_id)
check("re-saving the final pick re-arms its capture request, and queues no second job",
      capture_requests(plain[2]) == 1 and finish_captures() == ["CAPTURED"] and inputs_count(plain[2]) == 1)

# ---- a draft restarted before the worker reaches it is not captured ----
with engine.connect() as conn:
    last = conn.execute(text("SELECT p.id, p.player_id FROM mock_draft_picks p JOIN draft_picks d ON d.id = p.draft_pick_id WHERE p.mock_draft_id = :d ORDER BY d.pick_number DESC LIMIT 1"), {"d": plain[0]}).one()
    stamp0 = conn.execute(text("SELECT completed_at FROM mock_drafts WHERE id = :d"), {"d": plain[0]}).scalar()
save_pick(plain[0], last.id, last.player_id)
with engine.begin() as conn:
    conn.execute(text("UPDATE mock_drafts SET completed_at = NULL WHERE id = :d"), {"d": plain[0]})  # as a restart does
check("restarted before capture: superseded, nothing new captured", finish_captures() == ["SUPERSEDED"] and inputs_count(plain[0]) == 1
      and capture_requests(plain[0], "SUPERSEDED") == 1)
with engine.begin() as conn:
    conn.execute(text("UPDATE mock_drafts SET completed_at = :t WHERE id = :d"), {"t": stamp0, "d": plain[0]})

# ---- a failed background capture is retried later; the pick was saved long before ----
with engine.connect() as conn:
    last = conn.execute(text("SELECT p.id, p.player_id FROM mock_draft_picks p JOIN draft_picks d ON d.id = p.draft_pick_id WHERE p.mock_draft_id = :d ORDER BY d.pick_number DESC LIMIT 1"), {"d": plain[3]}).one()
save_pick(plain[3], last.id, last.player_id)
real_store = evaluation_capture.store_inputs
evaluation_capture.store_inputs = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("simulated capture failure"))
first_try = finish_captures()
evaluation_capture.store_inputs = real_store
with engine.begin() as conn:
    retry = conn.execute(text("SELECT state, attempts, last_error_code, next_attempt_at > now() FROM evaluation_capture_requests WHERE mock_draft_id = :d"), {"d": plain[3]}).one()
    conn.execute(text("UPDATE evaluation_capture_requests SET next_attempt_at = now() - interval '1 second' WHERE mock_draft_id = :d"), {"d": plain[3]})
check("failed background capture: nothing stored, retried later", first_try == ["RETRY"] and tuple(retry) == ("PENDING", 1, "CAPTURE_ERROR", True), f"{first_try} {tuple(retry)}")
check("the retry captures it", finish_captures() == ["CAPTURED"] and capture_requests(plain[3], "DONE") == 1 and inputs_count(plain[3]) == 1)

# ---- traded drafts: a real trade, then the remaining picks ----
traded_ok = 0
for draft_id in traded:
    db = Session()
    controlled = {row.team_id for row in crud.get_user_controlled_teams(db, draft_id)}
    picks = ordered_picks(db, draft_id)
    last_mine = max(index for index, pick in enumerate(picks) if pick.team_id in controlled)
    db.close()
    made = reopen(draft_id, max(len(picks) - last_mine, 2) + 1)
    db = Session()
    open_picks = [pick for pick in ordered_picks(db, draft_id) if pick.player_id is None]
    mine = next((pick for pick in open_picks if pick.team_id in controlled), None)
    other = next((pick for pick in open_picks if pick.team_id not in controlled), None)
    if mine and other:
        trade = schemas.MockDraftTradeCreate(transaction_uid=f"v257-{uuid.uuid4().hex}", changes=[
            schemas.MockDraftTradeChange(mock_draft_pick_id=mine.id, expected_team_id=mine.team_id, receiving_team_id=other.team_id),
            schemas.MockDraftTradeChange(mock_draft_pick_id=other.id, expected_team_id=other.team_id, receiving_team_id=mine.team_id),
        ])
        crud.execute_mock_draft_trade(db, draft_id, trade)
        traded_ok += 1
    db.close()
    for pick_id, player_id in made:
        save_pick(draft_id, pick_id, player_id)
check("real trades made before completion", traded_ok == len(traded), f"{traded_ok}/{len(traded)}")
finish_captures()
with engine.connect() as conn:
    trade_fps = conn.execute(text(f"SELECT count(*) FROM draft_evaluation_inputs WHERE mock_draft_id IN ({','.join(map(str, traded))}) AND trade_inputs_sha256 <> encode(sha256('none'), 'hex')")).scalar()
check("traded drafts carry a trade fingerprint", trade_fps == len(traded), f"{trade_fps}")

# ---- failure handling: missing bundle, fingerprint mismatch, timeout ----
grader = evaluation_worker.GraderProcess()
with engine.begin() as conn:
    bad_bundle, bad_fp = conn.execute(text("SELECT id FROM draft_evaluation_inputs ORDER BY id LIMIT 2")).scalars().all()
    conn.execute(text("UPDATE draft_evaluation_inputs SET evaluator_sha256 = :s WHERE id = :j"), {"s": "ab" * 32, "j": bad_bundle})
    real_fp = conn.execute(text("SELECT selection_fingerprint_sha256 FROM draft_evaluation_inputs WHERE id = :j"), {"j": bad_fp}).scalar()
    conn.execute(text("UPDATE draft_evaluation_inputs SET selection_fingerprint_sha256 = :s WHERE id = :j"), {"s": "cd" * 32, "j": bad_fp})
    conn.execute(text("UPDATE draft_evaluation_inputs SET next_attempt_at = now() + interval '1 hour' WHERE id NOT IN (:a, :b)"), {"a": bad_bundle, "b": bad_fp})
db = Session()
states = [evaluation_worker.process_one(db, grader, "test-worker") for _ in range(2)]
db.close()
with engine.begin() as conn:
    codes = dict(conn.execute(text("SELECT id, last_error_code FROM draft_evaluation_inputs WHERE id IN (:a, :b)"), {"a": bad_bundle, "b": bad_fp}).all())
    stored = conn.execute(text("SELECT count(*) FROM draft_evaluation_snapshots WHERE provenance = 'SERVER_VERIFIED'")).scalar()
    true_sha = conn.execute(text("SELECT evaluator_sha256 FROM draft_evaluation_inputs WHERE id <> :a LIMIT 1"), {"a": bad_bundle}).scalar()
    conn.execute(text("UPDATE draft_evaluation_inputs SET evaluator_sha256 = :s, job_state = 'PENDING', next_attempt_at = now() WHERE id = :j"), {"s": true_sha, "j": bad_bundle})
    conn.execute(text("UPDATE draft_evaluation_inputs SET selection_fingerprint_sha256 = :s, job_state = 'PENDING', next_attempt_at = now() WHERE id = :j"), {"s": real_fp, "j": bad_fp})
check("missing evaluator file fails safely", codes.get(bad_bundle) == "BUNDLE_MISSING" and states.count("PENDING") == 2, f"{codes} {states}")
check("fingerprint mismatch fails safely", codes.get(bad_fp) == "FINGERPRINT_MISMATCH")
check("failed attempts stored no grade", stored == 0)
saved_timeout = evaluation_worker.GRADE_TIMEOUT_SECONDS
evaluation_worker.GRADE_TIMEOUT_SECONDS = 0
db = Session()
state = evaluation_worker.process_one(db, grader, "test-worker")
db.close()
evaluation_worker.GRADE_TIMEOUT_SECONDS = saved_timeout
with engine.begin() as conn:
    timed_out = conn.execute(text("SELECT count(*) FROM draft_evaluation_inputs WHERE last_error_code = 'TIMEOUT'")).scalar()
    conn.execute(text("UPDATE draft_evaluation_inputs SET job_state = 'PENDING', next_attempt_at = now() WHERE job_state IN ('PENDING', 'FAILED')"))
check("timed-out grade: process killed, job retried later, nothing stored", state == "PENDING" and timed_out == 1 and grader.proc is None, f"state={state} timed_out={timed_out} proc={grader.proc}")

# ---- the worker thread drains the queue ----
os.environ["EVALUATION_SERVER_GRADING"] = "on"
worker = evaluation_worker.GradingWorker(Session)
began = time.perf_counter()
worker.start()
deadline = time.time() + 240
while time.time() < deadline:
    with engine.connect() as conn:
        if not conn.execute(text("SELECT count(*) FROM draft_evaluation_inputs WHERE job_state IN ('PENDING', 'RUNNING')")).scalar():
            break
    time.sleep(0.5)
drained = time.perf_counter() - began
max_rss = worker.grader.max_rss
worker.stop()
with engine.connect() as conn:
    rows = conn.execute(text(
        """SELECT i.id, i.mock_draft_id, i.job_state, i.record_gzip, s.rows_gzip, i.selection_fingerprint_sha256, i.trade_inputs_sha256,
                  e.payload_json, e.provenance, e.evaluator_sha256, e.inputs_id
           FROM draft_evaluation_inputs i JOIN evaluation_inventory_sets s ON s.sha256 = i.inventory_sha256
           LEFT JOIN draft_evaluation_snapshots e ON e.inputs_id = i.id ORDER BY i.id""")).all()
check("worker graded every job", rows and all(r.job_state == "READY" and r.provenance == "SERVER_VERIFIED" for r in rows), f"{[r.job_state for r in rows]}")

# ---- every stored grade equals the Results page's grade from frontend source ----
node = evaluation_worker.node_executable()
matches, fp_matches = 0, 0
with tempfile.TemporaryDirectory() as tmp:
    for row in rows:
        record_file, inventory_file = os.path.join(tmp, "record.json"), os.path.join(tmp, "inventory.json")
        open(record_file, "wb").write(gzip.decompress(row.record_gzip))
        open(inventory_file, "wb").write(gzip.decompress(row.rows_gzip))
        out = subprocess.run([node, "scripts/v257/browserGradeRecord.mjs", record_file, inventory_file], cwd=os.path.join(ROOT, "frontend"), capture_output=True, text=True)
        browser = json.loads(out.stdout)
        if row.payload_json and json.loads(row.payload_json) == browser["evaluations"]:
            matches += 1
        import hashlib
        if hashlib.sha256(browser["selectionFingerprint"].encode()).hexdigest() == row.selection_fingerprint_sha256 and hashlib.sha256(browser["tradeInputs"].encode()).hexdigest() == row.trade_inputs_sha256:
            fp_matches += 1
check("stored server grades equal the browser's grades", matches == len(rows), f"{matches}/{len(rows)}")
check("server fingerprints equal the browser's", fp_matches == len(rows), f"{fp_matches}/{len(rows)}")
print(f"info: {len(rows)} drafts graded in {drained:.1f} s by the worker; grader peak memory {max_rss / 1048576:.0f} MB; "
      f"completion save {1000 * sorted(timings)[len(timings) // 2]:.0f} ms median, {1000 * max(timings):.0f} ms max; "
      f"same save without capture {1000 * sorted(baseline)[len(baseline) // 2]:.0f} ms median")
check("grader memory stayed under 192 MB", 0 < max_rss < 192 * 1048576, f"{max_rss}")

# ---- what the Results page and shared links read ----
from datetime import datetime, timedelta, timezone  # noqa: E402
from types import SimpleNamespace  # noqa: E402
from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from backend.apps import draft_evaluation_snapshots, draft_result_sharing, evaluation_reads  # noqa: E402

OWNER, ADMIN, OTHER = (str(uuid.UUID(int=n)) for n in (101, 102, 103))
os.environ["LBHT_CONTENT_ADMIN_USER_IDS"] = ADMIN
owner, admin_user, other = (SimpleNamespace(user_id=u) for u in (OWNER, ADMIN, OTHER))
with engine.begin() as conn:
    conn.execute(text(f"UPDATE mock_drafts SET owner_user_id = :o WHERE id IN ({ids})"), {"o": OWNER})
    stamp = {r[0]: r[1] for r in conn.execute(text(f"SELECT id, completed_at FROM mock_drafts WHERE id IN ({ids})"))}


def view(draft_id, who=owner):
    db = Session()
    try:
        return evaluation_reads.grade_view(db, db.get(models.MockDraft, draft_id), who)
    finally:
        db.close()


def sql(statement, **params):
    with engine.begin() as conn:
        return conn.execute(text(statement), params)


lbht, earlier, waiting, failed = plain[2], plain[3], plain[4], plain[5]
before = view(lbht)
check("before activation every draft follows the earlier-draft rules", before["rules"] == "EARLIER_DRAFT" and all(view(d)["rules"] == "EARLIER_DRAFT" for d in chosen))
sql("INSERT INTO evaluation_activations (name, activated_at, activated_by) VALUES ('V25.7', :t, 'test-owner')",
    t=min(v for v in stamp.values() if v) - timedelta(seconds=1))
sql("UPDATE mock_drafts SET completed_at = :t WHERE id = :d", t=datetime(2026, 1, 1, tzinfo=timezone.utc), d=earlier)
after = view(lbht)
verified_rows = sql("SELECT payload_json FROM draft_evaluation_snapshots WHERE mock_draft_id = :d AND provenance = 'SERVER_VERIFIED'", d=lbht).scalars().all()
check("completed after activation: graded by LBHT, the stored grade is read back", after["rules"] == "GRADED_BY_LBHT" and after["status"] == "READY"
      and len(verified_rows) == 1 and after["verified"]["evaluations"] == json.loads(verified_rows[0]))
check("completed after activation: no browser grade can be saved and no current-model grade offered",
      not after["can_save_original"] and not after["can_request_current_model"] and after["saved_original"] is None)
sql("DELETE FROM draft_evaluation_snapshots WHERE mock_draft_id = :d", d=waiting)
sql("UPDATE draft_evaluation_inputs SET job_state = 'PENDING' WHERE mock_draft_id = :d", d=waiting)
check("grade not stored, job waiting: being prepared", view(waiting)["status"] == "PREPARING" and view(waiting)["verified"] is None)
sql("UPDATE draft_evaluation_inputs SET job_state = 'RUNNING' WHERE mock_draft_id = :d", d=waiting)
check("grade not stored, job running: being prepared", view(waiting)["status"] == "PREPARING")
sql("DELETE FROM draft_evaluation_snapshots WHERE mock_draft_id = :d", d=failed)
sql("UPDATE draft_evaluation_inputs SET job_state = 'FAILED' WHERE mock_draft_id = :d", d=failed)
check("grade not stored, job failed: isn't available yet", view(failed)["status"] == "UNAVAILABLE")
sql("DELETE FROM draft_evaluation_inputs WHERE mock_draft_id = :d", d=failed)
check("grade not stored, nothing captured: isn't available yet", view(failed)["status"] == "UNAVAILABLE")
sql("UPDATE evaluation_capture_requests SET state = 'PENDING' WHERE mock_draft_id = :d", d=failed)
check("completed moments ago, capture waiting: being prepared", view(failed)["status"] == "PREPARING")
sql("UPDATE evaluation_capture_requests SET state = 'DONE' WHERE mock_draft_id = :d", d=failed)
os.environ["EVALUATION_SERVER_GRADING"] = "off"
check("the grading flag never changes what is read", view(lbht) == after and view(waiting)["status"] == "PREPARING")

sql("DELETE FROM draft_evaluation_snapshots WHERE mock_draft_id = :d", d=earlier)
first = view(earlier)
check("completed before activation: earlier-draft rules, no grade anywhere", first["rules"] == "EARLIER_DRAFT" and first["verified"] is None
      and first["saved_original"] is None and first["current_model"] is None and first["can_save_original"])
check("current-model grade not offered while grading is paused", not first["can_request_current_model"])
os.environ["EVALUATION_SERVER_GRADING"] = "on"
check("current-model grade offered to the owner only", view(earlier)["can_request_current_model"] and not view(earlier, admin_user)["can_request_current_model"])


def refused(call, status):
    db = Session()
    try:
        call(db)
        return False
    except HTTPException as error:
        return error.status_code == status
    finally:
        db.rollback()
        db.close()


check("administrators read but never write", refused(lambda db: evaluation_reads.request_current_model_grade(db, db.get(models.MockDraft, earlier), admin_user), 403))
check("a draft graded by LBHT refuses a browser grade", refused(lambda db: evaluation_reads.require_owner_of_earlier_draft(db, db.get(models.MockDraft, lbht), owner), 409))
db = Session()
requested = evaluation_reads.request_current_model_grade(db, db.get(models.MockDraft, earlier), owner)
db.close()
check("current-model request queued as its own job", requested["current_model_status"] == "PREPARING" and not requested["can_request_current_model"]
      and sql("SELECT count(*) FROM draft_evaluation_inputs WHERE mock_draft_id = :d AND job_kind = 'CURRENT_MODEL_REQUEST'", d=earlier).scalar() == 1)
worker = evaluation_worker.GradingWorker(Session)
worker.start()
deadline = time.time() + 120
while time.time() < deadline and sql("SELECT count(*) FROM draft_evaluation_inputs WHERE job_state IN ('PENDING', 'RUNNING') AND mock_draft_id <> :w", w=waiting).scalar():
    time.sleep(0.5)
worker.stop()
graded = view(earlier)
check("current-model grade stored and labelled separately; the original grade stays unavailable", graded["current_model"] and graded["current_model"]["evaluations"]
      and graded["verified"] is None and graded["saved_original"] is None)

db = Session()
draft = db.get(models.MockDraft, earlier)
record = evaluation_capture.draft_record(db, draft)
keys = evaluation_capture.identity_for(record)
browser = json.loads(json.dumps(graded["current_model"]["evaluations"]))
saved = draft_evaluation_snapshots.save_snapshot(db, earlier, {"evaluation_version": browser[0]["version"], "selection_fingerprint": keys["selection_fingerprint"],
                                                               "trade_inputs": keys["trade_inputs"], "evaluations": browser}, owner)
listed = draft_evaluation_snapshots.list_snapshots(db, earlier)["snapshots"]
db.close()
kept = view(earlier)
check("earlier draft: the browser's grade is kept and read back as its own kind", not saved["replayed"] and kept["saved_original"]["evaluations"] == browser
      and not kept["can_save_original"])
check("the V25.6 list carries browser grades only", [row["provenance"] for row in listed] == ["MEMBER_BROWSER_ORIGINAL"])
listed_lbht = Session()
check("the V25.6 list never carries a grade made by LBHT", draft_evaluation_snapshots.list_snapshots(listed_lbht, lbht)["snapshots"] == [])
listed_lbht.close()

db = Session()
check("shared link carries the grade made by LBHT", evaluation_reads.shared_grade(db, db.get(models.MockDraft, lbht))["verified"]["evaluations"] == after["verified"]["evaluations"])
check("shared link never carries a browser or current-model grade", evaluation_reads.shared_grade(db, db.get(models.MockDraft, earlier))["verified"] is None)
db.close()

import backend.main as api  # noqa: E402
from backend.apps.private_beta_authorization import require_private_beta_member  # noqa: E402
client = TestClient(api.app)
caller = {"who": owner}
api.app.dependency_overrides[require_private_beta_member] = lambda: caller["who"]
read = client.get(f"/mock_drafts/{lbht}/evaluation-snapshot").json()
check("API read returns the grading view and keeps the V25.6 list", read.get("grading", {}).get("rules") == "GRADED_BY_LBHT" and read.get("snapshots") == [])
caller["who"] = admin_user
check("API: an administrator can read", client.get(f"/mock_drafts/{lbht}/evaluation-snapshot").status_code == 200)
check("API: an administrator cannot save a browser grade", client.post(f"/mock_drafts/{earlier}/evaluation-snapshot", json={}).status_code == 403)
check("API: an administrator cannot request a grade", client.post(f"/mock_drafts/{earlier}/evaluation-request").status_code == 403)
caller["who"] = other
check("API: another member cannot read", client.get(f"/mock_drafts/{lbht}/evaluation-snapshot").status_code == 404)
caller["who"] = owner
check("API: the owner cannot save a browser grade on a draft graded by LBHT", client.post(f"/mock_drafts/{lbht}/evaluation-snapshot", json={}).status_code == 409)
api.app.dependency_overrides.clear()

# The copied local drafts predate ownership baselines; record the current owners as the baseline so restart can run.
sql("""INSERT INTO draft_ownership_baselines (mock_draft_id, asset_type, asset_ref, baseline_team_id, baseline_metadata_json)
       SELECT mock_draft_id, 'SELECTION', CAST(id AS varchar), team_id, '{}' FROM mock_draft_picks WHERE mock_draft_id = :d
       UNION ALL SELECT mock_draft_id, 'CAPITAL', asset_uid, current_team_id, '{}' FROM draft_capital_assets WHERE mock_draft_id = :d""", d=lbht)
db = Session()
result = crud.restart_mock_draft(db, lbht, schemas.MockDraftRestartCreate(transaction_uid=str(uuid.uuid4())))
db.close()
check("restarting a draft clears its completion time (the next run is judged afresh)", result["status"] == "RESTART_COMMITTED"
      and sql("SELECT completed_at FROM mock_drafts WHERE id = :d", d=lbht).scalar() is None and view(lbht)["rules"] == "EARLIER_DRAFT")

engine.dispose()
with admin.connect() as conn:
    conn.execute(text(f"DROP DATABASE IF EXISTS {DB_NAME} WITH (FORCE)"))
passed = sum(1 for _, ok in results if ok)
print(f"V25.7 server grading end to end: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
