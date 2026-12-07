#!/usr/bin/env python3
"""CSV (data/*.csv) -> runtime WordPack JSON (data/packs/*.json), shape of WordPack in 03_GAME_ENTITIES.md. Run after build_packs.py."""
import csv, json, pathlib, hashlib
D = pathlib.Path(__file__).resolve().parent.parent / "data"; (D / "packs").mkdir(exist_ok=True)
VERSION = "1.0.0"
def words(path, key, lang):
    out = []
    for r in csv.DictReader(open(D / path, encoding="utf-8")):
        fl = [f for f in r["flags"].split() if f] + (["multiword"] if r.get("multiword") == "yes" else [])
        w = {"id": f"{lang}:{r[key]}", "text": r[key], "lang": lang, "pos": "noun", "cefr": r["level"], "tier": r["tier"], "flags": fl}
        if r.get("rank"): w["rank"] = int(r["rank"])
        if r.get("topic"): w["topic"] = r["topic"]
        out.append(w)
    return out
meta = {
 "uk": dict(id="uk-nouns", cefrRange=["A1", "C1"], tierMap={"easy": ["A1", "A2"], "medium": ["B1"], "hard": ["B2"], "expert": ["C1"]},
   license="CC BY-NC-SA 4.0 (PULS CEFR levels, used with the authors' permission via uavocab.org); CC BY 4.0 (uavocab frequency list, Borodin & Turkevych minimum)",
   attribution=["PULS CEFR profile of Ukrainian vocabulary (Synchak et al., 2025), CC BY-NC-SA 4.0", "uavocab.org Ukrainian Frequency v0.2.0 (Lawrence, 2026), CC BY 4.0, derived from UberText 2.0 (Chaplynskyi, 2023)", "Borodin & Turkevych A1/A2 lexical minimum, CC BY 4.0 (as published on uavocab.org)"]),
 "en": dict(id="en-nouns", cefrRange=["A1", "A2"], tierMap={"easy": ["A1"], "medium": ["A2"]},
   license="CEFR-J Wordlist: free for research and commercial use with citation",
   attribution=["The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html"]),
}
for lang, (path, key) in {"uk": ("uk_nouns_all_tiers.csv", "lemma"), "en": ("en_nouns_all_tiers.csv", "word")}.items():
    ws = words(path, key, lang)
    pack = {"id": meta[lang]["id"], "version": VERSION, "lang": lang, "pos": "noun", "source": "builtin", **{k: v for k, v in meta[lang].items() if k != "id"}, "words": ws}
    p = D / "packs" / f"{lang}-nouns.v{VERSION}.json"; json.dump(pack, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(p.name, len(ws), "words", p.stat().st_size, "bytes", hashlib.sha256(p.read_bytes()).hexdigest()[:12])
