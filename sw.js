// __APP_VERSION_START__
const APP_VERSION = 'v3.0';
// __APP_VERSION_END__
const APP_CACHE = `salman-app-${APP_VERSION}`;
const AUDIO_CACHE = 'salman-audio-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './audio_manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png'
];
// AUDIO_ASSETS_START
const AUDIO_ASSETS = [];
// AUDIO_ASSETS_END

self.addEventListener('install', (event) => {
  // Note: We intentionally do NOT call self.skipWaiting() here so that
  // existing users see the sleek "New version ready — Update" banner and apply it with 1 tap.
  // First-time installs activate immediately by browser specification.
  event.waitUntil(
    (async () => {
      const appCache = await caches.open(APP_CACHE);
      // Force fresh network fetch for core app files on every new version
      await Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((resp) => (resp.ok ? appCache.put(url, resp) : null))
            .catch(() => appCache.add(url).catch(() => null))
        )
      );

      // Persistent audio cache: only download MP3s not already cached!
      const audioCache = await caches.open(AUDIO_CACHE);
      const missingAudio = [];
      for (const url of AUDIO_ASSETS) {
        const hit = await audioCache.match(url);
        if (!hit) missingAudio.push(url);
      }
      const batchSize = 15;
      for (let i = 0; i < missingAudio.length; i += batchSize) {
        const batch = missingAudio.slice(i, i + batchSize);
        await Promise.allSettled(batch.map((url) => audioCache.add(url)));
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_CACHE && k !== AUDIO_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);

  // Never serve version.json from cache so update checks are always accurate
  if (reqUrl.pathname.endsWith('/version.json') || reqUrl.pathname === '/version.json') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(
        () => new Response(JSON.stringify({ version: APP_VERSION, offline: true }), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const targetCache = reqUrl.pathname.includes('/audio/') ? AUDIO_CACHE : APP_CACHE;
            const clone = resp.clone();
            caches.open(targetCache).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
