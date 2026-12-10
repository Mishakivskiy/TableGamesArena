"use client";

import { useT } from "@/shared/i18n";
import type { Game } from "../engine";
import { teamClass, type WhoAmIDispatch } from "./helpers";

type TurnReviewProps = {
  game: Game;
  dispatch: WhoAmIDispatch;
};

export function TurnReview({ game, dispatch }: TurnReviewProps) {
  const t = useT();
  const turn = game.turn;
  if (!turn) return null;
  const seat = game.seats[turn.seatIndex];
  const score = turn.results.filter((r) => r.outcome === "GUESSED").length;

  return (
    <div className={`elias-screen-body whoami-review ${teamClass(turn.teamIndex)}`}>
      <p className="elias-eyebrow">{t("whoAmI.review.title")}</p>
      <h1 className="elias-big-title">{seat?.name}</h1>
      <p className="whoami-review-score">
        {t("whoAmI.review.score", { n: score })}
      </p>

      <ol className="whoami-review-list">
        {turn.results.map((result, index) => {
          const guessed = result.outcome === "GUESSED";
          return (
            <li key={`${result.packId}:${result.entryId}:${index}`}>
              <button
                type="button"
                className={`whoami-review-row ${guessed ? "is-guessed" : "is-skipped"}`}
                aria-pressed={guessed}
                aria-label={`${result.text} — ${
                  guessed
                    ? t("whoAmI.review.toggleSkipped")
                    : t("whoAmI.review.toggleGuessed")
                }`}
                onClick={() =>
                  dispatch({
                    type: "fixResult",
                    index,
                    outcome: guessed ? "SKIPPED" : "GUESSED",
                  })
                }
              >
                <span className="whoami-review-word">{result.text}</span>
                <span className="whoami-review-outcome">
                  {guessed
                    ? t("whoAmI.review.guessed")
                    : t("whoAmI.review.skipped")}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          onClick={() => dispatch({ type: "confirmReview" })}
        >
          {t("whoAmI.review.next")}
        </button>
      </div>
    </div>
  );
}
