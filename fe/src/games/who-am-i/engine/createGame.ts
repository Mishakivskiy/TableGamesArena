import type { Game, PlayerSeat, Settings, Team } from "./types";
import { EngineError } from "./types";

export const COUNTDOWN_MS = 3000;
export const FLASH_MS = 400;

export function defaultSettings(): Settings {
  return {
    packIds: [
      "whoami-people-world",
      "whoami-people-ua",
      "whoami-animals",
      "whoami-cartoons",
      "whoami-films",
    ],
    difficulty: "mix",
    controlMode: "both",
    teamMode: "teams",
    teamNames: ["Сині", "Помаранчеві"],
    players: [
      ["", ""],
      ["", ""],
    ],
    turnSeconds: 60,
    turnsPerSide: 1,
    sound: true,
    vibration: true,
  };
}

export function validateSettings(settings: Settings): string | null {
  if (!settings.packIds.length) return "Select at least one category";
  if (settings.teamMode === "teams") {
    const players = settings.players as [string[], string[]];
    if (!Array.isArray(players[0]) || !Array.isArray(players[1])) {
      return "Teams required";
    }
    if (players[0].length === 0 || players[0].length !== players[1].length) {
      return "Equal teams required";
    }
    if (
      players[0].some((n) => !n.trim()) ||
      players[1].some((n) => !n.trim())
    ) {
      return "Player names required";
    }
  } else {
    const players = settings.players as string[];
    if (!Array.isArray(players) || players.length < 2) {
      return "At least 2 players";
    }
    if (players.some((n) => !String(n).trim())) {
      return "Player names required";
    }
  }
  return null;
}

export function assertValidForStart(settings: Settings): void {
  const err = validateSettings(settings);
  if (err) throw new EngineError("INVALID_SETTINGS", err);
}

export function buildSeats(settings: Settings): {
  seats: PlayerSeat[];
  teams: [Team, Team] | null;
} {
  if (settings.teamMode === "ffa") {
    const names = settings.players as string[];
    const seats = names.map((name, i) => ({
      id: `p${i}`,
      name: name.trim(),
      teamIndex: null as null,
    }));
    return { seats, teams: null };
  }

  const players = settings.players as [string[], string[]];
  const seats: PlayerSeat[] = [];
  const team0Ids: string[] = [];
  const team1Ids: string[] = [];
  players[0].forEach((name, i) => {
    const id = `t0p${i}`;
    seats.push({ id, name: name.trim(), teamIndex: 0 });
    team0Ids.push(id);
  });
  players[1].forEach((name, i) => {
    const id = `t1p${i}`;
    seats.push({ id, name: name.trim(), teamIndex: 1 });
    team1Ids.push(id);
  });
  const teams: [Team, Team] = [
    {
      name: settings.teamNames[0].trim() || "Сині",
      score: 0,
      playerIds: team0Ids,
    },
    {
      name: settings.teamNames[1].trim() || "Помаранчеві",
      score: 0,
      playerIds: team1Ids,
    },
  ];
  return { seats, teams };
}

/** Interleave teams or cycle FFA seats × turnsPerSide. */
export function buildTurnOrder(
  seats: PlayerSeat[],
  teams: [Team, Team] | null,
  turnsPerSide: number,
  startTeam: 0 | 1,
): number[] {
  const n = Math.max(1, turnsPerSide);
  if (!teams) {
    const order: number[] = [];
    for (let r = 0; r < n; r += 1) {
      for (let i = 0; i < seats.length; i += 1) order.push(i);
    }
    return order;
  }

  const byTeam: [number[], number[]] = [[], []];
  seats.forEach((s, i) => {
    if (s.teamIndex === 0) byTeam[0].push(i);
    if (s.teamIndex === 1) byTeam[1].push(i);
  });

  const order: number[] = [];
  const cursor: [number, number] = [0, 0];
  for (let r = 0; r < n; r += 1) {
    for (let t = 0; t < 2; t += 1) {
      const team = ((startTeam + t) % 2) as 0 | 1;
      const list = byTeam[team];
      if (!list.length) continue;
      const seat = list[cursor[team] % list.length]!;
      cursor[team] += 1;
      order.push(seat);
    }
  }
  return order;
}

export function createLobbyGame(
  partial?: Partial<Settings>,
  now = 0,
): Game {
  const settings: Settings = { ...defaultSettings(), ...partial };
  if (partial?.players) settings.players = partial.players;
  if (partial?.teamNames) settings.teamNames = partial.teamNames;
  if (partial?.packIds) settings.packIds = partial.packIds;

  const { seats, teams } = buildSeats(settings);

  return {
    schemaVersion: 1,
    id: "lobby",
    seed: "",
    rngCounter: 0,
    settings,
    phase: "LOBBY",
    seats,
    scores: seats.map(() => 0),
    teams,
    turnOrder: [],
    turnIndex: 0,
    turnsTotal: 0,
    turn: null,
    deck: [],
    deckReshuffled: false,
    startedAt: now,
    updatedAt: now,
  };
}

export function touch(game: Game, now: number): Game {
  return { ...game, updatedAt: now };
}
