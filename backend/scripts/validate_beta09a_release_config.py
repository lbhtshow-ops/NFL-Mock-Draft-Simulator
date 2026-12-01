"""BETA-09A release configuration: LBHT_CORS_ORIGINS (offline, no network/database).
Run from the repository root:  venv\Scripts\python.exe backend\scripts\validate_beta09a_release_config.py
"""
import os, sys, importlib
sys.path.insert(0, os.getcwd())
os.environ.setdefault("DATABASE_URL", "postgresql://unused@127.0.0.1:1/unused")
results = []
def load(value):
    if value is None: os.environ.pop("LBHT_CORS_ORIGINS", None)
    else: os.environ["LBHT_CORS_ORIGINS"] = value
    for m in [k for k in sys.modules if k.startswith("backend")]: del sys.modules[m]
    import backend.main as main
    return main
m = load(None); results.append(("default keeps local/legacy origins", m._configured_cors_origins() == m._DEFAULT_CORS_ORIGINS))
m = load("https://draft.lbhtshow.com"); results.append(("production exact origin", m._configured_cors_origins() == ["https://draft.lbhtshow.com"]))
from fastapi.testclient import TestClient
c = TestClient(m.app)
ok = c.options("/teams/", headers={"Origin": "https://draft.lbhtshow.com", "Access-Control-Request-Method": "GET"})
bad = c.options("/teams/", headers={"Origin": "https://nfl-mock-draft-simulator.netlify.app", "Access-Control-Request-Method": "GET"})
results.append(("preflight allowed for draft.lbhtshow.com", ok.headers.get("access-control-allow-origin") == "https://draft.lbhtshow.com"))
results.append(("legacy Netlify origin refused in production", bad.headers.get("access-control-allow-origin") is None))
for value in ["http://draft.lbhtshow.com", "https://*.lbhtshow.com", "https://draft.lbhtshow.com/path"]:
    try: load(value); results.append((f"rejects {value}", False))
    except RuntimeError: results.append((f"rejects {value}", True))
for n, ok in results: print(("PASS" if ok else "FAIL"), n)
print(f"CORS: {sum(ok for _, ok in results)}/{len(results)}")
sys.exit(0 if all(ok for _, ok in results) else 1)
