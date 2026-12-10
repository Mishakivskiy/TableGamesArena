#!/usr/bin/env python3
"""Second pass for seeds the exact-label match missed: take the first Wikidata search hit (uk, then en) that is not a disambiguation page. Logged for review."""
import sys, json, csv, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
rows = list(csv.reader(open(OUT/"seed_resolution.csv", encoding="utf-8"))); res = json.load(open(OUT/"cand_seeds.json"))
for r in rows[1:]:
    if r[2]: continue
    for lang in ("uk", "en"):
        t = get("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({"action":"wbsearchentities","search":r[1],"language":lang,"uselang":"uk","type":"item","limit":3,"format":"json"}), pause=0.15)
        hs = [x for x in json.loads(t or '{"search":[]}').get("search", []) if "disambig" not in x.get("description","").lower() and "неоднозн" not in x.get("description","").lower()]
        if hs: r[2], r[3], r[4] = hs[0]["id"], hs[0].get("label",""), "LOOSE: " + hs[0].get("description",""); res[hs[0]["id"]] = r[0]; break
csv.writer(open(OUT/"seed_resolution.csv","w",newline="",encoding="utf-8")).writerows(rows); json.dump(res, open(OUT/"cand_seeds.json","w"), ensure_ascii=False)
for r in rows[1:]:
    if r[4].startswith("LOOSE") or not r[2]: print(r[0], "|", r[1], "->", r[2], r[3], r[4][:70])
