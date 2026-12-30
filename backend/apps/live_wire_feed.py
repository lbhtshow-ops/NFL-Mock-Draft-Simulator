"""Read-only aggregation for current football news used by Draft Wire.

FIE permitted sources (2026-12-17): stories come from the GDELT news index, which is free and
openly licensed for commercial use with attribution. Only a story's headline, outlet, time and
link are kept; no article text or summary is stored or shown. The index is asked at most once
per refresh window; between refreshes, and when the index is busy, the last good result is served.
"""

from __future__ import annotations

import hashlib
import html
import io
import re
import zipfile
import json
import logging
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc"
USER_AGENT = "research-client/0.1"
REFRESH_SECONDS = 15 * 60
# Outlets never shown (prohibited or withheld sources).
# Owner decision 2026-12-17: any outlet except these.
EXCLUDED_DOMAINS = ("walterfootball.com", "outkick.com", "barstoolsports.com")
QUERIES = (
    ("PROSPECTS", '("nfl draft" OR "draft prospect" OR "declares for the draft" OR "return to school" OR "senior bowl") sourcelang:english'),
    ("NFL", '("nfl" (trade OR signs OR released OR "injured reserve" OR "head coach" OR "general manager")) sourcelang:english'),
)
_DRAFT_TERMS = ("draft", "prospect", "combine", "senior bowl", "declare", "return to school", "returning to")

_cache_lock = threading.Lock()
_cache: dict = {"at": 0.0, "payload": None}
# One refresh at a time: each one downloads news files, and several at once can exhaust the service's memory.
_refresh_lock = threading.Lock()
_failures = {"count": 0}
_background = {"running": False}
log = logging.getLogger("lbht.draft_wire")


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


_TITLE_SUFFIX = re.compile(r"\s+(?:-|\u2013|\u2014|\||\ufffd)\s+((?:(?!\s(?:-|\u2013|\u2014|\||\ufffd)\s).){2,45})$")
_COLLEGE = re.compile(r"\b(ncaa|college|cfp|college football playoff|bowl|transfer portal|heisman|sec|big ten|big 12|acc|pac-12|fcs|fbs)\b", re.I)
_NFL_SIGNAL = re.compile(r"\b(nfl|super bowl|pro bowl)\b", re.I)


def clean_headline(title: str) -> str:
    """Collapse spaces, repair a mis-decoded dash and drop a trailing " - Outlet Name" suffix."""
    text = " ".join(str(title or "").split())
    match = _TITLE_SUFFIX.search(text)
    words = match.group(1).split() if match else []
    looks_like_outlet = bool(words) and all(w[:1].isupper() or w[:1].isdigit() or w.lower() in {"of", "the", "and", "&", "on", "at"} for w in words)
    if match and looks_like_outlet and len(text) - len(match.group(0)) >= 25:
        text = text[: match.start()].rstrip()
    return text.replace("\ufffd", "\u2013").strip()


