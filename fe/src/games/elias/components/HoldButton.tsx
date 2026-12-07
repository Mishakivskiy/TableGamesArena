"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

type HoldButtonProps = {
  /** Fired once the button has been held for `holdMs`. */
  onHold: () => void;
  holdMs: number;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
};

/**
 * Confirm-by-hold button: guards destructive or irreversible actions
 * (Taboo "Forbidden!", starting a word timer) against accidental taps.
 */
export function HoldButton({
  onHold,
  holdMs,
  className,
  disabled,
  children,
}: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedRef = useRef(false);
  const onHoldRef = useRef(onHold);

  useEffect(() => {
    onHoldRef.current = onHold;
  }, [onHold]);

  const cancel = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setHolding(false);
  }, []);

  const start = useCallback(() => {
    if (disabled || timerRef.current || firedRef.current) return;
    setHolding(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      firedRef.current = true;
      setHolding(false);
      onHoldRef.current();
    }, holdMs);
  }, [disabled, holdMs]);

  const release = useCallback(() => {
    firedRef.current = false;
    cancel();
  }, [cancel]);

  useEffect(() => cancel, [cancel]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      start();
    }
  };
  const onKeyUp = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") release();
  };

  return (
    <button
      type="button"
      className={["elias-hold", holding ? "is-holding" : "", className]
        .filter(Boolean)
        .join(" ")}
      style={{ "--elias-hold-ms": `${holdMs}ms` } as CSSProperties}
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        start();
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={release}
    >
      <span className="elias-hold-fill" aria-hidden />
      <span className="elias-hold-label">{children}</span>
    </button>
  );
}
