"""BETA-13 Package C verification: strict prospect association (fixtures) + one live read of the ESPN feed.
Usage: python backend/scripts/verify_beta13_prospect_news.py <sqlite DATABASE_URL>"""
import os, sys, json
os.environ["DATABASE_URL"] = sys.argv[1]
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
import sqlalchemy
_real = sqlalchemy.create_engine
sqlalchemy.create_engine = lambda u, **kw: _real(u, connect_args={"check_same_thread": False}) if str(u).startswith("sqlite") else _real(u, **kw)
from backend.apps.prospect_news import build_prospect_index, associate
from backend.apps.live_wire_feed import normalize_espn_articles
failed = []
def check(ok, label):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok: failed.append(label)
index = build_prospect_index([
    {"name": "Bryce Young", "college": "Notre Dame", "application_prospect_ref": "app-prospect:2027:bryce-young", "draftable": True},
    {"name": "Caleb Downs", "college": "Ohio State", "application_prospect_ref": "app-prospect:2027:caleb-downs", "draftable": True},
    {"name": "John Smith", "college": "Iowa", "application_prospect_ref": "a", "draftable": True},
    {"name": "John Smith", "college": "Utah", "application_prospect_ref": "b", "draftable": True},
])
payload = {"articles": [
    {"id": 1, "headline": "Bryce Young throws for 300 yards as Panthers win", "description": "Carolina QB", "published": "2026-12-01T00:00:00Z", "links": {"web": {"href": "https://espn.com/1"}}},
    {"id": 2, "headline": "Notre Dame's Bryce Young records two sacks", "description": "Irish edge", "published": "2026-12-01T00:00:00Z", "links": {"web": {"href": "https://espn.com/2"}}},
    {"id": 3, "headline": "Caleb Downs leaves with an injury", "description": "", "published": "2026-12-01T00:00:00Z", "links": {"web": {"href": "https://espn.com/3"}}, "categories": [{"type": "team", "description": "Ohio State Buckeyes"}]},
    {"id": 4, "headline": "John Smith declares for the draft", "description": "Iowa", "published": "2026-12-01T00:00:00Z", "links": {"web": {"href": "https://espn.com/4"}}},
]}
items = associate(normalize_espn_articles(payload, "COLLEGE"), index)
by = {i["id"]: i for i in items}
check("prospects" not in by["espn-1"], "same name without the school is not linked (NFL Bryce Young)")
check(by["espn-2"].get("prospectRefs") == ["app-prospect:2027:bryce-young"] and by["espn-2"]["prospects"][0]["newsType"] == "PERFORMANCE", "name + school links the prospect (performance)")
check(by["espn-3"].get("prospectRefs") == ["app-prospect:2027:caleb-downs"] and by["espn-3"]["prospects"][0]["newsType"] == "INJURY", "school confirmed from ESPN team tag; injury classified")
check("prospects" not in by["espn-4"], "an ambiguous inventory name is never linked")
check(all("_categoryText" not in i for i in items) and all(i["publisher"] == "ESPN" and i["href"] for i in items), "attribution and link kept; internal fields removed")
# Live read (public ESPN JSON, read-only) through the real route with the isolated database.
from fastapi.testclient import TestClient
from backend.main import app
live = TestClient(app).get("/live-wire")
body = live.json() if live.status_code == 200 else {}
linked = [i for i in body.get("items", []) if i.get("prospects")]
check(live.status_code == 200, f"live route ok ({live.status_code}); {len(body.get('items', []))} stories, {len(linked)} linked")
for i in linked[:8]:
    print("   ", i["prospects"][0]["name"], "|", i["prospects"][0]["newsType"], "|", i["headline"][:90])
print(json.dumps({"failed": failed}))
sys.exit(1 if failed else 0)
