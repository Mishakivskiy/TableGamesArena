#!/usr/bin/env python3
"""Build the six per-round Elias packs (JSON) from data/*.csv + curation/*.txt (+ Wikidata people).
Run after build_packs.py. Output: data/packs/elias-r{1..6}-*.json  + data/packs/report.json"""
import csv, json, re, pathlib, collections, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
D, C, P = ROOT / "data", ROOT / "curation", ROOT / "data" / "packs"; P.mkdir(exist_ok=True)
VERSION = "1.0.0"; TODAY = "2026-12-07"
rd = lambda f: list(csv.DictReader(open(D / f, encoding="utf-8")))
words = lambda f: set(open(C / f, encoding="utf-8").read().split())
uk = {r["lemma"]: r for r in rd("uk_nouns_all_tiers.csv")}
unrated = {r["lemma"]: r for r in rd("uk_unrated_nouns_for_review.csv")}
en = rd("en_nouns_all_tiers.csv")
UK_LIC = "CC BY-NC-SA 4.0 (PULS CEFR levels via uavocab.org; non-commercial use only) + CC BY 4.0 (uavocab frequency list, Borodin & Turkevych minimum)"
UK_ATTR = ["PULS CEFR profile of Ukrainian vocabulary (Synchak et al., 2025), CC BY-NC-SA 4.0, via uavocab.org",
           "uavocab.org Ukrainian Frequency v0.2.0 (Lawrence, 2026), CC BY 4.0, derived from UberText 2.0 (Chaplynskyi, 2023)",
           "Borodin & Turkevych A1/A2 lexical minimum, CC BY 4.0 (as published on uavocab.org)"]
