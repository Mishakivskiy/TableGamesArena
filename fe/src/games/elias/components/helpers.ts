import type {
  CardOutcome,
  Command,
  Entry,
  PersonEntry,
  RoundKind,
  RoundRules,
  TabooEntry,
} from "../engine";

/** Sends an engine command. Callers pass `performance.now()` for time-bound commands. */
export type EliasDispatch = (cmd: Command) => void;

/** Pack the engine draws sudden-death words from (see engine/reducer.ts). */
export const SUDDEN_PACK_ID = "elias-r5-very-hard";

/** Sudden death always plays the Round 5 ("22 seconds") mechanic. */
export const SUDDEN_WORD_SECONDS = 22;

export const ROUND_I18N_KEY: Record<RoundKind, string> = {
  HARD: "hard",
  TABOO: "taboo",
  PEOPLE: "people",
  DRAWING: "drawing",
  TWENTY_TWO: "twentyTwo",
  ENGLISH: "english",
  TURKISH: "turkish",
};

export function roundI18nPrefix(kind: RoundKind): string {
  return `elias.rounds.${ROUND_I18N_KEY[kind]}`;
}

export function isTabooEntry(entry: Entry): entry is TabooEntry {
  return "forbidden" in entry;
}

export function isPersonEntry(entry: Entry): entry is PersonEntry {
  return "first_uk" in entry;
}

/** One-line label of any card (used in review lists). */
export function entryLabel(entry: Entry | null | undefined): string {
  if (!entry) return "…";
  if (isPersonEntry(entry)) {
    return `${entry.first_uk} ${entry.last_uk}`.trim() || entry.name_uk;
  }
  if ("uk" in entry && entry.uk) {
    return `${entry.text} — ${entry.uk}`;
  }
  return entry.text;
}

export function formatSigned(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `\u2212${Math.abs(n)}`;
  return "0";
}

export function teamClass(teamIndex: 0 | 1): string {
  return teamIndex === 0 ? "elias-team-0" : "elias-team-1";
}

/**
 * Outcomes a reviewer may cycle through for a given round.
 * Derived from the round rules so new rounds need no UI changes.
 */
export function reviewableOutcomes(round: RoundRules): CardOutcome[] {
  if (round.mode === "WORD_TIMER") return ["GUESSED", "NOT_GUESSED"];
  const out: CardOutcome[] = ["GUESSED"];
  if (round.canSkip) out.push("SKIPPED");
  if (round.special === "TABOO_FORBIDDEN") out.push("FORBIDDEN");
  return out;
}

export function nextOutcome(
  current: CardOutcome,
  allowed: CardOutcome[],
): CardOutcome {
  const idx = allowed.indexOf(current);
  if (idx === -1) return allowed[0] ?? current;
  return allowed[(idx + 1) % allowed.length] ?? current;
}

export function nowMs(): number {
  return performance.now();
}
