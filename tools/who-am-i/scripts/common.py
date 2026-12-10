import json, glob, pathlib, collections, re, math, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from rules import *
ROOT = pathlib.Path(__file__).resolve().parent.parent; D = ROOT / "data-src"
def load():
    det = json.load(open(D/"details.json")) if (D/"details.json").exists() else {}
    for f in glob.glob(str(D/"details_s*.json")): det.update(json.load(open(f)))
    lab = json.load(open(D/"classlabels.json")) if (D/"classlabels.json").exists() else {}
    tags = collections.defaultdict(set); pgroup = {}; sl0 = {}
    for f in glob.glob(str(D/"cand_*.json")):
        stem = pathlib.Path(f).stem[5:]; d = json.load(open(f))
        for k, v in d.items():
            if not k.startswith("Q"): continue
            if stem == "people": tags[k].add("people"); pgroup[k] = v[1]; sl0[k] = v[0]
            elif stem == "vital": tags[k].add("v:" + v[0])
            elif stem == "seeds": tags[k].add("s:" + v)
            else: tags[k].add(stem); sl0.setdefault(k, v)
    return det, lab, tags, pgroup
PACKS = {  # id: (UA name, target size)
 "people-world": ("Знаменитості світу", 650), "people-ua": ("Українські зірки", 300), "musicians": ("Співаки та гурти", 450), "athletes": ("Спортсмени", 280),
 "films": ("Фільми", 650), "series": ("Серіали", 330), "cartoons": ("Мультфільми та мультгерої", 380), "characters": ("Вигадані персонажі", 350),
 "games": ("Відеоігри", 260), "songs": ("Пісні", 250), "brands": ("Бренди", 300), "clubs": ("Спортивні клуби", 120), "places": ("Місця та країни", 500),
 "food": ("Їжа та напої", 260), "animals": ("Тварини", 320), "objects": ("Речі та предмети", 330), "professions": ("Професії", 130), "memes": ("Меми", 110), "sports": ("Види спорту", 70)}
