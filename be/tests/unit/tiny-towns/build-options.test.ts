import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { computeBuildOptions } from '../../../src/games/tiny-towns/engine/buildOptions.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';
import type { TinyTownsCommand } from '../../../src/games/tiny-towns/schemas/commands.js';
import type { TinyTownsState } from '../../../src/games/tiny-towns/engine/state.js';
import { tinyTownsPlugin } from '../../../src/games/tiny-towns/engine/plugin.js';

function meta(playerId: string) {
  return { playerId, at: Date.now(), commandId: crypto.randomUUID() };
}

function apply(state: TinyTownsState, cmd: TinyTownsCommand, playerId: string) {
  return applyCommand(state, cmd, meta(playerId)).state;
}

describe('computeBuildOptions', () => {
  it('lists Cottage once pattern cubes are on the board', () => {
    let state = setupTinyTowns({
      roomId: 'r-bo',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'bo',
      },
      random: createSeededRandom('bo'),
    });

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
      state = apply(state, { type: 'tt/end-build', payload: {} }, 'solo');
    }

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
    expect(state.phase).toBe('BUILD');

    const options = computeBuildOptions(state, state.players[0]!);
    const cottage = options.find((o) => o.cardId === 'COTTAGE');
    expect(cottage).toBeTruthy();
    expect(cottage!.matches.length).toBeGreaterThan(0);
    expect(cottage!.matches[0]!.placeOptions.length).toBeGreaterThan(0);

    const view = tinyTownsPlugin.projectView(state, 'solo');
    expect(view.buildOptions.some((o) => o.cardId === 'COTTAGE')).toBe(true);
  });
});
