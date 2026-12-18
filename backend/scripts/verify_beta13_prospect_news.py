"""BETA-13 Package C verification: strict prospect association (fixtures) + one live read of the GDELT news index (FIE permitted sources, 2026-12-17).
Usage: python backend/scripts/verify_beta13_prospect_news.py <sqlite DATABASE_URL>"""
import os, sys, json
os.environ["DATABASE_URL"] = sys.argv[1]
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
import sqlalchemy
_real = sqlalchemy.create_engine
sqlalchemy.create_engine = lambda u, **kw: _real(u, connect_args={"check_same_thread": False}) if str(u).startswith("sqlite") else _real(u, **kw)
from backend.apps.prospect_news import build_prospect_index, associate
from backend.apps.live_wire_feed import normalize_gdelt_articles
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
    {"title": "Bryce Young throws for 300 yards as Panthers win", "url": "https://example.com/1", "seendate": "20261201T000000Z", "domain": "example.com", "language": "English"},
    {"title": "Notre Dame's Bryce Young records two sacks", "url": "https://example.com/2", "seendate": "20261201T000000Z", "domain": "example.com", "language": "English"},
    {"title": "Ohio State's Caleb Downs leaves with an injury", "url": "https://example.com/3", "seendate": "20261201T000000Z", "domain": "example.com", "language": "English"},
    {"title": "John Smith of Iowa declares for the draft", "url": "https://example.com/4", "seendate": "20261201T000000Z", "domain": "example.com", "language": "English"},
    {"title": "Excluded outlet story", "url": "https://www.outkick.com/5", "seendate": "20261201T000000Z", "domain": "outkick.com", "language": "English"},
]}
items = associate(normalize_gdelt_articles(payload, "COLLEGE"), index)
by = {i["href"].rsplit("/", 1)[-1]: i for i in items}
check("prospects" not in by["1"], "same name without the school is not linked (NFL Bryce Young)")
check(by["2"].get("prospectRefs") == ["app-prospect:2027:bryce-young"] and by["2"]["prospects"][0]["newsType"] == "PERFORMANCE", "name + school links the prospect (performance)")
check(by["3"].get("prospectRefs") == ["app-prospect:2027:caleb-downs"] and by["3"]["prospects"][0]["newsType"] == "INJURY", "school in the headline confirms the prospect; injury classified")
check("prospects" not in by["4"], "an ambiguous inventory name is never linked")
check("5" not in by, "withheld outlets are never shown")
check(all("_categoryText" not in i for i in items) and all(i["publisher"] == "example.com" and i["href"] and i["detail"] == "" for i in items), "outlet and link kept; no article text; internal fields removed")
# Live read (GDELT news index, read-only) through the real route with the isolated database.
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
