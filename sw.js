const SHELL = 'muhfz-shell-v1';
const FILES = [
  './', 'index.html', 'styles.css', 'theme.css', 'fonts.css', 'app.js', 'config.js',
  'meta.json', 'mulk.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // نص القرآن: شبكة الأول، وكاش لو النت قطع
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(SHELL + '-api').then(x => x.put(req, c)); return r; })
      .catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    const c = r.clone(); caches.open(SHELL).then(x => x.put(req, c)); return r;
  }).catch(() => caches.match('index.html'))));
});