used = {}          # lemma -> round (build-time disjointness for UK nouns)
report = collections.OrderedDict()
def pack(rid, round_no, lang, name, entries, version=None, **extra):
    d = {"id": rid, "version": version or VERSION, "lang": lang, "round": round_no, "name": name, "generatedAt": TODAY, "entries": entries, **extra}
    json.dump(d, open(P / f"{rid}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    report[rid] = {"entries": len(entries), "bytes": (P / f"{rid}.json").stat().st_size}
    return d
def w(lemma, r, **x):
    e = {"id": f"uk:{lemma}", "text": lemma, "cefr": r.get("level", ""), "rank": int(r["rank"]), "flags": [f for f in r.get("flags", "").split() if f]}
    e.update(x); return e
# ---- R4 drawing (A1/A2 picturable concrete nouns, hand-picked) -> reserve first so other packs avoid them
draw_all = [x for x in open(C / "draw_words.txt", encoding="utf-8").read().split()]
draw, miss = [], []
for l in dict.fromkeys(draw_all):
    r = uk.get(l)
    if r and r["tier"] == "easy" and "sensitive" not in r["flags"]: draw.append(w(l, r)); used[l] = 4
    else: miss.append(l)
pack("elias-r4-drawing", 4, "uk", "Drawing: easy picturable nouns", draw, pos="noun", tier="easy", license=UK_LIC, attribution=UK_ATTR, needsReview=True,
     note="hand-picked picturable A1/A2 nouns; not individually test-drawn")
report["elias-r4-drawing"]["not_in_easy_tier(dropped)"] = miss
# ---- R1 hard words (B2 tier)
hdrop = words("hard_drop.txt")
hard = []
for l, r in uk.items():
    if r["tier"] == "hard" and "sensitive" not in r["flags"] and l not in hdrop and l not in used:
        hard.append(w(l, r)); used[l] = 1
hard.sort(key=lambda e: e["rank"])
# ---- R5 very hard (C1 + picked rare nouns from the unrated list)
cdrop = words("veryhard_drop_c1.txt"); picks = words("veryhard_pick_unrated.txt")
vh, notfound = [], []
for l, r in uk.items():
    if r["tier"] == "expert" and "sensitive" not in r["flags"] and l not in cdrop and l not in used:
        vh.append(w(l, r, source="C1")); used[l] = 5
for l in sorted(picks):
    r = unrated.get(l)
    if r is None: notfound.append(l); continue
    if l in used: continue
    vh.append({"id": f"uk:{l}", "text": l, "cefr": "", "rank": int(r["rank"]), "flags": [], "source": "unrated-picked"}); used[l] = 5
vh.sort(key=lambda e: e["rank"])
pack("elias-r5-very-hard", 5, "uk", "22 seconds: very hard words", vh, pos="noun", tier="very_hard", license=UK_LIC, attribution=UK_ATTR, needsReview=True)
report["elias-r5-very-hard"]["from_C1"] = sum(1 for e in vh if e["source"] == "C1"); report["elias-r5-very-hard"]["from_unrated_picked"] = sum(1 for e in vh if e["source"] != "C1")
report["elias-r5-very-hard"]["picks_not_found_in_unrated(dropped)"] = notfound
# ---- R2 taboo
tab, bad = [], []
for line in open(C / "taboo_cards.txt", encoding="utf-8"):
    line = line.strip()
    if not line or line.startswith("#"): continue
    word, rest = line.split(":", 1); word = word.strip(); forb = [x.strip() for x in rest.split(",") if x.strip()]
    r = uk.get(word)
    if not r or r["tier"] not in ("easy", "medium") or word in used or len(forb) != 4 or any(f.lower() == word.lower() for f in forb):
        bad.append(word); continue
    warn = [f for f in forb if f[:5].lower() == word[:5].lower()]
    e = w(word, r, forbidden=forb, generated=True, reviewed=False)
    if warn: e["warnSameRoot"] = warn
    tab.append(e); used[word] = 2
pack("elias-r2-taboo", 2, "uk", "Taboo: word + 4 forbidden", tab, pos="noun", tier="easy+medium", license=UK_LIC, attribution=UK_ATTR, needsReview=True, generatedForbiddenWords=True,
     rule="Same-root words of the card word are also forbidden (not listed).")
report["elias-r2-taboo"]["dropped(not in A1-B1 / duplicate / overlap)"] = bad
# ---- R1 pack is written last: B2 (normal difficulty) + B1 (used only for the "easier" lobby shift), minus words already claimed by R2/R4/R5
b1 = []
for l, r in uk.items():
    if r["tier"] == "medium" and "sensitive" not in r["flags"] and l not in hdrop and l not in used:
        b1.append(w(l, r)); used[l] = 1
hard += b1; hard.sort(key=lambda e: e["rank"])
pack("elias-r1-hard", 1, "uk", "Hard words (B2; B1 for the 'easier' shift)", hard, pos="noun", tier="hard", license=UK_LIC, attribution=UK_ATTR, needsReview=True)
report["elias-r1-hard"]["B2(normal)"] = sum(1 for e in hard if e["cefr"] == "B2"); report["elias-r1-hard"]["B1(easier shift only)"] = len(b1)
# ---- R6 English A1/A2
enc = [{"id": f"en:{r['word']}", "text": r["word"], "cefr": r["level"], "topic": r["topic"], "flags": [f for f in (r["flags"].split() + (["multiword"] if r["multiword"] == "yes" else [])) if f]} for r in en]
pack("elias-r6-english", 6, "en", "English A1-A2 nouns", enc, pos="noun", tier="a1-a2",
     license="CEFR-J Wordlist: free for research and commercial use with citation",
     attribution=["The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html"], needsReview=True)
report["elias-r6-english"].update({"A1": sum(1 for e in enc if e["cefr"] == "A1"), "A2": sum(1 for e in enc if e["cefr"] == "A2"),
  "without_flags": sum(1 for e in enc if not e["flags"]), "single_word_without_flags": sum(1 for e in enc if not e["flags"])})
# ---- cross-pack overlap check (UK)
seen = collections.Counter(e["id"] for p in ("elias-r1-hard", "elias-r2-taboo", "elias-r4-drawing", "elias-r5-very-hard") for e in json.load(open(P / f"{p}.json", encoding="utf-8"))["entries"])
report["_uk_cross_pack_duplicates"] = sum(1 for v in seen.values() if v > 1)
# ---- R3 people (if built)
pf = D / "people_all.csv"
if pf.exists():
    ppl = list(csv.DictReader(open(pf, encoding="utf-8")))
    ent = [{"id": f"wd:{r['qid']}", "name_uk": r["name_uk"], "first_uk": r["first_uk"], "last_uk": r["last_uk"], "name_en": r["name_en"], "wikidata": r["qid"], "sitelinks": int(r["sitelinks"]),
            "occupation": r["occupation"].split("|") if r["occupation"] else [], "country": r["country"].split("|") if r["country"] else [], "born": r["born"], "died": r["died"],
            "scope": r["scope"], "flags": [f for f in r["flags"].split() if f]} for r in ppl]
    pack("elias-r3-people", 3, "uk", "Famous people", ent, version="1.1.0", license="Wikidata: CC0 (data); selection signal: English Wikipedia Vital Articles lists (names only)",
         attribution=["Wikidata (CC0 1.0)"], needsReview=True, rule="Both first name and surname must be guessed.")
    report["elias-r3-people"]["without_flags"] = sum(1 for e in ent if not e["flags"])
    report["elias-r3-people"]["by_scope"] = dict(collections.Counter(e["scope"] for e in ent))
json.dump(report, open(P / "report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(report, ensure_ascii=False, indent=1))
