import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
import { findMatches } from '../../../src/games/tiny-towns/engine/patterns.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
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

describe('Opaleye neighbor trigger', () => {
  it('auto-places when neighbor builds a watched type and only one empty exists', () => {
    let state = setupTinyTowns({
      roomId: 'op',
      players: [
        { id: 'left', seat: 0 },
        { id: 'mid', seat: 1 },
        { id: 'right', seat: 2 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'op1',
      },
      random: createSeededRandom('op1'),
    });

    // mid holds Opaleye watching COTTAGE; almost-full town with one empty
    state.players[1]!.opaleyeCards = ['COTTAGE', 'WELL', 'TAVERN'];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        state.players[1]!.town[r][c] = {
          kind: 'RESOURCE',
          resource: 'WOOD',
        };
      }
    }
    state.players[1]!.town[3][3] = { kind: 'EMPTY' };

    // left builds a Cottage pattern on their board in BUILD
    state.phase = 'BUILD';
    state.players[0]!.town[0][1] = { kind: 'RESOURCE', resource: 'WHEAT' };
    state.players[0]!.town[1][0] = { kind: 'RESOURCE', resource: 'BRICK' };
    state.players[0]!.town[1][1] = { kind: 'RESOURCE', resource: 'GLASS' };

    const cottage = getCard('COTTAGE')!;
    const match = findMatches(state.players[0]!.town, cottage.pattern)[0]!;

    state = apply(
      state,
      {
        type: 'tt/build',
        payload: {
          cardId: 'COTTAGE',
          patternCells: match.cells.map((c) => ({ row: c.row, col: c.col })),
          placeAt: { row: match.cells[0]!.row, col: match.cells[0]!.col },
        },
      },
      'left',
    );

    const placed = state.players[1]!.town[3][3];
    expect(placed.kind).toBe('BUILDING');
    expect(placed).toMatchObject({ kind: 'BUILDING', cardId: 'COTTAGE' });
    expect(state.players[1]!.opaleyeCards).not.toContain('COTTAGE');
  });

  it('holds BUILD until Opaleye place is resolved even if everyone closed', () => {
    let state = setupTinyTowns({
      roomId: 'op-hold',
      players: [
        { id: 'p1', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'op-hold',
      },
      random: createSeededRandom('op-hold'),
    });

    // p1 watches COTTAGE; ≥2 empties so prompt (not auto-place)
    state.players[0]!.opaleyeCards = ['COTTAGE', 'WELL', 'TAVERN'];
    state.players[0]!.town[0][0] = { kind: 'EMPTY' };
    state.players[0]!.town[0][1] = { kind: 'EMPTY' };
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (r === 0 && (c === 0 || c === 1)) continue;
        state.players[0]!.town[r][c] = {
          kind: 'RESOURCE',
          resource: 'WOOD',
        };
      }
    }

    state.phase = 'BUILD';
    state.players[0]!.buildClosed = true;
    state.players[1]!.town[0][1] = { kind: 'RESOURCE', resource: 'WHEAT' };
    state.players[1]!.town[1][0] = { kind: 'RESOURCE', resource: 'BRICK' };
    state.players[1]!.town[1][1] = { kind: 'RESOURCE', resource: 'GLASS' };

    const cottage = getCard('COTTAGE')!;
    const match = findMatches(state.players[1]!.town, cottage.pattern)[0]!;

    state = apply(
      state,
      {
        type: 'tt/build',
        payload: {
          cardId: 'COTTAGE',
          patternCells: match.cells.map((c) => ({ row: c.row, col: c.col })),
          placeAt: { row: match.cells[0]!.row, col: match.cells[0]!.col },
        },
      },
      'p2',
    );

    expect(state.pendingPrompt).toMatchObject({
      kind: 'OPALEYE_PLACE',
      playerId: 'p1',
      cardId: 'COTTAGE',
    });

    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p2');
    expect(state.phase).toBe('BUILD');
    expect(state.pendingPrompt?.kind).toBe('OPALEYE_PLACE');

    state = apply(
      state,
      {
        type: 'tt/monument-immediate',
        payload: {
          kind: 'opaleye-place',
          placeAt: { row: 0, col: 0 },
        },
      },
      'p1',
    );

    expect(state.pendingPrompt).toBeNull();
    expect(state.opaleyeQueue).toHaveLength(0);
    expect(state.phase).toBe('NAME');
    expect(state.players[0]!.town[0][0]).toMatchObject({
      kind: 'BUILDING',
      cardId: 'COTTAGE',
    });
  });
});
