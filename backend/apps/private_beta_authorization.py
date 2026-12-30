"""Server-authoritative access to the simulator.

LBHT_PUBLIC_ACCESS=on opens it to every signed-in LBHT account. Any other value, or none, keeps the private-beta
allowlist, so turning the setting off closes the simulator to everyone but the owners and testers again.
"""

import os
from uuid import UUID

from fastapi import Depends, HTTPException

from .promotion_authorization import current_lbht_member


def public_access_enabled() -> bool:
    return os.environ.get("LBHT_PUBLIC_ACCESS", "").strip().lower() == "on"


def _configured_user_ids(variable: str) -> set[str]:
    configured = os.environ.get(variable, "")
    try:
        return {
            str(UUID(value.strip()))
            for value in configured.split(",")
            if value.strip()
        }
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=503,
            detail="Private beta access policy is unavailable",
        ) from exc


def private_beta_user_ids() -> set[str]:
    """Return the explicit owner/tester allowlist; never infer access from membership."""
    owners = _configured_user_ids("LBHT_PRIVATE_BETA_OWNER_USER_IDS")
    testers = _configured_user_ids("LBHT_PRIVATE_BETA_TESTER_USER_IDS")
    authorized = owners | testers
    if not owners or not authorized:
        raise HTTPException(
            status_code=503,
            detail="Private beta access policy is unavailable",
        )
    return authorized


def require_private_beta_member(identity=Depends(current_lbht_member)):
    if not public_access_enabled() and identity.user_id not in private_beta_user_ids():
        raise HTTPException(
            status_code=403,
            detail="This LBHT account is not authorized for the private beta",
        )
    return identity

