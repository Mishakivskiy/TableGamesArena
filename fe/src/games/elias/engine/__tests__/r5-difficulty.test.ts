import { describe, expect, it } from "vitest";
import { filterPackEntries } from "../filters";
import { ROUNDS } from "../rules";
import type { WordEntry } from "../types";
import { makePack, word } from "./helpers";

const r5 = ROUNDS.find((r) => r.kind === "TWENTY_TWO")!;

function r5Word(
  id: string,
  level: WordEntry["level"],
  extra: Partial<WordEntry> = {},
): WordEntry {
  return word(id, id, {
    cefr: level === "C1" ? "C1" : "",
    level,
    source:
      level === "C1" ? "C1" : level === "unrated" ? "unrated-picked" : undefined,
    ...extra,
  }) as WordEntry;
}

function packWith(counts: { c1: number; unrated: number; tech: number }) {
  const entries: WordEntry[] = [];
  for (let i = 0; i < counts.c1; i++) entries.push(r5Word(`c1:${i}`, "C1"));
  for (let i = 0; i < counts.unrated; i++) {
    entries.push(r5Word(`u:${i}`, "unrated"));
  }
  for (let i = 0; i < counts.tech; i++) {
    entries.push(r5Word(`t:${i}`, "tech", { category: "IT" }));
  }
  return makePack("elias-r5-very-hard", 5, entries);
}

describe("R5 difficulty by level", () => {
  it("easier keeps only C1", () => {
    const pack = packWith({ c1: 70, unrated: 40, tech: 80 });
    const { ids, usedShift } = filterPackEntries(pack, r5, {
      difficultyShift: -1,
      excludeFlags: [],
    });
    expect(usedShift).toBe(-1);
    expect(ids).toHaveLength(70);
    expect(ids.every((id) => id.startsWith("c1:"))).toBe(true);
  });

  it("normal keeps all levels", () => {
    const pack = packWith({ c1: 30, unrated: 30, tech: 30 });
    const { ids, usedShift, fellBack } = filterPackEntries(pack, r5, {
      difficultyShift: 0,
      excludeFlags: [],
    });
    expect(fellBack).toBe(false);
    expect(usedShift).toBe(0);
    expect(ids).toHaveLength(90);
  });

  it("harder prefers tech when there are enough", () => {
    const pack = packWith({ c1: 80, unrated: 80, tech: 70 });
    const { ids, usedShift } = filterPackEntries(pack, r5, {
      difficultyShift: 1,
      excludeFlags: [],
    });
    expect(usedShift).toBe(1);
    expect(ids).toHaveLength(70);
    expect(ids.every((id) => id.startsWith("t:"))).toBe(true);
  });

  it("harder widens to tech+unrated when tech alone is thin", () => {
    const pack = packWith({ c1: 80, unrated: 40, tech: 30 });
    const { ids, usedShift } = filterPackEntries(pack, r5, {
      difficultyShift: 1,
      excludeFlags: [],
    });
    expect(usedShift).toBe(1);
    expect(ids).toHaveLength(70);
    expect(ids.every((id) => id.startsWith("t:") || id.startsWith("u:"))).toBe(
      true,
    );
  });

  it("harder falls back to all when tech+unrated is thin", () => {
    const pack = packWith({ c1: 50, unrated: 20, tech: 20 });
    const { ids, usedShift } = filterPackEntries(pack, r5, {
      difficultyShift: 1,
      excludeFlags: [],
    });
    // tech+unrated = 40 < 60 → return all (90); no shift fallback needed
    expect(usedShift).toBe(1);
    expect(ids).toHaveLength(90);
  });

  it("legacy source/cefr map to C1 when level is missing", () => {
    const pack = makePack("elias-r5-very-hard", 5, [
      word("legacy-c1", "a", { cefr: "C1", source: "C1" }),
      word("legacy-u", "b", { cefr: "", source: "unrated-picked" }),
      ...Array.from({ length: 60 }, (_, i) =>
        r5Word(`t:${i}`, "tech"),
      ),
    ]);
    const { ids } = filterPackEntries(pack, r5, {
      difficultyShift: -1,
      excludeFlags: [],
    });
    expect(ids).toEqual(["legacy-c1"]);
  });
});
