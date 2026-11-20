import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { applyCommand } from '../../../src/games/tiny-towns/engine/commands/applyCommand.js';
import { emptyTown } from '../../../src/games/tiny-towns/engine/grid.js';
import { tinyTownsPlugin } from '../../../src/games/tiny-towns/engine/plugin.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { scoreGame } from '../../../src/games/tiny-towns/engine/score/index.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';
import type { TinyTownsCommand } from '../../../src/games/tiny-towns/schemas/commands.js';
import type { TinyTownsState, Town } from '../../../src/games/tiny-towns/engine/state.js';

function meta(playerId: string) {
  return { playerId, at: Date.now(), commandId: crypto.randomUUID() };
}

function apply(state: TinyTownsState, cmd: TinyTownsCommand, playerId: string) {
  return applyCommand(state, cmd, meta(playerId));
}

function fillTownWithBuildings(cardId = 'WELL'): Town {
  const town = emptyTown();
  let id = 1;
  let order = 1;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      town[r][c] = {
        kind: 'BUILDING',
        buildingId: `b${id++}`,
        cardId,
        builtOrder: order++,
      };
    }
  }
  return town;
}

describe('Tiny Towns endgame + scoring', () => {
  it('full board + end-build marks player completed and ends solo game', () => {
    let state = setupTinyTowns({
      roomId: 'end-solo',
      players: [{ id: 'solo', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'end-solo',
      },
      random: createSeededRandom('end-solo'),
    });

    // Force a full town during BUILD after one place cycle
    state = apply(
      state,
      { type: 'tt/name-resource', payload: { resource: 'WOOD' } },
      'solo',
    ).state;
    // Board already full before place — place would fail; seed BUILD directly
    state.phase = 'BUILD';
    state.players[0]!.town = fillTownWithBuildings('SHED');
    state.players[0]!.placedThisRound = true;
    state.players[0]!.buildClosed = false;

    const result = apply(state, { type: 'tt/end-build', payload: {} }, 'solo');
    state = result.state;

    expect(state.players[0]!.completed).toBe(true);
    expect(state.phase).toBe('END');
    expect(result.events.some((e) => e.type === 'GAME_END')).toBe(true);
    expect(result.events.some((e) => e.type === 'COMPLETED')).toBe(true);
    expect(tinyTownsPlugin.isFinished(state)).toBe(true);

    const view = tinyTownsPlugin.projectView(state, 'solo');
    expect(view.phase).toBe('END');
    expect(view.scores).not.toBeNull();
    expect(view.scores!.entries).toHaveLength(1);
    expect(view.scores!.winners).toEqual(['solo']);
  });

  it('2p: when both complete, game ends and higher VP wins', () => {
    let state = setupTinyTowns({
      roomId: 'end-2p',
      players: [
        { id: 'p1', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'end-2p',
      },
      random: createSeededRandom('end-2p'),
    });

    state.phase = 'BUILD';
    state.players[0]!.town = fillTownWithBuildings('TAVERN'); // high group score
    state.players[1]!.town = fillTownWithBuildings('SHED'); // 1 VP each = 16, but empties 0
    state.players[0]!.placedThisRound = true;
    state.players[1]!.placedThisRound = true;
    state.players[0]!.buildClosed = false;
    state.players[1]!.buildClosed = false;

    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p1').state;
    expect(state.phase).toBe('BUILD'); // p2 still open
    expect(state.players[0]!.completed).toBe(false); // completion checked when all close

    // Wait — completion is checked when ALL active have buildClosed.
    // After only p1 ends, p1.buildClosed=true but not everyone closed, so no completion yet.
    expect(state.players[0]!.buildClosed).toBe(true);

    const result = apply(state, { type: 'tt/end-build', payload: {} }, 'p2');
    state = result.state;

    expect(state.players[0]!.completed).toBe(true);
    expect(state.players[1]!.completed).toBe(true);
    expect(state.phase).toBe('END');
    expect(result.events.filter((e) => e.type === 'COMPLETED')).toHaveLength(2);
    expect(result.events.some((e) => e.type === 'GAME_END')).toBe(true);

    const scores = scoreGame(state);
    const p1 = scores.entries.find((e) => e.playerId === 'p1')!;
    const p2 = scores.entries.find((e) => e.playerId === 'p2')!;
    // 16 taverns → TAVERN_SCORES capped; Shed×16 = 16 VP
    expect(p1.total).toBeGreaterThan(p2.total);
    expect(scores.winners).toEqual(['p1']);

    const view = tinyTownsPlugin.projectView(state, 'p1');
    expect(view.scores?.winners).toEqual(['p1']);
  });

  it('2p: first to fill completes and leaves; remaining continue until done', () => {
    let state = setupTinyTowns({
      roomId: 'end-stagger',
      players: [
        { id: 'p1', seat: 0 },
        { id: 'p2', seat: 1 },
      ],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'end-stagger',
      },
      random: createSeededRandom('end-stagger'),
    });

    state.phase = 'BUILD';
    state.players[0]!.town = fillTownWithBuildings('SHED');
    // p2 still has empties
    state.players[1]!.town = emptyTown();
    state.players[0]!.placedThisRound = true;
    state.players[1]!.placedThisRound = true;

    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p1').state;
    state = apply(state, { type: 'tt/end-build', payload: {} }, 'p2').state;

    expect(state.players[0]!.completed).toBe(true);
    expect(state.players[1]!.completed).toBe(false);
    expect(state.phase).toBe('NAME'); // game continues with p2
    expect(state.round).toBe(2);
    expect(state.masterBuilderPlayerId).toBe('p2'); // p1 skipped as completed
    expect(tinyTownsPlugin.isFinished(state)).toBe(false);
    expect(tinyTownsPlugin.projectView(state, 'p2').scores).toBeNull();
  });

  it('golden layout via scoreGame totals 28 and wins alone', () => {
    const state = setupTinyTowns({
      roomId: 'golden-game',
      players: [{ id: 'p1', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'golden-game',
      },
      random: createSeededRandom('golden-game'),
    });

    const town = emptyTown();
    let nextId = 1;
    let order = 1;
    const put = (row: number, col: number, cardId: string, stored?: string[]) => {
      town[row][col] = {
        kind: 'BUILDING',
        buildingId: `b${nextId++}`,
        cardId,
        builtOrder: order++,
        ...(stored
          ? { storedResources: stored as ('WOOD' | 'WHEAT' | 'BRICK')[] }
          : {}),
      };
    };
    put(0, 0, 'COTTAGE');
    put(0, 1, 'WELL');
    put(0, 2, 'COTTAGE');
    put(1, 0, 'COTTAGE');
    put(1, 1, 'WELL');
    put(1, 2, 'COTTAGE');
    put(1, 3, 'WAREHOUSE', ['WOOD', 'WHEAT', 'BRICK']);
    put(2, 1, 'COTTAGE');
    put(2, 2, 'CHAPEL');
    put(2, 3, 'BAKERY');
    put(3, 0, 'TAVERN');
    put(3, 1, 'TAVERN');
    put(3, 2, 'TAVERN');
    put(3, 3, 'FARM');
    state.players[0]!.town = town as Town;
    state.phase = 'END';

    const scores = scoreGame(state);
    expect(scores.entries[0]!.total).toBe(28);
    expect(scores.winners).toEqual(['p1']);

    const view = tinyTownsPlugin.projectView(state, 'p1');
    expect(view.scores?.entries[0]?.total).toBe(28);
  });
});
