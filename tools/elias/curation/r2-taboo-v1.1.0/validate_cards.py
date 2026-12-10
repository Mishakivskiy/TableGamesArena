#!/usr/bin/env python3
"""Validate generated Taboo cards (curation/r2-taboo-v1.1.0/cards_*.txt).
Checks: target in targets_new.txt; exactly 4 forbidden; unique forbidden within card; lowercase; Cyrillic only;
no multiword; same-root heuristic (common prefix >= 4 letters, or shorter target fully a prefix, or known
alternation stems) ; card not duplicated."""
import re, sys, glob, pathlib
HERE = pathlib.Path(__file__).resolve().parent
targets = [l.strip() for l in open(HERE/'targets_new.txt', encoding='utf-8') if l.strip() and not l.startswith('#')]
tset = set(targets)
def norm(s): return s.lower().replace('’', '').replace("'", '').replace('ʼ', '')
# alternation pairs (phonetic stem changes) — checked as stem-prefix equality after mapping
ALT = [('і','о'), ('і','е'), ('о','і'), ('е','і')]
def root_flag(t, f):
    a, b = norm(t), norm(f)
    n = 0
    for x, y in zip(a, b):
        if x != y: break
        n += 1
    if n >= 4: return f'prefix{n}'
    if len(a) >= 3 and b.startswith(a): return 'target-prefix'
    if len(a) < 3 and (b.startswith(a) ): return 'short-target-prefix'
    # alternation: compare with vowel swaps in first 4 chars
    for x, y in ALT:
        if len(a) >= 4 and len(b) >= 4 and a[:4].replace(x, y) == b[:4] and a[:4] != b[:4]:
            return 'alternation'
    return None
cards = {}
problems = []
files = sorted(glob.glob(str(HERE/'cards_*.txt')))
for fn in files:
    for ln, line in enumerate(open(fn, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'): continue
        if ':' not in line: problems.append(f'{pathlib.Path(fn).name}:{ln} no colon'); continue
        t, rest = line.split(':', 1); t = t.strip()
        forb = [x.strip() for x in rest.split(',') if x.strip()]
        if t in cards: problems.append(f'duplicate card {t}')
        cards[t] = forb
        if t not in tset: problems.append(f'target not in targets_new: {t}')
        if len(forb) != 4: problems.append(f'{t}: {len(forb)} forbidden')
        if len(set(norm(x) for x in forb)) != len(forb): problems.append(f'{t}: duplicate forbidden {forb}')
        for x in forb:
            if x != x.lower(): problems.append(f'{t}: uppercase {x}')
            if not re.fullmatch(r'[а-яіїєґ’\-]+', x): problems.append(f'{t}: non-cyrillic/multiword {x}')
            if norm(x) == norm(t): problems.append(f'{t}: forbidden equals target')
            r = root_flag(t, x)
            if r: problems.append(f'{t}: SAME-ROOT? {x} ({r})')
missing = [t for t in targets if t not in cards]
print(f'cards written: {len(cards)} / targets {len(targets)}; missing {len(missing)}')
for p in problems: print('  ', p)
if missing and '-m' in sys.argv: print('missing:', ' '.join(missing))
