// kismat offline: the app shell is cached on install; pages and code come fresh from the network when there is one,
// pictures come from the cache first. Readings are computed on the phone, so the app works with no signal.
var V = 'kismat-20';
var CORE = ['./', 'index.html', 'kismat.css', 'kismat.js', 'oracle.js', 'sky.js', 'tarot.js', 'sky3d.js', 'manifest.webmanifest', 'icon-192.png', 'art/cards/back.jpg', 'art/cards/back-s.jpg'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(CORE); }).catch(function () {})); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  var img = /\.(jpg|jpeg|png|webp)$/.test(u.pathname);
  if (img) {
    e.respondWith(caches.match(r).then(function (hit) { return hit || fetch(r).then(function (res) { if (res.ok) { var cp = res.clone(); caches.open(V).then(function (c) { c.put(r, cp); }); } return res; }); }));
    return;
  }
  if (u.origin !== location.origin && !/jsdelivr|fonts\.(googleapis|gstatic)/.test(u.host)) return;
  e.respondWith(fetch(r).then(function (res) { if (res.ok) { var cp = res.clone(); caches.open(V).then(function (c) { c.put(r, cp); }); } return res; })
    .catch(function () { return caches.match(r, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); }); }));
});
