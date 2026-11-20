import type { RandomSource } from '../../../game-runtime/contracts/plugin.js';

/** Mulberry32 — deterministic, enough for card deals / deck shuffles. */
export function createSeededRandom(seed: string): RandomSource {
  let state = hashSeed(seed);

  const nextInt = (maxExclusive: number): number => {
    if (maxExclusive <= 0) return 0;
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(u * maxExclusive);
  };

  return {
    nextInt,
    shuffle<T>(items: T[]): T[] {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = nextInt(i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
