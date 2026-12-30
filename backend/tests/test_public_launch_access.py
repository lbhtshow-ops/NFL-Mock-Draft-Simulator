"""Public access setting, remembered sign-ins, shared public lists and the instant Draft Wire answer.
No network and no real database (an in-memory SQLite stands in). Usage: python backend/tests/test_public_launch_access.py"""
import base64
import io
import json
import os
import sys
import threading
import time
import urllib.error
from email.message import Message
from types import SimpleNamespace

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
OWNER, OTHER = "00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"
os.environ.update(DATABASE_URL="postgresql+psycopg2://none@127.0.0.1:1/none", LBHT_PRIVATE_BETA_OWNER_USER_IDS=OWNER,
                  LBHT_AUTH_SUPABASE_PROJECT_REF="a" * 20, LBHT_AUTH_SUPABASE_URL="https://" + "a" * 20 + ".supabase.co",
                  LBHT_AUTH_SUPABASE_ANON_KEY="sb_publishable_local")
for name in ("LBHT_PUBLIC_ACCESS", "RENDER", "LBHT_CONTENT_ADMIN_USER_IDS", "LBHT_PROMOTION_ADMIN_USER_IDS"):
    os.environ.pop(name, None)

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from backend import main  # noqa: E402
from backend.apps import P27B3B1_lbht_identity_rc2 as identity, live_wire_feed as wire, public_read_cache, schemas  # noqa: E402

failed = []


def check(ok, label):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        failed.append(label)


def token(user, seconds=3600, tail="x"):
    part = base64.urlsafe_b64encode(json.dumps({"exp": time.time() + seconds, "u": user}).encode()).decode().rstrip("=")
    return {"Authorization": f"Bearer {'h' * 20}.{part}.{tail}"}


class Provider:
    """Stands in for the sign-in provider."""
    calls, answer = 0, 200

    def open(self, request, timeout=0):
        Provider.calls += 1
        if Provider.answer != 200:
            raise urllib.error.HTTPError(request.full_url, Provider.answer, "no", Message(), io.BytesIO())
        part = request.get_header("Authorization").split(".")[1]
        user = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["u"]
        response = io.BytesIO(json.dumps({"id": user}).encode())
        response.status, response.headers = 200, Message()
        response.headers["Content-Type"] = "application/json"
        return response


identity.urllib.request.build_opener = lambda *_handlers: Provider()
client = TestClient(main.app)


def access(headers):
    return client.get("/beta/access", headers=headers).status_code


# Who may use the simulator.
check(access(token(OWNER)) == 200 and access(token(OTHER)) == 403, "setting absent: owner allowed, others refused")
for value in ("off", "true", "1", ""):
    os.environ["LBHT_PUBLIC_ACCESS"] = value
    check(access(token(OTHER)) == 403, f"setting {value!r}: still private")
os.environ["LBHT_PUBLIC_ACCESS"] = "on"
check(access(token(OTHER)) == 200, "setting on: any signed-in account allowed")
check(access({}) == 401, "setting on: signed-out visitors still refused")
check(client.get("/admin/promotions", headers=token(OTHER)).status_code in (403, 503), "setting on: administrator pages stay closed")
allow = os.environ.pop("LBHT_PRIVATE_BETA_OWNER_USER_IDS")
check(access(token(OTHER)) == 200, "setting on: works without the beta list")
os.environ["LBHT_PRIVATE_BETA_OWNER_USER_IDS"] = allow
os.environ["LBHT_PUBLIC_ACCESS"] = "off"
check(access(token(OTHER)) == 403, "turning it off closes it again")
os.environ["LBHT_PUBLIC_ACCESS"] = "on"

# Remembered sign-ins.
identity.reset_identity_cache()
Provider.calls = 0
check([access(token(OTHER, tail="same")) for _ in range(1)] == [200], "first request checks the sign-in")
fixed = token(OTHER, tail="fixed")
Provider.calls = 0
check([access(fixed) for _ in range(5)] == [200] * 5 and Provider.calls == 1, "five requests, one sign-in check")
other = token(OWNER, tail="fixed")
check(identity.verify_lbht_identity(other["Authorization"]).user_id == OWNER and identity.verify_lbht_identity(fixed["Authorization"]).user_id == OTHER,
      "each token keeps its own account")
