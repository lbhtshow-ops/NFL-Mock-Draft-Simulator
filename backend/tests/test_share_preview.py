"""Picture and preview card for shared drafts. In-memory SQLite, no network.

    venv/Scripts/python.exe backend/tests/test_share_preview.py [folder to save sample pictures]
"""
import io
import json
import os
import re
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from backend import main  # noqa: E402
from backend.apps import share_preview as sp  # noqa: E402
from fastapi import HTTPException  # noqa: E402

passed = 0


def check(name, ok):
    global passed
    assert ok, name
    passed += 1
    print("PASS", name)


NAMES = ["Arch Manning", "Bartholomew Featherstonehaugh-Smith Jr.", "D'Andre <b>Ōkafor</b>", "Cam Coleman", "Leonard Moore", "Jordan Seaton", "Dylan Stewart", "Colin Simmons"]


def bundle(count=7, teams=1, verified=True):
    controlled = [{"team": {"id": n + 1, "name": ["Ravens", "Buccaneers", "Commanders"][n % 3]}} for n in range(teams)]
    picks = [{"id": 100 + n, "player": {"name": NAMES[n % 8], "position": "EDGE", "college": "Texas A&M"}, "team": {"id": n % (teams + 1) + 1},
              "draft_pick": {"round": n // 32 + 1, "pick_number": n + 1}} for n in reversed(range(count * (teams + 1)))]
    grade = {"evaluations": [{"team": {"id": 1}, "grade": "A-", "selections": [{"pick": {"id": p["id"]}, "grade": "B+" if p["id"] % 4 else "Limited"} for p in picks]}]}
    return {"draft": {"name": "x", "year": 2027}, "controlled_teams": controlled, "picks": picks, "grade": {"verified": grade if verified else None}}


check("the owner's grade is on by default", sp.SHOW_OWNER_GRADE is True)
sp.SHOW_OWNER_GRADE = False  # the samples below have no database behind them
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
for label, args in {"seven": (7,), "three": (3,), "one": (1,), "twelve": (12,), "many": (40,), "teams": (3, 3), "all32": (1, 32), "none": (0,), "ungraded": (7, 1, False)}.items():
    data = bundle(*args)
    classes = sp.draft_classes(data, sp._evaluations(None, 1, data))
    png = sp.draw_picture(2027, classes)
    if out:
        (out / f"{label}.png").write_bytes(png)
    check(f"{label}: picture is 1200x630 and small ({len(png) // 1024} KB)", Image.open(io.BytesIO(png)).size == (1200, 630) and len(png) < 300_000)
    check(f"{label}: fits the row limit", len(sp.picture_rows(classes)) <= sp.MAX_ROWS)

one = sp.draft_classes(bundle(), sp._evaluations(None, 1, bundle()))[0]
check("only the team's own picks, in draft order", [p["number"] for p in one["picks"]] == [1, 3, 5, 7, 9, 11, 13])
check("only letter grades are used", one["grade"] == "A-" and {p["grade"] for p in one["picks"]} == {"B+", None})
check("a shortened list counts what is missing", sp.picture_rows(sp.draft_classes(bundle(40), []))[-1] == {"more": "+ 25 more picks"})

check("letters the font lacks fall back to plain ones", sp._plain("Ōkafor · José…") == "Okafor · José…")

TOKEN = "t" * 43
state = {"bundle": bundle(verified=False), "revoked": False, "drawn": 0}


def active(db, token):
    if token != TOKEN or state["revoked"]:
        raise HTTPException(status_code=404, detail="Shared draft results not found")
    return SimpleNamespace(mock_draft_id=1)


draw = sp.draw_picture


def counted(*args):
    state["drawn"] += 1
    return draw(*args)


sp.active_share, sp.draw_picture = active, counted
sp.get_shared_results = lambda db, token: state["bundle"]
main.app.dependency_overrides[main.get_db] = lambda: SimpleNamespace(get=lambda model, key: SimpleNamespace(id=key))
from backend.apps import evaluation_reads  # noqa: E402
saved = bundle()["grade"]["verified"]
evaluation_reads.grade_view = lambda db, draft: {"verified": None, "saved_original": saved, "current_model": None}
client = TestClient(main.app)
base = f"/shared-draft-results/{TOKEN}"
check("without LBHT's grade, none is shown", "grade" not in client.get(f"{base}/preview").text.lower())
sp.SHOW_OWNER_GRADE = True
page = client.get(f"{base}/preview")
check("the owner's grade is shown when allowed", "Draft grade: A-." in page.text)
check("preview needs no sign-in and is never cached", page.status_code == 200 and page.headers["cache-control"] == "no-store")
meta = dict(re.findall(r'<meta (?:property|name)="([^"]+)" content="([^"]*)">', page.text))
check("the card names this draft's own picture", meta["og:image"] == f"https://draft.lbhtshow.com/shared-results/{TOKEN}/picture.png" and meta["twitter:card"] == "summary_large_image")
check("no prospect names in the card text", not any(name.split()[0] in page.text for name in NAMES))
first, second = client.get(f"{base}/picture.png"), client.get(f"{base}/picture.png")
check("picture is served as PNG and drawn once", first.headers["content-type"] == "image/png" and first.content == second.content and state["drawn"] == 1)
state["revoked"] = True
check("a withdrawn link stops both at once", {client.get(f"{base}/{part}").status_code for part in ("picture.png", "preview")} == {404})
check("an unknown link has no picture", client.get("/shared-draft-results/nope/picture.png").status_code == 404)

config = json.loads((Path(__file__).parents[2] / "frontend" / "vercel.json").read_text(encoding="utf-8"))["rewrites"]
bots = re.compile(config[1]["has"][0]["value"])
for agent in ["Twitterbot/1.0", "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "meta-externalagent/1.1", "WhatsApp/2.23.20.0 A", "Slackbot-LinkExpanding 1.0", "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)", "TelegramBot (like TwitterBot)", "LinkedInBot/1.0", "Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)", "Mozilla/5.0 (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)"]:
    check(f"preview goes to {agent[:30]}", bool(bots.fullmatch(agent)))
for agent in ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/22A [FBAN/FBIOS;FBAV/480.0]", "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone/10.5", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36", "Mozilla/5.0 (Linux; Android 15) Instagram 350.0 Android"]:
    check(f"people get the normal page: {agent[-26:]}", not bots.fullmatch(agent))
check("the catch-all page stays last", config[-1] == {"source": "/(.*)", "destination": "/index.html"})
print(f"{passed} share preview checks passed")
