import type { RoundKind, RoundRules, Settings } from "./types";

export const ROUNDS: RoundRules[] = [
  {
    kind: "HARD",
    number: 1,
    packId: "elias-r1-hard",
    lang: "uk",
    mode: "TIMED_TURN",
    turnSeconds: 60,
    points: { guessed: 1, skipped: -1 },
    canSkip: true,
    hasCountdown: true,
  },
  {
    kind: "TABOO",
    number: 2,
    packId: "elias-r2-taboo",
    lang: "uk",
    mode: "TIMED_TURN",
    turnSeconds: 60,
    points: { guessed: 1, skipped: -1, forbidden: -1 },
    canSkip: true,
    hasCountdown: true,
    special: "TABOO_FORBIDDEN",
  },
  {
    kind: "PEOPLE",
    number: 3,
    packId: "elias-r3-people",
    lang: "uk",
    mode: "TIMED_TURN",
    turnSeconds: 111,
    points: { guessed: 1, skipped: -1 },
    canSkip: true,
    hasCountdown: true,
    special: "PEOPLE_BOTH_PARTS",
  },
  {
    kind: "DRAWING",
    number: 4,
    packId: "elias-r4-drawing",
    lang: "uk",
    mode: "WORD_TIMER",
    /** Shared clock for the whole turn; words are unlimited. */
    turnSeconds: 111,
    wordsPerTurn: 0,
    points: { guessed: 2, skipped: 0, notGuessed: 0 },
    canSkip: false,
    hasCountdown: true,
    special: "DRAW_CANVAS",
    optional: true,
  },
  {
    kind: "TWENTY_TWO",
    number: 5,
    packId: "elias-r5-very-hard",
    lang: "uk",
    mode: "WORD_TIMER",
    wordsPerTurn: 3,
    wordSeconds: 22,
    points: { guessed: 1, skipped: 0, notGuessed: 0 },
    canSkip: false,
    hasCountdown: false,
  },
  {
    kind: "ENGLISH",
    number: 6,
    packId: "elias-r6-english",
    lang: "en",
    mode: "TIMED_TURN",
    turnSeconds: 60,
    points: { guessed: 2, skipped: -2 },
    canSkip: true,
    hasCountdown: true,
  },
  {
    kind: "TURKISH",
    number: 7,
    packId: "elias-r7-turkish",
    lang: "tr",
    mode: "TIMED_TURN",
    turnSeconds: 60,
    points: { guessed: 2, skipped: -2 },
    canSkip: true,
    hasCountdown: true,
    optional: true,
  },
];

export const COUNTDOWN_MS = 3000;
export const UNDO_WINDOW_MS = 4000;
export const TIMER_GRACE_MS = 250;
export const DEFAULT_EXCLUDE_FLAGS = [
  "sensitive",
  "abstract?",
  "controversial",
  "ru-state",
  /** English R6 compounds like "ice cream" — only single-token nouns. */
  "multiword",
] as const;

export const ALL_ROUND_KINDS: RoundKind[] = ROUNDS.map((r) => r.kind);

/** Default lobby selection: all rounds except optional Turkish (R7). */
export const DEFAULT_ENABLED_ROUNDS: RoundKind[] = ALL_ROUND_KINDS.filter(
  (k) => k !== "TURKISH",
);

/** Max times a single round kind may appear in one party. */
export const MAX_ROUND_COUNT = 6;

/** Default repeats per enabled round in a standard party. */
export const DEFAULT_ROUND_REPEAT = 2;

/** Taboo: how many forbidden words to show (from the pack’s 4). */
export const MIN_TABOO_FORBIDDEN = 1;
export const MAX_TABOO_FORBIDDEN = 4;
export const DEFAULT_TABOO_FORBIDDEN = 4;

export function normalizeTabooForbiddenCount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(
      MIN_TABOO_FORBIDDEN,
      Math.min(MAX_TABOO_FORBIDDEN, Math.floor(value)),
    );
  }
  return DEFAULT_TABOO_FORBIDDEN;
}

export function defaultRoundCounts(
  enabled: RoundKind[] = DEFAULT_ENABLED_ROUNDS,
  repeat: number = DEFAULT_ROUND_REPEAT,
): Record<RoundKind, number> {
  const n = Math.max(0, Math.min(MAX_ROUND_COUNT, Math.floor(repeat)));
  const out = {} as Record<RoundKind, number>;
  for (const kind of ALL_ROUND_KINDS) {
    out[kind] = enabled.includes(kind) ? n : 0;
  }
  return out;
}

/**
 * Normalize lobby counts. Clamps to 0…MAX_ROUND_COUNT.
 * - If `counts` is provided: each kind uses its value, missing → 0.
 * - If `counts` is omitted: derive 1/0 from enabledRounds (legacy saves).
 */
