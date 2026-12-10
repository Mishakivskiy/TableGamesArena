import type {
  DifficultyShift,
  Entry,
  Pack,
  PersonEntry,
  RoundRules,
  Settings,
  WordEntry,
} from "./types";

function isPerson(e: Entry): e is PersonEntry {
  return "name_uk" in e && "first_uk" in e;
}

function isWord(e: Entry): e is WordEntry {
  return "text" in e;
}

function hasExcludedFlag(flags: string[] | undefined, exclude: string[]): boolean {
  if (!flags?.length) return false;
  return flags.some((f) => exclude.includes(f));
}

/** Apply excludeFlags + difficulty shift. Falls back one step easier if < 60 left. */
export function filterPackEntries(
  pack: Pack,
  rules: RoundRules,
  settings: Pick<Settings, "difficultyShift" | "excludeFlags">,
): { ids: string[]; usedShift: DifficultyShift; fellBack: boolean } {
  const exclude = settings.excludeFlags;
  const base = pack.entries.filter((e) => {
    const flags = isPerson(e) ? e.flags : isWord(e) ? e.flags : [];
    return !hasExcludedFlag(flags, exclude);
  });

  let shift = settings.difficultyShift;
  let filtered = applyShift(base, rules, shift);
  let fellBack = false;

  while (filtered.length < 60 && shift > -1) {
    shift = (shift - 1) as DifficultyShift;
    filtered = applyShift(base, rules, shift);
    fellBack = true;
  }

  return {
    ids: filtered.map((e) => e.id),
    usedShift: shift,
    fellBack,
  };
}

function applyShift(
  entries: Entry[],
  rules: RoundRules,
  shift: DifficultyShift,
): Entry[] {
  switch (rules.kind) {
    case "HARD":
      return filterHard(entries, shift);
    case "TABOO":
      return filterByRankHalf(entries, shift);
    case "PEOPLE":
      return filterPeople(entries, shift);
    case "DRAWING":
    case "TURKISH":
      return entries;
    case "TWENTY_TWO":
      return filterTwentyTwo(entries, shift);
    case "ENGLISH":
      return filterEnglish(entries, shift);
    default:
      return entries;
  }
}

function filterHard(entries: Entry[], shift: DifficultyShift): Entry[] {
  const words = entries.filter(isWord);
  if (shift === -1) return words.filter((w) => w.cefr === "B1");
  const b2 = words.filter((w) => w.cefr === "B2");
  if (shift === 0) return b2;
  const ranks = b2.map((w) => w.rank ?? 0).sort((a, b) => a - b);
  const median = ranks[Math.floor(ranks.length / 2)] ?? 0;
  return b2.filter((w) => (w.rank ?? 0) >= median);
}

function filterByRankHalf(entries: Entry[], shift: DifficultyShift): Entry[] {
  if (shift === 0) return entries;
  const withRank = entries
    .filter(isWord)
    .slice()
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  const mid = Math.floor(withRank.length / 2);
  if (shift === -1) return withRank.slice(0, Math.max(mid, 1));
  return withRank.slice(mid);
}

function filterPeople(entries: Entry[], shift: DifficultyShift): Entry[] {
  const people = entries.filter(isPerson);
  if (shift === 0) return people;
  const sorted = people.slice().sort((a, b) => b.sitelinks - a.sitelinks);
  const mid = Math.floor(sorted.length / 2);
  if (shift === -1) return sorted.slice(0, Math.max(mid, 1));
  return sorted.slice(mid);
}

/** Resolve R5 difficulty bucket from `level`, with legacy source/cefr fallback. */
function r5Level(w: WordEntry): "C1" | "unrated" | "tech" | null {
  if (w.level === "C1" || w.level === "unrated" || w.level === "tech") {
    return w.level;
  }
  if (w.source === "C1" || w.cefr === "C1") return "C1";
  if (w.source === "unrated-picked") return "unrated";
  return null;
}

function filterTwentyTwo(entries: Entry[], shift: DifficultyShift): Entry[] {
  const words = entries.filter(isWord);
  if (shift === -1) {
    return words.filter((w) => r5Level(w) === "C1");
  }
  if (shift === 0) return words;

  // Harder: prefer tech, then tech+unrated, else all (incl. C1).
  const tech = words.filter((w) => r5Level(w) === "tech");
  if (tech.length >= 60) return tech;
  const harder = words.filter((w) => {
    const lvl = r5Level(w);
    return lvl === "tech" || lvl === "unrated";
  });
  if (harder.length >= 60) return harder;
  return words;
}

function isSingleTokenEnglish(w: WordEntry): boolean {
  // Drop space-separated compounds even if the multiword flag is missing.
  return !/\s/.test(w.text.trim());
}

function filterEnglish(entries: Entry[], shift: DifficultyShift): Entry[] {
  const words = entries.filter(isWord).filter(isSingleTokenEnglish);
  if (shift === -1) return words.filter((w) => w.cefr === "A1");
  if (shift === 1) return words.filter((w) => w.cefr === "A2");
  return words.filter((w) => w.cefr === "A1" || w.cefr === "A2");
}
