import {
  buildRoundPlan,
  defaultSettings,
  enabledRoundsFromCounts,
  normalizeEnabledRounds,
  normalizeRoundCounts,
  normalizeTabooForbiddenCount,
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

  const hasCounts =
    partial?.roundCounts != null &&
    Object.keys(partial.roundCounts).length > 0;

  if (hasCounts) {
    settings.roundCounts = normalizeRoundCounts(
      partial!.roundCounts,
      partial?.enabledRounds,
      partial?.drawingEnabled,
    );
    settings.enabledRounds = enabledRoundsFromCounts(settings.roundCounts);
  } else {
    // Legacy: only honor explicitly passed enabledRounds / drawingEnabled
    settings.enabledRounds = normalizeEnabledRounds(
      partial?.enabledRounds,
      partial?.drawingEnabled,
    );
    settings.roundCounts = normalizeRoundCounts(
      undefined,
      settings.enabledRounds,
      settings.drawingEnabled,
    );
  }
  settings.drawingEnabled = settings.enabledRounds.includes("DRAWING");
  settings.tabooForbiddenCount = normalizeTabooForbiddenCount(
    partial?.tabooForbiddenCount ?? settings.tabooForbiddenCount,
  );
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
