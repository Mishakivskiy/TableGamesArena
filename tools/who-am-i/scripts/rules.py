"""Shared selection rules for the «Хто я?» packs (Russians / Belarus regime / grim figures / productions filter, pack routing)."""
import re, json, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / "data-src"
RU = {"Q159", "Q2184", "Q34266", "Q1747", "Q3304082"}      # Russia, RSFSR, Russian Empire, Tsardom, Russian Republic
BY = {"Q184"}                                             # Belarus
SU = {"Q15180"}                                           # Soviet Union
UA = {"Q212", "Q133356", "Q2184000"}                      # Ukraine, Ukrainian SSR
LANG_RU, LANG_UK = "Q7737", "Q8798"
OCC_BLOCK = re.compile(r"religious leader|prophet|saint|apostle|pope|theologian|mystic|bishop|monk|missionary|spiritual|nun|pornographic|porn star|serial killer|dictator|terroris|war criminal|mass murderer|genocid|drug lord|cult leader|pedophil|secret police|kleptocrat", re.I)
SOVIET_OK = {"Golda Meir", "Arvo Pärt", "Sergey Brin", "Isadora Duncan"}
# people blocked by name (EN label): dictators, genocide / war criminals, terrorists, abusers and scandal figures, pro-Russian celebrities.
BLOCK_EN = set("""Adolf Hitler|Joseph Stalin|Benito Mussolini|Heinrich Himmler|Joseph Goebbels|Hermann Göring|Hermann Goering|Pol Pot|Mao Zedong|Kim Jong-un|Kim Il-sung|Kim Jong-il|Saddam Hussein|Osama bin Laden|Idi Amin|Muammar Gaddafi|Bashar al-Assad|Vladimir Putin|Vladimir Lenin|Leon Trotsky|Felix Dzerzhinsky|Lavrentiy Beria|Josef Mengele|Adolf Eichmann|Ted Bundy|Charles Manson|Jeffrey Dahmer|Jeffrey Epstein|Harvey Weinstein|Bill Cosby|Slobodan Milošević|Francisco Franco|Augusto Pinochet|Fidel Castro|Che Guevara|Ruhollah Khomeini|Ali Khamenei|Alexander Lukashenko|Alexander Lukashenka|Viktor Yanukovych|Viktor Medvedchuk|Mykola Azarov|Robert Mugabe|Nicolae Ceaușescu|Kevin Spacey|R. Kelly|Sean Combs|Roman Polanski|Woody Allen|Michael Jackson|Chris Brown|Marilyn Manson|Johnny Depp|Amber Heard|Andrew Tate|Hugh Hefner|Pablo Escobar|Al Capone|Joaquín Guzmán|Stepan Bandera|Roman Shukhevych|Heorhiy Gongadze|Kanye West|Ghislaine Maxwell|Elizabeth Holmes|Bernie Madoff|Anders Behring Breivik|Nicolás Maduro|Hugo Chávez|Benjamin Netanyahu|Mahmoud Ahmadinejad|Yasser Arafat|Raúl Castro|Josip Broz Tito|Deng Xiaoping|Ho Chi Minh|Mohammad Reza Pahlavi|Malcolm X|Charlie Kirk|Chiang Kai-shek|Jesus|Muhammad|Gautama Buddha|Paul the Apostle|Saint Peter|Saul|David|Mary Magdalene|Ali ibn Abi Talib|Qin Shi Huang|Saladin|Suleiman the Magnificent|Oscar Pistorius|Jack the Ripper|George Floyd|Timothy McVeigh|Ramzan Kadyrov|Jair Bolsonaro|Rodrigo Duterte|Kim Kardashian|Lenin|Dmitry Medvedev|Sergei Lavrov|Andriy Danylko|Ani Lorak|Potap|Nastya Kamenskykh|Taisia Povaliy|Olga Buzova|Oleg Vynnyk|Olya Polyakova|Oksana Pushkina|Ivan Okhlobystin|Gérard Depardieu|Steven Seagal|Mel Gibson|Bohdan Khmelnytsky|Alexander Dugin|Leni Riefenstahl|Charles Lindbergh|Christopher Columbus|Cecil Rhodes|Leopold II of Belgium|Genghis Khan|Attila|Vlad the Impaler|Ivan the Terrible|Caligula|Nero|Tamerlane|Rasputin|Joseph McCarthy|Eva Braun|Elon Musk|Donald Trump|Trump""".split("|"))
BLOCK_EN -= {"Elon Musk", "Donald Trump", "Trump", "Kim Kardashian", "Bohdan Khmelnytsky", "Genghis Khan", "Christopher Columbus", "Nero", "Attila", "Vlad the Impaler", "Fidel Castro"}  # widely known; kept unless a rule hits (see borderline report)
def has(d, prop): return set(d["c"].get(prop, []))
def russian_item(d, work=True):
    """Russian/Belarus link we do not want. work=True: films/series/games/songs/brands (origin country or language); work=False: places, clubs, things (a Ukrainian link wins)."""
    link = has(d, "P27") | has(d, "P495") | has(d, "P17"); langs = has(d, "P364")
    if link & (RU | BY) and (work or not link & UA): return "ru/by link"
    if work:
        if langs == {LANG_RU}: return "russian-language only"
        if has(d, "P495") & SU and not (has(d, "P495") & UA) and LANG_UK not in langs: return "soviet origin"
    return None
def person_reason(d, lab):
    link = has(d, "P27")
    if link & (RU | BY): return "citizenship RU/BY"
    if link == SU: return "soviet-only citizenship"
    if (link & SU) and not (link & UA) and d["en"] not in SOVIET_OK: return "soviet citizenship"
    occ = " ".join(lab.get(o, "") for o in has(d, "P106"))
    if OCC_BLOCK.search(occ): return "grim occupation: " + OCC_BLOCK.search(occ).group(0)
    if d["en"] in BLOCK_EN: return "blocklist"
    return None
def clean_name(s):
    s = re.sub(r"\s*\([^)]*\)\s*$", "", s or "").strip()
    return s
CYR = re.compile(r"[А-Яа-яІіЇїЄєҐґ]")
