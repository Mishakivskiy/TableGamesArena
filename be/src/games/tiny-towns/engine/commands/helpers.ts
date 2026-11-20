import type { ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import { getCard } from '../../catalog/index.js';
import type { Resource } from '../../schemas/resources.js';
import { allCells, cloneTown, countEmpty, inBounds } from '../grid.js';
import type {
  PlayerState,
  TinyTownsEvent,
  TinyTownsState,
  Town,
} from '../state.js';

export function fail(code: string, message: string): ValidationResult {
  return { ok: false, code, message };
}

export function ok(): ValidationResult {
  return { ok: true };
}

export function cloneState(state: TinyTownsState): TinyTownsState {
  return {
    ...state,
    activeCards: { ...state.activeCards },
    completionOrder: state.completionOrder.map((g) => g.slice()),
    resourceDeck: state.resourceDeck
      ? {
          draw: state.resourceDeck.draw.slice(),
          discard: state.resourceDeck.discard.slice(),
          faceUp: state.resourceDeck.faceUp.slice(),
        }
      : undefined,
    pendingPrompt: state.pendingPrompt ? { ...state.pendingPrompt } : null,
    opaleyeQueue: state.opaleyeQueue.map((q) => ({ ...q })),
    resourceSource: state.resourceSource ? { ...state.resourceSource } : null,
    players: state.players.map((p) => ({
      ...p,
      monumentOffer: p.monumentOffer
        ? ([p.monumentOffer[0], p.monumentOffer[1]] as [string, string])
        : undefined,
      opaleyeCards: p.opaleyeCards?.slice(),
      cavern: p.cavern.slice(),
      town: cloneTown(p.town),
    })),
  };
}

export function getPlayer(
  state: TinyTownsState,
  playerId: string,
): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function activePlayers(state: TinyTownsState): PlayerState[] {
  return state.players.filter((p) => !p.completed);
}

export function requireActivePlayer(
  state: TinyTownsState,
  playerId: string,
): ValidationResult | PlayerState {
  const player = getPlayer(state, playerId);
  if (!player) return fail('NOT_IN_GAME', 'Player is not in this game');
  if (player.completed) return fail('PLAYER_COMPLETED', 'Player already completed');
  return player;
}

export function isActiveCard(state: TinyTownsState, cardId: string): boolean {
  if (cardId === 'COTTAGE') return true;
  return Object.values(state.activeCards).includes(cardId);
}

/** Resources the Master Builder may not name (Bank). */
export function bankBannedResources(player: PlayerState): Set<Resource> {
  const banned = new Set<Resource>();
  for (const [r, c] of allCells()) {
    const cell = player.town[r][c];
    if (cell.kind === 'BUILDING' && cell.cardId === 'BANK') {
      const stored = cell.storedResources?.[0];
      if (stored) banned.add(stored);
    }
  }
  return banned;
}

export function factoriesHolding(
  player: PlayerState,
  resource: Resource,
): string[] {
  const ids: string[] = [];
  for (const [r, c] of allCells()) {
    const cell = player.town[r][c];
    if (
      cell.kind === 'BUILDING' &&
      cell.cardId === 'FACTORY' &&
      cell.storedResources?.[0] === resource
    ) {
      ids.push(cell.buildingId);
    }
  }
  return ids;
}

export function findBuilding(
  town: Town,
  buildingId: string,
): { row: number; col: number; cell: Extract<Town[number][number], { kind: 'BUILDING' }> } | null {
  for (const [r, c] of allCells()) {
    const cell = town[r][c];
    if (cell.kind === 'BUILDING' && cell.buildingId === buildingId) {
      return { row: r, col: c, cell };
    }
  }
  return null;
}

export function namedByOther(
  state: TinyTownsState,
  playerId: string,
): boolean {
  if (!state.resourceSource) return false;
  if (state.resourceSource.kind === 'MASTER_BUILDER') {
    return state.resourceSource.playerId !== playerId;
  }
  // Town Hall / Solo deck naming counts as "another" for Factory/Warehouse/Statue
  return (
    state.resourceSource.kind === 'MAYOR_DECK' ||
    state.resourceSource.kind === 'SOLO_FACE_UP'
  );
}

export function cellEmpty(town: Town, row: number, col: number): boolean {
  return inBounds(row, col) && town[row][col].kind === 'EMPTY';
}

export function townFull(player: PlayerState): boolean {
  return countEmpty(player.town) === 0;
}

/**
 * Mark players who cannot take any place action this round as already placed,
 * so PLACE→BUILD does not soft-lock. Full boards may still use Cavern / Warehouse /
 * Statue when eligible. Emits AUTO_PLACED so clients can show why a seat skipped.
 */
export function markUnplaceablePlayers(
  state: TinyTownsState,
  events: TinyTownsEvent[] = [],
): void {
  for (const p of state.players) {
    if (p.completed || p.placedThisRound) continue;
    if (countEmpty(p.town) > 0) continue;
    if (!namedByOther(state, p.id) || !state.namedResource) {
      p.placedThisRound = true;
      events.push({
        type: 'AUTO_PLACED',
        playerId: p.id,
        reason: 'FULL_BOARD',
      });
      continue;
    }

    const canCavern =
      Boolean(state.options.cavernRule) && p.cavern.length < 2;

    let canWarehouse = false;
    let canStatue = false;
    for (const [r, c] of allCells()) {
      const cell = p.town[r][c];
      if (cell.kind !== 'BUILDING') continue;
      if (cell.cardId === 'WAREHOUSE') {
        const stored = cell.storedResources?.length ?? 0;
        // Full board: can still store if under 3; swap needs an empty square (none).
        if (stored < 3) canWarehouse = true;
      }
      if (
        cell.cardId === 'COTTAGE' &&
        !cell.statueResource &&
        p.monumentCardId === 'STATUE_OF_THE_BONDMAKER' &&
        p.monumentBuilt
      ) {
        canStatue = true;
      }
    }

    if (!canCavern && !canWarehouse && !canStatue) {
      p.placedThisRound = true;
      events.push({
        type: 'AUTO_PLACED',
        playerId: p.id,
        reason: 'FULL_BOARD',
      });
    }
  }
}

export function monumentCardAllowed(
  state: TinyTownsState,
  player: PlayerState,
  cardId: string,
): boolean {
  const card = getCard(cardId);
  if (!card) return false;
  if (card.category === 'MONUMENT') {
    return player.monumentCardId === cardId && !player.monumentBuilt;
  }
  return isActiveCard(state, cardId);
}
