// Dial & Hold offline cache. Bump VERSION whenever you upload new app files.
const VERSION = 'dh-v14';
const CORE = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'favicon.png', 'apple-touch-icon-blaze.png', 'apple-touch-icon-nv.png', 'favicon-blaze.png', 'favicon-nv.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// The app page and config.js: try the network first (so updates show up right away), fall back to the cache when offline or slow.
// Icons and fonts: serve from the cache and refresh it in the background.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return; // sync traffic (Supabase) always goes straight to the network
  const fresh = sameOrigin && (req.mode === 'navigate' || /\/(index\.html|config\.js)?$/.test(url.pathname) || url.pathname.endsWith('config.js'));
  e.respondWith(caches.open(VERSION).then(async cache => {
    const fromNet = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (fresh) {
      const timeout = new Promise(r => setTimeout(() => r(null), 4000));
      const res = await Promise.race([fromNet, timeout]);
      if (res) return res;
      const hit = await cache.match(req, {ignoreSearch: true}) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      if (hit) { e.waitUntil(fromNet); return hit; }
      return (await fromNet) || Response.error();
    }
    const hit = await cache.match(req, {ignoreSearch: sameOrigin});
    if (hit) { e.waitUntil(fromNet); return hit; }
    return (await fromNet) || Response.error();
  }));
});
