"""Build LBHT's own consensus board from privately saved public boards.

Usage (run with python -I):
  build_consensus.py <raw_dir> <players.json> <private_out_dir> <derived_json_out>

Reads each saved page listed in sources.json, extracts the ranked prospects that match
the LBHT inventory, keeps the per-source lists privately, and writes only LBHT's derived
values (median rank, best, worst, number of independent boards) for the app.
Method: a board counts for a prospect when it ranks him, or when it is deep enough to
have ranked him (its depth reaches his preliminary median) but left him off; then he gets
depth + 1 on that board. Consensus sites count as one board each.
"""
import html, json, os, re, statistics, sys, unicodedata
from datetime import date

raw_dir, players_file, private_out, derived_out = sys.argv[1:5]
cfg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sources.json"), encoding="utf-8"))

def ascii_text(value):
    return unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()

def match_key(name):
    s = ascii_text(name).lower().replace("'", "")
    s = re.sub(r"\b(jr|sr|ii|iii|iv|v)\b\.?", " ", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def app_key(name):  # must equal CompositeBigBoard.js normalizeName
    s = unicodedata.normalize("NFKD", name or "").replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"[^a-zA-Z0-9]+", " ", s).strip().lower()

def app_position(position):
    p = re.sub(r"[^A-Z0-9]", "", str(position or "").upper())
    if p in ("DL", "DL1T", "DL3T"): return "DT"
    if p == "DE": return "EDGE"
    if p in ("OG", "OC", "OL"): return "IOL"
    return p

players = json.load(open(players_file, encoding="utf-8"))
inventory = {}
for p in players:
    k = match_key(p.get("name") or "")
    if len(k.split()) >= 2:
        inventory.setdefault(k, p)
names = sorted(inventory, key=len, reverse=True)
name_re = re.compile(r"(?<![a-z0-9])(" + "|".join(re.escape(n) for n in names) + r")(?![a-z0-9])")
RANK_BEFORE = re.compile(r"(?:^|[^0-9a-z])(\d{1,3})\s*[.):-]?\s*(?:(?:qb|rb|wr|te|ot|og|iol|ol|oc|c|g|t|edge|de|dt|dl|idl|lb|ilb|olb|cb|s|fs|ss|db|k|p)\b[\s,:|-]*)?$")

def page_text(path):
    t = open(path, encoding="utf-8", errors="replace").read()
    t = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", t)
    t = re.sub(r"(?i)<(br|/p|/li|/h\d|/tr|/div|/td)[^>]*>", "\n", t)
    t = ascii_text(html.unescape(re.sub(r"<[^>]+>", " ", t))).lower().replace("'", "")
    t = re.sub(r"\b(jr|sr|ii|iii|iv|v)\b\.?", " ", t)
    return re.sub(r"[ \t]+", " ", re.sub(r"[^a-z0-9\n]+", " ", t))

def extract(src):
    t = page_text(os.path.join(raw_dir, src["id"] + ".html"))
    if src.get("start"):
        i = t.find(src["start"]); t = t[i:] if i >= 0 else t
    if src.get("startLast"):
        i = t.rfind(src["startLast"]); t = t[i:] if i >= 0 else t
    ranks = {}
    if src["parse"] == "numbered":
        taken = set()
        for m in name_re.finditer(t):
            before = t[max(0, m.start() - 28):m.start()].split("\n")[-1]
            r = RANK_BEFORE.search(before)
            if r and 1 <= int(r.group(1)) <= 400 and int(r.group(1)) not in taken and m.group(1) not in ranks:
                ranks[m.group(1)] = int(r.group(1)); taken.add(int(r.group(1)))
    else:
        for m in name_re.finditer(t):
            if m.group(1) not in ranks:
                ranks[m.group(1)] = len(ranks) + 1
    return ranks

cutoff = cfg["cutoff"]
boards = {}
for src in cfg["sources"]:
    if src["published"] < cutoff: continue
    ranks = extract(src)
    if len(ranks) < 10:
        print("SKIP (too few matches):", src["id"], len(ranks)); continue
    boards[src["id"]] = {"meta": src, "ranks": ranks, "depth": max(ranks.values())}

prelim = {}
for b in boards.values():
    for k, r in b["ranks"].items(): prelim.setdefault(k, []).append(r)
entries, private_rows = {}, {}
for k, present in prelim.items():
    pm = statistics.median(present)
    counted = []
    for bid, b in boards.items():
        if k in b["ranks"]: counted.append(b["ranks"][k])
        elif b["depth"] >= 100 and b["depth"] >= pm: counted.append(b["depth"] + 1)
    med = statistics.median(counted)
    p = inventory[k]
    key = f"{app_key(p['name'])}|{app_position(p.get('position'))}"
    groups = len(present)
    entries[key] = [round(med * 2) / 2, min(present), max(present), groups]
    private_rows[key] = {"name": p["name"], "position": p.get("position"), "ranks": {bid: b["ranks"].get(k) for bid, b in boards.items()}}

os.makedirs(private_out, exist_ok=True)
json.dump({"builtOn": date.today().isoformat(), "boards": {bid: {**b["meta"], "depth": b["depth"], "matched": len(b["ranks"])} for bid, b in boards.items()}, "rows": private_rows}, open(os.path.join(private_out, "consensus-private.json"), "w"), indent=1)
derived = {
    "contract": "LBHT_DERIVED_MARKET_COMPOSITE", "version": 2, "derivedOn": date.today().isoformat(),
    "method": "LBHT consensus: median rank across the public draft boards LBHT tracks (a board that is deep enough to include a prospect but leaves him off counts as one spot past its last rank); best and worst rank; number of boards ranking him. LBHT's own derived values; no source's list or per-source rank is shipped.",
    "boardCount": len(boards), "analystBoardCount": sum(1 for b in boards.values() if b["meta"]["kind"] == "analyst"),
    "consensusSiteCount": sum(1 for b in boards.values() if b["meta"]["kind"] == "consensus"),
    "newestBoardPublishedAt": max(b["meta"]["published"] for b in boards.values()),
    "fields": ["compositeRank", "best", "worst", "independentGroupCount"], "entries": entries,
}
open(derived_out, "w", encoding="utf-8").write(json.dumps(derived, separators=(",", ":")) + "\n")
for bid, b in boards.items():
    top = sorted(b["ranks"].items(), key=lambda x: x[1])[:3]
    print(f"{bid:14} depth={b['depth']:3} matched={len(b['ranks']):3} top: " + ", ".join(f"{r}:{n}" for n, r in top))
print("prospects ranked:", len(entries), "| on 2+ boards:", sum(1 for e in entries.values() if e[3] >= 2))
