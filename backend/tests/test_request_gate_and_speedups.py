"""Request gate (lock-up fix) and the three speedups: the gate behaves as designed, and each speedup gives exactly the
answers the previous code gave.

Usage: python backend/tests/test_request_gate_and_speedups.py
Optional: LOAD_SQLITE=<seeded local test SQLite copy> also compares saved-draft pick lists, old query vs new.
"""
import asyncio
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg2://placeholder@127.0.0.1:1/placeholder")
os.environ.setdefault("LBHT_LOCAL_DATABASE_MODE", "false")

from backend.apps import request_gate  # noqa: E402
from backend.apps.request_gate import RequestGate  # noqa: E402

results = []


def check(name, condition, detail=""):
    results.append(bool(condition))
    print(("PASS " if condition else "FAIL ") + name + (f" ({detail})" if detail and not condition else ""))


# ---------------- gate ----------------
async def run_gate():
    active = {"now": 0, "peak": 0, "calls": 0}

    async def slow_app(scope, receive, send):
        active["calls"] += 1
        active["now"] += 1
        active["peak"] = max(active["peak"], active["now"])
        await asyncio.sleep(0.05)
        active["now"] -= 1
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    async def request(gate, path="/players/by_year/", kind="http"):
        sent = []

        async def send(message):
            sent.append(message)

        await gate({"type": kind, "path": path, "method": "GET"}, None, send)
        return sent

    gate = RequestGate(slow_app, limit=3, wait_seconds=10)
    answers = await asyncio.gather(*(request(gate) for _ in range(40)))
    check("gate: never more than the limit inside the application", active["peak"] == 3 and gate.peak_inside == 3, f"{active['peak']}")
    check("gate: every queued request is answered by the application", all(a[0]["status"] == 200 for a in answers) and active["calls"] == 40)
    check("gate: nothing left inside afterwards", gate.inside == 0)

    # Health checks pass while the gate is full.
    blocker = asyncio.Event()

    async def stuck_app(scope, receive, send):
        if scope["path"] == "/health":
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"healthy"})
            return
        await blocker.wait()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    gate = RequestGate(stuck_app, limit=2, wait_seconds=1)
    holders = [asyncio.create_task(request(gate)) for _ in range(2)]
    await asyncio.sleep(0.05)
    health = await asyncio.wait_for(request(gate, "/health"), 2)
    check("gate: health check answered while the gate is full", health[0]["status"] == 200)

    # A request that cannot get in within the wait is answered 503 without reaching the application.
    before = gate.turned_away
    busy = await request(gate)
    headers = dict(busy[0]["headers"])
    check("gate: over-long wait answered 503 busy, Retry-After 5", busy[0]["status"] == 503 and headers.get(b"retry-after") == b"5"
          and json.loads(busy[1]["body"])["detail"] == request_gate.BUSY_DETAIL and gate.turned_away == before + 1)
    blocker.set()
    await asyncio.gather(*holders)
    check("gate: held requests finish once released", all(h.result()[0]["status"] == 200 for h in holders) and gate.inside == 0)

    # Non-HTTP traffic (startup/shutdown) passes through.
    seen = []

    async def lifespan_app(scope, receive, send):
        seen.append(scope["type"])

    await RequestGate(lifespan_app, 1, 1)({"type": "lifespan"}, None, None)
    check("gate: startup/shutdown messages pass through", seen == ["lifespan"])


asyncio.run(run_gate())


async def stress_gate():
    """Thousands of requests with time limits about as long as the work, and clients that disappear while waiting
    or while being served: afterwards every place is back, and the limit was never exceeded."""
    import random
    random.seed(7)
    state = {"now": 0, "peak": 0}

    async def app(scope, receive, send):
        state["now"] += 1
        state["peak"] = max(state["peak"], state["now"])
        try:
            await asyncio.sleep(random.uniform(0, 0.004))
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"ok"})
        finally:
            state["now"] -= 1

    gate = RequestGate(app, limit=4, wait_seconds=0.004)
    outcomes = {"served": 0, "busy": 0, "gone": 0}

    async def one():
        sent = []

        async def send(message):
            sent.append(message)
        await gate({"type": "http", "path": "/x", "method": "GET"}, None, send)
        outcomes["served" if sent[0]["status"] == 200 else "busy"] += 1

    tasks = []
    for _ in range(3000):
        tasks.append(asyncio.create_task(one()))
        if random.random() < 0.3:
            await asyncio.sleep(0)
        if random.random() < 0.15:
            victim = random.choice(tasks)
            victim.cancel()
    finished = await asyncio.gather(*tasks, return_exceptions=True)
    outcomes["gone"] = sum(1 for f in finished if isinstance(f, asyncio.CancelledError))
    after = await asyncio.wait_for(_probe(gate), 1)
    return state, gate, outcomes, after


