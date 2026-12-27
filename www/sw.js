const CACHE_NAME = 'asisten-guru-v2-shell-35';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './logo.png',
  './logo-dark.png',
  './icon-apple-180.png',
  './icon-192.png',
  './icon-512.png',
  './libs/jspdf.umd.min.js',
  './libs/jspdf.plugin.autotable.min.js',
  './libs/html5-qrcode.min.js',
  './libs/xlsx.full.min.js',
  './libs/pdf.min.js',
  './libs/pdf.worker.min.js',
  './libs/qrcode.min.js',
  './libs/gsap.min.js',
  './libs/ScrollTrigger.min.js',
  './libs/lenis.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    ))
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.endsWith('.workers.dev') ||
    (url.origin !== self.location.origin && url.hostname.endsWith('.pages.dev'))
  ) {
    return;
  }

  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
