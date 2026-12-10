"use client";

import { useEffect } from "react";

/**
 * Marks immersive shell for iOS home-screen PWAs (navigator.standalone),
 * where CSS display-mode alone can miss the first paint.
 */
export function ShellMode() {
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const standaloneMq = window.matchMedia("(display-mode: standalone)").matches;
      const iosStandalone =
        "standalone" in navigator &&
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      root.dataset.shell =
        standaloneMq || iosStandalone ? "immersive" : "default";
    };

    sync();
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      delete root.dataset.shell;
    };
  }, []);

  return null;
}
