import { getCard } from '../../catalog/index.js';
import { allCells, orthogonalNeighbors } from '../grid.js';
import type { Town } from '../state.js';

export type Feedable = {
  row: number;
  col: number;
  /** Barrett Castle counts as 1 feedable building for capacity. */
  id: string;
  cardId: string;
};

export type Feeder = {
  row: number;
  col: number;
  cardId: string;
};

/** Collect Cottages + Barrett Castle as feedable buildings. */
export function listFeedables(town: Town): Feedable[] {
  const out: Feedable[] = [];
  for (const [r, c] of allCells()) {
    const cell = town[r][c];
    if (cell.kind !== 'BUILDING') continue;
    const card = getCard(cell.cardId);
    if (card?.needsFeeding) {
      out.push({ row: r, col: c, id: cell.buildingId, cardId: cell.cardId });
    }
  }
  return out;
}

export function listFeeders(town: Town): Feeder[] {
  const out: Feeder[] = [];
  for (const [r, c] of allCells()) {
    const cell = town[r][c];
    if (cell.kind !== 'BUILDING') continue;
    const card = getCard(cell.cardId);
    if (card?.category === 'RED') {
      out.push({ row: r, col: c, cardId: cell.cardId });
    }
  }
  return out;
}

/**
 * Returns set of buildingIds that are fed.
 * Maximises number of fed Cottages first (good enough for Chapel/Temple);
 * full score-max search can replace this later if needed.
 * C8: Barrett Castle uses 1 Farm feed slot.
 */
export function assignFeeding(town: Town): Set<string> {
  const feedables = listFeedables(town);
  const feeders = listFeeders(town);
  const fed = new Set<string>();

  // Granary / Orchard — automatic coverage (no capacity choice).
  for (const feeder of feeders) {
    if (feeder.cardId === 'GRANARY') {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const r = feeder.row + dr;
          const c = feeder.col + dc;
          const hit = feedables.find((f) => f.row === r && f.col === c);
          if (hit) fed.add(hit.id);
        }
      }
    }
    if (feeder.cardId === 'ORCHARD') {
      for (const f of feedables) {
        if (f.row === feeder.row || f.col === feeder.col) fed.add(f.id);
      }
    }
  }

  // Greenhouse — each feeds one orthogonal connected component (prefer largest unfed).
  const greenhouses = feeders.filter((f) => f.cardId === 'GREENHOUSE');
  const components = cottageComponents(feedables);
  for (const _gh of greenhouses) {
    const ranked = components
      .map((comp) => ({
        comp,
        unfed: comp.filter((f) => !fed.has(f.id)).length,
      }))
      .sort((a, b) => b.unfed - a.unfed);
    const best = ranked[0];
    if (best && best.unfed > 0) {
      for (const f of best.comp) fed.add(f.id);
    }
  }

  // Farm — each feeds up to 4 still-unfed feedables anywhere.
  // Prefer Barrett Castle (5 VP) then Cottages (3 VP) for score-max.
  const farms = feeders.filter((f) => f.cardId === 'FARM');
  let remaining = feedables
    .filter((f) => !fed.has(f.id))
    .slice()
    .sort((a, b) => {
      const rank = (f: Feedable) => (f.cardId === 'BARRETT_CASTLE' ? 0 : 1);
      return rank(a) - rank(b);
    });
  for (const _farm of farms) {
    const take = remaining.slice(0, 4);
    for (const f of take) fed.add(f.id);
    remaining = remaining.filter((f) => !fed.has(f.id));
  }

  return fed;
}

function cottageComponents(feedables: Feedable[]): Feedable[][] {
  const key = (f: Feedable) => `${f.row},${f.col}`;
  const byPos = new Map(feedables.map((f) => [key(f), f]));
  const seen = new Set<string>();
  const comps: Feedable[][] = [];

  for (const start of feedables) {
    const sk = key(start);
    if (seen.has(sk)) continue;
    const stack = [start];
    const comp: Feedable[] = [];
    seen.add(sk);
    while (stack.length) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (const [r, c] of orthogonalNeighbors(cur.row, cur.col)) {
        const n = byPos.get(`${r},${c}`);
        if (n && !seen.has(key(n))) {
          seen.add(key(n));
          stack.push(n);
        }
      }
    }
    comps.push(comp);
  }
  return comps;
}
