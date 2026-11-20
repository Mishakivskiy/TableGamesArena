import type { PatternShape } from '../catalog/types.js';
import type { Resource } from '../schemas/resources.js';
import { GRID, inBounds, isTradingPost } from './grid.js';
import type { Cell, Town } from './state.js';

export type OrientedPattern = {
  /** Relative (dr, dc) → required resource */
  cells: Array<{ dr: number; dc: number; resource: Resource }>;
  height: number;
  width: number;
};

/** Generate up to 8 unique orientations (4 rotations × mirror). */
export function orientations(pattern: PatternShape): OrientedPattern[] {
  const base = normalize(pattern);
  const seen = new Set<string>();
  const out: OrientedPattern[] = [];

  let current = base;
  for (let mirror = 0; mirror < 2; mirror += 1) {
    let shape = mirror === 0 ? current : flipHorizontal(current);
    for (let rot = 0; rot < 4; rot += 1) {
      const key = shapeKey(shape);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(toOriented(shape));
      }
      shape = rotateCW(shape);
    }
    current = base;
  }
  return out;
}

export type PatternMatch = {
  cells: Array<{ row: number; col: number; resource: Resource | 'WILD' }>;
};

/**
 * Find all placements of `pattern` on `town`.
 * Trading Posts may stand in for any resource; at least one real cube is required.
 */
export function findMatches(town: Town, pattern: PatternShape): PatternMatch[] {
  const matches: PatternMatch[] = [];
  for (const orient of orientations(pattern)) {
    for (let row = 0; row < GRID; row += 1) {
      for (let col = 0; col < GRID; col += 1) {
        const match = tryPlace(town, orient, row, col);
        if (match) matches.push(match);
      }
    }
  }
  return matches;
}

function tryPlace(
  town: Town,
  orient: OrientedPattern,
  originRow: number,
  originCol: number,
): PatternMatch | null {
  const cells: PatternMatch['cells'] = [];
  let realCubes = 0;

  for (const part of orient.cells) {
    const r = originRow + part.dr;
    const c = originCol + part.dc;
    if (!inBounds(r, c)) return null;

    if (isTradingPost(town, r, c)) {
      cells.push({ row: r, col: c, resource: 'WILD' });
      continue;
    }

    const cell: Cell = town[r][c];
    if (cell.kind !== 'RESOURCE' || cell.resource !== part.resource) return null;
    cells.push({ row: r, col: c, resource: cell.resource });
    realCubes += 1;
  }

  if (realCubes < 1) return null;
  return { cells };
}

function normalize(pattern: PatternShape): (Resource | null)[][] {
  return pattern.map((row) => row.slice());
}

function rotateCW(shape: (Resource | null)[][]): (Resource | null)[][] {
  const h = shape.length;
  const w = shape[0]?.length ?? 0;
  const out: (Resource | null)[][] = Array.from({ length: w }, () =>
    Array.from({ length: h }, () => null),
  );
  for (let r = 0; r < h; r += 1) {
    for (let c = 0; c < w; c += 1) {
      out[c][h - 1 - r] = shape[r][c];
    }
  }
  return out;
}

function flipHorizontal(shape: (Resource | null)[][]): (Resource | null)[][] {
  return shape.map((row) => row.slice().reverse());
}

function toOriented(shape: (Resource | null)[][]): OrientedPattern {
  const cells: OrientedPattern['cells'] = [];
  for (let r = 0; r < shape.length; r += 1) {
    for (let c = 0; c < shape[r].length; c += 1) {
      const resource = shape[r][c];
      if (resource) cells.push({ dr: r, dc: c, resource });
    }
  }
  return {
    cells,
    height: shape.length,
    width: shape[0]?.length ?? 0,
  };
}

function shapeKey(shape: (Resource | null)[][]): string {
  return shape.map((row) => row.map((c) => c ?? '.').join('')).join('|');
}
