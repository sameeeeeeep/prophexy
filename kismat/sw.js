// kismat offline: the app shell is cached on install; pages and code come fresh from the network when there is one,
// pictures come from the cache first. Readings are computed on the phone, so the app works with no signal.
var V = 'kismat-26';
var CORE = ['./', 'index.html', 'kismat.css', 'kismat.js', 'oracle.js', 'sky.js', 'tarot.js', 'art/sky/sky.jpg?a=2', 'manifest.webmanifest', 'icon-192.png', 'art/cards/back.jpg?a=2', 'art/cards/back-s.jpg?a=2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(CORE); }).catch(function () {})); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V && k !== 'kismat-profile'; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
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

// the morning reading: the server only wakes the phone; the words are worked out here, from the chart saved on this phone
self.window = self;
try { importScripts('sky.js', 'tarot.js', 'oracle.js'); } catch (e) {}
var DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function tkey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function morning() {
  return caches.open('kismat-profile').then(function (c) { return c.match('profile'); }).then(function (r) { return r ? r.json() : null; }).then(function (p) {
    var O = self.PXOracle, T = self.PXTarot, now = new Date();
    if (!p || !p.dob || !O || !O.day) return { title: 'Good morning', body: 'Your day is ready. Tap to read it.' };
    var ctx = { pid: p.pid, dob: p.dob, tob: p.tob || '', sun: O.sunOf ? O.sunOf(p.dob) : '', day: tkey(now), now: now, people: [] };
    var one = T ? T.draw(O._fnv(p.pid + '|' + ctx.day + '|tarot'), 1)[0] : null, R = O.day(ctx, now, one);
    var name = String(p.name || '').split(' ')[0];
    if (!R) return { title: 'Good morning' + (name ? ', ' + name : ''), body: 'Your day is ready. Tap to read it.' };
    var ar = R.areas.slice().sort(function (a, b) { return b.score - a.score; });
    var lead = R.verdict === 'go' ? 'A day to move.' : R.verdict === 'wait' ? 'A day to hold back.' : 'A mixed day.';
    return { title: (name ? name + ', ' : '') + DAYN[now.getDay()] + ': ' + lead.toLowerCase().replace(/\.$/, ''),
      body: R.agree.charAt(0).toUpperCase() + R.agree.slice(1) + '. ' + ar[0].name + ' is your strong suit. Do: ' + R.dos[0] + '. Best hour ' + R.lucky.hour + '.' };
  }).catch(function () { return { title: 'Good morning', body: 'Your day is ready. Tap to read it.' }; });
}
self.addEventListener('push', function (e) {
  e.waitUntil(morning().then(function (m) { return self.registration.showNotification(m.title, { body: m.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'kismat-morning', data: { url: './?today=1' } }); }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) if ('focus' in cs[i]) { cs[i].postMessage({ kismat: 'today' }); return cs[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
