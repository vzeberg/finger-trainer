/* Finger Independence — offline shell.
   Bump CACHE whenever a precached file changes, so clients pick the new build up. */
const CACHE = "finger-trainer-v3";
const NAV_TIMEOUT = 3000;   // don't let a dead-slow network hold the launch hostage
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;

  // the page itself: prefer the network so a new build lands on the next launch
  if (req.mode === "navigate") {
    const net = Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), NAV_TIMEOUT)),
    ]);

    // waitUntil must be called while the event is still being dispatched — calling it later,
    // from inside a .then(), throws InvalidStateError once respondWith has settled.
    // Registering it before respondWith also guarantees these clones are taken before the
    // navigation starts consuming the body.
    e.waitUntil(
      net.then(res => {
        // Only a real same-origin 200 may become the app shell. Without this check a
        // captive-portal interstitial or a 5xx error page overwrites the cached app, and that
        // is what the user gets the next time they open the trainer offline.
        if (!(res && res.ok && res.type === "basic")) return;
        const a = res.clone(), b = res.clone();
        // keep "./" and "./index.html" in step: a navigation only ever refreshes the former,
        // so the latter would stay frozen at the install build forever
        return caches.open(CACHE).then(c => Promise.all([c.put(req, a), c.put("./index.html", b)]));
      }).catch(() => {})
    );

    e.respondWith(
      net.catch(() => caches.match(req).then(r => r || caches.match("./index.html")))
    );
    return;
  }

  // assets: serve from cache, refresh in the background.
  // The refresh is deliberately fire-and-forget: on a cache hit respondWith settles at once,
  // so by the time this lands the event is over and waitUntil would throw.
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        // with no cache hit AND no network there is nothing to serve; resolving to `undefined`
        // would make respondWith throw a TypeError, so produce a real error response instead
        .catch(() => hit || new Response("", { status: 504, statusText: "Offline" }));
      return hit || net;
    })
  );
});
