/** Elias pure engine types (no React / DOM). See docs/games/elias/03_GAME_ENTITIES.md */

export type RoundKind =
  | "HARD"
  | "TABOO"
  | "PEOPLE"
  | "DRAWING"
  | "TWENTY_TWO"
  | "ENGLISH"
  | "TURKISH";

export type TeamFormat = "1v1" | "2v2" | "3v3";
export type DifficultyShift = -1 | 0 | 1;
export type Lang = "uk" | "en" | "tr";
export type Cefr = "A1" | "A2" | "B1" | "B2" | "C1";

export type Phase =
  | "LOBBY"
  | "ROUND_INTRO"
  | "HAND_OFF"
  | "TURN_READY"
  | "COUNTDOWN"
  | "TURN_ACTIVE"
  | "WORD_HIDDEN"
  | "WORD_ACTIVE"
  | "WORD_DONE"
  | "TURN_REVIEW"
  | "ROUND_SUMMARY"
  | "RESULT"
  | "SUDDEN_DEATH"
  | "GAME_END";

export type CardOutcome =
  | "GUESSED"
  | "SKIPPED"
  | "FORBIDDEN"
  | "NOT_GUESSED"
  | "TIMEOUT_UNSCORED";

export interface RoundRules {
  kind: RoundKind;
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  packId: string;
  lang: Lang;
  mode: "TIMED_TURN" | "WORD_TIMER";
  turnSeconds?: number;
  wordsPerTurn?: number;
  wordSeconds?: number;
  points: {
    guessed: number;
    skipped: number;
    forbidden?: number;
    notGuessed?: number;
  };
  canSkip: boolean;
  hasCountdown: boolean;
  special?: "TABOO_FORBIDDEN" | "PEOPLE_BOTH_PARTS" | "DRAW_CANVAS";
  optional?: boolean;
}

export type WordLevel = "A1" | "C1" | "unrated" | "tech";

export interface WordEntry {
  id: string;
  text: string;
  cefr: Cefr | "";
  rank?: number;
  topic?: string;
  flags: string[];
  source?: "C1" | "unrated-picked";
  /** R5/R7 difficulty bucket (packs v1.1+). */
  level?: WordLevel;
  category?: string;
  sources?: string[];
  rankSentinel?: boolean;
  /** R7 Turkish: Ukrainian / English glosses. */
  uk?: string;
  en?: string;
  wikidata?: string;
}

export interface TabooEntry extends WordEntry {
  forbidden: [string, string, string, string];
  generated: true;
  reviewed: boolean;
  warnSameRoot?: string[];
}

export interface PersonEntry {
  id: string;
  name_uk: string;
  first_uk: string;
  last_uk: string;
  name_en?: string;
  wikidata: string;
  sitelinks: number;
  occupation: string[];
  country: string[];
  born?: string;
  died?: string;
  scope: "ua" | "world";
  flags: string[];
}

export type Entry = WordEntry | TabooEntry | PersonEntry;

export interface Pack<E extends Entry = Entry> {
  id: string;
  version: string;
  lang: Lang;
  round: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  name: string;
  generatedAt: string;
  license?: string;
  attribution?: string[];
  needsReview?: boolean;
  entries: E[];
}

export interface Settings {
  format: TeamFormat;
  teamNames: [string, string];
  players: [string[], string[]];
  /**
   * Which rounds to play (order follows ROUNDS). At least one required.
   * Derived from roundCounts (> 0); kept for older call sites / saves.
   */
  enabledRounds: RoundKind[];
  /**
   * How many times each round appears in the party plan (0 = off).
   * Order still follows ROUNDS; repeats are consecutive.
   */
  roundCounts: Partial<Record<RoundKind, number>>;
  /** @deprecated Prefer enabledRounds; kept in sync for older call sites. */
  drawingEnabled: boolean;
  /**
   * How many of the 4 pack forbidden words to show in Taboo (1–4).
   * A random subset is chosen per card.
   */
  tabooForbiddenCount: number;
  difficultyShift: DifficultyShift;
  oneVsOneScoring: "EXPLAINER" | "GUESSER";
  excludeFlags: string[];
  sound: boolean;
  vibration: boolean;
  language: Lang;
}

export interface Player {
  id: string;
  name: string;
  teamIndex: 0 | 1;
  seat: number;
  turnsPlayed: number;
}

export interface Team {
  index: 0 | 1;
  name: string;
  playerIds: string[];
  explainerCursor: number;
  score: number;
}

