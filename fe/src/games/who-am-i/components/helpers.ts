import type { Command, Game } from "../engine";

export type WhoAmIDispatch = (cmd: Command) => void;

export type ScoreRow = {
  key: string;
  name: string;
  score: number;
  teamIndex: 0 | 1 | null;
};

/** Team totals in team mode, per-player totals in free-for-all. */
export function scoreRows(game: Game): ScoreRow[] {
  if (game.teams) {
    return game.teams.map((team, i) => ({
      key: `team-${i}`,
      name: team.name,
      score: team.score,
      teamIndex: i as 0 | 1,
    }));
  }
  return game.seats.map((seat, i) => ({
    key: seat.id,
    name: seat.name,
    score: game.scores[i] ?? 0,
    teamIndex: null,
  }));
}

/** Leader names; more than one entry means a draw. */
export function leaders(rows: ScoreRow[]): ScoreRow[] {
  if (rows.length === 0) return [];
  const best = Math.max(...rows.map((r) => r.score));
  return rows.filter((r) => r.score === best);
}

export function teamClass(teamIndex: 0 | 1 | null): string {
  return teamIndex == null ? "" : `elias-team-${teamIndex}`;
}
