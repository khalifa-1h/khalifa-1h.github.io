/* MAZAR OMAN — عامل الخدمة: تشغيل بدون إنترنت وتحميل أسرع */
const VERSION = 'eom-v26';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'data.js', 'credits.js', 'config.js', 'appcheck.js', 'i18n.js', 'i18n-en.js', 'privacy.html', '404.html',
  'manifest.webmanifest', 'assets/logo.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'theme.css', 'assets/fonts/fonts.css', 'assets/icons/light.css', 'assets/icons/fill.css', 'assets/img/hero.webp'];
/* مصادر خارجية ثابتة يمكن حفظها (الخطوط والأيقونات ومكتبة QR) — لا نحفظ أبداً طلبات تسجيل الدخول */
const CDN = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com\/@phosphor-icons|cdnjs\.cloudflare\.com\/ajax\/libs\/qrcodejs)\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) caches.open(VERSION).then(c => c.put(req, res)); return res; };

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;

  // الصفحات: الشبكة أولاً ثم النسخة المحفوظة
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => put(req, r.clone()) && r)
      .catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
    return;
  }
  // الصور: المحفوظ أولاً
  if (same && url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => put(req, r.clone()) && r)));
    return;
  }
  // ملفات التطبيق: الشبكة أولاً (أحدث نسخة دائماً) ثم المحفوظ عند انقطاع الإنترنت
  if (same) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => put(req, r.clone()) && r)
      .catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  // المصادر الخارجية الثابتة: المحفوظ فوراً مع تحديث في الخلفية
  if (CDN.test(req.url)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => put(req, r.clone()) && r).catch(() => hit);
      return hit || net;
    }));
  }
});

/* الضغط على إشعار حجز جديد: نفتح لوحة المزوّد على ذلك الحجز */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { id, url } = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => new URL(c.url).pathname.endsWith('/provider.html'));
    if (win) { win.postMessage({ type: 'open-booking', id }); return win.focus(); }
    return self.clients.openWindow(url || 'provider.html');
  }));
});
