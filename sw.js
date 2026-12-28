const CACHE_NAME = 'salman-pwa-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './audio_manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];
// AUDIO_ASSETS_START
const AUDIO_ASSETS = [];
// AUDIO_ASSETS_END

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      // Pre-cache audio files in small batches so install never times out
      const batchSize = 15;
      for (let i = 0; i < AUDIO_ASSETS.length; i += batchSize) {
        const batch = AUDIO_ASSETS.slice(i, i + batchSize);
        await Promise.allSettled(batch.map((url) => cache.add(url)));
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
