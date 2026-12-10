"""Routing of Wikidata items into packs (used by select_candidates.py and build_packs.py)."""
from common import *
ANIM = re.compile(r"animat|cartoon|anime|manga|claymation|stop motion|stop-motion", re.I)
PORN = re.compile(r"pornograph|porn film|erotic film|hentai|adult film|sex film", re.I)
SINGER_OCC = {"Q177220", "Q2252262", "Q130857", "Q639669", "Q753110", "Q855091", "Q488205x"}
ATH_LABEL = [("Q937857", "Футболісти"), ("Q3665646", "Баскетболісти"), ("Q10833314", "Тенісисти"), ("Q10841764", "Пілоти Формули 1"), ("Q11338576", "Боксери"), ("Q10873124", "Шахісти"), ("Q10871364", "Бейсболісти"), ("Q2309784", "Атлети"), ("Q2066131", "Атлети")]
GROUP_UK = {"actor": "Актори", "politician": "Політики та лідери", "scientist": "Науковці", "writer": "Письменники", "artist": "Художники", "director": "Режисери", "internet": "Інтернет-зірки",
            "model": "Моделі", "entrepreneur": "Бізнес", "philosopher": "Філософи", "military": "Полководці", "monarch": "Монархи", "presenter": "Ведучі", "comedian": "Комедіанти",
            "astronaut": "Космос", "explorer": "Мандрівники", "inventor": "Винахідники", "poet": "Поети", "musician": "Композитори", "athlete": "Спортсмени", "ua": "Українці", "people4": "Історичні постаті"}
def year(d, p):
    v = d["c"].get(p, [])
    for x in v:
        if re.fullmatch(r"-?\d{3,4}", x): return int(x)
    return None
def route(q, d, tags, pgroup, lab):
    """-> (pack, subcategory) or (None, reason)"""
    P31 = has(d, "P31"); l31 = " ".join(lab.get(x, "") for x in P31); l136 = " ".join(lab.get(x, "") for x in has(d, "P136"))
    if "Q5" in P31:
        if not (tags[q] & {"people", "v:people4", "s:people-ua"}): return None, "human not in people sets"
        SEED_UA = "s:people-ua" in tags[q]
        r = person_reason(d, lab) if not SEED_UA else (("blocklist" if d["en"] in BLOCK_EN else None) or (("grim occupation" if OCC_BLOCK.search(" ".join(lab.get(o, "") for o in has(d, "P106"))) else None)) or ("citizenship RU/BY" if has(d, "P27") & {"Q159", "Q184"} and not has(d, "P27") & UA else None))
        if r: return None, r
        if SEED_UA: return "people-ua", "Українці"
        grp = pgroup.get(q) or "people4"
        if has(d, "P27") & UA or "ua" == grp: return "people-ua", GROUP_UK.get(grp if grp != "ua" else "ua", "Українці") if grp not in ("people4",) else "Українці"
        by = year(d, "P569")
        if grp == "athlete" or ("v:people4" in tags[q] and False):
            for o, n in ATH_LABEL:
                if o in has(d, "P106"): return "athletes", n
            return "athletes", "Спортсмени"
        singer = bool(has(d, "P106") & SINGER_OCC); actor = bool(has(d, "P106") & {"Q33999", "Q10800557", "Q10798782"})
        if (by or 0) >= 1925 and ((grp == "musician" and not has(d, "P106") & {"Q36834"}) or (singer and not actor)): return "musicians", "Співаки та музиканти"
        return "people-world", GROUP_UK.get(grp, "Знаменитості")
    T0 = tags[q]; WORK = bool(T0 & {"films", "series", "animfilms", "animseries", "characters", "games", "songs", "brands", "bands", "s:films", "s:brands", "s:cartoons", "s:songs", "s:games", "s:bands"})
    r = russian_item(d, work=WORK)
    if r: return None, r
    if PORN.search(l31 + " " + l136): return None, "adult content"
    anim = bool(ANIM.search(l31 + " " + l136))
    T = tags[q]
    if "bands" in T or "s:bands" in T: return "musicians", "Гурти"
    if T & {"animfilms", "animseries", "s:cartoons"}: return "cartoons", "Мультфільми та серіали"
    if "characters" in T:
        return ("cartoons", "Мультгерої") if anim or "animated" in l31 else ("characters", "Персонажі")
    if "films" in T or "s:films" in T: return ("cartoons", "Мультфільми та серіали") if anim else ("films", "Фільми")
    if "series" in T: return ("cartoons", "Мультфільми та серіали") if anim else ("series", "Серіали")
    if T & {"games", "s:games"}: return "games", "Відеоігри"
    if T & {"songs", "s:songs"}: return "songs", "Пісні"
    if T & {"brands", "s:brands"}: return "brands", "Бренди"
    if "clubs" in T: return "clubs", "Клуби"
    if T & {"memes", "s:memes"}: return "memes", "Меми"
    if T & {"v:animals", "s:animals"}: return "animals", "Тварини"
    if T & {"v:food", "food", "s:food"}: return "food", "Їжа та напої"
    if T & {"professions", "s:professions"}: return "professions", "Професії"
    if T & {"v:sports"}: return "sports", "Види спорту"
    if T & {"v:places", "places", "s:places"}:
        sub = "Країни" if "Q6256" in P31 else ("Міста" if "city" in l31 or "Q515" in P31 else "Місця")
        return "places", sub
    if T & {"v:objects", "objects", "s:objects"}: return "objects", "Речі"
    return None, "no route"
