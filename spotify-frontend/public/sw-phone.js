// Service worker for the phone edition.
// It keeps a copy of the app itself on the phone, so Martify opens even with no internet.
// (Your songs are not in here: they live in the phone's own storage.)

const CACHE = "martify-phone-v1";
const FIRST_FILES = ["/", "/manifest.json", "/favicon.svg", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FIRST_FILES)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Answer from the saved copy straight away, and fetch a fresh copy for next time
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.hostname === "localhost") return; // while you develop, always load fresh files

  event.respondWith(
    caches.match(request).then((saved) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => saved);

      if (saved) {
        event.waitUntil(fresh);
        return saved;
      }
      return fresh;
    })
  );
});
