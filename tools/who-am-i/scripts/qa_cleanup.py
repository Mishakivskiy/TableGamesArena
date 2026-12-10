#!/usr/bin/env python3
"""QA cleanup for «Хто я?» packs (2026-12-10). Removes entries listed in data/qa_removed.csv from
packs/whoami-<cat>.v1.0.0.json, recomputes difficulty thirds in touched packs, regenerates manifest.json
(sha256, bytes, gzipBytes, entries) and the review_<cat>.csv lists. Idempotent."""
import json, csv, gzip, hashlib, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PK, DATA = ROOT / "packs", ROOT / "data"
removed = list(csv.DictReader(open(DATA / "qa_removed.csv", encoding="utf-8")))
by_pack = {}
for r in removed: by_pack.setdefault(r["pack"], set()).add(r["qid"])
man = json.load(open(PK / "manifest.json", encoding="utf-8"))
log = []
for p in man["packs"]:
    f = PK / p["file"]
    d = json.loads(f.read_bytes())
    kill = by_pack.get(p["category"], set())
    before = len(d["entries"])
    keep = [e for e in d["entries"] if e["wikidata"] not in kill]
    gone = [e for e in d["entries"] if e["wikidata"] in kill]
    if gone:
        n = len(keep)
        for i, e in enumerate(keep): e["difficulty"] = 1 if i < n / 3 else (2 if i < 2 * n / 3 else 3)
        d["entries"] = keep
        f.write_bytes(json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode())
        with open(DATA / f"review_{p['category']}.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh); w.writerow(["qid", "text", "category", "popularity", "difficulty", "sitelinks", "views_uk", "name_en", "hint"])
            for e in keep: w.writerow([e["wikidata"], e["text"], e["category"], e["popularity"], e["difficulty"], e["sitelinks"], e["views_uk"], e.get("name_en", ""), e.get("hint", "")])
    b = f.read_bytes()
    p.update(sha256=hashlib.sha256(b).hexdigest(), bytes=len(b), gzipBytes=len(gzip.compress(b)), entries=len(d["entries"]))
    log.append((p["category"], before, len(d["entries"]), [e["text"] for e in gone]))
json.dump(man, open(PK / "manifest.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
tot = 0
for c, b, a, g in log:
    tot += a
    print(f"{c:14s} {b:5d} -> {a:5d}" + (f"  removed: {'; '.join(g)}" if g else ""))
print("TOTAL", tot)
