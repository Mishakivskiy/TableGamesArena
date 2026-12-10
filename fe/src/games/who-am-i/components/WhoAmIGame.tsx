"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWakeLock } from "@/games/elias/runtime/useWakeLock";
import { useT } from "@/shared/i18n";
import {
  EngineError,
  type Command,
  type EngineErrorCode,
  type Phase,
  type Settings,
} from "../engine";
import { unlockAudio } from "../runtime/audio";
import {
  enterLandscapeFullscreen,
  exitLandscapeFullscreen,
  usePortrait,
} from "../runtime/landscape";
import { useWhoAmIGame } from "../runtime/useGame";
import { usePlayClock } from "../runtime/usePlayClock";
import {
  requestMotionPermission,
  useTiltControl,
} from "../runtime/useTiltControl";
import { Forehead, HandOff } from "./HandOff";
import type { WhoAmIDispatch } from "./helpers";
import { Lobby } from "./Lobby";
import { PlayStage } from "./PlayStage";
import { Result } from "./Result";
import { TurnReview } from "./TurnReview";

/** Phases outside an active party: no wake lock, no fullscreen. */
const IDLE_PHASES: ReadonlySet<Phase> = new Set(["LOBBY", "RESULT", "GAME_END"]);
/** Fullscreen card stage; banners would cover the card. */
const IN_PLAY: ReadonlySet<Phase> = new Set(["COUNTDOWN", "ACTIVE", "FLASH"]);

type WhoAmIGameProps = {
  /** When embedded in the Elias PWA hub — stay in standalone, don’t navigate away. */
  onBackToHub?: () => void;
};

export function WhoAmIGame({ onBackToHub }: WhoAmIGameProps) {
  const t = useT();
  const {
    game,
    starting,
    error,
    deckNotice,
    difficultyExpanded,
    dismissDeckNotice,
    dispatch: engineDispatch,
    startNew,
    backToLobby,
  } = useWhoAmIGame();
  const [engineError, setEngineError] = useState<EngineErrorCode | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;

  /** Run an engine call; double taps / racing timers raise WRONG_PHASE silently. */
  const guard = useCallback((run: () => void) => {
    try {
      run();
      setEngineError(null);
    } catch (err) {
      if (err instanceof EngineError) {
        if (err.code !== "WRONG_PHASE") setEngineError(err.code);
        return;
      }
      throw err;
    }
  }, []);

  const dispatch = useCallback<WhoAmIDispatch>(
    (cmd: Command) => guard(() => engineDispatch(cmd)),
    [engineDispatch, guard],
  );

  const onTick = useCallback(
    (now: number) => dispatch({ type: "tick", now }),
    [dispatch],
  );
  const now = usePlayClock(game, onTick);

  const tiltEnabled = game.settings.controlMode !== "tap";
  const tilt = useTiltControl({
    active: game.phase === "ACTIVE" || game.phase === "FLASH",
    enabled: tiltEnabled,
    onOutcome: (outcome) => {
      if (gameRef.current.phase !== "ACTIVE") return;
      dispatch({ type: outcome, now: performance.now() });
    },
  });
  const showTapZones = game.settings.controlMode !== "tilt" || tilt.forceTap;

  const portrait = usePortrait();
  const idle = IDLE_PHASES.has(game.phase);
  useWakeLock(!idle);

  useEffect(() => {
    if (idle) exitLandscapeFullscreen();
  }, [idle]);

  const start = useCallback(
    async (settings: Settings) => {
      // Both must be requested synchronously inside the tap (iOS).
      const motion =
        settings.controlMode !== "tap" ? requestMotionPermission() : null;
      const audio = unlockAudio();
      await Promise.all([motion, audio]);
      await startNew(settings);
    },
    [startNew],
  );

  const toLobby = useCallback(() => guard(backToLobby), [guard, backToLobby]);

  const foreheadReady = () => {
    void enterLandscapeFullscreen();
    dispatch({ type: "foreheadAck" });
  };

  function renderScreen() {
    switch (game.phase) {
      case "LOBBY":
        return (
          <Lobby
            starting={starting}
            error={error}
            onStart={start}
            onBackToHub={onBackToHub}
          />
        );

      case "HAND_OFF":
        return (
          <HandOff
            game={game}
            onContinue={() => dispatch({ type: "handOffAck" })}
            onBack={toLobby}
          />
        );

      case "FOREHEAD":
        return (
          <Forehead
            tiltEnabled={tiltEnabled}
            onReady={foreheadReady}
            onBack={toLobby}
          />
        );

      case "COUNTDOWN":
      case "ACTIVE":
      case "FLASH":
        return (
          <PlayStage
            game={game}
            now={now}
            portrait={portrait}
            showTapZones={showTapZones}
            onGuessed={() => dispatch({ type: "guessed", now: performance.now() })}
            onSkipped={() => dispatch({ type: "skipped", now: performance.now() })}
            onRecalibrate={tiltEnabled && !tilt.forceTap ? tilt.recalibrate : undefined}
          />
        );

      case "TURN_REVIEW":
        return <TurnReview game={game} dispatch={dispatch} />;

      case "RESULT":
      case "GAME_END":
        return (
          <Result
            game={game}
            starting={starting}
            onPlayAgain={() => void start(game.settings)}
            onLobby={toLobby}
          />
        );

      default:
        return null;
    }
  }

  const showBanners = game.phase !== "LOBBY" && !IN_PLAY.has(game.phase);

  return (
    <div className="whoami-game">
      {showBanners && deckNotice ? (
        <div className="elias-banner whoami-banner">
          <span className="notice">{t("whoAmI.deck.reshuffled")}</span>
          <button type="button" className="btn secondary" onClick={dismissDeckNotice}>
            ×
          </button>
        </div>
      ) : null}
      {game.phase === "HAND_OFF" && difficultyExpanded ? (
        <p className="notice">{t("whoAmI.lobby.difficultyExpanded")}</p>
      ) : null}
      {engineError ? (
        <div className="elias-banner">
          <span className="error">
            {engineError === "DECK_EMPTY"
              ? t("elias.errors.packLoad")
              : t("elias.errors.generic")}
          </span>
        </div>
      ) : null}

      <div className="elias-screen">{renderScreen()}</div>
    </div>
  );
}