async def _probe(gate):
    async def ok(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
    gate.app = ok
    results = await asyncio.gather(*(_send_one(gate) for _ in range(gate.limit)))
    return results


async def _send_one(gate):
    sent = []

    async def send(message):
        sent.append(message)
    await gate({"type": "http", "path": "/x", "method": "GET"}, None, send)
    return sent[0]["status"]


state, gate, outcomes, after = asyncio.run(stress_gate())
print(f"info: stress {outcomes}")
check("gate stress: limit never exceeded", state["peak"] <= 4 and gate.peak_inside <= 4, f"{state['peak']}")
check("gate stress: served, busy and disconnected requests all occurred", all(outcomes[k] > 0 for k in outcomes), f"{outcomes}")
check("gate stress: every place returned (none lost)", gate._free == gate.limit and not gate._waiters and gate.inside == 0, f"free={gate._free} waiters={len(gate._waiters)}")
check("gate stress: full capacity usable afterwards", after == [200] * gate.limit)

for value, ok in [("", True), ("13", True), ("14", False), ("0", False)]:
    os.environ["LBHT_REQUEST_CONCURRENCY"] = value
    try:
        limit = request_gate.configured_limit(15)
        good = ok and limit == (int(value) if value else 12)
    except RuntimeError:
        good = not ok
    check(f"gate setting LBHT_REQUEST_CONCURRENCY={value or 'unset'} {'accepted' if ok else 'refused'}", good)
os.environ.pop("LBHT_REQUEST_CONCURRENCY", None)

# The live app: the gate is installed, inside CORS (so a busy answer can be read by the browser).
from backend import main  # noqa: E402

names = [m.cls.__name__ for m in main.app.user_middleware]
check("app: gate installed inside CORS", names.index("CORSMiddleware") < names.index("RequestGate"), f"{names}")
gate_options = next(m for m in main.app.user_middleware if m.cls is RequestGate)
check("app: default limit 12 below the 15 database connections", gate_options.kwargs["limit"] == 12 and main.CONNECTION_CAPACITY == 15)

from fastapi.testclient import TestClient  # noqa: E402

origin = main._configured_cors_origins()[0]
with TestClient(main.app) as client:
    preflight = client.options("/players/by_year/", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
check("app: browser preflight still answered with CORS headers", preflight.status_code == 200 and preflight.headers.get("access-control-allow-origin") == origin)


def busy_app_call():
    async def never(scope, receive, send):
        await asyncio.sleep(10)
    from starlette.middleware.cors import CORSMiddleware
    wrapped = CORSMiddleware(RequestGate(never, 1, 1), allow_origins=[origin], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

    async def go():
        async def send_nothing(message):
            pass
        filler = asyncio.create_task(wrapped({"type": "http", "path": "/x", "method": "GET", "headers": [(b"origin", origin.encode())]}, None, send_nothing))
        await asyncio.sleep(0.05)
        sent = []

        async def send(message):
            sent.append(message)
        await wrapped({"type": "http", "path": "/x", "method": "GET", "headers": [(b"origin", origin.encode())]}, None, send)
        filler.cancel()
        return sent
    return asyncio.run(go())


busy = busy_app_call()
check("app: busy answer carries the CORS header", busy[0]["status"] == 503 and (b"access-control-allow-origin", origin.encode()) in busy[0]["headers"])

# ---------------- draftability: new index gives the old answers ----------------
from backend.apps import prospect_draftability as pd  # noqa: E402
from backend.apps.application_inventory_2027 import runtime_inventory_rows  # noqa: E402
from backend.apps.runtime_prospect_identity import is_runtime_identity_authorized  # noqa: E402


def old_evaluate(index, player):
    """The previous evaluate(), verbatim apart from scanning every row."""
    year = getattr(player, "year", None)
    if year != pd.RUNTIME_AUTHORIZED_YEAR:
        return True, "NOT_GOVERNED_YEAR"
    ref = getattr(player, "application_prospect_ref", None)
    if not ref:
        return False, "NO_APPLICATION_REFERENCE"
    if ref in pd.PENDING_APPLICATION_REFS:
        return False, "PENDING_IDENTITY_AUTHORIZATION"
    if ref in pd.DUPLICATE_IDENTITY_APPLICATION_REFS:
        return False, "DUPLICATE_IDENTITY"
    if ref not in index.refs:
        return False, "NOT_IN_RUNTIME_INVENTORY"
    identity = {"application_prospect_ref": ref, "name": player.name, "position": player.position, "college": player.college, "year": player.year}
    matches = [row for row in index.rows if is_runtime_identity_authorized(row, identity)]
    if len(matches) != 1:
        return False, "IDENTITY_NOT_AUTHORIZED"
    return True, "AUTHORIZED"


class P:
    def __init__(self, **values):
        self.__dict__.update(values)


rows = runtime_inventory_rows()
players = []
for row in rows:
    base = dict(name=row["name"], position=row["position"], college=row["college"], year=2027, application_prospect_ref=row["application_prospect_ref"])
    players.append(P(**base))
    players.append(P(**{**base, "college": base["college"] + " State"}))
    players.append(P(**{**base, "position": "K" if base["position"] != "K" else "P"}))
    players.append(P(**{**base, "name": base["name"] + " Jr."}))
    players.append(P(**{**base, "year": 2026}))
    players.append(P(**{**base, "application_prospect_ref": base["application_prospect_ref"] + ":other"}))
for ref in list(pd.PENDING_APPLICATION_REFS) + list(pd.DUPLICATE_IDENTITY_APPLICATION_REFS) + list(pd.P27B2_AUTHORIZED_APPLICATION_REFS):
    players.append(P(name="X", position="QB", college="Y", year=2027, application_prospect_ref=ref))
players.append(P(name="X", position="QB", college="Y", year=2027, application_prospect_ref=None))
index = pd.DraftabilityIndex()
same = [index.evaluate(p) == old_evaluate(index, p) for p in players]
reasons = {index.evaluate(p)[1] for p in players}
check("draftability: new index gives the previous answer for every case", all(same), f"{same.count(False)} differ of {len(same)}")
check("draftability: the cases cover every outcome", {"AUTHORIZED", "IDENTITY_NOT_AUTHORIZED", "NOT_GOVERNED_YEAR", "NOT_IN_RUNTIME_INVENTORY", "NO_APPLICATION_REFERENCE", "DUPLICATE_IDENTITY"} <= reasons, f"{reasons}")
import time  # noqa: E402

start = time.perf_counter()
for p in players[:448]:
    old_evaluate(index, p)
old_ms = 1000 * (time.perf_counter() - start)
start = time.perf_counter()
for p in players[:448]:
    index.evaluate(p)
new_ms = 1000 * (time.perf_counter() - start)
print(f"info: 448 eligibility checks: before {old_ms:.0f} ms, after {new_ms:.1f} ms")
check("draftability: at least 10x faster", new_ms * 10 < old_ms)

# ---------------- pick list: same answer, fewer queries ----------------
SQLITE = os.environ.get("LOAD_SQLITE")
if SQLITE:
    from sqlalchemy import create_engine, event  # noqa: E402
    from sqlalchemy.orm import sessionmaker  # noqa: E402
    from backend.apps import crud, models, schemas  # noqa: E402

    engine = create_engine(f"sqlite:///{SQLITE}")
    queries = {"n": 0}
    event.listen(engine, "before_cursor_execute", lambda *a, **k: queries.__setitem__("n", queries["n"] + 1))
    Session = sessionmaker(bind=engine)

    def old_picks(db, draft_id):
        return (db.query(models.MockDraftPick).join(models.DraftPick, models.MockDraftPick.draft_pick_id == models.DraftPick.id)
                .filter(models.MockDraftPick.mock_draft_id == draft_id).order_by(models.DraftPick.pick_number.asc(), models.MockDraftPick.id.asc())
                .offset(0).limit(300).all())

    def dump(picks):
        return [schemas.MockDraftPickBase.model_validate(p).model_dump(mode="json") for p in picks]

    with engine.connect() as conn:
        from sqlalchemy import text  # noqa: E402
        drafts = [r[0] for r in conn.execute(text("SELECT mock_draft_id FROM mock_draft_picks GROUP BY mock_draft_id ORDER BY count(*) DESC, mock_draft_id LIMIT 40"))]
    equal, old_q, new_q = 0, [], []
    for draft_id in drafts:
        db = Session(); queries["n"] = 0; before = dump(old_picks(db, draft_id)); old_q.append(queries["n"]); db.close()
        db = Session(); queries["n"] = 0; after = dump(crud.get_mock_draft_picks(db, draft_id)); new_q.append(queries["n"]); db.close()
        equal += before == after and len(before) > 0
    check("pick list: identical to the previous query for every saved draft", equal == len(drafts), f"{equal}/{len(drafts)}")
    check("pick list: at most 5 database queries per draft", max(new_q) <= 5, f"{max(new_q)}")
    print(f"info: pick list queries per draft: before up to {max(old_q)}, after {max(new_q)}")
else:
    print("info: LOAD_SQLITE not set; pick-list comparison skipped")

print(f"Request gate and speedups: {sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
