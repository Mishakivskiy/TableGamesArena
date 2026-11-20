import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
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

describe('Town Hall / Solo naming', () => {
  it('Mayor reveal → place → free-choice on round 3', () => {
    let state = setupTinyTowns({
      roomId: 'th',
      players: [
        { id: 'mayor', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'TOWN_HALL',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'th1',
      },
      random: createSeededRandom('th1'),
    });

    expect(state.phase).toBe('NAME');
    expect(state.resourceSource?.kind).toBe('MAYOR_DECK');
    expect(state.mayorPlayerId).toBe('mayor');

    state = apply(state, { type: 'tt/reveal-resource', payload: {} }, 'mayor');
    expect(state.phase).toBe('PLACE');
    expect(state.namedResource).toBeTruthy();

    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 0, col: 0 } } },
      'mayor',
    );
    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 0, col: 0 } } },
      'p2',
    );
    expect(state.phase).toBe('BUILD');
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'mayor');
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p2');

    // Round 2 — mayor draw again
    expect(state.round).toBe(2);
    expect(state.phase).toBe('NAME');
    state = apply(state, { type: 'tt/reveal-resource', payload: {} }, 'mayor');
    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 0, col: 1 } } },
      'mayor',
    );
    state = apply(
      state,
      { type: 'tt/place', payload: { cell: { row: 0, col: 1 } } },
      'p2',
    );
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'mayor');
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p2');

    // Round 3 — free choice
    expect(state.round).toBe(3);
    expect(state.phase).toBe('PLACE');
    expect(state.resourceSource?.kind).toBe('FREE_CHOICE');
    expect(state.namedResource).toBeNull();

    state = apply(
      state,
      {
        type: 'tt/place',
        payload: { cell: { row: 1, col: 0 }, resource: 'WOOD' },
      },
      'mayor',
    );
    expect(state.players[0]!.town[1][0]).toEqual({
      kind: 'RESOURCE',
      resource: 'WOOD',
    });
  });

  it('Solo chooses a face-up card and refills', () => {
    let state = setupTinyTowns({
      roomId: 'solo',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'SOLO',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'solo1',
      },
      random: createSeededRandom('solo1'),
    });

    expect(state.resourceDeck?.faceUp).toHaveLength(3);
    const before = state.resourceDeck!.faceUp.slice();
    const chosen = before[1]!;

    state = apply(
      state,
      { type: 'tt/choose-solo-resource', payload: { cardIndex: 1 } },
      'solo',
    );
    expect(state.phase).toBe('PLACE');
    expect(state.namedResource).toBe(chosen);
    expect(state.resourceDeck!.faceUp).toHaveLength(3);
    expect(state.resourceDeck!.draw.at(-1)).toBe(chosen);
  });
});
