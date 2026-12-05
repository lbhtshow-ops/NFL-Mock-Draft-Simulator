"""BETA-13 controlled per-prospect delivery of FIE statistical facts (CollegeFootballData-derived).

GET /prospect-intelligence/facts/{application_prospect_ref}

* Private beta members only (the existing authenticated API and access control).
* Authentication is not treated as sufficient: every member is limited per minute, and the number of DISTINCT
  prospects one member may open per hour and per day is capped, so the endpoint cannot be used to pull the
  dataset in bulk. There is no list or bulk route.
* Serves only previously acquired and validated records from fie_prospect_fact_projections. It never calls
  the provider.
* Each response carries freshness metadata and the provider attribution.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from . import models
from .private_beta_authorization import require_private_beta_member

ATTRIBUTION = "Data provided by CollegeFootballData.com"
REF_PATTERN = re.compile(r"^app-prospect:\d{4}:[a-z0-9-]{1,120}(?::[a-z0-9-]{1,40})?$")


def _int_env(name: str, default: int) -> int:
    try:
        value = int(os.getenv(name, default))
        return value if value > 0 else default
    except (TypeError, ValueError):
        return default


class ExtractionGuard:
    """Per-member request rate plus distinct-prospect caps (rolling hour and day). In-process and thread-safe;
    the backend runs as one Render instance, so no shared store is needed."""

    def __init__(self, per_minute: int, distinct_per_hour: int, distinct_per_day: int, clock=time.monotonic):
        self.per_minute, self.distinct_per_hour, self.distinct_per_day = per_minute, distinct_per_hour, distinct_per_day
        self.clock = clock
        self._lock = threading.Lock()
        self._requests = defaultdict(deque)       # member -> request times (last minute)
        self._opened = defaultdict(dict)          # member -> {ref: last time opened}

    def check(self, member: str, ref: str):
        """Return None when allowed, else (reason, retry_after_seconds)."""
        now = self.clock()
        with self._lock:
            requests = self._requests[member]
            while requests and now - requests[0] >= 60:
                requests.popleft()
            if len(requests) >= self.per_minute:
                return "RATE_LIMITED", max(1, int(60 - (now - requests[0])) + 1)
            opened = self._opened[member]
            for key in [k for k, t in opened.items() if now - t >= 86400]:
                del opened[key]
            if ref not in opened:
                last_hour = sum(1 for t in opened.values() if now - t < 3600)
                if last_hour >= self.distinct_per_hour:
                    return "DISTINCT_PROSPECT_HOURLY_CAP", 3600
                if len(opened) >= self.distinct_per_day:
                    return "DISTINCT_PROSPECT_DAILY_CAP", 86400
            requests.append(now)
            opened[ref] = now
            return None


guard = ExtractionGuard(
    per_minute=_int_env("LBHT_FACTS_PER_MINUTE", 30),
    distinct_per_hour=_int_env("LBHT_FACTS_DISTINCT_PER_HOUR", 120),
    distinct_per_day=_int_env("LBHT_FACTS_DISTINCT_PER_DAY", 300),
)


def build_router(get_db) -> APIRouter:
    router = APIRouter()

    @router.get("/prospect-intelligence/facts/{application_prospect_ref}")
    def get_prospect_facts(application_prospect_ref: str, response: Response, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
        ref = str(application_prospect_ref or "").strip().lower()
        if not REF_PATTERN.match(ref):
            raise HTTPException(status_code=400, detail="Invalid prospect reference")
        blocked = guard.check(str(identity.user_id), ref)
        if blocked:
            reason, retry_after = blocked
            raise HTTPException(status_code=429, detail=reason, headers={"Retry-After": str(retry_after)})
        response.headers["Cache-Control"] = "private, max-age=300"
        row = db.get(models.FieProspectFactProjection, ref)
        if row is None:
            return {"applicationProspectRef": ref, "status": "UNAVAILABLE", "record": None, "freshness": None, "attribution": None}
        try:
            record = json.loads(row.payload_json)
        except ValueError:
            raise HTTPException(status_code=500, detail="Stored prospect facts are unreadable")
        return {
            "applicationProspectRef": ref,
            "status": "AVAILABLE",
            "record": record,
            "freshness": {
                "materializedAt": row.materialized_at.isoformat() if row.materialized_at else None,
                "observedThrough": row.observed_through.isoformat() if row.observed_through else None,
                "fieRecordId": row.fie_record_id,
                "fieContract": row.fie_contract,
                "fieContractVersion": row.fie_contract_version,
                "contentHash": row.content_hash,
            },
            "attribution": row.attribution or ATTRIBUTION,
            "publicationScope": row.publication_scope,
        }

    return router
