/** Register the Elias-scoped service worker (production only). */
export function registerEliasServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (process.env.NODE_ENV !== "production") return;
  if (!("serviceWorker" in navigator)) return;

  const register = () => {
    void navigator.serviceWorker
      .register("/games/elias/sw.js", { scope: "/games/elias/" })
      .catch(() => {
        /* offline install is best-effort */
      });
  };

  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}
