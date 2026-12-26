/*
 * Service worker de Veilleurs d'Ambre.
 * Réseau d'abord : la version en ligne est toujours préférée, chaque réponse reçue est copiée dans le cache,
 * et c'est ce cache qui sert hors connexion (musiques comprises, une fois écoutées).
 * Pour forcer le nettoyage de l'ancien cache, changer VERSION (à garder égale à src/version.ts).
 */
const VERSION = 'v0.6.1';
const CACHE = `veilleurs-ambre-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(['bande.js', 'affiche.js', 'img/bande/2.jpg', 'img/bande/3.jpg', 'img/bande/4.jpg', 'img/bande/5.jpg', 'img/bande/6.jpg', 'img/bande/7.jpg', './', 'intro.js', 'socle.js', 'tactile.js', 'manifest.webmanifest', 'icons/icon.svg']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.status === 200) {
          const copie = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copie));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});
