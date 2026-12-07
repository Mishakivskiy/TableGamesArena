"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n";
import type { Entry, RoundKind, Turn } from "../engine";
import { DrawingCanvas, type DrawingCanvasHandle } from "./DrawingCanvas";
import { HoldButton } from "./HoldButton";
import { entryLabel, formatSigned, nowMs, type EliasDispatch } from "./helpers";
import { TimerBar } from "./TimerBar";

const REVEAL_HOLD_MS = 300;
const NEXT_HOLD_MS = 300;
/** Drawing round: the word is shown to the drawer for this long, then the canvas takes over. */
const DRAWER_WORD_MS = 4000;

type WordPhase = "WORD_HIDDEN" | "WORD_ACTIVE" | "WORD_DONE";

type WordTurnProps = {
  phase: WordPhase;
  /** Round kind; DRAWING adds the canvas. Sudden death passes TWENTY_TWO. */
  kind: RoundKind;
  sudden: boolean;
  turn: Turn;
  wordsPerTurn: number;
  /** Drawing: as many words as fit in the shared turn clock. */
  unlimitedWords?: boolean;
  totalMs: number;
  remainingMs: number | null;
  guessedPoints: number;
  getEntry: (entryId: string) => Entry | null;
  dispatch: EliasDispatch;
};

