import { describe, expect, it } from 'vitest';
import { FIRST_GAME_SET } from '../../../src/games/tiny-towns/catalog/index.js';
import { emptyTown } from '../../../src/games/tiny-towns/engine/grid.js';
import { createSeededRandom } from '../../../src/games/tiny-towns/engine/random.js';
import { scorePlayer } from '../../../src/games/tiny-towns/engine/score/scorePlayer.js';
import { setupTinyTowns } from '../../../src/games/tiny-towns/engine/setup.js';
import type { Resource } from '../../../src/games/tiny-towns/schemas/resources.js';
import type { Town } from '../../../src/games/tiny-towns/engine/state.js';

/**
 * Rulebook worked example (p.5) — total 28 VP:
 * 2 Wells 5 · 4 fed Cottages 12 · Chapel 4 · 3 Taverns 9 ·
 * Bakery 3 · Warehouse −3 · 2 empty −2
 *
 * Layout is engineered for the same VP breakdown (not the printed diagram).
 */
describe('Tiny Towns golden scoring (28 VP)', () => {
  it('scores the rulebook example breakdown to 28', () => {
    const state = setupTinyTowns({
      roomId: 'room-golden',
      players: [{ id: 'p1', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'golden',
      },
      random: createSeededRandom('golden'),
    });

    const town = emptyTown();
    let nextId = 1;
    let order = 1;
    const put = (row: number, col: number, cardId: string, stored?: Resource[]) => {
      town[row][col] = {
        kind: 'BUILDING',
        buildingId: `b${nextId++}`,
        cardId,
        builtOrder: order++,
        ...(stored ? { storedResources: stored } : {}),
      };
    };

    /*
      C1 W1 C2 ·
      C3 W2 C4 WH
      ·  C5 CH BK
      T1 T2 T3 FARM

      W1(0,1): C1, C2, W2 → 2 cottages
      W2(1,1): C3, C4, C5 → 3 cottages  → Wells = 5
      5 cottages, Farm feeds 4 → Cottage VP 12, Chapel 4
      Bakery adj Farm → 3
      3 Taverns → 9
      Warehouse −3
      empties (0,3),(2,0) → −2
    */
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

    const score = scorePlayer(state, state.players[0]!);
    expect(score.breakdown).toMatchObject({
      WELL: 5,
      COTTAGE: 12,
      CHAPEL: 4,
      TAVERN: 9,
      BAKERY: 3,
      WAREHOUSE: -3,
      emptySquares: -2,
    });
    expect(score.total).toBe(28);
    const cellSum = score.cellScores.flat().reduce((a, b) => a + b, 0);
    expect(cellSum).toBe(28);
    expect(score.cellScores[0]![3]).toBe(-1);
    expect(score.cellScores[2]![0]).toBe(-1);
    expect(score.cellScores[1]![3]).toBe(-3); // warehouse
    expect(score.cellScores[3]![0]).toBe(9); // first tavern carries group score
    expect(score.cellScores[3]![1]).toBe(0);
    expect(score.cellScores[3]![2]).toBe(0);
  });

  it('counts leftover RESOURCE cubes as empty (−1 each)', () => {
    const state = setupTinyTowns({
      roomId: 'room-cubes',
      players: [{ id: 'p1', seat: 0 }],
      options: {
        mode: 'STANDARD',
        cavernRule: false,
        monuments: false,
        fixedBuildingSet: [...FIRST_GAME_SET],
        seed: 'cubes',
      },
      random: createSeededRandom('cubes'),
    });

    const town = emptyTown();
    town[0][0] = {
      kind: 'BUILDING',
      buildingId: 'b1',
      cardId: 'SHED',
      builtOrder: 1,
    };
    town[0][1] = { kind: 'RESOURCE', resource: 'WOOD' };
    town[0][2] = { kind: 'RESOURCE', resource: 'WHEAT' };
    state.players[0]!.town = town as Town;

    const score = scorePlayer(state, state.players[0]!);
    // 1 Shed (+1) + 15 non-buildings (−15) = −14
    expect(score.breakdown.SHED).toBe(1);
    expect(score.breakdown.emptySquares).toBe(-15);
    expect(score.total).toBe(-14);
    expect(score.cellScores[0]![0]).toBe(1);
    expect(score.cellScores[0]![1]).toBe(-1);
    expect(score.cellScores[0]![2]).toBe(-1);
    expect(score.cellScores.flat().reduce((a, b) => a + b, 0)).toBe(-14);
  });
});
