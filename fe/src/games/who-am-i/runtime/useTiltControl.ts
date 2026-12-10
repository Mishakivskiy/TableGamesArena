"use client";

import { useEffect, useRef, useState } from "react";
import { foreheadTiltDeg, TiltDetector } from "../engine";

type UseTiltControlArgs = {
  active: boolean;
  enabled: boolean;
  onOutcome: (outcome: "guessed" | "skipped") => void;
};

export type TiltPermission = "unknown" | "granted" | "denied" | "unavailable";

/**
 * Request iOS motion permission from a user gesture.
 * Returns true if events should be available.
 */
export async function requestMotionPermission(): Promise<TiltPermission> {
  if (typeof window === "undefined") return "unavailable";
  const DOE = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<"granted" | "denied">;
  };
  if (typeof DOE.requestPermission === "function") {
    try {
      const res = await DOE.requestPermission();
      return res === "granted" ? "granted" : "denied";
    } catch {
      return "denied";
    }
  }
  return "granted";
}

export function useTiltControl({
  active,
  enabled,
  onOutcome,
}: UseTiltControlArgs) {
  const detectorRef = useRef(new TiltDetector());
  const onOutcomeRef = useRef(onOutcome);
  onOutcomeRef.current = onOutcome;
  const [permission, setPermission] = useState<TiltPermission>("unknown");
  const [eventsSeen, setEventsSeen] = useState(false);
  const [fallbackTap, setFallbackTap] = useState(false);

  const recalibrate = () => {
    detectorRef.current.reset();
    const samples: number[] = [];
    const start = performance.now();
    const collect = (e: DeviceOrientationEvent) => {
      const angle = foreheadTiltDeg(e.beta, e.gamma);
      if (angle != null) samples.push(angle);
      if (performance.now() - start >= 500) {
        window.removeEventListener("deviceorientation", collect);
        detectorRef.current.calibrate(samples.length ? samples : [0]);
      }
    };
    window.addEventListener("deviceorientation", collect);
    setTimeout(() => {
      window.removeEventListener("deviceorientation", collect);
      if (!detectorRef.current.isCalibrated) {
        detectorRef.current.calibrate(samples.length ? samples : [0]);
      }
    }, 600);
  };

  useEffect(() => {
    if (!active || !enabled) return;

    const detector = detectorRef.current;
    let cancelled = false;
    let sawEvent = false;
    const watchdog = window.setTimeout(() => {
      if (!cancelled && !sawEvent) {
        setFallbackTap(true);
        setPermission((p) => (p === "granted" ? "unavailable" : p));
      }
    }, 2000);

    const onOrient = (e: DeviceOrientationEvent) => {
      sawEvent = true;
      setEventsSeen(true);
      const angle = foreheadTiltDeg(e.beta, e.gamma);
      if (angle == null) return;
      if (!detector.isCalibrated) {
        detector.calibrate([angle]);
      }
      const outcome = detector.sample(angle, performance.now());
      if (outcome) onOutcomeRef.current(outcome);
    };

    void (async () => {
      const perm = await requestMotionPermission();
      if (cancelled) return;
      setPermission(perm);
      if (perm !== "granted") {
        setFallbackTap(true);
        return;
      }
      window.addEventListener("deviceorientation", onOrient);
      recalibrate();
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
      window.removeEventListener("deviceorientation", onOrient);
      detector.reset();
    };
  }, [active, enabled]);

  return {
    permission,
    eventsSeen,
    forceTap: fallbackTap,
    recalibrate,
  };
}