/** Rounds 4 (drawing), 5 (22 seconds) and sudden death. */
export function WordTurn({
  phase,
  kind,
  sudden,
  turn,
  wordsPerTurn,
  unlimitedWords = false,
  totalMs,
  remainingMs,
  guessedPoints,
  getEntry,
  dispatch,
}: WordTurnProps) {
  const t = useT();
  const isDrawing = kind === "DRAWING";
  const lastWord = Boolean(turn.lastWord);
  const canvasRef = useRef<DrawingCanvasHandle | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [introDoneFor, setIntroDoneFor] = useState<string | null>(null);

  const lastResult = turn.results[turn.results.length - 1];
  // Normal word turns clear `turn.card` once scored; sudden death keeps it.
  const entryId =
    turn.card?.entryId ?? (phase === "WORD_DONE" ? lastResult?.entryId : undefined);
  const entry = entryId ? getEntry(entryId) : null;
  const wordNumber = turn.wordIndex + 1;
  const isLastWord =
    !unlimitedWords && turn.wordIndex + 1 >= wordsPerTurn;

  const introActive =
    isDrawing &&
    phase === "WORD_ACTIVE" &&
    !!turn.card &&
    introDoneFor !== turn.card.entryId;
  const activeEntryId = turn.card?.entryId;

  useEffect(() => {
    if (!introActive || !activeEntryId) return;
    const id = setTimeout(() => setIntroDoneFor(activeEntryId), DRAWER_WORD_MS);
    return () => clearTimeout(id);
  }, [introActive, activeEntryId]);

  // Drawing hides the word behind the canvas except for the intro and while peeking.
  const wordOverlay = introActive || (isDrawing && phase === "WORD_ACTIVE" && peeking);
  const showWord =
    phase === "WORD_DONE" || (phase === "WORD_ACTIVE" && !isDrawing);

  const heading = sudden
    ? t("elias.word.sudden")
    : unlimitedWords
      ? t("elias.word.progressOpen", { n: wordNumber })
      : t("elias.word.progress", {
          n: Math.min(wordNumber, wordsPerTurn),
          total: wordsPerTurn,
        });

  const showTimer =
    !sudden &&
    (isDrawing || phase === "WORD_ACTIVE") &&
    (remainingMs != null || lastWord);

  if (phase === "WORD_HIDDEN") {
    return (
      <div className="elias-screen-body elias-word-turn">
        {showTimer ? (
          <TimerBar
            remainingMs={lastWord ? null : remainingMs}
            totalMs={totalMs}
            lastWord={lastWord}
          />
        ) : null}
        {lastWord ? (
          <p className="elias-last-word-banner">{t("elias.turn.lastWord")}</p>
        ) : null}
        <p className="elias-eyebrow">{heading}</p>
        <div className="elias-card elias-card-hidden">
          <p className="elias-word-hidden" aria-hidden>
            ?
          </p>
        </div>
        {isDrawing ? (
          <p className="notice">{t("elias.word.drawerOnly")}</p>
        ) : null}
        <div className="elias-actions">
          <HoldButton
            className="btn elias-btn-big"
            holdMs={REVEAL_HOLD_MS}
            onHold={() => dispatch({ type: "reveal", now: nowMs() })}
          >
            {isDrawing ? t("elias.word.showWord") : t("elias.word.reveal")}
            <small>{t("elias.word.revealHold")}</small>
          </HoldButton>
        </div>
      </div>
    );
  }

  const guessedLabel = (
    <>
      {t("elias.turn.guessed")}
      <span className="elias-pts">{formatSigned(guessedPoints)}</span>
    </>
  );

  return (
    <div
      className={`elias-screen-body elias-word-turn${lastWord ? " is-last-word" : ""}`}
    >
      {phase === "WORD_ACTIVE" || (isDrawing && showTimer) ? (
        <TimerBar
          remainingMs={lastWord ? null : remainingMs}
          totalMs={totalMs}
          lastWord={lastWord}
        />
      ) : (
        <p className="elias-eyebrow">
          {phase === "WORD_DONE" && !sudden && lastResult
            ? lastResult.outcome === "GUESSED"
              ? t("elias.word.resultGuessed", {
                  points: formatSigned(lastResult.points),
                })
              : t("elias.word.resultNotGuessed")
            : t("elias.word.timeUp")}
        </p>
      )}
      {lastWord && phase === "WORD_ACTIVE" ? (
        <p className="elias-last-word-banner">{t("elias.turn.lastWord")}</p>
      ) : null}
      <p className="elias-eyebrow">{heading}</p>

      {isDrawing ? (
        <div className="elias-canvas-wrap">
          <DrawingCanvas
            key={`${turn.id}-${turn.wordIndex}`}
            ref={canvasRef}
            disabled={phase !== "WORD_ACTIVE"}
          />
          {wordOverlay ? (
            <div className="elias-canvas-word" aria-live="polite">
              <span className="elias-word">{entryLabel(entry)}</span>
              {introActive ? (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() =>
                    activeEntryId && setIntroDoneFor(activeEntryId)
                  }
                >
                  {t("elias.word.hideNow")}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="elias-card">
          <p className="elias-word">{showWord ? entryLabel(entry) : "?"}</p>
        </div>
      )}

      {isDrawing && phase === "WORD_DONE" ? (
        <p className="elias-word elias-word-caption">{entryLabel(entry)}</p>
      ) : null}

      {isDrawing && phase === "WORD_ACTIVE" ? (
        <div className="elias-toolbar">
          <button
            type="button"
            className="btn secondary"
            onClick={() => canvasRef.current?.undo()}
          >
            {t("elias.word.undoStroke")}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => canvasRef.current?.clear()}
          >
            {t("elias.word.clearCanvas")}
          </button>
          <button
            type="button"
            className={`btn secondary elias-peek ${peeking ? "is-peeking" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              setPeeking(true);
            }}
            onPointerUp={() => setPeeking(false)}
            onPointerLeave={() => setPeeking(false)}
            onPointerCancel={() => setPeeking(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {t("elias.word.peek")}
          </button>
        </div>
      ) : null}

      <div className="elias-actions elias-actions-turn">
        {phase === "WORD_ACTIVE" || sudden ? (
          <>
            <button
              type="button"
              className="btn secondary elias-btn-skip elias-btn-big"
              onClick={() => dispatch({ type: "notGuessed", now: nowMs() })}
            >
              {t("elias.word.notGuessed")}
            </button>
            <button
              type="button"
              className="btn elias-btn-guessed elias-btn-big"
              onClick={() => dispatch({ type: "guessed", now: nowMs() })}
            >
              {guessedLabel}
            </button>
          </>
        ) : isDrawing && unlimitedWords ? (
          <HoldButton
            className="btn elias-btn-big"
            holdMs={NEXT_HOLD_MS}
            onHold={() => dispatch({ type: "nextWord" })}
          >
            {t("elias.word.nextHold")}
            <small>{t("elias.word.revealHold")}</small>
          </HoldButton>
        ) : (
          <button
            type="button"
            className="btn elias-btn-big"
            onClick={() => dispatch({ type: "nextWord" })}
          >
            {isLastWord ? t("elias.word.finishTurn") : t("elias.word.next")}
          </button>
        )}
      </div>
    </div>
  );
}
