"use client";

type TimerBarProps = {
  /** Remaining time; `null` while no deadline is running (shows the full length). */
  remainingMs: number | null;
  totalMs: number;
  /** After the buzzer: unlimited time for the card still on screen. */
  lastWord?: boolean;
};

export function formatRemaining(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped <= 5000) return (clamped / 1000).toFixed(1);
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function TimerBar({ remainingMs, totalMs, lastWord = false }: TimerBarProps) {
  if (lastWord) {
    return (
      <div className="elias-timer is-last-word" role="status">
        <span className="elias-timer-text">∞</span>
        <div className="elias-timer-track" aria-hidden>
          <div className="elias-timer-fill" style={{ transform: "scaleX(0)" }} />
        </div>
      </div>
    );
  }

  const effective = remainingMs ?? totalMs;
  const fraction =
    totalMs > 0 ? Math.min(1, Math.max(0, effective / totalMs)) : 0;
  const over = remainingMs !== null && remainingMs <= 0;
  const low = !over && effective <= 5000;

  const className = [
    "elias-timer",
    low ? "is-low" : "",
    over ? "is-over" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={className}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(totalMs / 1000)}
      aria-valuenow={Math.max(0, Math.round(effective / 1000))}
    >
      <span className="elias-timer-text">{formatRemaining(effective)}</span>
      <div className="elias-timer-track" aria-hidden>
        <div
          className="elias-timer-fill"
          style={{ transform: `scaleX(${fraction})` }}
        />
      </div>
    </div>
  );
}
