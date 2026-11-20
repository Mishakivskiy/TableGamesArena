import type { ZodType } from 'zod';
import type {
  ApplyResult,
  CommandMeta,
  GamePlugin,
  PhaseBarrier,
  SetupContext,
  ValidationResult,
} from '../../../game-runtime/contracts/plugin.js';
import {
  TinyTownsCommandSchemas,
  type TinyTownsCommand,
} from '../schemas/commands.js';
import {
  TinyTownsOptionsSchema,
  type TinyTownsOptions,
} from '../schemas/options.js';
import { getCard } from '../catalog/index.js';
import type { PatternShape } from '../catalog/types.js';
import {
  computeBuildOptions,
  computePatternReady,
  type BuildCardOption,
} from './buildOptions.js';
import { applyCommand, validateCommand } from './commands/applyCommand.js';
import { activePlayers } from './commands/helpers.js';
import { scoreGame } from './score/index.js';
import { setupTinyTowns } from './setup.js';
import type { TinyTownsEvent, TinyTownsState } from './state.js';

export type CardInfoView = {
  id: string;
  name: string;
  category: string;
  pattern: PatternShape;
  text?: string;
  needsFeeding: boolean;
  placementRule: string;
};

export type ScoreEntryView = {
  playerId: string;
  total: number;
  breakdown: Record<string, number>;
  cellScores: number[][];
  tieBreak: {
    masterBuilderTurns: number;
    emptySquares: number;
    cottages: number;
  };
};

export type TinyTownsView = {
  mode: TinyTownsState['mode'];
  phase: TinyTownsState['phase'];
  round: number;
  namedResource: TinyTownsState['namedResource'];
  activeCards: TinyTownsState['activeCards'];
  /** Active building cards (+ your monument if dealt) with patterns for UI. */
  cards: CardInfoView[];
  /** Legal builds for the viewer in BUILD phase. */
  buildOptions: BuildCardOption[];
  /** Pattern matches on your town in any phase (UI hints). */
  patternReady: Array<{ cardId: string; matchCount: number }>;
  you: TinyTownsState['players'][number] | null;
  opponents: Array<{
    id: string;
    seat: number;
    town: TinyTownsState['players'][number]['town'];
    completed: boolean;
    monumentBuilt: boolean;
    monumentCardId?: string;
    cavernCount: number;
    placedThisRound: boolean;
    buildClosed: boolean;
  }>;
  masterBuilderPlayerId: string | null;
  mayorPlayerId: string | null;
  resourceSource: TinyTownsState['resourceSource'];
  /** Public deck info (no hidden draw order). */
  resourceDeck: {
    faceUp: NonNullable<TinyTownsState['namedResource']>[];
    drawCount: number;
    discardCount: number;
  } | null;
  pendingPrompt: TinyTownsState['pendingPrompt'];
  /** Present when phase is END. */
  scores: {
    entries: ScoreEntryView[];
    winners: string[];
  } | null;
};

function cardInfo(id: string): CardInfoView | null {
  const card = getCard(id);
  if (!card) return null;
  return {
    id: card.id,
    name: card.name,
    category: card.category,
    pattern: card.pattern,
    text: card.text,
    needsFeeding: card.needsFeeding,
    placementRule: card.placementRule,
  };
}

export const tinyTownsPlugin: GamePlugin<
  TinyTownsState,
  TinyTownsCommand,
  TinyTownsEvent,
  TinyTownsOptions,
  TinyTownsView
