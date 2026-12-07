"use client";

import { useEffect, useRef } from "react";

/** Keep the screen awake during an active Elias session. */
export function useWakeLock(active: boolean): void {
  const lockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }

    let cancelled = false;

    async function acquire() {
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        lockRef.current = sentinel;
        sentinel.addEventListener("release", () => {
          lockRef.current = null;
        });
      } catch {
        /* unsupported / denied */
      }
    }

    void acquire();

    const onVisible = () => {
      if (document.visibilityState === "visible" && active) {
        void acquire();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      const lock = lockRef.current;
      lockRef.current = null;
      void lock?.release();
    };
  }, [active]);
}
