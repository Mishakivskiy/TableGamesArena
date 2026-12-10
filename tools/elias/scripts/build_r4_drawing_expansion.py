#!/usr/bin/env python3
"""Elias R4 Drawing expansion v1.1.0: 256 existing entries (unchanged) + new drawable nouns (target >= 2000 total).

Run AFTER build_round_packs.py and the other expansion scripts. It does NOT rewrite data/packs-public/ or manifest.json
(finalize.py does that); it only updates data/packs/elias-r4-drawing.json, report.json and the review CSV.
Idempotent: the 256-entry base is kept in data/packs/elias-r4-drawing.v1.0.0.base.json.

Inputs:
  curation/r4-drawing-v1.1.0/targets_new.txt      new words (picked by the assistant), appended in this order
  curation/r4-drawing-v1.1.0/cand_*.txt           raw candidate lists by category (# category headers)
  curation/r4-drawing-v1.1.0/drop.txt, restore.txt, drop_picks.txt   rejected picks with reasons
  data-src/r4-drawing/candidate_sources.json     per-candidate open sources (snapshot 2026-12-10):
       uavocab-frequency              uavocab.org Ukrainian Frequency v0.2.0 (CC BY 4.0), noun rank
       ukwiktionary                   Ukrainian Wiktionary, noun entry (CC BY-SA 4.0)
       enwiktionary-ukrainian-noun    English Wiktionary, Ukrainian noun section (CC BY-SA 4.0)
       ukwikipedia                    Ukrainian Wikipedia page exists (CC BY-SA 4.0)
  data/uk_nouns_all_tiers.csv, uk_excluded_nouns.csv   CEFR level where known (PULS, CC BY-NC-SA 4.0)
Checks: lowercase single-word Cyrillic, no duplicates, no overlap with the 256 old entries, every new word has >= 1 open source,
  same-root near-duplicates (one word is a prefix of the other, >= 3 letters) are reported as warnings.
New entries keep the v1.0.0 entry fields (id, text, cefr, rank, flags) and add "reviewed": false.
Words outside the uavocab top-12 000 get the sentinel rank 12 001 (same convention as R5 v1.1.0).
Output: data/packs/elias-r4-drawing.json (v1.1.0), data/r4_drawing_added.csv (review list).
"""
import csv, json, re, pathlib, collections, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
D, P, CUR, SRC = ROOT / "data", ROOT / "data" / "packs", ROOT / "curation" / "r4-drawing-v1.1.0", ROOT / "data-src" / "r4-drawing"
PACK = P / "elias-r4-drawing.json"; BASE = P / "elias-r4-drawing.v1.0.0.base.json"
NEW_VERSION = "1.1.0"; TODAY = "2026-12-10"; SENTINEL = 12001

cur = json.load(open(PACK, encoding="utf-8"))
if cur["version"] == NEW_VERSION:
    if not BASE.exists(): raise SystemExit("base backup missing")
else:
    shutil.copy2(PACK, BASE)
base = json.load(open(BASE, encoding="utf-8"))
old = base["entries"]

def norm(s): return s.lower().replace("’", "").replace("'", "").replace("ʼ", "")

targets = [l.strip() for l in open(CUR / "targets_new.txt", encoding="utf-8") if l.strip() and not l.startswith("#")]
cs = json.load(open(SRC / "candidate_sources.json", encoding="utf-8"))
sources, cats = cs["sources"], cs["cats"]

freq = {}
for r in csv.DictReader(open(ROOT / "data-src" / "v0.2.0_lemmas.csv", encoding="utf-8")):
    if r["pos"] == "NOUN": freq.setdefault(r["lemma"], int(r["rank"]))
level = {}
for f in ("uk_nouns_all_tiers.csv", "uk_excluded_nouns.csv"):
    for r in csv.DictReader(open(D / f, encoding="utf-8")):
        if r.get("level"): level.setdefault(r["lemma"], r["level"])

