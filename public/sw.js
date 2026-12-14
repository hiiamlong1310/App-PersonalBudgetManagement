/* Service worker tự viết: cache vỏ ứng dụng (HTML/JS/CSS/font) để mở nhanh và dùng được khi offline.
   KHÔNG cache gọi API GitHub (dữ liệu nằm trong IndexedDB, đã mã hoá). */
const VERSION = 'v1';
const CACHE = `finance-shell-${VERSION}`;
const SCOPE = self.registration.scope; // .../finance-app/

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(SCOPE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('finance-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;

  // Trang HTML: mạng trước, rơi về cache khi offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then((r) => r || caches.match(SCOPE))),
    );
    return;
  }
  // Tài nguyên tĩnh (có hash trong tên): cache trước
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
