#!/usr/bin/env python3
"""Step 1b: candidate people from Wikidata (CC0): per-occupation sitelinks threshold (humans cannot be scanned all at once) + Ukrainians (P27=Q212).
Output data-src/cand_people.json {qid: [sitelinks, group]}"""
import sys, json, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
OCC = [  # (group, occupation QID, min sitelinks)
 ("actor","Q33999",60),("actor","Q10800557",60),("actor","Q10798782",60),("musician","Q177220",60),("musician","Q639669",70),("musician","Q2252262",35),
 ("musician","Q36834",90),("musician","Q130857",70),("athlete","Q937857",60),("athlete","Q3665646",50),("athlete","Q10833314",55),("athlete","Q10871364",50),
 ("athlete","Q10873124",50),("athlete","Q11338576",45),("athlete","Q10841764",45),("athlete","Q2309784",90),("athlete","Q11513337",70),("athlete","Q2066131",90),
 ("politician","Q82955",110),("politician","Q372436",90),("scientist","Q901",90),("scientist","Q169470",80),("scientist","Q205375",90),("writer","Q36180",110),("writer","Q49757",90),
 ("artist","Q1028181",90),("artist","Q1281618",90),("director","Q2526255",70),("director","Q28389",70),("internet","Q17125263",20),("internet","Q15077007",20),("internet","Q3955100",20),
 ("internet","Q2722764",20),("model","Q4610556",45),("entrepreneur","Q131524",70),("entrepreneur","Q43845",90),("philosopher","Q4964182",110),("military","Q47064",110),("monarch","Q116",110),
 ("presenter","Q947873",45),("presenter","Q1930187",60),("comedian","Q245068",45),("astronaut","Q11631",50),("explorer","Q11900058",70),("inventor","Q205375",80),("poet","Q49757",80),
]
res = json.load(open(OUT/"cand_people.json")) if (OUT/"cand_people.json").exists() else {}
done = set(res.pop("_done", []))
def save(): json.dump({**res, "_done": sorted(done)}, open(OUT/"cand_people.json","w"))
for g, occ, sl in OCC:
    key = f"{occ}>={sl}"
    if key in done: continue
    r = sparql(f"SELECT ?i ?sl WHERE {{ ?i wdt:P106 wd:{occ}; wikibase:sitelinks ?sl . FILTER(?sl>={sl}) }}")
    if r is None: r = sparql(f"SELECT ?i ?sl WHERE {{ ?i wdt:P106 wd:{occ}; wikibase:sitelinks ?sl . FILTER(?sl>={int(sl*1.5)}) }}"); key=f"{occ}>={int(sl*1.5)}"
    if r is None: print(g, occ, "FAILED", flush=True); continue
    for x in r:
        q = x["i"].rsplit("/",1)[1]; res.setdefault(q, [int(x["sl"]), g])
    done.add(key); print(g, key, len(r), "total", len(res), flush=True); save()
for sl in (25, 10):
    key = f"UA>={sl}"
    if key in done: continue
    r = sparql(f"SELECT ?i ?sl WHERE {{ ?i wdt:P27 wd:Q212; wikibase:sitelinks ?sl . FILTER(?sl>={sl}) }}")
    if r:
        for x in r: res.setdefault(x["i"].rsplit("/",1)[1], [int(x["sl"]), "ua"])
        done.add(key); print(key, len(r), "total", len(res), flush=True); save()