export interface Deck {
  packId: string;
  order: string[];
  next: number;
}

export interface CurrentCard {
  entryId: string;
  revealed: boolean;
  part?: { first: boolean; last: boolean };
  burned?: boolean;
  /** Taboo: random subset of pack forbidden words for this card. */
  forbiddenShown?: string[];
}

export interface CardResult {
  entryId: string;
  outcome: CardOutcome;
  points: number;
  at: number;
  manualFix?: boolean;
}

export interface ScoreEvent {
  id: string;
  roundNumber: number;
  turnId: string;
  teamIndex: 0 | 1;
  delta: number;
  reason: CardOutcome | "SUDDEN_DEATH";
  entryId?: string;
}

export interface Turn {
  id: string;
  playerId: string;
  teamIndex: 0 | 1;
  roundNumber: number;
  endsAt?: number;
  pausedRemainingMs?: number;
  countdownEndsAt?: number;
  /** Timed rounds: timer expired; current card stays until Guessed/Skip/Forbidden. */
  lastWord?: boolean;
  wordIndex: number;
  card: CurrentCard | null;
  results: CardResult[];
  lastActionAt?: number;
  undoStack?: GameSnapshot[];
}

/** Minimal snapshot for undo within a turn */
export type GameSnapshot = Pick<
  Game,
  "phase" | "turn" | "decks" | "usedIds" | "scoreLog" | "teams" | "rngCounter"
>;

export interface SuddenDeathState {
  attempt: number;
  /** results per attempt: [team0 guessed, team1 guessed] */
  results: Array<[boolean, boolean]>;
  teamOrder: [0 | 1, 0 | 1];
  teamCursor: 0 | 1;
  wordActive: boolean;
}

export interface Game {
  schemaVersion: 1;
  id: string;
  seed: string;
  rngCounter: number;
  settings: Settings;
  rounds: RoundRules[];
  roundIndex: number;
  startTeam: 0 | 1;
  turnIndex: number;
  turnOrder: Array<{ playerId: string; teamIndex: 0 | 1 }>;
  phase: Phase;
  teams: [Team, Team];
  players: Player[];
  turn: Turn | null;
  decks: Record<string, Deck>;
  usedIds: string[];
  scoreLog: ScoreEvent[];
  packVersions: Record<string, string>;
  sudden?: SuddenDeathState;
  startedAt: number;
  updatedAt: number;
}

export type Command =
  | { type: "configure"; settings: Partial<Settings> }
  | { type: "start"; now: number; seed: string; gameId?: string }
  | { type: "continue" }
  | { type: "handOffAck" }
  | { type: "ready"; now: number }
  | { type: "tick"; now: number }
  | { type: "guessed"; now: number }
  | { type: "skip"; now: number }
  | { type: "forbidden"; now: number }
  | {
      type: "personPart";
      part: "first" | "last";
      value: boolean;
      now: number;
    }
  | { type: "reveal"; now: number }
  | { type: "notGuessed"; now: number }
  | { type: "nextWord" }
  | { type: "pause"; now: number }
  | { type: "resume"; now: number }
  | { type: "fixResult"; index: number; outcome: CardOutcome }
  | { type: "confirmReview" }
  | { type: "undo"; now: number }
  | { type: "swapExplainer" }
  | { type: "endGame" }
  /** First-round intro only: return to lobby keeping settings. */
  | { type: "backToLobby" };

export type Effect =
  | {
      kind: "sound";
      name: "tick" | "buzzer" | "ok" | "fail" | "burn" | "countdown" | "warn10";
    }
  | { kind: "vibrate"; ms: number | number[] }
  | { kind: "clearCanvas" }
  | { kind: "needPack"; packId: string }
  | { kind: "persist" }
  | { kind: "toast"; message: string };

export interface RandomSource {
  nextInt(maxExclusive: number): number;
  shuffle<T>(items: T[]): T[];
  /** Current counter after operations (for persistence). */
  counter: number;
}

export interface Deps {
  now: number;
  random: RandomSource;
  packs: Record<string, Pack>;
}

export type EngineErrorCode =
  | "WRONG_PHASE"
  | "NOT_ALLOWED_IN_ROUND"
  | "DECK_EMPTY"
  | "INVALID_SETTINGS"
  | "PACK_NOT_LOADED"
  | "STALE_STATE";

export class EngineError extends Error {
  readonly code: EngineErrorCode;

  constructor(code: EngineErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = "EngineError";
  }
}

export interface ApplyResult {
  game: Game;
  effects: Effect[];
}
