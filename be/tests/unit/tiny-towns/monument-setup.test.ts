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

describe('monument SETUP', () => {
  it('waits for every player to keep one monument then enters NAME', () => {
    let state = setupTinyTowns({
      roomId: 'm1',
      players: [
        { id: 'p1', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: true,
        monuments: true,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'mon',
      },
      random: createSeededRandom('mon'),
    });

    expect(state.phase).toBe('SETUP');
    const keep1 = state.players[0]!.monumentOffer![0]!;
    const keep2 = state.players[1]!.monumentOffer![1]!;

    state = apply(
      state,
      { type: 'tt/choose-monument', payload: { cardId: keep1 } },
      'p1',
    );
    expect(state.phase).toBe('SETUP');
    expect(state.players[0]!.monumentCardId).toBe(keep1);

    state = apply(
      state,
      { type: 'tt/choose-monument', payload: { cardId: keep2 } },
      'p2',
    );
    expect(state.phase).toBe('NAME');
    expect(state.players[1]!.monumentCardId).toBe(keep2);
    expect(state.players.every((p) => !p.monumentOffer)).toBe(true);
  });
});
