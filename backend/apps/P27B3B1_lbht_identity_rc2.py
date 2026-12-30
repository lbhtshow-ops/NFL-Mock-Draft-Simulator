"""P27-B3-B1 RC2: LBHT Supabase authentication verifier.

Standalone security foundation. Not connected to production routes.
"""

import base64
import hashlib
import json
import os
import re
import ssl
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from urllib.parse import urlsplit
from uuid import UUID


class IdentityRejected(Exception):
    """The presented user credentials are missing, invalid or expired (HTTP 401)."""


# BETA-07E: server-side failures are distinguished from credential failures. Both
# subclasses still derive from IdentityRejected, so any caller that only catches
# IdentityRejected keeps failing closed exactly as before.
class AuthenticationConfigurationUnavailable(IdentityRejected):
    """Required server authentication configuration is missing or invalid (HTTP 503)."""


class AuthenticationProviderUnavailable(IdentityRejected):
    """The identity provider could not be reached or answered abnormally (HTTP 503)."""


@dataclass(frozen=True)
class VerifiedLBHTIdentity:
    user_id: str


def validate_auth_origin(value):
    if not isinstance(value, str):
        raise AuthenticationConfigurationUnavailable("Missing authentication provider")

    parsed = urlsplit(value)

    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port is not None
        or parsed.path not in ("", "/")
        or parsed.query
        or parsed.fragment
        or not re.fullmatch(
            r"[a-z0-9-]+\.supabase\.co",
            parsed.hostname,
        )
    ):
        raise AuthenticationConfigurationUnavailable("Invalid authentication provider")

    return "https://" + parsed.hostname


def validate_public_key(value):
    if not isinstance(value, str):
        raise AuthenticationConfigurationUnavailable("Missing Supabase public key")

    key = value.strip()

    if (
        not key
        or len(key) > 8192
        or re.search(r"\s", key)
        or "\r" in key
        or "\n" in key
    ):
        raise AuthenticationConfigurationUnavailable("Invalid Supabase public key")

    if key.startswith("sb_secret_"):
        raise AuthenticationConfigurationUnavailable("Secret keys cannot be used")

    if key.startswith("sb_publishable_"):
        return key

    # Legacy Supabase anon JWT keys.
    parts = key.split(".")

    if len(parts) != 3:
        raise AuthenticationConfigurationUnavailable("Expected public anon key")

    try:
        import base64

        payload = parts[1]
        payload += "=" * (-len(payload) % 4)

        claims = json.loads(
            base64.urlsafe_b64decode(payload).decode("utf-8")
        )

        if claims.get("role") != "anon":
            raise AuthenticationConfigurationUnavailable("Expected anon role")

    except IdentityRejected:
        raise
    except Exception as exc:
        raise AuthenticationConfigurationUnavailable("Invalid public anon key") from exc

    return key


def parse_bearer_header(header):
    if not isinstance(header, str):
        raise IdentityRejected("Missing bearer token")

    if len(header) > 16391:
        raise IdentityRejected("Bearer token too large")

    match = re.fullmatch(
        r"Bearer ([A-Za-z0-9._~+/-]+={0,2})",
        header,
    )

    if not match or len(match.group(1)) < 20:
        raise IdentityRejected("Invalid bearer token")

    return match.group(1)


def parse_verified_user(payload):
    if not isinstance(payload, dict):
        raise IdentityRejected("Invalid authenticated user")

    raw_id = payload.get("id")

    if not isinstance(raw_id, str):
        raise IdentityRejected("Invalid authenticated user")

    try:
        user_id = UUID(raw_id)
    except (ValueError, TypeError, AttributeError):
        raise IdentityRejected("Invalid authenticated user")

    if user_id.version is None:
        raise IdentityRejected("Invalid authenticated user")

    return VerifiedLBHTIdentity(user_id=str(user_id))


class RejectRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


