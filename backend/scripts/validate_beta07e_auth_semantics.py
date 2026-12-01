"""BETA-07E: authentication boundary status semantics (offline, no network).

401 = missing/invalid/expired user credentials
403 = authenticated account without the required permission
503 = required server configuration unavailable, or provider unavailable

Uses fabricated, non-functional configuration values and a stubbed provider.
Run from the repository root:  venv\\Scripts\\python.exe backend\\scripts\\validate_beta07e_auth_semantics.py
"""

import base64
import io
import json
import os
import sys
import urllib.error
import urllib.request
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from fastapi import HTTPException  # noqa: E402

from backend.apps import P27B3B1_lbht_identity_rc2 as identity  # noqa: E402
from backend.apps import private_beta_authorization as beta  # noqa: E402
from backend.apps import promotion_authorization as promo  # noqa: E402

REF = "abcdefghijklmnopqrst"
ORIGIN = f"https://{REF}.supabase.co"
FAKE_ANON = ".".join([
    base64.urlsafe_b64encode(b'{"alg":"none"}').decode().rstrip("="),
    base64.urlsafe_b64encode(json.dumps({"role": "anon"}).encode()).decode().rstrip("="),
    "signature-not-checked",
])
USER = "11111111-1111-4111-8111-111111111111"
OTHER = "22222222-2222-4222-8222-222222222222"
TOKEN = "Bearer " + "t" * 40
SENSITIVE = [REF, FAKE_ANON, "t" * 40]

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))


@contextmanager
def env(**values):
    saved = {key: os.environ.get(key) for key in values}
    try:
        for key, value in values.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        yield
    finally:
        for key, value in saved.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


GOOD_ENV = {"LBHT_AUTH_SUPABASE_PROJECT_REF": REF, "LBHT_AUTH_SUPABASE_URL": ORIGIN, "LBHT_AUTH_SUPABASE_ANON_KEY": FAKE_ANON}


class FakeResponse:
    def __init__(self, status=200, body=b"{}", content_type="application/json"):
        self.status = status
        self._body = body
        self.headers = type("H", (), {"get_content_type": lambda _self: content_type})()

    def read(self, _size=-1):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


@contextmanager
def provider(behavior):
    original = urllib.request.build_opener

    class Opener:
        def open(self, request, timeout=None):
            return behavior(request)

    urllib.request.build_opener = lambda *args, **kwargs: Opener()
    try:
        yield
    finally:
        urllib.request.build_opener = original


def status_of(callable_, *args):
    try:
        callable_(*args)
        return 200, ""
    except HTTPException as exc:
        return exc.status_code, str(exc.detail)


def leaks(detail):
    return any(secret in detail for secret in SENSITIVE)


def http_error(code):
    def raise_it(request):
        raise urllib.error.HTTPError(request.full_url, code, "x", {}, io.BytesIO(b""))
    return raise_it


ok_user = lambda request: FakeResponse(body=json.dumps({"id": USER}).encode())  # noqa: E731

# --- Missing or invalid server configuration -> 503 -----------------------------
for label, values in {
    "no configuration": {"LBHT_AUTH_SUPABASE_PROJECT_REF": None, "LBHT_AUTH_SUPABASE_URL": None, "LBHT_AUTH_SUPABASE_ANON_KEY": None},
    "malformed project ref": {**GOOD_ENV, "LBHT_AUTH_SUPABASE_PROJECT_REF": "BAD"},
    "URL mismatch": {**GOOD_ENV, "LBHT_AUTH_SUPABASE_URL": "https://zzzzzzzzzzzzzzzzzzzz.supabase.co"},
    "secret key configured": {**GOOD_ENV, "LBHT_AUTH_SUPABASE_ANON_KEY": "sb_secret_abcdef"},
}.items():
    with env(**values), provider(ok_user):
        code, detail = status_of(promo.current_lbht_member, TOKEN)
        check(f"config: {label} -> 503", code == 503, f"{code} {detail}")
        check(f"config: {label} does not leak", not leaks(detail), detail)
    with env(**values), provider(ok_user):
        code, _ = status_of(promo.current_lbht_member, None)
        check(f"config: {label} with no token still fails closed (503)", code == 503, str(code))

