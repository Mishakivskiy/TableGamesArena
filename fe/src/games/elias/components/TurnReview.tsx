"use client";

import { useT } from "@/shared/i18n";
import type { CardOutcome, Entry, RoundRules, Turn } from "../engine";
import {
  entryLabel,
  formatSigned,
  nextOutcome,
  reviewableOutcomes,
  teamClass,
  type EliasDispatch,
} from "./helpers";

const OUTCOME_KEY: Record<CardOutcome, string> = {
  GUESSED: "guessed",
  SKIPPED: "skipped",
  FORBIDDEN: "forbidden",
  NOT_GUESSED: "notGuessed",
  TIMEOUT_UNSCORED: "unscored",
};

type TurnReviewProps = {
  round: RoundRules;
  turn: Turn;
  explainerName: string;
  teamName: string;
  getEntry: (entryId: string) => Entry | null;
  dispatch: EliasDispatch;
};

export function TurnReview({
  round,
  turn,
  explainerName,
  teamName,
  getEntry,
  dispatch,
}: TurnReviewProps) {
  const t = useT();
  const allowed = reviewableOutcomes(round);
  const canFix = allowed.length > 1;
  const total = turn.results.reduce((sum, r) => sum + r.points, 0);

  return (
    <div className={`elias-screen-body elias-review ${teamClass(turn.teamIndex)}`}>
      <p className="elias-eyebrow">
        {t("elias.review.title", { name: explainerName, team: teamName })}
      </p>
      <p className="elias-review-total">
        {t("elias.review.total", { points: formatSigned(total) })}
      </p>
      {canFix ? <p className="muted">{t("elias.review.hint")}</p> : null}

      {turn.results.length === 0 ? (
        <p className="muted">{t("elias.review.empty")}</p>
      ) : (
        <ol className="elias-review-list">
          {turn.results.map((result, index) => {
            const label = entryLabel(getEntry(result.entryId));
            const outcomeText = t(`elias.review.outcome_${OUTCOME_KEY[result.outcome]}`);
            const row = (
              <>
                <span className="elias-review-word">{label}</span>
                <span className="elias-review-outcome">
                  {outcomeText}
                  <b>{formatSigned(result.points)}</b>
                </span>
              </>
            );
            const tone = `is-${OUTCOME_KEY[result.outcome]}`;
            return (
              <li key={`${result.entryId}-${index}`}>
                {canFix ? (
                  <button
                    type="button"
                    className={`elias-review-row ${tone}`}
                    onClick={() =>
                      dispatch({
                        type: "fixResult",
                        index,
                        outcome: nextOutcome(result.outcome, allowed),
                      })
                    }
                  >
                    {row}
                  </button>
                ) : (
                  <div className={`elias-review-row ${tone}`}>{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          onClick={() => dispatch({ type: "confirmReview" })}
        >
          {t("elias.review.confirm")}
        </button>
      </div>
    </div>
  );
}
