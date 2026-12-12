/* MILSOFT ADV — guarda só os arquivos do site para abrir rápido. Nunca guarda dados do banco (Supabase). */
const CACHE = "milsoft-v1";
const ARQUIVOS = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("milsoft-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
 const r = e.request; if (r.method !== "GET") return;
 const u = new URL(r.url);
 if (u.origin !== location.origin || !u.pathname.includes("/milsoft/")) return;
 e.respondWith(caches.open(CACHE).then(async c => {
  try {
   const res = await fetch(r, { cache: "no-cache" });
   if (res && res.ok) c.put(r.mode === "navigate" ? "index.html" : r, res.clone());
   return res;
  } catch (x) {
   return (await c.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? c.match("index.html") : Response.error());
  }
 }));
});
