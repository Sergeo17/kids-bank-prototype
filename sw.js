// Tiny offline cache: network first, fall back to cache. Bump VERSION to refresh.
const VERSION = 'piggy-v11';
const FILES = ['./', 'index.html', 'styles.css', 'styles.css?v=11', 'app.js', 'app.js?v=11', 'engine.js', 'engine.js?v=11', 'manifest.webmanifest', 'manifest.webmanifest?v=11', 'vendor/qrcode-generator.js', 'vendor/qrcode-generator.js?v=11', 'vendor/jsQR.min.js', 'vendor/jsQR.min.js?v=11', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return; // never touch bank API calls
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
