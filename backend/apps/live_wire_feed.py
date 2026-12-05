"""Read-only aggregation for current football news used by Draft Wire."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from urllib.request import Request, urlopen

SOURCES = (
    ("NFL", "https://site.api.espn.com/apis/site/v2/sports/football/nfl/news"),
    ("COLLEGE", "https://site.api.espn.com/apis/site/v2/sports/football/college-football/news"),
)
_DRAFT_TERMS = ("draft", "prospect", "combine", "senior bowl", "mock draft")


def _read_json(url: str, timeout: float = 8.0):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "LBHT-Draft-Wire/1.0"})
    with urlopen(request, timeout=timeout) as response:
        return json.load(response)


def normalize_espn_articles(payload: dict, category: str) -> list[dict]:
    items = []
    for article in payload.get("articles", []):
        headline = str(article.get("headline") or "").strip()
        detail = str(article.get("description") or "").strip()
        published = article.get("published") or article.get("lastModified")
        href = (((article.get("links") or {}).get("web") or {}).get("href"))
        article_id = article.get("id")
        if not headline or not published or not href or article_id is None:
            continue
        topic = f"{headline} {detail}".lower()
        item_category = "PROSPECTS" if any(term in topic for term in _DRAFT_TERMS) else category
        items.append({
            "id": f"espn-{article_id}",
            "canonicalStoryId": f"espn-story-{article_id}",
            "headline": headline,
            "detail": detail,
            "publisher": "ESPN",
            "attribution": f"ESPN · {article['byline']}" if article.get("byline") else "ESPN",
            "publishedAt": published,
            "href": href,
            "category": item_category,
            "verificationStatus": "CREDIBLY_REPORTED",
            "type": "prospect" if item_category == "PROSPECTS" else "league-intel",
            # ESPN team/athlete tags help confirm a prospect's school (removed after association).
            "_categoryText": [str(c.get("description") or "") for c in article.get("categories", []) if isinstance(c, dict)],
        })
    return items


def fetch_live_wire_feed(reader=_read_json, prospect_index=None) -> dict:
    items = []
    seen = set()
    for category, url in SOURCES:
        for item in normalize_espn_articles(reader(url), category):
            fingerprint = item["canonicalStoryId"]
            if fingerprint not in seen:
                seen.add(fingerprint)
                items.append(item)
    from .prospect_news import associate
    associate(items, prospect_index or {})
    items.sort(key=lambda item: item["publishedAt"], reverse=True)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "publisher": "ESPN",
        "sources": [url for _, url in SOURCES],
        "items": items,
    }

