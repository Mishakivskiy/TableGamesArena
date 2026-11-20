import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET, SHRINE_SCORES } from '../../../src/games/tiny-towns/catalog/index.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
import { findMatches } from '../../../src/games/tiny-towns/engine/patterns.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { scorePlayer } from '../../../src/games/tiny-towns/engine/score/scorePlayer.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';
import { getCard } from '../../../src/games/tiny-towns/catalog/index.js';
import type { TinyTownsCommand } from '../../../src/games/tiny-towns/schemas/commands.js';
import type { TinyTownsState } from '../../../src/games/tiny-towns/engine/state.js';

function meta(playerId: string) {
  return { playerId, at: Date.now(), commandId: crypto.randomUUID() };
}

function apply(state: TinyTownsState, cmd: TinyTownsCommand, playerId: string) {
  return applyCommand(state, cmd, meta(playerId)).state;
}

describe('Shrine score snapshot', () => {
  it('locks VP at construction time including itself', () => {
    let state = setupTinyTowns({
      roomId: 'sh',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'sh1',
      },
      random: createSeededRandom('sh1'),
    });

    state.players[0]!.monumentCardId = 'SHRINE_OF_THE_ELDER_TREE';
    // 2 existing buildings → shrine is 3rd → 3 VP
    state.players[0]!.town[0][0] = {
      kind: 'BUILDING',
      buildingId: 'b1',
      cardId: 'COTTAGE',
      builtOrder: 1,
    };
    state.players[0]!.town[0][1] = {
      kind: 'BUILDING',
      buildingId: 'b2',
      cardId: 'WELL',
      builtOrder: 2,
    };

    const shrine = getCard('SHRINE_OF_THE_ELDER_TREE')!;
    // Catalog pattern: BRICK WHEAT STONE / WOOD GLASS WOOD
    state.players[0]!.town[2][0] = { kind: 'RESOURCE', resource: 'BRICK' };
    state.players[0]!.town[2][1] = { kind: 'RESOURCE', resource: 'WHEAT' };
    state.players[0]!.town[2][2] = { kind: 'RESOURCE', resource: 'STONE' };
    state.players[0]!.town[3][0] = { kind: 'RESOURCE', resource: 'WOOD' };
    state.players[0]!.town[3][1] = { kind: 'RESOURCE', resource: 'GLASS' };
    state.players[0]!.town[3][2] = { kind: 'RESOURCE', resource: 'WOOD' };
    state.phase = 'BUILD';

    const match = findMatches(state.players[0]!.town, shrine.pattern)[0]!;
    expect(match).toBeTruthy();
    state = apply(
      state,
      {
        type: 'tt/build',
        payload: {
          cardId: 'SHRINE_OF_THE_ELDER_TREE',
          patternCells: match.cells.map((c) => ({ row: c.row, col: c.col })),
          placeAt: { row: match.cells[0]!.row, col: match.cells[0]!.col },
        },
      },
      'solo',
    );

    const cell = state.players[0]!.town[match.cells[0]!.row][match.cells[0]!.col];
    expect(cell.kind).toBe('BUILDING');
    if (cell.kind === 'BUILDING') {
      expect(cell.scoreSnapshot).toBe(SHRINE_SCORES[3]);
    }

    // Add more buildings later — shrine VP must stay locked
    state.players[0]!.town[1][0] = {
      kind: 'BUILDING',
      buildingId: 'b9',
      cardId: 'TAVERN',
      builtOrder: 99,
    };
    const score = scorePlayer(state, state.players[0]!);
    expect(score.breakdown.SHRINE_OF_THE_ELDER_TREE).toBe(SHRINE_SCORES[3]);
  });
});
