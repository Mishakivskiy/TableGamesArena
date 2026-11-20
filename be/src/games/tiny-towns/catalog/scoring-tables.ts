/**
 * Group / threshold scoring tables (docs/games/tiny-towns/04 §"Scoring tables summary").
 *
 * Indexing:
 * - TAVERN / ALMSHOUSE / SHRINE: index = count `n` (index 0 is a placeholder), clamp `n` to the last index.
 * - STARLOOM: index = completion rank - 1 (0 = 1st place), clamp rank to the last index.
 */

/** Taverns as a group, n = Taverns built (cap 5). */
export const TAVERN_SCORES = [0, 2, 5, 9, 14, 20] as const;

/** Almshouses as a group, n = Almshouses built (cap 6). */
export const ALMSHOUSE_SCORES = [0, -1, 5, -3, 15, -5, 26] as const;

/** Shrine of the Elder Tree, n = buildings in town when constructed, including itself (cap 6; 7+ = 8). */
export const SHRINE_SCORES = [0, 1, 2, 3, 4, 5, 8] as const;

/** The Starloom by completion rank (1st, 2nd, 3rd, 4th+). */
export const STARLOOM_SCORES = [6, 3, 2, 0] as const;
