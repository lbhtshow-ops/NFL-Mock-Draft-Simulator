"""Preview card for shared drafts: the picture and page details social sites read from a shared link.

Sites such as X, Facebook, Threads and Bluesky don't accept a picture from another website. They fetch the shared
link themselves and show the picture its page names. The website sends those readers (and only those) to
``preview_page`` (see frontend/vercel.json); people opening the link still get the normal shared results page.

Both answers use the same token, contents and access rules as the shared results: a completed draft, not revoked.
"""
import hashlib
import html
import io
import re
import threading
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

from fastapi import Response
from fastapi.responses import HTMLResponse
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy.orm import Session

from . import models
from .draft_result_sharing import active_share, get_shared_results

SITE = "https://draft.lbhtshow.com"
# Owner decision 2026-12-31: the picture and card show LBHT's grade or, until there is one, the grade the member sees
# on their own results page (worked out in their browser, or made at their request). The shared results page itself
# still shows only grades made by LBHT's grader (decision D2).
SHOW_OWNER_GRADE = True

WIDTH, HEIGHT, MARGIN = 1200, 630, 56
MAX_ROWS = 16
GOLD, WHITE, SOFT, BLUE = "#f5b544", "#ffffff", "#b9c6d4", "#83c4ff"
TONES = {"A": "#3cc47f", "B": "#9bd35f", "C": "#e6b54a", "D": "#ee8a3c", "F": "#ef5b52"}
_LETTER = re.compile(r"[A-F][+-]?")
CACHE_SECONDS, UNGRADED_CACHE_SECONDS, CACHE_ENTRIES = 300.0, 30.0, 64
_lock = threading.Lock()
_pictures: dict = {}


def _letter(value) -> str | None:
    return value if isinstance(value, str) and _LETTER.fullmatch(value) else None


def _evaluations(db: Session, draft_id: int, bundle: dict) -> list:
    grade = (bundle.get("grade") or {}).get("verified")
    if not grade and SHOW_OWNER_GRADE:
        from .evaluation_reads import grade_view
        view = grade_view(db, db.get(models.MockDraft, draft_id))
        grade = view["verified"] or view["saved_original"] or view["current_model"]
    found = (grade or {}).get("evaluations")
    return [item for item in found if isinstance(item, dict)] if isinstance(found, list) else []


def draft_classes(bundle: dict, evaluations: list) -> list[dict]:
    """Each team the member ran, with its picks in draft order. Only letter grades are ever used."""
    classes = []
    for entry in bundle["controlled_teams"]:
        team = entry["team"]
        graded = next((item for item in evaluations if str((item.get("team") or {}).get("id")) == str(team["id"])), {})
        by_pick = {str((item.get("pick") or {}).get("id")): _letter(item.get("grade"))
                   for item in graded.get("selections") or [] if isinstance(item, dict)}
        picks = sorted((pick for pick in bundle["picks"] if pick["team"]["id"] == team["id"]), key=lambda pick: pick["draft_pick"]["pick_number"])
        classes.append({"team": team["name"], "grade": _letter(graded.get("grade")), "picks": [
            {"round": pick["draft_pick"]["round"], "number": pick["draft_pick"]["pick_number"], "name": pick["player"]["name"],
             "detail": " · ".join(part for part in (pick["player"]["position"], pick["player"]["college"]) if part),
             "grade": by_pick.get(str(pick["id"]))} for pick in picks]})
    return classes


@lru_cache(maxsize=64)
def _font(size: int):
    return ImageFont.load_default(size)  # ships with Pillow


@lru_cache(maxsize=1)
def _monogram():
    return Image.open(Path(__file__).parent / "assets" / "share_monogram.png").convert("RGBA").resize((52, 56))


def _plain(text: str) -> str:
    """The font has no glyphs beyond Western European letters: Ō becomes O instead of an empty box."""
    return "".join(c if ord(c) < 256 or c in "…–—‘’“”" else "".join(p for p in unicodedata.normalize("NFKD", c) if ord(p) < 128) for c in text)


