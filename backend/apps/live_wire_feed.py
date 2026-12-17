"""Read-only aggregation for current football news used by Draft Wire.

FIE permitted sources (2026-12-17): stories come from the GDELT news index, which is free and
openly licensed for commercial use with attribution. Only a story's headline, outlet, time and
link are kept; no article text or summary is stored or shown. The index is asked at most once
per refresh window; between refreshes, and when the index is busy, the last good result is served.
"""

from __future__ import annotations

import hashlib
import json
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc"
USER_AGENT = "research-client/0.1"
REFRESH_SECONDS = 15 * 60
# Outlets never shown (prohibited or withheld sources).
EXCLUDED_DOMAINS = ("walterfootball.com", "espn.com", "espn.go.com")
QUERIES = (
    ("PROSPECTS", '("nfl draft" OR "draft prospect" OR "declares for the draft" OR "return to school" OR "senior bowl") sourcelang:english'),
    ("NFL", '("nfl" (trade OR signs OR released OR "injured reserve" OR "head coach" OR "general manager")) sourcelang:english'),
)
_DRAFT_TERMS = ("draft", "prospect", "combine", "senior bowl", "declare", "return to school", "returning to")

_cache_lock = threading.Lock()
_cache: dict = {"at": 0.0, "payload": None}


def _read_json(url: str, timeout: float = 12.0):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT})
    with urlopen(request, timeout=timeout) as response:
        return json.load(response)


def _query_url(query: str, timespan: str = "2d", records: int = 60) -> str:
    params = {"query": query, "mode": "ArtList", "format": "json", "maxrecords": records, "timespan": timespan, "sort": "DateDesc"}
    return f"{GDELT_DOC_API}?{urlencode(params)}"


def _published(seendate) -> str | None:
    try:
        return datetime.strptime(str(seendate), "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc).isoformat()
    except (TypeError, ValueError):
        return None


def normalize_gdelt_articles(payload: dict, category: str) -> list[dict]:
    items = []
    for article in (payload or {}).get("articles", []) or []:
        headline = " ".join(str(article.get("title") or "").split())
        href = str(article.get("url") or "").strip()
        published = _published(article.get("seendate"))
        domain = str(article.get("domain") or urlparse(href).hostname or "").lower().removeprefix("www.")
        if not headline or not href.startswith(("https://", "http://")) or not published or not domain:
            continue
        if any(domain == blocked or domain.endswith(f".{blocked}") for blocked in EXCLUDED_DOMAINS):
            continue
        if str(article.get("language") or "English").lower() != "english":
            continue
        story_id = href.split("#", 1)[0].split("?", 1)[0].rstrip("/").lower()
        item_category = "PROSPECTS" if any(term in headline.lower() for term in _DRAFT_TERMS) else category
        items.append({
            "id": f"wire-{hashlib.sha1(story_id.encode()).hexdigest()[:16]}",
            "canonicalStoryId": story_id,
            "headline": headline,
            "detail": "",
            "publisher": domain,
            "attribution": domain,
            "publishedAt": published,
            "href": href,
            "category": item_category,
            "verificationStatus": "CREDIBLY_REPORTED",
            "type": "prospect" if item_category == "PROSPECTS" else "league-intel",
            "_categoryText": [],
        })
    return items


def _fetch_uncached(reader, prospect_index, pause) -> dict:
    items = []
    seen_ids: set[str] = set()
    seen_headlines: set[str] = set()
    for position, (category, query) in enumerate(QUERIES):
        if position:
            pause(6)  # the index asks for at most one request every five seconds
        for item in normalize_gdelt_articles(reader(_query_url(query)), category):
            headline_key = item["headline"].lower()
            if item["canonicalStoryId"] in seen_ids or headline_key in seen_headlines:
                continue
            seen_ids.add(item["canonicalStoryId"])
            seen_headlines.add(headline_key)
            items.append(item)
    from .prospect_news import associate
    associate(items, prospect_index or {})
    items.sort(key=lambda item: item["publishedAt"], reverse=True)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "publisher": "GDELT news index",
        "attribution": "Story index: The GDELT Project (gdeltproject.org). Headlines link to each outlet.",
        "sources": [GDELT_DOC_API],
        "items": items[:80],
    }


def reset_cache() -> None:
    with _cache_lock:
        _cache["at"] = 0.0
        _cache["payload"] = None


def fetch_live_wire_feed(reader=_read_json, prospect_index=None, now=None, pause=time.sleep) -> dict:
    """Serve the cached result within the refresh window; refresh otherwise; on failure keep the last good result."""
    current = time.time() if now is None else now
    with _cache_lock:
        cached = _cache["payload"]
        if cached and current - _cache["at"] < REFRESH_SECONDS:
            return cached
    try:
        payload = _fetch_uncached(reader, prospect_index, pause)
    except Exception:
        if cached:
            return {**cached, "stale": True}
        raise
    if not payload["items"] and cached:
        return {**cached, "stale": True}
    with _cache_lock:
        _cache["at"] = current
        _cache["payload"] = payload
    return payload
