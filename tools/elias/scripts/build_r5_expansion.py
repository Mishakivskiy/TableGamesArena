#!/usr/bin/env python3
"""Elias R5 "22 seconds" v1.1.0: add technical / scientific / specialist nouns from curation/r5_add_tech.txt.

Run AFTER build_round_packs.py (it reads data/packs/elias-r5-very-hard.json, the v1.0.0 pack) and BEFORE finalize.py.
Idempotent: if the pack is already 1.1.0 it rebuilds from data/packs/elias-r5-very-hard.v1.0.0.base.json (saved on first run).

Inputs (snapshots in data-src/r5-expansion/, fetched 2026-12-07):
  wikt_topics.json            English Wiktionary Ukrainian topical categories (Category:uk:...)  CC BY-SA 4.0
  wd_disciplines.csv          Wikidata items "instance of academic discipline" with Ukrainian label   CC0
  wikt_pages.json             English Wiktionary page existence + Ukrainian noun section              CC BY-SA 4.0
  uk.wiktionary.org_pages.json / uk.wikipedia.org_pages.json   page existence                         CC BY-SA 4.0
  ../data-src/v0.2.0_lemmas.csv  uavocab.org frequency list v0.2.0 (rank)                            CC BY 4.0
No C2 level exists in the uavocab/PULS data (validated levels are A1-C1 only), so no entry is tagged C2.

Checks: nouns only (form), no duplicates inside the pack, 0 overlap with R1/R2/R4 (card words and Taboo forbidden words),
every new entry has at least one open-licensed source.
Outputs: data/packs/elias-r5-very-hard.json (v1.1.0), data/r5_added_tech.csv (review list with sources)."""
import csv, json, re, pathlib, collections, shutil, statistics
ROOT = pathlib.Path(__file__).resolve().parent.parent
D, C, P, SRC = ROOT / "data", ROOT / "curation", ROOT / "data" / "packs", ROOT / "data-src" / "r5-expansion"
PACK = P / "elias-r5-very-hard.json"; BASE = P / "elias-r5-very-hard.v1.0.0.base.json"
NEW_VERSION = "1.1.0"
cur = json.load(open(PACK, encoding="utf-8"))
if cur["version"] == NEW_VERSION:
    if not BASE.exists(): raise SystemExit("pack is 1.1.0 but base snapshot missing")
    base = json.load(open(BASE, encoding="utf-8"))
else:
    base = cur
    if not BASE.exists(): shutil.copy(PACK, BASE)

# ---------- sources ----------
wt = collections.defaultdict(set)
for c, v in json.load(open(SRC / "wikt_topics.json", encoding="utf-8")).items():
    for p in v["pages"]: wt[p].add(c)
wd = {r["ukLabel"] for r in csv.DictReader(open(SRC / "wd_disciplines.csv", encoding="utf-8"))}
enw = json.load(open(SRC / "wikt_pages.json", encoding="utf-8"))
ukw = json.load(open(SRC / "uk.wiktionary.org_pages.json", encoding="utf-8"))
ukp = json.load(open(SRC / "uk.wikipedia.org_pages.json", encoding="utf-8"))
uav = {}
for r in csv.DictReader(open(ROOT / "data-src" / "v0.2.0_lemmas.csv", encoding="utf-8")):
    if r["pos"] == "NOUN": uav.setdefault(r["lemma"], int(r["rank"]))
apo = lambda w: w.replace("’", "'")
def sources(w):
    s = []
    if w in wt or apo(w) in wt: s.append("enwiktionary-topic")
    if w in wd or apo(w) in wd: s.append("wikidata-discipline")
    e = enw.get(w) or enw.get(apo(w))
    if e and e.get("exists") and e.get("uk"): s.append("enwiktionary")
    u = ukw.get(w) or ukw.get(apo(w))
    if u and u.get("exists"): s.append("ukwiktionary")
    p = ukp.get(w) or ukp.get(apo(w))
    if p and p.get("exists"): s.append("ukwikipedia")
    return s

# ---------- curation list ----------
picks, cat = [], None
for line in open(C / "r5_add_tech.txt", encoding="utf-8"):
    s = line.strip()
    if not s or s.startswith("#"): continue
    if re.fullmatch(r"[A-Za-z-]+", s): cat = s; continue
    picks.append((s, cat))

# ---------- other packs ----------
other = {}
for rid in ("elias-r1-hard", "elias-r2-taboo", "elias-r4-drawing"):
    d = json.load(open(P / f"{rid}.json", encoding="utf-8"))
    for e in d["entries"]:
        other[e["text"].lower()] = rid
        for f in e.get("forbidden", []): other.setdefault(f.lower(), rid + " (forbidden word)")
