// kismat offline: the app shell is cached on install; pages and code come fresh from the network when there is one,
// pictures come from the cache first. Readings are computed on the phone, so the app works with no signal.
var V = 'kismat-130';
var CORE = ['./', 'index.html', 'kismat.css', 'kismat.js', 'voice.js', 'world.js', 'oracle.js', 'stars.js', 'memory.js', 'starwrite.js', 'sky.js', 'tarot.js', 'art/sky/sky.jpg?a=2', 'manifest.webmanifest', 'icon-192.png', 'art/cards/back.jpg?a=2', 'art/cards/back-s.jpg?a=2'];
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
try { importScripts('sky.js', 'tarot.js', 'voice.js', 'world.js', 'oracle.js'); } catch (e) {}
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
    var ar = R.areas.slice().sort(function (a, b) { return b.score - a.score; }), hi = ar[0], lo = ar[ar.length - 1];
    var rw = p.rw || [], n = 0, d = new Date(now.getTime() - 864e5); while (rw.indexOf(tkey(d)) >= 0) { n++; d = new Date(d.getTime() - 864e5); }
    var title = hi.name + ' is strong' + (lo.score < hi.score ? ', ' + lo.name.toLowerCase() + ' needs a push' : '') + '.';
    var AT = { work: ['job', 'career', 'study', 'create', 'move'], money: ['money'], love: ['love', 'marriage', 'friends', 'family'], health: ['health'] };
    var g = (p.goals || []).filter(function (x) { return (AT[lo.k] || []).indexOf(x.topic) > -1; })[0];
    var body = lo.score < hi.score ? lo.name + ' is at ' + lo.score + '. ' + (g ? 'Your move: ' + g.next.charAt(0).toLowerCase() + g.next.slice(1) + '.' : 'Tap for your move.') + (n ? ' Day ' + (n + 1) + ' of your streak.' : '') : 'Do: ' + R.dos[0] + '.';
    return { title: (name ? name + ', ' : '') + title.charAt(0).toLowerCase() + title.slice(1), body: body, change: lo.score < hi.score };
  }).catch(function () { return { title: 'Good morning', body: 'Your day is ready. Tap to read it.' }; });
}
self.addEventListener('push', function (e) {
  e.waitUntil(morning().then(function (m) { return self.registration.showNotification(m.title, { body: m.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'kismat-morning', data: { url: m.change ? './?today=1&change=1' : './?today=1', change: !!m.change } }); }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) if ('focus' in cs[i]) { cs[i].postMessage({ kismat: 'today', change: !!(e.notification.data && e.notification.data.change) }); return cs[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
