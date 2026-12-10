#!/usr/bin/env python3
"""Step 2b: English labels of every P31/P106/P136/P27/P495/P17/P364 QID that appears in details.json (for rule checks and review). Output data-src/classlabels.json"""
import sys, json, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
det = json.load(open(OUT/"details.json"))
need = set()
for d in det.values():
    for p in ("P31","P106","P136","P27","P495","P17","P364"):
        need.update(d["c"].get(p, []))
need = sorted(x for x in need if x.startswith("Q"))
LF = OUT/"classlabels.json"; lab = json.load(open(LF)) if LF.exists() else {}
todo = [q for q in need if q not in lab]; print(len(need), len(todo), flush=True)
for i in range(0, len(todo), 50):
    b = todo[i:i+50]
    t = get("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({"action":"wbgetentities","ids":"|".join(b),"props":"labels","languages":"en|uk","format":"json"}), pause=0.2, timeout=90)
    if not t: continue
    for q, e in json.loads(t).get("entities", {}).items(): lab[q] = (e.get("labels",{}).get("en",{}).get("value","") or e.get("labels",{}).get("uk",{}).get("value",""))
json.dump(lab, open(LF,"w"), ensure_ascii=False); print("done", len(lab))
