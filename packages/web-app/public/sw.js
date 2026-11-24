/* Boxing Manager service worker (ÉPICA 8 B.9)
 * Cache-first for static assets; network-first for navigations.
 * Workbox-style strategy without requiring a build plugin in v1.
 */

const CACHE_STATIC = "bm-static-v1";
const CACHE_DYNAMIC = "bm-dynamic-v1";
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  "/",
  "/index.html",
  "/offline.html",
  "/manifest.json",
  "/sprites/icon-192.png",
  "/sprites/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC).then((cache) => cache.addAll(PRECACHE)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_STATIC && k !== CACHE_DYNAMIC)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isNav = request.mode === "navigate";
  const isStatic =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/sprites/") ||
    url.pathname.startsWith("/audio/") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".woff2");

  if (isStatic) {
    // cache-first
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            const copy = res.clone();
            void caches.open(CACHE_STATIC).then((c) => c.put(request, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // network-first for navigations / dynamic
  event.respondWith(
    fetch(request)
      .then((res) => {
        const copy = res.clone();
        void caches.open(CACHE_DYNAMIC).then((c) => c.put(request, copy));
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNav) {
          const offline = await caches.match(OFFLINE_URL);
          if (offline) return offline;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }),
  );
});