# A draft saves each pick separately, so the same sign-in is checked hundreds of times in a few minutes. A sign-in the
# provider has just accepted is remembered for IDENTITY_TTL_SECONDS (never past the token's own expiry), keyed by a
# hash of the token. Rejections and provider errors are never remembered. Signing out or removing an account
# therefore takes effect here within a minute.
IDENTITY_TTL_SECONDS = 60.0
IDENTITY_CACHE_MAX = 10000
_identity_lock = threading.Lock()
_identities: dict = {}
_tls_context = None


def reset_identity_cache() -> None:
    with _identity_lock:
        _identities.clear()


def _provider_opener():
    """The TLS settings are built once: loading the certificate list for every request is slow."""
    global _tls_context
    if _tls_context is None:
        _tls_context = ssl.create_default_context()
    return urllib.request.build_opener(RejectRedirects(), urllib.request.HTTPSHandler(context=_tls_context))


def _token_seconds_left(token) -> float:
    """Seconds until the token's own expiry; 0 (do not remember) when it cannot be read."""
    try:
        part = token.split(".")[1]
        return float(json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["exp"]) - time.time()
    except (IndexError, KeyError, TypeError, ValueError):
        return 0.0


def _remember(key, identity, token) -> None:
    lifetime = min(IDENTITY_TTL_SECONDS, _token_seconds_left(token))
    if lifetime <= 0:
        return
    now = time.monotonic()
    with _identity_lock:
        if len(_identities) >= IDENTITY_CACHE_MAX:
            for old in [k for k, (until, _) in _identities.items() if until <= now]:
                del _identities[old]
            if len(_identities) >= IDENTITY_CACHE_MAX:
                _identities.clear()
        _identities[key] = (now + lifetime, identity)


def verify_lbht_identity(
    authorization,
    provider_url=None,
    public_key=None,
    transport=None,
):
    # Server configuration is checked first so a misconfigured server reports 503
    # rather than blaming the user (BETA-07E). Both paths fail closed.
    origin = validate_auth_origin(
        provider_url
        if provider_url is not None
        else os.environ.get("LBHT_AUTH_SUPABASE_URL")
    )

    key = validate_public_key(
        public_key
        if public_key is not None
        else os.environ.get("LBHT_AUTH_SUPABASE_ANON_KEY")
    )

    token = parse_bearer_header(authorization)

    endpoint = origin + "/auth/v1/user"

    headers = {
        "Authorization": "Bearer " + token,
        "apikey": key,
        "Accept": "application/json",
    }

    if transport is not None:
        try:
            payload = transport(endpoint, headers)
        except Exception as exc:
            raise IdentityRejected("Authentication verification failed") from exc

        return parse_verified_user(payload)

    cache_key = hashlib.sha256(f"{origin}\n{key}\n{token}".encode("utf-8")).digest()
    with _identity_lock:
        remembered = _identities.get(cache_key)
    if remembered and time.monotonic() < remembered[0]:
        return remembered[1]

    request = urllib.request.Request(
        endpoint,
        headers=headers,
        method="GET",
    )

    opener = _provider_opener()

    try:
        with opener.open(request, timeout=5) as response:
            if response.status != 200:
                raise IdentityRejected("Authentication rejected")

            if response.headers.get_content_type() != "application/json":
                raise AuthenticationProviderUnavailable("Invalid authentication response")

            raw = response.read(65537)

            if len(raw) > 65536:
                raise AuthenticationProviderUnavailable("Authentication response too large")

            payload = json.loads(raw.decode("utf-8"))

    except IdentityRejected:
        raise
    except urllib.error.HTTPError as exc:
        # The provider answered. 401/403 (and other 4xx) reject the user's token;
        # rate limiting and 5xx mean the provider cannot verify anyone right now.
        if exc.code == 429 or exc.code >= 500:
            raise AuthenticationProviderUnavailable("Authentication provider unavailable") from exc
        raise IdentityRejected("Authentication rejected") from exc
    except (
        urllib.error.URLError,
        TimeoutError,
        OSError,
    ) as exc:
        raise AuthenticationProviderUnavailable("Authentication provider unavailable") from exc
    except (ValueError, UnicodeError) as exc:
        raise AuthenticationProviderUnavailable("Invalid authentication response") from exc

    identity = parse_verified_user(payload)
    _remember(cache_key, identity, token)
    return identity
