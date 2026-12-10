#!/usr/bin/env python3
"""Step 2: Wikidata entity details (labels uk/en, uk description, wiki titles, sitelinks count, selected claims) for all candidates. CC0.
Output data-src/details.json {qid: {...}}"""
import sys, json, pathlib, urllib.parse, glob
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
cands = {}
for f in glob.glob(str(OUT/"cand_*.json")):
    d = json.load(open(f)); 
    for k in d:
        if k.startswith("Q"): cands.setdefault(k, set()).add(pathlib.Path(f).stem[5:])
print("candidates", len(cands), flush=True)
SH = int(sys.argv[1]) if len(sys.argv) > 1 else 0; NSH = int(sys.argv[2]) if len(sys.argv) > 2 else 1
DF = OUT/"details.json"; det = json.load(open(DF)) if DF.exists() else {}
for f in glob.glob(str(OUT/"details_s*.json")): det.update(json.load(open(f)))
OUTF = OUT/(f"details_s{SH}.json" if NSH > 1 else "details.json"); mine = {}
CL = ["P31","P27","P495","P17","P364","P106","P21","P569","P570","P577","P279","P1344","P361","P175","P50","P57","P136","P1411","P2517","P642","P1435","P131","P856"]
def ids(c, prop):
    out = []
    for s in c.get(prop, []):
        v = s.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(v, dict) and "id" in v: out.append(v["id"])
        elif isinstance(v, dict) and "time" in v: out.append(v["time"][:5].lstrip("+"))
    return out
todo = [q for i, q in enumerate(sorted(cands)) if q not in det and i % NSH == SH]
print("todo", len(todo), flush=True)
for i in range(0, len(todo), 50):
    b = todo[i:i+50]
    t = get("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({"action":"wbgetentities","ids":"|".join(b),"props":"labels|descriptions|sitelinks|claims","languages":"uk|en|ru","format":"json"}), pause=0.2, timeout=120)
    if not t: continue
    for q, e in json.loads(t).get("entities", {}).items():
        sl = e.get("sitelinks", {}); c = e.get("claims", {})
        det[q] = mine[q] = {"uk": e.get("labels",{}).get("uk",{}).get("value",""), "en": e.get("labels",{}).get("en",{}).get("value",""),
                  "ru": e.get("labels",{}).get("ru",{}).get("value",""),
                  "desc_uk": e.get("descriptions",{}).get("uk",{}).get("value",""), "desc_en": e.get("descriptions",{}).get("en",{}).get("value",""),
                  "ukwiki": sl.get("ukwiki",{}).get("title",""), "enwiki": sl.get("enwiki",{}).get("title",""), "sl": len(sl),
                  "ruwiki": 1 if "ruwiki" in sl else 0,
                  "c": {p: ids(c, p)[:8] for p in CL if p in c}}
    if (i//50) % 20 == 0: print(i, len(det), flush=True); json.dump(mine if NSH > 1 else det, open(OUTF,"w"), ensure_ascii=False)
json.dump(mine if NSH > 1 else det, open(OUTF,"w"), ensure_ascii=False); print("done", len(det))
