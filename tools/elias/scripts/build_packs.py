#!/usr/bin/env python3
"""Build Elias word packs (nouns only, tiered). Inputs: ../data-src/*.csv (downloaded, see 07_FEATURE_IDEAS.md).
Outputs: ../data/*.csv + ../data/stats.json   Run: python3 build_packs.py"""
import csv, json, re, collections, pathlib
SRC = pathlib.Path(__file__).resolve().parent.parent / "data-src"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data"
OUT.mkdir(exist_ok=True)
stats = {}

def rd(name): return list(csv.DictReader(open(SRC / name, encoding="utf-8")))
def wr(name, rows, cols):
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader()
        for r in rows: w.writerow({c: r.get(c, "") for c in cols})

# ---------------- UKRAINIAN ----------------
UA_TIER = {"A1": "easy", "A2": "easy", "B1": "medium", "B2": "hard", "C1": "expert"}
UA_LETTERS = re.compile(r"^[а-щьюяєіїґ'’ʼ]+$")
# small starter blocklists - EXTEND manually during review (lemma forms)
UA_OFFENSIVE = {"хуй", "пизда", "блядь", "сука", "підар", "підарас", "гандон", "залупа", "єбало", "мудак", "уйобок", "шлюха", "курва", "срака", "жопа", "дрочити", "пердіж", "лайно", "гівно", "падла", "йолоп"}
UA_SENSITIVE = {"війна", "смерть", "вбивство", "убивство", "ракета", "окупант", "окупація", "терорист", "тероризм", "труп", "тіло", "зброя", "бомба", "снаряд", "вибух", "розстріл", "гвалтування", "зґвалтування", "самогубство", "наркотик", "геноцид", "полон", "міна", "танк", "дрон", "обстріл", "загиблий", "вдова", "поранення", "кров", "тортури", "рабство", "насильство", "злочин", "алкоголь", "горілка", "сигарета", "секс", "кладовище", "могила", "похорон", "цвинтар", "ядерний"}
ABSTRACT_SUFFIX = re.compile(r"(ість|ність|ання|ення|іння|ування|ство|цтво|ізм|изм|ація|ізація|ація|ція|сія|зія|тура|ика|ологія|графія|мент|ент|анс|енс)$")
ABSTRACT_OK = {"студент", "президент", "документ", "комп'ютер", "момент", "цемент", "інструмент", "елемент", "експеримент", "сантиметр", "процент", "ресторан", "піджак", "лимон"}  # false positives of the suffix heuristic that we keep

freq = rd("v0.2.0_lemmas.csv")
cefr = {(r["lemma"], r["pos"]): r["level"] for r in rd("validated-cefr_lemmas.csv")}
dru = {r["lemma"] for r in rd("derussification_lemmas.csv") if r["pos"] == "NOUN"}
minimum = {}
for fn, lvl in (("borodin-a1_lemmas.csv", "A1"), ("borodin-a2_lemmas.csv", "A2")):
    for r in rd(fn):
        if r.get("pos") == "NOUN" and r.get("lemma") and r.get("matched", "yes") == "yes":
            minimum.setdefault(r["lemma"], lvl)

nouns = [r for r in freq if r["pos"] == "NOUN"]
c = collections.OrderedDict(); c["raw_nouns_in_top12000"] = len(nouns)
excluded, kept = [], []
for r in nouns:
    l = r["lemma"]
    lp, mn = cefr.get((l, "NOUN"), ""), minimum.get(l, "")
    # final level = the LOWER (easier) of PULS level and Borodin lexical-minimum level; Borodin-only words are also rated
    lv = min([x for x in (lp, mn) if x], default="")
    row = {"lemma": l, "rank": r["rank"], "permille": r["permille"], "level": lv, "level_puls": lp, "minimum": mn}
    reason = None
    if not UA_LETTERS.match(l) or not (3 <= len(l) <= 14): reason = "bad_form(not lowercase single word / length)"
    elif l in UA_OFFENSIVE: reason = "offensive"
    elif l in dru: reason = "derussification_flagged(calque/surzhyk risk)"
    elif ABSTRACT_SUFFIX.search(l) and l not in ABSTRACT_OK and row["level"] not in ("A1", "A2"): reason = "abstract_suffix_heuristic(review)"  # A1/A2 are hand-curated for learners -> keep, only flag
    elif not row["level"]: reason = "unrated(no CEFR level)"
    if reason:
        row["reason"] = reason; excluded.append(row)
    else:
        row["tier"] = UA_TIER[row["level"]]; row["flags"] = " ".join(f for f in ("sensitive" if l in UA_SENSITIVE else "", "abstract?" if ABSTRACT_SUFFIX.search(l) and l not in ABSTRACT_OK else "") if f)
        kept.append(row)
# dedupe lemma (keep best rank)
seen = {}
for r in kept:
    if r["lemma"] not in seen or int(r["rank"]) < int(seen[r["lemma"]]["rank"]): seen[r["lemma"]] = r
