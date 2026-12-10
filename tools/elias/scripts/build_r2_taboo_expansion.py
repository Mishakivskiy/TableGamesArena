#!/usr/bin/env python3
"""Elias R2 Taboo expansion v1.1.0: 235 existing cards (unchanged) + new cards with 4 forbidden words each.

Run AFTER build_round_packs.py / build_r5_expansion.py / build_r7_turkish.py and BEFORE finalize.py.
Idempotent: the 235-card base is kept in data/packs/elias-r2-taboo.v1.0.0.base.json.

Inputs:
  curation/r2-taboo-v1.1.0/targets_new.txt   new target words (picked by the assistant), appended in this order
  curation/r2-taboo-v1.1.0/cards_*.txt       "target: f1, f2, f3, f4" (forbidden words written by the assistant)
  data-src/v0.2.0_lemmas.csv                uavocab frequency rank (CC BY 4.0)
  data/uk_nouns_all_tiers.csv, uk_excluded_nouns.csv   CEFR level where known
Checks: 4 distinct forbidden words, lowercase, Cyrillic only, no same-root (common prefix >= 4 / target is prefix),
  no duplicate targets, 0 overlap with the targets of R1, R3, R4, R5, R6, R7 and with the 235 old cards.
Output: data/packs/elias-r2-taboo.json (v1.1.0), report.json section, data/r2_taboo_added.csv (review list).
"""
import csv, json, re, glob, pathlib, collections, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
D, P, CUR = ROOT / "data", ROOT / "data" / "packs", ROOT / "curation" / "r2-taboo-v1.1.0"
PACK = P / "elias-r2-taboo.json"; BASE = P / "elias-r2-taboo.v1.0.0.base.json"
NEW_VERSION = "1.1.0"

cur = json.load(open(PACK, encoding="utf-8"))
if cur["version"] == NEW_VERSION:
    if not BASE.exists(): raise SystemExit("base backup missing")
else:
    shutil.copy2(PACK, BASE)
base = json.load(open(BASE, encoding="utf-8"))
old = base["entries"]

def norm(s): return s.lower().replace("’", "").replace("'", "").replace("ʼ", "")
ALT = [("і", "о"), ("і", "е"), ("о", "і"), ("е", "і")]
def root_flag(t, f):
    a, b = norm(t), norm(f); n = 0
    for x, y in zip(a, b):
        if x != y: break
        n += 1
    if n >= 4: return f"prefix{n}"
    if b.startswith(a): return "target-prefix"
    for x, y in ALT:
        if len(a) >= 4 and len(b) >= 4 and a[:4].replace(x, y) == b[:4] and a[:4] != b[:4]: return "alternation"
    return None

targets = [l.strip() for l in open(CUR / "targets_new.txt", encoding="utf-8") if l.strip() and not l.startswith("#")]
cards = {}
for fn in sorted(glob.glob(str(CUR / "cards_*.txt"))):
    for line in open(fn, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line: continue
        t, rest = line.split(":", 1)
        cards[t.strip()] = [x.strip() for x in rest.split(",") if x.strip()]

# other packs' target words
others = {}
for rid in ("elias-r1-hard", "elias-r3-people", "elias-r4-drawing", "elias-r5-very-hard", "elias-r6-english", "elias-r7-turkish"):
    for e in json.load(open(P / f"{rid}.json", encoding="utf-8"))["entries"]:
        for k in ("text", "name_uk", "uk"):
            if e.get(k): others.setdefault(norm(e[k]), rid)
old_t = {norm(e["text"]) for e in old}

freq = {r["lemma"]: int(r["rank"]) for r in csv.DictReader(open(ROOT / "data-src" / "v0.2.0_lemmas.csv", encoding="utf-8")) if r["pos"] == "NOUN"}
level = {}
for f in ("uk_nouns_all_tiers.csv", "uk_excluded_nouns.csv"):
    for r in csv.DictReader(open(D / f, encoding="utf-8")):
        if r.get("level"): level.setdefault(r["lemma"], r["level"])

problems, added, rows = [], [], []
seen = set()
for t in targets:
    if t not in cards: problems.append(f"no card for {t}"); continue
    if t in seen: problems.append(f"duplicate target {t}"); continue
    seen.add(t)
    if norm(t) in old_t: problems.append(f"already in old 235: {t}")
    if norm(t) in others: problems.append(f"overlap {t} with {others[norm(t)]}")
    forb = cards[t]
    if len(forb) != 4 or len({norm(x) for x in forb}) != 4: problems.append(f"{t}: forbidden count/dup {forb}")
    for x in forb:
        if x != x.lower() or not re.fullmatch(r"[а-яіїєґ’\-]+", x): problems.append(f"{t}: bad forbidden {x}")
        r = root_flag(t, x)
        if r: problems.append(f"{t}: same-root {x} ({r})")
    e = {"id": f"uk:{t}", "text": t, "cefr": level.get(t, ""), "rank": freq.get(t, 12001), "flags": [],
         "forbidden": forb, "generated": True, "reviewed": False}
    if t not in freq: e["rankSentinel"] = True
    added.append(e)
    rows.append({"word": t, "cefr": e["cefr"], "rank": e["rank"], "forbidden": " | ".join(forb)})
extra = [c for c in cards if c not in set(targets)]
if extra: problems.append(f"cards not in targets_new: {extra}")

entries = old + added
ids = collections.Counter(e["id"] for e in entries)
assert all(v == 1 for v in ids.values()), "duplicate ids"
out = dict(base); out["version"] = NEW_VERSION; out["entries"] = entries
json.dump(out, open(PACK, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
with open(D / "r2_taboo_added.csv", "w", encoding="utf-8", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=["word", "cefr", "rank", "forbidden"]); w.writeheader(); w.writerows(rows)

import statistics
ranks = [e["rank"] for e in entries]; med = statistics.median(ranks)
rep = json.load(open(P / "report.json", encoding="utf-8"))
rep["elias-r2-taboo"] = {"version": NEW_VERSION, "entries": len(entries), "bytes": PACK.stat().st_size,
    "existing_v1.0.0_cards(unchanged)": len(old), "new_cards": len(added),
    "new_by_cefr": dict(collections.Counter(e["cefr"] or "unrated" for e in added)),
    "median_rank": med, "easier(rank<=median)": sum(1 for r in ranks if r <= med), "harder(rank>median)": sum(1 for r in ranks if r > med),
    "problems": problems}
# cross-pack duplicates over UK targets (R1, R2, R4, R5) + R7 uk gloss is a translation, not a target -> not counted
seen2 = collections.Counter(norm(e["text"]) for p in ("elias-r1-hard", "elias-r2-taboo", "elias-r4-drawing", "elias-r5-very-hard")
                            for e in json.load(open(P / f"{p}.json", encoding="utf-8"))["entries"])
rep["_uk_cross_pack_duplicates"] = sum(1 for v in seen2.values() if v > 1)
json.dump(rep, open(P / "report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(rep["elias-r2-taboo"], ensure_ascii=False, indent=1)); print("cross-pack dup", rep["_uk_cross_pack_duplicates"])
