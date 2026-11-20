import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';

describe('Tiny Towns setup', () => {
  it('deals first-game set and seats players', () => {
    const state = setupTinyTowns({
      roomId: 'r1',
      players: [
        { id: 'a', seat: 1 },
        { id: 'b', seat: 0 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: true,
        monuments: true,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 's1',
      },
      random: createSeededRandom('s1'),
    });

    expect(state.players.map((p) => p.id)).toEqual(['b', 'a']);
    expect(state.activeCards.COTTAGE).toBe('COTTAGE');
    expect(state.activeCards.ORANGE).toBe('CHAPEL');
    expect(state.activeCards.RED).toBe('FARM');
    expect(state.masterBuilderPlayerId).toBe('b');
    expect(state.phase).toBe('SETUP');
    expect(state.players.every((p) => p.monumentOffer?.length === 2)).toBe(true);
    expect(state.players.every((p) => !p.monumentCardId)).toBe(true);
  });

  it('keeps first-game set when seed is set without randomDeal', () => {
    const state = setupTinyTowns({
      roomId: 'r2',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        seed: 'any-seed',
      },
      random: createSeededRandom('any-seed'),
    });

    expect(state.activeCards.ORANGE).toBe('CHAPEL');
    expect(state.activeCards.RED).toBe('FARM');
    expect(state.activeCards.GREY).toBe('WELL');
    expect(state.activeCards.GREEN).toBe('TAVERN');
    expect(state.activeCards.YELLOW).toBe('THEATER');
    expect(state.activeCards.BLACK).toBe('FACTORY');
  });
});
