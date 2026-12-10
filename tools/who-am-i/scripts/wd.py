import json, time, urllib.request, urllib.parse, csv, io, sys
UA = "TableGamesArenaWhoAmI/1.0 (non-commercial hobby project; Ivan Mishakivskiy)"
def get(url, data=None, headers=None, timeout=90, tries=3, pause=1.0):
    for i in range(tries):
        try:
            time.sleep(pause)
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
            return urllib.request.urlopen(req, timeout=timeout).read().decode()
        except Exception as e:
            print("retry", i, str(e)[:120], file=sys.stderr, flush=True); time.sleep(5 + 10 * i)
    return None
def sparql(q):
    t = get("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": q}).encode(), {"Accept": "text/csv"}, timeout=70, tries=2)
    return None if t is None else list(csv.DictReader(io.StringIO(t)))
