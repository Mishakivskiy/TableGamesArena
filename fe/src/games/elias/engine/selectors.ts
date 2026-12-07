import { roundScores, totals } from "./scoring";
import type { Game, Player, RoundRules } from "./types";

export function selectCurrentRound(game: Game): RoundRules | null {
  return game.rounds[game.roundIndex] ?? null;
}

export function selectExplainer(game: Game): Player | null {
  const id = game.turn?.playerId;
  if (!id) return null;
  return game.players.find((p) => p.id === id) ?? null;
}

export function selectTeamScores(game: Game): [number, number] {
  return totals(game);
}

export function selectRoundScoreTable(game: Game): Array<{
  roundNumber: number;
  kind: string;
  scores: [number, number];
}> {
  const byRound = roundScores(game);
  return game.rounds.map((r) => ({
    roundNumber: r.number,
    kind: r.kind,
    scores: byRound[r.number] ?? [0, 0],
  }));
}

export function selectWinner(game: Game): 0 | 1 | null {
  if (game.phase !== "RESULT" && game.phase !== "GAME_END") return null;
  const [a, b] = totals(game);
  if (a === b) return null;
  return a > b ? 0 : 1;
}

export function selectRemainingMs(game: Game, now: number): number | null {
  if (game.turn?.pausedRemainingMs != null) return game.turn.pausedRemainingMs;
  if (game.turn?.countdownEndsAt != null) {
    return Math.max(0, game.turn.countdownEndsAt - now);
  }
  if (game.turn?.endsAt != null) {
    return Math.max(0, game.turn.endsAt - now);
  }
  return null;
}

export function selectCanUndo(game: Game, now: number): boolean {
  if (!game.turn?.lastActionAt || !game.turn.undoStack?.length) return false;
  return now - game.turn.lastActionAt <= 4000;
}
