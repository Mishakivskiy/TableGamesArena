#!/usr/bin/env python3
"""Hand-picked EXAMPLE packs (membership/tier looked up from data/*.csv). Run after build_packs.py."""
import csv, json, pathlib
D = pathlib.Path(__file__).resolve().parent.parent / "data"
en = {r["word"]: r for r in csv.DictReader(open(D / "en_nouns_all_tiers.csv"))}
uk = {r["lemma"]: r for r in csv.DictReader(open(D / "uk_nouns_all_tiers.csv"))}
EN_A1 = "apple banana bread cheese egg milk chicken rice potato tomato table chair bed door window book pen bag bus car train bike boat dog cat horse bird fish lion tree flower sun moon star house school hospital shop bank hotel garden kitchen shirt shoe hat watch phone computer clock key".split()
EN_A2 = "wallet balcony sausage globe fence stair racket handbag gallery playground suitcase blanket envelope elevator castle scissors soap toothbrush scarf glove".split()
UK = "стіл стілець ліжко двері вікно книга ручка сумка автобус машина собака кішка риба дерево квітка сонце місяць зірка будинок школа лікарня магазин сад кухня сорочка взуття капелюх годинник телефон яблуко хліб сир молоко яйце лікар сніданок ковдра фонтан ліхтар черепаха візок мішок пішохід робот скарб корона рукопис труба катер привид стріла повінь ґрунт епоха хабар локомотив маєток друкарня полк ядро коваль шляхта поміщик диспетчер".split()
packs = []
for pid, tier, ws in (("en-easy-sample", "easy", EN_A1), ("en-medium-sample", "medium", EN_A2)):
    packs.append({"id": pid, "lang": "en", "tier": tier, "words": [{"id": "en:" + w, "text": w, "cefr": en[w]["level"]} for w in ws if w in en and en[w]["tier"] == tier]})
for t in ("easy", "medium", "hard", "expert"):
    packs.append({"id": f"uk-{t}-sample", "lang": "uk", "tier": t, "words": [{"id": "uk:" + w, "text": w, "cefr": uk[w]["level"]} for w in UK if w in uk and uk[w]["tier"] == t]})
json.dump({"_note": "EXAMPLE DATA ONLY. UK levels: PULS validated CEFR (CC BY-NC-SA 4.0) + Borodin lexical minimum (CC-BY-4.0). EN levels: CEFR-J Wordlist 1.5 (cite Tono, TUFS).", "packs": packs}, open(D / "sample_packs.json", "w"), ensure_ascii=False, indent=1)
print([(p["id"], len(p["words"])) for p in packs])