# --- Invalid user credentials -> 401 -------------------------------------------
with env(**GOOD_ENV):
    for label, header in {"missing token": None, "malformed header": "Token abc", "short token": "Bearer abc"}.items():
        with provider(ok_user):
            code, detail = status_of(promo.current_lbht_member, header)
            check(f"credentials: {label} -> 401", code == 401, f"{code} {detail}")
    for code_in in (401, 403):
        with provider(http_error(code_in)):
            code, detail = status_of(promo.current_lbht_member, TOKEN)
            check(f"credentials: provider says {code_in} -> 401", code == 401, f"{code} {detail}")
            check(f"credentials: provider {code_in} does not leak", not leaks(detail), detail)
    with provider(lambda request: FakeResponse(body=json.dumps({"id": "not-a-uuid"}).encode())):
        code, _ = status_of(promo.current_lbht_member, TOKEN)
        check("credentials: unusable user payload -> 401", code == 401, str(code))

# --- Provider unavailable -> 503 ----------------------------------------------
with env(**GOOD_ENV):
    def unreachable(request):
        raise urllib.error.URLError("connection refused")

    def timeout(request):
        raise TimeoutError("timed out")

    for label, behavior in {
        "HTTP 500": http_error(500), "HTTP 503": http_error(503), "HTTP 429": http_error(429),
        "unreachable": unreachable, "timeout": timeout,
        "non-JSON response": lambda request: FakeResponse(content_type="text/html"),
        "corrupt JSON": lambda request: FakeResponse(body=b"{not json"),
    }.items():
        with provider(behavior):
            code, detail = status_of(promo.current_lbht_member, TOKEN)
            check(f"provider: {label} -> 503", code == 503, f"{code} {detail}")
            check(f"provider: {label} does not leak", not leaks(detail), detail)

# --- Authorized account -> 200; permission boundaries -------------------------
with env(**GOOD_ENV), provider(ok_user):
    member = promo.current_lbht_member(TOKEN)
    check("authorized: verified identity returned", member.user_id == USER, member.user_id)

    with env(LBHT_PRIVATE_BETA_OWNER_USER_IDS=USER, LBHT_PRIVATE_BETA_TESTER_USER_IDS=""):
        check("private beta: owner allowed", status_of(beta.require_private_beta_member, member)[0] == 200)
    with env(LBHT_PRIVATE_BETA_OWNER_USER_IDS=OTHER, LBHT_PRIVATE_BETA_TESTER_USER_IDS=USER):
        check("private beta: tester allowed", status_of(beta.require_private_beta_member, member)[0] == 200)
    with env(LBHT_PRIVATE_BETA_OWNER_USER_IDS=OTHER, LBHT_PRIVATE_BETA_TESTER_USER_IDS=""):
        code, detail = status_of(beta.require_private_beta_member, member)
        check("private beta: signed-in non-member -> 403", code == 403, f"{code} {detail}")
    with env(LBHT_PRIVATE_BETA_OWNER_USER_IDS=None, LBHT_PRIVATE_BETA_TESTER_USER_IDS=None):
        code, detail = status_of(beta.require_private_beta_member, member)
        check("private beta: missing allowlist -> 503", code == 503, f"{code} {detail}")
    with env(LBHT_PRIVATE_BETA_OWNER_USER_IDS="not-a-uuid", LBHT_PRIVATE_BETA_TESTER_USER_IDS=None):
        code, detail = status_of(beta.require_private_beta_member, member)
        check("private beta: malformed allowlist -> 503", code == 503, f"{code} {detail}")

    with env(LBHT_PROMOTION_ADMIN_USER_IDS=USER):
        check("promotion admin: allowed", status_of(promo.require_promotion_administrator, member)[0] == 200)
    with env(LBHT_PROMOTION_ADMIN_USER_IDS=OTHER):
        check("promotion admin: other account -> 403", status_of(promo.require_promotion_administrator, member)[0] == 403)
    with env(LBHT_PROMOTION_ADMIN_USER_IDS=None):
        check("promotion admin: missing policy -> 503", status_of(promo.require_promotion_administrator, member)[0] == 503)
    with env(LBHT_CONTENT_ADMIN_USER_IDS=USER, LBHT_PROMOTION_ADMIN_USER_IDS=None):
        check("content admin: allowed", status_of(promo.require_content_administrator, member)[0] == 200)
    with env(LBHT_CONTENT_ADMIN_USER_IDS=OTHER, LBHT_PROMOTION_ADMIN_USER_IDS=None):
        check("content admin: other account -> 403", status_of(promo.require_content_administrator, member)[0] == 403)

# --- Compatibility: new failures are still IdentityRejected ----------------------
check("compat: configuration error subclasses IdentityRejected", issubclass(identity.AuthenticationConfigurationUnavailable, identity.IdentityRejected))
check("compat: provider error subclasses IdentityRejected", issubclass(identity.AuthenticationProviderUnavailable, identity.IdentityRejected))

passed = sum(1 for _, ok, _ in results if ok)
for name, ok, detail in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f"  ({detail})"))
print(f"\nBETA-07E auth semantics: {passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
