/* Build step replaces the two PWA placeholders with this export's asset list. */
const CACHE_NAME = "studyprep-pwa-__PWA_CACHE_VERSION__";
const PRECACHE_FILES = __PWA_PRECACHE_FILES__;
const APP_SCOPE_URL = new URL(self.registration.scope);
const APP_SCOPE_PATH = APP_SCOPE_URL.pathname;
const APP_SHELL_URL = new URL("index.html", APP_SCOPE_URL).href;
const OFFLINE_URL = new URL("offline.html", APP_SCOPE_URL).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = PRECACHE_FILES.map((file) => new URL(file, APP_SCOPE_URL).href);
      await cache.addAll(urls);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(
            (cacheName) =>
              cacheName.startsWith("studyprep-pwa-") && cacheName !== CACHE_NAME,
          )
          .map((cacheName) => caches.delete(cacheName)),
      );
      await self.clients.claim();
    })(),
  );
});

function isAppShellAsset(url) {
  if (url.origin !== APP_SCOPE_URL.origin || !url.pathname.startsWith(APP_SCOPE_PATH)) {
    return false;
  }
  const relativePath = url.pathname.slice(APP_SCOPE_PATH.length);
  return (
    relativePath.startsWith("_expo/static/") ||
    relativePath.startsWith("assets/") ||
    relativePath.startsWith("icons/")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== APP_SCOPE_URL.origin) return;

  if (request.mode === "navigate" && url.pathname.startsWith(APP_SCOPE_PATH)) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(APP_SHELL_URL, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cached = (await cache.match(request)) || (await cache.match(APP_SHELL_URL));
          if (cached) return cached;
          // Never hand the browser an empty navigation: an offline start must
          // explain itself and offer a retry instead of a blank page.
          const offline = await cache.match(OFFLINE_URL);
          if (offline) return offline;
          return new Response(
            "<!DOCTYPE html><meta name=viewport content='width=device-width,initial-scale=1'><title>StudyPrep</title><body style=\"margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f3eff9;color:#26163e\"><div style=\"max-width:420px;padding:22px;border-radius:18px;background:#fff;border:1px solid #e4daf0\"><p style=\"margin:0 0 8px;font-size:11px;letter-spacing:1.3px;font-weight:700;color:#7e6c9a\">STUDYPREP</p><h1 style=\"margin:0 0 10px;font-size:22px;line-height:28px;font-weight:800\">You&rsquo;re offline</h1><p style=\"margin:0 0 16px;font-size:14px;line-height:21px;color:#5d4b72\">Turn Wi-Fi or mobile data back on, then reload. Saved materials stay on this device.</p><button onclick=\"location.reload()\" style=\"width:100%;min-height:48px;border:0;border-radius:14px;background:#5921db;color:#fff;font-size:15px;font-weight:800\">Retry</button></div></body>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }
      })(),
    );
    return;
  }

  if (!isAppShellAsset(url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return new Response("Offline", { status: 504, statusText: "Offline" });
      }
    })(),
  );
});
