"use client";

import { useCallback, useRef, useState } from "react";
import {
  applyAndSyncCounter,
  createLobbyGame,
  createSeededRandom,
  excludeUsed,
  filterByDifficulty,
  type Command,
  type Effect,
  type Game,
  type PoolItem,
  type Settings,
} from "../engine";
import { loadPacks } from "../packs/loader";
import {
  clearUsedForPack,
  loadUsedMap,
  markUsed,
  unmarkUsed,
} from "../storage/usedCards";
import { playWhoAmISound, unlockAudio } from "./audio";

function newSeed(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `seed-${Date.now()}-${Math.random()}`;
}

function vibrate(ms: number | number[]): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* iOS / denied */
  }
}

export function useWhoAmIGame() {
  const [game, setGame] = useState<Game>(() => createLobbyGame());
  const [pool, setPool] = useState<PoolItem[]>([]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deckNotice, setDeckNotice] = useState(false);
  const [difficultyExpanded, setDifficultyExpanded] = useState(false);
  const gameRef = useRef(game);
  const poolRef = useRef(pool);
  gameRef.current = game;
  poolRef.current = pool;

  const handleEffects = useCallback((effects: Effect[], g: Game) => {
    for (const e of effects) {
      if (e.kind === "sound") {
        playWhoAmISound(e.name, !g.settings.sound);
      } else if (e.kind === "vibrate" && g.settings.vibration) {
        vibrate(e.ms);
      } else if (e.kind === "markUsed") {
        markUsed(e.packId, e.packVersion, e.entryId);
      } else if (e.kind === "returnToDeck") {
        unmarkUsed(e.packId, e.packVersion, e.entryId);
      } else if (e.kind === "deckReshuffled") {
        setDeckNotice(true);
        for (const p of poolRef.current) {
          clearUsedForPack(p.packId, p.packVersion);
        }
      }
    }
  }, []);

  const dispatch = useCallback(
    (cmd: Command) => {
      const current = gameRef.current;
      const random = createSeededRandom(
        current.seed || "lobby",
        current.rngCounter,
      );
      const result = applyAndSyncCounter(current, cmd, {
        now:
          "now" in cmd && typeof cmd.now === "number"
            ? cmd.now
            : performance.now(),
        random,
        pool: poolRef.current,
      });
      gameRef.current = result.game;
      setGame(result.game);
      handleEffects(result.effects, result.game);
    },
    [handleEffects],
  );

  const startNew = useCallback(
    async (settings: Settings) => {
      setStarting(true);
      setError(null);
      setDeckNotice(false);
      setDifficultyExpanded(false);
      try {
        await unlockAudio();
        const packs = await loadPacks(settings.packIds);
        const used = loadUsedMap(
          packs.map((p) => ({ id: p.id, version: p.version })),
        );
        const raw: PoolItem[] = [];
        for (const pack of packs) {
          for (const card of pack.entries) {
            raw.push({
              packId: pack.id,
              packName: pack.name,
              packVersion: pack.version,
              card,
            });
          }
        }
        const filtered = filterByDifficulty(raw, settings.difficulty, 20);
        setDifficultyExpanded(filtered.expanded);
        let available = excludeUsed(filtered.items, used);
        if (available.length === 0) {
          for (const pack of packs) {
            clearUsedForPack(pack.id, pack.version);
          }
          available = filtered.items;
          setDeckNotice(true);
        }
        setPool(available);
        poolRef.current = available;

        const seed = newSeed();
        const random = createSeededRandom(seed, 0);
        const lobby = createLobbyGame(settings, performance.now());
        const started = applyAndSyncCounter(
          lobby,
          { type: "start", now: performance.now(), seed, gameId: seed },
          { now: performance.now(), random, pool: available },
        );
        gameRef.current = started.game;
        setGame(started.game);
        handleEffects(started.effects, started.game);
      } catch (err) {
        setError(err instanceof Error ? err.message : "start failed");
      } finally {
        setStarting(false);
      }
    },
    [handleEffects],
  );

  const backToLobby = useCallback(() => {
    dispatch({ type: "backToLobby" });
    setDeckNotice(false);
  }, [dispatch]);

  return {
    game,
    starting,
    error,
    deckNotice,
    difficultyExpanded,
    dismissDeckNotice: () => setDeckNotice(false),
    dispatch,
    startNew,
    backToLobby,
  };
}
