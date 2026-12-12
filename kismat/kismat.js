/* kismat.chat — one conversation with your chart.
 * Everything happens in the thread: you sign up one question at a time from the same box, answers arrive as cards
 * that fit the question (a verdict, a window on a timeline, today, your numbers, a drawn card, your people), and the
 * suggestions above the box follow whatever part of the conversation you are looking at.
 * Answers come from oracle.js (computed, stable: same question, same answer). Your Claude, if connected, only words
 * the computed answer; the answer is cached either way, so asking again never changes it. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var load = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var save = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private */ } };
  var O = window.PXOracle, SKY = window.PXSky;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var thread = $('thread'), chipsEl = $('chips'), say = $('say'), form = $('composer');

  /* ================= who ================= */
  var P = load('kismat.profile', null) || fromProphexy() || { step: 0, people: [] };
  function prophexyPeople() { try { return (JSON.parse(localStorage.getItem('prophexy.people')) || []).filter(function (x) { return x && x.name && /^\d{4}-\d{2}-\d{2}$/.test(x.dob || ''); }); } catch (e) { return []; } }
  function fromProphexy(pick) {
    try {
      var ppl = JSON.parse(localStorage.getItem('prophexy.people')) || [], id = pick || localStorage.getItem('prophexy.activeId');
      var me = ppl.find(function (x) { return x.id === id; }) || (pick ? null : ppl[ppl.length - 1]);
      if (!me || !me.name || !/^\d{4}-\d{2}-\d{2}$/.test(me.dob || '')) return null;
      var life = JSON.parse(localStorage.getItem('prophexy.life::' + me.id)) || {};
      var people = (life.people || []).filter(function (x) { return x && x.name && !/^my /i.test(x.name); }).map(function (x) { return { name: x.name, role: x.role || '', vibe: x.vibe || '' }; });
      return { name: me.name, dob: me.dob, tob: me.tob || '', place: me.place || '', people: people, onboarded: 1, fromProphexy: 1 };
    } catch (e) { return null; }
  }
  var LOG = load('kismat.thread', []);
  function pidOf(p) { return ((p.name || '') + '|' + (p.dob || '')).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28) || 'anon'; }
  function first(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function persist() { P.updated = Date.now(); save('kismat.profile', P); try { if (typeof syncSoon === 'function') syncSoon(); } catch (e) {} swProfile(); }
  // the morning notification is written by the service worker, which can't read localStorage: give it the chart
  function swProfile() { try { if (window.caches && P.dob) caches.open('kismat-profile').then(function (c) { c.put('profile', new Response(JSON.stringify({ name: P.name, dob: P.dob, tob: P.tob || '', pid: pidOf(P), rw: Object.keys(P.changes || {}).sort().slice(-40), goals: (P.goals || []).map(function (g) { var pl = PLAN[g.topic] || PLAN.life; return g.step < pl.length ? { topic: g.topic, next: pl[g.step] } : null; }).filter(Boolean) }))); }); } catch (e) {} }
  function logMsg(m) { if (!m.at) m.at = Date.now(); LOG.push(m); if (LOG.length > 400) LOG = LOG.slice(-400); save('kismat.thread', LOG); }

  /* ================= the chart ================= */
  function red(n) { while (n > 9 && n !== 11 && n !== 22) n = String(n).split('').reduce(function (a, c) { return a + +c; }, 0); return n; }
  var SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  var GLYPH = { Aries: '♈', Taurus: '♉', Gemini: '♊', Cancer: '♋', Leo: '♌', Virgo: '♍', Libra: '♎', Scorpio: '♏', Sagittarius: '♐', Capricorn: '♑', Aquarius: '♒', Pisces: '♓' };
  function sunSign(m, d) { var T = [[1, 20, 'Capricorn'], [2, 19, 'Aquarius'], [3, 21, 'Pisces'], [4, 20, 'Aries'], [5, 21, 'Taurus'], [6, 21, 'Gemini'], [7, 23, 'Cancer'], [8, 23, 'Leo'], [9, 23, 'Virgo'], [10, 23, 'Libra'], [11, 22, 'Scorpio'], [12, 22, 'Sagittarius']];
    for (var i = 0; i < T.length; i++) if (m < T[i][0] || (m === T[i][0] && d < T[i][1])) return T[i][2]; return 'Capricorn'; }
  function tk(d) { d = d || new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function chart(date) {
    date = date || new Date();
    var q = P.dob.split('-').map(Number);
    var pd = red(red(q[1]) + red(q[2]) + red(date.getFullYear()) + red(date.getMonth() + 1) + red(date.getDate()));
    var lifePath = red(String(P.dob.replace(/-/g, '')).split('').reduce(function (a, c) { return a + +c; }, 0));
    var py = red(red(q[1]) + red(q[2]) + red(date.getFullYear())), pm = red(py + red(date.getMonth() + 1));
    var pos = SKY ? SKY.positions(date) : { Moon: 0, Sun: 0 };
    var el = ((pos.Moon - pos.Sun) % 360 + 360) % 360, fr = el / 360, age = fr * 29.53;
    var illum = Math.round((1 - Math.cos(el * Math.PI / 180)) / 2 * 100);
    var phase = age < 1.85 ? 'New moon' : age < 5.54 ? 'Waxing crescent' : age < 9.23 ? 'First quarter' : age < 12.91 ? 'Waxing gibbous' : age < 16.61 ? 'Full moon' : age < 20.3 ? 'Waning gibbous' : age < 23.99 ? 'Last quarter' : age < 27.68 ? 'Waning crescent' : 'New moon';
    var by = q[0] - ((q[1] < 2 || (q[1] === 2 && q[2] < 4)) ? 1 : 0);
    var ANI = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
    return { pid: pidOf(P), dob: P.dob, tob: P.tob || '', day: tk(date), now: date, pd: pd, lifePath: lifePath, py: py, pm: pm,
      msign: SIGNS[Math.floor(pos.Moon / 30) % 12], phase: phase, illum: illum, waxing: fr < 0.5, fr: fr,
      ruler: ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'][date.getDay()],
      sun: sunSign(q[1], q[2]), animal: ANI[((by - 4) % 12 + 12) % 12], people: P.people || [] };
  }

  /* ================= the opening: a ring of real pictures around the headline (after Cosmos) ================= */
  var PICS = [];
  ['00', '01', '02', '06', '09', '10', '13', '16', '17', '18', '19', '21', '40', '63'].forEach(function (n) { PICS.push({ src: 'art/cards/' + n + '.jpg?a=2', ar: 1.5 }); });
  for (var pi = 1; pi <= 14; pi++) PICS.push({ src: 'art/photos/' + (pi < 10 ? '0' : '') + pi + '.jpg?a=2', ar: 4 / 3 });
  // interleave cards and photos
  PICS = PICS.slice(0, 14).reduce(function (acc, c, i) { acc.push(c); if (PICS[14 + i]) acc.push(PICS[14 + i]); return acc; }, []);
  function ring(host) {
    var orbit = document.createElement('div'); orbit.className = 'orbit'; host.appendChild(orbit);
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var items = [];
    PICS.forEach(function (p, i) {
      var im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = p.src;
      im.onerror = function () { im.remove(); items = items.filter(function (x) { return x.el !== im; }); };
      orbit.appendChild(im);
      items.push({ el: im, ar: p.ar, th: (i / PICS.length) * Math.PI * 2, y: ((i * 37) % 11 - 5) / 5 * 0.05, w: 0.8 + ((i * 53) % 7) / 14 });
    });
    var mx = 0, tx = 0, W, H;
    function size() { W = host.clientWidth; H = host.clientHeight; }
    size(); addEventListener('resize', size);
    addEventListener('pointermove', function (e) { tx = e.clientX / innerWidth - 0.5; });
    function frame(t) {
      if (window.scrollY < H) {
        mx += (tx - mx) * 0.04;
        var rot = (still ? 0.4 : t * 0.00006) + window.scrollY * 0.0016 + mx * 0.5;
        var R = W < 700 ? W * 1.02 : Math.max(Math.min(W * 0.74, 1200), 560), base = W < 700 ? 84 : 140, tilt = 1.0, sb = Math.sin(tilt), cb = Math.cos(tilt);
        items.forEach(function (it) {
          var a = it.th + rot, x = Math.cos(a), z = Math.sin(a), y = it.y;
          var y2 = y * cb - z * sb, z2 = y * sb + z * cb, k = 1.7 / (2.5 - z2);
          var w = base * it.w * k, h = w * it.ar;
          it.el.style.width = w.toFixed(1) + 'px'; it.el.style.height = h.toFixed(1) + 'px';
          it.el.style.transform = 'translate(' + (x * R * k - w / 2).toFixed(1) + 'px,' + (-y2 * (H * 0.46) * k - h / 2).toFixed(1) + 'px)';
          it.el.style.zIndex = Math.round(z2 * 100) + 200;
          
        });
      }
      if (!still) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // the home: a cluster of glass bubbles, each holding one of kismat's plates, turning slowly like a globe; tap one to ask its question
  var SWIRL_Q = [['Will I find love this year?', 'rose', 'sky/venus', 'art/orb/obj-00.jpg'], ['Should I quit my job?', 'violet', 'sky/mercury', 'art/orb/obj-01.jpg'], ['When will money come?', 'gold', 'sky/jupiter', 'art/orb/obj-02.jpg'],
    ['Does he still think of me?', 'rose', 'photos/03', 'art/orb/obj-03.jpg'], ['Is this the year I move?', 'sky', 'photos/07', 'art/orb/obj-04.jpg'], ['What is my week like?', 'teal', 'sky/sun', 'art/orb/obj-05.jpg'],
    ['Will my startup work?', 'violet', 'sky/mars', 'art/orb/obj-06.jpg'], ['Which day is lucky for me?', 'gold', 'photos/12', 'art/orb/obj-07.jpg'], ['Why do I keep getting stuck?', 'sky', 'sky/saturn', 'art/orb/obj-08.jpg'],
    ['Will I get the job?', 'violet', 'photos/05', 'art/orb/obj-09.jpg'], ['Is she the one?', 'rose', 'photos/09', 'art/orb/obj-10.jpg'], ['How do I fix my sleep?', 'teal', 'sky/moon', 'art/orb/obj-11.jpg'],
    ['What does today hold?', 'gold', 'photos/04', 'art/orb/obj-12.jpg'], ['Who am I, really?', 'sky', 'sky/sky', 'art/orb/obj-13.jpg']];
  function swirl(host) {
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, items = [], n = SWIRL_Q.length;
    SWIRL_Q.forEach(function (q, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'bub'; b.setAttribute('aria-label', q[0]);
      b.innerHTML = '<img src="art/' + q[2] + '.jpg" alt="">';
      b.addEventListener('click', function () { leaveHome(); ask(q[0], q[0]); });
      host.appendChild(b);
      // points spread evenly over a sphere, so the cluster reads as one round thing from any angle
      var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996;
      items.push({ el: b, x: Math.cos(th) * r, y: y, z: Math.sin(th) * r, s: 0.8 + ((i * 37) % 10) / 22 });
    });
    var W, H; function size() { W = host.clientWidth; H = host.clientHeight; } size(); addEventListener('resize', size);
    function frame(t) {
      if (window.scrollY < H) {
        var a = still ? 0.6 : t * 0.00012, ca = Math.cos(a), sa = Math.sin(a), R = Math.min(W * 0.27, 150), base = Math.min(W * 0.2, 112);
        items.forEach(function (it) {
          var x = it.x * ca + it.z * sa, z = -it.x * sa + it.z * ca, bob = still ? 0 : Math.sin(t * 0.0011 + it.s * 9) * 4;
          var k = 0.55 + 0.45 * (z + 1) / 2, px = x * R, py = it.y * R * 0.92 + bob, d = base * it.s * k;
          it.el.style.width = it.el.style.height = d.toFixed(1) + 'px';
          it.el.style.transform = 'translate(-50%,-50%) translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
          it.el.style.zIndex = Math.round(k * 100); it.el.style.filter = z < -0.2 ? 'blur(' + ((-z - 0.2) * 3).toFixed(1) + 'px)' : 'none';
          it.el.style.opacity = (0.5 + 0.5 * (z + 1) / 2).toFixed(2);
        });
      }
      if (!still) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  // words come into focus one after another, the way a lens finds them
  // at night in the sky, answers are written in stars
  function starsOn() { return window.KStarText && document.documentElement.classList.contains('night') && document.body.classList.contains('w3d') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function deblur(el) {
    if (!el || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var words = el.textContent.split(/(\s+)/), i = 0;
    el.innerHTML = words.map(function (w) { return /^\s+$/.test(w) || !w ? w : '<span class="dw" style="animation-delay:' + (i++ * 0.06).toFixed(2) + 's">' + esc(w) + '</span>'; }).join('');
  }
  // home: the box sits in the middle until you ask or scroll; then the conversation takes over and the box goes to the bottom
  var HOME = false;
  function leaveHome() { if (!HOME) return; HOME = false; document.body.classList.remove('home'); if (say.placeholder === 'Ask your stars anything…') say.placeholder = 'Ask anything…'; }
  addEventListener('scroll', function () { var h = document.querySelector('.hero'); if (!h) return; var at = scrollY < h.offsetHeight * 0.25;
    if (HOME && !at) leaveHome(); else if (!HOME && at && document.body.dataset.homeable) { HOME = true; document.body.classList.add('home'); if (say.placeholder === 'Ask anything…') say.placeholder = 'Ask your stars anything…'; } }, { passive: true });

  /* ================= rendering the thread ================= */
  function node(html, cls, ctx) { var d = document.createElement('div'); d.className = 'msg ' + (cls || ''); d.innerHTML = html; if (ctx) d.dataset.ctx = JSON.stringify(ctx); thread.appendChild(d); watch(d); return d; }
  // a new card lands with its top under the bar, so you read it from the start; short replies just follow the thread
  var PIN = true;
  addEventListener('scroll', function () { PIN = scrollY + innerHeight >= document.documentElement.scrollHeight - 90; }, { passive: true });
  ['wheel', 'touchmove'].forEach(function (ev) { addEventListener(ev, function () { PIN = false; FOLLOW = 0; }, { passive: true }); });
  if ('ResizeObserver' in window) new ResizeObserver(function () { if (PIN && TABS && !HOME && thread.offsetParent) scrollTo(0, document.documentElement.scrollHeight); }).observe(thread);
  // soft grooves: when your finger is off and the page has stopped with a card's top close to the bar, ease it into place. Never near the bottom, never far.
  (function () { var t = 0, touching = false, easing = false;
    addEventListener('touchstart', function () { touching = true; }, { passive: true }); addEventListener('touchend', function () { touching = false; settle(); }, { passive: true });
    function settle() { return;   // off: on phones it tugged the page back while people were scrolling down to the bottom
      clearTimeout(t); t = setTimeout(function () { if (touching || easing || HOME || !TABS || !thread.offsetParent) return;
      var bottom = document.documentElement.scrollHeight - innerHeight; if (bottom - scrollY < 140) return;
      var bar = ((document.querySelector('.top') || {}).offsetHeight || 64) + 12, best = null;
      [].forEach.call(thread.querySelectorAll('.msg.scene, .msg.day .pd-card, .msg.day .pd-box'), function (e) { var d = e.getBoundingClientRect().top - bar; if (Math.abs(d) < 70 && (!best || Math.abs(d) < Math.abs(best))) best = d; });
      if (best != null && Math.abs(best) > 3) { easing = true; scrollBy({ top: best, behavior: 'smooth' }); setTimeout(function () { easing = false; }, 500); } }, 160); }
    addEventListener('scroll', settle, { passive: true }); })();
  function goTo(el) { if (!el) return false; var bar = ((document.querySelector('.top') || {}).offsetHeight || 64) + 12; PIN = false; FOLLOW = 0;
    scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - bar), behavior: 'smooth' }); el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); setTimeout(function () { el.classList.remove('pulse'); }, 1400); return true; }
  var FOLLOW = 0;
  function toBottom(smooth) { if (HOME) return; FOLLOW = Date.now(); requestAnimationFrame(function () {
    var bottom = document.documentElement.scrollHeight - innerHeight, top = bottom, sc = null, k = 0;
    for (var e = thread.lastElementChild; e && k < 3; e = e.previousElementSibling, k++) { if (e.classList.contains('scene') || (e.classList.contains('day') && e.querySelector('.pd-card,.pd-more'))) { sc = e; break; } if (e.classList.contains('me')) break; }
    var bar = (document.querySelector('.top') || {}).offsetHeight || 64, dock = (document.querySelector('.dock') || {}).offsetHeight || 150, tabh = ($('tabbar') || {}).offsetHeight || 0;
    // the new reply never starts above the bar; when the question and the reply both fit, the question stays in view with it
    if (sc) { var st = sc.getBoundingClientRect().top + scrollY - bar - 12, me = sc.previousElementSibling;
      if (me && me.classList.contains('me') && !me.classList.contains('folded') && sc.getBoundingClientRect().bottom - me.getBoundingClientRect().top <= innerHeight - bar - dock - tabh - 20) st = me.getBoundingClientRect().top + scrollY - bar - 12;
      top = Math.min(bottom, st); }
    PIN = top === bottom;
    // far away: jump to just short of the answer, then glide the last bit, so you never ride through your whole history
    top = Math.max(0, top); var gap = top - scrollY;
    if (smooth !== false && Math.abs(gap) > innerHeight * 1.5) window.scrollTo({ top: top - Math.sign(gap) * innerHeight * 0.5, behavior: 'auto' });
    window.scrollTo({ top: top, behavior: smooth === false ? 'auto' : 'smooth' }); }); }

  // a scene fills the screen: a picture on one side, the answer large on the other
  var PH = { moon: '01', crescent: '02', palm: '03', candle: '04', astrolabe: '05', crystal: '06', light: '07', incense: '08', draw: '09', milky: '10', marigold: '11', diya: '12', hourglass: '13', trails: '14' };
  var TOPIC_PIC = { love: 'marigold', marriage: 'marigold', breakup: 'candle', job: 'astrolabe', career: 'astrolabe', money: 'diya', move: 'milky', health: 'crystal', family: 'incense', study: 'light', life: 'trails' };
  // each paragraph of a fresh card comes in one after another
  (function () { var n = document.querySelector('.neb'); if (!n) return; var raf = 0, px = 0, py = 0;
    function put() { raf = 0; n.style.setProperty('--px', px.toFixed(3)); n.style.setProperty('--py', py.toFixed(3)); n.style.setProperty('--sy', Math.round(scrollY)); }
    function q() { if (!raf) raf = requestAnimationFrame(put); }
    addEventListener('pointermove', function (e) { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; q(); }, { passive: true });
    addEventListener('deviceorientation', function (e) { if (e.gamma == null) return; px = Math.max(-1, Math.min(1, e.gamma / 30)); py = Math.max(-1, Math.min(1, (e.beta - 45) / 30)); q(); }, { passive: true });
    addEventListener('scroll', q, { passive: true }); put(); })();
  function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms || 8); } catch (e) {} }
  (function () {
    var SEL = '.scene.qaS, .fd, .gtile, .gstep, .scene.today1, .today1, .chip, .env, .env2';
    var cur = null;
    function tilt(el, e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      if (el.classList.contains('chip')) return; var amt = r.width > 300 ? 5 : 9;
      el.style.setProperty('--rx', (-y * amt).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * amt).toFixed(2) + 'deg');
      el.style.setProperty('--gx', ((x + 0.5) * 100).toFixed(1) + '%'); el.style.setProperty('--gy', ((y + 0.5) * 100).toFixed(1) + '%'); }
    function rel() { if (!cur) return; var el = cur; cur = null; el.classList.remove('press'); el.classList.add('let');
      el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); setTimeout(function () { el.classList.remove('let'); }, 500); }
    document.addEventListener('pointerdown', function (e) { var el = e.target.closest && e.target.closest(SEL); if (!el) return; cur = el; el.classList.add('tact', 'press'); el.classList.remove('let'); tilt(el, e); buzz(6); }, { passive: true });
    document.addEventListener('pointermove', function (e) { if (cur) { tilt(cur, e); if (Math.abs(e.movementX) + Math.abs(e.movementY) > 14) cur.classList.remove('press'); } }, { passive: true });
    ['pointerup', 'pointercancel', 'blur'].forEach(function (t) { addEventListener(t, rel, { passive: true }); });
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button, .chip')) buzz(10); }, { passive: true });
  })();
  function stagger(d) { [].forEach.call(d.querySelectorAll('.body .rule, .body .why, .body p, .body .move'), function (el, i) { el.style.setProperty('--i', i); }); }
  function picSrc(k) { return k.indexOf('/') > -1 ? k : 'art/photos/' + (PH[k] || PH.trails) + '.jpg?a=2'; }
  // in the 3D world a card's picture becomes an object behind it: a planet in a glass orb, or the card or sign standing and turning
  // what floats in the answer's bubble: an object that means the topic, not a flat picture
  var OBJ_FOR = { marigold: '00', candle: '08', astrolabe: '09', diya: '02', milky: '04', crystal: '11', moon: '11', crescent: '11', incense: '10', light: '06', trails: '13', hourglass: '12', palm: '07', draw: '07' };
  function worldPic(el, pic) {
    var src = picSrc(pic).replace(/\?.*$/, ''), m = /^art\/(sky|photos)\/(.+)\.jpg$/.exec(src);
    if (!el.dataset.c) el.dataset.c = 'gold';
    var ob = OBJ_FOR[String(pic)]; if (ob) el.dataset.obj = 'art/orb/obj-' + ob + '.jpg';
    if (m) el.dataset.orb = 'art/orb/' + m[1] + '-' + m[2] + '.jpg'; else if (/^art\/(cards|zodiac)\//.test(src)) el.dataset.card = src;
    return el;
  }
  function scene(pic, inner, ctx, cls) {
    return worldPic(node('<figure class="pic"><img src="' + picSrc(pic) + '" alt="" decoding="async"></figure><div class="body">' + inner + '</div>', 'scene ' + (cls || ''), ctx), pic);
  }
  // kismat's short lines are spoken: big, light, and they arrive word by word like the answers
  function kText(text, fresh, ctx, lead) { var el = node(esc(text), 'k' + (lead ? ' lead' : ''), ctx); if (fresh && !lead) deblur(el); return el; }
  function meText(text) { return node(esc(text), 'me'); }
  function typing() { return node('<span class="orbw"><span class="orb"></span><span class="mute">Reading your stars…</span></span>', 'k'); }

  function moonSVG(fr) {
    // a dark disc with the lit part on top: the bright limb on the lit side, the terminator an ellipse back
    var il = (1 - Math.cos(fr * 2 * Math.PI)) / 2, waxing = fr < 0.5, k = Math.abs(1 - 2 * il) * 16;
    var limb = waxing ? 1 : 0, term = il < 0.5 ? (waxing ? 0 : 1) : (waxing ? 1 : 0);
    var d = il < 0.02 ? '' : 'M17,1 A16,16 0 0,' + limb + ' 17,33 A' + k.toFixed(2) + ',16 0 0,' + term + ' 17,1';
    return '<svg class="moon" viewBox="0 0 34 34"><circle cx="17" cy="17" r="16" fill="var(--moondark)" stroke="var(--fill2)" stroke-width="1"/>' + (il > 0.98 ? '<circle cx="17" cy="17" r="16" fill="var(--moonlit)"/>' : d ? '<path d="' + d + '" fill="var(--moonlit)"/>' : '') + '</svg>';
  }

  var HEAD = {
    1: ['Start the thing.', 'Today goes first.', 'Begin before you’re ready.'],
    2: ['Let them come to you.', 'Today is a duet.', 'Wait one beat longer.'],
    3: ['Say it out loud.', 'Today wants your voice.', 'Be seen a little.'],
    4: ['Do the boring part.', 'Build one brick.', 'Today rewards the list.'],
    5: ['Take the detour.', 'Something moves today.', 'Say yes to the change.'],
    6: ['Someone needs you.', 'Home first today.', 'Love is the errand.'],
    7: ['Go quiet and listen.', 'An hour alone fixes it.', 'Today is inward.'],
    8: ['Ask for the money.', 'Today has power in it.', 'Name your price.'],
    9: ['Finish something.', 'Let one thing go.', 'Close the loop.'],
    11: ['Trust the first instinct.', 'You already know.', 'The hunch is right.'],
    22: ['Think one size bigger.', 'Build for the decade.', 'Today lays a foundation.']
  };
  var DAYDO = { 1: 'start the thing you keep postponing', 2: 'reply instead of pushing', 3: 'post, call, or say it', 4: 'clear the boring task first', 5: 'take the unplanned option', 6: 'check on the person who never asks', 7: 'take an hour with no screen', 8: 'send the invoice or ask for the raise', 9: 'finish or end one thing', 11: 'act on the first instinct', 22: 'plan one size bigger' };
  var MOONSAYS = { Aries: 'tempers run quick', Taurus: 'comfort and money pull at you', Gemini: 'messages fly', Cancer: 'home and family pull you in', Leo: 'you want to be seen', Virgo: 'details and health ask for care', Libra: 'partners take the spotlight', Scorpio: 'feelings run deep and private', Sagittarius: 'you want space and a plan', Capricorn: 'work feels heavy but pays', Aquarius: 'friends and ideas lead', Pisces: 'you feel everything' };

  function dayRead(date) {
    var C = chart(date), seed = O._fnv(C.pid + '|' + C.day), dd = date || new Date();
    var one = (savedDraw(null, C.day) || T.draw(O._fnv(C.pid + '|' + C.day + '|tarot'), 1))[0];
    var R = O.day ? O.day(C, dd, one) : null;
    var h = HEAD[C.pd] || HEAD[5], head = R && R.verdict === 'wait' ? ['Hold back today.', 'Keep today small.', 'Not today. Soon.'][seed % 3] : h[seed % h.length];
    return { C: C, dd: dd, one: one, R: R, head: head };
  }
  // one prediction a day: taken from whichever part of your day the chart marks strongest (or weakest), the same all day for one person
  var PRED = {
    love: { hi: ['Someone thinks of you today, and says so.', 'A message you stopped waiting for arrives today.', 'Someone is warmer to you today than you expect.', 'Someone asks to see you today.', 'Someone remembers a small thing you said.'], lo: ['A small thing gets taken the wrong way today.', 'Someone close goes quiet today. It is not about you.', 'You will want to say the sharp thing today. Wait an hour.', 'A plan with someone close gets moved today.', 'You read too much into a short reply today.'] },
    money: { hi: ['Money you forgot about shows up today.', 'Someone brings up money today before you do.', 'A small bet on yourself pays off today.', 'You find a cheaper way to do something today.', 'Someone offers to pay you for something you do easily.'], lo: ['Something costs more than it should today.', 'A reply about money runs late today.', 'You will want to buy your way out of a mood today.', 'A payment you expected does not come today.', 'Someone asks you for money today.'] },
    work: { hi: ['Someone notices work you thought went unseen.', 'A door you knocked on weeks ago opens a little today.', 'The hard task goes faster today than you fear.', 'Someone asks for your opinion at work today.', 'A problem you were stuck on gives way today.'], lo: ['A plan slips by a day. Let it.', 'Someone above you is short with you today.', 'What you rush today will need redoing.', 'You get pulled into someone else’s problem today.', 'A message at work reads harsher than it was meant.'] },
    health: { hi: ['You have more energy tonight than at noon.', 'Your body says yes today to the thing you keep skipping.', 'Sleep comes easily tonight.', 'Your head is clear today. Use it before lunch.', 'A small ache you have been carrying eases today.'], lo: ['You run out of steam by mid-afternoon today.', 'Your body asks you to slow down today.', 'A skipped meal catches up with you today.', 'You get to bed later than you planned tonight.', 'Your patience runs thin by evening today.'] },
    pd: { 1: 'Something new begins today, smaller than it looks.', 2: 'Someone comes to you today. You do not have to chase.', 3: 'Something you say today travels further than you think.', 4: 'One dull task today turns out to matter.', 5: 'Plans change today, and the change suits you.', 6: 'Someone at home needs you today.', 7: 'The answer comes today when you stop looking for it.', 8: 'You get a chance to name your price today.', 9: 'Something ends today, and it is a relief.', 11: 'Your first hunch today is right.', 22: 'A small decision today lasts for years.' }
  };
  // more about each prediction, line for line with PRED: how it tends to show up, and what to look for
  var PMORE = {
    love: { hi: ['It comes as words, not a gesture: a text, a call or a line said in passing. It may be from someone you did not expect.', 'It is a reply, not a new person. It will be shorter than you hoped, and it still counts.', 'Look for it in tone: a longer reply, a question about you, an offer to meet.', 'It comes as a plan, not a feeling: a coffee, a call, a walk. Say yes to the first time they offer.', 'They bring up a detail you mentioned once: a date, a dish, a worry. It is how they show they listen.'],
      lo: ['It will be a text or a joke read in the wrong mood. It clears if you say it again out loud.', 'They are busy with their own thing. One light message is enough; do not send three.', 'It comes up over something small: lateness, a tone, a chore. The real subject is older than today.', 'It is a clash of timing, not a no. Offer one other time and leave it there.', 'One word, or an answer that comes late. They are busy. Ask plainly tomorrow if it still bothers you.'] },
    money: { hi: ['Think refund, repayment, cashback or a bill that comes in lower. It is likely a small amount.', 'A client, a boss or family raises it first. That is your opening to say your number.', 'It is something you put your own time or skill into, not luck or a tip from someone.', 'A plan, a ticket or a subscription. Compare once before you pay the usual price.', 'It may sound like a favour or a small job. Name a price instead of saying it is nothing.'],
      lo: ['A fee, a fare or a repair. Check the bill before you pay it.', 'The reply is late, not a no. Do not follow up before tomorrow.', 'It will look like a treat you have earned. Put it in the basket and decide tomorrow.', 'It is slow, not lost. Send one reminder and make no plans with that money yet.', 'A loan, a split bill or a favour that costs. You can say not this week.'] },
    work: { hi: ['It may be one line of praise, or your work quoted back to you. It comes from someone senior to you or outside your team.', 'A reply, an intro or a second look at something you sent. It is a small opening; answer the same day.', 'Start it before lunch. The first twenty minutes are the only hard part.', 'A question in a meeting or a message out of the blue. Give the short answer first.', 'The fix is simpler than the ones you tried. Look at the first step again.'],
      lo: ['A meeting moves or someone asks for more time. Nothing is lost by it.', 'It is their day, not your work. Keep replies short and in writing.', 'This is about the thing you want off your desk. Check it once more before you send it.', 'It arrives as a quick question. Give it fifteen minutes, then go back to your own list.', 'It was short and typed fast. Wait an hour, or ask about it out loud.'] },
    health: { hi: ['The lift comes after sunset. Keep the evening free for the thing you want to do well.', 'The walk, the stretch, the early night: it feels easy today. Do it once and do not make a plan out of it.', 'You will feel it by ten. Put the phone in another room.', 'Put the one thing that needs thinking first. The clear stretch is the morning.', 'Shoulders, back or head. Move a little and it lets go further.'],
      lo: ['It hits between two and four. Put the hard thing before lunch.', 'A stiff neck, heavy eyes, a short temper: that is the sign. Cut one thing from today.', 'It shows as a headache or a mood. Eat before you decide anything.', 'A screen or a thought keeps you up. Set an alarm for bed, not only for the morning.', 'It is tiredness, not the people around you. Eat early and keep the evening short.'] },
    pd: { 1: 'It looks like a small yes: a first message, a first page, a sign-up. It does not need to be big today.', 2: 'A call, a visit or a request for help. Say yes to the first one.', 3: 'A post, a comment or a thing said in a meeting. Say it plainly; someone repeats it.', 4: 'Paperwork, a fix, a form. Do the one you have been putting off.', 5: 'A cancelled plan or a new invite. Take the new one.', 6: 'A parent, a partner or a child. It is about time, not money.', 7: 'It comes on a walk, in the shower or just before sleep. Keep something to write on.', 8: 'A rate, a salary or a favour owed. Say the number once and stop talking.', 9: 'A task, a chat thread or a habit. Let it close without a speech.', 11: 'It is the thought you have before you start reasoning. Write it down in the morning.', 22: 'It will feel routine: a yes, a booking, a purchase. Take ten extra minutes over it.' }
  };
  function dayPrediction(Dr) {
    Dr = Dr || dayRead(); var C = Dr.C, R = Dr.R, seed = O._fnv(C.pid + '|' + C.day + '|pred'), text = PRED.pd[C.pd] || PRED.pd[5], why = 'Your personal day is ' + C.pd + '.', area = 'day', more = PMORE.pd[PRED.pd[C.pd] ? C.pd : 5];
    if (R && R.areas && R.areas.length) {
      // count the days, so tomorrow's line is never today's: areas that tie take turns, and each area's lines go round in order
      var dn = Math.round(new Date(Dr.dd.getFullYear(), Dr.dd.getMonth(), Dr.dd.getDate(), 12).getTime() / 864e5) + O._fnv(C.pid) % 60;
      var top = Math.max.apply(null, R.areas.map(function (a) { return a.score; })), low = Math.min.apply(null, R.areas.map(function (a) { return a.score; }));
      var his = R.areas.filter(function (a) { return a.score === top; }), los = R.areas.filter(function (a) { return a.score === low; });
      var hi = his[dn % his.length], lo = los[dn % los.length], pick = null;
      if (hi.score >= 4 && (R.verdict !== 'wait' || lo.score > 2)) pick = [hi, 'hi']; else if (lo.score <= 2) pick = [lo, 'lo'];
      if (pick && PRED[pick[0].k]) { var l = PRED[pick[0].k][pick[1]]; text = l[dn % l.length]; more = PMORE[pick[0].k][pick[1]][dn % l.length]; area = pick[0].k; why = pick[0].name + ' is ' + pick[0].score + ' of 5 for you today.'; }
    }
    var sky = R && R.systems && R.systems[0] && R.systems[0].line;
    return { text: text, why: why, more: more, sky: sky || '', area: area, day: C.day };
  }
  function record() { var r = P.record || {}, ks = Object.keys(r), right = ks.filter(function (k) { return r[k] >= 1; }).length; return { n: ks.length, right: right }; }
  // one move per area that lifts it: the coach's half of the prediction
  var LIFT = {
    love: ['send the message you drafted and deleted', 'ask one real question and hear the whole answer', 'plan one evening with no phones'],
    money: ['send the invoice, or chase the one that is late', 'move a fixed amount to savings before noon', 'cancel one payment you forgot about'],
    work: ['finish the smallest open task first', 'give the hardest thing 45 minutes with no messages', 'tell someone above you one win from this week'],
    health: ['walk twenty minutes outside before dark', 'water before every coffee today', 'be in bed thirty minutes earlier tonight']
  };
  function changes() { return P.changes || (P.changes = {}); }
  /* ================= who you are: one picture, built from everything you do here ================= */
  var TOPIC_AREA = { love: 'love', marriage: 'love', breakup: 'love', children: 'people', family: 'people', friends: 'people', conflict: 'people',
    job: 'work', career: 'work', study: 'work', create: 'work', money: 'money', home: 'money', health: 'health', move: 'self', luck: 'self', self: 'self' };
  var AREA_NAME = { love: 'Love', work: 'Work', money: 'Money', health: 'Body', people: 'People', self: 'Yourself' };
  var AREA_COL = { love: 'rose', work: 'violet', money: 'gold', health: 'teal', people: 'sky', self: 'sky' };
  function me() {
    var qs = LOG.filter(function (m) { return m.t === 'me' && m.s && m.s.charAt(0) !== '@'; }).map(function (m) { return m.s; });
    var areas = {}, ppl = {};
    qs.forEach(function (q) { var t = O.topicOf ? O.topicOf(q, P.people) : null, a = TOPIC_AREA[t]; if (a) areas[a] = (areas[a] || 0) + 1;
      (P.people || []).forEach(function (x) { var f = first(x.name).toLowerCase(); if (f.length > 1 && new RegExp('\\b' + f.replace(/[^a-z0-9]/g, '') + '\\b', 'i').test(q)) ppl[first(x.name)] = (ppl[first(x.name)] || 0) + 1; }); });
    var top = Object.keys(areas).sort(function (a, b) { return areas[b] - areas[a]; });
    var rec = P.record || {}, rk = Object.keys(rec), right = rk.filter(function (k) { return rec[k] >= 1; }).length;
    var ch = changes(), lifted = {}; Object.keys(ch).forEach(function (k) { lifted[ch[k].k] = (lifted[ch[k].k] || 0) + 1; });
    var lift = Object.keys(lifted).sort(function (a, b) { return lifted[b] - lifted[a]; })[0];
    var wd = {}; Object.keys(ch).forEach(function (k) { var d = new Date(k + 'T12:00').getDay(); wd[d] = (wd[d] || 0) + 1; });
    var bestWd = Object.keys(wd).sort(function (a, b) { return wd[b] - wd[a]; })[0];
    return { qs: qs.length, areas: areas, top: top, people: ppl, days: (P.days || []).length, streak: streak(), checked: rk.length, right: right,
      changes: Object.keys(ch).length, lift: lift, liftN: lift ? lifted[lift] : 0, bestWd: Object.keys(ch).length >= 3 ? +bestWd : null,
      goals: (P.goals || []).filter(function (g) { return !g.archived; }), journal: (P.journal || []).length };
  }
  // your map: everything kismat knows about you as one living picture. You in the middle; your chart, your people, what you ask about and what you want around you.
  // Drag anything; tap anything to ask about it.
  function youMap() {
    var C = chart(), N = [], L = [], pal = { rose: '#ff7aa2', violet: '#a68bff', gold: '#f2c46b', teal: '#5fd4c0', sky: '#7cc4ff' };
    var add = function (o) { o.id = N.length; o.x = 0; o.y = 0; o.vx = 0; o.vy = 0; N.push(o); return o; };
    var me = add({ t: first(P.name) || 'You', k: 'me', r: 46, c: '#fff' });
    var link = function (a, b, len) { L.push({ a: a, b: b, len: len || 120 }); };
    var sun = add({ t: C.sun + ' Sun', k: 'chart', r: 30, c: pal.gold, q: 'Who am I at my core?' }); link(me, sun, 110);
    var lp = add({ t: 'Life path ' + C.lifePath, k: 'chart', r: 26, c: pal.violet, q: 'What is my life path?' }); link(me, lp, 110);
    var an = add({ t: 'Year of the ' + C.animal, k: 'chart', r: 22, c: pal.teal, q: 'What is this year about for me?' }); link(me, an, 120);
    // what you ask about, sized by how often
    var counts = {}, byPerson = {};
    LOG.forEach(function (m) { if (m.t !== 'me' || !m.s || m.s.charAt(0) === '@') return; var t = O.topicOf(m.s, P.people) || 'life', a = TOPIC_AREA[t] || 'self'; counts[a] = (counts[a] || 0) + 1;
      (P.people || []).forEach(function (pp) { if (new RegExp('\\b' + first(pp.name) + '\\b', 'i').test(m.s)) { byPerson[pp.name] = byPerson[pp.name] || {}; byPerson[pp.name][a] = 1; } }); });
    var areaNode = {};
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 6).forEach(function (a) {
      var n = add({ t: AREA_NAME[a] || a, sub: counts[a] + ' question' + (counts[a] > 1 ? 's' : ''), k: 'area', r: 22 + Math.min(26, Math.sqrt(counts[a]) * 6), c: pal[AREA_COL[a]] || pal.sky,
        q: { love: 'What is next for me in love?', work: 'What is next for my work?', money: 'What is next for my money?', health: 'How do I feel better?', people: 'What do the people around me need from me?', self: 'What is this year about for me?' }[a] });
      areaNode[a] = n; link(me, n, 150);
    });
    (P.people || []).slice(0, 8).forEach(function (pp) {
      var n = add({ t: first(pp.name), sub: pp.role || '', k: 'person', r: 24, c: pal.rose, q: 'What does ' + first(pp.name) + ' feel about me?' });
      var as = Object.keys(byPerson[pp.name] || {}); if (as.length) as.forEach(function (a) { if (areaNode[a]) link(areaNode[a], n, 90); }); else link(me, n, 170);
    });
    (P.goals || []).filter(function (g) { return !g.archived; }).slice(0, 5).forEach(function (g) {
      var a = TOPIC_AREA[g.topic] || 'self', n = add({ t: g.text.length > 26 ? g.text.slice(0, 24) + '…' : g.text, k: 'goal', r: 20, c: pal[AREA_COL[a]] || pal.sky, q: 'How do I get to this: ' + g.text + '?' });
      link(areaNode[a] || me, n, 100);
    });
    var dlg = document.createElement('div'); dlg.className = 'ymap'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', 'Your map');
    dlg.innerHTML = '<div class="ym-top"><h2>Your map</h2><button type="button" class="ym-x" aria-label="Close">Close</button></div><p class="ym-p">Everything I know about you. It grows every time you ask. Tap anything to ask about it.</p><svg class="ym-svg"></svg>';
    document.body.appendChild(dlg); document.body.classList.add('mapopen');
    var svg = dlg.querySelector('svg'), W = svg.clientWidth, H = svg.clientHeight, NS = 'http://www.w3.org/2000/svg';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    N.forEach(function (n, i) { var a = i * 2.39996, rr = n === me ? 0 : 60 + i * 9; n.x = W / 2 + Math.cos(a) * rr; n.y = H / 2 + Math.sin(a) * rr; });
    var lines = L.map(function (l) { var e = document.createElementNS(NS, 'line'); e.setAttribute('class', 'ym-l'); svg.appendChild(e); return e; });
    var defs = document.createElementNS(NS, 'defs'); defs.innerHTML = '<radialGradient id="ymg" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="ymglow"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'; svg.appendChild(defs);
    var gs = N.map(function (n) {
      var g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'ym-n ym-' + n.k); g.style.setProperty('--c', n.c); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', n.t + (n.sub ? ', ' + n.sub : ''));
      g.innerHTML = '<circle class="ym-glow" r="' + (n.r * 2.2) + '" fill="url(#ymglow)"/><circle class="ym-b" r="' + n.r + '"/><circle class="ym-h" r="' + n.r + '" fill="url(#ymg)"/>' +
        '<text class="ym-t" y="' + (n === me ? 6 : n.r + 18) + '">' + esc(n.t) + '</text>' + (n.sub ? '<text class="ym-s" y="' + (n.r + 36) + '">' + esc(n.sub) + '</text>' : '');
      svg.appendChild(g); return g;
    });
    // a small force layout: links pull to their length, everything pushes apart, you stay in the middle
    var drag = null, moved = 0, alive = true, heat = 1;
    function step() {
      if (!alive) return;
      for (var i = 0; i < N.length; i++) for (var j = i + 1; j < N.length; j++) { var a = N[i], b = N[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, min = a.r + b.r + 34, f = d < min * 2.2 ? (min * 2.2 - d) / d * 0.04 : 0; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f; }
      L.forEach(function (l) { var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - l.len) / d * 0.03; l.a.vx += dx * f; l.a.vy += dy * f; l.b.vx -= dx * f; l.b.vy -= dy * f; });
      var t = performance.now() / 1000;
      N.forEach(function (n, i) {
        if (n === me) { n.x += (W / 2 - n.x) * 0.1; n.y += (H / 2 - n.y) * 0.1; n.vx = n.vy = 0; }
        if (n === drag) return;
        n.vx += Math.sin(t * 0.7 + i) * 0.02; n.vy += Math.cos(t * 0.6 + i * 1.3) * 0.02; // a slow drift so it breathes
        n.vx *= 0.86; n.vy *= 0.86; n.x += n.vx * heat + n.vx * 0.2; n.y += n.vy * heat + n.vy * 0.2;
        var mx = Math.max(n.r + 8, n.t.length * 4.3 + 6); n.x = Math.max(mx, Math.min(W - mx, n.x)); n.y = Math.max(n.r + 8, Math.min(H - n.r - 44, n.y));
      });
      heat = Math.max(0.15, heat * 0.995);
      L.forEach(function (l, i) { lines[i].setAttribute('x1', l.a.x); lines[i].setAttribute('y1', l.a.y); lines[i].setAttribute('x2', l.b.x); lines[i].setAttribute('y2', l.b.y); });
      N.forEach(function (n, i) { gs[i].setAttribute('transform', 'translate(' + n.x.toFixed(1) + ',' + n.y.toFixed(1) + ')'); });
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    var close = function () { alive = false; dlg.classList.add('out'); document.body.classList.remove('mapopen'); setTimeout(function () { dlg.remove(); }, 350); };
    dlg.querySelector('.ym-x').onclick = close;
    var pt = function (e) { var r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
    gs.forEach(function (g, i) {
      var n = N[i];
      g.addEventListener('pointerdown', function (e) { drag = n; moved = 0; g.setPointerCapture(e.pointerId); g.classList.add('held'); });
      g.addEventListener('pointermove', function (e) { if (drag !== n) return; var p = pt(e); moved += Math.abs(p.x - n.x) + Math.abs(p.y - n.y); n.x = p.x; n.y = p.y; heat = 1; });
      g.addEventListener('pointerup', function () { if (drag !== n) return; drag = null; g.classList.remove('held'); if (moved < 8 && n.q) { close(); leaveHome(); ask(n.q, n.q); } });
      g.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && n.q) { e.preventDefault(); close(); leaveHome(); ask(n.q, n.q); } });
    });
    addEventListener('keydown', function esc1(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', esc1); } });
  }
  function youCard(fresh) {
    var M = me(), C = chart(), lines = [];
    var t0 = M.top[0], t1 = M.top[1];
    var big = t0 && M.areas[t0] >= 2 ? 'You come back for ' + AREA_NAME[t0].toLowerCase() + '.' : 'I’m still learning you.';
    if (t0 && t1 && M.areas[t0] >= 2 * M.areas[t1]) lines.push('You ask about ' + AREA_NAME[t0].toLowerCase() + ' ' + Math.round(M.areas[t0] / M.areas[t1]) + '× more than ' + AREA_NAME[t1].toLowerCase() + '.');
    else if (t0 && t1) lines.push(AREA_NAME[t0] + ' and ' + AREA_NAME[t1].toLowerCase() + ' are on your mind most.');
    var pp = Object.keys(M.people).sort(function (a, b) { return M.people[b] - M.people[a]; });
    if (pp.length) lines.push(pp[0] + ' comes up in ' + M.people[pp[0]] + ' of your questions.');
    if (M.changes) lines.push('You’ve changed ' + M.changes + (M.changes === 1 ? ' day' : ' days') + (M.lift ? ', lifting ' + (AREA_NAME[M.lift] || M.lift).toLowerCase() + ' most' : '') + '.');
    if (M.bestWd != null) lines.push('You act most on ' + DAYS[M.bestWd] + 's.');
    if (M.checked >= 2) lines.push('I’ve been right ' + M.right + ' of the ' + M.checked + ' days you checked.');
    lines.push(M.days + (M.days === 1 ? ' day' : ' days') + ' here' + (M.streak >= 2 ? ', ' + M.streak + ' in a row' : '') + '.');
    var never = ['love', 'work', 'money', 'health'].filter(function (a) { return !M.areas[a]; });
    var move = M.goals.length ? 'Next on “' + M.goals[0].text.replace(/\.$/, '') + '”: ' + goalStep(M.goals[0]).replace(/\.$/, '').toLowerCase() + '.' : never.length && M.qs >= 3 ? 'Ask me about ' + AREA_NAME[never[0]].toLowerCase() + '. You never have.' : 'Set one goal and I’ll plan it with your sky.';
    var max = M.top.length ? M.areas[M.top[0]] : 1;
    var blocks = M.top.length ? '<p class="mute">What you ask me about</p><div class="youtop">' + M.top.slice(0, 4).map(function (a) { return '<div class="yb c-' + AREA_COL[a] + '" style="--w:' + Math.max(0.28, M.areas[a] / max) + '"><b>' + M.areas[a] + '</b><span>' + AREA_NAME[a] + '</span></div>'; }).join('') + '</div>' : '';
    var who = '<div class="youid"><span class="c-violet">' + esc(C.sun) + ' Sun</span><span class="c-gold">Life path ' + C.lifePath + '</span>' + (P.people || []).slice(0, 3).map(function (x) { return '<span class="c-rose">' + esc(first(x.name)) + '</span>'; }).join('') + '</div>';
    var html = '<div class="card"><p class="rule">Who you are, so far</p><div class="big">' + esc(big) + '</div>' + who + blocks +
      '<div class="whys">' + lines.slice(0, 4).map(function (l) { return '<p class="why">' + esc(l) + '</p>'; }).join('') + '</div>' +
      '<div class="move"><b>' + esc(move) + '</b></div></div>';
    var d = scene('art/zodiac/' + SIGN_N[C.sun] + '.jpg?a=2', html, { kind: 'you' }, 'tarot sign you' + (fresh ? ' arrive' : ''));
    if (fresh) stagger(d);
    return d;
  }

  // the move is yours, not generic: your goal's next step, then one of your people, then the day's best hour
  var AREA_TOPICS = { work: ['job', 'career', 'study', 'create', 'move'], money: ['money'], love: ['love', 'marriage', 'friends', 'family'], health: ['health'] };
  var PERSON_MOVES = ['Tell {n} one specific thing you noticed about them this week', 'Ask {n} what is on their mind, and only listen', 'Make one plan with {n}, with a day on it'];
  function personalMove(lo, R, C, key) {
    var seed = O._fnv(C.pid + '|' + key + '|lift'), ts = AREA_TOPICS[lo.k] || [];
    var g = (P.goals || []).filter(function (x) { var pl = PLAN[x.topic] || PLAN.life; return ts.indexOf(x.topic) > -1 && x.step < pl.length; })[0];
    if (g) return { why: 'Step ' + (g.step + 1) + ' of your goal: ' + g.text.replace(/\.$/, '').replace(/^./, function (c) { return c.toLowerCase(); }) + '.', mv: goalStep(g), gid: g.id };
    if (lo.k === 'love' && (P.people || []).length) { var pp = P.people[seed % P.people.length], n = first(pp.name); return { why: n + ' is where it moves.', mv: PERSON_MOVES[seed % 3].replace('{n}', n) }; }
    return { why: 'Your best hour is ' + R.lucky.hour + ', the hour of ' + R.lucky.hourLord + '.', mv: (LIFT[lo.k] || LIFT.work)[seed % 3] + ', in that hour' };
  }
  // days in a row you changed your kismat, counting today if done, else up to yesterday
  function rewriteStreak() { var c = changes(), d = new Date(), n = 0; if (!c[tk(d)]) d = new Date(d.getTime() - 864e5); while (c[tk(d)]) { n++; d = new Date(d.getTime() - 864e5); } return n; }
  var WANT_CHANGE = /[?&]change=1/.test(location.search);
  function doneLine(ch, stk) {
    return '<b>You changed it.</b> <span>' + esc(ch.name) + ' ' + ch.from + ' → ' + ch.to + ' today. ' + (stk > 1 ? stk + ' days in a row.' : 'Your first rewrite.') + '</span>' +
      '<button type="button" class="hear sharerw"><span>Share it</span></button>';
  }
  // the rewrite as a picture to send: your card, the area you lifted, the streak
  function shareRewrite(Dr, btn) {
    var ch = changes()[tk()]; if (!ch) return;
    var W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var g = cv.getContext('2d'), stk = rewriteStreak();
    var img = new Image(); img.src = T.img(Dr.one.card);
    var lab = btn.querySelector('span'); lab.textContent = 'Making it…';
    var draw = function () {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      try { if (Dr.one.reversed) { g.save(); g.translate(230, 305); g.rotate(Math.PI); g.drawImage(img, -150, -225, 300, 450); g.restore(); } else g.drawImage(img, 80, 80, 300, 450); } catch (e) {}
      g.fillStyle = '#8a8a8a'; g.font = '400 36px Outfit, system-ui, sans-serif'; g.fillText(DAYS[Dr.dd.getDay()] + ' ' + Dr.dd.getDate() + ' ' + MONTHS[Dr.dd.getMonth()], 440, 130);
      g.fillStyle = '#f4f1ea'; g.font = '700 76px Outfit, system-ui, sans-serif'; g.fillText('I changed', 440, 250); g.fillText('my kismat.', 440, 340);
      g.fillStyle = '#8a8a8a'; g.font = '400 40px Outfit, system-ui, sans-serif'; g.fillText('The stars gave ' + ch.name.toLowerCase() + ' a ' + ch.from + '.', 440, 440);
      g.fillStyle = '#f4f1ea'; g.font = '700 200px Outfit, system-ui, sans-serif'; g.fillText(ch.name, 80, 720);
      g.font = '700 240px Outfit, system-ui, sans-serif'; g.fillStyle = '#8a8a8a'; g.fillText(String(ch.from), 80, 960);
      g.fillStyle = '#f4f1ea'; g.fillText('→', 290, 960); g.fillStyle = '#d9a440'; g.fillText(String(ch.to), 620, 960);
      g.font = '400 40px Outfit, system-ui, sans-serif'; var y = 1060;
      if (ch.mv) { g.fillStyle = '#8a8a8a'; var words = ('What I did: ' + ch.mv.replace(/^./, function (c) { return c.toLowerCase(); }).replace(/\byour\b/gi, 'my').replace(/\byou\b/gi, 'I') + '.').split(' '), line = ''; words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (g.measureText(t).width > 920 && line) { g.fillText(line, 80, y); y += 50; line = w; } else line = t; }); g.fillText(line, 80, y); y += 50; }
      g.fillStyle = '#f4f1ea'; g.font = '700 40px Outfit, system-ui, sans-serif'; g.fillText(stk > 1 ? stk + ' days in a row.' : 'Day one.', 80, y + 10);
      g.fillStyle = '#f4f1ea'; g.font = '700 44px Outfit, system-ui, sans-serif'; g.fillText('kismat.chat', 80, H - 70);
      cv.toBlob(function (blob) {
        var f = new File([blob], 'kismat-rewrite-' + tk() + '.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: 'The stars said ' + ch.name.toLowerCase() + ' ' + ch.from + '. I made it ' + ch.to + '. kismat.chat' }).catch(function () {});
        else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); }
        lab.textContent = 'Share it';
      }, 'image/png');
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { if (img.complete && img.naturalWidth) draw(); else { img.onload = draw; img.onerror = draw; } });
  }
  // today, in one screen: the line, what is weak, what to do and not do, and the move that changes it
  function todayCard(fresh, date) {
    var Dr = dayRead(date), C = Dr.C, dd = Dr.dd, one = Dr.one, R = Dr.R, head = Dr.head, key = tk(dd), isToday = key === tk();
    var when = (date && key === tk(new Date(Date.now() + 864e5)) ? 'Tomorrow, ' : '') + DAYS[dd.getDay()].slice(0, 3) + ' ' + dd.getDate() + ' ' + MONTHS[dd.getMonth()].slice(0, 3);
    var html = '<div class="card today1"><div class="dayhead"><img class="thumb' + (one.reversed ? ' rev' : '') + '" src="' + T.img(one.card) + '" alt="">' + moonSVG(C.fr) + '<span>' + when + ', Moon in ' + esc(C.msign) + '</span></div>' +
      '<div class="big">' + esc(head) + '</div>';
    if (R) {
      var ar = R.areas.slice().sort(function (x, y) { return y.score - x.score; }), hi = ar[0], lo = ar[ar.length - 1], ch = changes()[key];
      var lede = hi.name + ' is strong' + (lo.score < hi.score ? '; ' + lo.name.toLowerCase() + (lo.score <= 2 ? ' needs a push' : ' is quieter') : '') + '.';
      var AC = { love: 'var(--rose)', money: 'var(--gold)', work: 'var(--violet)', health: 'var(--teal)' };
      var yd = changes()[tk(new Date(dd.getTime() - 864e5))];
      html += '<p class="lede"><b>' + esc(lede) + '</b> <span>' + esc(yd && isToday ? 'Yesterday you lifted ' + yd.name.toLowerCase() + '. It shows.' : 'With the Moon in ' + C.msign + ', ' + (MOONSAYS[C.msign] || 'the day turns inward') + '.') + '</span></p>' +
        '<div class="m4">' + R.areas.map(function (x) { var v = ch && ch.k === x.k ? ch.to : x.score; return '<div data-k="' + x.k + '"><span>' + x.name + '</span><i style="--v:' + (v / 5) + ';--c:' + (AC[x.k] || 'var(--violet)') + '"></i><b>' + v + '</b></div>'; }).join('') + '</div>' +
        '<dl class="dd"><dt>Do</dt><dd>' + esc(cap(R.dos[0])) + '</dd><dt>Don’t</dt><dd>' + esc(cap(R.avoid[0])) + '</dd></dl>';
      if (isToday) {
        var pm = personalMove(lo, R, C, key), mv = pm.mv;
        var stk = rewriteStreak();
        html += ch ? '<div class="change done">' + doneLine(ch, stk) + '</div>' :
          '<div class="change" data-k="' + lo.k + '" data-n="' + esc(lo.name) + '" data-s="' + lo.score + '" data-m="' + esc(mv) + '" data-g="' + (pm.gid || '') + '"><button type="button" class="go">Change it: lift ' + esc(lo.name.toLowerCase()) + '</button>' +
          '<div class="lift" hidden><p class="rule">' + esc(lo.name) + ' is at ' + lo.score + '. ' + esc(pm.why) + '</p><p class="mv">' + esc(cap(mv)) + (/today|tonight|this week|every|days?\b/i.test(mv) ? '.' : ', today.') + '</p>' +
          '<div class="yn"><button type="button" data-v="1">I did it</button><button type="button" data-v="0">Not today</button></div></div>' +
          (stk ? '<p class="streak">Do it for day ' + (stk + 1) + ' in a row.</p>' : '') + '</div>';
      }
      var n = 0, bc = function (title, inner, cls) { return '<section class="bc' + (cls ? ' ' + cls : '') + '" style="--i:' + (n++) + '"><h3>' + title + '</h3>' + inner + '</section>'; };
      html += '<details class="whyall more"><summary>More about today</summary><div class="burst">' +
        bc(esc(cap(R.agree)), '<div class="sys">' + R.systems.map(function (x) { return '<div class="' + x.word.toLowerCase() + '"><span>' + esc(x.name) + '</span><b>' + x.word + '</b></div>'; }).join('') + '</div>', 'wide') +
        bc('Lucky today', '<div class="lucky"><div><span>Wear</span><b><i class="sw" style="background:' + R.lucky.hex + '"></i>' + esc(R.lucky.colour) + '</b></div><div><span>Number</span><b>' + R.lucky.number + '</b></div><div><span>Best hour</span><b>' + esc(R.lucky.hour) + '</b></div><div><span>Rahu Kaal</span><b>' + esc(R.lucky.rahu) + '</b></div><div><span>Your stone</span><b>' + esc(cap(R.lucky.stone)) + '</b></div><div><span>Don’t travel</span><b>' + esc(cap(R.lucky.noTravel)) + '</b></div></div>') +
        '</div>' + R.systems.map(function (x) { return '<p><b>' + esc(x.name) + '.</b> ' + esc(firstSentence(x.line)) + '</p>'; }).join('') + '</details>';
    } else html += '<p>The Moon is a ' + esc(C.phase.toLowerCase()) + ' in ' + esc(C.msign) + ', so ' + esc(MOONSAYS[C.msign] || 'the day turns inward') + '.</p>';
    html += '</div>';
    var dc = scene(T.img(one.card), html, { kind: 'today' }, 'tarot today' + (one.reversed ? ' rev' : '') + (fresh ? ' arrive' : ''));
    dc.classList.add('fold');
    if (fresh && isToday && WANT_CHANGE) { WANT_CHANGE = false; setTimeout(function () { var g = dc.querySelector('.change .go'); if (g) g.click(); }, 900); }
    dc.addEventListener('click', function (ev) {
      if (ev.target.closest('.sharerw')) { shareRewrite(Dr, ev.target.closest('.sharerw')); return; }
      var box = ev.target.closest('.change'); if (!box || box.classList.contains('done')) return;
      if (ev.target.closest('.go')) { box.querySelector('.lift').hidden = false; ev.target.closest('.go').hidden = true; tick(2); return; }
      var b = ev.target.closest('.yn button'); if (!b) return;
      if (b.getAttribute('data-v') !== '1') { box.innerHTML = '<div class="done"><span>Fine. It stays where the sky put it. Tomorrow is another go.</span></div>'; return; }
      var k = box.getAttribute('data-k'), from = +box.getAttribute('data-s'), to = Math.min(5, from + 1), name = box.getAttribute('data-n');
      changes()[tk()] = { k: k, name: name, from: from, to: to, mv: box.getAttribute('data-m') || '' };
      var gg = goalById(box.getAttribute('data-g')); if (gg) { gg.step++; gg.done = (gg.done || []).concat([tk()]); gg.last = tk(); } P.changed = (P.changed || 0) + 1; persist();
      var m = dc.querySelector('.m4 [data-k="' + k + '"]'); if (m) { m.querySelector('i').style.setProperty('--v', to / 5); m.querySelector('b').textContent = to; m.classList.add('up'); }
      box.classList.add('done'); box.innerHTML = doneLine(changes()[tk()], rewriteStreak()); swProfile();
      chord([261.63, 329.63, 392, 523.25], 0.05, 1.8); tick(4);
    });
    if (fresh) { stagger(dc); chord(R && R.verdict === 'wait' ? [220, 261.63, 329.63] : [293.66, 369.99, 440, 587.33], 0.035, 2); }
    var tdText = R ? [head, R.agree + '.', 'Do: ' + R.dos.slice(0, 2).join(', and ') + '.', 'Avoid ' + R.avoid[0] + '.', 'Wear ' + R.lucky.colour.toLowerCase() + '. Your number is ' + R.lucky.number + '.'].join(' ') : head;
    var hb3 = hearButton(dc, tdText); if (R) shareButton(dc, Dr);
    var acts = dc.querySelector('.acts'); if (acts && hb3) acts.insertBefore(hb3, acts.firstChild);
    if (fresh && voiceTurn) { voiceTurn = false; setTimeout(function () { talk(tdText, hb3); }, 900); }
    return dc;
  }
  // the week ahead: every day read the same way, the best and the hardest picked out
  function wkShow(w, t) { if (!t || t.classList.contains('cur')) return; [].forEach.call(w.children, function (c) { c.classList.toggle('cur', c === t); });
    var det = w.parentNode.querySelector('.wk-detail'), a; try { a = JSON.parse(t.dataset.info); } catch (e) { return; } if (!det) return;
    det.innerHTML = '<h3>' + esc(a[0]) + ' · ' + esc(a[1]) + '</h3><ul><li>' + esc(a[2]) + '</li><li>' + esc(a[3]) + '</li><li>' + esc(a[4]) + '</li></ul><button type="button" class="wk-read">Read ' + esc(a[0].replace(/^(Today|Tomorrow)$/, function (x) { return x.toLowerCase(); })) + ' in full</button>'; }
  function weekCard(fresh) {
    var now = new Date(), days = [];
    for (var i = 0; i < 7; i++) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12), Dr = dayRead(i ? d : undefined);
      var go = Dr.R ? Dr.R.systems.filter(function (x) { return x.word === 'Go'; }).length : 0, wt = Dr.R ? Dr.R.systems.filter(function (x) { return x.word === 'Wait'; }).length : 0;
      days.push({ i: i, d: d, R: Dr.R, head: Dr.head, sc: (Dr.R ? Dr.R.total : 0) + go - wt * 1.2 }); }
    if (!days[0].R) return null;
    var best = days.slice().sort(function (a, b) { return b.sc - a.sc; })[0], worst = days.slice().sort(function (a, b) { return a.sc - b.sc; })[0];
    // what the day is for: the area that rises most above its own week, plus the weekday's ruler (Fri Venus love, Thu Jupiter money, Sat Saturn and Wed Mercury work, Tue Mars body)
    var WD_AREA = { 0: 'work', 1: 'love', 2: 'health', 3: 'work', 4: 'money', 5: 'love', 6: 'work' }, mean = {};
    days[0].R.areas.forEach(function (a) { mean[a.k] = days.reduce(function (t, x) { return t + x.R.areas.filter(function (b) { return b.k === a.k; })[0].score; }, 0) / days.length; });
    days.forEach(function (x) { var wk = WD_AREA[x.d.getDay()], a = x.R.areas.slice().sort(function (p, q) { var f = function (b) { return b.score - mean[b.k] + (b.k === wk ? 0.75 : 0) + b.score * 0.05; }; return f(q) - f(p); })[0]; x.k = x.R.verdict === 'wait' || (x === worst && x !== best) ? 'rest' : a.k; });
    var nm = function (x) { return x.i === 0 ? 'today' : x.i === 1 ? 'tomorrow' : DAYS[x.d.getDay()] + ' ' + x.d.getDate(); };
    // each day is for one thing: its strongest area, or rest when the day says wait
    var FOR = { love: 'Love', money: 'Money', work: 'Work', health: 'Body' };
    var DO = { love: 'say the thing you have been holding back', money: 'ask for money: a raise, a fee, a deal', work: 'push the hard piece of work', health: 'train hard and sleep early' };
    var dn = function (x) { return x.i === 0 ? 'Today' : x.i === 1 ? 'Tomorrow' : DAYS[x.d.getDay()]; };
    var html = '<div class="card"><p class="rule">Your week</p><div class="big">' + esc(dn(best)) + ' is your ' + FOR[best.k].toLowerCase() + ' day.</div>' +
      '<div class="week">' + days.map(function (x) { return '<button type="button" class="k-' + x.k + (x.R.verdict === 'mixed' ? ' soft' : '') + (x === best ? ' best' : '') + '" data-d="' + tk(x.d) + '" data-info="' + esc(JSON.stringify([x.i === 0 ? 'Today' : x.i === 1 ? 'Tomorrow' : DAYS[x.d.getDay()] + ' ' + x.d.getDate(), x.k === 'rest' ? 'Rest day' : FOR[x.k] + ' day', x.k === 'rest' ? 'Keep it light' : cap(DO[x.k] || x.R.dos[0]), 'Best around ' + hours(x.R.lucky.hour), 'Go easy on ' + x.R.avoid[0].replace(/ \(Rahu Kaal\)$/, '').replace(/^avoid /i, '').split(';')[0].replace(/^anything important between .*/, 'big decisions')])) + '"><span>' + (x.i === 0 ? 'Today' : DAYS[x.d.getDay()].slice(0, 3)) + '</span><b>' + x.d.getDate() + '</b><i>' + (x.k === 'rest' ? 'Rest' : FOR[x.k]) + '</i></button>'; }).join('') + '</div>' +
      '<div class="wk-detail"></div></div>';
    var d0 = scene('art/zodiac/' + SIGN_N[chart().sun] + '.jpg?a=2', html, { kind: 'week' }, 'tarot sign wk' + (fresh ? ' arrive' : ''));
    wkShow(d0.querySelector('.week'), d0.querySelector('.week .best'));
    d0.addEventListener('click', function (ev) { var b = ev.target.closest('.week button'), w = d0.querySelector('.week');
      if (b && !b.classList.contains('cur')) { w.scrollTo({ left: b.offsetLeft - (w.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); wkShow(w, b); return; }
      if (!b && ev.target.closest('.wk-read')) b = w.querySelector('.cur');
      if (!b) return; var dd = b.getAttribute('data-d'); ask(dd === tk() ? '@today' : '@day:' + dd, 'Show me ' + b.querySelector('span').textContent.replace('Today', 'today')); });
    if (fresh) { stagger(d0); chord([261.63, 329.63, 392], 0.04, 1.8); }
    var wt2 = dn(best) + ' is your ' + FOR[best.k].toLowerCase() + ' day. ' + cap(DO[best.k] || best.R.dos[0]) + '. Keep ' + nm(worst) + ' light.'; var hb = hearButton(d0, wt2);
    if (fresh && voiceTurn) { voiceTurn = false; setTimeout(function () { talk(wt2, hb); }, 900); }
    return d0;
  }
  // your day as a picture to send: drawn on a canvas, shared as a file where the phone allows, saved otherwise
  function shareDay(Dr, btn) {
    var R = Dr.R, W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var g = cv.getContext('2d');
    var img = new Image(); img.src = T.img(Dr.one.card);
    var wrap = function (text, x, y, max, lh) { var words = text.split(' '), line = ''; words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { g.fillText(line, x, y); y += lh; line = w; } else line = t; }); g.fillText(line, x, y); return y + lh; };
    var draw = function () {
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#0a0a0a';
      try { g.save(); g.beginPath(); g.roundRect ? g.roundRect(80, 80, 360, 540, 28) : g.rect(80, 80, 360, 540); g.clip(); if (Dr.one.reversed) { g.translate(440, 620); g.rotate(Math.PI); g.drawImage(img, 0, 0, 360, 540); } else g.drawImage(img, 80, 80, 360, 540); g.restore(); } catch (e) {}
      g.fillStyle = '#737373'; g.font = '400 36px Outfit, system-ui, sans-serif'; g.fillText(DAYS[Dr.dd.getDay()] + ' ' + Dr.dd.getDate() + ' ' + MONTHS[Dr.dd.getMonth()], 490, 130);
      g.fillStyle = '#0a0a0a'; g.font = '700 84px Outfit, system-ui, sans-serif'; var y = wrap(Dr.head, 490, 230, 510, 88);
      g.font = '400 36px Outfit, system-ui, sans-serif'; g.fillStyle = '#737373'; wrap(T.title(Dr.one), 490, Math.max(y + 10, 560), 510, 44);
      g.fillStyle = '#0a0a0a'; g.font = '700 52px Outfit, system-ui, sans-serif'; g.fillText(R.agree + '.', 80, 720);
      g.font = '400 38px Outfit, system-ui, sans-serif'; var yy = 790;
      R.systems.forEach(function (x) { g.fillStyle = '#737373'; g.fillText(x.name, 80, yy); g.fillStyle = '#0a0a0a'; g.font = '700 38px Outfit, system-ui, sans-serif'; g.fillText(x.word, 480, yy); g.font = '400 38px Outfit, system-ui, sans-serif'; yy += 54; });
      yy += 24; g.fillStyle = '#0a0a0a'; yy = wrap('Wear ' + R.lucky.colour.toLowerCase() + '. Lucky number ' + R.lucky.number + '. Best hour ' + R.lucky.hour + '.', 80, yy, 920, 50);
      g.font = '700 44px Outfit, system-ui, sans-serif'; g.fillText('kismat.chat', 80, H - 80);
      cv.toBlob(function (blob) {
        var f = new File([blob], 'kismat-' + tk(Dr.dd) + '.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'My day on kismat', text: Dr.head + ' kismat.chat' }).catch(function () {});
        else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); }
        if (btn) btn.lastChild.textContent = 'Share my day';
      }, 'image/png');
    };
    if (btn) btn.lastChild.textContent = 'Making it…';
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { if (img.complete && img.naturalWidth) draw(); else { img.onload = draw; img.onerror = draw; } });
  }
  function shareButton(d, Dr) {
    var b = document.createElement('button'); b.type = "button"; b.className = "hear shareday";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Share my day</span>';
    b.onclick = function () { shareDay(Dr, b); };
    var card = d.querySelector('.card'); var row = card.querySelector('.acts'); if (!row) { row = document.createElement('div'); row.className = 'acts'; card.appendChild(row); }
    row.appendChild(b);
  }
  function cap(x) { return String(x).charAt(0).toUpperCase() + String(x).slice(1); }

  var NUMS = { 1: ['The starter', 'You go first; waiting drains you.'], 2: ['The partner', 'You see both sides and hold people together.'], 3: ['The voice', 'You are meant to be heard; silence costs you.'], 4: ['The builder', 'You make things that last, slowly.'], 5: ['The mover', 'You need change the way others need rest.'], 6: ['The carer', 'Love and home are your work.'], 7: ['The seeker', 'You need quiet to know what you know.'], 8: ['The power', 'Money and authority come to you; use them.'], 9: ['The finisher', 'You end things so better ones can start.'], 11: ['The intuitive', 'Your hunches are data.'], 22: ['The master builder', 'You are here to build something big.'] };
  function numbersCard() {
    var C = chart();
    function cell(n, h) { var x = NUMS[n] || ['', '']; return '<div class="num"><div class="big">' + n + '</div><div><b>' + h + '</b>, ' + esc(x[0].toLowerCase()) + '.</div><div class="mute">' + esc(x[1]) + '</div></div>'; }
    return scene('light', '<div class="card"><p class="rule">Your numbers</p><div class="big">You are ' + esc((NUMS[C.lifePath] || ['yourself'])[0].toLowerCase()) + '.</div><div class="nums">' + cell(C.lifePath, 'Life path') + cell(C.py, String(new Date().getFullYear())) + cell(C.pm, MONTHS[new Date().getMonth()]) + cell(C.pd, 'Today') + '</div></div>', { kind: 'numbers' });
  }

  var T = window.PXTarot;
  var SPREAD_AT = ['What is going on', 'What is in the way', 'What to do'];
  var TOPIC_NAME = { love: 'love', marriage: 'marriage', breakup: 'the ending', job: 'the job', career: 'your work', work: 'your work', money: 'money', move: 'the move', home: 'home', health: 'your health', study: 'your studies', family: 'family', friends: 'friends', conflict: 'the fight', self: 'you', life: 'your life' };
  // draws you made are kept: a card of the day for the day, a spread for the week, so asking again shows the same cards
  // every draw answers a question: a spread carries the one you asked, the single card asks about today
  var CARD_Q = { love: 'What is going on in my love life?', career: 'What is going on with my work?', money: 'What is going on with my money?' };
  var DAY_Q = 'What should I keep in mind today?';
  function topicQ(w) { var t = topicKey(w); if (t === 'job') t = 'career'; return CARD_Q[t] || (t && TOPIC_NAME[t] && t !== 'life' && t !== 'self' ? 'What is going on with ' + TOPIC_NAME[t] + '?' : ''); }
  function topicKey(q) { var t = null; try { t = O.topicOf(q, P.people); } catch (e) {} return (typeof t === 'string' ? t : t && t.k) || ''; }
  function drawKey(topic, day, q) { var C = chart(), d0 = day || C.day; return C.pid + '|' + (topic ? d0.slice(0, 8) + Math.ceil(+d0.slice(8, 10) / 7) + '|' + topic + (q ? '|' + O._fnv(O.normalise(q)) : '') : d0); }
  function savedDraw(topic, day, q) { var all = load('kismat.draws', {}); var x = all[drawKey(topic, day, q)]; return x ? x.map(function (y) { return { card: T.CARDS[y.n], reversed: !!y.r }; }) : null; }
  function keepDraw(topic, draws, q) { var all = load('kismat.draws', {}); all[drawKey(topic, null, q)] = draws.map(function (x) { return { n: x.card.n, r: x.reversed ? 1 : 0 }; }); var ks = Object.keys(all); if (ks.length > 200) delete all[ks[0]]; save('kismat.draws', all); }

  // the three cards read together as one answer to the question, written once and kept
  function readKey(topic, q) { return drawKey(topic, null, q); }
  function savedRead(topic, q) { return (load('kismat.reads', {}))[readKey(topic, q)] || ''; }
  function keepRead(topic, q, t) { var all = load('kismat.reads', {}); all[readKey(topic, q)] = t; var ks = Object.keys(all); if (ks.length > 120) delete all[ks[0]]; save('kismat.reads', all); }
  function readHtml(t) { var ss = String(t).split(/(?<=[.!?])\s+/).filter(Boolean), mv = '', out = [];
    ss.forEach(function (x) { if (/^do this:/i.test(x) || mv) mv += (mv ? ' ' : '') + x.replace(/^do this:\s*/i, ''); else out.push(x); });
    return { big: out[0] || '', html: out.slice(1).map(function (x) { return '<p class="why">' + esc(x) + '</p>'; }).join('') + (mv ? '<div class="move"><b>Your move</b>' + esc(mv.charAt(0).toUpperCase() + mv.slice(1)) + '</div>' : '') }; }
  function tarotRead(sp, topic, draws, q, sum) {
    if (!navigator.onLine || !window.fetch) return;
    var body = sp.querySelector('.card'), slot = document.createElement('p'); slot.className = 'why tread'; slot.textContent = 'Reading the three together…';
    var bigEl = body.querySelector('.big'); bigEl.parentNode.insertBefore(slot, bigEl.nextSibling);
    var res = null; try { res = O.compose(chart(), q); } catch (e) {} if (!res) return slot.remove();
    res.asked = q; var b = O.hosted(res, q), note = '';
    try { var Pd = dayPrediction(); if (Pd && Pd.text) note += ' Today’s prediction for them: “' + Pd.text + '”.'; } catch (e) {}
    try { var rc = window.KMem && KMem.recall(topic); if (rc && rc.n > 1) note += ' They have asked about this ' + rc.n + ' times.'; } catch (e) {}
    b.facts = (String(b.facts || '').slice(0, 800 - note.length) + note).slice(0, 800);
    b.verdict = sum; b.timing = '';
    b.cards = draws.map(function (x, i) { return { at: SPREAD_AT[i], name: T.title(x), means: T.meaning(x) }; });
    var ctl = window.AbortController ? new AbortController() : null; setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    fetch(API + '/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        var t = j && j.by !== 'none' && j.text && String(j.text).trim(); if (!t || t.length < 40) return slot.remove();
        keepRead(topic, q, t); var nw = tarotCard(topic, null, draws, q, true); sp.querySelector('.body').innerHTML = nw; stagger(sp);
      }).catch(function () { slot.remove(); });
  }
  function tarotCard(topic, day, draws, q, htmlOnly) {
    draws = draws || savedDraw(topic, day, q);
    if (!draws) { var C = chart(); draws = topic ? T.draw(O._fnv(drawKey(topic, day, q) + '|spread'), 3) : T.draw(O._fnv(C.pid + '|' + (day || C.day) + '|tarot'), 1); }
    if (!topic) {
      var one = draws[0], m1 = T.meaning(one), ln = T.lean(one), Pd = !day || day === tk() ? dayPrediction() : null;
      var tie = Pd ? (ln > 0 ? 'It backs today’s prediction' : ln < 0 ? 'It says go slower on today’s prediction' : 'It neither pushes nor blocks today’s prediction') + ': “' + Pd.text + '”' : '';
      var html = '<div class="card"><p class="rule">You asked the cards</p><p class="tq">“' + esc(DAY_Q) + '”</p><div class="big' + (m1.length > 40 ? ' long' : '') + '">' + esc(m1) + '</div><p class="why"><b>Your card: ' + esc(T.title(one)) + '.</b>' + (tie ? ' ' + esc(tie) : '') + '</p></div>';
      return scene(T.img(one.card), html, { kind: 'tarot' }, 'tarot' + (one.reversed ? ' rev' : ''));
    }
    var three = draws, qq = q || CARD_Q[topic] || 'What is going on with ' + (TOPIC_NAME[topic] || topic) + '?';
    var lean = three.reduce(function (a, x) { return a + T.lean(x); }, 0);
    var sum = lean >= 1.5 ? 'The cards are with you on this.' : lean <= -1 ? 'The cards say not like this, not yet.' : 'The cards are split. It comes down to your move.';
    var head = ''; try { var cr = O.compose(chart(), qq); head = cr && cr.head || ''; } catch (e) {}
    var rd = savedRead(topic, qq), html2;
    if (rd) { var rh = readHtml(rd);
      html2 = '<div class="card"><p class="rule">You asked the cards</p><p class="tq">“' + esc(qq) + '”</p><div class="big' + (rh.big.length > 40 ? ' long' : '') + '">' + esc(rh.big) + '</div><div class="whys">' + rh.html + '</div>' +
        '<p class="why tc-chart">' + three.map(function (x, i) { return '<b>' + SPREAD_AT[i] + ':</b> ' + esc(T.title(x)); }).join(' · ') + '</p></div>';
      if (htmlOnly) return html2; }
    else {
    html2 = '<div class="card"><p class="rule">You asked the cards</p><p class="tq">“' + esc(qq) + '”</p><div class="big">' + sum + '</div><div class="whys">' +
      three.slice(0, 2).map(function (x, i) { return '<p class="why"><b>' + SPREAD_AT[i] + ': ' + esc(T.title(x)) + '.</b> ' + esc(T.meaning(x)) + '</p>'; }).join('') +
      '</div><div class="move"><b>' + SPREAD_AT[2] + ': ' + esc(T.title(three[2])) + '.</b> ' + esc(T.meaning(three[2])) + '</div>' +
      (head ? '<p class="why tc-chart"><b>Your chart, same question:</b> ' + esc(head) + '</p>' : '') + '</div>';
    }
    var fig = '<figure class="pic spread">' + three.map(function (x) { return '<img class="' + (x.reversed ? 'rev' : '') + '" src="' + T.img(x.card) + '" alt="' + esc(T.title(x)) + '" decoding="async">'; }).join('') + '</figure>';
    return node(fig + '<div class="body">' + html2 + '</div>', 'scene tarot', { kind: 'tarot', topic: topic, q: qq });
  }

  /* ================= the draw: shuffle the whole deck, fan it out, pick your cards ================= */
  var AC = null;
  function audio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; }
  // a riffle: a short run of filtered clicks, like cards falling into each other
  function riffle() {
    var ac = audio(); if (!ac) return;
    var len = Math.floor(ac.sampleRate * 0.32), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) { var t = i / len, tick = Math.random() < 0.012 ? 1 : 0; d[i] = (Math.random() * 2 - 1) * (0.25 + tick * 2) * Math.pow(1 - t, 1.5); }
    var src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8; g.gain.value = 0.22;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
  }
  function flipSnd() {
    var ac = audio(); if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(520, ac.currentTime); o.frequency.exponentialRampToValueAtTime(880, ac.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.4);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.45);
  }

  function chord(freqs, vol, dur) {
    var ac = audio(); if (!ac) return;
    freqs.forEach(function (f, i) { var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.05; o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05); });
  }
  function whoosh() {
    var ac = audio(); if (!ac) return;
    var len = Math.floor(ac.sampleRate * 0.7), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) { var t = i / len; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * t) * 0.5; }
    var src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, ac.currentTime); f.frequency.exponentialRampToValueAtTime(3200, ac.currentTime + 0.6); g.gain.value = 0.25;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
  }

  var RIT = null;
  function ritual(topic, q) {
    var k = topic ? 3 : 1;
    var order = T.draw(O._fnv(drawKey(topic, null, q) + '|deck|' + Date.now()), 78);
    var slots = ''; for (var i = 0; i < k; i++) slots += '<div class="slot"><span>' + (topic ? SPREAD_AT[i] : 'Today') + '</span></div>';
    var ask = '“' + (topic ? q || CARD_Q[topic] || 'What is going on with ' + (TOPIC_NAME[topic] || topic) + '?' : DAY_Q) + '”';
    var html = '<div class="card"><p class="rule">Your question to the cards</p><div class="big long">' + esc(ask) + '</div><p class="hint">Shuffling the deck…</p>' +
      (topic ? '<div class="picks">' + SPREAD_AT.map(function (t) { return '<p class="pk"><b>' + t + ':</b> <span>not picked yet</span></p>'; }).join('') + '</div>' : '') + '</div>';
    var d = node('<figure class="pic deck"><div class="slots k' + k + '">' + slots + '</div><div class="wheel"></div><div class="reveal"><b></b></div></figure><div class="body">' + html + '</div>', 'scene ritual', null);
    var wheel = d.querySelector('.wheel'), cards = [];
    for (var j = 0; j < 78; j++) { var c = document.createElement('button'); c.type = 'button'; c.className = 'dcard'; c.setAttribute('aria-label', 'Card ' + (j + 1)); c.dataset.i = j; wheel.appendChild(c); cards.push({ el: c, th: j / 78 * Math.PI * 2, gone: false }); }
    var lead = null; if (topic) { try { var lr = O.compose(chart(), q || CARD_Q[topic] || ''); lead = lr && lr.facts && lr.facts.card || null; } catch (e) {} }
    RIT = { lead: lead, topic: topic, q: q, k: k, el: d, order: order, cards: cards, picked: [], ready: false, busy: false, mode: 'pile', rot: 0, vel: 0, spread: 0 };
    // drag the wheel to spin it; a tap on a card picks it
    var down = null;
    wheel.addEventListener('pointerdown', function (e) { if (!RIT || RIT.mode !== 'ring') return; down = { x: e.clientX, t: e.target, moved: 0, last: e.clientX }; });
    addEventListener('pointermove', function (e) { if (!down || !RIT) return; var dx = e.clientX - down.last; down.last = e.clientX; down.moved += Math.abs(dx); RIT.vel = dx * 0.004; RIT.rot += dx * 0.004; });
    addEventListener('pointerup', function () { if (!down || !RIT) return; var c = down.t.closest && down.t.closest('.dcard'); if (down.moved < 8 && c) pickCard(+c.dataset.i); down = null; });
    chipMode = 'ritual'; setChips([['Shuffle again', '@shuffle']], 'ritual');
    toBottom();
    requestAnimationFrame(spin);
    setTimeout(shuffle, 600);
  }
  // the wheel: every card on a tilted ring, nearer cards bigger and on top
  function spin() {
    var R = RIT; if (!R) return;
    var fig = R.el.querySelector('.pic'), W = fig.clientWidth, H = fig.clientHeight, cw = W < 500 ? 46 : 70;
    if (R.mode === 'ring') {
      R.rot += R.vel; R.vel *= 0.96; if (Math.abs(R.vel) < 0.0025) R.vel = R.vel < 0 ? -0.0025 : 0.0025;
      R.spread += (1 - R.spread) * 0.07;
      var Rx = W * 0.42 * R.spread, cy = H * 0.7;
      R.cards.forEach(function (c) {
        if (c.gone) return;
        var a = c.th + R.rot, x = Math.cos(a), z = Math.sin(a), sc = 0.62 + 0.38 * (z + 1) / 2;
        c.el.style.transform = 'translate(' + (W / 2 + x * Rx - cw / 2).toFixed(1) + 'px,' + (cy + z * H * 0.13 * R.spread - cw * 0.75).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ') rotate(' + (x * 12 * R.spread).toFixed(1) + 'deg)';
        c.el.style.zIndex = Math.round(z * 100) + 100; c.el.style.opacity = (0.35 + 0.65 * (z + 1) / 2).toFixed(2);
      });
    }
    requestAnimationFrame(spin);
  }
  function shuffle() {
    var R = RIT; if (!R || R.busy || R.picked.length) return;
    R.busy = true; R.ready = false; R.mode = 'pile'; R.spread = 0;
    var fig = R.el.querySelector('.pic'), W = fig.clientWidth, H = fig.clientHeight, cw = W < 500 ? 46 : 70, n = R.cards.length;
    var cx = W / 2 - cw / 2, cy = H * 0.7 - cw * 0.75;
    R.el.querySelector('.hint').textContent = 'Shuffling the deck…';
    function put(c, x, y, r, ms, ease) { c.el.style.transition = 'transform ' + ms + 'ms ' + (ease || 'cubic-bezier(.3,1,.4,1)') + ', opacity .3s'; c.el.style.opacity = 1; c.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + r.toFixed(1) + 'deg)'; }
    // gather into one pile
    R.cards.forEach(function (c, i) { put(c, cx + (i - n / 2) * 0.15, cy - i * 0.25, (i % 7 - 3) * 0.6, 450); c.el.style.zIndex = i; });
    // cut into two halves, riffle them back together, three times
    [600, 1350, 2100].forEach(function (t0, round) {
      setTimeout(function () { R.cards.forEach(function (c, i) { var left = i % 2 === 0; put(c, cx + (left ? -1 : 1) * (W * 0.2 + Math.random() * 10), cy - i * 0.25 - 10, left ? -10 : 10, 280); }); }, t0);
      setTimeout(function () { riffle(); R.cards.forEach(function (c, i) { setTimeout(function () { put(c, cx + (Math.random() - 0.5) * 6, cy - i * 0.25, (Math.random() - 0.5) * 8, 220, 'ease-in'); }, (i * 4) % 260); }); }, t0 + 330);
    });
    // and burst out into the wheel
    setTimeout(function () {
      whoosh();
      R.cards.forEach(function (c) { c.el.style.transition = 'opacity .3s'; });
      R.mode = 'ring'; R.vel = 0.09; R.rot = 0;
      R.el.querySelector('.hint').textContent = R.k === 1 ? 'Spin the wheel if you like, then tap one card.' : 'Spin the wheel if you like, then tap three cards.';
      R.busy = false; R.ready = true;
    }, 3000);
  }
  function pickCard(i) {
    var R = RIT; if (!R || !R.ready || R.picked.length >= R.k || R.flying) return;
    var c = R.cards[i]; if (c.gone) return;
    // the card the chart answer names for this question is the first one you turn, so the two never disagree
    if (R.lead && !R.picked.length) { for (var li = 0; li < R.order.length; li++) if (R.order[li].card.n === R.lead.card.n) { var sw = R.order[i]; R.order[i] = { card: R.order[li].card, reversed: R.lead.reversed }; R.order[li] = sw; break; } }
    var draw = R.order[i], slot = R.el.querySelectorAll('.slot')[R.picked.length], fig = R.el.querySelector('.pic');
    R.picked.push(draw); R.flying = true; if (R.picked.length === 1) setChips([], 'ritual3');
    var fr = fig.getBoundingClientRect(), cr = c.el.getBoundingClientRect(), sr = slot.getBoundingClientRect();
    var fly = document.createElement('div'); fly.className = 'fly';
    fly.innerHTML = '<div class="in"><div class="bk"></div><div class="fc"><img src="' + T.img(draw.card) + '" alt="" class="' + (draw.reversed ? 'rev' : '') + '"></div></div>';
    fly.style.cssText = 'left:' + (cr.left - fr.left) + 'px;top:' + (cr.top - fr.top) + 'px;width:' + cr.width + 'px;height:' + cr.height + 'px';
    fig.appendChild(fly); c.gone = true; c.el.classList.add('gone'); R.vel += 0.05;
    var bw = Math.min(fr.width * 0.46, (fr.height * 0.62) * 241 / 360), bh = bw * 360 / 241;
    var rv = R.el.querySelector('.reveal'), rb = rv.querySelector('b');
    function to(x, y, w, h) { fly.style.left = x + 'px'; fly.style.top = y + 'px'; fly.style.width = w + 'px'; fly.style.height = h + 'px'; }
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      // up to the middle, big
      fly.classList.add('lift'); to((fr.width - bw) / 2, (fr.height - bh) / 2 - fr.height * 0.04, bw, bh); fig.classList.add('dim');
      setTimeout(function () { fly.classList.add('open'); flipSnd(); chord(draw.reversed ? [220, 261.6, 329.6] : [261.6, 329.6, 392], 0.05, 1.6); rb.textContent = T.title(draw); rv.classList.add('on'); }, 650);
      // then down into its place
      setTimeout(function () { rv.classList.remove('on'); fig.classList.remove('dim'); fly.classList.remove('lift'); to(sr.left - fr.left, sr.top - fr.top, sr.width, sr.height); R.flying = false;
        var pk = R.el.querySelectorAll('.pk')[R.picked.length - 1]; if (pk) pk.querySelector('span').textContent = T.title(draw) + '.';
        if (R.picked.length === R.k) { R.ready = false; setTimeout(function () { chord([196, 293.7, 392, 493.9], 0.045, 2.4); finishRitual(); }, 1100); }
      }, 2300);
    }); });
  }
  function finishRitual() {
    var R = RIT; RIT = null; if (!R) return;
    keepDraw(R.topic, R.picked, R.q);
    chipMode = 'chat';
    R.el.remove();
    var sp = tarotCard(R.topic, null, R.picked, R.q); sp.classList.add('arrive'); stagger(sp);
    try { var c3 = JSON.parse(sp.dataset.ctx || '{}'); if (c3.q && !savedRead(R.topic, c3.q)) tarotRead(sp, R.topic, R.picked, c3.q, (sp.querySelector('.big') || {}).textContent || ''); } catch (e) {}
    var spText = sp.querySelector('.body').innerText.replace(/\n+/g, '. ').replace(/\.\./g, '.');
    var hb2 = hearButton(sp, spText); if (voiceTurn) { voiceTurn = false; setTimeout(function () { talk(spText, hb2); }, 800); }
    logMsg({ t: 'tarot', topic: R.topic, q: R.q || '', d: tk() });
    lastChipKey = ''; syncChips(); toBottom();
  }

  function peopleCard() {
    var ppl = P.people || [];
    if (!ppl.length) return kText('You haven’t told me about anyone yet. Tap “Add someone” and I’ll read them into your answers.', true, { kind: 'people' });
    var html = '<div class="card"><div class="ppl">' + ppl.map(function (p) { return '<div class="pp"><i>' + esc(first(p.name).charAt(0).toUpperCase()) + '</i><div><b>' + esc(p.name) + '</b><span>' + esc(p.role || 'in my life') + '</span></div></div>'; }).join('') + '</div></div>';
    return scene('palm', '<div class="big">Your people</div>' + html, { kind: 'people' });
  }

  // the months searched, each bar its real score for this question; the chosen one is black
  // the months ahead as labelled bars: the best one in gold, named above it
  function timeline(F) {
    var w = F.window; if (!w || !w.months || !w.months.length) return '';
    var ms = w.months, lo = Math.min.apply(null, ms.map(function (x) { return x.sc; })), hi = Math.max.apply(null, ms.map(function (x) { return x.sc; })), span = hi - lo || 1;
    return '<div class="tl" role="img" aria-label="Best month: ' + MONTHS[w.month] + ' ' + w.year + '">' + ms.map(function (x, i) { var hit = x.year === w.year && x.month === w.month;
      return '<div class="tm' + (hit ? ' hit' : '') + '" style="--i:' + i + '">' + (hit ? '<b>' + MONTHS[x.month].slice(0, 3) + '</b>' : '') + '<i style="height:' + (hit ? 100 : Math.min(88, Math.round(12 + (x.sc - lo) / span * 76))) + '%"></i><span>' + MONTHS[x.month].charAt(0) + '</span></div>'; }).join('') + '</div>';
  }
  var TOPIC_WORD = { love: 'love', marriage: 'marriage', breakup: 'endings', friends: 'friendship', children: 'children', family: 'family', home: 'home', conflict: 'conflict', job: 'work', career: 'career', money: 'money', move: 'moves', luck: 'luck', health: 'health', study: 'study', create: 'creative work', self: 'who you are', life: 'growth', today: 'today' };
  function firstSentence(t) { t = String(t || '').trim(); var m = t.match(/^.*?[.!?](\s|$)/); t = (m ? m[0] : t).trim(); var c = t.indexOf(';'); return c > 20 ? t.slice(0, c) + '.' : t; }

  // an answer reads in beats: why this picture (light), the prediction (bold), up to three reasons (light), one thing to do
  // sideways pages inside a reel: the bars follow the swipe, a tap on the right half goes forward, and the first time it shows it nudges once
  function pager(d) {
    var pg = d.querySelector('.pages'), bars = d.querySelectorAll('.bars i'); if (!pg || bars.length < 2) return;
    pg.addEventListener('scroll', function () { var k = Math.round(pg.scrollLeft / pg.clientWidth); [].forEach.call(bars, function (b, i) { b.classList.toggle('on', i <= k); }); d.classList.toggle('deep', k > 0); var at = pg.children[k] && pg.children[k].querySelector('.atlas'); if (at) at.classList.add('in'); }, { passive: true });
    if (!localStorage.getItem('kismat.swiped')) { setTimeout(function () { if (!pg.isConnected || pg.scrollLeft) return; pg.scrollTo({ left: 70, behavior: 'smooth' }); setTimeout(function () { pg.scrollTo({ left: 0, behavior: 'smooth' }); }, 650); }, 2600);
      pg.addEventListener('scroll', function once() { if (pg.scrollLeft > pg.clientWidth * 0.5) { localStorage.setItem('kismat.swiped', 1); pg.removeEventListener('scroll', once); } }, { passive: true }); }
  }
  // the chosen detail look (C): a page from a star atlas. A round plate of real sky, gold rings drawn over it,
  // and labelled points with leader lines; the rings draw themselves when you swipe to the page
  var MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // a detail page shows one real picture: the planet that rules the question, or your own constellation. Nothing drawn for decoration.
  function atlas(img, labels, extra) {
    return '<div class="atlas"><div class="at-disc" style="background-image:url(' + img + ')"></div>' + (extra ? '<svg class="at-svg" viewBox="0 0 100 100" aria-hidden="true">' + extra + '</svg>' : '') + '</div>';
  }
  function atlasStars(sign) {
    var c = window.KStars && sign && KStars.chart(sign); if (!c) return '';
    var P2 = function (p) { return [16 + p[0] * 0.68, 16 + p[1] * 0.68]; }, o = '';
    c.lines.forEach(function (l, i) { var a = P2(c.stars[l[0]]), b = P2(c.stars[l[1]]); o += '<line class="at-cl" style="--i:' + i + '" pathLength="1" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>'; });
    c.stars.forEach(function (p) { var a = P2(p); o += '<circle class="at-st" cx="' + a[0].toFixed(1) + '" cy="' + a[1].toFixed(1) + '" r="' + Math.max(0.9, 2.6 - p[2] * 0.45).toFixed(2) + '"/>'; });
    return o;
  }
  // the chosen answer look (B + C): a true sky, then the dates, then plain words. Nothing drawn for decoration.
  // the sky is drawn from data: a faint field, the real stars of the sign the planet is in, and the planet as one labelled point
  function hash32(t) { var h = 2166136261; t = String(t || ''); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function trueSky(planet, sign, seed) {
    var r = hash32(seed || 'kismat'), rnd = function () { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }, o = '';
    for (var i = 0; i < 240; i++) { var m = rnd(); o += '<circle cx="' + (rnd() * 66).toFixed(2) + '" cy="' + (rnd() * 100).toFixed(2) + '" r="' + (0.06 + m * m * 0.16).toFixed(2) + '" fill="#fff" opacity="' + (0.18 + m * 0.5).toFixed(2) + '"/>'; }
    var c = window.KStars && sign && KStars.chart(sign), px = 40, py = 66;
    if (c) {
      c.stars.forEach(function (p) { o += '<circle cx="' + (9 + p[0] * 0.46).toFixed(2) + '" cy="' + (48 + p[1] * 0.36).toFixed(2) + '" r="' + Math.max(0.2, 0.55 - p[2] * 0.08).toFixed(2) + '" fill="#f4f1ea" opacity=".9"/>'; });
      var mid = c.stars[Math.floor(c.stars.length / 2)]; px = Math.min(46, 9 + mid[0] * 0.46 + 3); py = 48 + mid[1] * 0.36 + 2.5;
    }
    if (planet && planet !== 'Sun') o += '<circle cx="' + px.toFixed(2) + '" cy="' + py.toFixed(2) + '" r=".75" fill="#ffe7b8"/><text x="' + (px + 2.4).toFixed(2) + '" y="' + (py + 1).toFixed(2) + '">' + esc(planet) + '</text>';
    return '<svg class="ts-svg" viewBox="0 0 66 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + o + '</svg>';
  }
  function dateRows(F) {
    var out = [], P0 = F.planet, D = function (d) { d = new Date(d); return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); };
    if (P0 && P0 !== 'Sun' && P0 !== 'Moon') {
      if (F.retro && F.retro.now) { out.push([0, 'Now', P0 + ' moving backwards']); if (F.retro.end) out.push([+new Date(F.retro.end), D(F.retro.end), P0 + ' moves forward again']); }
      else if (F.pSign) out.push([0, 'Now', P0 + ' in ' + F.pSign]);
      if (F.retro && !F.retro.now && F.retro.start) out.push([+new Date(F.retro.start), D(F.retro.start), P0 + ' starts moving backwards']);
      if (F.ingress && F.ingress.date) out.push([+new Date(F.ingress.date), D(F.ingress.date), P0 + ' moves into ' + F.ingress.sign]);
    }
    if (F.mercury && F.mercury.now && F.mercury.end) out.push([+new Date(F.mercury.end), D(F.mercury.end), 'Mercury moves forward again']);
    if (F.newMoon && F.newMoon.date) out.push([+new Date(F.newMoon.date), D(F.newMoon.date), 'New moon, for starting']);
    if (F.window && F.window.month != null && F.window.year) out.push([+new Date(F.window.year, F.window.month, 15), MONTHS[F.window.month].slice(0, 3) + ' ' + F.window.year, 'Your best month for this']);
    return out.sort(function (a, b) { return a[0] - b[0]; }).slice(0, 4).map(function (x) { return [x[1], x[2]]; });
  }
  function answerCard(res, text, src, fresh) {
    var F = res.facts, rq = res.q, whenish = rq.kind === 'when' && F.when;
    // a question that asks for a day, or what to avoid, has a plain answer of its own: the card never takes over its headline
    var plain = rq.kind === 'day' || /^Avoid /.test(res.head || '');
    var lord = /^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn)$/.test(F.planet || '') ? F.planet : '';
    // the card leads only when the question is about feelings or another person; how, should, gift and the rest keep their own answer
    var feelQ = /\b(think|thinks|feel|feels|love me|like me|want me|miss me|miss me|intentions?|honest|cheat\w*|lying|trust|still (into|thinking))\b/i.test(res.norm || '') || ((rq.named || []).length > 0 && !/^(how|should|when|day)$/.test(rq.kind));
    var big = whenish ? cap(F.when.replace(/^this month, /, '')) : feelQ && !plain && res.card && F.card && !res.tone ? firstSentence(T.meaning(F.card)) : res.head;
    var ym = !whenish && String(big).match(/(\d{4}) is an? \d+ year, (the year [^,.;]+)/); if (ym) big = ym[1] + ' is ' + ym[2] + '.';
    var kMove = '';
    if (src === 'k' && text) { var ks = String(text).split(/(?<=[.!?”"])\s+(?=[A-Z“"0-9])/), mi = -1; ks.forEach(function (x, i) { if (mi < 0 && /^Do this:/i.test(x)) mi = i; });
      if (mi > 0) { kMove = ks.slice(mi).join(' ').replace(/^Do this:\s*/i, ''); ks = ks.slice(0, mi); }
      if (!whenish && !plain && ks.length > 1) big = ks.shift(); text = ks.join(' '); }
    var rule = res.card && !plain && (!lord || (F.card && !res.tone && !whenish)) ? 'Your card: ' + res.card.name : lord ? lord + ' rules ' + (TOPIC_WORD[rq.topic] || 'this') : '';
    if (res.seen) rule = res.seen;
    var why = text ? [text] : (res.paras || [res.body]).map(firstSentence).filter(function (x) { return x && x.length > 8 && x !== big && !/\d+ year for you/.test(x) && !(/The day for it|Do it (today|tomorrow)/.test(res.move || '') && /^Circle /.test(x)) && !(res.card && x.indexOf(res.card.name.split(',')[0]) > -1); });
    // the reason that explains the headline comes first: the ruling planet, then the window, then the year; the planetary period last
    var rank = function (x) { return lord && x.indexOf(lord) >= 0 || /^(The planet|Venus|Jupiter|Saturn|Mars|Mercury|The Moon|The Sun)\b/.test(x) ? 0 : /window|opens/i.test(x) ? 1 : /period/.test(x) ? 3 : 2; };
    if (!text) why = why.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return rank(a[0]) - rank(b[0]) || a[1] - b[1]; }).map(function (a) { return a[0]; });
    why = why.slice(0, 2);
    // the headline is the card: the reason explains the card, the move is the card's own advice (never a chart line that says something else)
    var cardBig = feelQ && !whenish && !plain && res.card && F.card && !res.tone, cmove = '';
    if (cardBig) {
      var full = String(T.meaning(F.card)), restS = full.slice(full.indexOf(big.replace(/\.$/, '')) + big.replace(/\.$/, '').length).replace(/^[.;]\s*/, '').trim();
      var SW = { Cups: 'A Cups card, so this is about feelings', Wands: 'A Wands card, so this is about drive and work', Swords: 'A Swords card, so this is about words and choices', Pentacles: 'A Pentacles card, so this is about money and the body', Major: 'A major card, so this is bigger than one day' };
      if (/love|marriage|breakup|friends|family|conflict|children/.test(rq.topic) || F.person) SW = { Cups: 'A Cups card: the feelings are real', Wands: 'A Wands card: there is spark and want here', Swords: 'A Swords card: thoughts and doubts are in the way', Pentacles: 'A Pentacles card: it shows in what they do, slowly, more than in words', Major: 'A major card: this matters more than it looks' };
      why = [(SW[F.card.card.suit] || 'Your card') + (F.card.reversed ? '. Reversed: it is there, but blocked.' : '.')];
      var ln = T.lean(F.card); cmove = restS || (ln > 0 ? 'Say yes to it' : ln < 0 ? 'Not now. Ask again in a week' : 'Give it a week before you decide');
    }
    // question and answer in one picture: a block in the topic's colour with what you asked, the answer, and how often you have asked
    var area = TOPIC_AREA[rq.topic] || 'self', col = AREA_COL[area] || 'sky';
    var meEl = thread.lastElementChild; while (meEl && !meEl.classList.contains('me')) meEl = meEl.previousElementSibling;
    var qText = meEl ? meEl.textContent : '';
    if (meEl && !meEl.classList.contains('folded') && !document.documentElement.classList.contains('night')) meEl.classList.add('folded');
    if (fresh && res.memo == null) {
      var prior = LOG.filter(function (m) { return m.t === 'me' && m.s && m.s.charAt(0) !== '@' && m.s !== qText && TOPIC_AREA[O.topicOf(m.s, P.people)] === area; }).length;
      var pn = F.person && new RegExp('\\b' + first(F.person.name) + '\\b', 'i').test(qText) ? first(F.person.name) : '', pc = pn ? LOG.filter(function (m) { return m.t === 'me' && m.s && m.s !== qText && new RegExp('\\b' + pn + '\\b', 'i').test(m.s); }).length : 0;
      var ORD = function (n) { return n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'); };
      // kismat remembers: the last thing you asked in this area, and how often it comes back
      var same = LOG.filter(function (m) { return m.t === 'me' && m.s && m.s.charAt(0) !== '@' && m.s.length > 6 && m.s !== qText && (pn ? new RegExp('\\b' + pn + '\\b', 'i').test(m.s) : TOPIC_AREA[O.topicOf(m.s, P.people)] === area); }), last = same[same.length - 1];
      var ago = function (t) { if (!t) return ''; var d = Math.round((Date.now() - t) / 864e5); return d < 1 ? ' earlier today' : d === 1 ? ' yesterday' : d < 14 ? ' ' + d + ' days ago' : d < 60 ? ' ' + Math.round(d / 7) + ' weeks ago' : ' ' + Math.round(d / 30) + ' months ago'; };
      var subj = pn || (rq.topic === 'today' || rq.scope === 'day' ? 'your days' : (AREA_NAME[area] || 'this').toLowerCase());
      var qq = last ? last.s.replace(/\s+/g, ' ').trim() : ''; if (qq.length > 44) qq = qq.slice(0, 42).replace(/\s+\S*$/, '') + '…';
      res.memo = !last ? '' : same.length >= 3 ? 'You keep coming back to ' + subj + ': ' + ORD(same.length + 1) + ' time. ' + (last.at ? cap(ago(last.at).trim()) : 'Last time') + ' you asked “' + qq + '”' :
        'You asked “' + qq + '”' + (ago(last.at) || ' before') + '.';
      void prior; void pc;
    }
    // the move: your own goal in this area comes before a stock move (a drawn card keeps its own advice)
    var goalMv = '';
    if (!cmove && !text) { var gl = (P.goals || []).filter(function (g) { return !g.archived && (AREA_TOPICS[area] || []).indexOf(g.topic) >= 0; })[0];
      if (gl) goalMv = goalStep(gl).replace(/\.$/, '') + '. Step ' + (gl.step + 1) + ' of your goal.'; }
    var mvText = cmove || goalMv || res.move;
    var pic = res.card && /^Your card/.test(rule) ? res.card.img : lord ? 'art/sky/' + lord.toLowerCase() + '.jpg?a=2' : res.card ? res.card.img : whenish ? 'hourglass' : (TOPIC_PIC[rq.topic] || 'trails');
    // a reel: the plate fills the frame, darkened at the foot, and the question, answer and move sit over it
    // a reel you can also swipe sideways: the answer first, then why, then when, then the card; bars at the top show how many
    var pill = function (t) { return '<p class="qa-q"><i></i>' + esc(t) + '</p>'; };
    var pages = [];
    var bigHtml = '<div class="big' + (big.length > 40 ? ' long' : '') + (big.length > 85 ? ' long2' : '') + (big.length > 150 ? ' long3' : '') + '">' + esc(big) + '</div>';
    var moveHtml = !text && mvText ? '<div class="move"><b>' + esc(cap(mvText.replace(/\.$/, ''))) + '.</b></div>' : '';
    var aiHtml = src === 'ai' ? '<p class="mute">Worded by your Claude, from your chart.</p>' : '';
    var html, night = document.documentElement.classList.contains('night');
    if (night) {
      var tl = (text ? [text] : (res.paras || [])).filter(function (x) { return x && x.length > 8 && x !== res.seen && firstSentence(x) !== big && !/^The day for it|^Do it (today|tomorrow)/.test(x); })
        .map(function (x) { return res.sky ? x.replace(res.sky, '').replace(/\s{2,}/g, ' ').trim() : x; }).filter(function (x) { return x.length > 8; });
      if (cardBig) tl = why.concat(tl);
      // bite-sized: one short line per point, each under its own small label
      var bite = function (x, max) { x = firstSentence(String(x || '')).trim(); max = max || 110; if (x.length <= max) return x;
        var cut = Math.max(x.lastIndexOf('; ', max), x.lastIndexOf(', ', max), x.lastIndexOf(': ', max)); if (cut < 40) cut = x.lastIndexOf(' ', max); return x.slice(0, cut).replace(/[,;:]$/, '') + '.'; };
      var bites = text ? String(text).split(/(?<=[.!?”])\s+(?=[A-Z“])/).slice(0, 3).map(function (x) { return ['', bite(x, src === 'k' ? 190 : 110)]; })
        : [].concat(res.sky ? [['In the sky', bite(res.sky)]] : [], res.seen ? [['About you', bite(res.seen)]] : [], tl.slice(0, 1).map(function (x) { return ['Why', bite(x)]; }));
      if (!text && mvText) bites.push(['Your move', cap(bite(mvText).replace(/\.$/, '')) + '.']);
      if (kMove) bites.push(['Your move', cap(kMove.replace(/\.$/, '')) + '.']);
      var rows = dateRows(F), skyName = F.planet === 'Moon' ? 'Moon' : F.planet, skySign = F.planet === 'Moon' ? F.moon : F.pSign;
      // a chat reply: the answer as kismat's own line, then one small card with the why, the move, and the rest folded away
      var strongD = function (t) { return esc(t).replace(/\b(\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)(?: \d{4})?|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})\b/g, '<strong>$1</strong>'); };
      var mvB = bites.filter(function (x) { return x[0] === 'Your move'; })[0], restB = bites.filter(function (x) { return x[0] !== 'Your move'; });
      var leadB = restB.filter(function (x) { return !x[0] || x[0] === 'Why'; })[0] || restB[0]; restB = restB.filter(function (x) { return x !== leadB; });
      var fold = function (cls, title, hint, inner) { return '<details class="tx ' + cls + '"><summary>' + title + (hint ? '<span>' + esc(hint) + '</span>' : '') + '</summary>' + inner + '</details>'; };
      // at a glance: when, and what each reader found, as tiles; tap one for the full reasoning. Nothing important hides behind a tap.
      var rds = readers(res), bestRow = rows.filter(function (x) { return /best/i.test(x[1]); })[0] || (whenish ? rows[1] || rows[0] : null);
      var tiles = [].concat(bestRow ? [{ k: 'when', tag: /best/i.test(bestRow[1]) ? 'Best time' : 'Next date', num: bestRow[0], big: bestRow[1], wide: 1,
        more: '<dl class="ts-dates">' + rows.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' }] : [],
        rds.filter(function (r) { return r.tile; }).map(function (r) { return { k: r.name.toLowerCase(), tag: r.tile.tag, big: r.tile.big, sub: r.tile.sub, img: r.tile.img, round: r.tile.round, rev: r.tile.rev, num: r.tile.num,
          more: '<p class="gm-who"><b>' + esc(r.name) + '</b>, ' + esc(r.role.toLowerCase()) + '</p>' + r.more.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') }; }));
      var names = rds.map(function (r) { return r.name; }).join(', ').replace(/, ([^,]+)$/, ' and $1');
      // a bento of smoked cards: the summary beside a picture well holding the best time, the move, then the readers as rows (who, the real picture or number, what they found)
      var whenT = tiles.filter(function (t) { return t.k === 'when'; })[0], rdT = tiles.filter(function (t) { return t.k !== 'when'; });
      var rPic = function (t) { return t.img ? '<img class="' + (t.round ? 'rd' : 'cd') + (t.rev ? ' rev' : '') + '" src="' + t.img + '" alt="" loading="lazy">' : '<i class="rr-n">' + esc(t.num || '') + '</i>'; };
      var rMore = function (t) { return '<div class="gt-more" data-k="' + t.k + '" hidden>' + t.more + '</div>'; };
      // one treatment: the answer's planet as a large real photo off the right edge beside the headline, then a single black glass panel with a thin edge of light. Inside it: what the sky says in one smooth line, the facts in a row, your move.
      var noorT = rdT.filter(function (t) { return t.k === 'noor'; })[0], colT = rdT.filter(function (t) { return t.k !== 'noor'; });
      var pImg = noorT && noorT.img ? noorT.img : 'art/planets/moon.jpg', pCap = noorT ? noorT.big + (noorT.sub ? ', ' + noorT.sub.charAt(0).toLowerCase() + noorT.sub.slice(1) : '') : '';
      var cols = [].concat(whenT ? [{ k: 'when', v: whenT.num, s: /best/i.test(whenT.big) ? 'best month' : whenT.big }] : [],
        colT.map(function (t) { return t.k === 'ankit' ? { k: t.k, v: String(t.num), s: lowerFirst(t.big) } : t.k === 'vidya' ? { k: t.k, v: 'Moon', img: t.img, s: lowerFirst(t.big) } : { k: t.k, v: t.big, s: t.sub ? lowerFirst(t.sub) : 'your card' }; }));
      html = '<div class="hx"><h2 class="ts-say' + (big.length > 95 ? ' l3' : '') + '">' + strongD(big) + '</h2><span class="hx-p"><img src="' + pImg + '" alt="" loading="lazy"></span>' + (pCap ? '<p class="hx-c">' + esc(pCap) + '</p>' : '') + '</div>' +
        '<div class="ts-card hp">' +
        (leadB ? (noorT ? '<button type="button" class="gt hp-t" data-k="noor" aria-expanded="false"><b>' + esc(noorT.big) + '</b><span>' + strongD(leadB[1]) + '</span></button>' + rMore(noorT)
          : '<div class="hp-t"><b>Why</b><span>' + strongD(leadB[1]) + '</span></div>') : '') +
        (cols.length ? '<div class="hp-cols n' + cols.length + '">' + cols.map(function (c) { return '<button type="button" class="gt hp-c" data-k="' + c.k + '" aria-expanded="false"><b>' + esc(c.v) + (c.img ? '<img src="' + c.img + '" alt="" loading="lazy">' : '') + '</b><em>' + esc(c.s) + '</em></button>'; }).join('') + '</div>' +
          (whenT ? rMore(whenT) : '') + colT.map(rMore).join('') : '') +
        (mvB ? '<p class="hp-mv"><b>Your move</b>' + esc(mvB[1]) + '</p>' : '') + '</div><div class="ts-card hp-why">' +
        fold('tx-why', 'Why', '', '<div class="ts-body">' + (restB.length ? '<ul class="ts-bites">' + restB.map(function (x) { return '<li>' + (x[0] ? '<b>' + x[0] + '</b>' : '') + strongD(x[1]) + '</li>'; }).join('') + '</ul>' : '') +
          (res.memo ? '<p class="ts-memo">' + esc(bite(res.memo, 80)) + '</p>' : '') + (src === 'ai' ? '<p class="ts-memo">Worded by your Claude, from your chart.</p>' : '') + '</div>') + '</div>';
    } else {
    var split = false;
    var split = document.documentElement.classList.contains('night');   // at night the answer is always a story of pages; star writing only changes how the headline is drawn
    if (split) {
      // the answer alone, written in the stars; everything else waits on the pages after it
      pages.push('<div class="qa qa-stars" style="--c:var(--' + col + ')">' + (qText ? pill(qText) : '') + bigHtml + '</div><p class="swipe-hint">Swipe for why</p>');
      var w1 = FLY[rq.topic] || 'sun', pl = F.planet || cap(w1), skyLabs = [{ a: -150, t: pl }];
      if (F.pSign) skyLabs.push({ a: 25, t: 'in ' + F.pSign });
      if (F.ingress && F.ingress.date) { var ig = new Date(F.ingress.date); skyLabs.push({ a: 140, t: ig.getDate() + ' ' + MON3[ig.getMonth()] + ': ' + F.ingress.sign }); }
      if (res.sky || rule) pages.push('<div class="pg-at">' + atlas('art/planets/' + w1 + '.jpg', skyLabs) + '<h3 class="at-h">The sky behind it</h3>' + (res.sky ? '<p class="sky-line">' + esc(res.sky) + '</p>' : '') + (rule ? '<p class="sky-rule">' + esc(rule) + '</p>' : '') + '</div>');
    } else {
      pages.push('<div class="qa" style="--c:var(--' + col + ')">' + (qText ? pill(qText) : '') + bigHtml +
        (rule ? '<p class="qa-rule">' + esc(rule) + '</p>' : '') + (res.memo ? '<p class="qa-memo">' + esc(res.memo) + '</p>' : '') + '</div>' + moveHtml + aiHtml);
    }
    var long = (text ? [text] : (res.paras || [])).filter(function (x) { return x && x.length > 8 && x !== res.seen && firstSentence(x) !== big && !/^The day for it|^Do it (today|tomorrow)/.test(x); });
    if (cardBig) long = why.concat(long); if (split && res.sky) long = long.map(function (x) { return x.replace(res.sky, '').replace(/\s{2,}/g, ' ').trim(); }).filter(function (x) { return x.length > 8; });
    var whyLabs = []; if (F.py) whyLabs.push({ a: -35, t: 'Your ' + F.py + ' year' }); if (F.pyNext && F.daysLeft != null && F.daysLeft < 60) whyLabs.push({ a: 155, t: 'Next: ' + F.pyNext }); if (F.phase) whyLabs.push({ a: 60, t: /moon/i.test(F.phase) ? cap(F.phase) : 'Moon ' + F.phase });
    if (long.length) pages.push(split ? '<div class="pg-at"><h3 class="at-h">Why</h3><div class="pg-why">' + long.slice(0, 2).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></div>'
      : pill('Why') + '<div class="pg-why">' + long.slice(0, 3).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>');
    if (whenish) pages.push(pill('When') + '<div class="big long">' + esc(big) + '</div>' + timeline(F));
    if (res.card && F.card) pages.push(pill('Your card: ' + res.card.name) + '<div class="pg-card"><img class="' + (res.card.reversed ? 'rev' : '') + '" src="' + res.card.img + '" alt="' + esc(res.card.name) + '">' +
      '<p>' + esc(firstSentence(T.meaning(F.card)) + (F.card.reversed ? ' Reversed: it is there, but blocked.' : '')) + '</p></div>');
    var sg = mySign();
    if (split && (moveHtml || res.memo)) pages.push('<div class="pg-at">' + atlas('art/lake/sky.webp', sg ? [{ a: -30, t: 'Your ' + sg }] : [], atlasStars(sg)) + '<h3 class="at-h">Your move</h3><div class="pg-move">' + moveHtml + (res.memo ? '<p class="qa-memo">' + esc(res.memo) + '</p>' : '') + aiHtml + '</div></div>');
    html = '<img class="qa-bg' + (res.card && res.card.reversed && pic === res.card.img ? ' rev' : '') + '" src="' + picSrc(pic) + '" alt="">' +
      (pages.length > 1 ? '<div class="bars">' + pages.map(function (_, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' : '') +
      '<div class="card"><div class="pages">' + pages.map(function (x, i) { return '<section class="pg" aria-label="' + (i + 1) + ' of ' + pages.length + '">' + x + '</section>'; }).join('') + '</div></div>';
    // a real photograph for the moment you asked about, full bleed behind the answer
    var PLATE = { love: 'love', marriage: 'love', breakup: 'love', friends: 'family', job: 'career', career: 'career', work: 'career', study: 'career', money: 'money', move: 'move', home: 'move', health: 'sleep', family: 'family', conflict: 'family', self: 'self', life: 'today' };
    var wld = FLY[rq.topic] || 'sun'; html = (document.documentElement.classList.contains('night') ? '<div class="qa-plate lake pl-' + wld + '" aria-hidden="true"><i class="lk-sky"></i><img class="lk-pl" src="art/planets/' + wld + '.jpg" alt="" decoding="async"><img class="lk-rf" src="art/planets/' + wld + '.jpg" alt="" decoding="async"><i class="lk-fg"></i><i class="lk-shim"></i></div>' : '<img class="qa-plate" src="art/plates/a-' + (PLATE[rq.topic] || (F.person ? 'love' : 'today')) + '.jpg" alt="" decoding="async">') + html;
    }
    var d = node('<div class="body">' + html + '</div>', 'scene qaS' + (night ? ' qaT' : '') + (fresh ? ' arrive' : ''), { kind: 'answer', q: res.asked || '', topic: rq.topic, qk: rq.kind, person: F.person ? first(F.person.name) : '', next: res.next || [] });
    d.style.setProperty('--qc', 'var(--' + col + ')');
    if (night) { var mr = [].concat(res.sky ? [['In the sky', res.sky]] : [], res.seen ? [['About you', res.seen]] : [], (text ? (res.paras || []).filter(function (x) { return x && x.length > 8 && x !== res.seen; }).slice(0, 2) : tl).map(function (x, i) { return [i ? 'Also' : 'Why', x]; }), mvText ? [['Your move', cap(mvText)]] : []);
      d.dataset.more = JSON.stringify({ q: qText || big, a: big, rows: mr.slice(0, 6) }); }
    // what the 3D world shows behind this answer: the topic's planet in a glass orb, or the card itself
    (function () { var src = picSrc(pic).replace(/\?.*$/, ''), m = /^art\/(sky|photos)\/(.+)\.jpg$/.exec(src);
      d.dataset.c = col; if (night) return; if (m) d.dataset.orb = 'art/orb/' + m[1] + '-' + m[2] + '.jpg'; else if (/^art\/cards\//.test(src)) d.dataset.card = src; })();
    pager(d);
    var say1 = spoken(res, text), hb = hearButton(d, say1);
    // it arrives sealed: tap the wax seal, it cracks, the flap lifts and the letter is yours
    function opened() { lastChipKey = ''; syncChips(); stagger(d); verdictSound(res.tone); var hb = d.querySelector('.qa .big'); if (hb) deblur(hb); }
    if (fresh && !voiceTurn && P.sealDay !== tk()) {   // the letter is for the first answer of the day; the rest simply arrive
      P.sealDay = tk(); persist();
      [].forEach.call(thread.querySelectorAll('.scene.sealed'), function (o) { if (o === d) return; var oe = o.querySelector('.env2'); o.classList.remove('sealed'); if (oe) oe.remove(); });
      var env = document.createElement('button'); env.type = 'button'; env.className = 'env2';
      var dust = ''; for (var k = 0; k < 16; k++) dust += '<i style="--x:' + (Math.random() * 70 - 35).toFixed(0) + '%;--d:' + (Math.random() * 0.5).toFixed(2) + 's;--s:' + (0.4 + Math.random() * 0.9).toFixed(2) + '"></i>';
      env.innerHTML = '<span class="stage"><span class="light"></span><img class="e-body" src="art/env/body.webp" alt=""><img class="e-flap" src="art/env/flap.webp" alt=""><img class="e-closed" src="art/env/closed.webp" alt="">' +
        '<img class="e-seal" src="art/env/seal.webp" alt=""><img class="e-crack" src="art/env/seal-crack.webp" alt=""><span class="dust">' + dust + '</span></span>' +
        '<em>' + (P.name ? 'For ' + esc(first(P.name)) + ' · ' : '') + 'tap the seal</em>';
      env.setAttribute('aria-label', 'Open your answer');
      d.appendChild(env); d.classList.add('sealed');
      env.addEventListener('click', function () { if (env.classList.contains('crack')) return; env.classList.add('crack'); buzz(14);
        setTimeout(function () { env.classList.add('open'); buzz(22); whoosh(); }, 320);
        setTimeout(function () { d.classList.remove('sealed'); opened(); }, 1050); setTimeout(function () { env.remove(); }, 1900); });
    } else if (fresh) opened();
    if (fresh && voiceTurn) { voiceTurn = false; setTimeout(function () { talk(say1, hb); }, 900); }
        return d;
  }

  /* ================= working it out, in front of you: the real sky in 3D and each step as it is computed ================= */
  function tick(i) { var ac = audio(); if (!ac) return; var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sine'; o.frequency.value = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5][i % 7];
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.4); }
  // kismat's readers: each one is one of the real readings behind an answer, with what it found and its full reasoning.
  // They are kismat's characters, not people; nothing here is invented beyond their names.
  function lowerFirst(x) { x = String(x || ''); return /^[A-Z]([a-z]|\s)/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x; }
  function readers(res) {
    var F = res.facts, V = F.V, tw = TOPIC_WORD[res.q.topic] || 'this', out = [], dm = function (d) { return d ? d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '') : ''; };
    var RELW = { trine: 'in harmony with', sextile: 'friendly to', conj: 'right on', square: 'rubbing against', opp: 'opposite' };
    if (V) out.push({ name: 'Vidya', role: 'Vedic astrologer', find: V.todayName + ', ' + V.taraName, sky: 'Moon', more: [
      'Your birth star is ' + V.birthName + '.',
      'The Moon is in the star ' + V.todayName + ' now. Counted from yours, that makes it ' + V.taraName + ': ' + V.taraIs + '.',
      V.dasha ? 'You are in your ' + V.dasha.lord + ' period, a time of ' + V.dasha.is + '. Inside it, ' + V.dasha.sub + ' is running' + (V.dasha.subEnd ? ' until ' + dm(V.dasha.subEnd) : '') + ': ' + V.dasha.subIs + '.' : ''] });
    if (F.pSign && F.planet !== 'Moon') out.push({ name: 'Noor', role: 'Western astrologer', find: F.planet + ' in ' + F.pSign, sky: F.planet, more: [
      F.planet + ' is the planet I read for ' + tw + '.',
      'It is in ' + F.pSign + ' now' + (RELW[F.rel] ? ', ' + RELW[F.rel] + ' your ' + F.sun + ' Sun.' : '. That is neutral to your ' + F.sun + ' Sun.'),
      F.retro && F.retro.now ? F.planet + ' is moving backwards' + (F.retro.end ? ' until ' + dm(F.retro.end) : '') + ', which slows things.' : F.retro && F.retro.start ? F.planet + ' turns backwards on ' + dm(F.retro.start) + '. Move before then.' : '',
      F.ingress ? 'It moves into ' + F.ingress.sign + ' on ' + dm(F.ingress.date) + (RELW[F.nextRel] ? ', ' + RELW[F.nextRel] + ' your Sun.' : '.') : '',
      F.when ? 'The best window I found for you: ' + F.when.replace(/\.$/, '') + '.' : ''] });
    out.push({ name: 'Ankit', role: 'Numerologist', find: F.focusYear + ' is ' + (/^[8]|^11/.test(String(F.fy)) ? 'an ' : 'a ') + F.fy + ' year for you', more: [
      F.lifePath ? 'Your life path number is ' + F.lifePath + '.' : '',
      'From your birth day and month, ' + F.focusYear + ' is ' + String(F.yearName || ('a ' + F.fy + ' year')).replace(/, $/, '') + (F.yearPhase ? ': ' + F.yearPhase : '') + '.',
      'This month is a ' + F.pm + ' month for you.',
      F.affYear > 0 ? 'That year number helps ' + tw + '.' : F.affYear < 0 ? 'That year number works against ' + tw + ', so it takes more effort.' : 'That year number is neutral for ' + tw + '.'] });
    if (F.card) out.push({ name: 'Tara', role: 'Tarot reader', find: T.title(F.card), more: [
      'I drew one card for your question: ' + T.title(F.card) + '.',
      String(T.meaning(F.card)).replace(/\.?$/, '.'),
      F.card.reversed ? 'It came out reversed, so what it shows is there but blocked.' : ''] });
    // what each one found, short enough to read at a glance on the answer card
    out.forEach(function (r) { r.more = r.more.filter(Boolean);
      if (r.name === 'Vidya') r.tile = { tag: 'Vidya · star today', big: cap(V.taraName), sub: 'Moon in ' + V.todayName, img: 'art/planets/moon.jpg', round: 1 };
      else if (r.name === 'Noor') r.tile = { tag: 'Noor · sky', big: F.planet + ' in ' + F.pSign, sub: RELW[F.rel] ? cap(RELW[F.rel]) + ' your Sun' : 'Neutral to your Sun', img: /^(Sun|Mercury|Venus|Mars|Jupiter|Saturn)$/.test(F.planet) ? 'art/planets/' + F.planet.toLowerCase() + '.jpg' : '', round: 1 };
      else if (r.name === 'Ankit') r.tile = { tag: 'Ankit · ' + F.focusYear, num: F.fy, big: cap(String(F.yearName || '').split(', ')[1] || 'A ' + F.fy + ' year'), sub: 'Month ' + F.pm + ' now' };
      else if (r.name === 'Tara') r.tile = { tag: 'Tara · card', big: T.title(F.card), sub: F.card.reversed ? 'Reversed' : '', img: res.card && res.card.img || '', rev: F.card.reversed };
    });
    return out;
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.gt'); if (!b) return; var card = b.closest('.ts-card'); if (!card) return;
    var was = b.classList.contains('on'); [].forEach.call(card.querySelectorAll('.gt'), function (x) { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false'); });
    [].forEach.call(card.querySelectorAll('.gt-more'), function (x) { x.hidden = true; });
    if (was) return; b.classList.add('on'); b.setAttribute('aria-expanded', 'true'); var m = card.querySelector('.gt-more[data-k="' + b.dataset.k + '"]'); if (m) { m.hidden = false;
      var dockTop = (document.querySelector('.dock') || { getBoundingClientRect: function () { return { top: innerHeight }; } }).getBoundingClientRect().top, over = m.getBoundingClientRect().bottom - dockTop + 12;
      if (over > 0) { PIN = false; scrollBy({ top: Math.min(over, b.getBoundingClientRect().top - 90), behavior: 'smooth' }); } } });
  function readersHtml(res) {
    var rs = readers(res); if (!rs.length) return '';
    return '<div class="ts-readers"><p class="tr-h">Who I asked</p>' + rs.map(function (r) {
      return '<details class="tr"><summary><span class="tr-who"><b>' + esc(r.name) + '</b> ' + esc(r.role) + '</span><span class="tr-find">' + esc(r.find) + '</span></summary>' + r.more.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</details>'; }).join('') +
      '<p class="tr-foot">' + esc(rs.map(function (r) { return r.name; }).join(', ').replace(/, ([^,]+)$/, ' and $1')) + ' are kismat’s own readers, one for each way of reading you. The answer above is kismat putting them together in plain words.</p></div>';
  }
  function stepsFor(res, ai) {
    var rs = readers(res).map(function (r) { return ['Asking ' + r.name + ', ' + r.role.toLowerCase(), r.find, r.sky]; });
    if (rs.length) return rs.concat([[ai ? 'Your Claude is putting it together' : 'Putting it together for you', '']]);
    var F = res.facts, V = F.V, out = [];
    if (F.pSign && F.planet !== 'Moon') out.push(['Finding ' + F.planet, 'in ' + F.pSign + ' tonight', F.planet]);
    if (V) out.push(['Your birth star', V.birthName]);
    if (V) out.push(['Tonight’s Moon', V.todayName + ', ' + V.taraName, 'Moon']);
    out.push(['Your ' + F.focusYear, 'a ' + F.fy + ' year']);
    if (F.window) out.push(['Searching ' + (F.window.months ? F.window.months.length : 15) + ' months', F.when]);
    if (F.V && F.V.dasha) out.push(['Your planetary period', F.V.dasha.lord + ', then ' + F.V.dasha.sub]);
    if (F.card) out.push(['Drawing a card', window.PXTarot.title(F.card)]);
    out.push([ai ? 'Your Claude is wording it' : 'Writing it down', '']);
    return out;
  }
  function consult(res, ai, quick) {
    var d = node('<figure class="pic plates"><img class="on" src="art/sky/sky.jpg?a=2" alt=""></figure><div class="body"><div class="card"><div class="big">Asking my readers</div><div class="steps"></div></div></div>', 'scene consult', null);
    var steps = stepsFor(res, ai), box = d.querySelector('.steps'), gap = quick ? 260 : 520, fig = d.querySelector('.pic');
    // every line is laid out from the start, so nothing moves or slides in as they appear, and the whole scene fits between the bar and the input
    box.innerHTML = steps.map(function (st) { return '<p><b>' + esc(st[0]) + '</b>' + (st[1] ? ' <span>' + esc(st[1]) + '</span>' : '') + '</p>'; }).join('');
    var lines = box.querySelectorAll('p');
    toBottom();
    // the sky first, then the one planet that rules the question comes in and stays
    var lord = res.facts.planet && /^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn)$/.test(res.facts.planet) ? res.facts.planet : 'Moon', pre = new Image(); pre.src = 'art/sky/' + lord.toLowerCase() + '.jpg?a=2';
    var sky = { focus: function (name) { if (name !== lord) return; var src = 'art/sky/' + String(name).toLowerCase() + '.jpg?a=2', cur = fig.querySelector('img.on');
      if (cur && cur.getAttribute('src') === src) return; var im = new Image(); im.alt = ''; im.src = src;
      im.onload = function () { fig.appendChild(im); requestAnimationFrame(function () { requestAnimationFrame(function () { im.classList.add('on'); if (cur) setTimeout(function () { cur.remove(); }, 1100); }); }); }; } };
    var dead = false;
    var doneP = new Promise(function (ok) {
      steps.forEach(function (st, i) {
        setTimeout(function () {
          if (dead) return;
          var prev = box.querySelector('p.now'); if (prev) prev.classList.remove('now');
          var p = lines[i]; p.classList.add('now'); p.classList.add('on'); tick(i);
          if (st[2] && sky) sky.focus(st[2]);
          if (i === steps.length - 1) setTimeout(ok, gap);
        }, 500 + i * gap);
      });
    });
    return { done: doneP, remove: function () { dead = true; d.remove(); } };
  }
  function verdictSound(tone) {
    if (tone === 'yes') chord([261.63, 329.63, 392, 523.25], 0.045, 2.2);
    else if (tone === 'no') chord([220, 261.63, 329.63, 440], 0.04, 2.2);
    else chord([261.63, 349.23, 392, 523.25], 0.04, 2.2);
  }

  /* ================= your Claude (optional): words the computed answer, never changes it ================= */
  var PL_KEY = 'phoneline:https://phoneline.dev:line', plLine = null;
  function sbReady() {
    if (!(window.claude && window.claude.isRelay)) return Promise.resolve(false);
    return window.claude.request({ method: 'claude_permissions', params: {} }).then(function (p) { return !!(p && p.models && p.models.length); }, function () { return false; });
  }
  function plHas() { try { return !!localStorage.getItem(PL_KEY); } catch (e) { return false; } }
  function plKit() {
    if (window.PhoneLine) return Promise.resolve(window.PhoneLine);
    return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = 'https://phoneline.dev/kit.js'; s.onload = function () { window.PhoneLine ? ok(window.PhoneLine) : bad(new Error('kit')); }; s.onerror = function () { bad(new Error('kit')); }; document.head.appendChild(s); });
  }
  function plGet() { return plKit().then(function (K) { if (!plLine) plLine = new K({ name: 'kismat', app: 'prophexy' }); return plLine; }); }
  function systemFor() {
    var C = chart();
    return 'You are kismat, a warm, plain-spoken oracle. You are talking with ' + first(P.name) + ', born ' + P.dob + (P.tob ? ' at ' + P.tob : '') + (P.place ? ' in ' + P.place : '') +
      '. Sun ' + C.sun + ', life path ' + C.lifePath + ', Chinese ' + C.animal + '.' + (P.people && P.people.length ? ' Their people: ' + P.people.map(function (p) { return p.name + ' (' + (p.role || '') + ')'; }).join(', ') + '. Use they/them for anyone unless told otherwise.' : '') +
      (function () { try { var Pd = dayPrediction(); return ' Today you already gave them this prediction: "' + Pd.text + '" (' + Pd.why + '). If their question touches it, answer in a way that agrees with it and say how it connects.'; } catch (e) { return ''; } })() +
      ' Never change a computed verdict, window or move you are given; only word it.';
  }
  function aiWord(res) {
    var prompt = O.brief(res), sys = systemFor(), timeout = new Promise(function (r) { setTimeout(function () { r(null); }, 45000); });
    var job = sbReady().then(function (sb) {
      if (sb) return window.claude.request({ method: 'claude_complete', params: { model: 'claude-sonnet-5', maxTokens: 300, max_tokens: 300, messages: [{ role: 'user', content: sys + '\n\n' + prompt }] } })
        .then(function (o) { return o && (o.text || (o.content && o.content.map && o.content.map(function (b) { return b.text || ''; }).join(''))) || null; });
      if (plHas()) return plGet().then(function (l) { return l.connect().then(function () { return l.run({ app: 'prophexy', system: sys, prompt: prompt, timeoutMs: 40000 }); }); }).then(function (r) { return r && r.text; });
      return null;
    }).catch(function () { return null; });
    return Promise.race([job, timeout]).then(function (t) { t = t && String(t).trim(); return t && t.length > 20 ? t : null; });
  }
  // the hosted model: it starts from the closest written answer for this question and this chart and words it for the person
  function kOK(res) { var rq = res.q; return navigator.onLine !== false && !!window.fetch && rq.topic !== 'today' && rq.scope !== 'day' && rq.kind !== 'day' && !/^Avoid /.test(res.head || ''); }
  var lastAns = null;   // the newest answer shown: a question asked right under it is a follow-up and goes to the model with it
  function kBody(res) { var b = O.hosted(res, res.asked), lc = null; try { lc = lastCtx(); } catch (e) {}
    if (lastAns && lc && lc.kind === 'answer' && lastAns.q !== b.q) b.prev = { q: lastAns.q, a: lastAns.a }; return b; }
  function kWord(res) {
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 18000);
    return fetch(API + '/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(kBody(res)), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { clearTimeout(to); var t = j && j.text && String(j.text).trim(); return t && t.length > 30 ? (j.by === 'none' ? { none: t } : t) : null; }).catch(function () { clearTimeout(to); return null; });
  }
  function engine() { try { return localStorage.getItem('kismat.engine') || (plHas() ? 'claude' : 'light'); } catch (e) { return 'light'; } }
  function aiAvailable() { if (engine() !== 'claude') return Promise.resolve(false); return sbReady().then(function (sb) { return sb || plHas(); }); }

  /* ================= suggestions that follow the conversation ================= */
  var TOPICQ = {
    love: [['When will it happen?', 'When will I find love?'], ['What’s in the way?', 'What is blocking love for me?'], ['Will it last?', 'Will my next relationship last?']],
    marriage: [['Who will it be?', 'Who will I marry?'], ['What’s in the way?', 'What is delaying my marriage?'], ['Will we be happy?', 'Will my marriage be happy?']],
    breakup: [['Will they come back?', 'Will my ex come back?'], ['When does it stop hurting?', 'When will I move on?'], ['Should I reach out?', 'Should I contact my ex?']],
    job: [['When does it change?', 'When will I get a new job?'], ['Ask for a raise?', 'Should I ask for a raise?'], ['Is this the right job?', 'Is my current job right for me?']],
    career: [['When does it take off?', 'When will my career take off?'], ['Is this my path?', 'Is my current work my real path?'], ['Should I start my own?', 'Should I start my own business?']],
    money: [['When does money come?', 'When will money come in?'], ['Should I invest now?', 'Should I invest this year?'], ['What drains my money?', 'Why does money leave me?']],
    move: [['When should I move?', 'When should I move?'], ['Will I like it there?', 'Will I be happy after the move?']],
    health: [['What should I watch?', 'What should I watch with my health?'], ['When do I feel better?', 'When will my health improve?']],
    family: [['How do I fix it?', 'How do I fix things with my family?'], ['When does it ease?', 'When will things ease with my family?']],
    study: [['When are results good?', 'When will I get good results?'], ['Which path?', 'Which field should I study?']],
    life: [['What’s my year about?', 'What is this year about for me?'], ['When is my big year?', 'When is my next big year?']]
  };
  var DEFAULTS = [['What’s today like?', '@today', 1], ['Right now', '@now'], ['My week', '@week'], ['Who I am', '@you'], ['Set a goal', '@goal'], ['Journal', '@journal'], ['Meditate', '@meditate'], ['My people', '@people'], ['Vision board', '@vision'], ['When will I find love?', 'When will I find love?'], ['Draw a card', '@tarot'], ['Which day is lucky for me?', 'Which day this month is best for me?'], ['Should I change jobs?', 'Should I change jobs?'], ['When will money come?', 'When will money come in?'], ['Will this year be good?', 'Will this year be good for me?'], ['Look back at my years', '@past'], ['My numbers', '@numbers']];
  function home() { return TABS ? predLeft() : DEFAULTS; }
  var BACK = ['Back to today', '@backtoday'];
  // every row of suggestions belongs to the card above it: one or two ways deeper, one sideways, one way back
  function chipsFor(ctx) {
    var out;
    if (!ctx) return home();
    if (ctx.kind === 'pred') out = predLeft();
    else if (ctx.kind === 'sealed') out = [['Open my answer', '@open']];
    else if (ctx.kind === 'ask1' || ctx.kind === 'journal') out = [['Not now', '@cancel']];
    else if (ctx.kind === 'pq') out = [['Tell you about someone', '@addperson'], ['Not now', '@nopeople']];
    else if (ctx.kind === 'past') out = [['Show me today', '@skippast']];
    else if (ctx.kind === 'check') out = [['Spot on', '@rec:2'], ['Partly', '@rec:1'], ['Not really', '@rec:0']];
    else if (ctx.kind === 'week' && ctx.ahead) out = [['My week', '@week'], ['My month', 'How will this month go for me?'], BACK];
    else if (ctx.kind === 'week') out = [['Tomorrow?', '@tomorrow'], ['My month', 'How will this month go for me?'], ['My year', 'Will this year be good for me?'], BACK];
    else if (ctx.kind === 'today') out = [['My week', '@week'], ['Tomorrow?', '@tomorrow'], BACK];
    else if (ctx.kind === 'cardq') out = [['About today', '@tarot'], ['My love life', '@spread:love'], ['My work', '@spread:career'], ['My money', '@spread:money'], ['Not now', '@cancel']];
    else if (ctx.kind === 'tarot' && ctx.topic) { var nq = O.normalise(ctx.q || ''), had = LOG.some(function (m) { return m.t === 'ans' && O.normalise(m.q || '') === nq; });
      out = (had || !ctx.q ? [] : [['Read my chart on this', ctx.q]]).concat([['When will it change?', TOPICQ[ctx.topic] ? TOPICQ[ctx.topic][0][1] : 'When will things change for me?'], ['Ask the cards something else', '@cardq'], BACK]); }
    else if (ctx.kind === 'tarot') out = [['Ask the cards a question', '@cardq'], ['Tell me more about today', '@pmore'], BACK];
    else if (ctx.kind === 'numbers') out = [['What’s my year about?', 'What is this year about for me?'], ['When is my big year?', 'When is my next big money year?'], ['Who am I, really?', 'Who am I at my core?'], BACK];
    else if (ctx.kind === 'goal') out = [['I did this step', '@gdone:' + ctx.gid], ['All my goals', '@goals'], ['Vision board', '@vision'], BACK];
    else if (ctx.kind === 'goals') out = [['Set a goal', '@goal'], ['Vision board', '@vision'], BACK];
    else if (ctx.kind === 'jsaved' || ctx.kind === 'journals') out = [['Read my journal', '@journals'], ['Wind down: meditate', '@meditate'], BACK].filter(function (c) { return !(ctx.kind === 'journals' && c[1] === '@journals'); });
    else if (ctx.kind === 'med') out = [['Write in my journal', '@journal'], BACK];
    else if (ctx.kind === 'vision') out = [['Add a wish', '@visionadd'], ['Turn one into a goal', '@goal'], ['All my goals', '@goals'], BACK];
    else if (ctx.kind === 'pair') out = [['What does ' + ctx.person + ' feel?', 'What does ' + ctx.person + ' feel about me?'], ['Best day to talk to ' + ctx.person + '?', 'Which day is best to talk to ' + ctx.person + '?'], ['Ask the cards about ' + ctx.person, '@spreadq:What is going on between me and ' + ctx.person + '?'], BACK];
    else if (ctx.kind === 'people') out = [['Add someone', '@addperson']].concat((P.people || []).slice(0, 3).map(function (p, i) { return ['You and ' + first(p.name), '@pair:' + i]; })).concat([BACK]);
    else if (ctx.kind === 'answer') {
      out = (ctx.next || []).filter(function (c) { return !(c[1] === '@tob' && P.tob); })
        .concat((TOPICQ[ctx.topic] || TOPICQ.life).filter(function (c) { return !(ctx.qk === 'when' && /^When/.test(c[1])) && !(ctx.qk === 'day' && /^Which day/.test(c[1])); })).slice(0, 3);
      if (!out.length && ctx.person) out.unshift(['What about ' + ctx.person + '?', 'What should I know about ' + ctx.person + ' right now?']);
      if (!ctx.more) out.unshift(['Tell me more', '@amore']);
      if (ctx.q && !savedDraw(topicKey(ctx.q) || 'life', null, ctx.q)) out.push(['Ask the cards', '@spreadq:' + ctx.q]);
      out.push(BACK);
    }
    else return home();
    return out.map(function (c, i) { return i === 0 ? [c[0], c[1], 1] : [c[0], c[1]]; });
  }
  function lastCtx() { var els = thread.querySelectorAll('.msg[data-ctx]'), e = els[els.length - 1]; if (!e) return null; if (e.classList.contains('sealed')) return { kind: 'sealed' }; try { return JSON.parse(e.dataset.ctx); } catch (x) { return null; } }
  function resync(ctx) { chipMode = 'chat'; lastChipKey = ''; setChips(chipsFor(ctx || lastCtx())); }
  var chipMode = 'chat', lastChipKey = '';
  function setChips(list, key) {
    key = key || JSON.stringify(list);
    if (key === lastChipKey) return; lastChipKey = key;
    chipsEl.innerHTML = '';
    list.forEach(function (c, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (c[2] ? ' prime' : ''); b.textContent = c[0];
      b.onclick = function () { onChip(c); }; chipsEl.appendChild(b);
    });
  }
  // the part of the thread you are looking at decides the suggestions: the last card whose top is above the middle
  // of the screen (or the newest one, at the bottom)
  var syncT = 0;
  function syncChips() {
    if (chipMode !== 'chat') return;
    var els = thread.querySelectorAll('.msg[data-ctx]'); if (!els.length) return;
    var mid = innerHeight * 0.55, best = null;
    var atEnd = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 60;
    if (atEnd || Date.now() - FOLLOW < 1600) best = els[els.length - 1];
    else for (var i = 0; i < els.length; i++) { if (els[i].getBoundingClientRect().top < mid) best = els[i]; else break; }
    if (!best) return setChips(home(), 'home');
    if (best.classList.contains('sealed')) return setChips([['Open my answer', '@open', 1]], 'sealed');
    try { setChips(chipsFor(JSON.parse(best.dataset.ctx))); } catch (x) { /* none */ }
  }
  addEventListener('scroll', function () { clearTimeout(syncT); syncT = setTimeout(syncChips, 90); }, { passive: true });
  function watch() { clearTimeout(syncT); syncT = setTimeout(syncChips, 400); }

  /* ================= talking ================= */
  var busy = false;
  function onChip(c) {
    var v = c[1];
    if (v === '@shuffle') return shuffle();
    if (v === '@open') { var sl = [].slice.call(thread.querySelectorAll('.scene.sealed .env2')).pop(); if (sl) { sl.click(); goTo(sl.closest('.msg')); } return; }
    if (chipMode === 'ritual') return;
    if (chipMode !== 'chat') return answerStep(c[1], c[0]);
    if (capture && v !== '@cancel') endCapture();
    if (v === '@focus') { say.focus(); return; }
    if (c[0] === 'Read my chart on this') return ask(v, v);
    ask(v, c[0]);
  }
  var queue = [];
  // each question is a trip: warp, then a flyby of the world that rules it
  var FLY = { love: 'venus', marriage: 'venus', breakup: 'venus', create: 'venus', children: 'jupiter', money: 'jupiter', luck: 'jupiter',
    family: 'moon', home: 'moon', move: 'moon', moon: 'moon', friends: 'mercury', study: 'mercury', numbers: 'mercury', conflict: 'mars', job: 'saturn', career: 'saturn', health: 'sun' };
  function worldFor(q) { var t = null; try { t = window.PXOracle && PXOracle.topicOf(q); } catch (e) {} var k = typeof t === 'string' ? t : t && t.k; return FLY[k] || 'sign'; }
  function mySign() { try { return P.dob && PXOracle.sunOf(P.dob); } catch (e) { return ''; } }
  // your own sign, from where its stars really are: each star a telescope starburst, the lines drawn in as you pass
  function constellation(name) {
    var c = window.KStars && KStars.chart(name); if (!c) return '';
    var L = c.lines.map(function (l, i) { var a = c.stars[l[0]], b = c.stars[l[1]]; return '<line pathLength="1" style="--d:' + (0.5 + i * 0.12).toFixed(2) + 's" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>'; }).join('');
    var S = c.stars.map(function (s, i) { var z = Math.max(5, 26 - s[2] * 5); return '<image href="art/neb/flare.jpg" style="--d:' + (0.15 + i * 0.09).toFixed(2) + 's" x="' + (s[0] - z / 2).toFixed(1) + '" y="' + (s[1] - z / 2).toFixed(1) + '" width="' + z.toFixed(1) + '" height="' + z.toFixed(1) + '"/>'; }).join('');
    return '<div class="cst"><svg viewBox="-10 -10 120 120">' + L + S + '</svg><b>' + esc(name) + '</b></div>';
  }
  var flyT = [];
  function warpTo(q) {
    if (!document.body.classList.contains('w3d') || !document.documentElement.classList.contains('night')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var f = document.getElementById('fly'); if (!f) return;
    flyT.forEach(clearTimeout); flyT = [];
    f.className = ''; var w0 = worldFor(q), sg = w0 === 'sign' ? mySign() : ''; if (w0 === 'sign' && !sg) w0 = 'sun';
    f.innerHTML = '<i class="warp"></i>' + (sg ? constellation(sg) : '<img class="pl" src="art/planets/' + w0 + '.jpg" alt="" decoding="async">'); void f.offsetWidth;
    f.className = 'go'; document.body.classList.add('warping'); buzz(18);
    flyT.push(setTimeout(function () { document.body.classList.remove('warping'); buzz(8); }, 1050));
    flyT.push(setTimeout(function () { f.className = ''; f.innerHTML = ''; }, sg ? 4300 : 3800));
  }
  function ask(v, label) {
    if (HOME) leaveHome();
    if (TABS && TAB !== 'ask') setTab('ask');
    warpTo(label || v);
    if (TABS) {
      var pkm = /^@p(more|why|when|who|do|avoid|lucky|night)$/.exec(v);
      if (pkm && goTo(thread.querySelector('.msg.day[data-pk="' + pkm[1] + '"][data-d="' + tk() + '"]'))) return;
      if (v === '@amore') { var qs = thread.querySelectorAll('.msg.qaS'), ql = qs[qs.length - 1]; if (ql && ql._more && ql._more.isConnected) { goTo(ql._more); return; } }
      // the card you are asking for is already the newest thing here: go to it, do not add it twice
      var lc = lastCtx(), le = [].slice.call(thread.querySelectorAll('.msg[data-ctx]')).pop(), gm0 = /^@gopen:(.+)$/.exec(v), pm0 = /^@pair:(\d+)$/.exec(v), pp0 = pm0 && (P.people || [])[+pm0[1]];
      if (lc && le && ((gm0 && lc.kind === 'goal' && lc.gid === gm0[1]) || (pp0 && lc.kind === 'pair' && lc.person === first(pp0.name)) || (lc.kind === { '@vision': 'vision', '@goals': 'goals', '@numbers': 'numbers', '@people': 'people', '@journals': 'journals' }[v]) || (v === '@week' && lc.kind === 'week' && !lc.ahead)) && goTo(le)) return;
      if (v === '@today' || v === '@backtoday') { var tc = [].slice.call(thread.querySelectorAll('.msg.day .pd-card:not(.pd-old):not(.pd-other)')).pop(); if (tc && goTo(tc.closest('.msg'))) return; if (v === '@backtoday') return; }
    }
    if (busy) { queue.push([v, label]); return; }
    busy = true;
    meText(label || v); logMsg({ t: 'me', s: label || v });
    var done = function () { busy = false; toBottom(); if (chipMode === 'chat' && !capture && !RIT) resync(); if (queue.length) { var nx = queue.shift(); setTimeout(function () { ask(nx[0], nx[1]); }, 250); } };
    if (v === '@amore') { var srcs = thread.querySelectorAll('.msg.qaS'), se = srcs[srcs.length - 1]; if (!se || !se.dataset.more) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@pmore', label); }
      setTimeout(function () { var md = JSON.parse(se.dataset.more), mc = JSON.parse(se.dataset.ctx || '{}'); mc.more = 1; se._more = ansMore(md, mc); logMsg({ t: 'amore', m: md, ctx: mc }); done(); setChips(chipsFor(mc)); }, 450); return; }
    if (v === '@pmore') { setTimeout(function () { predMore(); logMsg({ t: 'pmore', d: tk() }); done(); resync({ kind: 'pred' }); }, 450); return; }
    if (/^@p(why|when|who|do|avoid|lucky|night)$/.test(v)) { var pk = v.slice(2); setTimeout(function () { var pa = predAnswer(pk); predCard(pk, pa); logMsg({ t: 'pans', k: pk, s: pa, d: tk() }); done(); resync({ kind: 'pred' }); }, 450); return; }
    if (v === '@now') { setTimeout(function () { if (!feedCard()) kText('Nothing new right now.', true); done(); }, 300); return; }
    if (v === '@today') { setTimeout(function () { todayCard(true); logMsg({ t: 'today', d: tk() }); done(); }, 350); return; }
    if (v === '@tomorrow' && TABS) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@day:' + tk(new Date(Date.now() + 864e5)), label); }
    if (v === '@tomorrow') { var tm = new Date(Date.now() + 864e5); setTimeout(function () { todayCard(true, tm); logMsg({ t: 'today', d: tk(tm), tomorrow: 1 }); done(); }, 350); return; }
    if (v.indexOf('@day:') === 0 && TABS) { var dd6 = v.slice(5); setTimeout(function () { dayBlock(dd6, true); logMsg({ t: 'day', d: dd6 }); done(); setChips(chipsFor({ kind: 'week', ahead: 1 })); }, 350); return; }
    if (v.indexOf('@rec:') === 0) { var sc = +v.slice(5); P.record = P.record || {}; P.record[P.checking || tk(new Date(Date.now() - 864e5))] = sc; P.checking = null; persist(); tick(sc + 1);
      setTimeout(function () { var rc = record(), rl = (sc === 2 ? 'Good. ' : sc === 1 ? 'Close, then. ' : 'Noted; I’ll weigh that. ') + (rc.n > 1 ? 'Right or close on ' + rc.right + ' of ' + rc.n + ' days so far.' : 'I’ll keep count, so you can see how often your sky gets it right.');
        kText(rl, true); logMsg({ t: 'k', s: rl }); var gl = 'Here is today.'; kText(gl, true); logMsg({ t: 'k', s: gl }); todayCard(true); logMsg({ t: 'today', d: tk() }); done(); resync(); }, 350); return; }
    if (v === '@skippast') { busy = false; LOG.pop(); thread.lastChild.remove(); var lbs = [].slice.call(document.querySelectorAll('.scene.past')).pop(); var f = lbs && lbs._after; if (lbs) lbs._after = null; if (f) f(); else ask('@today', 'What’s today like?'); return; }
    if (v === '@past') { setTimeout(function () { var l2 = lookBack(true); if (l2) logMsg({ t: 'past' }); else kText('I need a few more years of your life to look back on.', true); done(); }, 350); return; }
    if (v === '@goal') { busy = false; var gq = (P.goals || []).length ? 'What else do you want? One line.' : 'What do you want most this year? One line, in your words.'; kText(gq, true, { kind: 'ask1' }); logMsg({ t: 'k', s: gq, ctx: { kind: 'ask1' } }); resync({ kind: 'ask1' });
      startCapture('goal', 'I want to…', function (t) { meText(t); logMsg({ t: 'me', s: t }); var g = makeGoal(t); endCapture(); if (!g) return; setTimeout(function () { goalCard(g, true); logMsg({ t: 'goal', id: g.id }); setChips(chipsFor({ kind: 'goal', gid: g.id })); toBottom(); }, 450); }); toBottom(); return; }
    if (v === '@goals') { setTimeout(function () { if (!goalsCard()) { kText('No goals yet. Tell me one and I’ll make you a plan.', true, { kind: 'goals' }); } else logMsg({ t: 'goals' }); done(); }, 300); return; }
    if (/^@gopen:/.test(v)) { var go = goalById(v.slice(7)); if (!go) { busy = false; return; } setTimeout(function () { goalCard(go, true); logMsg({ t: 'goal', id: go.id }); done(); }, 300); return; }
    if (/^@g(done|wip|not):/.test(v)) { var gm = /^@g(done|wip|not):(.+)$/.exec(v), gg = goalById(gm[2]); if (!gg) { busy = false; return; }
      setTimeout(function () { var gd = goalDay(gg), R0 = dayRead().R, out;
        if (gm[1] === 'done') { gg.step++; gg.done.push(tk()); out = 'Good. ' + gg.done.length + (gg.done.length === 1 ? ' step' : ' steps') + ' done. Next: ' + goalStep(gg).charAt(0).toLowerCase() + goalStep(gg).slice(1) + '.' + (gd ? ' The day for it: ' + gd.when + '.' : ''); chord([261.63, 329.63, 392, 523.25], 0.05, 1.8); }
        else if (gm[1] === 'wip') out = 'Keep at it. ' + (R0 && R0.verdict === 'go' ? 'Today is a go day; do a little, ideally ' + R0.lucky.hour + '.' : 'Do ten minutes of it today, no more.');
        else out = 'That’s fine. Make it smaller: ten minutes on “' + goalStep(gg).toLowerCase() + '”.' + (gd ? ' Try ' + gd.when + '.' : '');
        gg.last = tk(); persist(); kText(out, true, { kind: 'goal', gid: gg.id }); logMsg({ t: 'k', s: out, ctx: { kind: 'goal', gid: gg.id } }); done(); resync({ kind: 'goal', gid: gg.id }); }, 350); return; }
    if (v === '@journal') { setTimeout(function () { journalOpen(true); logMsg({ t: 'jopen' }); done(); setChips([['Not now', '@cancel']], 'journal'); }, 300); return; }
    if (v === '@journals') { setTimeout(function () { if (!journalsCard()) kText('Your journal is empty. Write today’s page and I’ll start keeping track.', true); else logMsg({ t: 'journals' }); done(); }, 300); return; }
    if (v === '@meditate') { setTimeout(function () { meditateCard(true); logMsg({ t: 'med' }); done(); }, 300); return; }
    if (v === '@vision') { setTimeout(function () { if (!visionCard(true)) { kText('Your vision board fills from your goals and wishes. What do you want this year?', true, { kind: 'vision' }); } else logMsg({ t: 'vision' }); done(); }, 300); return; }
    if (v === '@visionadd') { busy = false; kText('What should go on your board? A place, a feeling, a thing you want.', true, { kind: 'ask1' }); resync({ kind: 'ask1' }); startCapture('vision', 'A trip to Japan…', addVision); toBottom(); return; }
    if (v === '@keep') { setTimeout(function () { var kc = scene('milky', '<div class="big">Keep me close.</div>'); keepBox(kc.querySelector('.body')); done(); }, 300); return; }
    if (v === '@account') { busy = false; return startAccount(null); }
    if (v === '@nopeople') { busy = false; P.askedPeople = 1; persist(); var np = 'Any time. Just say “add someone”.'; kText(np, true, { kind: 'home' }); logMsg({ t: 'k', s: np, ctx: { kind: 'home' } }); resync(); return; }
    if (v === '@cancel') { busy = false; LOG.pop(); thread.lastChild.remove(); endCapture(); var qe = thread.lastElementChild; if (qe && /"(ask1|cardq|journal)"/.test(qe.dataset.ctx || '')) { qe.remove(); var lm = LOG[LOG.length - 1]; if (lm && (lm.t === 'jopen' || (lm.t === 'k' && lm.ctx && /^(ask1|cardq)$/.test(lm.ctx.kind)))) { LOG.pop(); var pe = thread.lastElementChild, pm = LOG[LOG.length - 1]; if (pe && pe.classList.contains('me') && pm && pm.t === 'me') { pe.remove(); LOG.pop(); } save('kismat.thread', LOG); } } resync(); return; }
    if (v.indexOf('@pair:') === 0) { var pi = +v.slice(6), pq = (P.people || [])[pi]; if (!pq) { busy = false; return; }
      if (!pq.dob) { busy = false; pairIdx = pi; return goStep('pdob'); }
      setTimeout(function () { pairCard(pi, true); logMsg({ t: 'pair', i: pi }); done(); }, 350); return; }
    if (v === '@you') { setTimeout(function () { youCard(true); logMsg({ t: 'you' }); done(); }, 350); return; }
    if (v === '@week') { setTimeout(function () { weekCard(true); logMsg({ t: 'week', d: tk() }); done(); }, 350); return; }
    if (v.indexOf('@day:') === 0) { var dd5 = v.slice(5); setTimeout(function () { todayCard(true, new Date(dd5 + 'T12:00')); logMsg({ t: 'today', d: dd5, tomorrow: 1 }); done(); }, 350); return; }
    if (v === '@numbers') { setTimeout(function () { numbersCard(); logMsg({ t: 'numbers' }); done(); }, 350); return; }
    // the cards always answer something: the question above, one you type, or today
    if (v === '@cards') { var lastC = null; [].slice.call(thread.querySelectorAll('.msg[data-ctx]')).forEach(function (e) { try { lastC = JSON.parse(e.dataset.ctx); } catch (er) {} });
      busy = false; LOG.pop(); thread.lastChild.remove(); return ask(lastC && lastC.kind === 'answer' && lastC.q && !savedDraw(topicKey(lastC.q) || 'life', null, lastC.q) ? '@spreadq:' + lastC.q : '@cardq', label); }
    if (v === '@cardq') { busy = false; var cq = 'What should the cards answer? Type your question, or pick one.'; kText(cq, true, { kind: 'cardq' }); logMsg({ t: 'k', s: cq, ctx: { kind: 'cardq' } }); chipMode = 'chat'; setChips(chipsFor({ kind: 'cardq' }));
      startCapture('cardq', 'Your question for the cards…', function (t) { endCapture(); if (t) ask('@spreadq:' + t, t); }); toBottom(); return; }
    if (v.indexOf('@tarot') === 0 || v.indexOf('@spread') === 0) { var sq = v.indexOf('@spreadq:') === 0 ? v.slice(9).trim() : '', tp = sq ? topicKey(sq) || 'life' : v.split(':')[1] || ''; if (tp === 'work') tp = 'career'; if (tp && !sq) sq = CARD_Q[tp] || '';
      if (savedDraw(tp, null, sq)) { setTimeout(function () { tarotCard(tp, null, null, sq); var again = tp ? 'You already asked the cards this. They hold for the week.' : 'You already drew today’s card. It holds until tomorrow.'; logMsg({ t: 'tarot', topic: tp, q: sq, d: tk() }); kText(again, true); logMsg({ t: 'k', s: again }); done(); resync(); }, 350); return; }
      setTimeout(function () { ritual(tp, sq); done(); }, 300); return; }
    if (v === '@tob') { busy = false; P.later = 'tob'; return goStep('tob'); }
    if (v === '@people') { setTimeout(function () { if (!peopleBoard()) { var pq = 'You haven’t told me about anyone yet. Who matters most to you right now? It stays between us.'; kText(pq, true, { kind: 'people' }); } else logMsg({ t: 'people' }); done(); }, 300); return; }
    if (v === '@addperson') { busy = false; return startAddPerson(); }
    // typed shortcuts
    var n = O.normalise(v);
    if (/^(today|my day|how is today|whats today like|reading|todays reading)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@today', label || v); }
    var pm = /\b(?:me and|you and|compatib\w* with|match with|fit with|how do i get on with|me n)\s+(\w+)/.exec(n) || /^(\w+) and me\b/.exec(n);
    if (pm && personIdx(pm[1]) >= 0) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@pair:' + personIdx(pm[1]), label || v); }
    if (/^(journal|my journal|write|diary|journal entry)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@journal', label || v); }
    // small talk gets a short line back, not a reading
    var SMALL = /^(hi|hello|hey|hii+|yo|namaste|good (morning|evening|night|afternoon))\b/.test(n) ? ['Hello, ' + (first(P.name || '') || 'you') + '. Ask me anything, or tap a card below.', 'I’m here. What’s on your mind?', 'Hello. The sky is quiet tonight. What do you want to know?'] :
      /^(thanks|thank you|thx|ty|ok|okay|cool|nice|great|got it|alright)\b/.test(n) && n.split(' ').length <= 4 ? ['Any time. I’m here when you need the next step.', 'Go well. Come back tomorrow, your card changes.', 'Always. Want me to look at your week?'] : null;
    if (SMALL) { var sl = SMALL[O._fnv(n + tk()) % SMALL.length]; setTimeout(function () { kText(sl, true, { kind: 'small' }); logMsg({ t: 'k', s: sl, ctx: { kind: 'small' } }); done(); setChips(chipsFor({ kind: 'small' })); toBottom(); }, 400); return; }
    if (/^(meditate|meditation|breathe|calm me down)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@meditate', label || v); }
    if (/\b(vision board|my vision)\b/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@vision', label || v); }
    if (/^(set a goal|new goal|my goals?|goals)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask(/my goals?|^goals$/.test(n) ? '@goals' : '@goal', label || v); }
    if (/\b(this week|my week|week ahead|next 7 days|best day this week)\b/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@week', label || v); }
    if (/^(tomorrow|how is tomorrow|whats tomorrow like)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@tomorrow', label || v); }
    var cm = /^(?:ask|what do|what would) the cards?(?: say)?(?: about| on| if| whether)?\s*(.*)$/.exec(n) || /^(?:draw|pull|three|3) (?:a |three |3 )?cards? (?:on|about|for) (.+)$/.exec(n);
    if (cm || /\b(draw|pull)\b.*\bcards?\b|^tarot$|^(a |three |3 )?cards?$/.test(n)) { var rest = cm && cm[1] ? cm[1].trim() : ''; busy = false; LOG.pop(); thread.lastChild.remove();
      return ask(/^(today|the day|my day)$/.test(rest) || /\b(today|of the day|daily)\b/.test(n) ? '@tarot' : rest.length > 3 && rest.split(' ').length > 2 ? '@spreadq:' + cap(rest) + (/[?]$/.test(rest) ? '' : '?') : rest.length > 2 && topicQ(rest) ? '@spreadq:' + topicQ(rest) : '@cards', label || v); }
    if (/\b(my numbers|numerology|life path)\b/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@numbers', label || v); }
    if (/^(my people|people|who do you know)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@people', label || v); }
    if (/^(add (someone|a person)|add person)/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@addperson', label || v); }
    var pt = /^(tell me more|more|more details?|details?|explain|what does (it|that) mean)$/.test(n) || /\b(more|details?|explain)\b.*\bprediction\b/.test(n) ? 'more' : /\bwhy\b.*\b(prediction|you say|you said)\b|\bwhat (do|did) you mean\b/.test(n) ? 'why' : /\bwhen\b.*\b(prediction|it happen|today)\b/.test(n) && /prediction|it happen/.test(n) ? 'when' : /\bwho\b.*\b(prediction|is it|thinks? of me|thinking of me)\b/.test(n) ? 'who' : '';
    var bare = /^(why|why so|how come|when|what time|who|who is it|how|what do i do|what should i do|what now|so what|and|then|avoid|what to avoid|lucky|tonight)$/.exec(n.replace(/[?!.]+$/, '').trim());
    if (!pt && /\b(avoid|stay away from)\b.*\btoday\b|^what (should i|to) avoid\b/.test(n)) pt = 'avoid';
    if (!pt && /\blucky (colou?r|number|stone)\b/.test(n) && !/\b(tomorrow|week|month|year)\b/.test(n)) pt = 'lucky';
    if (!pt && /\b(tonight|this evening)\b/.test(n) && n.split(' ').length <= 5) pt = 'night';
    if (!pt && bare) { var bw = bare[1]; pt = /^why|how come/.test(bw) ? 'why' : /^when|what time/.test(bw) ? 'when' : /^who/.test(bw) ? 'who' : /avoid/.test(bw) ? 'avoid' : bw === 'lucky' ? 'lucky' : bw === 'tonight' ? 'night' : /^(and|then|so what)$/.test(bw) ? 'more' : 'do'; var wasBare = 1; }
    if (!pt && TABS && (!/[a-z\u0900-\u097f]/i.test(v) || (n.split(' ').length === 1 && n.length >= 4 && !/[aeiou]/.test(n)) || /^(asdf|qwer|zxcv|sdfg|hjkl|test|testing|lol|hmm+|ok+|k)\w*$/.test(n))) {
      setTimeout(function () { var nl = 'I didn’t catch that. Ask me about love, work, money, a person or a date, or tap one below.'; kText(nl, true, { kind: 'pred' }); logMsg({ t: 'k', s: nl, ctx: { kind: 'pred' } }); done(); }, 300); return; }
    if (pt) { var above = null; [].slice.call(thread.querySelectorAll('.msg[data-ctx]')).forEach(function (e) { try { var c = JSON.parse(e.dataset.ctx); if (c.kind === 'answer' || c.kind === 'pred') above = c; } catch (er) {} });
      var vague = !/prediction/.test(n) && above && above.kind === 'answer' && !above.more;
      busy = false; LOG.pop(); thread.lastChild.remove(); return ask(vague && (pt === 'more' || wasBare) ? '@amore' : '@p' + pt, label || v); }
    var res = O.compose(chart(), v); if (res) res.asked = v;
    if (!res) { var nr = 'I couldn’t read that one. Try it as a question: “Will…”, “When…”, “Should I…”.'; kText(nr, true, { kind: 'pred' }); logMsg({ t: 'k', s: nr, ctx: { kind: 'pred' } }); return done(); }
    var plink = predLink(label || v);
    var hit = O.cached(chart().pid, res.key);
    if (hit) {   // an answer already given holds: the same question never gets a second, different one
       var c0 = consult(res, false, true); c0.done.then(function () { c0.remove(); answerCard(res, hit.text, hit.src, true); linkPred(plink); logMsg({ t: 'ans', q: v, key: res.key, memo: res.memo || '', pl: plink }); try { window.KMem && KMem.learn(label || v, res); } catch (e) {} done(); }); return; }
    var cons = null;
    var own = false;
    aiAvailable().then(function (ok) { own = ok; cons = consult(res, ok); return Promise.all([ok ? aiWord(res) : kOK(res) ? kWord(res) : null, cons.done]); }).then(function (both) {
      var t = both[0]; cons.remove();
      // not a question for a chart: one plain line, no reading
      if (t && t.none) { kText(t.none, true, { kind: 'pred' }); logMsg({ t: 'k', s: t.none, ctx: { kind: 'pred' } }); return done(); }
      var entry = t ? { text: t, src: own ? 'ai' : 'k' } : { text: null, src: 'chart' };
      O.remember(chart().pid, res.key, entry);
      lastAns = { q: String(v).slice(0, 200), a: String(entry.text || res.text || '').slice(0, 600) };
      answerCard(res, entry.text, entry.src, true); linkPred(plink); logMsg({ t: 'ans', q: v, key: res.key, memo: res.memo || '', pl: plink }); try { window.KMem && KMem.learn(label || v, res); } catch (e) {} done();
      if (!(P.people || []).length && !P.askedPeople && LOG.filter(function (m) { return m.t === 'ans'; }).length >= 2 && !queue.length) { setTimeout(function () { if (busy || queue.length || thread.querySelector('.scene.sealed')) return; P.askedPeople = 1; persist(); var pq = 'Can I ask you something? Is there someone this is really about? A first name is enough, and it stays between us.'; kText(pq, true, { kind: 'pq' }); logMsg({ t: 'k', s: pq, ctx: { kind: 'pq' } }); resync({ kind: 'pq' }); toBottom(); }, 2200); }
    });
  }

  /* ================= getting to know you: one question at a time, in the same box ================= */
  var ROLES = ['Partner', 'Crush', 'Ex', 'Friend', 'Mother', 'Father', 'Sibling', 'Boss', 'Co-founder', 'Colleague'];
  var pendingPerson = null;
  var STEPS = {
    name: { pic: 'draw', ask: function () { return 'Let’s start with you. What should I call you?'; }, input: 'text', ph: 'Your name' },
    dob: { pic: 'crescent', ask: function () { return 'Hi ' + first(P.name) + '. When were you born?'; }, input: 'date' },
    tob: { pic: 'hourglass', ask: function () { return 'Do you know the time? It sharpens the Moon.'; }, input: 'time', chips: [['I don’t know', '']] },
    place: { pic: 'milky', ask: function () { return 'And where were you born?'; }, input: 'text', ph: 'City or town', chips: [['Skip', '']] },
    person: { pic: 'palm', ask: function () { return (P.people && P.people.length) ? 'Who else? Just a first name. It stays between us.' : 'Who matters most to you right now? Just a first name. It stays between us.'; }, input: 'text', ph: 'A first name', chips: [['Skip for now', '']] },
    role: { pic: 'palm', ask: function () { return 'Who is ' + pendingPerson + ' to you?'; }, input: 'text', ph: 'Or type it', chips: ROLES.map(function (r) { return [r, r.toLowerCase()]; }) },
    pdob: { pic: 'palm', ask: function () { var pp = P.people[pairIdx]; return 'When was ' + first(pp.name) + ' born? The year matters most; a rough date still works.'; }, input: 'date', chips: [['I don’t know', '']] },
    keep: { pic: 'milky', ask: function () { return 'One more thing, ' + first(P.name) + '. Keep me close, and I’ll tell you what’s up every morning.'; }, input: 'none', chips: [['Continue', '', 1]] },
    more: { pic: 'incense', ask: function () { return 'Anyone else I should know about?'; }, input: 'none', chips: [['Add another', 'yes', 1], ['That’s everyone', 'no']] }
  };
  var step = null;
  function setInput(kind, ph) {
    say.type = kind === 'date' ? 'date' : kind === 'time' ? 'time' : 'text';
    say.placeholder = ph || (kind === 'none' ? 'Pick one above' : HOME ? 'Ask your stars anything…' : 'Ask anything…');
    say.value = ''; say.disabled = kind === 'none';
    if (kind === 'date') { say.max = tk(); say.min = '1900-01-01'; } else { say.removeAttribute('max'); say.removeAttribute('min'); }
    $('send').disabled = kind === 'none';
  }
  // a sign-up question stands in the 3D world: its picture becomes a planet in a glass orb above the words
  function obOrb(el, pic) { if (!el) return; var m = /^art\/(sky|photos)\/(.+)\.jpg/.exec(picSrc(pic)); el.classList.add('ob'); el.dataset.c = 'gold'; if (m) el.dataset.orb = 'art/orb/' + m[1] + '-' + m[2] + '.jpg'; }
  function goStep(k, fresh) {
    step = k; P.step = k; persist();
    chipMode = 'step';
    var s = STEPS[k];
    if (fresh !== false) { var sc0 = scene(s.pic, '<div class="big">' + esc(s.ask()) + '</div>'); obOrb(sc0, s.pic); logMsg({ t: 'ask', s: s.ask(), pic: s.pic }); if (k === 'keep') keepBox(sc0.querySelector('.body')); }
    else if (k === 'keep') { var lastScene = [].slice.call(document.querySelectorAll('.scene')).pop(); if (lastScene) keepBox(lastScene.querySelector('.body')); }
    setInput(s.input, s.ph);
    setChips(s.chips || [], 'step:' + k);
    if (s.input !== 'none') setTimeout(function () { say.focus(); }, 300);
    toBottom();
  }
  function answerStep(val, label) {
    var k = step, v = String(val == null ? '' : val).trim();
    if (k === 'name') { if (!v) return; P.name = v.replace(/\s+/g, ' ').slice(0, 60); meText(P.name); logMsg({ t: 'me', s: P.name }); return goStep('dob'); }
    if (k === 'dob') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || new Date(v) > new Date() || +v.slice(0, 4) < 1900) { kText('I need the full date, in the past.', true); return; }
      P.dob = v; var dd = new Date(v + 'T12:00'); var shown = dd.getDate() + ' ' + MONTHS[dd.getMonth()] + ' ' + dd.getFullYear();
      meText(shown); logMsg({ t: 'me', s: shown });
      var q = v.split('-').map(Number), sg = sunSign(q[1], q[2]);
      var lp = red(String(v.replace(/-/g, '')).split('').reduce(function (a, c) { return a + +c; }, 0));
      var line = 'A ' + sg + ', life path ' + lp + '. I can already see a lot.';
      logMsg({ t: 'k', s: line });
      birthReveal(sg, lp, true);
      return setTimeout(function () { goStep('tob'); }, 3200);
    }
    if (k === 'tob') {
      P.tob = /^\d{2}:\d{2}$/.test(v) ? v : ''; meText(P.tob || label || 'I don’t know'); logMsg({ t: 'me', s: P.tob || 'I don’t know' });
      if (P.later === 'tob') { P.later = null; P.step = null; step = null; persist(); chipMode = 'chat'; setInput('text');
        var V = O.vedic && O.vedic(chart(), new Date(), 'life'), msg = P.tob && V ? 'Got it. That places your birth star exactly (' + V.birthName + ')' + (V.dasha ? ' and your planetary period: ' + V.dasha.lord + ', until ' + V.dasha.end.getFullYear() : '') + '. Ask again and the timing answers will use it.' : 'No problem. Answers still work from the day you were born.';
        kText(msg, true, { kind: 'home' }); logMsg({ t: 'k', s: msg, ctx: { kind: 'home' } }); resync(); toBottom(); return; }
      return goStep('place');
    }
    if (k === 'place') { P.place = v.slice(0, 80); meText(P.place || 'Skip'); logMsg({ t: 'me', s: P.place || 'Skip' }); return goStep('keep'); }
    if (k === 'keep') { meText(label || 'Continue'); logMsg({ t: 'me', s: label || 'Continue' }); return finish(); }
    if (k === 'person') {
      if (!v) { meText(label || 'Skip for now'); logMsg({ t: 'me', s: 'Skip for now' }); return finish(); }
      pendingPerson = first(v).slice(0, 30); pendingPerson = pendingPerson.charAt(0).toUpperCase() + pendingPerson.slice(1);
      meText(pendingPerson); logMsg({ t: 'me', s: pendingPerson }); return goStep('role');
    }
    if (k === 'role') {
      if (!v) return; P.people = (P.people || []).concat([{ name: pendingPerson, role: v.toLowerCase().slice(0, 30) }]); pendingPerson = null; persist();
      meText(label || v); logMsg({ t: 'me', s: label || v });
      if (P.onboarded) { pairIdx = P.people.length - 1; return goStep('pdob'); }
      return goStep('more');
    }
    if (k === 'pdob') {
      var pp = P.people[pairIdx]; chipMode = 'chat'; step = null; P.step = null; setInput('text');
      if (!v) { meText(label || 'I don’t know'); logMsg({ t: 'me', s: label || 'I don’t know' }); persist(); var nl = 'Got it. ' + first(pp.name) + ' is in your answers now. Add their birthday any time and I’ll read the two of you.'; kText(nl, true); logMsg({ t: 'k', s: nl }); resync(); toBottom(); return; }
      pp.dob = v; persist(); meText(label || v); logMsg({ t: 'me', s: label || v });
      setTimeout(function () { pairCard(pairIdx, true); logMsg({ t: 'pair', i: pairIdx }); toBottom(); }, 350); return;
    }
    if (k === 'more') { meText(label); logMsg({ t: 'me', s: label }); return v === 'yes' ? goStep('person') : finish(); }
  }
  function finish() {
    markVisit();
    P.onboarded = 1; P.step = null; step = null; persist();
    if (P.dream) { try { makeGoal(P.dream); } catch (e) {} delete P.dream; persist(); }
    chipMode = 'chat'; setInput('text'); renderWho();
    var line = 'That is today’s prediction, ' + first(P.name) + '. A new one comes every morning. Tap “Tell me more”, or ask me anything else: love, work, money, a person, a date.';
    var showDay = function () {
      if (!TABS) startTabs();
      setTimeout(function () { kText(line, true, { kind: 'pred' }); logMsg({ t: 'k', s: line, ctx: { kind: 'pred' } }); setChips(predChips(), 'pred'); }, 900);
    };
    setTimeout(function () { var lb = lookBack(true); if (!lb) return showDay(); logMsg({ t: 'past' }); P.pastAsked = 1; persist(); lb._after = showDay; setChips([['Skip, show me today', '@skippast']], 'past'); }, 400);
  }
  var SIGN_N = { Aries: '01', Taurus: '02', Gemini: '03', Cancer: '04', Leo: '05', Virgo: '06', Libra: '07', Scorpio: '08', Sagittarius: '09', Capricorn: '10', Aquarius: '11', Pisces: '12' };
  function birthReveal(sg, lp, fresh) {
    var V = O.vedic && O.vedic(chart(), new Date(), 'life');
    var html = '<div class="card"><p class="rule">Your chart</p><div class="big">' + esc(sg) + ' Sun.</div>' + (V ? '<p>Your birth star is <b>' + esc(V.birthName) + '</b>: ' + esc(V.birthIs) + '.</p>' : '') + '<p>Life path ' + lp + '. I can already see a lot.</p></div>';
    var d = scene('art/zodiac/' + SIGN_N[sg] + '.jpg?a=2', html, { kind: 'home' }, 'tarot sign' + (fresh ? ' arrive' : ''));
    var im = d.querySelector('.pic img'); im.onerror = function () { im.onerror = null; im.src = picSrc('milky'); };
    if (fresh) { stagger(d); chord([196, 246.94, 293.66, 392], 0.05, 2.6); }
    toBottom(); return d;
  }
  // the look back: three years from real cycles, for you to confirm. Belief is earned on the past first.
  var SIGN_OF = function () { return chart().sun; };
  function lookBack(fresh) {
    var items = O.past ? O.past(chart(), new Date()) : []; if (!items.length) return null;
    P.past = P.past || {};
    var html = '<div class="card"><p class="rule">Before your future, your past</p><div class="big">Three years that shaped you.</div><p>Tell me if I have them right.</p>' +
      items.map(function (e) { var a = P.past[e.id];
        return '<div class="yr' + (a != null ? ' done' : '') + '" data-id="' + esc(e.id) + '"><div class="y">' + e.year + '<span>you were ' + e.age + '</span></div>' +
          '<p><b>' + esc(e.felt) + '</b> ' + esc(e.why) + esc(e.num) + '</p>' +
          '<div class="yn"><button type="button" data-v="1"' + (a === 1 ? ' class="on"' : '') + '>Yes, that happened</button><button type="button" data-v="0"' + (a === 0 ? ' class="on"' : '') + '>Not really</button></div></div>'; }).join('') +
      '<div class="tally"></div></div>';
    var d = scene('art/zodiac/' + SIGN_N[SIGN_OF()] + '.jpg?a=2', html, { kind: 'past' }, 'tarot sign past' + (fresh ? ' arrive' : ''));
    var im = d.querySelector('.pic img'); im.onerror = function () { im.onerror = null; im.src = picSrc('milky'); };
    function tally(play) {
      var got = items.filter(function (e) { return P.past[e.id] != null; }), yes = got.filter(function (e) { return P.past[e.id] === 1; }).length;
      if (got.length < items.length) return false;
      var line = yes === items.length ? 'All ' + items.length + '. Your chart reads you closely, so I’ll trust it with what comes next.' :
        yes >= 2 ? yes + ' of ' + items.length + '. Your chart reads you well. I’ll lean on it.' :
        yes === 1 ? 'One of ' + items.length + '. Some of what the sky pushed, you didn’t feel. I’ll weigh the timing more lightly for you.' :
        'None of them. Then you’re steadier than your sky, and I’ll say less about timing and more about choices.';
      d.querySelector('.tally').innerHTML = '<div class="move"><b>' + esc(line) + '</b></div>';
      if (play) chord(yes >= 2 ? [261.63, 329.63, 392, 523.25] : [220, 261.63, 329.63], 0.05, 2.2);
      return true;
    }
    d.addEventListener('click', function (ev) {
      var b = ev.target.closest('.yn button'); if (!b) return;
      var row = b.closest('.yr'), id = row.getAttribute('data-id'), v = +b.getAttribute('data-v');
      P.past[id] = v; persist(); tick(v ? 4 : 1);
      row.classList.add('done'); [].forEach.call(row.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      var was = d.dataset.done; if (tally(!was) && !was) { d.dataset.done = 1; if (d._after) { var f = d._after; d._after = null; setTimeout(f, 1400); } }
    });
    if (tally(false)) d.dataset.done = 1;
    if (fresh) { stagger(d); chord([196, 246.94, 293.66], 0.04, 2); }
    toBottom(); return d;
  }
  var pairIdx = 0;
  // you and them: four systems read across two charts, ending in the day to talk
  function pairCard(i, fresh) {
    var pp = (P.people || [])[i]; if (!pp || !pp.dob) return null;
    var C = chart(), ids = [C.pid, pp.name.toLowerCase(), pp.dob].join('|'), one = T.draw(O._fnv(ids + '|pair'), 1)[0];
    var R = O.pair && O.pair(C, pp, new Date(), one); if (!R) return null;
    var head = R.verdict === 'go' ? 'You and ' + R.name + ' fit.' : R.verdict === 'wait' ? 'You and ' + R.name + ': it takes work.' : 'You and ' + R.name + ': good, with effort.';
    var html = '<div class="card"><p class="rule">' + esc(R.name) + ' and you, across four systems</p><div class="big">' + esc(head) + '</div>' +
      '<div class="agree"><p><b>' + esc(R.agree) + '.</b></p><div class="sys">' + R.systems.map(function (x) { return '<div class="' + x.word.toLowerCase() + '"><span>' + esc(x.name) + '</span><b>' + (x.word === 'Wait' ? 'Work' : x.word === 'Go' ? 'Fit' : 'Mixed') + '</b></div>'; }).join('') + '</div></div>' +
      R.systems.map(function (x) { return '<p><b>' + esc(x.name) + '.</b> ' + esc(firstSentence(x.line)) + '</p>'; }).join('') +
      (R.talk ? '<div class="move">Talk ' + esc(R.talk) + '. Both your stars are good that day.</div>' : '') + '</div>';
    var d = scene(T.img(one.card), html, { kind: 'pair', person: first(pp.name) }, 'tarot today' + (one.reversed ? ' rev' : '') + (fresh ? ' arrive' : ''));
    if (fresh) { stagger(d); chord(R.verdict === 'wait' ? [220, 261.63, 329.63] : [261.63, 329.63, 392, 523.25], 0.045, 2.2); }
    var said = head + ' ' + R.agree + '. ' + (R.talk ? 'Talk ' + R.talk + '.' : ''), hb = hearButton(d, said);
    if (fresh && voiceTurn) { voiceTurn = false; setTimeout(function () { talk(said, hb); }, 900); }
    return d;
  }
  function personIdx(name) { var n = String(name || '').toLowerCase(); return (P.people || []).findIndex(function (p) { return first(p.name).toLowerCase() === n; }); }
  /* ================= Kismat as a companion and coach ================= */
  var API = 'https://api.kismat.chat';
  var capture = null;
  function startCapture(kind, ph, fn, type) { capture = { kind: kind, fn: fn }; setInput(type || 'text', ph); setTimeout(function () { say.focus(); }, 200); }
  function endCapture() { capture = null; setInput('text'); }
  function greetWord() { var h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function streak() { var ds = (P.days || []).slice().sort(), n = 0, d = new Date(); while (ds.indexOf(tk(d)) >= 0) { n++; d = new Date(d.getTime() - 864e5); } return n; }
  function markVisit() { P.days = P.days || []; if (P.days.indexOf(tk()) < 0) { P.days.push(tk()); if (P.days.length > 400) P.days = P.days.slice(-400); persist(); } }
  function niceDay(d) { var now = new Date(); return tk(d) === tk(now) ? 'today' : tk(d) === tk(new Date(now.getTime() + 864e5)) ? 'tomorrow' : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }

  // goals: a plan of small steps, a window from the sky, and a check-in every few days
  var PLAN = {
    job: ['Write down the one job you actually want, in one line', 'Update the top third of your CV tonight', 'Message three people who work where you want to be', 'Apply to one role this week', 'Ask one of them for a call'],
    career: ['Name the next title you want', 'Tell your manager what you want next', 'Finish one thing people will notice', 'Ask for the stretch project', 'Put a date on the growth conversation'],
    money: ['Write down what came in and went out last month', 'Send the invoice or chase what you’re owed', 'Cut one subscription', 'Put a fixed amount aside on payday', 'Ask for the raise, or raise your price'],
    love: ['Say yes to the next invitation', 'Message first, once', 'Plan one evening out this week', 'Tell them one thing you like about them', 'Ask the question you’ve been avoiding'],
    marriage: ['Say out loud what you want', 'Talk about money for ten minutes', 'Meet each other’s people', 'Pick a season', 'Make the first booking'],
    health: ['Walk twenty minutes today', 'Sleep before eleven for three nights', 'Book the check-up you keep postponing', 'Water before coffee every morning', 'Move every day this week'],
    study: ['Guard one hour a day for it', 'Finish one chapter', 'Test yourself instead of rereading', 'Ask for help on the hardest part', 'Do one timed practice'],
    create: ['Make a rough version today', 'Show it to one person', 'Make something every day for a week', 'Finish one piece', 'Put it out'],
    move: ['List three places you could live', 'Work out the money for the move', 'Call someone who lives there', 'Pick a month', 'Tell people'],
    family: ['Call the person you’ve been meaning to', 'Plan one meal together', 'Say the hard thing kindly', 'Help with one practical task', 'Set one boundary'],
    friends: ['Message an old friend', 'Make one plan', 'Show up for someone', 'Host something small', 'Introduce two people'],
    life: ['Write what you want in one sentence', 'Do one small thing toward it today', 'Tell one person about it', 'Do it three days in a row', 'Look back at the week and adjust'] };
  function goalStep(g) { var pl = PLAN[g.topic] || PLAN.life; return pl[Math.min(g.step, pl.length - 1)]; }
  function goalDay(g) { var V = O.vedic && O.vedic(chart(), new Date(), g.topic); return V && V.goodDay ? { when: niceDay(V.goodDay.date), nak: V.goodDay.nak } : null; }
  function makeGoal(text) {
    text = text.replace(/\s+/g, ' ').trim().slice(0, 140); if (!text) return null;
    var res = O.compose(chart(), text), topic = res ? res.q.topic : 'life';
    var w = O.compose(chart(), 'When will ' + text.replace(/^i (want|wish|hope) to /i, 'I ').replace(/\?$/, '') + '?'), when = w && w.facts && w.facts.when ? w.facts.when.replace(/^this month, /, '') : '';
    var g = { id: 'g' + Date.now().toString(36), text: text, topic: topic || 'life', created: tk(), step: 0, done: [], last: tk(), when: when };
    P.goals = (P.goals || []).concat([g]); persist(); return g;
  }
  function goalCard(g, fresh) {
    var gd = goalDay(g);
    var html = '<div class="card"><p class="rule">Your goal' + (g.when ? ', window ' + esc(g.when) : '') + '</p><div class="big">' + esc(cap(g.text.replace(/\.$/, ''))) + '.</div>' + pathSVG(g) +
      (g.when ? '<p><b>' + esc(cap(g.when)) + '</b> is when your sky lines up behind it.</p>' : '') +
      (gd ? '<p><b>Your best day to act:</b> ' + esc(gd.when) + ', with the Moon in ' + esc(gd.nak) + '.</p>' : '') +
      gsteps(g) + '<p class="mute">I’ll check in on this. Tell me when a step is done.</p></div>';
    var d = scene(TOPIC_PIC[g.topic] || 'trails', html, { kind: 'goal', gid: g.id }, fresh ? 'arrive' : '');
    if (fresh) { stagger(d); chord([261.63, 329.63, 392, 493.88], 0.045, 2); }
    return d;
  }
  // every step as a card you swipe through, the one you're on in the middle with its own Done button
  function gsteps(g) {
    var pl = PLAN[g.topic] || PLAN.life, cur = Math.min(g.step, pl.length - 1);
    return '<div class="gsteps" data-cur="' + cur + '">' + pl.map(function (t, i) { var st = i < g.step ? 'done' : i === g.step ? 'now' : 'later';
      return '<div class="gstep ' + st + '"><span>' + (st === 'done' ? 'Done' : st === 'now' ? 'Step ' + (i + 1) + ', now' : 'Step ' + (i + 1)) + '</span><b>' + esc(t) + '.</b>' +
        (st === 'now' ? '<button type="button" class="gdone" data-g="' + esc(g.id) + '">Done it</button>' : '') + '</div>'; }).join('') + '</div>';
  }
  // the road to a goal: one winding line, a stop per step, the one you're on glowing
  function pathSVG(g) {
    var pl = PLAN[g.topic] || PLAN.life, n = pl.length, W = 600, H = 150, pts = [];
    for (var i = 0; i < n; i++) pts.push([30 + i * (W - 60) / (n - 1), i % 2 ? 40 : 110]);
    var d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (i = 1; i < n; i++) { var a = pts[i - 1], b = pts[i], mx = (a[0] + b[0]) / 2; d += ' C' + mx + ' ' + a[1] + ' ' + mx + ' ' + b[1] + ' ' + b[0] + ' ' + b[1]; }
    var cut = g.step >= n ? 1 : g.step / (n - 1);
    return '<svg class="gpath" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Step ' + Math.min(g.step + 1, n) + ' of ' + n + '">' +
      '<path class="track" d="' + d + '"/><path class="walked" d="' + d + '" pathLength="1" style="--to:' + (1 - cut).toFixed(3) + '"/>' +
      pts.map(function (p, i) { var st = i < g.step ? 'done' : i === g.step ? 'now' : 'next';
        return '<g class="stop ' + st + '" style="--i:' + i + '"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (st === 'now' ? 13 : 9) + '"/>' + (st === 'now' ? '<circle class="halo" cx="' + p[0] + '" cy="' + p[1] + '" r="13"/>' : '') +
          '<text x="' + p[0] + '" y="' + (p[1] + (i % 2 ? -22 : 34)) + '">' + (i + 1) + '</text></g>'; }).join('') + '</svg>';
  }
  // your people as orbits around you: the better the fit, the closer they circle
  function orbitSVG(rows) {
    var S = 320, c = S / 2, R = { go: 62, mixed: 102, wait: 140 }, used = {}, out = '';
    [62, 102, 140].forEach(function (r) { out += '<circle class="ring" cx="' + c + '" cy="' + c + '" r="' + r + '"/>'; });
    rows.forEach(function (row, i) {
      var v = row.R ? row.R.verdict : 'none', r = R[v] || 140, k = used[r] = (used[r] || 0) + 1, ang = (i * 137.5 + k * 40) % 360, dur = 40 + r / 2;
      out += '<g class="sat ' + v + '" style="--a:' + ang + 'deg;--d:' + dur + 's"><g transform="translate(' + (c + r) + ' ' + c + ')"><g class="up" style="--a:' + ang + 'deg;--d:' + dur + 's">' +
        '<circle r="17"/><text dy="5">' + esc(first(row.p.name).charAt(0).toUpperCase()) + '</text></g></g></g>';
    });
    return '<svg class="orbits" viewBox="0 0 ' + S + ' ' + S + '" role="img" aria-label="Your people around you, closer means a better fit">' + out +
      '<circle class="you" cx="' + c + '" cy="' + c + '" r="24"/><text class="you" x="' + c + '" y="' + (c + 5) + '">You</text></svg>';
  }
  function goalById(id) { return (P.goals || []).filter(function (g) { return g.id === id; })[0]; }
  function goalsCard() {
    var gs = P.goals || []; if (!gs.length) return null;
    // each goal is a tile you can open: a ring that fills with your steps, the next step, the days left to its window
    var html = '<div class="card"><div class="big">Your goals.</div><div class="gtiles">' + gs.map(function (g, i) { var pl = PLAN[g.topic] || PLAN.life, n = Math.min(g.step, pl.length), f = n / pl.length;
      var wd = g.when ? Date.parse(String(g.when).replace(/^(around|by|this month,)\s*/i, '')) : NaN, left = isNaN(wd) ? null : Math.ceil((wd - Date.now()) / 864e5);
      var next = n >= pl.length ? 'All steps done.' : 'Next: ' + goalStep(g).charAt(0).toLowerCase() + goalStep(g).slice(1) + '.';
      return '<button type="button" class="gtile" data-g="' + esc(g.id) + '" style="--i:' + i + '"><svg class="gring" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24"/><circle class="on" cx="28" cy="28" r="24" style="--f:' + f.toFixed(3) + '"/></svg>' +
        '<em>' + n + '/' + pl.length + '</em><b>' + esc(cap(g.text)) + '</b><span>' + esc(next) + '</span>' + (left != null && left >= 0 ? '<small>' + (left === 0 ? 'The window is today' : left + (left === 1 ? ' day' : ' days') + ' to the window') + '</small>' : '') + '</button>'; }).join('') + '</div></div>';
    return scene('astrolabe', html, { kind: 'goals' });
  }

  // the journal: a prompt from today's reading, your words kept beside the day they were written
  var POS = /\b(hopeful|happy|good|great|excited|grateful|calm|love|loved|hope|proud|better|glad|fun|peace|peaceful|light|joy|free|clear|ready|strong|relieved|thankful|amazing|content)\b/gi;
  var NEG = /\b(sad|tired|anxious|worried|angry|stress|stressed|scared|lost|alone|hurt|bad|stuck|confused|upset|low|heavy|lonely|afraid|overwhelmed|exhausted|frustrated|hopeless|nervous)\b/gi;
  function moodOf(t) { var p = (t.match(POS) || []).length, n = (t.match(NEG) || []).length; return p > n ? 1 : n > p ? -1 : 0; }
  function journalPrompt() {
    var Dr = dayRead(), R = Dr.R, seed = O._fnv(tk() + '|jp');
    var byDay = !R ? 'What’s on your mind today?' : R.verdict === 'go' ? 'Today pushes you forward. What would you start if you knew it would work?' : R.verdict === 'wait' ? 'Today asks you to hold back. What are you rushing that can wait?' : 'What are you unsure about today, and what would make it clearer?';
    var byCard = 'Your card today is the ' + T.title(Dr.one) + ': ' + String(T.meaning(Dr.one)).split(/[.;]/)[0].toLowerCase() + '. Where do you see that in your life right now?';
    return seed % 2 ? byCard : byDay;
  }
  // the journal is three taps, then words only if you want them: how you are, what it is about, what you want from today
  var JQ = [['How are you, really?', [['Light', 1], ['Hopeful', 1], ['Steady', 0], ['Restless', -1], ['Tired', -1], ['Heavy', -1]]],
    ['What is it about?', [['Love', 0], ['Work', 0], ['Money', 0], ['Family', 0], ['Myself', 0], ['Nothing in particular', 0]]],
    ['What do you want from today?', [['To rest', 0], ['To push', 0], ['To be heard', 0], ['Clarity', 0], ['To be left alone', 0]]]];
  function journalOpen(fresh) {
    var pr = journalPrompt(), picks = [];
    var d = scene('incense', '<div class="card jtap"><p class="rule">' + DAYS[new Date().getDay()] + ' ' + new Date().getDate() + ' ' + MONTHS[new Date().getMonth()] + '</p><div class="jq"></div></div>', { kind: 'journal' }, fresh ? 'arrive' : '');
    var box = d.querySelector('.jq');
    function show(i) {
      if (i >= JQ.length) return last();
      var q = JQ[i];
      box.innerHTML = '<div class="big">' + esc(q[0]) + '</div><div class="jopts">' + q[1].map(function (o, k) { return '<button type="button" class="jopt" style="--i:' + k + '">' + esc(o[0]) + '</button>'; }).join('') + '</div>';
      deblur(box.querySelector('.big'));
      [].forEach.call(box.querySelectorAll('.jopt'), function (b, k) { b.onclick = function () {
        b.classList.add('on'); picks.push(q[1][k]);
        box.classList.add('out'); setTimeout(function () { box.classList.remove('out'); show(i + 1); }, 380);
      }; });
    }
    function sum() { return picks[0][0] + '. About ' + picks[1][0].toLowerCase().replace('nothing in particular', 'nothing in particular') + '. I want ' + picks[2][0].replace(/^To /, 'to ').toLowerCase() + '.'; }
    function last() {
      box.innerHTML = '<div class="big">' + esc(pr) + '</div><p class="mute">Say more below if you want. It stays between us.</p><div class="jopts"><button type="button" class="jopt jsave">Save as it is</button></div>';
      deblur(box.querySelector('.big'));
      box.querySelector('.jsave').onclick = function () { journalSave(pr, sum(), picks[0][1]); };
      startCapture('journal', 'Write it here…', function (t) { journalSave(pr, sum() + ' ' + t); });
    }
    show(0);
    return d;
  }
  function journalSave(pr, t, mood) {
    var R = dayRead().R, m = mood != null ? mood : moodOf(t);
    P.journal = (P.journal || []).concat([{ d: tk(), p: pr, t: t.slice(0, 4000), v: R ? R.verdict : '', m: m }]); persist();
    meText(t); logMsg({ t: 'me', s: t });
    var n = P.journal.length;
    var reply = (m > 0 ? 'There’s lightness in that. ' + (R && R.verdict === 'go' ? 'It matches the day: ' + R.agree + '.' : 'Hold on to it; the day is quieter than you are.') :
      m < 0 ? 'That sounds heavy. ' + (R ? 'Go gently today. One small thing: ' + R.dos[0] + '.' : 'Go gently today.') : 'Saved, next to today’s reading.') + (n >= 3 ? ' That’s ' + n + ' pages. Ask for your journal and I’ll show you the patterns.' : '');
    endCapture(); setTimeout(function () { kText(reply, true, { kind: 'jsaved' }); logMsg({ t: 'k', s: reply, ctx: { kind: 'jsaved' } }); setChips(chipsFor({ kind: 'jsaved' })); toBottom(); }, 450);
  }
  function journalsCard() {
    var J = P.journal || []; if (!J.length) return null;
    var byV = { go: [0, 0], mixed: [0, 0], wait: [0, 0] }, words = {};
    J.forEach(function (e) { if (byV[e.v]) { byV[e.v][1]++; if (e.m > 0) byV[e.v][0]++; }
      e.t.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).forEach(function (w) { if (w.length > 4 && !/^(about|would|could|should|there|their|which|today|really|think|thing|things|going|being|where|still|these|those|after|before|because|again)$/.test(w)) words[w] = (words[w] || 0) + 1; }); });
    var top = Object.keys(words).sort(function (a, b) { return words[b] - words[a]; }).slice(0, 4).filter(function (w) { return words[w] > 1; });
    var lines = [];
    if (byV.go[1] >= 2) lines.push('On go days you wrote with lightness ' + byV.go[0] + ' of ' + byV.go[1] + ' times.');
    if (byV.wait[1] >= 2) lines.push('On hold-back days, ' + byV.wait[0] + ' of ' + byV.wait[1] + '.');
    if (top.length) lines.push('The words you keep coming back to: ' + top.join(', ') + '.');
    var html = '<div class="card"><div class="big">' + J.length + ' pages.</div>' + moodLine(J) + (lines.length ? lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') : '<p>Write a few more and I’ll show you the patterns.</p>') +
      J.slice(-3).reverse().map(function (e) { var d = new Date(e.d + 'T12:00'); return '<div class="jentry"><span>' + DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + '</span><p>' + esc(e.t.length > 240 ? e.t.slice(0, 240) + '…' : e.t) + '</p></div>'; }).join('') + '</div>';
    return scene('light', html, { kind: 'journals' });
  }
  function moodLine(J) {
    var last = J.slice(-21), w = 100 / Math.max(1, last.length);
    return '<div class="mood" aria-label="Mood across your pages">' + last.map(function (e, i) { return '<i class="m' + (e.m > 0 ? 'p' : e.m < 0 ? 'n' : 'z') + '" style="--i:' + i + ';width:' + w + '%"></i>'; }).join('') + '</div>';
  }

  // meditation: three minutes with the day's planet and one thought to hold
  var MANTRA = { Sun: 'Om Suryaya Namah', Moon: 'Om Chandraya Namah', Mars: 'Om Mangalaya Namah', Mercury: 'Om Budhaya Namah', Jupiter: 'Om Gurave Namah', Venus: 'Om Shukraya Namah', Saturn: 'Om Shanaye Namah' };
  var MED = null;
  function meditateCard(fresh) {
    var Dr = dayRead(), C = Dr.C, R = Dr.R, V = R && R.vedic;
    var html = '<div class="card"><p class="rule">Three minutes' + (V ? ', with the Moon in ' + esc(V.todayName) : '') + '</p><div class="big">Breathe with ' + esc(C.ruler) + '.</div>' +
      '<p>' + esc(DAYS[new Date().getDay()]) + ' belongs to ' + esc(C.ruler) + '. Its mantra is <b>' + esc(MANTRA[C.ruler]) + '</b>. Say it under your breath as you breathe out.</p>' +
      (R ? '<p>Hold one thought: ' + esc(R.dos[0]) + '.</p>' : '') +
      '<div class="acts"><button type="button" class="hear med-go"><span>Begin</span></button></div></div>';
    var orb = '<figure class="pic orbwrap" role="button" tabindex="0" aria-label="Begin three minutes"><div class="orb"><i></i><i></i><i></i><b>Tap to begin</b></div></figure>';
    var d = node(orb + '<div class="body">' + html + '</div>', 'scene med' + (fresh ? ' arrive' : ''), { kind: 'med' });
    var go = function () { MED && MED.el === d ? stopMed(true) : startMed(d); };
    d.querySelector('.med-go').onclick = go; d.querySelector('.orbwrap').onclick = go;
    d.querySelector('.orbwrap').onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
    if (fresh) stagger(d);
    return d;
  }
  function startMed(d) {
    stopMed(false);
    var ac = audio(), nodes = [];
    if (ac) [110, 164.81, 220].forEach(function (f, i) { var o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = 0; g.gain.linearRampToValueAtTime(0.018 / (i + 1), ac.currentTime + 4); o.connect(g); g.connect(ac.destination); o.start(); nodes.push([o, g]); });
    var t0 = Date.now(), lab = d.querySelector('.orb b'), btn = d.querySelector('.med-go span'), wrap = d.querySelector('.orbwrap');
    wrap.classList.add('on');
    var iv = setInterval(function () {
      var s = (Date.now() - t0) / 1000, ph = s % 14, left = Math.max(0, 180 - Math.floor(s));
      lab.textContent = ph < 4 ? 'Breathe in' : ph < 8 ? 'Hold' : 'Breathe out';
      btn.textContent = 'Stop · ' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2);
      if (left <= 0) stopMed(true, true);
    }, 250);
    MED = { el: d, iv: iv, nodes: nodes, wrap: wrap, lab: lab, btn: btn };
  }
  function stopMed(say1, finished) {
    if (!MED) return; var M = MED; MED = null; clearInterval(M.iv);
    var ac = audio(); M.nodes.forEach(function (n) { try { n[1].gain.linearRampToValueAtTime(0, ac.currentTime + 1.5); n[0].stop(ac.currentTime + 1.6); } catch (e) {} });
    M.wrap.classList.remove('on'); M.lab.textContent = finished ? 'Done' : 'Tap to begin'; M.btn.textContent = 'Begin again';
    if (finished) { P.med = (P.med || 0) + 1; persist(); chord([261.63, 392, 523.25], 0.05, 2.4); var l = 'Done. That’s ' + P.med + (P.med === 1 ? ' sitting' : ' sittings') + ' with me. Carry that quiet into the next hour.'; kText(l, true); logMsg({ t: 'k', s: l }); toBottom(); }
  }

  // the vision board: your goals and wishes, each with the window your sky gives it
  function visionCard(fresh) {
    var items = (P.goals || []).map(function (g) { return { text: g.text, topic: g.topic, when: g.when }; }).concat(P.vision || []);
    if (!items.length) return null;
    var html = '<div class="card"><div class="big">Your vision board.</div><div class="vboard">' + items.map(function (x, i) {
      return '<div class="vb" style="--i:' + i + '"><img src="' + picSrc(TOPIC_PIC[x.topic] || 'trails') + '" alt="" decoding="async"><div><b>' + esc(cap(x.text)) + '</b>' + (x.when ? '<span>' + esc(cap(x.when)) + '</span>' : '') + '</div></div>'; }).join('') + '</div></div>';
    var d = node('<div class="body wide">' + html + '</div>', 'scene vision' + (fresh ? ' arrive' : ''), { kind: 'vision' });
    if (fresh) { stagger(d); chord([293.66, 369.99, 440, 554.37], 0.04, 2); }
    return d;
  }
  function addVision(t) {
    t = t.replace(/\s+/g, ' ').trim().slice(0, 120); if (!t) return;
    meText(t); logMsg({ t: 'me', s: t });
    var res = O.compose(chart(), t), topic = res ? res.q.topic : 'life', w = O.compose(chart(), 'When will ' + t.replace(/\?$/, '') + '?');
    P.vision = (P.vision || []).concat([{ text: t, topic: topic, when: w && w.facts && w.facts.when ? w.facts.when.replace(/^this month, /, '') : '' }]); persist();
    endCapture(); setTimeout(function () { visionCard(true); logMsg({ t: 'vision' }); toBottom(); resync(); }, 400);
  }

  // your people, read together: who fits, who to talk to this week
  function peopleBoard() {
    var ppl = P.people || []; if (!ppl.length) return null;
    var C = chart(), rows = ppl.map(function (p, i) { if (!p.dob) return { p: p, i: i };
      var one = T.draw(O._fnv([C.pid, p.name.toLowerCase(), p.dob].join('|') + '|pair'), 1)[0]; return { p: p, i: i, R: O.pair(C, p, new Date(), one) }; });
    var read = rows.filter(function (r) { return r.R; }), rank = { go: 2, mixed: 1, wait: 0 };
    read.sort(function (a, b) { return rank[b.R.verdict] - rank[a.R.verdict]; });
    var head = read.length ? 'Closest fit: ' + first(read[0].p.name) + '.' : 'Your people.';
    var html = '<div class="card"><div class="big">' + esc(head) + '</div>' + orbitSVG(rows) + '<div class="ppl">' + rows.map(function (r) {
      return '<button type="button" class="pp" data-i="' + r.i + '"><i>' + esc(first(r.p.name).charAt(0).toUpperCase()) + '</i><div><b>' + esc(r.p.name) + '</b><span>' + esc(r.p.role || 'in my life') +
        (r.R ? '. ' + ({ go: 'You fit', mixed: 'Good, with effort', wait: 'Takes work' }[r.R.verdict]) + (r.R.talk ? '. Talk ' + esc(r.R.talk) : '') : '. Add their birthday') + '</span></div></button>'; }).join('') + '</div>' +
      '<p class="mute">What you tell me about them stays between us.</p></div>';
    var d = scene('palm', html, { kind: 'people' });
    d.addEventListener('click', function (ev) { var b = ev.target.closest('.pp'); if (b) ask('@pair:' + b.getAttribute('data-i'), 'You and ' + first(ppl[+b.getAttribute('data-i')].name)); });
    return d;
  }

  // keep me close: the account, the home screen, the morning reading
  function keepBox(body) {
    if (!body || body.querySelector('.keep')) return;
    var box = document.createElement('div'); box.className = 'keep';
    box.innerHTML = '<button type="button" data-k="notify"><b>Morning reading</b><span>A note at 8 every morning: what’s up today.</span></button>' +
      '<button type="button" data-k="install"><b>On your home screen</b><span>Open me like an app, even offline.</span></button>' +
      '<button type="button" data-k="account"><b>Save with your email</b><span>Your chart and your people, on any phone. Private to you.</span></button>';
    box.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) return; var k = b.getAttribute('data-k');
      if (k === 'notify') enableNotifs(b); else if (k === 'install') installApp(b); else startAccount(b); });
    if (P.notify) markKeep(box.querySelector('[data-k=notify]'), 'Morning reading is on');
    if (standalone) markKeep(box.querySelector('[data-k=install]'), 'On your home screen');
    if (localStorage.getItem('kismat.token')) markKeep(box.querySelector('[data-k=account]'), 'Saved to ' + (P.email || 'your account'));
    body.appendChild(box);
  }
  function markKeep(b, t) { if (!b) return; b.classList.add('on'); b.querySelector('b').textContent = t; }
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  function installApp(b) {
    if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(function (c) { if (c.outcome === 'accepted') markKeep(b, 'On your home screen'); }); installEvt = null; return; }
    var il = IOS ? 'In Safari, tap the Share button, then “Add to Home Screen”. Open me from there and I can send your morning reading too.' : 'In your browser’s menu, choose “Install app” or “Add to Home screen”.';
    kText(il, true); logMsg({ t: 'k', s: il }); toBottom();
  }
  function b64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }
  function enableNotifs(b) {
    var say2 = function (t) { kText(t, true); logMsg({ t: 'k', s: t }); toBottom(); };
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return say2(IOS && !standalone ? 'On iPhone, add me to your home screen first (Share, then “Add to Home Screen”), open me from there, and turn this on again.' : 'This browser can’t show notifications. Add me to your home screen and try from there.');
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('denied');
      return Promise.all([navigator.serviceWorker.ready, fetch(API + '/push/key').then(function (r) { return r.json(); })]);
    }).then(function (x) { return x[0].pushManager.getSubscription().then(function (old) { return old || x[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(x[1].key) }); }); })
      .then(function (sub) { var tok = localStorage.getItem('kismat.token');
        return fetch(API + '/push/subscribe', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify({ subscription: sub, tzOffset: new Date().getTimezoneOffset(), hour: 8 }) }); })
      .then(function (r) { if (!r.ok) throw new Error('server'); P.notify = 1; persist(); if (b) markKeep(b, 'Morning reading is on'); say2('Done. Every morning at 8 I’ll tell you what’s up.'); })
      .catch(function (e) { say2(e.message === 'denied' ? 'No problem. If you change your mind, it’s in the menu.' : 'I couldn’t switch that on just now. Try again from the menu in a bit.'); });
  }
  // the account: a code by email, then your chart follows you
  function startAccount(b) {
    var say2 = function (t) { kText(t, true); logMsg({ t: 'k', s: t }); toBottom(); };
    say2('What’s your email? I’ll send a six-digit code. I never share it, and I never post anything.');
    startCapture('email', 'you@example.com', function (em) {
      em = em.trim().toLowerCase(); meText(em); logMsg({ t: 'me', s: em });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { say2('That doesn’t look like an email. Try again from the menu.'); return endCapture(); }
      fetch(API + '/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em }) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); }).then(function (x) {
        if (x.s === 503) { endCapture(); return say2('Email codes switch on very soon. Your chart is safe on this phone until then.'); }
        if (x.s === 429) { endCapture(); return say2('Too many codes for that email. Try again in an hour.'); }
        if (x.s !== 200) { endCapture(); return say2('Something went wrong sending the code. Try again from the menu.'); }
        say2('Sent. Type the six digits from the email.');
        startCapture('code', '6-digit code', function (code) {
          code = code.replace(/\D/g, ''); meText(code.replace(/./g, '•')); logMsg({ t: 'me', s: '••••••' });
          fetch(API + '/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em, code: code }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (v) {
            endCapture(); if (!v.ok || !v.j.token) return say2('That code didn’t match. Try again from the menu.');
            localStorage.setItem('kismat.token', v.j.token); P.email = em; save('kismat.profile', P);   // not persist(): nothing is pushed until we know whose copy wins if (b) markKeep(b, 'Saved to ' + em);
            pullAccount(true).then(function (replaced) { if (!replaced) { pushAccount(); say2('Saved. Your chart, your people and your pages now live in your account, private to you.'); } });
          }).catch(function () { endCapture(); say2('I couldn’t check the code just now. Try again from the menu.'); });
        }, 'text');
        say.setAttribute('inputmode', 'numeric'); say.setAttribute('autocomplete', 'one-time-code');
      }).catch(function () { endCapture(); say2('I couldn’t reach my server just now. Your chart is safe on this phone.'); });
    }, 'text');
    say.setAttribute('inputmode', 'email'); say.setAttribute('autocomplete', 'email');
  }
  var pushT = null;
  function pushAccount() { var tok = localStorage.getItem('kismat.token'); if (!tok) return Promise.resolve();
    return fetch(API + '/me', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ profile: { P: P, LOG: LOG.slice(-250), draws: load('kismat.draws', {}) }, updated: P.updated || Date.now() }) }).catch(function () {}); }
  // one phone, one person at a time: leaving takes everything about them off this phone (their account keeps its copy),
  // so the next person never inherits a chart, a chat, a memory or a sign-in that is not theirs
  function forgetDevice(keepToken) {
    if (!keepToken && P.dob) { try { var U0 = users(); delete U0[pidOf(P)]; save('kismat.users', U0); } catch (e) {} }
    ['kismat.profile', 'kismat.thread', 'kismat.draws', 'kismat.reads', 'kismat.mem', 'kismat.swiped'].concat(keepToken ? [] : ['kismat.token']).forEach(function (k) { localStorage.removeItem(k); });
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('prophexy.answers::') === 0) localStorage.removeItem(k); });
    try { if (window.caches) caches.delete('kismat-profile'); } catch (e) {}
  }
  function leaveDevice() { clearTimeout(pushT); var go = function () { forgetDevice(false); location.reload(); };
    var w = localStorage.getItem('kismat.token') ? Promise.all([pushAccount(), window.KMem && KMem.sync ? KMem.sync() : null]) : Promise.resolve();
    Promise.race([w, new Promise(function (r) { setTimeout(r, 4000); })]).then(go, go); }
  /* several people on one phone: each keeps their own chart, chat, cards, memory and sign-in. Only one is live at a time;
     the others are put away whole and brought back whole, so nothing of one person ever shows up in another's answers. */
  var UKEYS = ['kismat.profile', 'kismat.thread', 'kismat.draws', 'kismat.reads', 'kismat.mem', 'kismat.token', 'kismat.swiped'];
  function users() { return load('kismat.users', {}); }
  function stashMe() { if (!P.dob) return true; var U = users(), o = {}; UKEYS.forEach(function (k) { if (k === 'kismat.token') return; var v = localStorage.getItem(k); if (v != null) o[k] = v; });   // never their sign-in: a person put away is signed out here, and signs in again to sync
    U[pidOf(P)] = { name: P.name, dob: P.dob, at: Date.now(), k: o };
    try { localStorage.setItem('kismat.users', JSON.stringify(U)); return true; } catch (e) { return false; } }
  // id: someone already kept here. fresh: a profile to start from (someone from the prophexy list), or nothing for a new person
  function switchTo(id, fresh) {
    clearTimeout(pushT); try { P.updated = Date.now(); save('kismat.profile', P); } catch (e) {}
    // their account gets the latest copy first, because their sign-in does not stay on the phone
    if (localStorage.getItem('kismat.token') && !switchTo.pushed) { switchTo.pushed = 1; var nx = function () { switchTo(id, fresh); };
      return void Promise.race([Promise.all([pushAccount(), window.KMem && KMem.sync ? KMem.sync() : null]), new Promise(function (r) { setTimeout(r, 4000); })]).then(nx, nx); }
    if (!stashMe()) { alert('This phone is out of room to keep another person. Clear a chat first.'); return; }
    var U = users(), u = id && U[id]; UKEYS.forEach(function (k) { localStorage.removeItem(k); });
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('prophexy.answers::') === 0) localStorage.removeItem(k); });
    try { if (window.caches) caches.delete('kismat-profile'); } catch (e) {}
    if (u) Object.keys(u.k).forEach(function (k) { localStorage.setItem(k, u.k[k]); });
    else save('kismat.profile', fresh || { step: 0, people: [] });
    location.reload();
  }
  function whoList() {
    var box = $('whoList'); if (!box) return; var U = users(), me = P.dob ? pidOf(P) : '', seen = {}, h = '';
    var when = function (d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return ''; var q = String(d).split('-'); return q[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+q[1] - 1] + ' ' + q[0]; };
    if (me) { seen[me] = 1; h += '<button type="button" data-m="close"><b>' + esc(P.name) + '</b><span class="on">Asking now</span></button>'; }
    Object.keys(U).sort(function (a, b) { return (U[b].at || 0) - (U[a].at || 0); }).forEach(function (id) { if (seen[id]) return; seen[id] = 1;
      h += '<button type="button" data-m="who:' + esc(id) + '"><b>' + esc(U[id].name) + '</b><span>' + when(U[id].dob) + '</span></button>'; });
    prophexyPeople().forEach(function (x) { var id = pidOf(x); if (seen[id]) return; seen[id] = 1;
      h += '<button type="button" data-m="whop:' + esc(x.id) + '"><b>' + esc(x.name) + '</b><span>' + 'From prophexy</span></button>'; });
    h += '<button type="button" data-m="who:new"><b>Someone new</b><span>Add</span></button>';
    box.innerHTML = h;
  }
  function syncSoon() { if (!localStorage.getItem('kismat.token')) return; clearTimeout(pushT); pushT = setTimeout(pushAccount, 2500); }
  // returns true if this phone took the account's copy (and reloads)
  function pullAccount(fromSignIn) { var tok = localStorage.getItem('kismat.token'); if (!tok) return Promise.resolve(false);
    return fetch(API + '/me', { headers: { Authorization: 'Bearer ' + tok } }).then(function (r) { if (r.status === 401) { localStorage.removeItem('kismat.token'); return null; } return r.json(); }).then(function (j) {
      if (!j || !j.profile || !j.profile.P) return false;
      var remote = j.profile.P, newer = (remote.updated || 0) > (P.updated || 0) + 1000;
      // signing in to an account that already holds someone else's chart: the account wins, and what this phone held is dropped
      var other = fromSignIn && remote.dob && P.dob && pidOf(remote) !== pidOf(P);
      if (other) forgetDevice(true);
      if (other || (fromSignIn && remote.dob && (!P.dob || newer)) || newer) { save('kismat.profile', Object.assign(remote, { email: P.email || remote.email })); if (j.profile.LOG) save('kismat.thread', j.profile.LOG); if (j.profile.draws) save('kismat.draws', j.profile.draws); location.reload(); return true; }
      return false; }).catch(function () { return false; });
  }

  function startAddPerson() { goStep('person'); }
  function doneAdding() {
    chipMode = 'chat'; step = null; P.step = null; persist(); setInput('text');
    var p = P.people[P.people.length - 1], line = 'Got it. ' + p.name + ' is in your answers now.';
    kText(line, true, { kind: 'people' }); logMsg({ t: 'k', s: line, ctx: { kind: 'people' } });
    setChips(chipsFor({ kind: 'people' })); toBottom();
  }

  /* ================= the box ================= */
  // the phone keyboard: iOS Safari doesn't resize the page for it, so lift the composer by the covered height
  (function () {
    var vv = window.visualViewport, touch = matchMedia('(pointer: coarse)').matches;
    function fit() {
      var kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      document.documentElement.style.setProperty('--kb', (kb > 60 ? kb : 0) + 'px');
      document.body.classList.toggle('kb', touch && (kb > 60 || document.activeElement === say));
    }
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
    say.addEventListener('focus', function () { fit(); setTimeout(function () { fit(); toBottom(false); }, 320); });
    say.addEventListener('blur', function () { setTimeout(fit, 80); });
  })();
  /* ================= voice: say your question, hear the answer ================= */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, heard = false, voiceTurn = false;
  var NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  // spoken dates: "21st July 1994", "July 21 1994", "21 7 1994", "21/07/1994"
  function spokenDate(t) {
    t = String(t).toLowerCase().replace(/(\d+)(st|nd|rd|th)\b/g, '$1').replace(/\bof\b|,/g, ' ');
    var mi = -1, MS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    MS.forEach(function (m, i) { if (new RegExp('\\b' + m).test(t)) mi = i; });
    var nums = (t.match(/\d+/g) || []).map(Number), y = nums.filter(function (n) { return n > 1900 && n < 2100; })[0], d, m;
    if (mi >= 0) { m = mi + 1; d = nums.filter(function (n) { return n >= 1 && n <= 31; })[0]; }
    else if (nums.length >= 3) { d = nums[0]; m = nums[1]; y = nums[2] < 100 ? (nums[2] > 30 ? 1900 : 2000) + nums[2] : nums[2]; }
    if (!y || !m || !d) return '';
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return y + '-' + p2(m) + '-' + p2(d);
  }
  // spoken times: "6:30 a.m.", "six thirty pm", "18 30", "half past six"
  function spokenTime(t) {
    t = String(t).toLowerCase().replace(/\./g, '');
    Object.keys(NUMW).forEach(function (w) { t = t.replace(new RegExp('\\b' + w + '\\b', 'g'), NUMW[w]); });
    t = t.replace(/\bthirty\b/, '30').replace(/\bfifteen\b/, '15').replace(/\bforty five\b/, '45').replace(/\bo ?clock\b/, '');
    var half = /half past (\d+)/.exec(t), q = /quarter past (\d+)/.exec(t), m = /(\d{1,2})(?:[:\s](\d{2}))?\s*(am|pm|in the morning|in the evening|at night)?/.exec(t);
    var h, mn = 0, ap = '';
    if (half) { h = +half[1]; mn = 30; } else if (q) { h = +q[1]; mn = 15; } else if (m) { h = +m[1]; mn = m[2] ? +m[2] : 0; }
    ap = /pm|evening|night/.test(t) ? 'pm' : /am|morning/.test(t) ? 'am' : '';
    if (h == null || h > 23 || mn > 59) return '';
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    return (h < 10 ? '0' : '') + h + ':' + (mn < 10 ? '0' : '') + mn;
  }
  function listen() {
    if (!SR) return;
    if (rec) { rec.stop(); return; }
    stopTalking(); audio();
    rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = true; rec.maxAlternatives = 1; heard = false;
    var kind = say.type, keepType = kind; if (kind !== 'text') say.type = 'text';
    form.classList.add('listening'); say.value = ''; say.placeholder = step === 'dob' ? 'Say your birthday…' : step === 'tob' ? 'Say the time…' : 'Listening…';
    var finalText = '';
    rec.onresult = function (e) { var s0 = ''; for (var i = 0; i < e.results.length; i++) { s0 += e.results[i][0].transcript; if (e.results[i].isFinal) finalText = s0; } say.value = s0; heard = true; };
    rec.onerror = function () { /* ended below */ };
    rec.onend = function () {
      rec = null; form.classList.remove('listening');
      var t = (finalText || say.value || '').trim();
      say.type = keepType; say.value = ''; say.placeholder = keepType === 'text' && chipMode !== 'step' ? 'Ask anything…' : say.placeholder;
      if (!t) { if (chipMode === 'step') setInput(STEPS[step].input, STEPS[step].ph); return; }
      if (chipMode === 'step') {
        if (step === 'dob' || step === 'pdob') { var dv = spokenDate(t); if (!dv) { kText('I heard “' + t + '”. Say it like “21 July 1994”, or type it.', true); setInput('date'); return; } return answerStep(dv, dv); }
        if (step === 'tob') { var tv = spokenTime(t); return answerStep(tv, tv || 'I don’t know'); }
        if (STEPS[step].input === 'none') { var ch = (STEPS[step].chips || []).filter(function (c) { return t.toLowerCase().indexOf(c[0].toLowerCase().split(' ')[0]) >= 0; })[0]; if (ch) return answerStep(ch[1], ch[0]); return; }
        return answerStep(t, t);
      }
      if (RIT) { RIT.el.remove(); RIT = null; chipMode = 'chat'; }
      voiceTurn = true; ask(t);
    };
    try { rec.start(); } catch (e) { rec = null; form.classList.remove('listening'); }
  }
  // the voice: the most natural one the device has, Indian English first
  var VOICE = null;
  function pickVoice() {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || []; if (!vs.length) return null;
    var score = function (v) { var n = v.name.toLowerCase(), l = v.lang.toLowerCase(), s0 = 0;
      if (/en-in/.test(l)) s0 += 6; else if (/en-gb/.test(l)) s0 += 3; else if (/^en/.test(l)) s0 += 2; else return -99;
      if (/premium|enhanced|natural|neural/.test(n)) s0 += 5; if (/google/.test(n)) s0 += 3; if (/rishi|veena|isha|samantha|daniel|serena/.test(n)) s0 += 2;
      if (/compact|espeak|zarvox|whisper|bad news|bells|boing|bubbles|cellos|trinoids|jester|organ|superstar|wobble|albert|fred|junior|kathy|ralph/.test(n)) s0 -= 20; return s0; };
    return vs.slice().sort(function (a, b) { return score(b) - score(a); })[0];
  }
  if (window.speechSynthesis) { speechSynthesis.onvoiceschanged = function () { VOICE = pickVoice(); }; VOICE = pickVoice(); }
  var talkingBtn = null;
  function stopTalking() { if (window.speechSynthesis) speechSynthesis.cancel(); if (talkingBtn) { talkingBtn.classList.remove('on'); talkingBtn.lastChild.textContent = 'Hear it'; talkingBtn = null; } }
  function talk(text, btn) { return; // spoken replies are off until the voice sounds human

    if (!window.speechSynthesis || !text) return;
    stopTalking(); VOICE = VOICE || pickVoice();
    // whole sentences in one go sound less robotic than line by line
    var u = new SpeechSynthesisUtterance(text.replace(/:/g, ',').replace(/\s+/g, ' '));
    if (VOICE) { u.voice = VOICE; u.lang = VOICE.lang; } else u.lang = 'en-IN';
    u.rate = 0.96; u.pitch = 1;
    if (btn) { talkingBtn = btn; btn.classList.add('on'); btn.lastChild.textContent = 'Stop'; }
    u.onend = function () { if (btn && talkingBtn === btn) { btn.classList.remove('on'); btn.lastChild.textContent = 'Hear it'; talkingBtn = null; } };
    speechSynthesis.speak(u);
  }
  // what to say out loud: the verdict, the main reason, the move. Not every paragraph.
  function spoken(res, text) {
    if (text) return text;
    var F = res.facts, head = res.q.kind === 'when' && F.when ? cap1(F.when.replace(/^this month, /, '')) + '.' : res.head;
    return [head, (res.paras || [])[0] || '', 'Do this: ' + res.move].join(' ');
  }
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  function hearButton(d, text) {
    return; // read-aloud is off until it sounds human; you can still speak to kismat
    if (!window.speechSynthesis) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'hear';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg><span>Hear it</span>';
    b.onclick = function () { if (talkingBtn === b) stopTalking(); else talk(text, b); };
    var card = d.querySelector('.card') || d.querySelector('.body'); card.appendChild(b); return b;
  }
  if (SR) { $('mic').hidden = false; $('mic').addEventListener('click', listen); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = say.value; if (!String(v).trim()) return;
    say.value = '';
    if (capture) { var cp = capture; capture = null; say.removeAttribute('inputmode'); return cp.fn(String(v).trim()); }
    if (chipMode === 'step') return answerStep(v, v);
    if (RIT) { RIT.el.remove(); RIT = null; chipMode = 'chat'; }
    ask(v.trim());
  });

  /* ================= menu ================= */
  function renderWho() { var w = $('who'); if (!P.onboarded) { w.hidden = true; return; } w.hidden = false; w.textContent = first(P.name); }
  // install: works offline once loaded, and can live on the home screen
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function () {});
  var installEvt = null, standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
  var THEME = localStorage.getItem('kismat.theme') || 'dark';
  function setTheme(t) {
    THEME = t; localStorage.setItem('kismat.theme', t);
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    var dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('night', dark);
    document.querySelector('meta[name=theme-color]').setAttribute('content', dark ? '#0a0a0a' : '#ffffff');
    var b = $('stTheme'); if (b) b.textContent = { auto: 'Like my phone', dark: 'Dark', light: 'Light' }[t];
  }
  setTheme(THEME);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { setTheme(THEME); });
  $('menuBtn').onclick = $('who').onclick = function () { var ib = document.querySelector('[data-m=install]'); if (ib) ib.hidden = !!standalone; $('menuWho').textContent = P.onboarded ? first(P.name) : 'kismat'; menuStatus(); $('menu').showModal(); };
  // each row says where you stand, so the menu reads at a glance
  function menuStatus() {
    var st = function (id, txt, on) { var e = $(id); if (e) { e.textContent = txt; e.classList.toggle('on', !!on); } };
    try { var C = P.onboarded && chart(); $('menuSub').textContent = C ? C.sun + ' Sun, life path ' + C.lifePath : ''; } catch (e) { $('menuSub').textContent = ''; }
    whoList();
    var saved = !!localStorage.getItem('kismat.token'); st('stAccount', saved ? 'Saved' : 'Not saved', saved);
    var on = !!P.notify && 'Notification' in window && Notification.permission === 'granted'; st('stNotify', on ? 'On' : 'Off', on);
    var Mx = me(), nl = Mx.top.length + Object.keys(Mx.people).length + (Mx.changes ? 1 : 0); st('stYou', Mx.qs ? Mx.qs + ' questions' : 'New', Mx.qs);
    var n = (P.people || []).length; st('stPeople', n ? n + (n === 1 ? ' person' : ' people') : 'No one yet', n);
    st('stClaude', engine() === 'claude' && plHas() ? 'My Claude' : 'kismat, fast', engine() === 'claude' && plHas()); sbReady().then(function (sb) { if (sb && engine() === 'claude') st('stClaude', 'My Claude', true); }).catch(function () {});
  }
  $('brand').onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  $('menu').addEventListener('click', function (e) {
    var mb = e.target && e.target.closest && e.target.closest('[data-m]'), m = mb && mb.dataset.m; if (!m) { if (e.target === $('menu')) $('menu').close(); return; }
    if (m === 'who:new') { $('menu').close(); return switchTo(null, null); }
    if (m.indexOf('who:') === 0) { $('menu').close(); return switchTo(m.slice(4), null); }
    if (m.indexOf('whop:') === 0) { var fp = fromProphexy(m.slice(5)); $('menu').close(); if (fp) switchTo(null, fp); return; }
    $('menu').close();
    if (m === 'account') { $('menu').close();
      if (localStorage.getItem('kismat.token')) { if (confirm('Your readings are saved to ' + (P.email || 'your account') + '. Sign out on this phone? They stay in the account, and signing in again brings them back.')) leaveDevice(); return; }
      return startAccount(null); }
    if (m === 'notify') { $('menu').close(); return enableNotifs(null); }
    if (m === 'install') {
      if (installEvt) { installEvt.prompt(); installEvt = null; $('menu').close(); return; }
      $('menu').close(); var il = /iphone|ipad/i.test(navigator.userAgent) ? 'In Safari, tap the Share button, then “Add to Home Screen”. kismat opens like an app after that.' : 'In your browser’s menu, choose “Install app” or “Add to Home screen”.';
      kText(il, true); logMsg({ t: 'k', s: il }); toBottom(); return; }
    if (m === 'story') { $('menu').close(); leaveHome(); story(true); return; }
    if (m === 'map') { $('menu').close(); if (P.dob) youMap(); return; }
    if (m === 'theme') { var nx = { auto: 'dark', dark: 'light', light: 'auto' }[THEME] || 'auto'; setTheme(nx); return; }
    if (m === 'people') return startAddPerson();
    if (m === 'you') return ask('@you', 'Who am I, so far?');
    if (m === 'clear') { LOG = []; save('kismat.thread', LOG); location.reload(); return; }
    if (m === 'reset') { var signed = !!localStorage.getItem('kismat.token');
      if (!confirm(signed ? 'Start over? This signs ' + first(P.name || 'you') + ' out and forgets them on this phone. Anyone else kept here stays. Everything saved to ' + (P.email || 'your account') + ' stays there.' : 'Start over? This forgets ' + first(P.name || 'you') + ' on this phone (chart, chat and memory), and nothing was saved to an account. Anyone else kept here stays.')) return;
      leaveDevice(); return; }
    if (m === 'claude') {
      // who writes the answers: kismat's own light model (default), or the person's own Claude through Phone Line
      var useClaude = function (how) { localStorage.setItem('kismat.engine', 'claude'); kText('Answers are now written by your Claude' + (how ? ' ' + how : '') + '. Tap “Answers by” again to go back to kismat’s fast one.', true); toBottom(); };
      sbReady().then(function (sb) {
        if (engine() === 'claude' && (sb || plHas())) { localStorage.setItem('kismat.engine', 'light'); kText('Answers are now written by kismat: fast, and nothing to set up. Tap “Answers by” again to use your own Claude.', true); toBottom(); return; }
        if (sb || plHas()) return useClaude(plHas() && !sb ? 'through Phone Line' : '');
        if (window.claude && window.claude.isRelay) return window.claude.request({ method: 'claude_connect', params: { models: ['claude-sonnet-5', 'claude-haiku-4-5'], reason: 'Word your kismat answers' } }).then(function () { useClaude(''); });
        kText('To use your own Claude: tell it “call” and the number that appears at the bottom, then type the code it gives you.', true);
        return plGet().then(function (l) { return l.connect(); }).then(function () { useClaude('through Phone Line'); })
          .catch(function (er) { kText('That didn’t connect (' + String(er && er.message || er).slice(0, 80) + '). Answers stay with kismat’s fast one.', true); });
      });
    }
  });

  /* ================= start ================= */
  // the history comes back in pieces: the last few conversations, and the rest behind "Earlier" so the page stays light
  var SHOWN = 40;
  function replay() {
    // open on today: what you did today (at least the last few), everything older behind "Earlier"
    var t0 = new Date(); t0.setHours(0, 0, 0, 0); var ft = LOG.length;
    for (var j = LOG.length - 1; j >= 0 && LOG[j].at && LOG[j].at >= t0.getTime(); j--) ft = j;
    var from = Math.max(0, LOG.length - SHOWN, Math.min(ft, LOG.length - 6));
    // today's prediction always opens with you: everything else today hangs off it
    for (var di = LOG.length - 1; di >= 0 && di >= LOG.length - 160; di--) if (LOG[di].t === 'day' && LOG[di].d === tk()) { from = Math.min(from, di); break; }
    if (from > 0) {
      var eb = document.createElement('button'); eb.type = 'button'; eb.className = 'earlier'; eb.textContent = 'Earlier with kismat'; thread.appendChild(eb);
      eb.addEventListener('click', function () {
        var to = from; from = Math.max(0, from - SHOWN);
        var se = document.scrollingElement, h0 = se.scrollHeight, mark = thread.lastChild;
        replayRange(from, to);
        var added = []; for (var n = mark.nextSibling; n; n = n.nextSibling) added.push(n);
        var frag = document.createDocumentFragment(); added.forEach(function (n) { frag.appendChild(n); }); thread.insertBefore(frag, eb.nextSibling);
        var seps = added.filter(function (n) { return n.classList && n.classList.contains('daysep') && n.parentNode; }), lastSep = seps[seps.length - 1], nx = added[added.length - 1].nextElementSibling;
        if (lastSep && nx && nx.classList.contains('daysep') && nx.dataset.day === lastSep.dataset.day) nx.remove();   // the same day continues: one label
        se.scrollTop += se.scrollHeight - h0;
        if (!from) eb.remove();
      });
    }
    replayRange(from, LOG.length);
  }
  // the chat is split by day, so scrolling up it is clear what was said when: Today, Yesterday, then the date
  var shownDay = '', replaying = false;
  function dayName(k) { var t = tk(), y = tk(new Date(Date.now() - 864e5)); if (k === t) return 'Today'; if (k === y) return 'Yesterday';
    var d = new Date(k + 'T12:00'), same = d.getFullYear() === new Date().getFullYear();
    return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' ' + d.getDate() + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getMonth()] + (same ? '' : ' ' + d.getFullYear()); }
  // while you read an older day, its name shows under the title; at Today it stays out of the way
  (function () { var raf = 0, br = $('brand'); if (!br) return;
    addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; var at = '', seps = thread.querySelectorAll('.daysep');
      for (var i = 0; i < seps.length; i++) { if (seps[i].getBoundingClientRect().top <= 90) at = seps[i].textContent; else break; }
      if (at && at !== 'Today' && TABS && !HOME) br.dataset.day = at; else delete br.dataset.day; }); }, { passive: true }); })();
  function daySep(k) { var e = document.createElement('div'); e.className = 'daysep'; e.dataset.day = k; e.innerHTML = '<span>' + dayName(k) + '</span>'; return e; }
  if (window.MutationObserver) new MutationObserver(function (list) {
    if (replaying) return; var t = tk(); if (shownDay === t) return;
    for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) { var n = list[i].addedNodes[j];
      if (n.nodeType === 1 && n.parentNode === thread && n.classList.contains('msg')) { shownDay = t; thread.insertBefore(daySep(t), n); return; } }
  }).observe(thread, { childList: true });
  function replayRange(a, b) {
    replaying = true; var day0 = '';
    LOG.slice(a, b).forEach(function (m) {
      if (m.at) { var dk = tk(new Date(m.at)); if (dk !== day0) { day0 = dk; thread.appendChild(daySep(dk)); } }
      if (m.t === 'me') meText(m.s);
      else if (m.t === 'k' && /^A (\w+), life path (\d+)\. I can already see a lot\.$/.test(m.s)) { var mm = /^A (\w+), life path (\d+)/.exec(m.s); birthReveal(mm[1], mm[2], false); }
      else if (m.t === 'pans') { var pc = predCard(m.k, m.s); if (m.d && m.d !== tk()) pc.dataset.d = m.d; else if (!m.d) pc.dataset.d = ''; }
      else if (m.t === 'amore') { var lq = [].slice.call(thread.querySelectorAll('.msg.qaS[data-more]')).pop(), am = ansMore(m.m, m.ctx); if (lq) lq._more = am; }
      else if (m.t === 'k' && m.ctx && m.ctx.kind === 'pred' && /^(why|when|who|do)$/.test(m.ctx.asked || '')) predCard(m.ctx.asked, m.s);
      else if (m.t === 'k') kText(m.s, false, m.ctx, m.lead);
      else if (m.t === 'ask') obOrb(scene(m.pic || 'trails', '<div class="big">' + esc(m.s) + '</div>'), m.pic || 'trails');
      else if (m.t === 'today') todayCard(false, m.tomorrow ? new Date(m.d + 'T12:00') : (m.d === tk() ? undefined : new Date(m.d + 'T12:00')));
      else if (m.t === 'numbers') numbersCard();
      else if (m.t === 'you') youCard(false);
      else if (m.t === 'past') lookBack(false);
      else if (m.t === 'pair') pairCard(m.i, false);
      else if (m.t === 'goal') { var g0 = goalById(m.id); if (g0) goalCard(g0, false); }
      else if (m.t === 'goals') goalsCard();
      else if (m.t === 'journals') journalsCard();
      else if (m.t === 'vision') visionCard(false);
      else if (m.t === 'med') meditateCard(false);
      else if (m.t === 'week') { if (m.d === tk()) weekCard(false); }
      else if (m.t === 'people') peopleBoard();
      else if (m.t === 'tarot') tarotCard(m.topic, m.d, null, m.q || '');
      else if (m.t === 'ans') { var res = O.compose(chart(), m.q); var hit = res && O.cached(chart().pid, res.key); if (res) { res.asked = m.q; res.memo = m.memo || ''; answerCard(res, hit && hit.text, hit && hit.src, false); linkPred(m.pl); } }
      else if (m.t === 'day') dayBlock(m.d, false);
      else if (m.t === 'pmore' && m.d !== tk()) predMore(new Date(m.d + 'T12:00')).dataset.d = m.d; else if (m.t === 'pmore') predMore(m.d === tk() ? undefined : new Date(m.d + 'T12:00'));
    });
    // a day label with nothing under it is dropped; the newest day drawn is where live messages carry on from
    [].slice.call(thread.querySelectorAll('.daysep')).forEach(function (e) { var n = e.nextElementSibling; if (!n || n.classList.contains('daysep')) e.remove(); });
    if (b === LOG.length && day0) shownDay = day0;
    replaying = false;
      }
  // right now: a fresh feed each time you open, built from this hour, today's sky, your goals, your people
  function hrs(t) { var m = /(\d+):(\d+)/.exec(t || ''); return m ? +m[1] + m[2] / 60 : null; }
  function feedItems() {
    var Dr = dayRead(), R = Dr.R; if (!R) return [];
    var now = new Date(), h = now.getHours() + now.getMinutes() / 60, it = [], seed = O._fnv(chart().pid + tk() + '|' + Math.floor(h / 3));
    var rk = (R.lucky.rahu || '').split('–').map(hrs), bh = (R.lucky.hour || '').split('–').map(hrs);
    if (rk[0] != null && h >= rk[0] && h < rk[1]) it.push({ k: 'now', top: 'Right now', line: 'Rahu Kaal until ' + R.lucky.rahu.split('–')[1] + '. Start nothing new until then.', go: ['@today', 'What’s today like?'] });
    else if (bh[0] != null && h < bh[0]) it.push({ k: 'now', top: 'Coming up', line: 'Your best hour is ' + R.lucky.hour + ', the hour of ' + R.lucky.hourLord + '. Save it for ' + R.lucky.hourFor + '.', go: ['@today', 'What’s today like?'] });
    else if (bh[0] != null && h < bh[1]) it.push({ k: 'now', top: 'Right now', line: 'This is your best hour, until ' + R.lucky.hour.split('–')[1] + '. Use it for ' + R.lucky.hourFor + '.', go: ['@today', 'What’s today like?'] });
    else if (R.avoid && R.avoid[0]) it.push({ k: 'now', top: 'Still today', line: 'Avoid ' + R.avoid[0].replace(/ \(Rahu Kaal\)$/, '') + '.', go: ['@today', 'What’s today like?'] });
    var cd = T.draw(seed, 1)[0];
    it.push({ k: 'card', top: ['This morning’s card', 'This afternoon’s card', 'Tonight’s card'][h < 12 ? 0 : h < 18 ? 1 : 2], line: T.title(cd) + '. ' + String(T.meaning(cd)).split(/[.;]/)[0] + '.', img: T.img(cd.card || cd), go: ['@tarot', 'Draw a card'] });
    var ar = R.areas.slice().sort(function (a, b) { return b.score - a.score; }), hi = ar[0], lo = ar[ar.length - 1];
    it.push({ k: 'area', top: 'Lean on', line: hi.name + ' is at ' + hi.score + ' today. ' + (lo.score <= 2 ? 'Go easy on ' + lo.name.toLowerCase() + '.' : 'Nothing is low.'), go: ['@today', 'What’s today like?'] });
    var gs = (P.goals || []).filter(function (g) { var pl = PLAN[g.topic] || PLAN.life; return g.step < pl.length; });
    if (gs.length) { var g = gs[seed % gs.length]; it.push({ k: 'goal', top: cap(g.text.replace(/\.$/, '')), line: 'Next: ' + goalStep(g).charAt(0).toLowerCase() + goalStep(g).slice(1) + '.', go: ['@gopen:' + g.id, cap(g.text)] }); }
    if ((P.people || []).length) { var pp = P.people[seed % P.people.length], n = first(pp.name); it.push({ k: 'person', top: n, line: 'Love is at ' + (R.areas.filter(function (a) { return a.k === 'love'; })[0] || { score: 3 }).score + ' today. A good day to ' + ['message ' + n + ' first', 'ask ' + n + ' how they really are', 'make a plan with ' + n][seed % 3] + '.', go: ['How are things with ' + n + ' today?', 'How are things with ' + n + ' today?'] }); }
    var C = chart(); if (C.msign) it.push({ k: 'moon', top: C.fr > 0.95 ? 'Full Moon' : C.fr < 0.05 ? 'New Moon' : 'The Moon', line: (C.fr > 0.95 ? 'Full tonight, in ' : C.fr < 0.05 ? 'New tonight, in ' : 'In ') + C.msign + ': ' + (MOONSAYS[C.msign] || 'the day turns inward') + '.', go: ['@today', 'What’s today like?'] });
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var mine = LOG.filter(function (m) { return m.t === 'me' && m.s && m.s.charAt(0) !== '@' && m.at && m.at >= t0.getTime() && Date.now() - m.at > 36e5 && /\?$/.test(m.s.trim()); }).pop();
    if (mine) it.push({ k: 'again', top: 'Earlier you asked', line: '“' + mine.s.trim() + '” The hour has turned since. Ask again?', go: [mine.s.trim(), mine.s.trim()] });
    var stk = streak(); if (stk >= 2) it.push({ k: 'streak', top: 'Day ' + stk, line: stk + ' days in a row with kismat. ' + (stk >= 7 ? 'This is a habit now.' : 'Keep it going tomorrow.'), go: ['@past', 'Look back at my years'] });
    it.push({ k: 'journal', top: 'Journal', line: h < 12 ? 'What do you want from today?' : h < 18 ? 'How is the day going, really?' : 'What went right today?', go: ['@journal', 'Journal'] });
    var opens = (P.opens && P.opens.d === tk()) ? P.opens.n : 1, r = opens % it.length;
    return it.slice(r).concat(it.slice(0, r));
  }
  // each feed card has its own nebula plate (art/feed), chosen by what the card is about
  var FEED_ART = { now: 'now', light: 'now', moon: 'moon', card: 'card', goal: 'goal', person: 'person', streak: 'streak', luck: 'streak', area: 'area', chart: 'area', career: 'area', self: 'area', me: 'area', jupiter: 'area',
    again: 'again', check: 'again', journal: 'journal', violet: 'journal' };
  function feedArt(k) { return '<img class="fart" src="art/feed/' + (FEED_ART[k] || 'now') + '.webp" alt="" loading="lazy">'; }
  function feedCard() {
    var it = feedItems(); if (!it.length) return null;
    // a prediction whose day has come goes first: did it happen?
    try { var ck = window.KMem && KMem.due()[0]; if (ck) { var dd = new Date(ck.at); it.unshift({ k: 'check', id: ck.id, top: 'Did it happen?',
      line: 'On ' + dd.getDate() + ' ' + MONTHS[dd.getMonth()] + ' you asked “' + ck.data.q + '” and I said: ' + ck.data.head, go: ['', ''] }); } } catch (e) {}
    var opens = (P.opens && P.opens.d === tk()) ? P.opens.n : 1, h = new Date().getHours();
    var head = opens > 2 ? 'Back again. Here’s what’s new.' : h < 12 ? 'This morning.' : h < 18 ? 'This afternoon.' : 'Tonight.';
    var html = '<div class="card"><div class="big">' + esc(head) + '</div><div class="feed">' + it.map(function (x, i) {
      if (x.k === 'check') return '<div class="fd fd-check" data-pred="' + esc(x.id) + '" style="--i:' + i + '">' + feedArt('check') + '<span>' + esc(x.top) + '</span><b>' + esc(x.line) + '</b>' +
        '<i class="ck"><button type="button" data-said="yes">It did</button><button type="button" data-said="notyet">Not yet</button><button type="button" data-said="no">It didn’t</button></i></div>';
      return '<button type="button" class="fd fd-' + x.k + '" data-go="' + esc(x.go[0]) + '" data-label="' + esc(x.go[1]) + '" style="--i:' + i + '">' + feedArt(x.k) +
        '<span>' + esc(x.top) + '</span><b>' + esc(x.line) + '</b></button>'; }).join('') + '</div></div>';
    var d = scene('hourglass', html, { kind: 'feed' }, 'arrive');
    d.querySelector('.feed').addEventListener('click', function (ev) {
      var said = ev.target.closest('[data-said]');
      if (said) { var card = said.closest('.fd-check'), w = said.dataset.said; KMem.outcome(card.dataset.pred, w); buzz(w === 'yes' ? 24 : 10);
        var sc = KMem.score(); card.classList.add('done');
        card.innerHTML = '<span>' + (w === 'yes' ? 'Noted' : w === 'no' ? 'Noted, honestly' : 'I’ll ask again next week') + '</span><b>' + (w === 'notyet' ? 'Some things take longer than the sky says.' : sc.of ? 'That makes me right ' + sc.yes + ' of ' + sc.of + ' times for you.' : 'Thank you. I learn from this.') + '</b>';
        return; }
      var b = ev.target.closest('.fd'); if (!b || !b.dataset.go) return; leaveHome(); ask(b.dataset.go, b.dataset.label); });
    return d;
  }
  // the story: who kismat is, the names of fate, whether it is fixed, and the belief that you can live the life you picture; one frame per screen
  var NAMES = [['Fate', 'What is set before you arrive.'], ['Destiny', 'Where you are headed, if you keep walking.'], ['Luck', 'The part nobody can plan.'], ['Fortune', 'Luck that decides to stay.'],
    ['Karma', 'What you give, coming back around.'], ['Prophecy', 'A future, said out loud.'], ['Qismat', 'Urdu and Arabic: your share, the part portioned to you.'], ['Bhagya', 'Sanskrit: what you have been given.'],
    ['Maktub', 'Arabic: it is written.'], ['Providence', 'Being looked after, even when you cannot see it.'], ['Kismet', 'The same word, carried into English.'], ['Naseeb', 'Hindi and Urdu: what was meant to reach you.']];
  var DREAMS = [['Work I love', 'I want work I love'], ['Real love', 'I want to find real love'], ['Money that lasts', 'I want money that lasts'],
    ['A new city', 'I want to move to a new city'], ['Peace of mind', 'I want peace of mind'], ['To make something', 'I want to make something of my own']];
  function story(fresh) {
    var lp = 7; try { if (P.dob) lp = chart().lifePath || lp; } catch (e) {}
    var cta = P.onboarded ? '<button type="button" class="st-go" data-go="ask">Ask me anything</button>' : '<button type="button" class="st-go" data-go="start">Begin with your name</button>';
    var F = [
      ['art/sky/sky.jpg', 'I am your kismat.', 'Every language has a word for me. Spin them.', '<p class="st-name" aria-live="polite"><b>' + NAMES[0][0] + '</b><span>' + NAMES[0][1] + '</span></p>'],
      ['art/sky/saturn.jpg', 'Is your life already written?', 'Half the world says yes. The other half says you write it. Both have been right about you.', '<div class="st-fate"><input type="range" min="0" max="100" value="50" aria-label="How much of your life is written"><div class="st-ends"><span>Written</span><span>Mine to write</span></div><p class="st-says">Slide it. Where do you stand?</p></div>'],
      ['art/sky/sun.jpg', 'It is both.', 'The sky is the river. You are the boat. I can tell you where the current runs fast, where the rocks are, and when to row.', ''],
      ['', 'I read you three ways.', 'The stars for when. Your numbers for how you move. The cards for what you feel and have not said yet.',
        '<div class="st-three"><span>Stars</span><span>Numbers</span><span>Cards</span></div>'],
      ['art/sky/venus.jpg', 'Then I walk with you.', 'Tell me the life you want. Each morning I give you one step toward it, and the day it is easiest to take.', '<div class="jopts st-dream">' + DREAMS.map(function (d, k) { return '<button type="button" class="jopt" style="--i:' + k + '" data-k="' + k + '">' + d[0] + '</button>'; }).join('') + '</div><p class="st-says st-dsays"></p>'],
      ['art/sky/jupiter.jpg', 'The life you picture is already looking for you.', '', cta]
    ];
    var w = document.createElement('section'); w.className = 'story';
    w.innerHTML = F.map(function (f) {
      var w3 = !!(window.KWorld), above = /st-three/.test(f[3]) ? f[3] : '', below = above ? '' : f[3];
      if (w3) f = [''].concat(f.slice(1));
      return '<div class="frame">' + (f[0] ? '<img class="st-glow" src="' + f[0] + '" alt="">' : '') + '<div class="st-in">' + above +
        '<h2 class="st-h">' + f[1] + '</h2>' + (f[2] ? '<p class="st-p">' + f[2] + '</p>' : '') + below + '</div></div>';
    }).join('');
    [].forEach.call(w.querySelectorAll('.st-h, .st-p'), function (el) { deblur(el); });
    thread.appendChild(w);
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('in'); }); }, { threshold: 0.45 });
    [].forEach.call(w.querySelectorAll('.frame'), function (f) { io.observe(f); });
    // the fate slider: you say how much is written, kismat answers
    var fr = w.querySelector('.st-fate input'), fs = w.querySelector('.st-fate .st-says');
    if (fr) fr.addEventListener('input', function () { var v = +fr.value; fr.style.setProperty('--v', v + '%');
      fs.textContent = v < 25 ? 'Then I will show you what is written, and the gaps in it. There are always gaps.' : v > 75 ? 'Good. You row. I will still tell you where the current runs.' : 'Most people land here. So do I.'; });
    // pick the life you want: it becomes your first goal (now if you are signed up, or the moment you are)
    [].forEach.call(w.querySelectorAll('.st-dream .jopt'), function (b) { b.addEventListener('click', function () {
      [].forEach.call(w.querySelectorAll('.st-dream .jopt'), function (x) { x.classList.toggle('on', x === b); });
      var d = DREAMS[+b.dataset.k], ds = w.querySelector('.st-dsays');
      if (P.onboarded && P.dob) { if (!(P.goals || []).some(function (g) { return g.text === d[1]; })) makeGoal(d[1]); ds.textContent = 'Kept as your goal. Your first step is waiting in Goals.'; }
      else { P.dream = d[1]; persist(); ds.textContent = 'Kept. It becomes your first goal once I know your birthday.'; }
    }); });
    [].forEach.call(w.querySelectorAll('.st-go'), function (b) { b.addEventListener('click', function () { say.focus(); if (b.dataset.go === 'ask') leaveHome(); toBottom(); }); });
    if (fresh) setTimeout(function () { w.scrollIntoView({ behavior: 'smooth' }); }, 60);
    return w;
  }
  function hero() {
    var h = document.createElement('section'); h.className = 'hero';
    h.innerHTML = '<div class="echo" aria-hidden="true">Kismat. Fate. Destiny. Luck. Fortune.</div><div class="swirl"></div>' +
      '<div class="say"><h1 class="big">Hi, I’m kismat.</h1><p>Kismat means fate. I read yours from your stars, numbers and cards, and help you change it.</p></div>';
    thread.appendChild(h); swirl(h.querySelector('.swirl'));
    // the 3D world behind the opening (day and night): real glass orbs instead of pictures, the names on a ring, a camera that travels with the story
    if (window.KWorld) {
      var oq = document.createElement('button'); oq.type = 'button'; oq.className = 'orb-q'; oq.innerHTML = '<i></i><span></span>'; h.appendChild(oq);
      oq.addEventListener('click', function () { var q = oq.dataset.q; if (q) { leaveHome(); ask(q, q); } });
      var lp = 7; try { if (P.dob) lp = chart().lifePath || lp; } catch (e) {}
      KWorld.mount({ textSwirl: true, orbs: SWIRL_Q, names: NAMES, number: lp,
        onAsk: function (q) { leaveHome(); ask(q, q); },
        onOrb: function (q) { if (!q) return; var c = (SWIRL_Q.filter(function (x) { return x[0] === q; })[0] || [])[1] || 'sky'; oq.dataset.q = q; oq.style.setProperty('--c', 'var(--' + c + ')');
          var sp = oq.querySelector('span'); oq.classList.remove('swap'); void oq.offsetWidth; oq.classList.add('swap'); sp.textContent = q; },
        onName: function (i) { [].forEach.call(document.querySelectorAll('.st-name'), function (el) { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
          el.innerHTML = '<b>' + esc(NAMES[i][0]) + '</b><span>' + esc(NAMES[i][1]) + '</span>'; }); } });
    }
  }

  // today's four scores fill in when they come into view: the bars grow, the numbers count up
  (function () {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; io.unobserve(e.target); var m = e.target;
      if (m.classList.contains('week')) { var bt = m.querySelector('.best'); setTimeout(function () { m.scrollTo({ left: bt.offsetLeft - (m.clientWidth - bt.offsetWidth) / 2, behavior: 'smooth' }); }, 450); return; }
      m.classList.add('lit');
      [].forEach.call(m.querySelectorAll('b'), function (b, i) { var to = parseInt(b.textContent, 10); if (!(to > 0)) return; var n = 0; b.textContent = '0';
        setTimeout(function step() { n++; b.textContent = n; if (n < to) setTimeout(step, 90); }, 200 + i * 120); }); }); }, { threshold: 0.6 });
    // a looser watch for the week: centre your best day as soon as a quarter of the row shows
    var wio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; var m = e.target, bt = m.querySelector('.best');
      // keep watching until the slide sticks: a card still settling can drop the first one
      setTimeout(function () { m.scrollTo({ left: bt.offsetLeft - (m.clientWidth - bt.offsetWidth) / 2, behavior: 'smooth' }); setTimeout(function () { wio.unobserve(m); if (m.scrollLeft <= 10 && !m.dataset.tries) { m.dataset.tries = 1; wio.observe(m); } else if (m.scrollLeft <= 10 && m.dataset.tries < 6) { m.dataset.tries++; wio.observe(m); } }, 900); }, 350); }); }, { threshold: 0.25 });
    window.__kwio = wio;
    // your week as a row of tiles you swipe through; the ones off-centre turn away in depth
    function flow(w) {
      if (w.dataset.flow) return; w.dataset.flow = 1; w.classList.add('flow');
      var tiles = [].slice.call(w.children), raf = 0;
      function paint() { raf = 0; var r = w.getBoundingClientRect(), mid = r.left + r.width / 2, near = null; clearTimeout(w._st); w._st = setTimeout(function () { if (near && w.scrollLeft > 4) wkShow(w, near[1]); }, 90);
        tiles.forEach(function (t) { var q = t.getBoundingClientRect(), d = (q.left + q.width / 2 - mid) / q.width, a = Math.max(-1.6, Math.min(1.6, d));
          if (!near || Math.abs(d) < near[0]) near = [Math.abs(d), t];
          t.style.transform = 'rotateY(' + (-a * 24).toFixed(1) + 'deg) translateZ(' + (-Math.abs(a) * 40).toFixed(0) + 'px) scale(' + (1 - Math.min(0.12, Math.abs(a) * 0.06)).toFixed(3) + ')'; t.style.opacity = (1 - Math.min(0.45, Math.abs(a) * 0.18)).toFixed(2); }); }
      w.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
      var best = w.querySelector('.best');
      if (w.querySelector('.best')) wio.observe(w);
      paint();
    }
    new MutationObserver(function (ms) { ms.forEach(function (mu) { [].forEach.call(mu.addedNodes, function (nd) { if (nd.querySelectorAll) [].forEach.call(nd.querySelectorAll('.week'), flow); }); }); }).observe(thread, { childList: true });
    thread.addEventListener('click', function (ev) { var b = ev.target.closest('.gdone'); if (!b || b.disabled) return; b.disabled = true; ask('@gdone:' + b.getAttribute('data-g'), 'Done it'); });
    new MutationObserver(function (ms) { ms.forEach(function (mu) { [].forEach.call(mu.addedNodes, function (nd) { if (!nd.querySelectorAll) return; [].forEach.call(nd.querySelectorAll('.gsteps'), function (r) {
      var c = r.children[+r.dataset.cur]; if (c) requestAnimationFrame(function () { r.scrollLeft = c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2; }); }); }); }); }).observe(thread, { childList: true });
    thread.addEventListener('click', function (ev) { var t = ev.target.closest('.gtile'); if (!t) return; var g = goalById(t.getAttribute('data-g')); if (g) ask('@gopen:' + g.id, cap(g.text)); });
    new MutationObserver(function (ms) { ms.forEach(function (mu) { [].forEach.call(mu.addedNodes, function (nd) { if (nd.querySelectorAll) [].forEach.call(nd.querySelectorAll('.m4:not(.lit)'), function (m) { io.observe(m); }); }); }); })
      .observe(thread, { childList: true });
  })();

  /* ================= three tabs (system A, night black): Today, Ask, You. One flat card style, no decoration ================= */
  var TABS = false, TAB = 'today';
  var PYWORD = { 1: 'a year of starting', 2: 'a year of patience', 3: 'a year of saying it', 4: 'a year of building', 5: 'a year of change', 6: 'a year of home and care', 7: 'a year of insight', 8: 'a year of money and power', 9: 'a year of endings', 11: 'a year of insight', 22: 'a year of building big' };
  function span(t) { return String(t || '').replace(/\s*[–-]\s*/, ' to '); }
  function rows(list) { return '<dl class="xa-rows">' + list.filter(Boolean).map(function (r) { return '<div' + (r[2] ? ' data-go="' + esc(r[2]) + '" data-label="' + esc(r[0]) + '" role="button" tabindex="0"' : '') + '><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>'; }
  // real photographs from the newest Webb and Hubble releases; one a day, named and credited under the card
  var STILLS = [
    ['carina-planetary', 'a dying star in the Carina Nebula', 'Webb', '3 Dec 2026', 'ESA/Webb, NASA & CSA, M. Reiter'],
    ['cats-head', 'the Cat’s Head Nebula', 'Webb', '29 Oct 2026', 'NASA, ESA, CSA, STScI, J. DePasquale'],
    ['carina-protostar', 'a newborn star in the Carina Nebula', 'Webb', '3 Dec 2026', 'ESA/Webb, NASA & CSA, M. Reiter'],
    ['cas-a', 'Cassiopeia A, what is left of an exploded star', 'Webb', '23 Nov 2026', 'NASA, ESA, CSA, T. Temim, R. Arendt, D. Milisavljevic'],
    ['superbubble', 'a star nursery in the Large Magellanic Cloud', 'Hubble', '3 Sep 2026', 'ESA/Hubble & NASA, D. Gouliermis'],
    ['carina-stars', 'the heart of the Carina Nebula', 'Webb', '3 Dec 2026', 'ESA/Webb, NASA & CSA, M. Reiter'],
    ['ngc7129', 'the young star cluster NGC 7129', 'Webb', '6 Oct 2026', 'NASA, ESA, CSA, STScI, A. Pagan'],
    ['cluster', 'the star cluster Messier 30', 'Hubble', '5 Nov 2026', 'ESA/Hubble & NASA, M. Libralato, G. Piotto, A. Sarajedini'],
    ['carina-pillars', 'pillars of gas in the Carina Nebula', 'Webb', '3 Dec 2026', 'ESA/Webb, NASA & CSA, M. Reiter'],
    ['n159', 'the nebula N159', 'Webb', '22 Oct 2026', 'ESA/Webb, NASA & CSA, E. Sabbi, M. Zamani'],
    ['ngc4394', 'the galaxy NGC 4394', 'Hubble', '24 Nov 2026', 'ESA/Hubble & NASA, E. Peng, D. Thilker, MAUVE-HST Team'],
    ['carina-globule', 'a young star in the Carina Nebula', 'Webb', '3 Dec 2026', 'ESA/Webb, NASA & CSA, M. Reiter'],
    ['spiral', 'the galaxy NGC 4698', 'Hubble', '18 Sep 2026', 'ESA/Hubble & NASA, D. Thilker, MAUVE-HST Team']
  ];
  function stillFor(d) { d = d || new Date(); return STILLS[Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() / 864e5) % STILLS.length]; }
  function clock(t) { var m = /(\d+):(\d+)/.exec(t || ''); if (!m) return ['', '']; var h = +m[1]; return [(h % 12 || 12) + (+m[2] ? ':' + m[2] : ''), h < 12 ? 'am' : 'pm', h]; }
  function hours(r) { var p = String(r || '').split(/\s*[–-]\s*/), a = clock(p[0]), b = clock(p[1]); if (!a[0] || !b[0]) return span(r); return a[0] + (a[1] !== b[1] ? ' ' + a[1] : '') + ' to ' + b[0] + ' ' + b[1]; }
  function pdRows(list) { return '<div class="pd-rows">' + list.filter(Boolean).map(function (r) { return '<div class="pd-row"><img src="art/spot/' + r[0] + '.webp?v=1" alt="" width="52" height="52" loading="lazy"><p><span>' + esc(r[1]) + '</span>' + (r[3] ? '<i style="background:' + esc(r[3]) + '"></i>' : '') + esc(r[2]) + '</p></div>'; }).join('') + '</div>'; }
  function dayHtml(date, full, other) {
    var Dr = dayRead(date), C = Dr.C, R = Dr.R, now = date || new Date(), Pd = dayPrediction(Dr), st = stillFor(now);
    if (full && !other) { try { window.KMem && KMem.daily && KMem.daily(Pd.day, Pd.text, Pd.area); } catch (e) {} }
    if (other) { var dw = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 864e5) ; var wk = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()], near = Math.abs(dw) < 7, dn = dw === 1 ? 'tomorrow night' : near ? wk + ' night' : 'the night of ' + now.getDate() + ' ' + MONTHS[now.getMonth()]; dw = dw === 1 ? 'tomorrow' : near ? 'on ' + wk : 'on ' + now.getDate() + ' ' + MONTHS[now.getMonth()];
      Pd = { text: Pd.text.replace(/\btoday\b/gi, dw).replace(/\btonight\b/gi, dn), why: Pd.why.replace(/\btoday\b/gi, dw), day: Pd.day, area: Pd.area }; }
    var moon = 'Moon in ' + C.msign + ', ' + (C.fr > 0.95 || C.fr < 0.05 ? (C.fr < 0.05 ? 'new' : 'full') : C.waxing ? 'waxing' : 'waning');
    var html = '<article class="pd-card' + (full ? '' : ' pd-old') + (other ? ' pd-other' : '') + '"' + (full && !other ? ' data-go="@pmore" data-label="Tell me more" role="button" tabindex="0"' : '') + ' style="background-image:url(art/nasa/' + st[0] + '.webp?v=1)"><p class="pd-date">' + DAYS[now.getDay()] + ' ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '</p><h1 class="pd-say">' + esc(Pd.text) + '</h1><p class="pd-why">' + esc(Pd.why) + ' ' + esc(moon) + '.</p>' + (full && !other ? '<p class="pd-go">Tell me more</p>' : '') + '</article>';
    if (other) html = html.replace(/ data-go="[^"]*" data-label="[^"]*" role="button" tabindex="0"/g, '');
    if (!full) return html;
    html += '<p class="pd-credit">The photo is ' + esc(st[1]) + ', taken by ' + st[2] + ' and released ' + st[3] + '. ' + esc(st[4]) + '.</p>';
    var card = function (cls, pic, title, inner, go) { return '<section class="pd-box ' + cls + '"' + (go ? ' data-go="' + go[0] + '" data-label="' + go[1] + '" role="button" tabindex="0"' : '') + '><header><h2>' + title + '</h2><img src="art/spot/' + pic + '.webp?v=1" alt="" width="60" height="60"></header>' + inner + (go ? '<p class="pd-go">' + go[2] + '</p>' : '') + '</section>'; };
    if (other) { var card0 = card; card = function (a, b, c, d) { return card0(a, b, c, d); }; }
    var list = function (a) { return '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
    if (R) {
      var bh = hours(R.lucky.hour), rk = hours(R.lucky.rahu), uniq = function (a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); };
      var dos = uniq((R.dos || []).map(function (x) { return cap(x.split(';')[0]); }).concat(['Save your big ask for around ' + bh, 'Wear something ' + R.lucky.colour.toLowerCase()])).slice(0, 3);
      var av = (R.avoid || []).filter(function (x) { return !/\d:\d/.test(x); }).map(function (x) { return cap(x.split(';')[0]); });
      // one point per kind of thing: never three ways of saying "don't start"
      var kindOf = function (x) { return /\d/.test(x) ? 'time' : /^travel/i.test(x) ? 'travel' : /\b(new|start\w*|launch\w*|beginnings?|first dates?)\b/i.test(x) ? 'start' : /\b(sign\w*|promis\w*|contracts?)\b/i.test(x) ? 'sign' : x; }, seen = {};
      var donts = uniq([av[0], av[1], 'Big decisions around ' + rk, 'Travelling ' + R.lucky.noTravel].concat(av.slice(2), ['Replying while you are annoyed', 'Lending money today'])).filter(function (x) { var k = kindOf(x); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 3);
      html += card('pd-do', 'do', 'Do', list(dos), ['@pdo', 'What should I do today?', 'How to use these']);
      html += card('pd-dont', 'avoid', 'Avoid', list(donts), ['@pavoid', 'Why avoid these?', 'Why these']);
      html += card('pd-hour', 'hour', 'Best hour', '<p class="pd-num">' + esc(bh) + '</p><p>Roughly. Good for ' + esc(R.lucky.hourFor) + '.</p>', ['@pwhen', 'When today?', 'More on timing']);
      html += '<section class="pd-box pd-luck" data-go="@plucky" data-label="Why these lucky things?" role="button" tabindex="0"><header><h2>Lucky today</h2></header><div class="pd-three"><div><i style="background:' + esc(R.lucky.hex) + '"></i><b>' + esc(cap(R.lucky.colour)) + '</b><span>Colour</span></div><div><em>' + esc(R.lucky.number) + '</em><b>' + esc(['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][R.lucky.number] || String(R.lucky.number)) + '</b><span>Number</span></div><div><img src="art/spot/stone.webp?v=1" alt="" width="60" height="60"><b>' + esc(cap(R.lucky.stone || '')) + '</b><span>Stone</span></div></div>' + (other ? '' : '<p class="pd-go">Why these</p>') + '</section>';
      if (other) html = html.replace(' data-go="@plucky" data-label="Why these lucky things?" role="button" tabindex="0"', '').replace('<h2>Lucky today</h2>', '<h2>Lucky ' + dw + '</h2>').replace('>Tonight<', '>' + cap(dn) + '<');
    }
    html += card('pd-night', 'moon', other ? cap(dn) : 'Tonight', '<p>' + esc(cap(String((R && R.night) || MOONSAYS[C.msign] || 'the day turns inward').replace(/\btonight\b/g, other ? dn : 'tonight'))) + '.</p>', ['@pnight', 'What about tonight?', 'More on tonight']);
    return html;
  }
  function linkPred(t) { if (!t) return; var c = thread.lastElementChild, b = c && (c.querySelector('.ts-body') || (c.classList.contains('qaT') ? null : c.querySelector('.body'))); if (!b) return; var p = document.createElement('p'); p.className = 'pd-link'; p.textContent = t; b.insertBefore(p, b.firstChild); }
  function checkHtml() {
    var ck = null; try { ck = window.KMem && KMem.due()[0]; } catch (e) {} if (!ck) return '';
    var dd = new Date(ck.at), dl = ck.data.kind === 'daily';
    return '<div class="xa-card xa-msg xa-check" data-pred="' + esc(ck.id) + '"><p>' + (dl ? (tk(dd) === tk(new Date(Date.now() - 864e5)) ? 'Yesterday' : 'On ' + dd.getDate() + ' ' + MONTHS[dd.getMonth()].slice(0, 3)) + ' I said: “' + esc(ck.data.head) + '” ' : 'On ' + dd.getDate() + ' ' + MONTHS[dd.getMonth()].slice(0, 3) + ' you asked “' + esc(ck.data.q) + '”. I said: ' + esc(ck.data.head) + ' ') + '<b>Did it happen?</b></p><div class="xa-yn"><button type="button" data-said="yes">Yes</button><button type="button" data-said="notyet">Not yet</button><button type="button" data-said="no">No</button></div></div>';
  }
  // the day opens the chat: today's prediction and its details as the first thing kismat says, once a day
  function dayBlock(d, fresh) {
    var today = d === tk(), ahead = d > tk(), el = node(dayHtml(today ? undefined : new Date(d + 'T12:00'), today || ahead, ahead), 'day', today ? { kind: 'pred' } : ahead ? { kind: 'week', ahead: 1 } : null);
    if (today && fresh) { var ck = checkHtml(); if (ck) node(ck, 'day'); }
    return el;
  }
  // "tell me more": the prediction's details as one card: how it shows up, when, who, what to do, what gets in the way
  function predMore(date) {
    var Dr = dayRead(date), R = Dr.R, Pd = dayPrediction(Dr), L = R && R.lucky, rows = [['How it shows up', Pd.more]];
    if (L) rows.push(['When', 'Most likely around ' + hours(L.hour) + ', but it can land any time today.']);
    if (Pd.area === 'love' || C_PD_PEOPLE[Dr.C.pd]) { var pp = (P.people || []).filter(function (x) { return Pd.area !== 'love' || /partner|crush|ex|wife|husband|girlfriend|boyfriend/i.test(x.role || ''); })[0] || (P.people || [])[0];
      rows.push(['Who', pp ? 'I cannot see a name. Of the people you have told me about, look at ' + first(pp.name) + ' first.' : 'I cannot see a name. Tell me who is on your mind and I will look at the two of you.']); }
    var dos = R && R.dos || [], av = R && R.avoid || [];
    if (dos[0]) rows.push(['What to do', cap(dos[0]) + '.' + (dos[1] ? ' ' + cap(dos[1]) + '.' : '')]);
    if (av[0]) rows.push(['What gets in the way', cap(av[0]) + '.']);
    rows.push(['Tomorrow', 'I will ask if it happened. A day late still counts.']);
    return mark(node('<section class="pd-box pd-more"><h2>More on today</h2><p class="pd-quote">“' + esc(Pd.text) + '”</p>' + rows.map(function (r) { return '<div class="pd-row"><b>' + r[0] + '</b><p>' + esc(r[1]) + '</p></div>'; }).join('') + '</section>', 'day', { kind: 'pred', asked: 'more' }), 'more');
  }
  var C_PD_PEOPLE = { 2: 1, 6: 1 };
  function predChips() {
    var Pd = dayPrediction(), c = [['Tell me more', '@pmore', 1], ['When today?', '@pwhen'], ['What should I do about it?', '@pdo'], ['Why this?', '@pwhy']];
    if (Pd.area === 'love') c.splice(1, 0, ['Who is it?', '@pwho']);
    c = c.concat([['My week', '@week'], ['My month', 'How will this month go for me?'], ['My year', 'Will this year be good for me?']]);
    if (new Date().getHours() >= 19) c.push(['Write tonight’s journal', '@journal']);
    return c;
  }
  function predLeft() { return predChips().filter(function (c) { var m = /^@p(more|why|when|who|do|avoid|lucky|night)$/.exec(c[1]); return !(m && thread.querySelector('.msg.day[data-pk="' + m[1] + '"][data-d="' + tk() + '"]')); }).map(function (c, i) { return i === 0 ? [c[0], c[1], 1] : [c[0], c[1]]; }); }
  // questions about today's prediction get answered from the same day's chart, so the answer and the prediction agree
  function predCard(kind, text) {
    var T = { why: 'Why this', when: 'When today', who: 'Who it is', 'do': 'What to do', avoid: 'Why avoid these', lucky: 'Your lucky three', night: 'Tonight' };
    var about = /^(avoid|lucky|night)$/.test(kind) ? { avoid: 'From today’s Avoid list', lucky: 'From Lucky today', night: 'From Tonight' }[kind] : 'About “' + dayPrediction().text + '”';
    var parts = String(text).split(/(?<=[.!?”])\s+(?=[A-Z“])/).filter(Boolean);
    return mark(node('<section class="pd-box pd-more pd-ans"><header><h2>' + T[kind] + '</h2></header><p class="pd-about">' + esc(about) + '</p>' + (parts.length > 1 ? '<ul>' + parts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p>' + esc(text) + '</p>') + '</section>', 'day', { kind: 'pred', asked: kind }), kind);
  }
  function mark(el, kind) { el.dataset.pk = kind; el.dataset.d = tk(); return el; }
  function ansMore(m, ctx) {
    var sent = function (x) { return String(x).split(/(?<=[.!?”])\s+(?=[A-Z“])/).filter(Boolean); };
    return node('<section class="pd-box pd-more pd-ans"><header><h2>More on this</h2></header><p class="pd-about">About “' + esc(m.q) + '”' + (m.a && m.a !== m.q ? ' · ' + esc(m.a) : '') + '</p>' +
      m.rows.map(function (r) { return '<div class="pd-row"><b>' + esc(r[0]) + '</b><ul>' + sent(r[1]).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</section>', 'day', ctx);
  }
  function predAnswer(kind) {
    var Dr = dayRead(), R = Dr.R, Pd = dayPrediction(Dr), sys = R && R.systems || [], L = R && R.lucky, out = [];
    var line = function (k) { var x = sys.filter(function (y) { return y.k === k; })[0]; return x ? x.line : ''; };
    if (kind === 'why') { out.push('I said “' + Pd.text + '” because ' + Pd.why.charAt(0).toLowerCase() + Pd.why.slice(1)); if (line('western')) out.push(line('western')); if (line('numbers')) out.push(line('numbers')); if (R) out.push(cap(R.agree) + '.'); }
    else if (kind === 'when') { out.push(L ? 'Most likely around ' + hours(L.hour) + ', the hour of ' + L.hourLord + (L.hourWhy && L.hourLord !== 'Jupiter' || /sign|star/.test(L.hourWhy || '') ? ', ' + L.hourWhy : '') + '.' : 'Most likely in the evening.'); out.push('It can come earlier or later. That is only when the day is most open.'); if (L) out.push('The slow stretch is around ' + hours(L.rahu) + '.'); out.push('If it lands tomorrow, it still counts.'); }
    else if (kind === 'avoid') { (R && R.avoid || []).forEach(function (a) { var m = /^anything important between (.+) \(Rahu Kaal\)$/.exec(a), x = a.split('; '); out.push(m ? 'Go slow around ' + hours(m[1]) + '. That is Rahu Kaal, the weak stretch of the day.' : cap(x[0]) + '.' + (x[1] ? ' ' + cap(x[1]) + '.' : '')); }); if (L) out.push('Rahu Kaal is the same for everyone in your city; the rest is from your chart.'); if (L) out.push('Heading ' + L.noTravel + ' is the weak direction for ' + DAYS[new Date().getDay()] + '.'); out.push('None of this is a ban. It just costs more effort today.'); }
    else if (kind === 'lucky') { if (L) { out.push(cap(L.colour) + ' is the colour of ' + (L.colourLord || 'the day') + ', the planet of your day number ' + L.number + '. Wear it or keep it near.'); out.push('Number ' + L.number + ' comes from your birth day and month added to today’s date.'); if (L.stone) out.push(cap(L.stone) + ' is the stone of ' + L.stoneLord + ', the planet of your birth star.'); } out.push('Small nudges, not rules.'); }
    else if (kind === 'night') { var nth = ['', 'your own sign', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'][R && R.house || 0]; out.push(R && R.house ? 'The Moon is in ' + R.moonSign + ' tonight, ' + (R.house === 1 ? 'your own sign' : 'the ' + nth + ' sign from your ' + Dr.C.sun) + '. For you that is the part of the sky about ' + R.houseOn + '.' : 'The Moon is in ' + Dr.C.msign + ' tonight.'); out.push(cap((R && R.night) || MOONSAYS[Dr.C.msign] || 'the day turns inward') + '.'); out.push('Tomorrow morning I will ask if today’s prediction happened.'); }
    else if (kind === 'who') { var pp = (P.people || []).filter(function (x) { return /partner|crush|ex|wife|husband|girlfriend|boyfriend/i.test(x.role || ''); })[0] || (P.people || [])[0];
      out.push('I cannot see a name. The chart shows the part of your life, not the person.'); out.push(pp ? 'You have told me about ' + first(pp.name) + (pp.role ? ', your ' + pp.role : '') + '. Start by looking there.' : 'Tell me who is on your mind and I will look at the two of you together.'); }
    else { var dos = R && R.dos || []; out.push('For “' + Pd.text + '”: ' + (dos[0] ? dos[0] : 'stay reachable today') + '.'); if (dos.length > 1) out.push('And ' + dos[dos.length - 1] + '.'); if (L) out.push('If you have to ask for something, do it ' + hours(L.hour) + '.'); }
    return out.join(' ');
  }
  // is this question about the same part of life as today's prediction?
  function predLink(q) {
    var Pd = dayPrediction(), n = String(q || '').toLowerCase(), t = ''; try { t = TOPIC_AREA[O.topicOf(q, P.people)] || ''; } catch (e) {}
    var MAP = { love: /love|relationship|people/, money: /money/, work: /work|career/, health: /health|body/ };
    var about = /\b(prediction|predicted|you said|you told me|that message|comes? true|will it happen)\b/.test(n) || (MAP[Pd.area] && (MAP[Pd.area].test(t) || MAP[Pd.area].test(n)));
    return about ? 'Ties to today: “' + Pd.text + '”' : '';
  }
  function askedList() {
    var seen = {}, out = [];
    for (var i = LOG.length - 1; i >= 0 && out.length < 6; i--) { var m = LOG[i]; if (m.t !== 'ans' || !m.q || seen[m.q]) continue; seen[m.q] = 1;
      var head = ''; try { var r = O.compose(chart(), m.q); head = r && r.head || ''; } catch (e) {}
      out.push([m.q, head, m.q]); }
    return out;
  }
  function youView() {
    var v = $('vYou'), C = chart(), V = null; try { V = O.vedic && O.vedic(C, new Date()); } catch (e) {}
    var html = '<h1 class="xa-name">' + esc(first(P.name) || 'You') + '</h1>' + rows([['Sun', C.sun, 'Who am I at my core?'], V && V.moonSign ? ['Moon', V.moonSign, 'What does my Moon say about me?'] : null,
      V && V.birthName ? ['Birth star', V.birthName] : null, ['Life path', String(C.lifePath), 'What is my life path?'], ['This year', C.py + ', ' + (PYWORD[C.py] || 'a year of its own'), 'Will this year be good for me?'], ['Chinese year', C.animal]]);
    var gs = (P.goals || []).filter(function (g) { return !g.archived; });
    html += '<section class="xa-card"><h2>Goals</h2>' + (gs.length ? rows(gs.slice(0, 4).map(function (g) { var pl = PLAN[g.topic] || PLAN.life; return [cap(g.text.replace(/\.$/, '')), g.step < pl.length ? 'Next: ' + goalStep(g).charAt(0).toLowerCase() + goalStep(g).slice(1) : 'Done', '@gopen:' + g.id]; })) : '') + '<button type="button" class="xa-add" data-go="@goal">Set a goal</button></section>';
    var pp = P.people || [];
    html += '<section class="xa-card"><h2>People</h2>' + (pp.length ? rows(pp.slice(0, 6).map(function (p, i) { return [first(p.name), p.role || '', '@pair:' + i]; })) : '') + '<button type="button" class="xa-add" data-go="@addperson">Add someone</button></section>';
    var al = askedList();
    if (al.length) html += '<section class="xa-card"><h2>You asked</h2>' + rows(al) + '</section>';
    html += '<section class="xa-card xa-set"><h2>Settings</h2>' + rows([['Save my readings', $('stAccount') ? $('stAccount').textContent : '', '#account'], ['Morning reading', $('stNotify') ? $('stNotify').textContent : '', '#notify'], ['Answers by', $('stClaude') ? $('stClaude').textContent : '', '#claude'], ['Home screen', 'Add', '#install'], ['Who is kismat', 'The story', '#story'], ['Clear chat', '', '#clear'], ['Start over', '', '#reset']]) + '</section>';
    v.innerHTML = html;
  }
  function setTab(t) {
    if (!TABS) return; TAB = t; document.body.dataset.tab = t;
    [].forEach.call(document.querySelectorAll('#tabbar button'), function (b) { var on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    $('vToday').hidden = true; $('vYou').hidden = t !== 'you';
    if (t === 'you') { try { menuStatus(); } catch (e) {} youView(); }
    if (t === 'ask') toBottom(false); else scrollTo(0, 0);
  }
  function goFrom(go, label) {
    if (!go) return;
    if (go.charAt(0) === '#') { if (go === '#story') { setTab('ask'); story(true); return; } var b = document.querySelector('#menu [data-m="' + go.slice(1) + '"]'); if (b) b.click(); return; }
    setTab('ask'); if (go === '@addperson') { startAddPerson(); return; }
    var d = DEFAULTS.filter(function (x) { return x[1] === go; })[0];
    ask(go, d ? d[0] : label || (go.charAt(0) === '@' ? undefined : go));
  }
  function startTabs() {
    TABS = true; HOME = false; document.body.classList.remove('home'); document.body.classList.add('tabs');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    $('tabbar').hidden = false;
    $('tabbar').addEventListener('click', function (ev) { var b = ev.target.closest('button[data-tab]'); if (b) { buzz(6); setTab(b.dataset.tab); } });
    [$('vToday'), $('vYou')].forEach(function (v) {
      v.addEventListener('click', function (ev) {
        var said = ev.target.closest('[data-said]');
        if (said) { var card = said.closest('.xa-check'), w = said.dataset.said; KMem.outcome(card.dataset.pred, w); buzz(w === 'yes' ? 24 : 10); var sc = KMem.score();
          card.innerHTML = '<p><b>' + (w === 'yes' ? 'Noted.' : w === 'no' ? 'Noted, honestly.' : 'I’ll ask again next week.') + '</b> ' + (w === 'notyet' ? 'Some things take longer than the sky says.' : sc.of ? 'That makes me right ' + sc.yes + ' of ' + sc.of + ' times for you.' : 'Thank you. I learn from this.') + '</p>'; return; }
        var g = ev.target.closest('[data-go]'); if (g) goFrom(g.dataset.go, g.dataset.label || g.textContent.trim());
      });
      v.addEventListener('keydown', function (ev) { if (ev.key !== 'Enter') return; var g = ev.target.closest('[data-go]'); if (g && g.tagName !== 'BUTTON') goFrom(g.dataset.go, g.dataset.label); });
      v.addEventListener('submit', function (ev) { ev.preventDefault(); var i = ev.target.querySelector('input'), q = i.value.trim(); if (!q) return; i.value = ''; i.blur(); setTab('ask'); ask(q); });
    });
    thread.addEventListener('click', function (ev) {
      var go = ev.target.closest('.msg.day [data-go]'); if (go && !ev.target.closest('a,button')) { buzz(6); return ask(go.dataset.go, go.dataset.label); }
      var said = ev.target.closest('.xa-check [data-said]');
      if (said) { var card = said.closest('.xa-check'), w = said.dataset.said; KMem.outcome(card.dataset.pred, w); buzz(w === 'yes' ? 24 : 10); var sc = KMem.score();
        card.innerHTML = '<p><b>' + (w === 'yes' ? 'Noted.' : w === 'no' ? 'Noted, honestly.' : 'I’ll ask again next week.') + '</b> ' + (w === 'notyet' ? 'Some things take longer than the sky says.' : sc.of ? 'That makes me right ' + sc.yes + ' of ' + sc.of + ' times for you.' : 'Thank you. I learn from this.') + '</p>'; }
    });
    var hadDay = LOG.some(function (m) { return m.t === 'day' && m.d === tk(); }), newDay = null;
    if (!hadDay) { newDay = dayBlock(tk(), true); logMsg({ t: 'day', d: tk() }); }
    setTab(/[?&]tab=you/.test(location.search) ? 'you' : 'ask');
    var dayEl = newDay || (LOG[LOG.length - 1] && LOG[LOG.length - 1].t === 'day' ? [].slice.call(thread.querySelectorAll('.msg.day .pd-card:not(.pd-old)')).pop() : null);
    { var moved = false, goTop = function () { if (moved) return; if (!dayEl) return scrollTo(0, document.documentElement.scrollHeight); var r = (dayEl.closest('.msg') || dayEl).getBoundingClientRect(); scrollTo(0, Math.max(0, r.top + scrollY - 64)); };
      ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { addEventListener(ev, function () { moved = true; }, { passive: true, once: true }); });
      [0, 120, 400, 900, 1600, 2600].forEach(function (ms) { setTimeout(goTop, ms); }); }
  }
  // the app left open overnight still shows yesterday: when the date changes, load again so today's prediction opens the chat
  (function () { var born = tk(), chk = function () { if (document.hidden || tk() === born || busy || (say && say.value) || !(P.onboarded && P.dob)) return; born = tk(); location.reload(); };
    document.addEventListener('visibilitychange', chk); addEventListener('pageshow', chk); addEventListener('focus', chk); setInterval(chk, 60000); })();
  hero();
  if (!(P.onboarded && P.dob)) story(false);
  if (false && P.onboarded && P.dob && !/[?&]today=1/.test(location.search)) { HOME = true; document.body.classList.add('home'); document.body.dataset.homeable = 1; if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; scrollTo(0, 0); }
  if (P.onboarded && P.dob) {
    replay(); renderWho(); chipMode = 'chat'; setInput('text');
    var last = LOG.length ? LOG[LOG.length - 1] : null;
    var todaySeen = LOG.some(function (m) { return m.t === 'today' && m.d === tk() && !m.tomorrow; });
    if (P.fromProphexy && !LOG.length) { var wl = 'Welcome to kismat, ' + first(P.name) + '. I brought over what you told Prophexy' + (P.people.length ? ', including ' + P.people.map(function (x) { return first(x.name); }).slice(0, 3).join(', ') : '') + '.'; kText(wl, true); logMsg({ t: 'k', s: wl }); delete P.fromProphexy; persist(); }
    var yk = tk(new Date(Date.now() - 864e5)), sawY = LOG.some(function (m) { return m.t === 'today' && m.d === yk && !m.tomorrow; });
    markVisit(); pullAccount(false); swProfile();
    P.opens = P.opens && P.opens.d === tk() ? { d: tk(), n: P.opens.n + 1 } : { d: tk(), n: 1 }; persist();
    // the feed sits first, right under the opening screen: what's new now, before any history
    startTabs();
    if (false) setTimeout(function () { var fd = feedCard(); if (fd && HOME) { fd.classList.add('feedtop'); var hz = thread.querySelector(':scope > .hero'); thread.insertBefore(fd, hz ? hz.nextSibling : thread.firstChild); } }, 500);
    var showToday = function () {
      if (TABS) { resync(); return; }
      if (!todaySeen) { var st = streak(), gl = greetWord() + ', ' + first(P.name) + '.' + (st >= 2 ? ' Day ' + st + ' in a row.' : '') + ' Here is today.'; kText(gl, true); logMsg({ t: 'k', s: gl }); todayCard(true); logMsg({ t: 'today', d: tk() }); }
      var due = (P.goals || []).filter(function (g) { return (Date.now() - new Date(g.last + 'T12:00').getTime()) / 864e5 >= 2; })[0];
      if (due && !todaySeen) { setTimeout(function () { var gq = 'How’s “' + due.text + '” going? The step was: ' + goalStep(due).charAt(0).toLowerCase() + goalStep(due).slice(1) + '.'; kText(gq, true, { kind: 'gcheck' }); logMsg({ t: 'k', s: gq }); setChips([['Done it', '@gdone:' + due.id, 1], ['Working on it', '@gwip:' + due.id], ['Not yet', '@gnot:' + due.id]], 'gcheck'); toBottom(); }, 1400); return; }
      if (!todaySeen && !(P.people || []).length && !P.askedPeople && (P.days || []).length >= 2) { P.askedPeople = 1; persist(); setTimeout(function () { var pq = 'Can I ask you something? Who matters most to you right now? A first name is enough. It stays between us: it lives on your phone, and nobody else ever sees it.'; kText(pq, true); logMsg({ t: 'k', s: pq }); setChips([['Tell you about someone', '@addperson', 1], ['Not now', '@nopeople']], 'pq'); toBottom(); }, 1400); return; }
      setChips(DEFAULTS, 'home'); toBottom(false); };
    if (TABS) showToday();
    else if (!P.pastAsked) { P.pastAsked = 1; persist(); var lb = lookBack(true); if (lb) { logMsg({ t: 'past' }); lb._after = showToday; setChips([['Skip, show me today', '@skippast']], 'past'); toBottom(false); } else showToday(); }
    else if (!todaySeen && sawY && !(P.record && P.record[yk] != null)) {
      var Y = dayRead(new Date(Date.now() - 864e5)), yl = 'Yesterday I said “' + Y.head.replace(/\.$/, '') + '”' + (Y.R ? ', and to avoid ' + Y.R.avoid[0].replace(/ \(Rahu Kaal\)$/, '') : '') + '. Did it go that way?';
      kText(yl, true, { kind: 'check' }); logMsg({ t: 'k', s: yl, ctx: { kind: 'check' } }); P.checking = yk; persist();
      setChips([['Spot on', '@rec:2'], ['Partly', '@rec:1'], ['Not really', '@rec:0']], 'check'); toBottom(false);
    } else showToday();
    // opened from the morning notification: show today even if it was seen already
    if (/[?&]today=1/.test(location.search)) { history.replaceState(null, '', location.pathname); if (TABS) setTab('today'); else if (todaySeen) setTimeout(function () { ask('@today', 'What’s today like?'); }, 600); }
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (ev) { if (ev.data && ev.data.kismat === 'today') { if (ev.data.change) WANT_CHANGE = true; ask('@today', 'What’s today like?'); } });
  } else {
    replay();
    var s0 = P.step && STEPS[P.step] ? P.step : 'name';
    if (s0 === 'role' && !pendingPerson) s0 = 'person';
    var lastK = LOG.length && LOG[LOG.length - 1];
    goStep(s0, !(lastK && lastK.t === 'ask'));
  }
})();

// the box to ask sits at the end: while you scroll back through older reels it slides away, and it returns at the last one
(function () {
  var last = 0, tick = false;
  addEventListener('scroll', function () { if (tick) return; tick = true; requestAnimationFrame(function () { tick = false;
    var gap = document.documentElement.scrollHeight - (scrollY + innerHeight), up = scrollY < last; last = scrollY;
    document.body.classList.toggle('past', gap > innerHeight * 0.4 && !document.body.classList.contains('home') && !document.body.classList.contains('tabs'));
  }); }, { passive: true });
  (function () {
    var pics = ['art/env/body.webp', 'art/env/flap.webp', 'art/env/closed.webp', 'art/env/seal.webp'];
    [].slice.call(document.querySelectorAll('#thread img')).slice(-6).forEach(function (i) { if (i.currentSrc || i.src) pics.push(i.currentSrc || i.src); });
    var one = function (src) { return new Promise(function (r) { var i = new Image(); i.onload = i.onerror = r; i.src = src; }); };
    var ready = Promise.all([document.fonts && document.fonts.ready ? document.fonts.ready : null].concat(pics.map(one)));
    Promise.race([ready, new Promise(function (r) { setTimeout(r, 3500); })]).then(function () { requestAnimationFrame(function () { try { toBottom(false); } catch (e) {} if (window.KEnter) KEnter.done(); }); });
  })();
})();
