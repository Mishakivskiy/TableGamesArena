#!/usr/bin/env python3
"""Run AFTER build_people.py (and before build_round_packs.py / finalize.py): removes every Russian from the R3 people list.
Rules (Wikidata citizenship P27, full list from data-src/wd/people_raw_*.json):
  1. P27 contains Russia / Russian Republic / RSFSR  -> removed (also Ukrainians who hold Russian citizenship in Wikidata).
  2. P27 contains Russian Empire -> removed, except an explicit keep-list of clearly non-Russian people (Shevchenko, Chopin, Mickiewicz, Euler, Conrad, Zamenhof, Luxembourg, Goldman).
  3. P27 is Soviet Union only (no Ukraine / Belarus / any other nation) -> removed.
  4. Manual list of pro-Russian / Russian-identity figures that Wikidata does not mark as Russian (REMOVE_EN).
Removed rows go to data/people_removed_russians.csv; people_all.csv, people_excluded.csv and people_stats.json are updated."""
import json, csv, pathlib, collections
ROOT = pathlib.Path(__file__).resolve().parent.parent; D = ROOT / "data"; RAW = ROOT / "data-src" / "wd"
RU_HARD = {"Russia", "Russian Republic", "Russian Soviet Federative Socialist Republic", "Russian Socialist Federative Soviet Republic", "Russian Soviet Republic", "Tsardom of Russia"}
RU_EMPIRE = {"Russian Empire"}
KEEP_EMPIRE_EN = {"Taras Shevchenko", "Frédéric Chopin", "Adam Mickiewicz", "Leonhard Euler", "Joseph Conrad", "L. L. Zamenhof", "Rosa Luxembourg", "Emma Goldman"}
KEEP_EMPIRE_UK = {"Тарас Шевченко", "Фридерик Шопен", "Адам Міцкевич", "Леонард Ейлер", "Джозеф Конрад", "Людвік Заменгоф", "Роза Люксембург", "Емма Ґолдман"}
REMOVE_UK = {"Олександр Лукашенко", "Віра Брежнєва", "Микола Азаров", "Олександр Захарченко", "Микола Гоголь"}
REMOVE_EN = {"Alexander Lukashenka", "Vera Brezhneva", "Mykola Azarov", "Aleksandr Zakharchenko"}
raw = {}  # falls back to the (truncated) country column of people_all.csv when data-src/ is absent
for f in ("people_raw_ua.json", "people_raw_vital.json"):
    if not (RAW / f).exists(): continue
    for r in json.load(open(RAW / f, encoding="utf-8")):
        raw.setdefault(r["p"].rsplit("/", 1)[1], set()).update(x for x in r.get("cty", "").split("|") if x)
rows = list(csv.DictReader(open(D / "people_all.csv", encoding="utf-8")))
keep, gone = [], []
for r in rows:
    c = raw.get(r["qid"], set()) or set(x for x in r["country"].split("|") if x)
    why = None
    if c & RU_HARD: why = "citizenship Russia/RSFSR/Russian Republic"
    elif c & RU_EMPIRE and r["name_uk"] not in KEEP_EMPIRE_UK: why = "citizenship Russian Empire (Russian)"
    elif c == {"Soviet Union"}: why = "Soviet citizen only, no Ukrainian/other national identity"
    elif r["name_en"] in REMOVE_EN or r["name_uk"] in REMOVE_UK: why = "manual: Russian identity / pro-Russian"
    (gone if why else keep).append({**r, "removed_reason": why} if why else r)
for r in keep: r["flags"] = " ".join(f for f in r["flags"].split() if f not in ("ru", "ru-state"))  # all remaining people are non-Russian
cols = list(rows[0].keys())
with open(D / "people_all.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); [w.writerow(x) for x in keep]
if gone:
    p = D / "people_removed_russians.csv"; old = list(csv.DictReader(open(p, encoding="utf-8"))) if p.exists() else []
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols + ["removed_reason"]); w.writeheader(); [w.writerow(x) for x in old + gone]
ex = D / "people_excluded.csv"; exr = list(csv.DictReader(open(ex, encoding="utf-8")))
exr += [{"qid": g["qid"], "name_uk": g["name_uk"], "sitelinks": g["sitelinks"], "reason": "russian: " + g["removed_reason"]} for g in gone]
with open(ex, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["qid", "name_uk", "sitelinks", "reason"]); w.writeheader(); [w.writerow(x) for x in exr]
sp = D / "people_stats.json"; st = json.load(open(sp))
st.update(kept=len(keep), by_scope=dict(collections.Counter(r["scope"] for r in keep)), with_flags=sum(1 for r in keep if r["flags"]),
          flag_counts=dict(collections.Counter(f for r in keep for f in r["flags"].split())),
          clean_default=sum(1 for r in keep if not set(r["flags"].split()) & {"controversial", "ru-state", "sensitive"}),
          excluded_by_reason=dict(collections.Counter(x["reason"].split(" (")[0].split(": ")[0] if x["reason"].startswith("russian") else x["reason"].split(" (")[0] for x in exr)))
st["russians_removed"] = len(gone) + st.get("russians_removed", 0)
json.dump(st, open(sp, "w"), indent=1, ensure_ascii=False)
print("removed", len(gone), "kept", len(keep))
for g in gone: print(" -", g["name_uk"], "|", g["name_en"], "|", g["scope"], "|", g["removed_reason"])
