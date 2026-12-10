#!/usr/bin/env python3
"""Step 1d: map selected Vital-articles titles to Wikidata QIDs (+ our category by heading). Output data-src/cand_vital.json {qid: [category, heading path]}"""
import sys, json, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
vit = json.load(open(OUT/"vital.json"))
def cat_of(h):
    p = " > ".join(h)
    if "Animals" in p and "Biology" in p: return "animals"
    if "Cooking, food and drink" in p or "Fruits" in p or "Vegetables" in p or "Food" in h[-1]: return "food"
    if "Plants" in p and ("Fruit" in p or "Vegetable" in p or "Crops" in p): return "food"
    if "Household items" in p or "Clothing and fashion" in p or "Computing and communication" in p or "Transportation" in p or "Tools" in p or "Musical instruments" in p or "Optical" in p: return "objects"
    if "Everyday life" in p and "Sports" in p: return "sports"
    if "Geography" in p and any(k in p for k in ("Cities","Countries","Mountain peaks","Islands","Bodies of water","Deserts","Parks and preserves")): return "places"
    if "Level 4/People" in p: return "people4"
    return None
sel = {t: (cat_of(h), h) for t, h in vit.items() if cat_of(h)}
print(len(sel), flush=True)
res = {}; titles = sorted(sel)
for i in range(0, len(titles), 50):
    b = titles[i:i+50]
    r = json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action":"query","prop":"pageprops","ppprop":"wikibase_item","redirects":1,"titles":"|".join(b),"format":"json","formatversion":2}), pause=0.3))
    back = {}
    for x in r["query"].get("redirects", []): back[x["to"]] = x["from"]
    for p in r["query"]["pages"]:
        q = p.get("pageprops", {}).get("wikibase_item")
        if q:
            src = back.get(p["title"], p["title"]); c, h = sel.get(src) or sel.get(p["title"]) or (None, None)
            if c: res[q] = [c, " > ".join(h[-3:])]
    if i % 1000 == 0: print(i, len(res), flush=True)
json.dump(res, open(OUT/"cand_vital.json","w"), ensure_ascii=False)
import collections; print(collections.Counter(v[0] for v in res.values()))
