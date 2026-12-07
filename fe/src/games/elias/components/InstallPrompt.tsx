"use client";

import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n";

const DISMISS_KEY = "tga:elias:install-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    "standalone" in navigator &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return mq || iosStandalone;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** True Safari on iOS (not Chrome/Firefox/Edge wrappers). */
function isIosSafari(): boolean {
  if (!isIosDevice()) return false;
  const ua = navigator.userAgent;
  return /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser/.test(ua);
}

export function InstallPrompt() {
  const t = useT();
  const [hidden, setHidden] = useState(true);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [ios, setIos] = useState(false);
  const [iosSafari, setIosSafari] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* ignore */
    }

    const onIos = isIosDevice();
    setIos(onIos);
    setIosSafari(isIosSafari());
    setHidden(false);

    // Chromium install prompt never fires on iOS (all browsers are WebKit).
    if (onIos) return;

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  if (hidden) return null;

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    try {
      await deferred.userChoice;
    } catch {
      /* ignore */
    }
    setDeferred(null);
    dismiss();
  }

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  const body = ios
    ? iosSafari
      ? t("elias.lobby.installIos")
      : t("elias.lobby.installIosOther")
    : deferred
      ? t("elias.lobby.installAndroid")
      : t("elias.lobby.installGeneric");

  return (
    <aside className="elias-install" role="note">
      <div className="elias-install-body">
        <p className="elias-install-title">{t("elias.lobby.installTitle")}</p>
        <p className="muted elias-install-text">{body}</p>
      </div>
      <div className="elias-install-actions">
        {deferred && !ios ? (
          <button type="button" className="btn" onClick={() => void install()}>
            {t("elias.lobby.installAction")}
          </button>
        ) : null}
        <button type="button" className="btn secondary" onClick={dismiss}>
          {t("elias.lobby.installDismiss")}
        </button>
      </div>
    </aside>
  );
}
