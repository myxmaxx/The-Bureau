// The Bureau's offline copy. Fresh first: the network is always tried, and the last saved copy is used when it fails or is slow.
const CACHE = "bureau-__BUILD__";          // the build stamps this, so a new edition or design replaces the old copy
const FONTS = "bureau-fonts";
const SHELL = ["./", "style.css", "geo.js", "app.js", "data.json", "manifest.webmanifest", "icon-192.png"];

self.addEventListener("install", e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("bureau-") && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

const save = async (req, res) => { if (res.ok) await (await caches.open(CACHE)).put(req, res.clone()); return res; };

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  const old = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === "navigate" ? caches.match("./") : undefined));
  e.respondWith((async () => {
    const live = fetch(req).then(res => save(req, res));
    live.catch(() => {});
    const slow = new Promise(r => setTimeout(r, 4000)).then(old);
    try { return (await Promise.race([live, slow])) || await live; }
    catch { return (await old()) || Response.error(); }
  })());
});
