// Saram École GN : fonctionnement hors connexion
// Version 2.51.11 : à publier avec index.html
const CACHE = "gn-notes-1"; // même nom que dans index.html (mise à jour de l'application)
const PAGE = new URL("./index.html", self.location).href;

// Sans ces fichiers, l'application ne peut pas s'ouvrir
const ESSENTIELS = [
  PAGE,
  "https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"
];
// Utiles, mais leur échec ne bloque pas l'installation
const OPTIONNELS = [
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js"
];

async function garder(cache, url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " : " + r.status);
  await cache.put(url, r);
}

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ESSENTIELS.map(u => garder(cache, u)));
    await Promise.allSettled(OPTIONNELS.map(u => garder(cache, u)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Recherche de mise à jour : toujours sur internet
  if (req.cache === "no-store" || url.searchParams.has("_v")) return;

  // Ouverture de l'application : la copie du téléphone d'abord
  if (req.mode === "navigate") {
    const racine = new URL("./", self.location).pathname;
    if (url.pathname === racine || url.pathname === new URL(PAGE).pathname) {
      e.respondWith(caches.match(PAGE).then(c => c || fetch(req)));
    }
    return;
  }

  // Les données Supabase ne sont jamais mises en cache ici
  const fichier = url.origin === self.location.origin ||
    url.hostname === "cdnjs.cloudflare.com" || url.hostname === "cdn.jsdelivr.net";
  if (!fichier) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const copie = await cache.match(req, { ignoreVary: true });
    if (copie) return copie;
    // Les scripts venant d'un CDN sont redemandés en mode « cors » : sinon la réponse est opaque
    // et ne peut pas être gardée (la lecture de photo ne marcherait pas sans internet)
    const r = await fetch(url.origin === self.location.origin ? req : new Request(req.url, { mode: "cors", credentials: "omit" }));
    if (r.ok) e.waitUntil(cache.put(req, r.clone()));
    return r;
  })());
});
