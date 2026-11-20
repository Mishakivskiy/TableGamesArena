import type { z, ZodType } from 'zod';

export type ValidationResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

export interface CommandMeta {
  playerId: string;
  at: number;
  commandId: string;
}

export interface SetupContext<TOptions> {
  roomId: string;
  players: { id: string; seat: number }[];
  options: TOptions;
  random: RandomSource;
}

export interface RandomSource {
  /** Inclusive int in [0, maxExclusive). */
  nextInt(maxExclusive: number): number;
  shuffle<T>(items: T[]): T[];
}

export interface ApplyResult<TState, TEvent> {
  state: TState;
  events: TEvent[];
}

export interface PhaseBarrier<TState> {
  phase: string;
  required: 'ALL_ACTIVE' | string[];
  readyPredicate: (state: TState, playerId: string) => boolean;
}

export interface ScoreEntry {
  playerId: string;
  total: number;
  breakdown: Record<string, number>;
  /** Optional 4×4 per-cell VP (Tiny Towns); sum equals total when present. */
  cellScores?: number[][];
  tieBreak: {
    masterBuilderTurns: number;
    emptySquares: number;
    cottages: number;
  };
}

export interface ScoreResult {
  entries: ScoreEntry[];
  winners: string[];
}

/**
 * Game plugin contract. Implementations must be pure aside from using
 * SetupContext.random during setup.
 */
export interface GamePlugin<TState, TCommand, TEvent, TOptions, TView> {
  id: string;
  version: string;
  players: { min: number; max: number };

  optionsSchema: ZodType<TOptions>;
  commandSchemas: Record<string, ZodType>;

  setup(ctx: SetupContext<TOptions>): TState;
  validate(state: TState, cmd: TCommand, meta: CommandMeta): ValidationResult;
  apply(state: TState, cmd: TCommand, meta: CommandMeta): ApplyResult<TState, TEvent>;
  isFinished(state: TState): boolean;
  score(state: TState): ScoreResult;
  projectView(state: TState, viewerId: string | null): TView;
  phaseBarrier?(state: TState): PhaseBarrier<TState> | null;
}

export type InferOptions<T extends GamePlugin<any, any, any, any, any>> =
  T extends GamePlugin<any, any, any, infer O, any> ? O : never;

export type ParsedWithSchema<T extends ZodType> = z.infer<T>;
