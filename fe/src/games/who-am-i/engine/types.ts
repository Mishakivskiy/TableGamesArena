import type { WhoAmICard } from "../packs/schema";

export type DifficultyMode = "easy" | "medium" | "hard" | "mix";
export type ControlMode = "tilt" | "tap" | "both";
export type TeamMode = "teams" | "ffa";

export type Phase =
  | "LOBBY"
  | "HAND_OFF"
  | "FOREHEAD"
  | "COUNTDOWN"
  | "ACTIVE"
  | "FLASH"
  | "TURN_REVIEW"
  | "RESULT"
  | "GAME_END";

export type CardOutcome = "GUESSED" | "SKIPPED";

export type TurnCardResult = {
  entryId: string;
  text: string;
  packId: string;
  packName: string;
  hint?: string;
  outcome: CardOutcome;
};

export type Settings = {
  packIds: string[];
  difficulty: DifficultyMode;
  controlMode: ControlMode;
  teamMode: TeamMode;
  teamNames: [string, string];
  /** FFA: one name per player. Teams: two equal arrays. */
  players: [string[], string[]] | string[];
  turnSeconds: 30 | 45 | 60 | 90 | 120;
  /** How many turns each side gets (default 1). */
  turnsPerSide: number;
  sound: boolean;
  vibration: boolean;
};

export type PlayerSeat = {
  id: string;
  name: string;
  teamIndex: 0 | 1 | null;
};

export type Team = {
  name: string;
  score: number;
  playerIds: string[];
};

export type Turn = {
  id: string;
  seatIndex: number;
  teamIndex: 0 | 1 | null;
  endsAt: number;
  countdownEndsAt?: number;
  /** Timer hit zero with a card on screen — keep playing until guessed/skipped. */
  lastWord?: boolean;
  card: WhoAmICard | null;
  packId: string | null;
  packName: string | null;
  results: TurnCardResult[];
  flash?: { outcome: CardOutcome; until: number };
};

export type Game = {
  schemaVersion: 1;
  id: string;
  seed: string;
  rngCounter: number;
  settings: Settings;
  phase: Phase;
  seats: PlayerSeat[];
  /** Guessed cards per seat (index-aligned with `seats`); the FFA scoreboard. */
  scores: number[];
  teams: [Team, Team] | null;
  /** Order of seats for the whole party. */
  turnOrder: number[];
  turnIndex: number;
  turnsTotal: number;
  turn: Turn | null;
  /** Live pool of available card refs (packId + entryId). */
  deck: Array<{ packId: string; packName: string; card: WhoAmICard }>;
  deckReshuffled: boolean;
  startedAt: number;
  updatedAt: number;
};

export type Command =
  | { type: "start"; now: number; seed: string; gameId?: string }
  | { type: "handOffAck" }
  | { type: "foreheadAck" }
  | { type: "ready"; now: number }
  | { type: "tick"; now: number }
  | { type: "guessed"; now: number }
  | { type: "skipped"; now: number }
  | { type: "fixResult"; index: number; outcome: CardOutcome }
  | { type: "confirmReview" }
  | { type: "endGame" }
  | { type: "backToLobby" };

export type Effect =
  | { kind: "sound"; name: "ok" | "skip" | "tick" | "buzzer" | "countdown" }
  | { kind: "vibrate"; ms: number | number[] }
  | { kind: "persist" }
  | { kind: "deckReshuffled" }
  | { kind: "markUsed"; packId: string; packVersion: string; entryId: string }
  | { kind: "returnToDeck"; packId: string; packVersion: string; entryId: string };

export interface RandomSource {
  nextInt(maxExclusive: number): number;
  nextFloat(): number;
  shuffle<T>(items: T[]): T[];
  /** Draws consumed so far; callers seed a new source from `Game.rngCounter`. */
  readonly counter: number;
}

export interface Deps {
  now: number;
  random: RandomSource;
  /** Flat card pool already filtered for difficulty / used history. */
  pool: Array<{ packId: string; packName: string; packVersion: string; card: WhoAmICard }>;
}

export type EngineErrorCode =
  | "WRONG_PHASE"
  | "INVALID_SETTINGS"
  | "DECK_EMPTY"
  | "STALE_STATE";

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  constructor(code: EngineErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = "EngineError";
  }
}

export type ApplyResult = { game: Game; effects: Effect[] };