export function normalizeRoundCounts(
  counts: Partial<Record<RoundKind, number>> | undefined,
  enabledRounds?: RoundKind[],
  drawingEnabled?: boolean,
): Record<RoundKind, number> {
  const out = {} as Record<RoundKind, number>;
  if (counts != null) {
    for (const kind of ALL_ROUND_KINDS) {
      const raw = counts[kind];
      if (typeof raw === "number" && Number.isFinite(raw)) {
        out[kind] = Math.max(0, Math.min(MAX_ROUND_COUNT, Math.floor(raw)));
      } else {
        out[kind] = 0;
      }
    }
    return out;
  }
  const enabled = new Set(
    normalizeEnabledRounds(enabledRounds, drawingEnabled),
  );
  for (const kind of ALL_ROUND_KINDS) {
    out[kind] = enabled.has(kind) ? 1 : 0;
  }
  return out;
}

export function enabledRoundsFromCounts(
  counts: Partial<Record<RoundKind, number>>,
): RoundKind[] {
  return ALL_ROUND_KINDS.filter((k) => (counts[k] ?? 0) > 0);
}

/** Drawing: one turn clock, many words (wordsPerTurn <= 0). */
export function hasSharedTurnClock(rules: RoundRules): boolean {
  return rules.special === "DRAW_CANVAS" && (rules.turnSeconds ?? 0) > 0;
}

export function isUnlimitedWords(rules: RoundRules): boolean {
  return (rules.wordsPerTurn ?? 0) <= 0;
}

export function normalizeEnabledRounds(
  kinds: RoundKind[] | undefined,
  drawingEnabled?: boolean,
): RoundKind[] {
  const fromList = (kinds ?? []).filter((k) =>
    ALL_ROUND_KINDS.includes(k),
  );
  // Empty list → default rounds (not TURKISH); Drawing still respects drawingEnabled.
  const selected = new Set(
    fromList.length > 0
      ? fromList
      : DEFAULT_ENABLED_ROUNDS.filter(
          (k) => k !== "DRAWING" || drawingEnabled !== false,
        ),
  );
  // Legacy: only drawingEnabled was configurable
  if ((!kinds || kinds.length === 0) && drawingEnabled === false) {
    selected.delete("DRAWING");
  }
  // Never auto-add TURKISH when the caller omitted an explicit list
  if (!kinds || kinds.length === 0) {
    selected.delete("TURKISH");
  }
  return ALL_ROUND_KINDS.filter((k) => selected.has(k));
}

export function buildRoundPlan(
  settings: Pick<
    Settings,
    "enabledRounds" | "drawingEnabled" | "roundCounts"
  >,
): RoundRules[] {
  const counts = normalizeRoundCounts(
    settings.roundCounts,
    settings.enabledRounds,
    settings.drawingEnabled,
  );
  const plan: RoundRules[] = [];
  for (const rules of ROUNDS) {
    const n = counts[rules.kind] ?? 0;
    for (let i = 0; i < n; i += 1) plan.push(rules);
  }
  return plan;
}

export function teamSizeForFormat(format: Settings["format"]): number {
  if (format === "1v1") return 1;
  if (format === "2v2") return 2;
  return 3;
}

export function validateSettings(settings: Settings): string | null {
  const n = teamSizeForFormat(settings.format);
  const a = settings.players[0];
  const b = settings.players[1];
  if (a.length !== n || b.length !== n) {
    return "Teams must be equal (1v1, 2v2, 3v3)";
  }
  if (a.some((name) => !name.trim()) || b.some((name) => !name.trim())) {
    return "Player names required";
  }
  const counts = normalizeRoundCounts(
    settings.roundCounts,
    settings.enabledRounds,
    settings.drawingEnabled,
  );
  const total = ALL_ROUND_KINDS.reduce((sum, k) => sum + (counts[k] ?? 0), 0);
  if (total === 0) {
    return "Select at least one round";
  }
  return null;
}

export function defaultSettings(): Settings {
  const roundCounts = defaultRoundCounts();
  const enabledRounds = enabledRoundsFromCounts(roundCounts);
  return {
    format: "2v2",
    teamNames: ["Team Blue", "Team Orange"],
    players: [
      ["A1", "A2"],
      ["B1", "B2"],
    ],
    enabledRounds,
    roundCounts,
    drawingEnabled: enabledRounds.includes("DRAWING"),
    tabooForbiddenCount: DEFAULT_TABOO_FORBIDDEN,
    difficultyShift: 0,
    oneVsOneScoring: "EXPLAINER",
    excludeFlags: [...DEFAULT_EXCLUDE_FLAGS],
    sound: true,
    vibration: true,
    language: "uk",
  };
}
