"use client";

import type { ReactNode } from "react";
import { useT } from "@/shared/i18n";
import type { Game } from "../engine";

type PlayStageProps = {
  game: Game;
  /** performance.now() from the play clock. */
  now: number;
  portrait: boolean;
  showTapZones: boolean;
  onGuessed: () => void;
  onSkipped: () => void;
  onRecalibrate?: () => void;
};

/** Fullscreen landscape stage for COUNTDOWN, ACTIVE and FLASH. */
export function PlayStage({
  game,
  now,
  portrait,
  showTapZones,
  onGuessed,
  onSkipped,
  onRecalibrate,
}: PlayStageProps) {
  const t = useT();
  const turn = game.turn;
  if (!turn) return null;

  const lastWord = Boolean(turn.lastWord);
  const remainingSec = lastWord
    ? 0
    : Math.max(0, Math.ceil((turn.endsAt - now) / 1000));
  const lowTime =
    !lastWord && game.phase !== "COUNTDOWN" && remainingSec <= 5;

  let body: ReactNode = null;
  if (game.phase === "COUNTDOWN") {
    const sec = Math.max(
      1,
      Math.ceil(((turn.countdownEndsAt ?? now) - now) / 1000),
    );
    body = (
      <div className="whoami-countdown" role="timer" aria-live="assertive">
        <span key={sec}>{sec}</span>
      </div>
    );
  } else if (game.phase === "FLASH" && turn.flash) {
    const guessed = turn.flash.outcome === "GUESSED";
    body = (
      <div
        className={`whoami-flash ${guessed ? "is-guessed" : "is-skipped"}`}
        role="status"
      >
        {guessed ? t("whoAmI.play.guessed") : t("whoAmI.play.skip")}
      </div>
    );
  } else if (game.phase === "ACTIVE" && turn.card) {
    body = (
      <>
        <p className="whoami-card-category">{turn.card.category}</p>
        <p className="whoami-card-text" aria-live="polite">
          {turn.card.text}
        </p>
        {showTapZones ? (
          <div className="whoami-tap-zones">
            <button
              type="button"
              className="whoami-tap-zone is-skip"
              onClick={onSkipped}
            >
              <span>{t("whoAmI.play.skip")}</span>
            </button>
            <button
              type="button"
              className="whoami-tap-zone is-guessed"
              onClick={onGuessed}
            >
              <span>{t("whoAmI.play.guessed")}</span>
            </button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className={`whoami-play${lastWord ? " is-last-word" : ""}`}>
      {lastWord && game.phase === "ACTIVE" ? (
        <p className="whoami-last-word-banner" role="status">
          {t("whoAmI.play.lastWord")}
        </p>
      ) : null}
      {game.phase !== "COUNTDOWN" && !lastWord ? (
        <div
          className={`whoami-timer${lowTime ? " is-low" : ""}`}
          role="timer"
          aria-live="off"
        >
          {t("whoAmI.play.time", { n: remainingSec })}
        </div>
      ) : null}
      {onRecalibrate && game.phase === "ACTIVE" ? (
        <button
          type="button"
          className="whoami-recalibrate"
          onClick={onRecalibrate}
        >
          {t("whoAmI.handOff.recalibrate")}
        </button>
      ) : null}

      {body}

      {portrait ? (
        <div className="whoami-rotate-gate" role="alert">
          <span className="whoami-rotate-icon" aria-hidden>
            ↻
          </span>
          <p>{t("whoAmI.play.rotate")}</p>
        </div>
      ) : null}
    </div>
  );
}
