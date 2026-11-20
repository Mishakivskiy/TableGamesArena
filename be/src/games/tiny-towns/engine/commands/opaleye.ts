import { countEmpty } from '../grid.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';

/** Seat-adjacent players (left = +seat, right = -seat). */
export function seatNeighbors(
  state: TinyTownsState,
  playerId: string,
): TinyTownsState['players'] {
  const ordered = state.players.slice().sort((a, b) => a.seat - b.seat);
  const idx = ordered.findIndex((p) => p.id === playerId);
  if (idx < 0 || ordered.length < 2) return [];
  const left = ordered[(idx + 1) % ordered.length]!;
  const right = ordered[(idx - 1 + ordered.length) % ordered.length]!;
  const out = [left];
  if (right.id !== left.id) out.push(right);
  return out.filter((p) => p.id !== playerId);
}

/**
 * After a construction: queue Opaleye place prompts for seat-neighbors who
 * listed this building type on their Watch.
 */
export function enqueueOpaleyeTriggers(
  state: TinyTownsState,
  builderId: string,
  cardId: string,
): void {
  if (cardId === 'OPALEYES_WATCH') return;
  for (const neighbor of seatNeighbors(state, builderId)) {
    if (neighbor.completed) continue;
    if (!neighbor.opaleyeCards?.includes(cardId)) continue;
    if (countEmpty(neighbor.town) === 0) continue; // stays on card
    const alreadyQueued = state.opaleyeQueue.some(
      (q) => q.playerId === neighbor.id && q.cardId === cardId,
    );
    const pendingSame =
      state.pendingPrompt?.kind === 'OPALEYE_PLACE' &&
      state.pendingPrompt.playerId === neighbor.id &&
      state.pendingPrompt.cardId === cardId;
    if (!alreadyQueued && !pendingSame) {
      state.opaleyeQueue.push({ playerId: neighbor.id, cardId });
    }
  }
}

/** Start next Opaleye place prompt if idle. Auto-places when only one empty. */
export function drainOpaleyeQueue(
  state: TinyTownsState,
  events: TinyTownsEvent[],
): void {
  while (!state.pendingPrompt && state.opaleyeQueue.length > 0) {
    const next = state.opaleyeQueue.shift()!;
    const player = state.players.find((p) => p.id === next.playerId);
    if (!player || player.completed) continue;
    if (!player.opaleyeCards?.includes(next.cardId)) continue;

    const empties: Array<{ row: number; col: number }> = [];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (player.town[r][c].kind === 'EMPTY') empties.push({ row: r, col: c });
      }
    }
    if (empties.length === 0) continue;

    if (empties.length === 1) {
      placeOpaleyeBuilding(state, player.id, next.cardId, empties[0]!, events);
      continue;
    }

    state.pendingPrompt = {
      kind: 'OPALEYE_PLACE',
      playerId: player.id,
      cardId: next.cardId,
    };
    return;
  }
}

export function placeOpaleyeBuilding(
  state: TinyTownsState,
  playerId: string,
  cardId: string,
  placeAt: { row: number; col: number },
  events: TinyTownsEvent[],
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  if (player.town[placeAt.row][placeAt.col].kind !== 'EMPTY') return;

  const buildingId = `bld_${state.nextBuildingId++}`;
  const builtOrder = state.nextBuiltOrder++;
  player.town[placeAt.row][placeAt.col] = {
    kind: 'BUILDING',
    buildingId,
    cardId,
    builtOrder,
  };
  player.opaleyeCards = (player.opaleyeCards ?? []).filter((id) => id !== cardId);
  events.push({
    type: 'BUILT',
    playerId,
    cardId,
    row: placeAt.row,
    col: placeAt.col,
  });
}
