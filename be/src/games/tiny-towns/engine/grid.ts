import type { Cell, Town } from './state.js';
import type { Resource } from '../schemas/resources.js';

export const GRID = 4;

export function emptyTown(): Town {
  return Array.from({ length: GRID }, () =>
    Array.from({ length: GRID }, (): Cell => ({ kind: 'EMPTY' })),
  );
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < GRID && col >= 0 && col < GRID;
}

export function cloneTown(town: Town): Town {
  return town.map((row) => row.map((cell) => ({ ...cell })));
}

export function isEmpty(cell: Cell): boolean {
  return cell.kind === 'EMPTY';
}

export function orthogonalNeighbors(row: number, col: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [dr, dc] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    const r = row + dr;
    const c = col + dc;
    if (inBounds(r, c)) out.push([r, c]);
  }
  return out;
}

export function allCells(): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) out.push([r, c]);
  }
  return out;
}

export function countEmpty(town: Town): number {
  let n = 0;
  for (const [r, c] of allCells()) {
    if (town[r][c].kind === 'EMPTY') n += 1;
  }
  return n;
}

export function resourceAt(town: Town, row: number, col: number): Resource | null {
  const cell = town[row][col];
  if (cell.kind === 'RESOURCE') return cell.resource;
  if (cell.kind === 'BUILDING') {
    // Trading Post acts as wild resource for patterns (not removed).
    if (cell.cardId === 'TRADING_POST') return null; // special: caller checks cardId
  }
  return null;
}

export function isTradingPost(town: Town, row: number, col: number): boolean {
  const cell = town[row][col];
  return cell.kind === 'BUILDING' && cell.cardId === 'TRADING_POST';
}

export const CORNERS: ReadonlyArray<[number, number]> = [
  [0, 0],
  [0, 3],
  [3, 0],
  [3, 3],
];

export const CENTER: ReadonlyArray<[number, number]> = [
  [1, 1],
  [1, 2],
  [2, 1],
  [2, 2],
];
