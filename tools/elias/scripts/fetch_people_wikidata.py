#!/usr/bin/env python3
"""Famous people for the 'Famous people' round. Wikidata (CC0) is the data source.
Candidate selection (WDQS is too slow for 'all humans by sitelinks', it times out):
  (a) world-famous: people listed in English Wikipedia 'Vital articles / Level 4 / People' (selection signal only) -> resolved to Wikidata QIDs
  (b) Ukrainian: Wikidata humans with citizenship Ukraine (Q212) and sitelinks >= 15 (one SPARQL query)
Then ONE detail lookup per batch from Wikidata (labels uk/en, given/family names, occupations, citizenship, years, sitelinks).
Output: data-src/wd/people_raw.json"""
import os, json, re, time, urllib.request, urllib.parse, pathlib, csv, io, sys
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src" / "wd"; OUT.mkdir(parents=True, exist_ok=True)
UA = "ElasDocs/1.0 (non-commercial hobby project; Ivan Mishakivskiy)"
def get(url, data=None, headers=None, timeout=80, tries=4):
    for i in range(tries):
        try:
            time.sleep(1.5)
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
            return urllib.request.urlopen(req, timeout=timeout).read().decode()
        except Exception as e:
            print("retry", i, str(e)[:100], file=sys.stderr, flush=True); time.sleep(10 + 15 * i)
    return None
def sparql(q):
    t = get("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": q}).encode(), {"Accept": "text/csv"})
    return None if t is None else list(csv.DictReader(io.StringIO(t)))
def wp(**kw):
    return json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"format": "json", "formatversion": 2, **kw})))
# (a) vital articles level 4 people
pages = []
for lv in (4, 5):
    pages += [p["title"] for p in wp(action="query", list="allpages", apnamespace=4, apprefix=f"Vital articles/Level {lv}/People", aplimit=100, apfilterredir="nonredirects")["query"]["allpages"]]
print("vital pages:", len(pages), flush=True)
titles = []
for t in pages:
    wt = wp(action="query", prop="revisions", rvprop="content", rvslots="main", titles=t)["query"]["pages"][0]["revisions"][0]["slots"]["main"]["content"]
    for m in re.finditer(r"\[\[([^\]\|#:]+)(?:\|[^\]]*)?\]\]", wt): titles.append(m.group(1).strip())
titles = sorted(set(titles)); print("vital link titles:", len(titles), flush=True)
QF = OUT / "vital_qids.json"
if QF.exists(): qids = json.load(open(QF))
else:
    qids = {}
    for i in range(0, len(titles), 50):
        r = wp(action="query", prop="pageprops", ppprop="wikibase_item", redirects=1, titles="|".join(titles[i:i + 50]))["query"]["pages"]
        for p in r:
            q = p.get("pageprops", {}).get("wikibase_item")
            if q: qids[q] = "vital"
    json.dump(qids, open(QF, "w"))
print("resolved QIDs:", len(qids), flush=True)
# sitelink counts through the Wikidata API (fast) -> keep only reasonably famous candidates before the heavy SPARQL detail step
SF = OUT / "vital_sitelinks.json"
if SF.exists(): slc = json.load(open(SF))
else:
    slc = {}
    ks = sorted(qids)
    for i in range(0, len(ks), 50):
        t = get("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(ks[i:i + 50]), "props": "sitelinks", "format": "json"}))
        for q, e in json.loads(t)["entities"].items(): slc[q] = len(e.get("sitelinks", {}))
        if i % 1000 == 0: print("sitelinks", i, "/", len(ks), flush=True)
    json.dump(slc, open(SF, "w"))
SL_MIN = int(os.environ.get("SL_MIN", "45"))
qids = {q: v for q, v in qids.items() if slc.get(q, 0) >= SL_MIN}
print("candidates with sitelinks >=", SL_MIN, ":", len(qids), flush=True)
# (b) Ukrainians
import os
UAF = OUT / "people_raw_ua.json"
if not UAF.exists():
    ua = sparql("SELECT ?p ?sl WHERE { ?p wdt:P27 wd:Q212 ; wikibase:sitelinks ?sl . FILTER(?sl >= 15) }") or []
    for x in ua: qids.setdefault(x["p"].rsplit("/", 1)[1], "ua")
    print("Ukrainian citizens >=15 sitelinks:", len(ua), flush=True)
done = set(r["p"].rsplit("/", 1)[1] for r in json.load(open(UAF))) if UAF.exists() else set()
qids = {k: v for k, v in qids.items() if k not in done}
print("total candidates still to fetch:", len(qids), flush=True)
slc = json.load(open(OUT / 'vital_sitelinks.json'))
ids = sorted(qids, key=lambda q: -slc.get(q, 0))[:int(os.environ.get('TOPN', '1500'))]  # most famous first
def det(batch):
    v = " ".join("wd:" + i for i in batch)
    return sparql(f"""SELECT ?p ?labelUk ?labelEn ?givenUk ?familyUk ?given ?family ?sl ?birth ?death
      (GROUP_CONCAT(DISTINCT ?occEn; separator="|") AS ?occ) (GROUP_CONCAT(DISTINCT ?ctyEn; separator="|") AS ?cty) WHERE {{
      VALUES ?p {{ {v} }}
      ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl .
      ?p rdfs:label ?labelUk . FILTER(LANG(?labelUk)="uk")
      OPTIONAL {{ ?p rdfs:label ?labelEn . FILTER(LANG(?labelEn)="en") }}
      ?p wdt:P735 ?given . ?p wdt:P734 ?family .
      OPTIONAL {{ ?given rdfs:label ?givenUk . FILTER(LANG(?givenUk)="uk") }}
      OPTIONAL {{ ?family rdfs:label ?familyUk . FILTER(LANG(?familyUk)="uk") }}
      OPTIONAL {{ ?p wdt:P569 ?birth }} OPTIONAL {{ ?p wdt:P570 ?death }}
      OPTIONAL {{ ?p wdt:P106 ?o . ?o rdfs:label ?occEn . FILTER(LANG(?occEn)="en") }}
      OPTIONAL {{ ?p wdt:P27 ?c . ?c rdfs:label ?ctyEn . FILTER(LANG(?ctyEn)="en") }}
    }} GROUP BY ?p ?labelUk ?labelEn ?givenUk ?familyUk ?given ?family ?sl ?birth ?death""") or []
rows = []
B = 100
for i in range(0, len(ids), B):
    r = det(ids[i:i + B]); rows += r
    json.dump([dict(x, source=qids[x["p"].rsplit("/", 1)[1]]) for x in rows], open(OUT / "people_raw_vital.json", "w"), ensure_ascii=False)
    print("detail", i // B + 1, "/", (len(ids) + B - 1) // B, len(rows), flush=True)
for r in rows: r["source"] = qids[r["p"].rsplit("/", 1)[1]]
json.dump(rows, open(OUT / ("people_raw.json" if not UAF.exists() else "people_raw_vital.json"), "w"), ensure_ascii=False)
print("DONE", len(rows))
