#!/usr/bin/env python3
"""Step 1: candidate QIDs per category from Wikidata (CC0) by class + sitelinks threshold (WDQS). Output data-src/cand_<cat>.json {qid: sitelinks}.
Humans are handled in harvest_people.py (WDQS cannot scan all humans)."""
import sys, json, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
# category -> list of (class QID, min sitelinks)
CFG = {
 "films": [("Q11424", 40), ("Q24869", 40)],
 "animfilms": [("Q202866", 20)],
 "series": [("Q5398426", 30), ("Q21191270", 30)],
 "animseries": [("Q581714", 20), ("Q63952888", 15)],
 "games": [("Q7889", 30), ("Q7058673", 30), ("Q15906004", 30)],
 "songs": [("Q7366", 20), ("Q134556", 25), ("Q105543609", 25)],
 "bands": [("Q215380", 40)],
 "brands": [("Q431289", 20), ("Q4830453", 50), ("Q891723", 60), ("Q6881511", 60), ("Q783794", 60), ("Q1616075", 50), ("Q786820", 40), ("Q18127", 40)],
 "characters": [("Q3542731", 15), ("Q15711870", 25), ("Q1114461", 20), ("Q15632617", 25), ("Q95074", 50), ("Q30017383", 25), ("Q95074", 35), ("Q15632617", 35), ("Q3542731", 25), ("Q1114461", 30), ("Q15773317", 30)],
 "places": [("Q6256", 70), ("Q515", 110), ("Q570116", 45), ("Q9259", 40), ("Q4989906", 40), ("Q12280", 45), ("Q16560", 45), ("Q23413", 60), ("Q39715", 45)],
 "clubs": [("Q476028", 40), ("Q13027888", 30), ("Q847017", 50)],
 "food": [("Q746549", 25), ("Q2095", 40), ("Q40050", 40), ("Q3314483", 30), ("Q25403900", 50), ("Q1278128", 25)],
 "objects": [("Q39546", 45), ("Q34379", 45), ("Q1183543", 25), ("Q11019", 40), ("Q1075", 0)][:4],
 "professions": [("Q28640", 20), ("Q12737077", 40)],
 "memes": [("Q2927074", 5)],
}
only = sys.argv[1:] 
for cat, lst in CFG.items():
    if only and cat not in only: continue
    f = OUT / f"cand_{cat}.json"
    res = json.load(open(f)) if f.exists() else {}
    done = set(res.pop("_done", []))
    for cls, sl in lst:
        key = f"{cls}>={sl}"
        if key in done: continue
        r = sparql(f"SELECT ?i ?sl WHERE {{ ?i wdt:P31 wd:{cls}; wikibase:sitelinks ?sl . FILTER(?sl>={sl}) }}")
        if r is None:
            r = sparql(f"SELECT ?i ?sl WHERE {{ ?i wdt:P31 wd:{cls}; wikibase:sitelinks ?sl . FILTER(?sl>={int(sl*1.6)}) }}"); key = f"{cls}>={int(sl*1.6)}"
        if r is None: print(cat, cls, "FAILED", flush=True); continue
        for x in r: res[x["i"].rsplit("/", 1)[1]] = int(x["sl"])
        done.add(key); print(cat, key, len(r), flush=True)
        json.dump({**res, "_done": sorted(done)}, open(f, "w"))
    print("==", cat, len([k for k in res if not k.startswith('_')]), flush=True)
