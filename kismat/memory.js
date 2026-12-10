/* kismat memory: what kismat learns about you from what you ask, kept on the phone first and synced to
 * api.kismat.chat when you are signed in, so it follows you between devices. Every prediction it makes is
 * written down with a day it should have come true by; on that day kismat asks you whether it did.
 * window.KMem = { learn, outcome, due, items, forget, wipe, sync, recall } */
(function () {
  var KEY = 'kismat.mem', DAY = 86400000;
  var M = load();
  function load() { try { var m = JSON.parse(localStorage.getItem(KEY)) || {}; m.items = m.items || {}; m.events = m.events || []; m.dirty = m.dirty || { items: [], events: [] }; m.since = m.since || 0; return m; } catch (e) { return { items: {}, events: [], dirty: { items: [], events: [] }, since: 0 }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) {} }
  function rid(p) { var a = new Uint8Array(9); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return p + '-' + Array.from(a, function (b) { return b.toString(36); }).join('').slice(0, 14); }
  function mark(id) { if (M.dirty.items.indexOf(id) < 0) M.dirty.items.push(id); }

  // one thing learned: bump its count, remember when, keep the newest detail
  function note(id, v) {
    var now = Date.now(), it = M.items[id];
    if (!it || it.deleted) it = M.items[id] = { id: id, n: 0, first: now, v: null, deleted: 0 };
    it.n += 1; it.last = now; it.updated = now; if (v !== undefined) it.v = Object.assign({}, it.v || {}, v);
    mark(id);
  }
  function event(kind, data, at) { var e = { id: rid(kind), kind: kind, at: at || Date.now(), data: data }; M.events.push(e); if (M.events.length > 3000) M.events = M.events.slice(-3000); M.dirty.events.push(e.id); return e; }

  var FEEL = { anxious: /\b(anxious|anxiety|worried|worry|nervous|scared|afraid|stress\w*)\b/, sad: /\b(sad|lonely|alone|hurt|heartbroken|crying|depressed|low)\b/, stuck: /\b(stuck|lost|confused|directionless|same place)\b/,
    hopeful: /\b(hope|hopeful|excited|ready|finally)\b/, angry: /\b(angry|furious|annoyed|unfair|frustrat\w*)\b/ };
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 140); }

  // learn from one question and the answer kismat gave it
  function learn(question, res) {
    if (!res || !res.q) return null;
    var q = clean(question), n = (res.norm || q.toLowerCase()), rq = res.q;
    note('topic:' + rq.topic, { q: q, head: clean(res.head) });
    (rq.named || []).forEach(function (p) { var nm = String(p.name || '').split(/\s+/)[0]; if (nm) note('person:' + nm.slice(0, 40), { name: p.name, role: p.role || '', topic: rq.topic, q: q }); });
    Object.keys(FEEL).forEach(function (f) { if (FEEL[f].test(n)) note('feel:' + f, { q: q }); });
    var g = /\bi (?:want|need|wish|hope) to ([a-z ,'-]{4,60})/.exec(n); if (g) note('goal:' + g[1].trim().split(' ').slice(0, 6).join(' '), { q: q });
    event('ask', { q: q, topic: rq.topic, kind: rq.kind });
    // a prediction worth checking later: yes/no, should, and when questions
    var pred = null;
    if (/^(yesno|should|when)$/.test(rq.kind) && res.head) {
      var due = Date.now() + (rq.kind === 'when' ? 45 : rq.kind === 'should' ? 14 : 30) * DAY;
      var F = res.facts || {}, d = F.whenDate ? +new Date(F.whenDate) : 0; if (d && d > Date.now()) due = d + 3 * DAY;
      pred = event('pred', { q: q, head: clean(res.head), topic: rq.topic, kind: rq.kind, due: due });
    }
    save(); sync(); return pred;
  }
  // the day's one prediction, written down once so it can be checked the next morning
  function daily(day, text, area) {
    if (!day || !text) return null;
    var had = M.events.filter(function (e) { return e.kind === 'pred' && e.data && e.data.kind === 'daily' && e.data.day === day; })[0]; if (had) return had;
    var d = day.split('-').map(Number), due = +new Date(d[0], d[1] - 1, d[2] + 1, 5, 0);
    var e = event('pred', { q: '', head: clean(text), topic: area || 'day', kind: 'daily', day: day, due: due }); save(); sync(); return e;
  }
  // what actually happened: 'yes', 'no' or 'notyet'
  function outcome(predId, said) { var e = event('out', { pred: predId, said: said }); save(); sync(); return e; }

  // predictions whose day has come, not yet answered (and not snoozed since)
  function due(now) {
    now = now || Date.now();
    var out = {}; M.events.forEach(function (e) { if (e.kind === 'out' && e.data) out[e.data.pred] = e; });
    return M.events.filter(function (e) {
      if (e.kind !== 'pred' || !e.data || e.data.due > now || now - e.data.due > (e.data.kind === 'daily' ? 2 : 60) * DAY) return false;
      var o = out[e.id]; if (!o) return true;
      return o.data.said === 'notyet' && now - o.at > 7 * DAY;
    }).sort(function (a, b) { return a.data.due - b.data.due; });
  }
  // how often kismat has been right, from your own answers
  function score() { var y = 0, t = 0; M.events.forEach(function (e) { if (e.kind === 'out' && e.data && e.data.said !== 'notyet') { t++; if (e.data.said === 'yes') y++; } }); return { yes: y, of: t }; }

  function items() { return Object.keys(M.items).map(function (k) { return M.items[k]; }).filter(function (i) { return !i.deleted && i.n > 0; }).sort(function (a, b) { return b.n - a.n || b.last - a.last; }); }
  function forget(id) { var it = M.items[id]; if (!it) return; var now = Date.now(); it.deleted = now; it.updated = now; it.v = null; it.n = 0; mark(id); save(); sync(); }
  function recall(topic) { var t = M.items['topic:' + topic]; return t && !t.deleted ? { n: t.n, last: t.last, q: t.v && t.v.q } : null; }

  // sync: send what changed here, take what changed elsewhere, merge the same way the server does
  var API = 'https://api.kismat.chat', busy = false;
  function token() { try { return localStorage.getItem('kismat.token'); } catch (e) { return null; } }
  function merge(a, b) {
    if (!a) return b;
    var del = Math.max(a.deleted || 0, b.deleted || 0), newer = (b.updated || 0) >= (a.updated || 0) ? b : a;
    var m = { id: b.id, v: newer.v, n: Math.max(a.n || 0, b.n || 0), first: Math.min(a.first || Infinity, b.first || Infinity), last: Math.max(a.last || 0, b.last || 0), updated: Math.max(a.updated || 0, b.updated || 0), deleted: 0 };
    var learnt = Math.max(a.deleted ? 0 : a.updated || 0, b.deleted ? 0 : b.updated || 0);
    if (del && del >= learnt) { m.deleted = del; m.v = null; m.n = 0; }
    return m;
  }
  function sync() {
    var t = token(); if (!t || busy || !window.fetch) return Promise.resolve(false);
    busy = true;
    var sendI = M.dirty.items.slice(0, 500), sendE = M.dirty.events.slice(0, 500);
    var byId = {}; M.events.forEach(function (e) { byId[e.id] = e; });
    var body = { items: sendI.map(function (id) { return M.items[id]; }).filter(Boolean), events: sendE.map(function (id) { return byId[id]; }).filter(Boolean) };
    var H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t };
    var push = body.items.length || body.events.length ? fetch(API + '/memory', { method: 'POST', headers: H, body: JSON.stringify(body) }).then(function (r) { if (!r.ok) throw r.status;
      M.dirty.items = M.dirty.items.filter(function (id) { return sendI.indexOf(id) < 0; }); M.dirty.events = M.dirty.events.filter(function (id) { return sendE.indexOf(id) < 0; }); }) : Promise.resolve();
    return push.then(function () { return fetch(API + '/memory?since=' + M.since, { headers: H }); }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (d) {
      (d.items || []).forEach(function (it) { M.items[it.id] = merge(M.items[it.id], it); });
      var have = {}; M.events.forEach(function (e) { have[e.id] = 1; }); (d.events || []).forEach(function (e) { if (!have[e.id]) M.events.push(e); });
      M.events.sort(function (a, b) { return a.at - b.at; });
      M.since = d.now || M.since; save(); busy = false; return true;
    }).catch(function () { busy = false; save(); return false; });
  }
  function wipe() { var t = token(); M = { items: {}, events: [], dirty: { items: [], events: [] }, since: 0 }; save(); if (t && window.fetch) fetch(API + '/memory/wipe', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(function () {}); }

  window.KMem = { learn: learn, daily: daily, outcome: outcome, due: due, score: score, items: items, forget: forget, wipe: wipe, sync: sync, recall: recall, _merge: merge };
  if (token()) setTimeout(sync, 1500);
})();
