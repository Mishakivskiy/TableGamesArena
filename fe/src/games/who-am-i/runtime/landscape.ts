"use client";

import { useSyncExternalStore } from "react";

const PORTRAIT_QUERY = "(orientation: portrait)";

function subscribePortrait(onChange: () => void): () => void {
  const mq = window.matchMedia(PORTRAIT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function usePortrait(): boolean {
  return useSyncExternalStore(
    subscribePortrait,
    () => window.matchMedia(PORTRAIT_QUERY).matches,
    () => false,
  );
}

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

/**
 * Best-effort fullscreen + landscape lock. Must run inside a user gesture;
 * iOS Safari supports neither, so the rotate gate covers that case.
 */
export async function enterLandscapeFullscreen(): Promise<void> {
  if (typeof document === "undefined") return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    }
  } catch {
    /* unsupported / denied */
  }
  try {
    await (screen.orientation as LockableOrientation | undefined)?.lock?.(
      "landscape",
    );
  } catch {
    /* lock needs fullscreen on Android; unsupported on iOS */
  }
}

export function exitLandscapeFullscreen(): void {
  if (typeof document === "undefined") return;
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* ignore */
  }
  if (document.fullscreenElement && document.exitFullscreen) {
    void document.exitFullscreen().catch(() => {});
  }
}
