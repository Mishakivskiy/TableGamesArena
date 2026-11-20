import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
import { markUnplaceablePlayers } from '../../../src/games/tiny-towns/engine/commands/helpers.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';
import type { TinyTownsCommand } from '../../../src/games/tiny-towns/schemas/commands.js';
import type { TinyTownsState } from '../../../src/games/tiny-towns/engine/state.js';

function meta(playerId: string) {
  return { playerId, at: Date.now(), commandId: crypto.randomUUID() };
}

function apply(state: TinyTownsState, cmd: TinyTownsCommand, playerId: string) {
  return applyCommand(state, cmd, meta(playerId)).state;
}

describe('Warehouse / Statue place alts', () => {
  it('stores named resource on Warehouse when another player named', () => {
    let state = setupTinyTowns({
      roomId: 'wh',
      players: [
        { id: 'mb', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: true,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'wh1',
      },
      random: createSeededRandom('wh1'),
    });

    // Give p2 a Warehouse
    state.players[1]!.town[0][0] = {
      kind: 'BUILDING',
      buildingId: 'wh1',
      cardId: 'WAREHOUSE',
      builtOrder: 1,
      storedResources: [],
    };

    state = apply(
      state,
      { type: 'tt/name-resource', payload: { resource: 'STONE' } },
      'mb',
    );
    state = apply(
      state,
      {
        type: 'tt/place-warehouse',
        payload: { warehouseBuildingId: 'wh1' },
      },
      'p2',
    );

    const cell = state.players[1]!.town[0][0];
    expect(cell.kind).toBe('BUILDING');
    if (cell.kind === 'BUILDING') {
      expect(cell.storedResources).toEqual(['STONE']);
    }
    expect(state.players[1]!.placedThisRound).toBe(true);
  });

  it('places Statue cube on a Cottage', () => {
    let state = setupTinyTowns({
      roomId: 'st',
      players: [
        { id: 'mb', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'st1',
      },
      random: createSeededRandom('st1'),
    });

    state.players[1]!.monumentCardId = 'STATUE_OF_THE_BONDMAKER';
    state.players[1]!.monumentBuilt = true;
    state.players[1]!.town[1][1] = {
      kind: 'BUILDING',
      buildingId: 'cot1',
      cardId: 'COTTAGE',
      builtOrder: 1,
    };

    state = apply(
      state,
      { type: 'tt/name-resource', payload: { resource: 'GLASS' } },
      'mb',
    );
    state = apply(
      state,
      { type: 'tt/place-statue', payload: { cell: { row: 1, col: 1 } } },
      'p2',
    );

    const cell = state.players[1]!.town[1][1];
    expect(cell.kind).toBe('BUILDING');
    if (cell.kind === 'BUILDING') {
      expect(cell.statueResource).toBe('GLASS');
    }
  });

  it('keeps full-board player open when Warehouse can still store', () => {
    const state = setupTinyTowns({
      roomId: 'full',
      players: [
        { id: 'mb', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'full1',
      },
      random: createSeededRandom('full1'),
    });

    // Fill p2 board
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        state.players[1]!.town[r][c] = {
          kind: 'RESOURCE',
          resource: 'WOOD',
        };
      }
    }
    state.players[1]!.town[0][0] = {
      kind: 'BUILDING',
      buildingId: 'wh1',
      cardId: 'WAREHOUSE',
      builtOrder: 1,
      storedResources: ['BRICK'],
    };

    state.phase = 'PLACE';
    state.namedResource = 'STONE';
    state.resourceSource = { kind: 'MASTER_BUILDER', playerId: 'mb' };
    state.players[1]!.placedThisRound = false;

    markUnplaceablePlayers(state);
    expect(state.players[1]!.placedThisRound).toBe(false);
  });
});
