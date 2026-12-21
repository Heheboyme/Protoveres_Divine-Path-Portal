const PRESS_SCOPE = new URL(self.registration.scope).pathname;
const CACHE_NAME = "protoveres-press-shell-v1";
const OFFLINE_URL = new URL("offline.html", self.registration.scope).href;
const CORE_ASSETS = [
  OFFLINE_URL,
  new URL("favicon.svg", self.registration.scope).href,
  new URL("styles.css", self.registration.scope).href,
  new URL("pwa.js", self.registration.scope).href,
  new URL("app.js", self.registration.scope).href,
  new URL("story.js", self.registration.scope).href,
  new URL("editor.js", self.registration.scope).href,
  new URL("appeal.js", self.registration.scope).href,
  new URL("firebase-config.js", self.registration.scope).href,
  new URL("site-shell.js", self.registration.scope).href,
  new URL("site-shell-entry.js", self.registration.scope).href
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith("protoveres-press-") && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(PRESS_SCOPE)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(OFFLINE_URL)) ||
        new Response("You're offline. Reconnect to use Protoveres Press.", {
          headers: {"Content-Type":"text/plain; charset=utf-8"}
        })
      )
    );
    return;
  }

  const isLocalAsset = /\.(?:css|js|svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname);
  if (isLocalAsset) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});