"use client";

import { useEffect, useRef, useState } from "react";
import type { Game } from "../engine";

type DeadlineSnapshot = {
  phase: Game["phase"];
  endsAt?: number;
  countdownEndsAt?: number;
  pausedRemainingMs?: number;
  lastWord?: boolean;
};

function snapshotOf(game: Game | null): DeadlineSnapshot | null {
  if (!game) return null;
  return {
    phase: game.phase,
    endsAt: game.turn?.endsAt,
    countdownEndsAt: game.turn?.countdownEndsAt,
    pausedRemainingMs: game.turn?.pausedRemainingMs,
    lastWord: game.turn?.lastWord,
  };
}

function remainingFrom(snap: DeadlineSnapshot, now: number): number | null {
  if (snap.pausedRemainingMs != null) return snap.pausedRemainingMs;
  if (snap.lastWord) return null;
  if (snap.phase === "COUNTDOWN" && snap.countdownEndsAt != null) {
    return Math.max(0, snap.countdownEndsAt - now);
  }
  if (
    (snap.phase === "TURN_ACTIVE" || snap.phase === "WORD_ACTIVE") &&
    snap.endsAt != null
  ) {
    return Math.max(0, snap.endsAt - now);
  }
  return null;
}

function isClockRunning(snap: DeadlineSnapshot): boolean {
  if (snap.pausedRemainingMs != null) return false;
  if (snap.lastWord) return false;
  if (snap.phase === "COUNTDOWN" && snap.countdownEndsAt != null) return true;
  if (
    (snap.phase === "TURN_ACTIVE" ||
      snap.phase === "WORD_ACTIVE" ||
      snap.phase === "WORD_HIDDEN" ||
      snap.phase === "WORD_DONE") &&
    snap.endsAt != null
  ) {
    return true;
  }
  return false;
}

/**
 * Display + tick driver for deadline timers.
 *
 * Important for mobile: the animation loop must NOT restart on every `game`
 * identity change (Guessed/Skip). Only deadline fields matter. Updates are
 * throttled so React isn't re-rendering 60×/s on the phone.
 */
export function useDeadlineTimer(
  game: Game | null,
  onTick: (now: number) => void,
  enabled: boolean,
): number | null {
  const [remaining, setRemaining] = useState<number | null>(null);
  const snapRef = useRef<DeadlineSnapshot | null>(null);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  // Keep deadline fields in a ref without tearing down the clock loop.
  useEffect(() => {
    snapRef.current = snapshotOf(game);
  }, [
    game,
    game?.phase,
    game?.turn?.endsAt,
    game?.turn?.countdownEndsAt,
    game?.turn?.pausedRemainingMs,
    game?.turn?.lastWord,
  ]);

  useEffect(() => {
    if (!enabled) {
      setRemaining(null);
      return;
    }

    const snap = snapRef.current;
    if (!snap || !isClockRunning(snap)) {
      setRemaining(snap ? remainingFrom(snap, performance.now()) : null);
      return;
    }

    let alive = true;
    let lastUi = 0;
    let lastTick = 0;
    let intervalId = 0;

    const pulse = () => {
      if (!alive) return;
      const current = snapRef.current;
      if (!current || !isClockRunning(current)) {
        setRemaining(
          current ? remainingFrom(current, performance.now()) : null,
        );
        return;
      }

      const now = performance.now();
      const next = remainingFrom(current, now);

      // UI: ~8 Hz normally, ~10 Hz in the last 5 s (smoother without 60fps React).
      const uiEvery = next != null && next <= 5000 ? 100 : 125;
      if (now - lastUi >= uiEvery) {
        lastUi = now;
        setRemaining(next);
      }

      if (now - lastTick >= 100) {
        lastTick = now;
        onTickRef.current(now);
      }
    };

    // Seed immediately so the bar doesn't sit on a stale value.
    setRemaining(remainingFrom(snap, performance.now()));
    pulse();

    // setInterval survives brief rAF pauses better on iOS Safari; also tick on
    // rAF when the browser is painting so the bar stays smooth when it can.
    intervalId = window.setInterval(pulse, 100);
    let raf = 0;
    const rafLoop = () => {
      pulse();
      raf = requestAnimationFrame(rafLoop);
    };
    raf = requestAnimationFrame(rafLoop);

    return () => {
      alive = false;
      window.clearInterval(intervalId);
      cancelAnimationFrame(raf);
    };
  }, [
    enabled,
    // Restart only when the actual deadline / phase changes — not on every game object.
    game?.phase,
    game?.turn?.endsAt,
    game?.turn?.countdownEndsAt,
    game?.turn?.pausedRemainingMs,
    game?.turn?.lastWord,
  ]);

  return remaining;
}
