"use client";

import { useEffect } from "react";
import type { Game } from "../engine";

type PauseFns = {
  pause: (now: number) => void;
  /** UI should show "Paused — tap to resume" when this becomes true. */
  onHiddenPause?: () => void;
};

/** Pause the engine when the tab is hidden during a timed phase. */
export function useVisibilityPause(game: Game | null, fns: PauseFns): void {
  useEffect(() => {
    if (!game) return;

    const handler = () => {
      if (document.visibilityState !== "hidden") return;
      const timed =
        game.phase === "TURN_ACTIVE" ||
        game.phase === "WORD_ACTIVE" ||
        game.phase === "WORD_HIDDEN" ||
        game.phase === "WORD_DONE" ||
        game.phase === "COUNTDOWN";
      if (!timed) return;
      fns.pause(performance.now());
      fns.onHiddenPause?.();
    };

    document.addEventListener("visibilitychange", handler);
    window.addEventListener("pagehide", handler);
    return () => {
      document.removeEventListener("visibilitychange", handler);
      window.removeEventListener("pagehide", handler);
    };
  }, [game, fns]);
}
