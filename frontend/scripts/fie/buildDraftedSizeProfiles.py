"""Build size profiles of drafted NFL players by position group (2011-2025) from nflverse combine data.

Output: src/data/footballIntelligence/nfl/draftedSizeProfiles.json - per position group, the height
and weight at each 10th percentile (aggregate cut points only; no individual player records).

Usage (from frontend/): python -I scripts/fie/buildDraftedSizeProfiles.py <combine.csv>
Source: https://github.com/nflverse/nflverse-data/releases/download/combine/combine.csv
"""
import csv, json, sys, statistics
GROUP = {"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE", "OT": "OT", "T": "OT", "OG": "IOL", "G": "IOL", "C": "IOL", "OL": "IOL",
         "DE": "EDGE", "EDGE": "EDGE", "OLB": "EDGE", "DT": "DT", "NT": "DT", "DL": "DT", "ILB": "LB", "LB": "LB", "MLB": "LB",
         "CB": "CB", "S": "S", "SAF": "S", "FS": "S", "SS": "S", "K": "K", "P": "P", "LS": "LS"}
def inches(text):
    if not text: return None
    if "-" in text:
        feet, inch = text.split("-", 1)
        try: return int(feet) * 12 + float(inch)
        except ValueError: return None
    try: return float(text)
    except ValueError: return None
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
data = {}
for r in rows:
    try: year = int(r["draft_year"] or 0)
    except ValueError: continue
    if not (2011 <= year <= 2025) or not r["draft_round"]: continue
    g = GROUP.get(r["pos"].strip().upper())
    if not g: continue
    h = inches(r["ht"]); w = float(r["wt"]) if r["wt"] else None
    d = data.setdefault(g, {"h": [], "w": []})
    if h: d["h"].append(h)
    if w: d["w"].append(w)
def cuts(values):
    values = sorted(values)
    return [round(values[min(len(values) - 1, int(p / 100 * (len(values) - 1) + 0.5))], 1) for p in range(0, 101, 10)]
out = {"contract": "LBHT_DRAFTED_SIZE_PROFILES", "version": 1, "draftYears": [2011, 2025],
       "source": {"name": "nflverse combine data", "url": "https://github.com/nflverse/nflverse-data"},
       "note": "Height (inches) and weight (pounds) at each 10th percentile of drafted players with combine measurements.",
       "groups": {g: {"players": min(len(d["h"]), len(d["w"])), "heightInches": cuts(d["h"]), "weightPounds": cuts(d["w"])} for g, d in sorted(data.items()) if len(d["h"]) >= 30}}
open("src/data/footballIntelligence/nfl/draftedSizeProfiles.json", "w", encoding="utf-8").write(json.dumps(out, indent=1) + "\n")
print({g: v["players"] for g, v in out["groups"].items()})
