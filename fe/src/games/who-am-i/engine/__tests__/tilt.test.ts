import { describe, expect, it } from "vitest";
import {
  TILT_COOLDOWN_MS,
  TILT_HOLD_MS,
  TiltDetector,
  foreheadTiltDeg,
  type TiltOutcome,
} from "../tilt";

/**
 * deviceorientation readings for a phone held landscape on the forehead,
 * nodded by `pitch` degrees (+ = screen toward the floor). `side` picks which
 * landscape orientation: it decides the sign of gamma near vertical. Past
 * vertical, devices fold gamma back and report beta ≈ ±180.
 */
function landscapeReading(pitch: number, side: 1 | -1) {
  return {
    beta: pitch > 0 ? side * 180 : 0,
    gamma: side * (90 - Math.abs(pitch)),
  };
}

function feed(
  detector: TiltDetector,
  angle: number,
  fromMs: number,
  toMs: number,
  stepMs = 50,
): Array<{ t: number; outcome: TiltOutcome }> {
  const fired: Array<{ t: number; outcome: TiltOutcome }> = [];
  for (let t = fromMs; t <= toMs; t += stepMs) {
    const outcome = detector.sample(angle, t);
    if (outcome) fired.push({ t, outcome });
  }
  return fired;
}

function calibrated(neutral = 0): TiltDetector {
  const d = new TiltDetector();
  d.calibrate([neutral, neutral, neutral]);
  return d;
}

describe("foreheadTiltDeg", () => {
  it("returns null for missing readings", () => {
    expect(foreheadTiltDeg(null, 10)).toBeNull();
    expect(foreheadTiltDeg(10, undefined)).toBeNull();
    expect(foreheadTiltDeg(Number.NaN, 0)).toBeNull();
  });

  it.each([
    ["landscape (gamma > 0)", 1 as const],
    ["landscape (gamma < 0)", -1 as const],
  ])("%s: upright is ~0, floor is +, ceiling is −", (_label, side) => {
    const upright = landscapeReading(0, side);
    expect(foreheadTiltDeg(upright.beta, upright.gamma)).toBeCloseTo(0, 5);

    for (const pitch of [20, 45, 70]) {
      const down = landscapeReading(pitch, side);
      const up = landscapeReading(-pitch, side);
      expect(foreheadTiltDeg(down.beta, down.gamma)).toBeCloseTo(pitch, 5);
      expect(foreheadTiltDeg(up.beta, up.gamma)).toBeCloseTo(-pitch, 5);
    }
  });

  it("is continuous across the upright fold (gamma ±90 → beta flips)", () => {
    const justUp = foreheadTiltDeg(0, 89)!;
    const justDown = foreheadTiltDeg(180, 89)!;
    expect(Math.abs(justUp - justDown)).toBeLessThan(3);
    expect(justUp).toBeLessThan(0);
    expect(justDown).toBeGreaterThan(0);
  });

  it("portrait pose uses the same convention", () => {
    expect(foreheadTiltDeg(90, 0)).toBeCloseTo(0, 5);
    expect(foreheadTiltDeg(130, 0)).toBeCloseTo(40, 5);
    expect(foreheadTiltDeg(50, 0)).toBeCloseTo(-40, 5);
  });

  it("sign flips the axis for inverted devices", () => {
    const down = landscapeReading(40, 1);
    expect(foreheadTiltDeg(down.beta, down.gamma, -1)).toBeCloseTo(-40, 5);
  });
});

describe("TiltDetector", () => {
  it("ignores samples until calibrated", () => {
    const d = new TiltDetector();
    expect(feed(d, 60, 0, 1_000)).toEqual([]);
  });

  it("calibrate sets the neutral angle from the sample mean", () => {
    const d = new TiltDetector();
    d.calibrate([8, 10, 12]);
    expect(d.isCalibrated).toBe(true);
    expect(d.neutralAngle).toBe(10);
  });

  it("tilt down past the trigger = guessed (once, after the hold)", () => {
    const fired = feed(calibrated(), 50, 0, 1_000);
    expect(fired).toHaveLength(1);
    expect(fired[0]!.outcome).toBe("guessed");
    expect(fired[0]!.t).toBeGreaterThanOrEqual(TILT_HOLD_MS);
  });

  it("tilt up past the trigger = skipped", () => {
    const fired = feed(calibrated(), -50, 0, 1_000);
    expect(fired.map((f) => f.outcome)).toEqual(["skipped"]);
  });

  it("measures relative to the calibrated neutral", () => {
    const d = calibrated(20);
    expect(feed(d, 25, 0, 1_000)).toEqual([]);
    expect(feed(d, 75, 1_050, 2_000).map((f) => f.outcome)).toEqual(["guessed"]);
  });

  it("a hold shorter than 250 ms does not fire", () => {
    const d = calibrated();
    // Smoothed angle crosses the trigger at ~150 ms; drop back at 300 ms.
    expect(feed(d, 50, 0, 300)).toEqual([]);
    expect(feed(d, 0, 350, 1_500)).toEqual([]);
  });

  it("never fires between the neutral and trigger bands", () => {
    expect(feed(calibrated(), 28, 0, 3_000)).toEqual([]);
    expect(feed(calibrated(), -28, 0, 3_000)).toEqual([]);
  });

  it("hysteresis: holding the tilt fires once; must return to neutral to re-arm", () => {
    const d = calibrated();
    expect(feed(d, 50, 0, 3_000)).toHaveLength(1);

    // Easing back only into the dead band is not enough to re-arm.
    expect(feed(d, 25, 3_050, 4_000)).toEqual([]);
    expect(feed(d, 50, 4_050, 5_000)).toEqual([]);

    // Back to neutral, then tilt again → fires again.
    expect(feed(d, 0, 5_050, 6_000)).toEqual([]);
    expect(feed(d, -50, 6_050, 7_000).map((f) => f.outcome)).toEqual(["skipped"]);
  });

  it("cooldown blocks an immediate re-fire even after returning to neutral", () => {
    const d = new TiltDetector({ alpha: 1 });
    d.calibrate([0]);
    const first = feed(d, 50, 0, TILT_HOLD_MS + 50, 50);
    expect(first).toHaveLength(1);
    const firedAt = first[0]!.t;

    d.sample(0, firedAt + 10);
    const blocked = feed(d, 50, firedAt + 20, firedAt + TILT_COOLDOWN_MS - 10, 10);
    expect(blocked).toEqual([]);
  });

  it("reset clears calibration", () => {
    const d = calibrated();
    d.reset();
    expect(d.isCalibrated).toBe(false);
    expect(feed(d, 60, 0, 1_000)).toEqual([]);
  });
});
