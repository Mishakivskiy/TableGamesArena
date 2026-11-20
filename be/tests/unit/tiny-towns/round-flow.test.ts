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

describe('Tiny Towns STANDARD round flow', () => {
  it('NAME → PLACE (2p) → BUILD cottage → end-build → next NAME', () => {
    let state = setupTinyTowns({
      roomId: 'r1',
      players: [
        { id: 'p1', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'flow',
      },
      random: createSeededRandom('flow'),
    });

    expect(state.phase).toBe('NAME');
    expect(state.masterBuilderPlayerId).toBe('p1');

    // Name glass
    state = apply(
      state,
      { type: 'tt/name-resource', payload: { resource: 'GLASS' } },
      'p1',
    );
    expect(state.phase).toBe('PLACE');
    expect(state.namedResource).toBe('GLASS');

    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 1, col: 1 } } },
      'p1',
    );
    expect(state.phase).toBe('PLACE'); // p2 not yet

    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 0, col: 0 } } },
      'p2',
    );
    expect(state.phase).toBe('BUILD');

    // Both end build without constructing → hammer passes
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p1');
    expect(state.phase).toBe('BUILD');
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p2');
    expect(state.phase).toBe('NAME');
    expect(state.round).toBe(2);
    expect(state.masterBuilderPlayerId).toBe('p2');
    expect(state.players[0]!.masterBuilderTurns).toBe(1);
  });

  it('builds a Cottage across rounds then constructs', () => {
    let state = setupTinyTowns({
      roomId: 'r2',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'cottage',
      },
      random: createSeededRandom('cottage'),
    });

    // Place WHEAT at (0,1), BRICK at (1,0), GLASS at (1,1) over 3 rounds
    const plan: Array<{
      resource: 'WHEAT' | 'BRICK' | 'GLASS';
      cell: { row: number; col: number };
    }> = [
      { resource: 'WHEAT', cell: { row: 0, col: 1 } },
      { resource: 'BRICK', cell: { row: 1, col: 0 } },
      { resource: 'GLASS', cell: { row: 1, col: 1 } },
    ];

    for (const step of plan) {
      state = apply(
        state,
        { type: 'tt/name-resource', payload: { resource: step.resource } },
        'solo',
      );
      state = apply(
        state,
        { type: 'tt/place', payload: { cell: step.cell } },
        'solo',
      );
      expect(state.phase).toBe('BUILD');
      state = apply(state, { type: 'tt/end-build', payload: {} }, 'solo');
    }

    // Fourth round: name something else, place aside, then build cottage
    state = apply(
      state,
      { type: 'tt/name-resource', payload: { resource: 'WOOD' } },
      'solo',
    );
    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 3, col: 3 } } },
      'solo',
    );

    const cottage = getCard('COTTAGE')!;
    const matches = findMatches(state.players[0]!.town, cottage.pattern);
    expect(matches.length).toBeGreaterThan(0);
    const match = matches[0]!;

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
      'solo',
    );

    const cell = state.players[0]!.town[match.cells[0]!.row][match.cells[0]!.col];
    expect(cell.kind).toBe('BUILDING');
    if (cell.kind === 'BUILDING') expect(cell.cardId).toBe('COTTAGE');
  });
});
