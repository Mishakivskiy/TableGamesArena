import csv,json,re,sys,glob,pathlib
R=pathlib.Path('/workspace/elias-docs')
used={}
for n in ['r1-hard','r2-taboo','r3-people','r4-drawing','r5-very-hard','r6-english','r7-turkish']:
    d=json.load(open(R/f'data/packs/elias-{n}.json'))
    for e in d['entries']:
        for t in [e.get('text'), e.get('name_uk'), e.get('uk')]:
            if t: used.setdefault(t.lower(),set()).add(n)
src={}
for f,tag in [('uk_nouns_all_tiers.csv','all'),('uk_unrated_nouns_for_review.csv','unrated'),('uk_excluded_nouns.csv','excluded')]:
    for r in csv.DictReader(open(R/'data'/f)):
        src.setdefault(r['lemma'],[]).append(tag)
picks=[]
for f in sorted(glob.glob(str(R/'curation/r2-taboo-v1.1.0/pick_*.txt'))):
    for l in open(f):
        l=l.strip()
        if l and not l.startswith('#'): picks.append((l,pathlib.Path(f).name))
seen={}
bad=[]
for w,f in picks:
    if w in seen: bad.append(f'dup {w} ({seen[w]}, {f})')
    seen[w]=f
    if w.lower() in used: bad.append(f'overlap {w} -> {used[w.lower()]}')
    if w not in src: bad.append(f'not in sources {w}')
print('picks',len(picks),'unique',len(seen))
print('\n'.join(bad))
