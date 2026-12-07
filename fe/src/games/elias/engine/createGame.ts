import {
  buildRoundPlan,
  defaultSettings,
  normalizeEnabledRounds,
  validateSettings,
} from "./rules";
import { buildPlayers } from "./turns";
import type { Game, Settings } from "./types";
import { EngineError } from "./types";

function finalizeSettings(partial?: Partial<Settings>): Settings {
  const settings: Settings = { ...defaultSettings(), ...partial };
  if (partial?.players) settings.players = partial.players;
  if (partial?.teamNames) settings.teamNames = partial.teamNames;
  if (partial?.excludeFlags) settings.excludeFlags = partial.excludeFlags;
  // Only honor explicitly passed enabledRounds / drawingEnabled so legacy
  // `drawingEnabled: false` still drops DRAWING even when defaults list all rounds.
  settings.enabledRounds = normalizeEnabledRounds(
    partial?.enabledRounds,
    partial?.drawingEnabled,
  );
  settings.drawingEnabled = settings.enabledRounds.includes("DRAWING");
  return settings;
}

export function createLobbyGame(
  partial?: Partial<Settings>,
  now = 0,
): Game {
  const settings = finalizeSettings(partial);

  const { players, teams } = buildPlayers(settings);

  return {
    schemaVersion: 1,
    id: "lobby",
    seed: "",
    rngCounter: 0,
    settings,
    rounds: buildRoundPlan(settings),
    roundIndex: 0,
    startTeam: 0,
    turnIndex: 0,
    turnOrder: [],
    phase: "LOBBY",
    teams,
    players,
    turn: null,
    decks: {},
    usedIds: [],
    scoreLog: [],
    packVersions: {},
    startedAt: now,
    updatedAt: now,
  };
}

export function assertValidForStart(settings: Settings): void {
  const err = validateSettings(settings);
  if (err) throw new EngineError("INVALID_SETTINGS", err);
}
