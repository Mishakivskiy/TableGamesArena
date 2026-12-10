"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Range drafts while dragging; commits only on pointer up / keyboard.
 */
export function RoundCountRange({
  value,
  max,
  min = 0,
  disabled,
  onCommit,
  label,
}: {
  value: number;
  max: number;
  min?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
  label: string;
}) {
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!draggingRef.current) setDraft(value);
  }, [value]);

  const shown = dragging ? draft : value;

  return (
    <div className="elias-round-slider-control">
      <div className="elias-round-slider-live">
        <span className="elias-round-slider-value" aria-hidden>
          {shown}
        </span>
      </div>
      <label>
        <span className="sr-only">{label}</span>
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={shown}
          disabled={disabled}
          onPointerDown={() => {
            draggingRef.current = true;
            setDragging(true);
            setDraft(value);
          }}
          onChange={(e) => {
            const n = Number(e.target.value);
            setDraft(n);
            if (!draggingRef.current) onCommit(n);
          }}
          onPointerUp={(e) => {
            const n = Number((e.target as HTMLInputElement).value);
            draggingRef.current = false;
            setDragging(false);
            onCommit(n);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            setDragging(false);
            setDraft(value);
          }}
        />
      </label>
      <span className="elias-round-slider-ticks" aria-hidden>
        {Array.from({ length: max - min + 1 }, (_, i) => (
          <span key={min + i}>{min + i}</span>
        ))}
      </span>
    </div>
  );
}
