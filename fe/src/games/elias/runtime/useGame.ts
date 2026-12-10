"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyAndSyncCounter,
  buildRoundPlan,
  createLobbyGame,
  createSeededRandom,
  reconcileGameWithPacks,
  type Command,
  type Effect,
  type Game,
  type Pack,
  type Settings,
} from "../engine";
import { getCachedPacks, loadPack, prefetchPack } from "../packs/loader";
import {
  clearSavedGame,
  loadSavedGame,
  reviveSavedGame,
  saveGame,
  type SavedEnvelope,
} from "../storage/save";
import { playEliasSound, unlockAudio } from "./audio";
import { vibrate } from "./haptics";

function newSeed(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `seed-${Date.now()}-${Math.random()}`;
}

export type UseGameResult = {
  game: Game;
  packs: Record<string, Pack>;
  packError: string | null;
  saveBlocked: boolean;
  pendingResume: SavedEnvelope | null;
  showPausedOverlay: boolean;
  dispatch: (cmd: Command) => void;
  startNew: (settings?: Partial<Settings>) => Promise<void>;
  resumeSaved: () => Promise<void>;
  discardSaved: () => void;
  clearPausedOverlay: () => void;
  resumeFromPause: () => void;
  loadingPack: boolean;
};

export function useGame(): UseGameResult {
  const [game, setGame] = useState<Game>(() => createLobbyGame());
  const [packs, setPacks] = useState<Record<string, Pack>>({});
  const [packError, setPackError] = useState<string | null>(null);
  const [saveBlocked, setSaveBlocked] = useState(false);
  const [pendingResume, setPendingResume] = useState<SavedEnvelope | null>(null);
  const [showPausedOverlay, setShowPausedOverlay] = useState(false);
  const [loadingPack, setLoadingPack] = useState(false);
  const gameRef = useRef(game);
  const packsRef = useRef(packs);
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);
  useEffect(() => {
    packsRef.current = packs;
  }, [packs]);

  useEffect(() => {
    const saved = loadSavedGame();
    if (saved && saved.game.phase !== "LOBBY" && saved.game.phase !== "GAME_END") {
      setPendingResume(saved);
    }
  }, []);

  const persist = useCallback((g: Game) => {
    if (g.phase === "LOBBY" || g.phase === "GAME_END") {
      clearSavedGame();
      return;
    }
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      let remainingMs: number | undefined;
      const now = performance.now();
      if (g.turn?.endsAt != null) remainingMs = Math.max(0, g.turn.endsAt - now);
      else if (g.turn?.pausedRemainingMs != null) {
        remainingMs = g.turn.pausedRemainingMs;
      }
      const result = saveGame(g, { remainingMs, monoAt: now });
      setSaveBlocked(Boolean(result.blocked));
    }, 200);
  }, []);

  useEffect(() => {
    const flush = () => {
      const g = gameRef.current;
      if (g.phase === "LOBBY" || g.phase === "GAME_END") return;
      let remainingMs: number | undefined;
      const now = performance.now();
      if (g.turn?.endsAt != null) remainingMs = Math.max(0, g.turn.endsAt - now);
      else if (g.turn?.pausedRemainingMs != null) {
        remainingMs = g.turn.pausedRemainingMs;
      }
      saveGame(g, { remainingMs, monoAt: now });
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    return () => {
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  const handleEffects = useCallback(async (effects: Effect[], g: Game) => {
    for (const e of effects) {
      if (e.kind === "persist") persist(g);
      if (e.kind === "sound") {
        playEliasSound(e.name, !g.settings.sound);
      }
      if (e.kind === "vibrate") {
        vibrate(e.ms, g.settings.vibration);
      }
      if (e.kind === "needPack") {
        prefetchPack(e.packId);
      }
    }
  }, [persist]);

  const ensurePack = useCallback(async (packId: string) => {
    if (packsRef.current[packId]) return packsRef.current[packId]!;
    setLoadingPack(true);
    setPackError(null);
    try {
      const pack = await loadPack(packId);
      setPacks((prev) => {
        const next = { ...prev, [packId]: pack };
        packsRef.current = next;
        return next;
      });
      return pack;
    } catch (err) {
      setPackError(err instanceof Error ? err.message : "Pack load failed");
      throw err;
    } finally {
      setLoadingPack(false);
    }
  }, []);

  const dispatch = useCallback(
    (cmd: Command) => {
      const current = gameRef.current;
      const random = createSeededRandom(current.seed || "lobby", current.rngCounter);
      const result = applyAndSyncCounter(current, cmd, {
        now: "now" in cmd && typeof cmd.now === "number" ? cmd.now : performance.now(),
        random,
        packs: { ...getCachedPacks(), ...packsRef.current },
      });
      gameRef.current = result.game;
      setGame(result.game);
      void handleEffects(result.effects, result.game);

      if (result.game.phase === "GAME_END") {
        clearSavedGame();
      }
    },
    [handleEffects],
  );

  const startNew = useCallback(
    async (settings?: Partial<Settings>) => {
      await unlockAudio();
      clearSavedGame();
      setPendingResume(null);
      setShowPausedOverlay(false);

      let lobby = createLobbyGame(settings, performance.now());
      if (settings) {
        const random = createSeededRandom("lobby", 0);
        lobby = applyAndSyncCounter(
          lobby,
          { type: "configure", settings },
          { now: performance.now(), random, packs: {} },
        ).game;
      }
      // Belt-and-suspenders: plan must match settings.roundCounts after configure.
      {
        const plan = buildRoundPlan(lobby.settings);
        if (
          plan.length !== lobby.rounds.length ||
          plan.some((r, i) => r.kind !== lobby.rounds[i]?.kind)
        ) {
          lobby = { ...lobby, rounds: plan };
        }
      }

      const firstPackId = lobby.rounds[0]?.packId;
      if (firstPackId) {
        await ensurePack(firstPackId);
        const nextId = lobby.rounds[1]?.packId;
        if (nextId) prefetchPack(nextId);
      }

      const seed = newSeed();
      const random = createSeededRandom(seed, 0);
      const started = applyAndSyncCounter(
        lobby,
        { type: "start", now: performance.now(), seed, gameId: seed },
        {
          now: performance.now(),
          random,
          packs: { ...getCachedPacks(), ...packsRef.current },
        },
      );
      gameRef.current = started.game;
      setGame(started.game);
      void handleEffects(started.effects, started.game);
    },
    [ensurePack, handleEffects],
  );

  const resumeSaved = useCallback(async () => {
    const saved = pendingResume ?? loadSavedGame();
    if (!saved) return;
    await unlockAudio();
    setPendingResume(null);

    // Load packs referenced by decks / current round
    const packIds = new Set<string>([
      ...Object.keys(saved.game.decks),
      ...(saved.game.rounds[saved.game.roundIndex]
        ? [saved.game.rounds[saved.game.roundIndex]!.packId]
        : []),
      "elias-r5-very-hard",
    ]);
    for (const id of packIds) {
      try {
        await ensurePack(id);
      } catch {
        /* keep going; may fail later */
      }
    }

    const revived = reviveSavedGame(saved, performance.now());
    const packsNow = { ...getCachedPacks(), ...packsRef.current };
    const reconciled = reconcileGameWithPacks(revived, packsNow);
    gameRef.current = reconciled;
    setGame(reconciled);
    if (reconciled.turn?.pausedRemainingMs != null) {
      setShowPausedOverlay(true);
    }
  }, [ensurePack, pendingResume]);

  const discardSaved = useCallback(() => {
    clearSavedGame();
    setPendingResume(null);
    setGame(createLobbyGame());
  }, []);

  const clearPausedOverlay = useCallback(() => {
    setShowPausedOverlay(false);
  }, []);

  const resumeFromPause = useCallback(() => {
    setShowPausedOverlay(false);
    dispatch({ type: "resume", now: performance.now() });
  }, [dispatch]);

  // Prefetch when entering ROUND_INTRO
  useEffect(() => {
    if (game.phase !== "ROUND_INTRO") return;
    const next = game.rounds[game.roundIndex + 1];
    if (next) prefetchPack(next.packId);
    const current = game.rounds[game.roundIndex];
    if (current && !packs[current.packId]) {
      void ensurePack(current.packId);
    }
  }, [game.phase, game.roundIndex, game.rounds, packs, ensurePack]);

  return useMemo(
    () => ({
      game,
      packs,
      packError,
      saveBlocked,
      pendingResume,
      showPausedOverlay,
      dispatch,
      startNew,
      resumeSaved,
      discardSaved,
      clearPausedOverlay,
      resumeFromPause,
      loadingPack,
    }),
    [
      game,
      packs,
      packError,
      saveBlocked,
      pendingResume,
      showPausedOverlay,
      dispatch,
      startNew,
      resumeSaved,
      discardSaved,
      clearPausedOverlay,
      resumeFromPause,
      loadingPack,
    ],
  );
}