dups = len(kept) - len(seen); kept = sorted(seen.values(), key=lambda r: int(r["rank"]))
c["removed_by_reason"] = dict(collections.Counter(r["reason"].split("(")[0] for r in excluded))
c["duplicates_removed"] = dups
c["after_filtering_rated_nouns"] = len(kept)
c["by_cefr_level"] = dict(sorted(collections.Counter(r["level"] for r in kept).items()))
c["by_tier"] = dict(collections.Counter(r["tier"] for r in kept))
c["sensitive_flagged_inside_packs"] = sum(1 for r in kept if "sensitive" in r["flags"])
c["abstract_flagged_inside_packs(A1/A2)"] = sum(1 for r in kept if "abstract?" in r["flags"])
c["by_tier_without_sensitive"] = dict(collections.Counter(r["tier"] for r in kept if "sensitive" not in r["flags"]))
c["with_borodin_minimum_flag"] = sum(1 for r in kept if r["minimum"])
c["level_lowered_by_borodin_minimum"] = sum(1 for r in kept if r["minimum"] and r["level_puls"] and r["minimum"] < r["level_puls"])
c["rated_only_thanks_to_borodin_minimum"] = sum(1 for r in kept if r["minimum"] and not r["level_puls"])
# unrated nouns -> suggestion for manual review only
med = {"A1": 1572, "A2": 3188, "B1": 3766, "B2": 5089, "C1": 7490}
unr = [r for r in excluded if r["reason"].startswith("unrated")]
for r in unr:
    lvl = min(med, key=lambda k: abs(med[k] - int(r["rank"]))); r["suggested_tier"] = UA_TIER[lvl]
c["unrated_nouns_for_review"] = len(unr)
c["unrated_suggested_tier_by_rank_proximity"] = dict(collections.Counter(r["suggested_tier"] for r in unr))
cols = ["lemma", "tier", "level", "level_puls", "minimum", "rank", "permille", "flags"]
wr("uk_nouns_all_tiers.csv", kept, cols)
for t in ("easy", "medium", "hard", "expert"):
    wr(f"uk_nouns_{t}.csv", [r for r in kept if r["tier"] == t], cols)
wr("uk_excluded_nouns.csv", [r for r in excluded if not r["reason"].startswith("unrated")], ["lemma", "rank", "level", "reason"])
wr("uk_unrated_nouns_for_review.csv", unr, ["lemma", "rank", "permille", "suggested_tier"])
stats["uk"] = c

# ---------------- ENGLISH ----------------
EN_TIER = {"A1": "easy", "A2": "medium"}
EN_OFFENSIVE = {"sex", "sexy"}
EN_SENSITIVE = {"war", "gun", "death", "drug", "alcohol", "beer", "wine", "cigarette", "kill", "weapon", "bomb", "blood", "cancer", "funeral", "knife"}
EN_ABSTRACT = re.compile(r"(tion|sion|ness|ity|ment|ship|ism|ance|ence|ure|age|hood|dom)$")
EN_ABSTRACT_OK = {"morning", "evening", "village", "message", "language", "garage", "orange", "passage", "teenager", "sausage", "bandage", "luggage", "cottage", "manager", "picture", "furniture", "adventure", "temperature", "apartment", "department", "restaurant", "instrument", "supermarket", "parent", "student", "present", "moment", "comment", "pavement", "document", "station", "bathroom", "ice cream", "dance", "stage", "image", "cage", "page", "stone", "pence", "fence", "science", "nature", "future", "culture", "creature", "mixture", "signature", "pressure", "measure", "treasure", "leisure", "capture"}
en = [r for r in rd("cefrj15.csv") if r["pos"] == "noun" and r["CEFR"] in EN_TIER]
e = collections.OrderedDict(); e["raw_A1_A2_nouns_in_CEFR-J_1.5"] = len(en)
ex, ke = [], []
for r in en:
    h = r["headword"].split("/")[0].strip()
    row = {"word": h.lower() if h[:1].islower() or h.isupper() is False else h, "level": r["CEFR"], "topic": r["CoreInventory 1"], "multiword": "yes" if " " in h else ""}
    reason = None
    if h[:1].isupper() or h.isupper(): reason = "proper/abbreviation/capitalised(days, months, CD, TV, Mr...)"
    elif "." in h or not re.match(r"^[a-z][a-z' -]*$", h): reason = "bad_form"
    elif h in EN_OFFENSIVE: reason = "offensive"
    elif r["CoreInventory 1"] in ("Colours", "Nationalities and countries", "Collocation", "Adjectives: personality, description, feelings") or h in ("smith",): reason = "topic_not_explainable(colours/nationalities/collocations)"
    elif EN_ABSTRACT.search(h) and h not in EN_ABSTRACT_OK and " " not in h: reason = "abstract_suffix_heuristic(review)"
    if reason: row["reason"] = reason; ex.append(row)
    else: row["tier"] = EN_TIER[r["CEFR"]]; row["flags"] = "sensitive" if h in EN_SENSITIVE else ""; ke.append(row)
s = {}
for r in ke: s.setdefault(r["word"], r)
e["duplicates_removed"] = len(ke) - len(s); ke = sorted(s.values(), key=lambda r: (r["level"], r["word"]))
e["removed_by_reason"] = dict(collections.Counter(r["reason"].split("(")[0] for r in ex))
e["after_filtering"] = len(ke)
e["by_level_tier"] = dict(collections.Counter((r["level"] + "->" + r["tier"]) for r in ke))
e["of_which_multiword"] = sum(1 for r in ke if r["multiword"])
e["sensitive_flagged_inside_packs"] = sum(1 for r in ke if r["flags"])
ecols = ["word", "tier", "level", "topic", "multiword", "flags"]
wr("en_nouns_all_tiers.csv", ke, ecols)
for t in ("easy", "medium"): wr(f"en_nouns_{t}.csv", [r for r in ke if r["tier"] == t], ecols)
wr("en_excluded_nouns.csv", ex, ["word", "level", "reason"])
stats["en"] = e
json.dump(stats, open(OUT / "stats.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(json.dumps(stats, ensure_ascii=False, indent=2))
