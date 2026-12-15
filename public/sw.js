/* Service worker tự viết: cache vỏ ứng dụng (HTML/JS/CSS/font) để mở nhanh và dùng được khi offline.
   KHÔNG cache gọi API GitHub (dữ liệu nằm trong IndexedDB, đã mã hoá). */
const VERSION = 'v3';
const CACHE = `finance-shell-${VERSION}`;
const SCOPE = self.registration.scope; // .../<tên-repo>/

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
  // Tài nguyên tĩnh có hash trong tên (/_next/static/, font, icon): cache trước.
  if (/\/_next\/static\/|\.(?:woff2?|png|webmanifest)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }
  // Còn lại (dữ liệu chuyển trang của Next, tên file KHÔNG có hash): mạng trước, rơi về cache khi offline.
  // Nếu cache trước, sau mỗi lần cập nhật app sẽ lấy nhầm dữ liệu cũ → Next phải tải lại cả trang ("Đang tải…") khi đổi tab.
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)),
  );
});

// Thông báo đẩy 7 giờ sáng (gửi từ GitHub Actions của repo dữ liệu, nội dung đã mã hoá đầu-cuối).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Sổ tài chính', {
    body: d.body || '',
    icon: `${SCOPE}icon-192.png`,
    tag: d.tag || 'so-tai-chinh',
    data: { path: d.path || 'thong-bao/' },
  }));
});

// Chạm vào thông báo: mở (hoặc đưa lên trước) app ở tab Thông báo.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = String((e.notification.data && e.notification.data.path) || '').replace(/^\/+/, '');
  const url = new URL(path, SCOPE).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = list.find((c) => c.url.startsWith(SCOPE));
    if (win) {
      await win.focus();
      if (win.url !== url && 'navigate' in win) await win.navigate(url).catch(() => {});
      return;
    }
    await self.clients.openWindow(url);
  })());
});
