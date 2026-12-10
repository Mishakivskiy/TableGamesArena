#!/usr/bin/env python3
"""Step 3: route every candidate to a pack, apply exclusion rules, keep the top-K per pack by sitelinks, write pageview targets + excluded.csv."""
from route import *
import csv
det, lab, tags, pgroup = load()
print("details", len(det), "tags", len(tags), flush=True)
K = {p: 6000 for p in PACKS}
sel = collections.defaultdict(list); excl = []
for q, d in det.items():
    if q not in tags: continue
    name = clean_name(d["uk"]) or clean_name(d["ukwiki"])
    if not name or len(name) > 45: continue
    pack, sub = route(q, d, tags, pgroup, lab)
    if pack is None:
        if d["sl"] >= 40 and sub not in ("no route", "human not in people sets"): excl.append([q, name, d["en"], d["sl"], sub])
        continue
    if (pack in ("people-world", "people-ua", "athletes") or (pack == "musicians" and sub != "Гурти")) and not CYR.search(name): continue
    sel[pack].append((d["sl"], q, sub))
keep = {}; tg = set()
for pack, L in sel.items():
    L.sort(reverse=True)
    for sl, q, sub in L[:K[pack]]:
        keep[q] = [pack, sub]; d = det[q]
        if d["ukwiki"]: tg.add(("uk", d["ukwiki"]))
        if d["enwiki"]: tg.add(("en", d["enwiki"]))
    print(pack, len(L), "->", min(len(L), K[pack]), flush=True)
json.dump(keep, open(D/"selected.json", "w"), ensure_ascii=False)
json.dump(sorted(tg), open(D/"pv_targets.json", "w"), ensure_ascii=False)
csv.writer(open(ROOT/"data"/"excluded_by_rules.csv", "w", newline="", encoding="utf-8")).writerows([["qid", "name", "en", "sitelinks", "reason"]] + sorted(excl, key=lambda r: -r[3]))
print("pv targets", len(tg), "excluded(sl>=40)", len(excl))
