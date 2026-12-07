import type { Game } from "../engine";

export const SAVE_KEY = "tga:elias:game:v1";

export type SavedEnvelope = {
  schemaVersion: 1;
  savedAt: number;
  monoAt: number;
  wallAt: number;
  remainingMs?: number;
  game: Game;
};

export function loadSavedGame(): SavedEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedEnvelope;
    if (parsed.schemaVersion !== 1 || !parsed.game) return null;
    if (parsed.game.schemaVersion !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGame(
  game: Game,
  opts?: { remainingMs?: number; monoAt?: number },
): { ok: boolean; blocked?: boolean } {
  if (typeof window === "undefined") return { ok: false };
  const envelope: SavedEnvelope = {
    schemaVersion: 1,
    savedAt: Date.now(),
    monoAt: opts?.monoAt ?? 0,
    wallAt: Date.now(),
    remainingMs: opts?.remainingMs,
    game,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch {
    return { ok: false, blocked: true };
  }
}

export function clearSavedGame(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

/** Prepare a restored game: re-arm timers from remainingMs; mid word-timer → hand-off. */
export function reviveSavedGame(
  envelope: SavedEnvelope,
  nowMono: number,
): Game {
  let game = envelope.game;

  if (
    (game.phase === "WORD_ACTIVE" || game.phase === "TURN_ACTIVE") &&
    game.turn
  ) {
    const rules = game.rounds[game.roundIndex];
    if (rules?.mode === "WORD_TIMER" || game.phase === "WORD_ACTIVE") {
      // B2: resume at hand-off; word unscored / not guessed
      game = {
        ...game,
        phase: "HAND_OFF",
        turn: {
          ...game.turn,
          card: null,
          endsAt: undefined,
          pausedRemainingMs: undefined,
          countdownEndsAt: undefined,
        },
      };
    } else if (envelope.remainingMs != null) {
      game = {
        ...game,
        turn: {
          ...game.turn,
          endsAt: nowMono + envelope.remainingMs,
          pausedRemainingMs: undefined,
        },
      };
    } else if (game.turn.pausedRemainingMs != null) {
      // leave paused for UI resume prompt
    }
  }

  if (game.phase === "COUNTDOWN" && game.turn) {
    game = {
      ...game,
      phase: "TURN_READY",
      turn: {
        ...game.turn,
        countdownEndsAt: undefined,
        pausedRemainingMs: undefined,
      },
    };
  }

  return game;
}
