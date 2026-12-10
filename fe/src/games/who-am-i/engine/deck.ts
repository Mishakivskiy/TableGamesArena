import type { WhoAmICard } from "../packs/schema";
import type { DifficultyMode, RandomSource } from "./types";

export type PoolItem = {
  packId: string;
  packName: string;
  packVersion: string;
  card: WhoAmICard;
};

const DIFFICULTY_ALLOWED: Record<DifficultyMode, ReadonlySet<1 | 2 | 3>> = {
  easy: new Set([1]),
  medium: new Set([1, 2]),
  hard: new Set([1, 2, 3]),
  mix: new Set([1, 2, 3]),
};

/** Filter by difficulty mode; expand one level if fewer than `minCount`. */
export function filterByDifficulty(
  pool: PoolItem[],
  mode: DifficultyMode,
  minCount = 20,
): { items: PoolItem[]; expanded: boolean } {
  let allowed = new Set(DIFFICULTY_ALLOWED[mode]);
  let items = pool.filter((p) => allowed.has(p.card.difficulty));
  let expanded = false;

  if (items.length < minCount && mode !== "hard" && mode !== "mix") {
    // easy → +2, medium → +3
    if (mode === "easy") allowed = new Set([1, 2]);
    if (mode === "medium") allowed = new Set([1, 2, 3]);
    items = pool.filter((p) => allowed.has(p.card.difficulty));
    expanded = true;
  }

  return { items, expanded };
}

export function excludeUsed(
  pool: PoolItem[],
  usedByPack: Map<string, Set<string>>,
): PoolItem[] {
  return pool.filter((p) => {
    const used = usedByPack.get(p.packId);
    return !used || !used.has(p.card.id);
  });
}

/** Weighted pick: weight ∝ popularity + 10 (mix), else uniform. */
export function drawCard(
  pool: PoolItem[],
  mode: DifficultyMode,
  random: RandomSource,
): PoolItem | null {
  if (pool.length === 0) return null;
  if (mode !== "mix") {
    const i = random.nextInt(pool.length);
    return pool[i] ?? null;
  }

  let total = 0;
  const weights = pool.map((p) => {
    const w = p.card.popularity + 10;
    total += w;
    return w;
  });
  let r = random.nextFloat() * total;
  for (let i = 0; i < pool.length; i += 1) {
    r -= weights[i]!;
    if (r <= 0) return pool[i]!;
  }
  return pool[pool.length - 1] ?? null;
}

export function removeFromPool(
  pool: PoolItem[],
  packId: string,
  entryId: string,
): PoolItem[] {
  return pool.filter((p) => !(p.packId === packId && p.card.id === entryId));
}
