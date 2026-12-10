/** Register the Who Am I–scoped service worker (production only). */
export function registerWhoAmIServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (process.env.NODE_ENV !== "production") return;
  if (!("serviceWorker" in navigator)) return;

  const register = () => {
    void navigator.serviceWorker
      .register("/games/who-am-i/sw.js", { scope: "/games/who-am-i/" })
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
