/* Who Am I PWA service worker — scope /games/who-am-i/
 * Bump CACHE_NAME when changing strategies so activate drops old caches.
 */
const CACHE_NAME = "whoami-pwa-v1";
const SHELL_URLS = ["/games/who-am-i", "/games/who-am-i?source=pwa"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(SHELL_URLS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("whoami-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isPackJson(pathname) {
  return (
    pathname.startsWith("/games/who-am-i/packs/") && pathname.endsWith(".json")
  );
}

function isPackManifest(pathname) {
  return pathname === "/games/who-am-i/packs/manifest.json";
}

function isNextStatic(pathname) {
  return pathname.startsWith("/_next/static/");
}

function isWhoAmINavigation(request, url) {
  return (
    request.mode === "navigate" &&
    (url.pathname === "/games/who-am-i" ||
      url.pathname.startsWith("/games/who-am-i/"))
  );
}

/** PWA assets: own manifest plus the Elias icons it borrows for now. */
function isPwaAsset(pathname) {
  return (
    pathname.startsWith("/games/who-am-i/pwa/") ||
    pathname.startsWith("/games/elias/pwa/")
  );
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, fallbackUrl) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (fallbackUrl) {
      const shell = await caches.match(fallbackUrl);
      if (shell) return shell;
    }
    throw new Error("offline");
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const { pathname } = url;

  if (isPackManifest(pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (isPackJson(pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (isNextStatic(pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (isWhoAmINavigation(request, url)) {
    event.respondWith(networkFirst(request, "/games/who-am-i"));
    return;
  }

  if (isPwaAsset(pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
