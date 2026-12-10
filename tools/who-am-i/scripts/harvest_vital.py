#!/usr/bin/env python3
"""Step 1c: English Wikipedia 'Vital articles' level 4+5 (all topic pages) as a candidate list for animals/food/objects/places/etc.
Only a selection signal (titles are resolved to Wikidata QIDs; no text is copied). Output data-src/vital.json {title: [heading path...]}"""
import sys, json, re, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from wd import *
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
def wp(**kw): return json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"format":"json","formatversion":2, **kw})))
pages = []
for lv in (4, 5):
    r = wp(action="query", list="allpages", apnamespace=4, apprefix=f"Vital articles/Level {lv}/", aplimit=200, apfilterredir="nonredirects")
    pages += [p["title"] for p in r["query"]["allpages"]]
print(len(pages), pages[:60], flush=True)
vit = {}
for t in pages:
    w = wp(action="query", prop="revisions", rvprop="content", rvslots="main", titles=t)["query"]["pages"][0]["revisions"][0]["slots"]["main"]["content"]
    heads = {}
    for line in w.splitlines():
        m = re.match(r"^(=+)\s*(.*?)\s*=+\s*$", line)
        if m:
            lvl = len(m.group(1)); heads[lvl] = re.sub(r"\{\{.*?\}\}|\[\[|\]\]|'''|<.*?>", "", m.group(2)).strip()
            for k in [k for k in heads if k > lvl]: del heads[k]
            continue
        for mm in re.finditer(r"\{\{[Ll]ist(?:\s*\|)?|\[\[([^\]\|#:]+)(?:\|[^\]]*)?\]\]", line):
            if mm.group(1):
                vit.setdefault(mm.group(1).strip(), [t.split("Vital articles/")[1]] + [heads[k] for k in sorted(heads)])
    print(t, len(vit), flush=True)
json.dump(vit, open(OUT/"vital.json","w"), ensure_ascii=False)
