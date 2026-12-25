// Service worker for the mobile shell: network-only pass-through (the data is live
// from DSH), just enough so the browser treats the page as an installable PWA.
self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
