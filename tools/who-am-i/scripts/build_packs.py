#!/usr/bin/env python3
"""Step 5: compute popularity, cut per pack, dedupe, write versioned JSON packs + manifest.json + CSV review lists.
popularity (0-100, comparable across packs) = 100*(0.25*norm(log10 sitelinks;5..300)+0.5*norm(log10 uk-Wikipedia views;1e3..1.6e5)+0.25*norm(log10 en views;3e4..1e7)); views = last 12 months. The uk-views weight makes the score a proxy for what Ukrainians look up.
difficulty: 1 easy (top third of the pack by popularity), 2 medium, 3 hard (bottom third)."""
from route import *
import csv, gzip, hashlib, datetime
VERSION = "1.0.0"; TODAY = datetime.date.today().isoformat()
det, lab, tags, pgroup = load()
sel = json.load(open(D/"selected.json")); pv = json.load(open(D/"pv.json"))
MANUAL = {}
mf = ROOT/"data"/"manual_exclude.csv"
if mf.exists():
    for r in csv.reader(open(mf, encoding="utf-8")):
        if r and r[0].startswith("Q"): MANUAL[r[0]] = r[1] if len(r) > 1 else ""
MIN_POP = json.load(open(ROOT/"data"/"min_pop.json")) if (ROOT/"data"/"min_pop.json").exists() else {}
TARGET = {p: n for p, (_, n) in PACKS.items()}
TARGET.update(json.load(open(ROOT/"data"/"targets.json")) if (ROOT/"data"/"targets.json").exists() else {})
def norm(x, lo, hi): return max(0.0, min(1.0, (x - lo) / (hi - lo)))
PEOPLE_PACKS = ("people-world", "people-ua", "athletes", "musicians")
PATR = ("ович", "евич", "йович", "ійович", "івна", "ївна", "овна", "євна", "ична", "ич")
def fix_person_name(n):
    t = n.split()
    if len(t) == 3 and t[2].endswith(PATR) and t[2][0].isupper(): return f"{t[1]} {t[0]}"
    if len(t) == 3 and t[1].endswith(PATR): return f"{t[0]} {t[2]}"
    return n
OVR = {}
of = ROOT/"data"/"name_overrides.csv"
if of.exists():
    for r in csv.reader(open(of, encoding="utf-8")):
        if r and r[0].startswith("Q"): OVR[r[0]] = r[1]
rows = collections.defaultdict(list)
for q, (pack, sub) in sel.items():
    if q in MANUAL: continue
    d = det[q]; name = clean_name(d["uk"]) or clean_name(d["ukwiki"])
    vu = pv.get("uk|" + d["ukwiki"], 0) if d["ukwiki"] else 0; ve = pv.get("en|" + d["enwiki"], 0) if d["enwiki"] else 0
    views = vu + ve
    pop = round(100 * (0.25 * norm(math.log10(max(d["sl"], 1)), math.log10(5), math.log10(300)) + 0.5 * norm(math.log10(vu + 1), 3, 5.2) + 0.25 * norm(math.log10(ve + 1), 4.5, 7)))
    if pack in PEOPLE_PACKS: name = fix_person_name(name)
    if q in OVR: name = OVR[q]
    hint = d["desc_uk"].strip()
    toks = [t[:5].lower() for t in re.findall(r"\w{4,}", name)]
    if hint and any(t in hint.lower() for t in toks): hint = ""
    if len(hint) > 90 or (hint and not CYR.search(hint)): hint = ""
    e = {"id": "wd:" + q, "text": name, "category": sub, "popularity": pop, "sitelinks": d["sl"], "views": views, "views_uk": vu, "wikidata": q}
    if hint: e["hint"] = hint
    if d["en"] and d["en"] != name: e["name_en"] = d["en"]
    y = year(d, "P569") if pack.startswith(("people", "athletes", "musicians")) else year(d, "P577")
    if y: e["born" if pack.startswith(("people", "athletes", "musicians")) else "year"] = str(y)
    if pack == "people-ua": e["scope"] = "ua"
    elif pack in ("people-world", "athletes", "musicians") and "Q5" in has(d, "P31"): e["scope"] = "world"
    rows[pack].append(e)
