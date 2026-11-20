import { getCard } from '../catalog/index.js';
import type { CardDefinition } from '../catalog/types.js';
import { allCells } from './grid.js';
import { findMatches, type PatternMatch } from './patterns.js';
import type { PlayerState, Town } from './state.js';
import { monumentCardAllowed } from './commands/helpers.js';
import type { TinyTownsState } from './state.js';

export type CellRef = { row: number; col: number };

export type BuildMatchOption = {
  patternCells: CellRef[];
  placeOptions: CellRef[];
};

export type BuildCardOption = {
  cardId: string;
  matches: BuildMatchOption[];
};

function collectBuildableCardIds(
  state: TinyTownsState,
  player: PlayerState,
): string[] {
  const cardIds = new Set<string>(
    Object.values(state.activeCards).filter((id): id is string => Boolean(id)),
  );
  if (player.monumentCardId && !player.monumentBuilt) {
    cardIds.add(player.monumentCardId);
  }
  return [...cardIds].filter((cardId) =>
    monumentCardAllowed(state, player, cardId),
  );
}

function matchesForCard(
  town: Town,
  cardId: string,
): BuildMatchOption[] {
  const card = getCard(cardId);
  if (!card) return [];
  const matches = findMatches(town, card.pattern);
  return matches.map((m) => ({
    patternCells: m.cells.map((c) => ({ row: c.row, col: c.col })),
    placeOptions: placeOptionsFor(town, card, m),
  }));
}

/**
 * Pattern matches on the player's town (any phase) — for UI hints like
 * "Cottage ready; build in BUILD phase".
 */
export function computePatternReady(
  state: TinyTownsState,
  player: PlayerState,
): Array<{ cardId: string; matchCount: number }> {
  if (player.completed) return [];
  const out: Array<{ cardId: string; matchCount: number }> = [];
  for (const cardId of collectBuildableCardIds(state, player)) {
    const matches = matchesForCard(player.town, cardId);
    if (matches.length === 0) continue;
    out.push({ cardId, matchCount: matches.length });
  }
  return out;
}

/** Legal builds for a player in the current BUILD phase (for UI projection). */
export function computeBuildOptions(
  state: TinyTownsState,
  player: PlayerState,
): BuildCardOption[] {
  if (state.phase !== 'BUILD' || player.buildClosed || player.completed) {
    return [];
  }
  // Only block the player who must answer the prompt — others can still build.
  if (state.pendingPrompt?.playerId === player.id) return [];

  const out: BuildCardOption[] = [];
  for (const cardId of collectBuildableCardIds(state, player)) {
    const matches = matchesForCard(player.town, cardId);
    if (matches.length === 0) continue;
    out.push({ cardId, matches });
  }
  return out;
}

function placeOptionsFor(
  town: Town,
  card: CardDefinition,
  match: PatternMatch,
): CellRef[] {
  if (card.placementRule === 'ANY_EMPTY_SQUARE') {
    const opts: CellRef[] = [];
    for (const [row, col] of allCells()) {
      const cell = town[row][col];
      const onPattern = match.cells.some((c) => c.row === row && c.col === col);
      const patternFrees =
        onPattern &&
        match.cells.find((c) => c.row === row && c.col === col)?.resource !==
          'WILD';
      if (cell.kind === 'EMPTY' || patternFrees) {
        opts.push({ row, col });
      }
    }
    return opts;
  }

  return match.cells
    .filter((c) => c.resource !== 'WILD')
    .map((c) => ({ row: c.row, col: c.col }));
}
