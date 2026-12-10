#!/usr/bin/env python3
"""After build_round_packs.py: (1) write versioned copies + manifest.json to data/packs-public/ (what goes to fe/public/games/elias/packs/),
(2) compute counts and fill {{PLACEHOLDERS}} in the .md files."""
import json, gzip, hashlib, pathlib, statistics, re, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent; P = ROOT / "data" / "packs"; PUB = ROOT / "data" / "packs-public"
if PUB.exists(): shutil.rmtree(PUB)
PUB.mkdir()
ids = ["elias-r1-hard", "elias-r2-taboo", "elias-r3-people", "elias-r4-drawing", "elias-r5-very-hard", "elias-r6-english", "elias-r7-turkish"]
packs = {i: json.load(open(P / f"{i}.json", encoding="utf-8")) for i in ids if (P / f"{i}.json").exists()}
man, tot, totgz, V = [], 0, 0, {}
fmt = lambda b: f"{b/1024:.0f} kB"
for i, d in packs.items():
    raw = open(P / f"{i}.json", "rb").read(); fn = f"{i}.v{d['version']}.json"; (PUB / fn).write_bytes(raw)
    gz = len(gzip.compress(raw, 6)); tot += len(raw); totgz += gz
    man.append({"id": i, "version": d["version"], "file": fn, "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw), "gzipBytes": gz, "entries": len(d["entries"])})
    V[f"SZ_R{d['round']}"] = f"{fmt(len(raw))} (≈ {fmt(gz)} gzip)"
json.dump({"generatedAt": "2026-12-07", "packs": man}, open(PUB / "manifest.json", "w"), indent=1)
E_ = lambda i: packs[i]["entries"]
V["SZ_TOTAL"] = fmt(tot); V["SZ_GZ"] = fmt(totgz)
r1 = E_("elias-r1-hard"); b2 = [e for e in r1 if e["cefr"] == "B2"]; b1 = [e for e in r1 if e["cefr"] == "B1"]
med = statistics.median(e["rank"] for e in b2)
V.update(R1_TOTAL=len(r1), R1_B2=len(b2), R1_B1=len(b1), R1_B2_HARDER=sum(1 for e in b2 if e["rank"] >= med))
r2 = E_("elias-r2-taboo"); m2 = statistics.median(e["rank"] for e in r2)
V.update(R2_TOTAL=len(r2), R2_EASIER=sum(1 for e in r2 if e["rank"] <= m2), R2_HARDER=sum(1 for e in r2 if e["rank"] > m2))
r4 = E_("elias-r4-drawing"); V["R4_TOTAL"] = len(r4)
r5 = E_("elias-r5-very-hard"); c1 = [e for e in r5 if e.get("source") == "C1"]
# v1.1.0: tech entries outside the uavocab top-12 000 carry the sentinel rank 12 001 (counted as rare, as in the engine).
# The median stays the median of the v1.0.0 entries (C1 + unrated-picked), so the "harder" half of the old pack is unchanged.
m5 = statistics.median(e["rank"] for e in r5 if e.get("level") != "tech")
R5K = lambda e: e.get("rank", 0)   # same convention as the engine (missing rank -> 0)
V.update(R5_TOTAL=len(r5), R5_C1=len(c1), R5_PICK=len(r5) - len(c1), R5_HARDER=sum(1 for e in r5 if R5K(e) >= m5), R5_TECH=sum(1 for e in r5 if e.get("level") == "tech"),
            R5_UNRATED=sum(1 for e in r5 if e.get("source") == "unrated-picked"))
r6 = E_("elias-r6-english"); V.update(R6_TOTAL=len(r6), R6_A1=sum(1 for e in r6 if e["cefr"] == "A1"), R6_A2=sum(1 for e in r6 if e["cefr"] == "A2"), R6_CLEAN=sum(1 for e in r6 if not e["flags"]))
if "elias-r3-people" in packs:
    r3 = E_("elias-r3-people"); cl = [e for e in r3 if not set(e["flags"]) & {"controversial", "ru-state", "sensitive"}]
    m3 = statistics.median(e["sitelinks"] for e in cl)
    V.update(R3_TOTAL=len(r3), R3_CLEAN=len(cl), R3_UA=sum(1 for e in r3 if e["scope"] == "ua"), R3_WORLD=sum(1 for e in r3 if e["scope"] == "world"),
             R3_EASIER=sum(1 for e in cl if e["sitelinks"] >= m3), R3_HARDER=sum(1 for e in cl if e["sitelinks"] < m3))
    st = json.load(open(ROOT / "data" / "people_stats.json")); V["SL_MIN"] = f"{st['thresholds']['world']} (world) / {st['thresholds']['ua']} (Ukrainian scope)"
    V["UA_CAND"] = "1 047"
json.dump(V, open(ROOT / "data" / "placeholders.json", "w"), ensure_ascii=False, indent=1)
for f in ROOT.glob("*.md"):
    t = f.read_text(encoding="utf-8"); n = re.sub(r"\{\{(\w+)\}\}", lambda m: str(V.get(m.group(1), m.group(0))), t)
    if n != t: f.write_text(n, encoding="utf-8")
    left = re.findall(r"\{\{\w+\}\}", n)
    if left: print(f.name, "unfilled:", sorted(set(left)))
print(json.dumps(V, ensure_ascii=False, indent=1))
