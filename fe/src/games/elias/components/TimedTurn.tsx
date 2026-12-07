"use client";

import { useT } from "@/shared/i18n";
import type { Entry, RoundRules, Turn } from "../engine";
import { HoldButton } from "./HoldButton";
import {
  formatSigned,
  isPersonEntry,
  isTabooEntry,
  nowMs,
  type EliasDispatch,
} from "./helpers";
import { TimerBar } from "./TimerBar";

const FORBIDDEN_HOLD_MS = 400;

type TimedTurnProps = {
  round: RoundRules;
  turn: Turn;
  entry: Entry | null;
  remainingMs: number | null;
  canUndo: boolean;
  dispatch: EliasDispatch;
};

/** Rounds 1, 2, 3, 6: one card at a time until the turn timer ends. */
export function TimedTurn({
  round,
  turn,
  entry,
  remainingMs,
  canUndo,
  dispatch,
}: TimedTurnProps) {
  const t = useT();
  const totalMs = (round.turnSeconds ?? 60) * 1000;
  const lastWord = Boolean(turn.lastWord);
  const turnPoints = turn.results.reduce((sum, r) => sum + r.points, 0);
  const lastOutcome = turn.results[turn.results.length - 1]?.outcome;
  const part = turn.card?.part;
  const isPeople = round.special === "PEOPLE_BOTH_PARTS";
  const isTaboo = round.special === "TABOO_FORBIDDEN";
  const disabled = !turn.card;

  const togglePart = (which: "first" | "last") => {
    dispatch({
      type: "personPart",
      part: which,
      value: !(part?.[which] ?? false),
      now: nowMs(),
    });
  };

  return (
    <div className={`elias-screen-body elias-turn${lastWord ? " is-last-word" : ""}`}>
      <TimerBar
        remainingMs={lastWord ? null : remainingMs}
        totalMs={totalMs}
        lastWord={lastWord}
      />
      {lastWord ? (
        <p className="elias-last-word-banner">{t("elias.turn.lastWord")}</p>
      ) : null}

      <div className="elias-turn-meta">
        <span>
          {t("elias.turn.cards", { count: turn.results.length })}
        </span>
        <span className="elias-turn-points">
          {t("elias.turn.points", { points: formatSigned(turnPoints) })}
        </span>
      </div>

      {/* Remounting per card replays the feedback animation for the previous result. */}
      <div
        key={turn.card?.entryId ?? "none"}
        className="elias-card"
        data-prev={lastOutcome ?? ""}
      >
        {lastOutcome === "FORBIDDEN" && turn.results.length > 0 ? (
          <p className="elias-burn-note">{t("elias.turn.burned")}</p>
        ) : null}

        {entry && isPersonEntry(entry) ? (
          <div className="elias-people">
            <button
              type="button"
              className={`elias-chip ${part?.first ? "is-on" : ""}`}
              aria-pressed={part?.first ?? false}
              disabled={disabled}
              onClick={() => togglePart("first")}
            >
              <span className="elias-chip-label">{t("elias.turn.firstName")}</span>
              <span className="elias-word">{entry.first_uk}</span>
            </button>
            <button
              type="button"
              className={`elias-chip ${part?.last ? "is-on" : ""}`}
              aria-pressed={part?.last ?? false}
              disabled={disabled}
              onClick={() => togglePart("last")}
            >
              <span className="elias-chip-label">{t("elias.turn.lastName")}</span>
              <span className="elias-word">{entry.last_uk}</span>
            </button>
          </div>
        ) : round.kind === "TURKISH" && entry && "text" in entry ? (
          <div className="elias-turkish-card">
            <p className="elias-word">{entry.text}</p>
            {entry.uk ? (
              <p className="elias-word-gloss muted">{entry.uk}</p>
            ) : null}
          </div>
        ) : (
          <p className="elias-word">{entry && "text" in entry ? entry.text : "…"}</p>
        )}

        {entry && isTabooEntry(entry) ? (
          <ul className="elias-taboo-forbidden" aria-label={t("elias.turn.forbiddenWords")}>
            {entry.forbidden.map((word) => (
              <li key={word}>{word}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="elias-actions elias-actions-turn">
        {round.canSkip ? (
          <button
            type="button"
            className="btn secondary elias-btn-skip elias-btn-big"
            disabled={disabled}
            onClick={() => dispatch({ type: "skip", now: nowMs() })}
          >
            {t("elias.turn.skip")}
            <span className="elias-pts">{formatSigned(round.points.skipped)}</span>
          </button>
        ) : null}
        {isPeople ? null : (
          <button
            type="button"
            className="btn elias-btn-guessed elias-btn-big"
            disabled={disabled}
            onClick={() => dispatch({ type: "guessed", now: nowMs() })}
          >
            {t("elias.turn.guessed")}
            <span className="elias-pts">{formatSigned(round.points.guessed)}</span>
          </button>
        )}
      </div>

      {isTaboo ? (
        <HoldButton
          className="elias-forbidden-btn"
          holdMs={FORBIDDEN_HOLD_MS}
          disabled={disabled}
          onHold={() => dispatch({ type: "forbidden", now: nowMs() })}
        >
          {t("elias.turn.forbidden", {
            points: formatSigned(round.points.forbidden ?? -1),
          })}
          <small>{t("elias.turn.forbiddenHold")}</small>
        </HoldButton>
      ) : null}

      {canUndo ? (
        <button
          type="button"
          className="btn secondary elias-undo"
          onClick={() => dispatch({ type: "undo", now: nowMs() })}
        >
          {t("elias.turn.undo")}
        </button>
      ) : null}
    </div>
  );
}
