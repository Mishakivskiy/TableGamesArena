#!/usr/bin/env python3
"""Elias R7 "Для Юлі" (optional, lobby checkbox default OFF): Turkish A1 nouns, animals + food, with Ukrainian + English gloss.

Run after build_round_packs.py / build_r5_expansion.py and before finalize.py (finalize copies it to data/packs-public/ + manifest).
Idempotent: rebuilds data/packs/elias-r7-turkish.json from the curation list every time.

Input:  curation/r7_turkish.txt   category|tr|uk|en   (hand-picked by the assistant)
Checks (snapshots in data-src/r7-turkish/, fetched 2026-12-07):
  en.wiktionary.org_candidates.json       English Wiktionary pages of the Turkish words (Turkish section, noun)   CC BY-SA 4.0
  en.wiktionary.org_english_lemmas.json   English Wiktionary pages of the English glosses (translation tables tr/uk) CC BY-SA 4.0
  wikidata_labels.json                    Wikidata items of the English-Wikipedia concepts, labels tr/uk           CC0
Outputs: data/packs/elias-r7-turkish.json (v1.0.0), data/r7_turkish.csv (review list with per-entry sources).
"""
import csv, json, re, pathlib, collections
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "data-src" / "r7-turkish"
cur = [l.strip().split("|") for l in open(ROOT / "curation" / "r7_turkish.txt", encoding="utf-8") if l.strip() and not l.startswith("#")]
wikt = json.load(open(SRC / "en.wiktionary.org_candidates.json", encoding="utf-8"))
enl = json.load(open(SRC / "en.wiktionary.org_english_lemmas.json", encoding="utf-8"))
wd = json.load(open(SRC / "wikidata_labels.json", encoding="utf-8"))
ALT = {"grapes": "Grape", "beans": "Bean", "peas": "Pea", "mandarin": "Mandarin orange", "rice dish": "Pilaf", "yoghurt": "Yogurt"}

def trsec(t):
    if not t: return ""
    m = re.search(r"(?:^|\n)==Turkish==(.*?)(\n==[^=]|\Z)", t, re.S)
    return m.group(1) if m else ""
def norm_uk(s): return s.replace("\u0301", "").replace("’", "ʼ").replace("'", "ʼ").strip("[] ").lower()

entries, rows, seen_tr, seen_uk = [], [], set(), set()
problems = []
for cat, trw, uk, en in cur:
    srcs = []
    ts = trsec(wikt.get(trw))
    if "===Noun===" in ts: srcs.append("enwiktionary-turkish-noun")
    page = enl.get(en) or ""
    tr_in_tbl = trw in re.findall(r"\{\{tt?\+?\|tr\|([^|}]+)", page)
    uk_tbl = {norm_uk(u) for u in re.findall(r"\{\{tt?\+?\|uk\|([^|}]+)", page)}
    if tr_in_tbl: srcs.append("enwiktionary-translation-table")
    if norm_uk(uk) in uk_tbl: srcs.append("enwiktionary-uk-translation")
    key = ALT.get(en, en[0].upper() + en[1:])
    w = wd.get(key, {})
    if w.get("tr", "").strip().lower() == trw.lower(): srcs.append("wikidata")
    if trw in seen_tr: problems.append(f"duplicate tr {trw}")
    seen_tr.add(trw)
    if not srcs: problems.append(f"no source for {trw}")
    if not re.fullmatch(r"[a-zçğıöşü]+( [a-zçğıöşü]+)?", trw): problems.append(f"bad tr chars {trw}")
    e = {"id": f"tr:{trw}", "text": trw, "uk": uk, "en": en, "category": cat, "cefr": "A1", "level": "A1", "flags": [], "sources": srcs}
    if w.get("qid"): e["wikidata"] = w["qid"]
    entries.append(e)
    rows.append({"tr": trw, "uk": uk, "en": en, "category": cat, "sources": " ".join(srcs), "wikidata": w.get("qid", ""),
                 "uk_in_enwiktionary_table": "yes" if norm_uk(uk) in uk_tbl else "no"})

by_cat = collections.Counter(e["category"] for e in entries)
pack = {
    "id": "elias-r7-turkish", "version": "1.0.0", "lang": "tr", "round": 7,
    "name": "Для Юлі: Turkish A1 nouns (animals, food)", "generatedAt": "2026-12-07",
    "entries": entries, "pos": "noun", "tier": "a1",
    "license": "CC BY-SA 4.0 (English Wiktionary: Turkish entries and translation tables) + CC0 1.0 (Wikidata labels)",
    "attribution": [
        "English Wiktionary contributors, Turkish entries and English→Turkish/Ukrainian translation tables, CC BY-SA 4.0",
        "Wikidata (CC0 1.0)",
    ],
    "needsReview": True,
    "note": "hand-picked beginner Turkish nouns (no open CEFR-graded Turkish word list was used; 'A1' = very common everyday nouns, assistant judgement). Card: Turkish word big, small Ukrainian gloss for the explainer.",
    "categories": dict(by_cat),
}
json.dump(pack, open(ROOT / "data" / "packs" / "elias-r7-turkish.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
with open(ROOT / "data" / "r7_turkish.csv", "w", encoding="utf-8", newline="") as f:
    wr = csv.DictWriter(f, fieldnames=list(rows[0].keys())); wr.writeheader(); wr.writerows(rows)

rep_p = ROOT / "data" / "packs" / "report.json"
rep = json.load(open(rep_p, encoding="utf-8"))
rep["elias-r7-turkish"] = {"version": "1.0.0", "entries": len(entries), "by_category": dict(by_cat),
    "bytes": (ROOT / "data" / "packs" / "elias-r7-turkish.json").stat().st_size,
    "uk_gloss_confirmed_in_enwiktionary_translation_table": sum(r["uk_in_enwiktionary_table"] == "yes" for r in rows),
    "problems": problems}
json.dump(rep, open(rep_p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("entries", len(entries), dict(by_cat), "problems", problems)
for r in rows: print(f"{r['category']:7} {r['tr']:11} {r['uk']:10} {r['en']:10} ukOK={r['uk_in_enwiktionary_table']:3} {r['sources']}")
