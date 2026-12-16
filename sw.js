// GYM LOG: service worker. Кладёт все файлы приложения в кэш при первом открытии и потом отдаёт их без сети.
// ВАЖНО: при каждой выкладке новой версии меняйте VERSION (то же число, что ?v= в index.html).
// Новая версия скачивается в фоне и включается при следующем запуске приложения. Данные (IndexedDB) не затрагиваются.
const VERSION = '46';
const CACHE = `gymlog-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-512.png',
  'css/app.css',
  'css/fonts.css',
  'fonts/inter-cyrillic-wght-normal.woff2',
  'fonts/inter-latin-wght-normal.woff2',
  'vendor/chart.umd.min.js',
  'js/config.js',
  'js/utils.js',
  'js/storage.js',
  'js/logic.js',
  'js/ui.js',
  'js/timer.js',
  'js/workout.js',
  'js/keyboard.js',
  'js/history.js',
  'js/charts.js',
  'js/volume.js',
  'js/calendar.js',
  'js/programs.js',
  'js/settings.js',
  'js/app.js',
  'js/kblog.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' — мимо HTTP-кэша браузера, чтобы не взять устаревшие файлы; если хоть один не скачался, установка отменяется
    await Promise.all(FILES.map(f => cache.add(new Request(f, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('gymlog-') && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return; // чужие адреса идут напрямую в сеть
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // ignoreSearch: ?v=… в адресах не мешает найти файл
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await cache.match('index.html');
      if (page) return page;
    }
    try {
      return await fetch(req);
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
