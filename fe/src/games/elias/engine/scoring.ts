import type {
  CardOutcome,
  CardResult,
  Game,
  RoundRules,
  ScoreEvent,
  Team,
} from "./types";
import { scoringTeamIndex } from "./turns";

export function pointsForOutcome(
  rules: RoundRules,
  outcome: CardOutcome,
): number {
  switch (outcome) {
    case "GUESSED":
      return rules.points.guessed;
    case "SKIPPED":
      return rules.points.skipped;
    case "FORBIDDEN":
      return rules.points.forbidden ?? -1;
    case "NOT_GUESSED":
      return rules.points.notGuessed ?? 0;
    case "TIMEOUT_UNSCORED":
      return 0;
    default:
      return 0;
  }
}

export function recomputeTeamScores(game: Game): [Team, Team] {
  const totals: [number, number] = [0, 0];
  for (const ev of game.scoreLog) {
    totals[ev.teamIndex] += ev.delta;
  }
  return [
    { ...game.teams[0], score: totals[0] },
    { ...game.teams[1], score: totals[1] },
  ];
}

export function appendScoreEvent(
  game: Game,
  partial: Omit<ScoreEvent, "id">,
): Game {
  const ev: ScoreEvent = {
    ...partial,
    id: `se-${game.scoreLog.length}-${partial.entryId ?? "x"}`,
  };
  const scoreLog = [...game.scoreLog, ev];
  const teams = recomputeTeamScores({ ...game, scoreLog });
  return { ...game, scoreLog, teams };
}

export function removeScoreEventsForTurn(game: Game, turnId: string): Game {
  const scoreLog = game.scoreLog.filter((e) => e.turnId !== turnId);
  const teams = recomputeTeamScores({ ...game, scoreLog });
  return { ...game, scoreLog, teams };
}

export function scoreCardResult(
  game: Game,
  rules: RoundRules,
  result: CardResult,
  turnId: string,
  teamIndex: 0 | 1,
): Game {
  if (result.points === 0 && result.outcome === "TIMEOUT_UNSCORED") {
    return game;
  }
  const scoredTeam = scoringTeamIndex(game, teamIndex);
  return appendScoreEvent(game, {
    roundNumber: rules.number,
    turnId,
    teamIndex: scoredTeam,
    delta: result.points,
    reason: result.outcome,
    entryId: result.entryId,
  });
}

export function roundScores(game: Game): Record<number, [number, number]> {
  const out: Record<number, [number, number]> = {};
  for (const ev of game.scoreLog) {
    const row = out[ev.roundNumber] ?? [0, 0];
    row[ev.teamIndex] += ev.delta;
    out[ev.roundNumber] = row;
  }
  return out;
}

export function totals(game: Game): [number, number] {
  return [game.teams[0].score, game.teams[1].score];
}
