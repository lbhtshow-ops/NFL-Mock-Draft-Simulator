"""Verified LBHT member and server-authoritative promotion administrator boundary."""

import os
import re
from uuid import UUID

from fastapi import Depends, Header, HTTPException

from .P27B3B1_lbht_identity_rc2 import (
    AuthenticationConfigurationUnavailable,
    AuthenticationProviderUnavailable,
    IdentityRejected,
    verify_lbht_identity,
)


def _trusted_auth_config():
    project_ref = os.environ.get("LBHT_AUTH_SUPABASE_PROJECT_REF", "").strip()
    origin = f"https://{project_ref}.supabase.co"
    configured_url = os.environ.get("LBHT_AUTH_SUPABASE_URL", "").rstrip("/")
    public_key = os.environ.get("LBHT_AUTH_SUPABASE_ANON_KEY", "")
    if not re.fullmatch(r"[a-z0-9]{20}", project_ref) or configured_url != origin or not public_key:
        raise AuthenticationConfigurationUnavailable("Trusted LBHT authentication configuration unavailable")
    return origin, public_key


def current_lbht_member(authorization: str | None = Header(default=None)):
    """Fail closed. 401: missing/invalid/expired user credentials. 503: required
    server configuration is unavailable or the identity provider cannot verify
    anyone right now (the client must not treat this as a signed-out user).
    Details never include configuration values, tokens or provider responses."""
    try:
        origin, public_key = _trusted_auth_config()
        return verify_lbht_identity(authorization, provider_url=origin, public_key=public_key)
    except AuthenticationConfigurationUnavailable as exc:
        raise HTTPException(status_code=503, detail="LBHT authentication is temporarily unavailable") from exc
    except AuthenticationProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail="LBHT authentication is temporarily unavailable") from exc
    except IdentityRejected as exc:
        raise HTTPException(status_code=401, detail="LBHT authentication required") from exc


def require_promotion_administrator(identity=Depends(current_lbht_member)):
    """Fail closed unless the verified Supabase UUID is in trusted server config."""
    configured = os.environ.get("LBHT_PROMOTION_ADMIN_USER_IDS", "")
    try:
        admin_ids = {str(UUID(value.strip())) for value in configured.split(",") if value.strip()}
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Promotion administrator policy is unavailable") from exc
    if not admin_ids:
        raise HTTPException(status_code=503, detail="Promotion administrator policy is unavailable")
    if identity.user_id not in admin_ids:
        raise HTTPException(status_code=403, detail="Promotion administrator permission required")
    return identity


def require_content_administrator(identity=Depends(current_lbht_member)):
    """Shared fail-closed content administration boundary for promotions and scouting."""
    configured = os.environ.get("LBHT_CONTENT_ADMIN_USER_IDS", "").strip() or os.environ.get("LBHT_PROMOTION_ADMIN_USER_IDS", "")
    try:
        admin_ids = {str(UUID(value.strip())) for value in configured.split(",") if value.strip()}
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Content administrator policy is unavailable") from exc
    if not admin_ids:
        raise HTTPException(status_code=503, detail="Content administrator policy is unavailable")
    if identity.user_id not in admin_ids:
        raise HTTPException(status_code=403, detail="Content administrator permission required")
    return identity
