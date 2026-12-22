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
const MAIN_SCOPE = new URL("./", self.location.href).pathname;
const APP_CACHE = "protoveres-divine-shell-v1";
const OFFLINE_URL = new URL("offline.html", self.registration.scope).href;
const CORE_ASSETS = [
  OFFLINE_URL,
  new URL("divine-icon-192.png", self.registration.scope).href,
  new URL("divine-icon-512.png", self.registration.scope).href,
  new URL("logo.png", self.registration.scope).href
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith("protoveres-divine-") && key !== APP_CACHE)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(MAIN_SCOPE) || url.pathname.startsWith(MAIN_SCOPE + "press/")) return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(OFFLINE_URL)) ||
        new Response("You are offline. Reconnect to use Protoveres Divine Path.", {
          headers: {"Content-Type":"text/plain; charset=utf-8"}
        })
      )
    );
  }
});

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || "Protoveres";
  const body =
    payload.notification?.body ||
    payload.data?.body ||
    "Có thông báo mới trên Protoveres.";

  const link =
    payload.data?.link ||
    "https://heheboyme.github.io/Protoveres_Divine-Path-Portal/";

  self.registration.showNotification(title, {
    body,
    icon: "https://heheboyme.github.io/Protoveres_Divine-Path-Portal/divine-icon-192.png",
    badge: "https://heheboyme.github.io/Protoveres_Divine-Path-Portal/divine-icon-192.png",
    data: { link }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const url =
    event.notification?.data?.link ||
    "https://heheboyme.github.io/Protoveres_Divine-Path-Portal/";

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(url);
          }
          return;
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});