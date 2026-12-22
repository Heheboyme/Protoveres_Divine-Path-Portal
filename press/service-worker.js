importScripts("https://www.gstatic.com/firebasejs/12.1.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.1.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDMO3B9o5Wsd5c42hSIpj_iiKL1wTLbJNg",
  authDomain: "protoveres-wiki.firebaseapp.com",
  projectId: "protoveres-wiki",
  storageBucket: "protoveres-wiki.firebasestorage.app",
  messagingSenderId: "164663077620",
  appId: "1:164663077620:web:3497f37ffed540b8520ca1"
});
const messaging = firebase.messaging();

const PRESS_SCOPE = new URL(self.registration.scope).pathname;
const CACHE_NAME = "protoveres-press-shell-v2";
const OFFLINE_URL = new URL("offline.html", self.registration.scope).href;
const CORE_ASSETS = [
  OFFLINE_URL,
  new URL("favicon.svg", self.registration.scope).href,
  new URL("app-icon-192.png", self.registration.scope).href,
  new URL("app-icon-512.png", self.registration.scope).href,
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

function safeNotificationUrl(value) {
  try {
    const target = new URL(value || "./", self.registration.scope);
    const scope = new URL(self.registration.scope);
    if (target.origin === scope.origin && target.pathname.startsWith(PRESS_SCOPE)) return target.href;
  } catch {}
  return self.registration.scope;
}

messaging.onBackgroundMessage(payload => {
  const title = payload.notification?.title || payload.data?.title || "Protoveres Press";
  const body = payload.notification?.body || payload.data?.body || "A new Press story has been published.";
  const link = safeNotificationUrl(payload.data?.link || "./");
  const icon = new URL("app-icon-192.png", self.registration.scope).href;
  return self.registration.showNotification(title, {
    body,
    icon,
    badge: icon,
    tag: payload.data?.notificationId || "protoveres-press-update",
    data: { link }
  });
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = safeNotificationUrl(event.notification?.data?.link || "./");
  event.waitUntil(
    self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clientList => {
      for (const client of clientList) {
        const clientUrl = new URL(client.url);
        if (clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith(PRESS_SCOPE)) {
          if ("focus" in client) client.focus();
          if ("navigate" in client) return client.navigate(targetUrl);
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