def _text(draw, xy, text, size, fill, max_width=None, anchor="lm", bold=False) -> float:
    """Writes text, shrinking it a little and then shortening it to fit. Returns its width."""
    text, current = _plain(text), size
    if max_width is not None:
        while current > size * 0.75 and draw.textlength(text, font=_font(current)) > max_width:
            current -= 1
        while len(text) > 1 and draw.textlength(text, font=_font(current)) > max_width:
            text = text.rstrip("…")[:-1].rstrip() + "…"
    draw.text(xy, text, font=_font(current), fill=fill, anchor=anchor, stroke_width=max(1, current // 34) if bold else 0, stroke_fill=fill)
    return draw.textlength(text, font=_font(current))


def picture_rows(classes: list[dict]) -> list[dict]:
    if len(classes) == 1:
        rows = [{"tag": f"R{pick['round']} #{pick['number']}", "name": pick["name"], "detail": pick["detail"], "grade": pick["grade"]} for pick in classes[0]["picks"]]
        unit = "pick"
    else:  # several teams: one line each, led by the team's first pick
        rows = [{"tag": None, "name": item["team"], "detail": (f"#{item['picks'][0]['number']} {item['picks'][0]['name']}" if item["picks"] else "No picks"), "grade": item["grade"]} for item in classes]
        unit = "team"
    if len(rows) > MAX_ROWS:
        left = len(rows) - MAX_ROWS + 1
        rows = rows[:MAX_ROWS - 1] + [{"more": f"+ {left} more {unit}s"}]
    return rows


def draw_picture(year: int, classes: list[dict]) -> bytes:
    image = Image.new("RGB", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)
    for y in range(HEIGHT):
        part = y / HEIGHT
        draw.line([(0, y), (WIDTH, y)], fill=tuple(round(a + (b - a) * part) for a, b in zip((18, 38, 60), (6, 13, 22))))
    draw.rectangle([0, 0, WIDTH, 8], fill=GOLD)
    image.paste(_monogram(), (MARGIN, 34), _monogram())
    right = WIDTH - MARGIN
    only = classes[0] if len(classes) == 1 else None
    _text(draw, (MARGIN + 72, 62), f"LBHT · {year} NFL MOCK DRAFT", 30, GOLD, bold=True)
    heading = only["team"].upper() if only else f"{len(classes)} TEAMS"
    _text(draw, (MARGIN, 144), heading, 84, WHITE, 760 if only and only["grade"] else right - MARGIN, bold=True)
    if only and only["grade"]:
        _text(draw, (right, 50), "DRAFT GRADE", 24, SOFT, anchor="rm")
        _text(draw, (right, 134), only["grade"], 122, TONES[only["grade"][0]], anchor="rm", bold=True)

    rows = picture_rows(classes)
    columns = 1 if len(rows) <= 7 else 2
    per_column = -(-len(rows) // columns) or 1
    top, bottom, gap = 208, 564, 44
    row_height = min(64, (bottom - top) / per_column)
    size = int(row_height * (0.56 if columns == 1 else 0.5))
    width = (right - MARGIN - gap * (columns - 1)) / columns
    for index, row in enumerate(rows):
        x = MARGIN + (index // per_column) * (width + gap)
        y = top + (index % per_column) * row_height
        middle, end = y + row_height / 2, x + width
        draw.line([(x, y), (end, y)], fill="#2a4058", width=2)
        if "more" in row:
            _text(draw, (x, middle), row["more"], size, SOFT)
            continue
        if any(item.get("grade") for item in rows):
            if row["grade"]:
                _text(draw, (end, middle), row["grade"], size, TONES[row["grade"][0]], anchor="rm", bold=True)
            end -= size * 2
        left = x
        if row["tag"]:
            _text(draw, (x, middle), row["tag"], int(size * 0.76), BLUE)
            left += size * 3.7
        name_width = _text(draw, (left, middle), row["name"], size, WHITE, (end - left) * 0.64, bold=True)
        _text(draw, (end, middle), row["detail"], int(size * 0.74), SOFT, end - left - name_width - 20, anchor="rm")
    _text(draw, (MARGIN, 597), "Build your draft at draft.lbhtshow.com", 25, WHITE, bold=True)
    _text(draw, (right, 597), "Independent simulator · Not affiliated with the NFL", 18, "#93a5b8", anchor="rm")
    output = io.BytesIO()
    image.save(output, "PNG", optimize=True)
    return output.getvalue()


def picture(db: Session, token: str) -> Response:
    share = active_share(db, token)
    key = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = time.monotonic()
    with _lock:
        entry = _pictures.get(key)
    if entry is None or now >= entry[0]:
        bundle = get_shared_results(db, token)
        classes = draft_classes(bundle, _evaluations(db, share.mock_draft_id, bundle))
        graded = any(item["grade"] for item in classes)
        entry = (now + (CACHE_SECONDS if graded else UNGRADED_CACHE_SECONDS), draw_picture(bundle["draft"]["year"], classes))
        with _lock:
            if len(_pictures) >= CACHE_ENTRIES:
                _pictures.clear()
            _pictures[key] = entry
    return Response(entry[1], media_type="image/png", headers={"Cache-Control": "public, max-age=60"})


def preview_page(db: Session, token: str) -> HTMLResponse:
    share = active_share(db, token)
    bundle = get_shared_results(db, token)
    classes = draft_classes(bundle, _evaluations(db, share.mock_draft_id, bundle))
    only = classes[0] if len(classes) == 1 else None
    year = bundle["draft"]["year"]
    title = f"{year} NFL mock draft" + (f": {only['team']}" if only else "")
    details = ([f"Draft grade: {only['grade']}."] if only and only["grade"] else []) + ["See the full draft and build your own on LBHT."]
    url = f"{SITE}/shared-results/{token}"
    tags = [("og:type", "website"), ("og:site_name", "LBHT"), ("og:url", url), ("og:title", title), ("og:description", " ".join(details)),
            ("og:image", f"{url}/picture.png"), ("og:image:type", "image/png"), ("og:image:width", WIDTH), ("og:image:height", HEIGHT), ("og:image:alt", f"Picks from this {title}")]
    e = lambda value: html.escape(str(value), quote=True)  # noqa: E731
    metas = "".join(f'<meta property="{e(name)}" content="{e(value)}">' for name, value in tags)
    body = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{e(title)}</title>{metas}'
            f'<meta name="twitter:card" content="summary_large_image"><meta name="robots" content="noindex"></head>'
            f'<body><a href="{e(url)}">{e(title)}</a></body></html>')
    return HTMLResponse(body, headers={"Cache-Control": "no-store"})  # never kept: people get a different page at this address
