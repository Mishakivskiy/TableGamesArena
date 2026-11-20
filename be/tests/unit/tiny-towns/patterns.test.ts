import { describe, expect, it } from 'vitest';
import { getCard } from '../../../src/games/tiny-towns/catalog/index.js';
import { emptyTown } from '../../../src/games/tiny-towns/engine/grid.js';
import {
  findMatches,
  orientations,
} from '../../../src/games/tiny-towns/engine/patterns.js';

describe('Tiny Towns patterns', () => {
  it('generates orientations for Cottage (3 cubes)', () => {
    const cottage = getCard('COTTAGE')!;
    const orients = orientations(cottage.pattern);
    expect(orients.length).toBeGreaterThanOrEqual(4);
    expect(orients[0]!.cells).toHaveLength(3);
  });

  it('matches a Cottage pattern on the board', () => {
    const town = emptyTown();
    town[0][1] = { kind: 'RESOURCE', resource: 'WHEAT' };
    town[1][0] = { kind: 'RESOURCE', resource: 'BRICK' };
    town[1][1] = { kind: 'RESOURCE', resource: 'GLASS' };

    const matches = findMatches(town, getCard('COTTAGE')!.pattern);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]!.cells).toHaveLength(3);
  });

  it('rejects wrong Cottage configuration', () => {
    const town = emptyTown();
    town[0][0] = { kind: 'RESOURCE', resource: 'WHEAT' };
    town[0][1] = { kind: 'RESOURCE', resource: 'BRICK' };
    town[0][2] = { kind: 'RESOURCE', resource: 'GLASS' };

    const matches = findMatches(town, getCard('COTTAGE')!.pattern);
    expect(matches).toHaveLength(0);
  });

  it('allows Trading Post as wild with ≥1 real cube', () => {
    const town = emptyTown();
    town[0][1] = { kind: 'RESOURCE', resource: 'WHEAT' };
    town[1][0] = {
      kind: 'BUILDING',
      buildingId: 'tp1',
      cardId: 'TRADING_POST',
      builtOrder: 1,
    };
    town[1][1] = { kind: 'RESOURCE', resource: 'GLASS' };

    const matches = findMatches(town, getCard('COTTAGE')!.pattern);
    expect(matches.length).toBeGreaterThan(0);
  });
});
