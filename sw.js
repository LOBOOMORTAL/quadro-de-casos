/* Guarda os arquivos do site para abrir sem internet. Não guarda nem envia dados de casos.
   Arquivos do site: busca na rede primeiro (para atualizar logo) e usa a cópia guardada quando estiver sem internet. */
const CACHE = "quadro-casos-v5";
const ARQUIVOS = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "icons/favicon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("quadro-casos-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
 const r = e.request; if (r.method !== "GET") return;
 const u = new URL(r.url);
 const fonte = u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";
 if (u.origin !== location.origin && !fonte) return;
 if (u.pathname.includes("/milsoft/")) return; // o MILSOFT tem o próprio service worker
 if (fonte) {
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(r)) || fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; })));
  return;
 }
 e.respondWith(caches.open(CACHE).then(async c => {
  try {
   const res = await fetch(r, { cache: "no-cache" });
   if (res && res.ok) c.put(r.mode === "navigate" ? "index.html" : r, res.clone());
   return res;
  } catch (x) {
   return (await c.match(r, { ignoreSearch: r.mode === "navigate" })) || (r.mode === "navigate" ? c.match("index.html") : Response.error());
  }
 }));
});