> = {
  id: 'tiny-towns',
  version: '0.2.0',
  players: { min: 1, max: 6 },
  optionsSchema: TinyTownsOptionsSchema as ZodType<TinyTownsOptions>,
  commandSchemas: TinyTownsCommandSchemas,

  setup(ctx: SetupContext<TinyTownsOptions>): TinyTownsState {
    return setupTinyTowns(ctx);
  },

  validate(
    state: TinyTownsState,
    cmd: TinyTownsCommand,
    meta: CommandMeta,
  ): ValidationResult {
    return validateCommand(state, cmd, meta);
  },

  apply(
    state: TinyTownsState,
    cmd: TinyTownsCommand,
    meta: CommandMeta,
  ): ApplyResult<TinyTownsState, TinyTownsEvent> {
    const check = validateCommand(state, cmd, meta);
    if (!check.ok) {
      throw new Error(`${check.code}: ${check.message}`);
    }
    return applyCommand(state, cmd, meta);
  },

  isFinished(state: TinyTownsState): boolean {
    return state.phase === 'END' || state.players.every((p) => p.completed);
  },

  score(state: TinyTownsState) {
    return scoreGame(state);
  },

  phaseBarrier(state: TinyTownsState): PhaseBarrier<TinyTownsState> | null {
    if (state.phase === 'PLACE') {
      return {
        phase: 'PLACE',
        required: 'ALL_ACTIVE',
        readyPredicate: (s, playerId) => {
          const p = s.players.find((x) => x.id === playerId);
          return Boolean(p && (p.completed || p.placedThisRound));
        },
      };
    }
    if (state.phase === 'BUILD') {
      return {
        phase: 'BUILD',
        required: 'ALL_ACTIVE',
        readyPredicate: (s, playerId) => {
          const p = s.players.find((x) => x.id === playerId);
          return Boolean(p && (p.completed || p.buildClosed));
        },
      };
    }
    return null;
  },

  projectView(state: TinyTownsState, viewerId: string | null): TinyTownsView {
    const you = state.players.find((p) => p.id === viewerId) ?? null;
    const cardIds = new Set(
      Object.values(state.activeCards).filter((id): id is string => Boolean(id)),
    );
    if (you?.monumentCardId) cardIds.add(you.monumentCardId);
    if (you?.monumentOffer) {
      for (const id of you.monumentOffer) cardIds.add(id);
    }
    const cards = [...cardIds]
      .map((id) => cardInfo(id))
      .filter((c): c is CardInfoView => c !== null);

    const buildOptions = you ? computeBuildOptions(state, you) : [];
    const patternReady = you ? computePatternReady(state, you) : [];
    const finished =
      state.phase === 'END' || state.players.every((p) => p.completed);
    const scoreResult = finished ? scoreGame(state) : null;

    return {
      mode: state.mode,
      phase: state.phase,
      round: state.round,
      namedResource: state.namedResource,
      activeCards: state.activeCards,
      cards,
      buildOptions,
      patternReady,
      you,
      opponents: state.players
        .filter((p) => p.id !== viewerId)
        .map((p) => ({
          id: p.id,
          seat: p.seat,
          town: p.town,
          completed: p.completed,
          monumentBuilt: p.monumentBuilt,
          monumentCardId: p.monumentBuilt ? p.monumentCardId : undefined,
          cavernCount: p.cavern.length,
          placedThisRound: p.placedThisRound,
          buildClosed: p.buildClosed,
        })),
      masterBuilderPlayerId: state.masterBuilderPlayerId,
      mayorPlayerId: state.mayorPlayerId,
      resourceSource: state.resourceSource,
      resourceDeck: state.resourceDeck
        ? {
            faceUp: state.resourceDeck.faceUp.slice(),
            drawCount: state.resourceDeck.draw.length,
            discardCount: state.resourceDeck.discard.length,
          }
        : null,
      pendingPrompt:
        state.pendingPrompt?.playerId === viewerId
          ? state.pendingPrompt
          : null,
      scores: scoreResult
        ? {
            entries: scoreResult.entries.map((e) => ({
              playerId: e.playerId,
              total: e.total,
              breakdown: e.breakdown,
              cellScores: e.cellScores ?? [],
              tieBreak: { ...e.tieBreak },
            })),
            winners: scoreResult.winners,
          }
        : null,
    };
  },
};

export function activePlayerIds(state: TinyTownsState): string[] {
  return activePlayers(state).map((p) => p.id);
}
