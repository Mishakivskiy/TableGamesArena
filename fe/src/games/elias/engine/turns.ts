import type { Game, Player, Settings, Team } from "./types";

export function buildPlayers(settings: Settings): {
  players: Player[];
  teams: [Team, Team];
} {
  const players: Player[] = [];
  const teamPlayerIds: [string[], string[]] = [[], []];

  for (const teamIndex of [0, 1] as const) {
    settings.players[teamIndex].forEach((name, seat) => {
      const id = `t${teamIndex}-s${seat}`;
      players.push({
        id,
        name: name.trim(),
        teamIndex,
        seat,
        turnsPlayed: 0,
      });
      teamPlayerIds[teamIndex].push(id);
    });
  }

  const teams: [Team, Team] = [
    {
      index: 0,
      name: settings.teamNames[0].trim() || "Team Blue",
      playerIds: teamPlayerIds[0],
      explainerCursor: 0,
      score: 0,
    },
    {
      index: 1,
      name: settings.teamNames[1].trim() || "Team Orange",
      playerIds: teamPlayerIds[1],
      explainerCursor: 0,
      score: 0,
    },
  ];

  return { players, teams };
}

/**
 * Turn order for a round.
 * 1v1: A, B, A, B (each player twice)
 * 2v2: A1, B1, A2, B2
 * 3v3: A1, B1, A2, B2, A3, B3
 * Letters swapped if startTeam = 1.
 */
export function buildTurnOrder(
  format: Settings["format"],
  teams: [Team, Team],
  startTeam: 0 | 1,
): Array<{ playerId: string; teamIndex: 0 | 1 }> {
  const first = startTeam;
  const second: 0 | 1 = startTeam === 0 ? 1 : 0;
  const a = teams[first].playerIds;
  const b = teams[second].playerIds;

  if (format === "1v1") {
    const a0 = a[0]!;
    const b0 = b[0]!;
    return [
      { playerId: a0, teamIndex: first },
      { playerId: b0, teamIndex: second },
      { playerId: a0, teamIndex: first },
      { playerId: b0, teamIndex: second },
    ];
  }

  const order: Array<{ playerId: string; teamIndex: 0 | 1 }> = [];
  const n = a.length;
  for (let i = 0; i < n; i += 1) {
    order.push({ playerId: a[i]!, teamIndex: first });
    order.push({ playerId: b[i]!, teamIndex: second });
  }
  return order;
}

export function currentTurnSlot(game: Game) {
  return game.turnOrder[game.turnIndex] ?? null;
}

export function scoringTeamIndex(
  game: Game,
  explainerTeamIndex: 0 | 1,
): 0 | 1 {
  if (
    game.settings.format === "1v1" &&
    game.settings.oneVsOneScoring === "GUESSER"
  ) {
    return explainerTeamIndex === 0 ? 1 : 0;
  }
  return explainerTeamIndex;
}
