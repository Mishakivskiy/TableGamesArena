import type { ControlMode, DifficultyMode, Settings, TeamMode } from "../engine/types";

const KEY = "whoami:lobby-settings:v1";

export const DEFAULT_PACK_IDS = [
  "whoami-people-world",
  "whoami-people-ua",
  "whoami-animals",
  "whoami-cartoons",
  "whoami-films",
] as const;

export const TURN_SECONDS_OPTIONS = [30, 45, 60, 90, 120] as const;

export type LobbyDraft = {
  packIds: string[];
  difficulty: DifficultyMode;
  controlMode: ControlMode;
  teamMode: TeamMode;
  teamNames: [string, string];
  players: [string[], string[]] | string[];
  turnSeconds: Settings["turnSeconds"];
  turnsPerSide: number;
  sound: boolean;
  vibration: boolean;
};

export function defaultLobbyDraft(): LobbyDraft {
  return {
    packIds: [...DEFAULT_PACK_IDS],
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

export function loadLobbyDraft(): LobbyDraft {
  const base = defaultLobbyDraft();
  if (typeof window === "undefined") return base;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LobbyDraft>;
    return {
      ...base,
      ...parsed,
      packIds:
        Array.isArray(parsed.packIds) && parsed.packIds.length > 0
          ? parsed.packIds.filter((x): x is string => typeof x === "string")
          : base.packIds,
      teamNames: Array.isArray(parsed.teamNames)
        ? [
            String(parsed.teamNames[0] ?? base.teamNames[0]),
            String(parsed.teamNames[1] ?? base.teamNames[1]),
          ]
        : base.teamNames,
    };
  } catch {
    return base;
  }
}

export function saveLobbyDraft(draft: LobbyDraft): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

export function draftToSettings(draft: LobbyDraft): Settings {
  return {
    packIds: draft.packIds,
    difficulty: draft.difficulty,
    controlMode: draft.controlMode,
    teamMode: draft.teamMode,
    teamNames: draft.teamNames,
    players: draft.players,
    turnSeconds: draft.turnSeconds,
    turnsPerSide: Math.max(1, Math.min(6, Math.floor(draft.turnsPerSide))),
    sound: draft.sound,
    vibration: draft.vibration,
  };
}
