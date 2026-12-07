"use client";

import { useEffect, useState } from "react";
import type { Game } from "../engine";
import { selectRemainingMs } from "../engine";

/** Drives tick commands and exposes remaining ms for display. */
export function useDeadlineTimer(
  game: Game | null,
  onTick: (now: number) => void,
  enabled: boolean,
): number | null {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!game || !enabled) {
      setRemaining(null);
      return;
    }

    const active =
      game.phase === "COUNTDOWN" ||
      game.phase === "TURN_ACTIVE" ||
      game.phase === "WORD_ACTIVE";

    if (!active || game.turn?.pausedRemainingMs != null) {
      setRemaining(
        game.turn?.pausedRemainingMs ??
          selectRemainingMs(game, performance.now()),
      );
      return;
    }

    let raf = 0;
    let lastTick = 0;

    const loop = () => {
      const now = performance.now();
      setRemaining(selectRemainingMs(game, now));
      if (now - lastTick >= 100) {
        lastTick = now;
        onTick(now);
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [
    game,
    game?.phase,
    game?.turn?.endsAt,
    game?.turn?.countdownEndsAt,
    game?.turn?.pausedRemainingMs,
    enabled,
    onTick,
  ]);

  return remaining;
}
