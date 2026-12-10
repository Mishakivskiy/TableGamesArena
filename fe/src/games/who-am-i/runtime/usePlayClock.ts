"use client";

import { useEffect, useRef, useState } from "react";
import type { Game } from "../engine";
import { playWhoAmISound } from "./audio";

const PULSE_MS = 100;
const TICK_FROM_SEC = 5;

/** The next engine deadline for clock-driven phases, or null when idle. */
export function nextDeadline(game: Game): number | null {
  const turn = game.turn;
  if (!turn) return null;
  switch (game.phase) {
    case "COUNTDOWN":
      return turn.countdownEndsAt ?? null;
    case "FLASH":
      return turn.flash?.until ?? null;
    case "ACTIVE":
      // Last word has no deadline — player finishes the card by tilt/tap.
      return turn.lastWord ? null : turn.endsAt;
    default:
      return null;
  }
}

function isClockPhase(phase: Game["phase"]): boolean {
  return phase === "COUNTDOWN" || phase === "ACTIVE" || phase === "FLASH";
}

/**
 * Drives `tick` commands and cue sounds while a turn is running.
 *
 * One interval spans COUNTDOWN → ACTIVE ⇄ FLASH so it is not torn down on
 * every card. A tick is dispatched only once a deadline is reached, because
 * every dispatch produces a new Game object and a re-render.
 */
export function usePlayClock(
  game: Game,
  onTick: (now: number) => void,
): number {
  const [now, setNow] = useState(() =>
    typeof performance === "undefined" ? 0 : performance.now(),
  );
  const gameRef = useRef(game);
  gameRef.current = game;
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const running = isClockPhase(game.phase);

  useEffect(() => {
    if (!running) return;

    let dispatchedFor: number | null = null;
    let lastCue: string | null = null;

    const pulse = () => {
      const g = gameRef.current;
      const t = performance.now();
      setNow(t);

      const deadline = nextDeadline(g);
      if (deadline == null) return;

      if (t >= deadline) {
        if (dispatchedFor !== deadline) {
          dispatchedFor = deadline;
          onTickRef.current(t);
        }
        return;
      }

      if (!g.settings.sound || !g.turn) return;
      if (g.phase === "COUNTDOWN") {
        // The engine plays the first beep when the countdown starts.
        const sec = Math.ceil((deadline - t) / 1000);
        const key = `c:${g.turn.id}:${sec}`;
        if (lastCue === null) lastCue = key;
        if (key !== lastCue) {
          lastCue = key;
          playWhoAmISound("countdown", false);
        }
        return;
      }
      const sec = Math.ceil((g.turn.endsAt - t) / 1000);
      if (sec > 0 && sec <= TICK_FROM_SEC) {
        const key = `t:${g.turn.id}:${sec}`;
        if (key !== lastCue) {
          lastCue = key;
          playWhoAmISound("tick", false);
        }
      }
    };

    pulse();
    const id = window.setInterval(pulse, PULSE_MS);
    return () => window.clearInterval(id);
  }, [running]);

  return now;
}