def k_in(e, s): return re.sub(r"[^\w]", "", e["text"].lower()) in s
order = list(PACKS); seen_names = {}; seen_q = set(); out = {}
for pack in order:
    L = sorted(rows.get(pack, []), key=lambda e: (-e["popularity"], -e["views"], e["text"]))
    keep = []; _inpack = set()
    def packnames_add(k, q): _inpack.add(k); _inpack.add(q)
    for e in L:
        if k_in(e, _inpack): continue
        if e["popularity"] < MIN_POP.get(pack, 0): break
        k = re.sub(r"[^\w]", "", e["text"].lower())
        if k in seen_names or e["wikidata"] in seen_q: continue
        keep.append(e); packnames_add(k, e["wikidata"])
        if len(keep) >= TARGET[pack]: break
    for e in keep: seen_names[re.sub(r"[^\w]", "", e["text"].lower())] = pack; seen_q.add(e["wikidata"])
    n = len(keep)
    for i, e in enumerate(keep): e["difficulty"] = 1 if i < n / 3 else (2 if i < 2 * n / 3 else 3)
    out[pack] = keep
pk = ROOT/"packs"; pk.mkdir(exist_ok=True)
for f in pk.glob("*.json"): f.unlink()
man = []
LIC = "Entity IDs, labels, descriptions and sitelink counts: Wikidata (CC0 1.0). Popularity uses Wikimedia pageview counts (public domain, CC0). No Wikipedia text is copied; Wikipedia article titles were used only as a selection signal."
for pack, keep in out.items():
    meta = {"id": f"whoami-{pack}", "version": VERSION, "lang": "uk", "game": "who-am-i", "mode": "classic", "name": PACKS[pack][0], "generatedAt": TODAY,
            "license": "CC0-1.0", "licenseNote": LIC,
            "attribution": ["Wikidata (https://www.wikidata.org, CC0)", "Wikimedia Pageviews REST API (https://wikimedia.org/api/rest_v1/)"],
            "viewsWindow": "2025-12-01..2026-11-30 (uk+en Wikipedia, user agents, all-access)", "popularityFormula": "100*(0.25*norm(log10 sitelinks 5..300)+0.5*norm(log10 uk-views 1e3..1.6e5)+0.25*norm(log10 en-views 3e4..1e7))",
            "difficulty": "1 easy (top third), 2 medium, 3 hard", "needsReview": False}
    data = {**meta, "entries": keep}
    b = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    fn = f"whoami-{pack}.v{VERSION}.json"; (pk/fn).write_bytes(b)
    man.append({"id": meta["id"], "version": VERSION, "file": fn, "name": PACKS[pack][0], "category": pack, "sha256": hashlib.sha256(b).hexdigest(), "bytes": len(b), "gzipBytes": len(gzip.compress(b)), "entries": len(keep)})
json.dump({"generatedAt": TODAY, "game": "who-am-i", "packs": man}, open(pk/"manifest.json", "w"), ensure_ascii=False, indent=1)
(ROOT/"data").mkdir(exist_ok=True)
for pack, keep in out.items():
    with open(ROOT/"data"/f"review_{pack}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["qid", "text", "category", "popularity", "difficulty", "sitelinks", "views_uk", "name_en", "hint"])
        for e in keep: w.writerow([e["wikidata"], e["text"], e["category"], e["popularity"], e["difficulty"], e["sitelinks"], e["views_uk"], e.get("name_en", ""), e.get("hint", "")])
    # cut-off tail (not included) for reference
tot = 0
for pack, keep in out.items():
    print(f"{pack:14s} {len(keep):5d}  (candidates {len(rows[pack])}, min pop {keep[-1]['popularity'] if keep else '-'})"); tot += len(keep)
print("TOTAL", tot)
