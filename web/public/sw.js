/* Titan service worker: offline app shell, fresh data, never caches personal requests.
   - Navigations: network first, fall back to the cached app shell (index.html) when offline.
   - Built assets (hashed file names): cache first.
   - Data snapshots (/titan/data/): stale-while-revalidate, so the app opens instantly and refreshes in the background.
   - API calls (/titan/api/): network only. Body-fat estimates and coach questions are never stored. */

// Filled in at build time (vite.config.ts): every hashed asset and the data snapshots, so the whole app works
// offline after the first visit, not only the screens already opened.
const PRECACHE = self.__TITAN_PRECACHE || [];
const VERSION = self.__TITAN_VERSION || "titan-dev";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const DATA = `${VERSION}-data`;
const BASE = new URL(self.registration.scope).pathname; // "/titan/"

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((c) => c.addAll([BASE, `${BASE}manifest.webmanifest`, `${BASE}icon.svg`]))
      .then(() => caches.open(ASSETS))
      .then((c) => c.addAll(PRECACHE.filter((u) => !u.startsWith("data/")).map((u) => BASE + u)))
      .then(() => caches.open(DATA))
      .then((c) => c.addAll(PRECACHE.filter((u) => u.startsWith("data/")).map((u) => BASE + u)).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  if (url.pathname.startsWith(`${BASE}api/`)) return; // network only

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(BASE, copy));
          return res;
        })
        .catch(() => caches.match(BASE, { ignoreVary: true })),
    );
    return;
  }

  if (url.pathname.startsWith(`${BASE}data/`)) {
    event.respondWith(
      caches.open(DATA).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
        const network = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  if (url.pathname.startsWith(`${BASE}assets/`) || /\.(woff2|svg|png|webp|avif|ico)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const cached = await cache.match(req, { ignoreVary: true });
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
  }
});
