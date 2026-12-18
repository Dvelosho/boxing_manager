/* Boxing Manager service worker (ÉPICA 8 B.9)
 * Cache-first for static assets; network-first for navigations.
 * Workbox-style strategy without requiring a build plugin in v1.
 *
 * The build replaces __BM_CACHE_VERSION__ with a hash of /sprites, /audio, /video, /icons and
 * the bundle (build/assetsVersion.ts). New art → new cache name → the old
 * caches are deleted on activate, so replaced files are fetched again.
 */

const CACHE_VERSION = "__BM_CACHE_VERSION__";
const CACHE_STATIC = `bm-static-${CACHE_VERSION}`;
const CACHE_DYNAMIC = `bm-dynamic-${CACHE_VERSION}`;
const OFFLINE_URL = "/offline.html";

// Do NOT precache "/" or "/index.html": a stale shell after deploy points at
// deleted hashed chunks and React.lazy then paints a black empty screen.
const PRECACHE = [
  "/offline.html",
  "/manifest.json",
  "/sprites/icon-192.png",
  "/sprites/icon-512.png",
  "/icons/mbm-mark.svg",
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
  // Media elements send Range requests; caching a 206 breaks later playback.
  if (request.headers.has("range")) {
    event.respondWith(fetch(request));
    return;
  }
  const isStatic =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/sprites/") ||
    url.pathname.startsWith("/audio/") ||
    url.pathname.startsWith("/video/") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".mp3") ||
    url.pathname.endsWith(".wav") ||
    url.pathname.endsWith(".mp4") ||
    url.pathname.endsWith(".woff2");

  if (isStatic) {
    // cache-first
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            // A missing file (404) must not stick: the renderer falls back and
            // retries once the art exists.
            if (!res.ok) return res;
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
