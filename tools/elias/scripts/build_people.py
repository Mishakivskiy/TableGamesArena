#!/usr/bin/env python3
"""people_raw_*.json (Wikidata) -> data/people_all.csv (+ people_excluded.csv). Pure filtering; thresholds via env SL_UA / SL_WORLD."""
import json, csv, re, os, pathlib, collections
ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data-src" / "wd"; D = ROOT / "data"
SL_UA = int(os.environ.get("SL_UA", "30")); SL_WORLD = int(os.environ.get("SL_WORLD", "70"))
rows = []
for f in ("people_raw_ua.json", "people_raw_vital.json"):
    if (RAW / f).exists(): rows += json.load(open(RAW / f, encoding="utf-8"))
NAME = re.compile(r"^[А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]+ [А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]+$")
GF_MATCH = True
CONTROVERSIAL_EN = {"Adolf Hitler", "Joseph Stalin", "Benito Mussolini", "Vladimir Lenin", "Mao Zedong", "Pol Pot", "Heinrich Himmler", "Hermann Göring", "Joseph Goebbels",
  "Saddam Hussein", "Kim Il-sung", "Kim Jong-il", "Kim Jong-un", "Idi Amin", "Francisco Franco", "Osama bin Laden", "Slobodan Milošević", "Felix Dzerzhinsky", "Lavrentiy Beria",
  "Leon Trotsky", "Nicolae Ceaușescu", "Augusto Pinochet", "Muammar Gaddafi", "Bashar al-Assad", "Ayatollah Khomeini", "Ruhollah Khomeini", "Adolf Eichmann", "Josef Mengele",
  "Hideki Tojo", "Ante Pavelić", "Stepan Bandera", "Roman Shukhevych", "Jeffrey Epstein", "Harvey Weinstein", "Ted Bundy", "Charles Manson", "Al Capone", "Pablo Escobar",
  "Reinhard Heydrich", "Rudolf Hess", "Joachim von Ribbentrop", "Robert Mugabe", "Mengistu Haile Mariam", "Enver Hoxha", "Josip Broz Tito", "Karl Marx", "Friedrich Engels"}
# Bandera/Shukhevych and Marx/Engels/Tito are deliberately flagged as 'controversial' because opinions in the group may differ strongly (flag, not deletion).
RU_POLIT = ("politician", "statesperson", "military officer", "intelligence officer", "diplomat", "propagandist", "military personnel", "KGB", "revolutionary")
SENS_OCC = ("pornographic", "serial killer", "terrorist", "criminal", "gangster", "mobster", "drug lord", "murderer")
best = {}
for r in rows:
    q = r["p"].rsplit("/", 1)[1]
    sl = int(r["sl"])
    b = best.setdefault(q, {"q": q, "sl": sl, "label": r["labelUk"].strip(), "en": r.get("labelEn", ""), "occ": r.get("occ", ""), "cty": r.get("cty", ""),
                            "born": r.get("birth", "")[:4], "died": r.get("death", "")[:4], "src": r.get("source", "ua"), "g": set(), "f": set()})
    b["sl"] = max(b["sl"], sl)
    if r.get("givenUk"): b["g"].add(r["givenUk"].strip())
    if r.get("familyUk"): b["f"].add(r["familyUk"].strip())
    if r.get("source") == "ua": b["src"] = "ua"
WORD = r"[А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]+"
for p in best.values():
    words = p["label"].split()
    name = p["label"] if len(words) == 2 else ""
    if len(words) >= 3:   # Ukrainian labels are often "Surname Given Patronymic" -> rebuild "Given Surname" from the given/family-name items
        for g in p["g"]:
            for f in p["f"]:
                if g in words and f in words and g != f: name = f"{g} {f}"
    p["name"] = name or p["label"]
out, excl = [], []
seen_names = set()
for q, p in best.items():
    cty = set(x for x in p["cty"].split("|") if x); occ = [x for x in p["occ"].split("|") if x]
    scope = "ua" if ("Ukraine" in cty or p["src"] == "ua") else "world"
    thr = SL_UA if scope == "ua" else SL_WORLD
    reason = None
    if not NAME.match(p["name"]): reason = "name is not exactly two Cyrillic words"
    elif p["sl"] < thr: reason = f"sitelinks < {thr} ({scope})"
    elif p["name"] in seen_names: reason = "duplicate name"
    if reason: excl.append({"qid": q, "name_uk": p["name"], "sitelinks": p["sl"], "reason": reason}); continue
    seen_names.add(p["name"])
    first, last = p["name"].split(" ")
    ru = ("Russia" in cty) or (("Russian Empire" in cty or "Soviet Union" in cty) and "Ukraine" not in cty)
    born = int(p["born"]) if p["born"].lstrip("-").isdigit() else 0
    ru_state = ru and any(any(k.lower() in o.lower() for k in RU_POLIT) for o in occ) and born >= 1880
    flags = []
    if p["en"] in CONTROVERSIAL_EN: flags.append("controversial")
    if ru_state: flags.append("ru-state")
    if ru: flags.append("ru")
    if any(any(k in o.lower() for k in SENS_OCC) for o in occ): flags.append("sensitive")
    out.append({"qid": q, "name_uk": p["name"], "first_uk": first, "last_uk": last, "name_en": p["en"], "sitelinks": p["sl"], "occupation": "|".join(occ[:4]),
                "country": "|".join(sorted(cty)[:3]), "born": p["born"], "died": p["died"], "scope": scope, "flags": " ".join(flags)})
out.sort(key=lambda r: -r["sitelinks"])
cols = ["qid", "name_uk", "first_uk", "last_uk", "name_en", "sitelinks", "occupation", "country", "born", "died", "scope", "flags"]
for fn, data, c in (("people_all.csv", out, cols), ("people_excluded.csv", excl, ["qid", "name_uk", "sitelinks", "reason"])):
    with open(D / fn, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=c); w.writeheader(); [w.writerow(x) for x in data]
st = {"raw_rows": len(rows), "unique_candidates_with_uk_label_and_names": len(best), "kept": len(out), "by_scope": dict(collections.Counter(r["scope"] for r in out)),
      "with_flags": sum(1 for r in out if r["flags"]), "flag_counts": dict(collections.Counter(f for r in out for f in r["flags"].split())),
      "clean_default": sum(1 for r in out if not set(r["flags"].split()) & {"controversial", "ru-state", "sensitive"}),
      "excluded_by_reason": dict(collections.Counter(x["reason"].split(" (")[0] for x in excl)), "thresholds": {"ua": SL_UA, "world": SL_WORLD}}
json.dump(st, open(D / "people_stats.json", "w"), indent=1, ensure_ascii=False); print(json.dumps(st, ensure_ascii=False, indent=1))

# Russians are removed afterwards (v1.1.0): run scripts/filter_russians.py next.
