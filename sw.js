/* Finger Trainer — offline shell.
   Bump CACHE whenever a precached file changes, so clients pick the new build up. */
const CACHE = "finger-trainer-v17";
// Older workers ignore query strings. Version these filenames in all pages.
const FRETBOARD = "./fretboard.v3.js";
const STYLES = "./trainer.v3.css";
const NAV_TIMEOUT = 3000;   // don't let a dead-slow network hold the launch hostage
// Only the directory and index are aliases. Each drill keeps its own offline page.
const PAGES = [["./", "./index.html"], ["./barre.html"], ["./warmup.html"]];
const ASSETS = [
  "./manifest.webmanifest",
  STYLES,
  "./trainer.js",
  FRETBOARD,
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
];

function isPage(res) {
  return res.status === 200 && res.type === "basic" && !res.redirected &&
    /^text\/html(?:\s*;|$)/i.test(res.headers.get("Content-Type") || "");
}

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const files = [...PAGES.flat(), ...ASSETS];
    await cache.addAll(files.map(path => new Request(path, {cache:"reload"})));
    // Keep the previous worker active if the host served a non-HTML file as a page.
    const pages = await Promise.all(PAGES.flat().map(path => cache.match(path)));
    if (!pages.every(isPage)) throw new Error("Invalid offline pages");
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => /^finger-trainer-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  url.search = url.hash = "";
  const scope = self.registration.scope;
  if (!url.href.startsWith(scope)) return;
  const path = "./" + url.href.slice(scope.length);

  // the page itself: prefer the network so a new build lands on the next launch
  if (req.mode === "navigate") {
    const keys = PAGES.find(group => group.includes(path));
    if (!keys) return;
    const net = Promise.race([
      fetch(req, {cache:"no-cache"}),
      new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), NAV_TIMEOUT)),
    ]);

    // waitUntil must be called while the event is still being dispatched — calling it later,
    // from inside a .then(), throws InvalidStateError once respondWith has settled.
    // Registering it before respondWith also guarantees these clones are taken before the
    // navigation starts consuming the body.
    e.waitUntil(
      net.then(res => {
        if (!isPage(res)) return;
        const copies = keys.map(() => res.clone());
        return caches.open(CACHE).then(c => Promise.all(keys.map((key, i) => c.put(key, copies[i]))));
      }).catch(() => {})
    );

    const fallback = async res => (await caches.match(path, {cacheName: CACHE})) || res;
    e.respondWith(net.then(
      res => res.status >= 500 || (res.status === 200 && !isPage(res)) ? fallback(res) : res,
      () => fallback(Response.error())
    ));
    return;
  }

  // Previously cached HTML can still request earlier filenames.
  const asset = path === "./trainer.css" || path === "./trainer.v2.css" ? STYLES :
    path === "./fretboard.v2.js" || path === "./fretboard.js" ? FRETBOARD : path;
  if (asset === FRETBOARD || asset === STYLES) {
    e.respondWith(caches.match(asset, {cacheName: CACHE}).then(hit => hit || fetch(asset)));
    return;
  }
  if (!ASSETS.includes(path)) return;
  // Register the refresh during dispatch so it can finish after a cache hit.
  const net = fetch(req);
  e.waitUntil(net.then(res => {
    if (res.status !== 200 || res.redirected || res.type !== "basic") return;
    const copy = res.clone();
    return caches.open(CACHE).then(c => c.put(path, copy));
  }).catch(() => {}));
  e.respondWith(
    caches.match(path, {cacheName: CACHE}).then(hit =>
      hit || net.catch(() => new Response("", { status: 504, statusText: "Offline" }))
    )
  );
});