def headline_key(headline: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", headline.lower()).strip()


def classify(headline: str, default: str) -> str:
    if any(term in headline.lower() for term in _DRAFT_TERMS):
        return "PROSPECTS"
    if _COLLEGE.search(headline) and not _NFL_SIGNAL.search(headline):
        return "COLLEGE"
    return default


def normalize_gdelt_articles(payload: dict, category: str) -> list[dict]:
    items = []
    for article in (payload or {}).get("articles", []) or []:
        headline = clean_headline(article.get("title"))
        href = str(article.get("url") or "").strip()
        published = _published(article.get("seendate"))
        domain = str(article.get("domain") or urlparse(href).hostname or "").lower().removeprefix("www.")
        if not headline or not href.startswith(("https://", "http://")) or not published or not domain:
            continue
        if any(domain == blocked or domain.endswith(f".{blocked}") for blocked in EXCLUDED_DOMAINS):
            continue
        if _NOT_FOOTBALL.search(re.sub(r"[-_.]", " ", domain)) or _NOT_FOOTBALL.search(headline):
            continue
        if str(article.get("language") or "English").lower() != "english":
            continue
        story_id = href.split("#", 1)[0].split("?", 1)[0].rstrip("/").lower()
        item_category = classify(headline, category)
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


# Fallback when the search index is busy: GDELT's public 15-minute GKG files (same provider and
# terms). Only page titles, outlets, times and links of football stories are kept, in memory.
GKG_URL = "https://data.gdeltproject.org/gdeltv2/{slot}.gkg.csv.zip"
GKG_FILES_PER_REFRESH = 4          # one hour of files per refresh
GKG_KEEP_HOURS = 48
_FOOTBALL = re.compile(r"\b(nfl|college football|quarterback|linebacker|cornerback|wide receiver|running back|tight end|edge rusher|heisman|senior bowl|nfl combine|scouting combine|pro day|mock draft|nfl draft|draft prospect|bowl game|cfp|transfer portal)\b", re.I)
_NOT_FOOTBALL = re.compile(r"\b(financial|planner|planners|advisor|advisors|wealth|retirement|investor|fintech)\b", re.I)
_PROSPECT_TERMS = re.compile(r"\b(draft|prospect|declar\w*|return(s|ing)? (to|for)|departure|opt(s|ing)? out|senior bowl|nfl combine|scouting combine|pro day|transfer portal|heisman|all-america\w*)\b", re.I)
GKG_FILES_COLD_START = 8            # two hours on the first refresh after a restart
_gkg_rows: dict[str, list] = {}


def _read_bytes(url: str, timeout: float = 60.0) -> bytes:
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=timeout) as response:
        return response.read()


def _gkg_slots(now_ts: float, count: int) -> list[str]:
    newest = int((now_ts - 20 * 60) // 900) * 900
    return [datetime.fromtimestamp(newest - i * 900, tz=timezone.utc).strftime("%Y%m%d%H%M%S") for i in range(count)]


def _gkg_football_rows(slot: str, fetch_bytes) -> list:
    if slot in _gkg_rows:
        return _gkg_rows[slot]
    rows = []
    # Read one line at a time: an unpacked file is far larger than its download and is never held whole.
    with zipfile.ZipFile(io.BytesIO(fetch_bytes(GKG_URL.format(slot=slot)))) as archive, \
            archive.open(archive.namelist()[0]) as member, \
            io.TextIOWrapper(member, encoding="utf-8", errors="replace", newline="\n") as lines:
        for line in lines:
            cols = line.rstrip("\n").split("\t")
            if len(cols) < 27:
                continue
            title_match = re.search(r"<PAGE_TITLE>([^<]*)", cols[26])
            title = html.unescape(title_match.group(1)).strip() if title_match else ""
            if title and _FOOTBALL.search(title) and not _NOT_FOOTBALL.search(title):
                rows.append({"seendate": f"{cols[1][:8]}T{cols[1][8:14]}Z", "domain": cols[3], "url": cols[4], "title": title, "language": "English"})
    _gkg_rows[slot] = rows
    return rows


def _gkg_payloads(now_ts: float, fetch_bytes) -> list[tuple[str, dict]]:
    for slot in _gkg_slots(now_ts, GKG_FILES_PER_REFRESH if _gkg_rows else GKG_FILES_COLD_START):
        try:
            _gkg_football_rows(slot, fetch_bytes)
        except Exception:
            continue
    keep = set(_gkg_slots(now_ts, GKG_KEEP_HOURS * 4))
    for slot in [slot for slot in _gkg_rows if slot not in keep]:
        _gkg_rows.pop(slot, None)
    rows = [row for slot in sorted(_gkg_rows, reverse=True) for row in _gkg_rows[slot]]
    return [
        ("PROSPECTS", {"articles": [row for row in rows if _PROSPECT_TERMS.search(row["title"])]}),
        ("NFL", {"articles": [row for row in rows if not _PROSPECT_TERMS.search(row["title"])]}),
    ]


def _search_payloads(reader, pause) -> list[tuple[str, dict]]:
    payloads = []
    for position, (category, query) in enumerate(QUERIES):
        if position:
            pause(6)  # the index asks for at most one request every five seconds
        payloads.append((category, reader(_query_url(query))))
    return payloads


def _fetch_uncached(reader, prospect_index, pause, fetch_bytes=None, now_ts=None) -> dict:
    items = []
    seen_ids: set[str] = set()
    seen_headlines: set[str] = set()
    try:
        payloads = _search_payloads(reader, pause)
        mode = "GDELT news index"
    except Exception:
        if fetch_bytes is None:
            raise
        payloads = _gkg_payloads(time.time() if now_ts is None else now_ts, fetch_bytes)
        mode = "GDELT 15-minute files"
    for category, payload in payloads:
        for item in normalize_gdelt_articles(payload, category):
            key = headline_key(item["headline"])
            if item["canonicalStoryId"] in seen_ids or key in seen_headlines:
                continue
            seen_ids.add(item["canonicalStoryId"])
            seen_headlines.add(key)
            items.append(item)
    from .prospect_news import associate
    associate(items, prospect_index or {})
    items.sort(key=lambda item: item["publishedAt"], reverse=True)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "publisher": mode,
        "attribution": "Story index: The GDELT Project (gdeltproject.org). Headlines link to each outlet.",
        "sources": [GDELT_DOC_API],
        "items": items[:80],
    }


