/* Guarda os arquivos do site para abrir sem internet. Não guarda nem envia dados de casos. */
const CACHE = "quadro-casos-v2";
const ARQUIVOS = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "icons/favicon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
 const r = e.request; if (r.method !== "GET") return;
 const u = new URL(r.url);
 const fonte = u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";
 if (u.origin !== location.origin && !fonte) return;
 e.respondWith(caches.open(CACHE).then(async c => {
  const salvo = await c.match(r, { ignoreSearch: r.mode === "navigate" });
  const rede = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; }).catch(() => salvo || (r.mode === "navigate" ? c.match("index.html") : undefined));
  return salvo || rede;
 }));
});
