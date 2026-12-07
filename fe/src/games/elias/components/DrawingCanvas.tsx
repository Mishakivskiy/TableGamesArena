"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";

/** A point in normalised (0–1) canvas coordinates. */
type Point = readonly [number, number];
type Stroke = Point[];

export type DrawingCanvasHandle = {
  /** Remove the most recent stroke. */
  undo: () => void;
  /** Remove every stroke. */
  clear: () => void;
  /** Remove every stroke and abort any stroke in progress. */
  reset: () => void;
};

type DrawingCanvasProps = {
  className?: string;
  disabled?: boolean;
  /** Imperative handle: `{ undo(), clear(), reset() }`. */
  ref?: Ref<DrawingCanvasHandle>;
};

const STROKE_WIDTH_PX = 5;

export function DrawingCanvas({ className, disabled, ref }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentRef = useRef<Stroke | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

  const setupContext = useCallback((): CanvasRenderingContext2D | null => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return null;
    const { dpr } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = STROKE_WIDTH_PX;
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    return ctx;
  }, []);

  const drawStroke = useCallback(
    (ctx: CanvasRenderingContext2D, stroke: Stroke, fromIndex = 0) => {
      const { width, height } = sizeRef.current;
      const first = stroke[fromIndex];
      if (!first) return;
      if (stroke.length === 1) {
        // A tap: render a dot.
        ctx.beginPath();
        ctx.arc(first[0] * width, first[1] * height, STROKE_WIDTH_PX / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      const start = stroke[Math.max(0, fromIndex - 1)] ?? first;
      ctx.moveTo(start[0] * width, start[1] * height);
      for (let i = Math.max(1, fromIndex); i < stroke.length; i += 1) {
        const p = stroke[i]!;
        ctx.lineTo(p[0] * width, p[1] * height);
      }
      ctx.stroke();
    },
    [],
  );

  const redraw = useCallback(() => {
    const ctx = setupContext();
    if (!ctx) return;
    const { width, height } = sizeRef.current;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#000";
    for (const stroke of strokesRef.current) drawStroke(ctx, stroke);
  }, [drawStroke, setupContext]);

  const endStroke = useCallback(() => {
    currentRef.current = null;
    pointerIdRef.current = null;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      undo() {
        if (currentRef.current) return;
        strokesRef.current.pop();
        redraw();
      },
      clear() {
        if (currentRef.current) return;
        strokesRef.current = [];
        redraw();
      },
      reset() {
        endStroke();
        strokesRef.current = [];
        redraw();
      },
    }),
    [endStroke, redraw],
  );

  // Keep the backing store in sync with the CSS size; strokes survive resizes
  // because they are stored in normalised coordinates.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { width: rect.width, height: rect.height, dpr };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      redraw();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [redraw]);

  // Locking the canvas mid-stroke (e.g. timer ran out) finishes that stroke.
  useEffect(() => {
    if (disabled) endStroke();
  }, [disabled, endStroke]);

  const toPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
    const y = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0;
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    // One stroke at a time: extra fingers / palms are ignored.
    if (pointerIdRef.current !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: Stroke = [toPoint(e)];
    currentRef.current = stroke;
    strokesRef.current.push(stroke);
    const ctx = setupContext();
    if (ctx) drawStroke(ctx, stroke);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    const stroke = currentRef.current;
    if (!stroke) return;
    e.preventDefault();
    const native = e.nativeEvent;
    const events =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    const rect = e.currentTarget.getBoundingClientRect();
    const from = stroke.length;
    const sources = events.length > 0 ? events : [native];
    for (const src of sources) {
      const x = rect.width > 0 ? (src.clientX - rect.left) / rect.width : 0;
      const y = rect.height > 0 ? (src.clientY - rect.top) / rect.height : 0;
      stroke.push([Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]);
    }
    const ctx = setupContext();
    if (ctx) drawStroke(ctx, stroke, from);
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    endStroke();
  };

  return (
    <canvas
      ref={canvasRef}
      className={["elias-canvas", className].filter(Boolean).join(" ")}
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
