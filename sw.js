// Service worker: tiene una copia dell'app sul dispositivo.
// File dell'app: prima la rete (così gli aggiornamenti arrivano subito), cache se offline.
// Librerie Firebase (versione fissa nell'URL): prima la cache.
const CACHE = 'diario-v2';
const SHELL = ['./', 'index.html', 'style.css', 'script.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const stessaOrigine = url.origin === self.location.origin;
  const libreria = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!stessaOrigine && !libreria) return; // database e login passano direttamente dalla rete

  if (libreria) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copia));
        return res;
      }))
    );
    return;
  }
  e.respondWith(
    fetch(req).then((res) => {
      const copia = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copia));
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});
