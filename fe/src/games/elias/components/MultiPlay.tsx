"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/shared/i18n";
import type { PartyClientMessage, PartyDeviceView } from "../multi/api";

type MultiPlayProps = {
  view: PartyDeviceView;
  code: string | null;
  onSend: (msg: PartyClientMessage) => void;
  onLeave: () => void;
};

function formatMs(ms: number | null): string {
  if (ms == null) return "—";
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${r.toString().padStart(2, "0")}` : `${s}`;
}

function SyncCanvas({
  strokes,
  canDraw,
  onStroke,
  onClear,
}: {
  strokes: Array<Array<[number, number]>>;
  canDraw: boolean;
  onStroke: (points: Array<[number, number]>) => void;
  onClear: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef<Array<[number, number]>>([]);
  const active = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#f4f0ff";
    ctx.lineWidth = 3;
    for (const stroke of strokes) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0]![0] * rect.width, stroke[0]![1] * rect.height);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i]![0] * rect.width, stroke[i]![1] * rect.height);
      }
      ctx.stroke();
    }
  }, [strokes]);

  const pointFromEvent = (
    e: React.PointerEvent<HTMLCanvasElement>,
  ): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return [
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
    ];
  };

  return (
    <div className="stack">
      <canvas
        ref={canvasRef}
        className="elias-multi-canvas"
        onPointerDown={(e) => {
          if (!canDraw) return;
          active.current = true;
          drawing.current = [pointFromEvent(e)];
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!canDraw || !active.current) return;
          drawing.current.push(pointFromEvent(e));
        }}
        onPointerUp={() => {
          if (!canDraw || !active.current) return;
          active.current = false;
          if (drawing.current.length >= 2) onStroke(drawing.current);
          drawing.current = [];
        }}
      />
      {canDraw ? (
        <button type="button" className="btn secondary" onClick={onClear}>
          Clear
        </button>
      ) : null}
    </div>
  );
}

export function MultiPlay({ view, code, onSend, onLeave }: MultiPlayProps) {
  const t = useT();
  const isDrawing = view.roundKind === "DRAWING";

  return (
    <section className="elias-lobby">
      <header className="elias-scorebar" style={{ position: "relative" }}>
        <span className="elias-scorebar-team elias-team-0">
          {view.teamNames[0]} {view.scores[0]}
        </span>
        <span className="elias-scorebar-round">
          {view.roundKind
            ? `R${view.roundNumber} · ${view.roundKind}`
            : code}
        </span>
        <span className="elias-scorebar-team elias-team-1">
          {view.scores[1]} {view.teamNames[1]}
        </span>
      </header>

      <div className="elias-panel stack">
        <p className="elias-eyebrow">
          {view.youAreExplainer
            ? t("elias.multi.roleExplainer")
            : view.codeRole === "teammate"
              ? t("elias.multi.roleTeammate")
              : t("elias.multi.roleOpponent")}
          {view.explainerName
            ? ` · ${t("elias.multi.explainerIs", { name: view.explainerName })}`
            : ""}
        </p>

        <div className="elias-multi-timer" aria-live="polite">
          {formatMs(view.remainingMs)}
          {view.lastWord ? ` · ${t("elias.multi.lastWord")}` : ""}
        </div>

        <p className="muted">{view.phase}</p>

        {view.canReady ? (
          <button
            type="button"
            className="btn elias-btn-big"
            onClick={() => onSend({ type: "ready" })}
          >
            {t("elias.turnReady.ready")}
          </button>
        ) : null}

        {view.card ? (
          <div className="elias-multi-card stack">
            <strong>{view.card.text}</strong>
            {view.card.glossUk || view.card.glossEn ? (
              <p className="muted" style={{ fontSize: "0.95rem" }}>
                {[view.card.glossUk, view.card.glossEn]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
            {view.card.firstUk || view.card.lastUk ? (
              <p className="muted" style={{ fontSize: "0.95rem" }}>
                {[view.card.firstUk, view.card.lastUk]
                  .filter(Boolean)
                  .join(" / ")}
              </p>
            ) : null}
            {view.card.forbiddenShown?.length ? (
              <ul className="elias-multi-forbidden">
                {view.card.forbiddenShown.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            {view.card.part ? (
              <div className="elias-seg">
                <button
                  type="button"
                  className={view.card.part.first ? "is-active" : ""}
                  onClick={() =>
                    onSend({
                      type: "personPart",
                      part: "first",
                      value: !view.card!.part!.first,
                    })
                  }
                >
                  {t("elias.multi.personFirst")}
                </button>
                <button
                  type="button"
                  className={view.card.part.last ? "is-active" : ""}
                  onClick={() =>
                    onSend({
                      type: "personPart",
                      part: "last",
                      value: !view.card!.part!.last,
                    })
                  }
                >
                  {t("elias.multi.personLast")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {isDrawing ? (
          <SyncCanvas
            strokes={view.strokes}
            canDraw={view.youAreExplainer}
            onStroke={(points) => onSend({ type: "stroke", points })}
            onClear={() => onSend({ type: "clearCanvas" })}
          />
        ) : null}

        {view.phase === "WORD_HIDDEN" && view.youAreExplainer ? (
          <button
            type="button"
            className="btn elias-btn-big"
            onClick={() => onSend({ type: "reveal" })}
          >
            {t("elias.multi.showWord")}
          </button>
        ) : null}

        {view.phase === "WORD_DONE" && view.youAreExplainer ? (
          <button
            type="button"
            className="btn"
            onClick={() => onSend({ type: "nextWord" })}
          >
            {t("elias.multi.nextWord")}
          </button>
        ) : null}

        {view.canAct ? (
          <div className="elias-actions">
            <button
              type="button"
              className="btn elias-btn-big"
              onClick={() => onSend({ type: "guessed" })}
            >
              {t("elias.multi.guessed")}
            </button>
            <button
              type="button"
              className="btn secondary elias-btn-big"
              onClick={() => onSend({ type: "skip" })}
            >
              {t("elias.multi.skip")}
            </button>
            {view.roundKind === "TABOO" ? (
              <button
                type="button"
                className="btn secondary"
                onClick={() => onSend({ type: "forbidden" })}
              >
                {t("elias.multi.forbidden")}
              </button>
            ) : null}
          </div>
        ) : null}

        {view.canContinue ? (
          <button
            type="button"
            className="btn elias-btn-big"
            onClick={() =>
              onSend(
                view.phase === "TURN_REVIEW"
                  ? { type: "confirmReview" }
                  : { type: "continue" },
              )
            }
          >
            {t("elias.common.continue")}
          </button>
        ) : null}

        {view.results.length > 0 ? (
          <ul className="elias-multi-seats">
            {view.results.map((r, i) => (
              <li key={`${r.entryId}-${i}`} className="elias-multi-seat">
                <span>
                  {r.outcome} {r.points > 0 ? `+${r.points}` : r.points}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="muted elias-hint">{t("elias.multi.voiceHint")}</p>

        <button type="button" className="btn secondary" onClick={onLeave}>
          {t("elias.multi.leave")}
        </button>
      </div>
    </section>
  );
}
