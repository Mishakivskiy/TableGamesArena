import type { ScoreResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsState } from '../state.js';
import { scorePlayer } from './scorePlayer.js';

export { assignFeeding } from './feeding.js';
export { scorePlayer } from './scorePlayer.js';

export function scoreGame(state: TinyTownsState): ScoreResult {
  const entries = state.players.map((p) => {
    const s = scorePlayer(state, p);
    return {
      playerId: s.playerId,
      total: s.total,
      breakdown: s.breakdown,
      cellScores: s.cellScores,
      tieBreak: {
        masterBuilderTurns: s.masterBuilderTurns,
        emptySquares: s.emptySquares,
        cottages: s.cottagesForTie,
      },
    };
  });

  // Tie-breakers: fewest MB turns → fewest empty → most cottages → share
  const ranked = entries.slice().sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (a.tieBreak.masterBuilderTurns !== b.tieBreak.masterBuilderTurns) {
      return a.tieBreak.masterBuilderTurns - b.tieBreak.masterBuilderTurns;
    }
    if (a.tieBreak.emptySquares !== b.tieBreak.emptySquares) {
      return a.tieBreak.emptySquares - b.tieBreak.emptySquares;
    }
    return b.tieBreak.cottages - a.tieBreak.cottages;
  });

  const best = ranked[0];
  const winners = best
    ? ranked
        .filter(
          (e) =>
            e.total === best.total &&
            e.tieBreak.masterBuilderTurns === best.tieBreak.masterBuilderTurns &&
            e.tieBreak.emptySquares === best.tieBreak.emptySquares &&
            e.tieBreak.cottages === best.tieBreak.cottages,
        )
        .map((e) => e.playerId)
    : [];

  return { entries, winners };
}
