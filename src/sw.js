/* Keeps a copy of the app so it opens offline. The build fills in the version and file list. */
const CACHE = 'dua-app-' + '__VERSION__', FILES = ['__FILES__'];
const home = new URL('./', self.location.href).href;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('dua-app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(home)) return;
  const saved = () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true, ignoreVary: true }));
  if (url.pathname.includes('/assets/')) { e.respondWith(saved().then((r) => r || fetch(request))); return; } // these names change with their contents
  // everything else is fresh when online
  e.respondWith(fetch(request).catch(async () => (await saved()) || (request.mode === 'navigate' && (await caches.match(home, { ignoreVary: true }))) || Response.error()));
});
