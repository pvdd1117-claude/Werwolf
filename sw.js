// Bei jeder Änderung an den App-Dateien die Version hochzählen.
const CACHE = 'mondheuler-v1';
const FILES = ['./', './index.html', './style.css', './app.js', './game.js', './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => e.respondWith(
  caches.match(e.request, { ignoreSearch: true }).then(hit => hit ?? fetch(e.request))));