problems, added, rows, seen = [], [], [], set()
old_t = {norm(e["text"]) for e in old}
for t in targets:
    if t in seen: problems.append(f"duplicate target {t}"); continue
    seen.add(t)
    if norm(t) in old_t: problems.append(f"already in old 256: {t}")
    if t != t.lower() or not re.fullmatch(r"[а-щьюяєіїґ’]+", t): problems.append(f"bad form: {t}")
    src = sources.get(t, [])
    if not src: problems.append(f"no open source: {t}")
    e = {"id": f"uk:{t}", "text": t, "cefr": level.get(t, ""), "rank": freq.get(t, SENTINEL), "flags": [], "reviewed": False}
    added.append(e)
    rows.append({"word": t, "category": cats.get(t, ""), "cefr": e["cefr"], "rank": e["rank"],
                 "rank_sentinel": "yes" if t not in freq else "", "sources": " ".join(src)})

# same-root warnings: curated list of pairs that share a root but are different drawable objects (reviewed by the assistant);
# heuristic prefix pairs are kept in the report for reference only.
CURATED_SAME_ROOT = ["сніг~снігопад", "сніг~сніговик", "сніг~снігокат", "дощ~дощовик", "хліб~хлібниця", "сир~сирник", "книга~книгарня",
                    "футбол~футболіст", "бокс~боксер", "гімнастика~гімнаст", "перо~перука", "аптека~аптекар"]

allw = [(e["text"], "old") for e in old] + [(e["text"], "new") for e in added]
warn = []
for i in range(len(allw)):
    for j in range(i + 1, len(allw)):
        a, b = norm(allw[i][0]), norm(allw[j][0])
        if a != b and (a.startswith(b) or b.startswith(a)) and min(len(a), len(b)) >= 3:
            warn.append(f"{allw[i][0]}({allw[i][1]})~{allw[j][0]}({allw[j][1]})")

entries = old + added
ids = collections.Counter(e["id"] for e in entries)
assert all(v == 1 for v in ids.values()), "duplicate ids"
assert entries[:len(old)] == old, "old entries changed"

out = dict(base)
out["version"] = NEW_VERSION
out["generatedAt"] = TODAY
out["tier"] = "easy+medium"
out["entries"] = entries
LIC_ADD = " + CC BY-SA 4.0 (Ukrainian/English Wiktionary, Ukrainian Wikipedia; word existence check for the v1.1.0 additions)"
if "Wiktionary" not in out.get("license", ""): out["license"] = out.get("license", "") + LIC_ADD
attr = list(out.get("attribution", []))
for a in ["Ukrainian Wiktionary and English Wiktionary (Ukrainian noun entries), CC BY-SA 4.0",
          "Ukrainian Wikipedia (word existence check), CC BY-SA 4.0"]:
    if a not in attr: attr.append(a)
out["attribution"] = attr
out["note"] = (base.get("note", "") + f"; v{NEW_VERSION}: +{len(added)} drawable nouns (easy + medium), hand-picked by the assistant, "
               "reviewed: false; words outside the uavocab top-12 000 carry sentinel rank 12 001").lstrip("; ")
json.dump(out, open(PACK, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

with open(D / "r4_drawing_added.csv", "w", encoding="utf-8", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=["word", "category", "cefr", "rank", "rank_sentinel", "sources"]); w.writeheader(); w.writerows(rows)

rep = json.load(open(P / "report.json", encoding="utf-8"))
rep["elias-r4-drawing"] = {"version": NEW_VERSION, "entries": len(entries), "bytes": PACK.stat().st_size,
    "existing_v1.0.0_entries(unchanged)": len(old), "new_entries": len(added),
    "new_by_cefr": dict(collections.Counter(e["cefr"] or "unrated" for e in added)),
    "new_with_sentinel_rank_12001": sum(1 for e in added if e["rank"] == SENTINEL and e["text"] not in freq),
    "new_by_category": dict(collections.Counter(r["category"] for r in rows)),
    "same_root_prefix_heuristic_pairs(incl. unrelated look-alikes)": warn, "curated_same_root_pairs_kept": CURATED_SAME_ROOT, "problems": problems}
json.dump(rep, open(P / "report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in rep["elias-r4-drawing"].items() if k != "same_root_prefix_warnings"}, ensure_ascii=False, indent=1))
print("same-root prefix warnings:", len(warn))