inpack = {e["text"].lower() for e in base["entries"]}

UA = re.compile(r"^[а-щьюяєіїґ'’-]+$")
added, rejected, seen = [], [], set()
for w, cat in picks:
    lw = w.lower()
    why = None
    if not UA.match(w) or w != lw: why = "bad form"
    elif lw in seen: why = "duplicate in curation list"
    elif lw in inpack: why = "already in R5"
    elif lw in other: why = "in " + other[lw]
    src = sources(w)
    if not why and not src: why = "no open-licensed source found"
    if why: rejected.append({"word": w, "category": cat, "reason": why}); continue
    seen.add(lw)
    # NOTE: the repo's Zod schema (fe/src/games/elias/packs/schema.ts) only accepts source "C1" | "unrated-picked",
    # so new entries carry NO "source" field; the level tag lives in "level".
    e = {"id": f"uk:{w}", "text": w, "cefr": "", "flags": [], "level": "tech", "category": cat, "sources": src}
    if w in uav: e["rank"] = uav[w]
    added.append(e)

# ---------- existing entries: add level tag ----------
entries = []
for e in base["entries"]:
    e = dict(e); e["level"] = "C1" if e.get("source") == "C1" else "unrated"
    entries.append(e)
# The engine's "harder" filter (fe/src/games/elias/engine/filters.ts) uses rank ?? 0, i.e. a missing rank counts as the
# most frequent. Give words outside the uavocab top-12 000 a sentinel rank of 12 001 so they count as rare (harder).
for e in added:
    if "rank" not in e: e["rank"] = 12001; e["rankSentinel"] = True
entries += added
ids = collections.Counter(e["id"] for e in entries)
assert all(v == 1 for v in ids.values()), "duplicate ids"

out = dict(base)
out["version"] = NEW_VERSION
out["entries"] = entries
LIC_ADD = " + CC BY-SA 4.0 (English/Ukrainian Wiktionary, Ukrainian Wikipedia) + CC0 (Wikidata)"
if "Wiktionary" not in out["license"]: out["license"] = out["license"] + LIC_ADD
attr = list(out["attribution"])
for a in ["English Wiktionary, Ukrainian topical categories (Category:uk:...), CC BY-SA 4.0",
          "Ukrainian Wiktionary and Ukrainian Wikipedia (word existence check), CC BY-SA 4.0",
          "Wikidata (CC0 1.0)"]:
    if a not in attr: attr.append(a)
out["attribution"] = attr
out["needsReview"] = True
out["levels"] = {"C1": "PULS validated C1 (via uavocab.org)", "unrated": "rare noun hand-picked from the uavocab unrated list",
                 "tech": "technical/scientific/specialist noun, hand-picked from Wiktionary topical categories / Wikidata disciplines / Ukrainian Wikipedia (v1.1.0)",
                 "C2": "not available: PULS/uavocab validated levels stop at C1"}
json.dump(out, open(PACK, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

with open(D / "r5_added_tech.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["word", "category", "uavocab_rank", "sources"])
    for e in sorted(added, key=lambda e: (e["category"], e["text"])):
        w.writerow([e["text"], e["category"], e.get("rank", ""), " ".join(e["sources"])])
with open(D / "r5_added_rejected.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["word", "category", "reason"]); w.writeheader(); w.writerows(rejected)

# ---------- report ----------
rep = json.load(open(P / "report.json", encoding="utf-8"))
lv = collections.Counter(e["level"] for e in entries)
ranks = [e["rank"] for e in entries if "rank" in e]
m5 = statistics.median(ranks)
rep["elias-r5-very-hard"] = {"version": NEW_VERSION, "entries": len(entries), "bytes": PACK.stat().st_size,
    "by_level": dict(lv), "tech_by_category": dict(collections.Counter(e["category"] for e in added)),
    "tech_with_sentinel_rank_12001(outside uavocab top-12 000)": sum(1 for e in added if e.get("rankSentinel")),
    "rejected_picks": rejected,
    "harder_filter(rank>=median of ranked entries, unranked count as rare)": sum(1 for e in entries if e.get("rank", 10**6) >= m5)}
cross = collections.Counter()
for rid in ("elias-r1-hard", "elias-r2-taboo", "elias-r4-drawing", "elias-r5-very-hard"):
    for e in json.load(open(P / f"{rid}.json", encoding="utf-8"))["entries"]: cross[e["id"]] += 1
rep["_uk_cross_pack_duplicates"] = sum(1 for v in cross.values() if v > 1)
json.dump(rep, open(P / "report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(rep["elias-r5-very-hard"], ensure_ascii=False, indent=1)); print("cross", rep["_uk_cross_pack_duplicates"])
