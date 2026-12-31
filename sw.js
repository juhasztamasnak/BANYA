// Cache only the public application shell, never Supabase data.
// Bump VERSION with package.json and the footer for every release.
const VERSION = '0.14.0';
const SCOPE = self.registration.scope;
const PREFIX = 'banya-shell:' + SCOPE + ':';
const CACHE = PREFIX + VERSION + '-recovery';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(SCOPE).hostname);
const SHELL = [
  './index.html', './theme.js', './styles.css', './app.js', './model.js', './cloud.js',
  './cloud-config.js', './pwa.js', './schedule.js', './stays.js', './expenses.js', './expense-form.js', './activities.js', './activity-form.js', './meals.js', './meal-form.js', './shopping.js', './shopping-form.js', './balaton.jpg', './dashboard.js', './trip-sync.js', './trip-navigation.js', './manifest.webmanifest',
  './photos.js', './icons/icon-192.png', './icons/icon-512.png'
].map(path => new URL(path, SCOPE).href);
const INDEX = SHELL[0];
const PUBLIC_ASSETS = new Set(SHELL);

self.addEventListener('install', event => {
  // Local development always loads fresh files from the local server.
  if (!LOCAL) event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(url => new Request(url, {cache: 'reload'})))
  ));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'BANYA_ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (LOCAL || request.method !== 'GET' || request.headers.has('authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== new URL(SCOPE).origin) return;
  // A verification redirect may have a query. Serve the static document
  // without saving that URL, query or network response to the cache.
  const navigation = request.mode === 'navigate' &&
    (url.pathname === new URL(SCOPE).pathname || url.pathname === new URL(INDEX).pathname);
  const key = navigation ? INDEX : request.url;
  if (!PUBLIC_ASSETS.has(key)) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(CACHE)).match(key);
    return cached || fetch(request);
  })());
});