Provider.calls = 0
expired = token(OTHER, seconds=-5)
[access(expired) for _ in range(2)]
check(Provider.calls == 2, "a token past its expiry is never remembered")
short = token(OTHER, seconds=0.6, tail="short")
access(short)
time.sleep(0.8)
Provider.answer = 401
check(access(short) == 401, "a remembered sign-in ends with the token")
bad = token(OTHER, tail="bad")
check(access(bad) == 401, "a rejected sign-in is refused")
Provider.answer = 200
check(access(bad) == 200, "a rejection is not remembered")
Provider.answer = 503
check(access(token(OTHER, tail="down")) == 503, "provider down: 503, not signed out")
Provider.answer = 200
identity._identities[b"probe"] = (0, None)
real_max, identity.IDENTITY_CACHE_MAX = identity.IDENTITY_CACHE_MAX, 3
for n in range(10):
    access(token(OTHER, tail=f"n{n}"))
check(len(identity._identities) <= 3, "the memory of sign-ins is bounded")
identity.IDENTITY_CACHE_MAX = real_max

# Shared lists: the same bytes FastAPI sends, one read a minute, cleared by a change.
rows = [SimpleNamespace(id=1, name="Jos\u00e9 O'Neil \U0001F3C8", position="QB", college="Texas A&M", rank=1, year=2027,
                        application_prospect_ref="app-prospect:2027:x", draftable=True, draftability_reason="AUTHORIZED"),
        SimpleNamespace(id=2, name="B", position="WR", college="C", rank=2, year=2027, application_prospect_ref=None, draftable=False, draftability_reason="X")]
reads = []
plain = FastAPI()


@plain.get("/before", response_model=list[schemas.PlayerBase])
def before():
    return rows


@plain.get("/after", response_model=list[schemas.PlayerBase])
def after():
    return public_read_cache.cached_list(("t",), schemas.PlayerBase, lambda: reads.append(1) or rows)


public_read_cache.clear()
site = TestClient(plain)
old, new = site.get("/before"), [site.get("/after") for _ in range(3)][-1]
check(old.content == new.content and old.headers["content-type"] == new.headers["content-type"], "shared list: byte for byte the same answer")
check(len(reads) == 1, "shared list: read once for three requests")
public_read_cache.clear()
site.get("/after")
check(len(reads) == 2, "shared list: read again after a change")

# Draft Wire never keeps a request waiting.
gate, builds = threading.Event(), []


def slow(prospect_index=None, **_kwargs):
    gate.wait(10)
    with wire._cache_lock:
        wire._cache.update(at=time.time(), payload={"items": [{"headline": "News"}]})


wire.reset_cache()
real, wire.fetch_live_wire_feed = wire.fetch_live_wire_feed, slow
main._live_wire_prospect_index = lambda: builds.append(1) or {}
began = time.monotonic()
answers = [client.get("/live-wire") for _ in range(5)]
check(time.monotonic() - began < 2 and all(a.status_code == 200 and a.json()["items"] == [] for a in answers), "after a restart: empty list at once")
gate.set()
for _ in range(50):
    if not wire._background["running"]:
        break
    time.sleep(0.1)
check(len(builds) == 1 and client.get("/live-wire").json()["items"] == [{"headline": "News"}], "one background refresh, then the stories appear")
gate.clear()
wire._cache["at"] = 0.0
began = time.monotonic()
check(client.get("/live-wire").json()["items"] == [{"headline": "News"}] and time.monotonic() - began < 2, "refresh due: the last stories at once")
gate.set()
wire.fetch_live_wire_feed = real

print("FAILED: " + "; ".join(failed) if failed else "ALL PASSED")
sys.exit(1 if failed else 0)
