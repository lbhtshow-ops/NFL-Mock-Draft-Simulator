"""BETA-13 Package C: associate Draft Wire stories with verified canonical prospect identifiers.

Strict identity rule (an unsupported association is worse than none):
* the prospect's full name appears in the headline or description as whole words, AND
* that full name belongs to exactly one draftable inventory prospect, AND
* the prospect's school appears in the same story (headline, description, or ESPN team/athlete categories).
A story is linked once per prospect (deduplicated by canonicalStoryId). Source attribution, publication time and
the matching evidence are kept on the association. Nothing is fabricated: unmatched stories stay unlinked.
"""
from __future__ import annotations

import re
import unicodedata

NEWS_TYPES = (
    ("INJURY", ("injur", "surgery", "out for the season", "medical", "torn", "fracture", "recovery", "return from")),
    ("TRANSFER", ("transfer portal", "transfers to", "commits to", "entering the portal", "enter the portal")),
    ("DECLARATION", ("declare", "declares", "declaring", "entering the nfl draft", "enter the nfl draft", "return to school", "returning for")),
    ("ELIGIBILITY", ("eligib", "waiver", "suspend", "ncaa ruling")),
    ("ATHLETIC_TESTING", ("combine", "pro day", "40-yard", "vertical", "bench press", "senior bowl", "shrine bowl")),
    ("PERFORMANCE", ("touchdown", "yards", "sacks", "interception", "record", "career-high", "player of the week")),
)


def _norm(text: str) -> str:
    text = re.sub(r"['\u2019]s\b", "", str(text or ""))  # possessive: "Notre Dame's" -> "Notre Dame"
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9 ]+", " ", text.replace("'", "").replace(".", "")).strip()


def build_prospect_index(players) -> dict:
    """players: iterable of dicts with name, college, application_prospect_ref, draftable."""
    by_name: dict[str, list[dict]] = {}
    for row in players:
        if not row.get("draftable") or not row.get("application_prospect_ref"):
            continue
        by_name.setdefault(_norm(row["name"]), []).append(row)
    return {name: rows[0] for name, rows in by_name.items() if len(rows) == 1 and len(name.split()) >= 2}


def classify(text: str) -> str:
    lowered = text.lower()
    for label, terms in NEWS_TYPES:
        if any(term in lowered for term in terms):
            return label
    return "SCOUTING_OR_GENERAL"


def associate(items: list[dict], index: dict) -> list[dict]:
    for item in items:
        text = f"{item.get('headline', '')} {item.get('detail', '')}"
        haystack = f" {_norm(text)} "
        context = f" {_norm(text + ' ' + ' '.join(item.get('_categoryText', [])))} "
        links = []
        for name, row in index.items():
            if f" {name} " not in haystack:
                continue
            school = _norm(row.get("college"))
            if not school or f" {school} " not in context:
                continue
            links.append({"applicationProspectRef": row["application_prospect_ref"], "name": row["name"], "school": row.get("college"),
                          "evidence": "FULL_NAME_AND_SCHOOL_IN_STORY", "newsType": classify(text)})
        item.pop("_categoryText", None)
        if links:
            item["prospects"] = links
            item["prospectRefs"] = [link["applicationProspectRef"] for link in links]
    return items
