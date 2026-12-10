#!/usr/bin/env python3
"""Step 4: Wikipedia pageviews (user agent, all-access) for the last 12 full months via the Wikimedia REST API (CC0 data).
Input data-src/pv_targets.json [[project, title], ...]; output data-src/pv.json {"project|title": views_12m} (resumable)."""
import sys, json, time, urllib.request, urllib.parse, pathlib, threading
from concurrent.futures import ThreadPoolExecutor
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
UA = "TableGamesArenaWhoAmI/1.0 (non-commercial hobby project; Ivan Mishakivskiy)"
START, END = "20251201", "20261130"
tg = json.load(open(OUT/"pv_targets.json")); PF = OUT/"pv.json"
pv = json.load(open(PF)) if PF.exists() else {}
todo = [(p, t) for p, t in tg if f"{p}|{t}" not in pv]; print("todo", len(todo), flush=True)
lock = threading.Lock(); n = [0]
def one(x):
    p, t = x; url = f"https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/{p}.wikipedia/all-access/user/{urllib.parse.quote(t.replace(' ', '_'), safe='')}/monthly/{START}/{END}"
    v = None
    for i in range(4):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30)
            v = sum(i["views"] for i in json.loads(r.read())["items"]); break
        except urllib.error.HTTPError as e:
            if e.code == 404: v = 0; break
            time.sleep(2 + 3 * i)
        except Exception: time.sleep(2 + 3 * i)
    if v is None: return
    with lock:
        pv[f"{p}|{t}"] = v; n[0] += 1
        if n[0] % 1000 == 0: print(n[0], flush=True); json.dump(pv, open(PF, "w"), ensure_ascii=False)
with ThreadPoolExecutor(32) as ex: list(ex.map(one, todo))
json.dump(pv, open(PF, "w"), ensure_ascii=False); print("done", len(pv))
