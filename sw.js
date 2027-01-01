// Lets the app open offline. Always tries the network first, so an update shows on the next visit.
const CACHE = "exercise-loop";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(["./", "app.js", "style.css", "manifest.webmanifest", "icon-192.png"]))) });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(e.request, c))) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
