/**
 * Pure forehead-tilt detector for Heads Up–style play.
 * Positive delta = tilt toward floor (guessed); negative = toward ceiling (skipped).
 * Flip TILT_SIGN if a real device has the axes inverted.
 */

export const TILT_SIGN = 1;

export const TILT_TRIGGER_DEG = 35;
export const TILT_NEUTRAL_DEG = 15;
export const TILT_HOLD_MS = 250;
export const TILT_COOLDOWN_MS = 400;
export const TILT_SMOOTH_ALPHA = 0.3;

export type TiltOutcome = "guessed" | "skipped";

export type TiltConfig = {
  triggerDeg: number;
  neutralDeg: number;
  holdMs: number;
  cooldownMs: number;
  alpha: number;
  /** +1 or -1 — invert if floor/ceiling are swapped on device. */
  sign: number;
};

export const DEFAULT_TILT_CONFIG: TiltConfig = {
  triggerDeg: TILT_TRIGGER_DEG,
  neutralDeg: TILT_NEUTRAL_DEG,
  holdMs: TILT_HOLD_MS,
  cooldownMs: TILT_COOLDOWN_MS,
  alpha: TILT_SMOOTH_ALPHA,
  sign: TILT_SIGN,
};

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Forehead pitch (degrees) from deviceorientation beta/gamma.
 *
 * Uses the vertical component of the screen normal (cos β · cos γ, from the
 * W3C Z-X'-Y'' rotation), so the value is continuous through the upright
 * forehead pose and identical in either landscape orientation. Raw gamma is
 * not usable here: it folds at ±90° exactly where the phone sits on the
 * forehead, so nodding up and down both shrink |gamma|.
 *
 * 0 = screen vertical, +90 = screen facing the floor, -90 = facing the ceiling.
 */
export function foreheadTiltDeg(
  beta: number | null | undefined,
  gamma: number | null | undefined,
  sign: number = TILT_SIGN,
): number | null {
  if (beta == null || gamma == null || Number.isNaN(beta) || Number.isNaN(gamma)) {
    return null;
  }
  const up = Math.cos(beta / RAD_TO_DEG) * Math.cos(gamma / RAD_TO_DEG);
  const clamped = Math.max(-1, Math.min(1, up));
  return -Math.asin(clamped) * RAD_TO_DEG * sign;
}

type Pending = "guessed" | "skipped" | null;

/**
 * Stateful detector: calibrate → sample angles → outcomes with hysteresis.
 */
export class TiltDetector {
  private readonly cfg: TiltConfig;
  private neutral = 0;
  private filtered = 0;
  private pending: Pending = null;
  private pendingSince = 0;
  private cooldownUntil = 0;
  private calibrated = false;
  /** False after a fire until the smoothed angle comes back inside neutral. */
  private armed = true;

  constructor(cfg: Partial<TiltConfig> = {}) {
    this.cfg = { ...DEFAULT_TILT_CONFIG, ...cfg };
  }

  reset(): void {
    this.neutral = 0;
    this.filtered = 0;
    this.pending = null;
    this.pendingSince = 0;
    this.cooldownUntil = 0;
    this.calibrated = false;
    this.armed = true;
  }

  /** Average absolute angles over a short window as the neutral baseline. */
  calibrate(samples: number[]): void {
    if (samples.length === 0) return;
    this.neutral =
      samples.reduce((sum, v) => sum + v, 0) / samples.length;
    this.filtered = 0;
    this.pending = null;
    this.pendingSince = 0;
    this.cooldownUntil = 0;
    this.calibrated = true;
    this.armed = true;
  }

  get isCalibrated(): boolean {
    return this.calibrated;
  }

  get neutralAngle(): number {
    return this.neutral;
  }

  /**
   * Feed one smoothed sample. Returns an outcome at most once per
   * trigger→neutral→cooldown cycle.
   */
  sample(angleDeg: number, now: number): TiltOutcome | null {
    if (!this.calibrated) return null;

    // Keep smoothing during cooldown so re-arming sees the real pose.
    const delta = angleDeg - this.neutral;
    this.filtered =
      this.cfg.alpha * delta + (1 - this.cfg.alpha) * this.filtered;
    const v = this.filtered;
    const abs = Math.abs(v);

    if (abs < this.cfg.neutralDeg) {
      this.armed = true;
      this.pending = null;
      this.pendingSince = 0;
      return null;
    }

    if (!this.armed || now < this.cooldownUntil || abs < this.cfg.triggerDeg) {
      this.pending = null;
      this.pendingSince = 0;
      return null;
    }

    const direction: TiltOutcome = v > 0 ? "guessed" : "skipped";
    if (this.pending !== direction) {
      this.pending = direction;
      this.pendingSince = now;
      return null;
    }

    if (now - this.pendingSince < this.cfg.holdMs) return null;

    this.pending = null;
    this.pendingSince = 0;
    this.cooldownUntil = now + this.cfg.cooldownMs;
    this.armed = false;
    return direction;
  }
}