def reset_cache() -> None:
    _gkg_rows.clear()
    with _cache_lock:
        _cache["at"] = 0.0
        _cache["payload"] = None


def _refresh_in_background(build_index) -> None:
    def work():
        try:
            fetch_live_wire_feed(prospect_index=build_index())
        except Exception:
            log.warning("Draft Wire refresh failed", exc_info=True)
        finally:
            _background["running"] = False

    with _cache_lock:
        if _background["running"]:
            return
        _background["running"] = True
    try:
        threading.Thread(target=work, daemon=True, name="lbht-draft-wire").start()
    except RuntimeError:  # no thread available right now; the next request tries again
        _background["running"] = False


def current_live_wire_feed(build_index) -> dict:
    """The latest stories, at once. A due refresh (which can take half a minute) runs in the background, so no
    request ever waits for the news source. Just after a restart the list is empty until the first refresh ends;
    the page then keeps the stories it showed last."""
    with _cache_lock:
        payload, at = _cache["payload"], _cache["at"]
    if payload is None or time.time() - at >= REFRESH_SECONDS:
        _refresh_in_background(build_index)
    if payload is None:
        return {"generatedAt": datetime.now(timezone.utc).isoformat(), "publisher": "GDELT", "sources": [GDELT_DOC_API],
                "items": [], "stale": True}
    return payload


def fetch_live_wire_feed(reader=_read_json, prospect_index=None, now=None, pause=time.sleep, fetch_bytes=_read_bytes) -> dict:
    """Serve the cached result within the refresh window; refresh otherwise; on failure keep the last good result.

    Only one request refreshes at a time. Meanwhile the others get the last good result at once or, when there is
    none yet (just after a restart), wait for that refresh and share its outcome.
    """
    current = time.time() if now is None else now
    with _cache_lock:
        cached = _cache["payload"]
        if cached and current - _cache["at"] < REFRESH_SECONDS:
            return cached
        failures_seen = _failures["count"]
    if not _refresh_lock.acquire(blocking=not cached):
        return cached
    try:
        with _cache_lock:  # another request may have finished a refresh since the check above
            cached = _cache["payload"]
            if cached and current - _cache["at"] < REFRESH_SECONDS:
                return cached
            if not cached and _failures["count"] != failures_seen:
                raise RuntimeError("News refresh failed")
        try:
            payload = _fetch_uncached(reader, prospect_index, pause, fetch_bytes, current)
        except Exception:
            if cached:
                return {**cached, "stale": True}
            with _cache_lock:
                _failures["count"] += 1
            raise
        if not payload["items"] and cached:
            return {**cached, "stale": True}
        with _cache_lock:
            _cache["at"] = current
            _cache["payload"] = payload
        return payload
    finally:
        _refresh_lock.release()
