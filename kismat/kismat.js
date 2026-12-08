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
  function fromProphexy() {
    try {
      var ppl = JSON.parse(localStorage.getItem('prophexy.people')) || [], id = localStorage.getItem('prophexy.activeId');
      var me = ppl.find(function (x) { return x.id === id; }) || ppl[ppl.length - 1];
      if (!me || !me.name || !/^\d{4}-\d{2}-\d{2}$/.test(me.dob || '')) return null;
      var life = JSON.parse(localStorage.getItem('prophexy.life::' + me.id)) || {};
      var people = (life.people || []).filter(function (x) { return x && x.name && !/^my /i.test(x.name); }).map(function (x) { return { name: x.name, role: x.role || '', vibe: x.vibe || '' }; });
      return { name: me.name, dob: me.dob, tob: me.tob || '', place: me.place || '', people: people, onboarded: 1, fromProphexy: 1 };
    } catch (e) { return null; }
  }
  var LOG = load('kismat.thread', []);
  function pidOf(p) { return ((p.name || '') + '|' + (p.dob || '')).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28) || 'anon'; }
  function first(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function persist() { save('kismat.profile', P); }
  function logMsg(m) { LOG.push(m); if (LOG.length > 400) LOG = LOG.slice(-400); save('kismat.thread', LOG); }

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
    return { pid: pidOf(P), dob: P.dob, day: tk(date), now: date, pd: pd, lifePath: lifePath, py: py, pm: pm,
      msign: SIGNS[Math.floor(pos.Moon / 30) % 12], phase: phase, illum: illum, waxing: fr < 0.5, fr: fr,
      ruler: ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'][date.getDay()],
      sun: sunSign(q[1], q[2]), animal: ANI[((by - 4) % 12 + 12) % 12], people: P.people || [] };
  }

  /* ================= the opening: a ring of real pictures around the headline (after Cosmos) ================= */
  var PICS = [];
  ['00', '01', '02', '06', '09', '10', '13', '16', '17', '18', '19', '21', '40', '63'].forEach(function (n) { PICS.push({ src: 'art/cards/' + n + '.jpg', ar: 360 / 241 }); });
  for (var pi = 1; pi <= 14; pi++) PICS.push({ src: 'art/photos/' + (pi < 10 ? '0' : '') + pi + '.jpg', ar: 4 / 3 });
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

  /* ================= rendering the thread ================= */
  function node(html, cls, ctx) { var d = document.createElement('div'); d.className = 'msg ' + (cls || ''); d.innerHTML = html; if (ctx) d.dataset.ctx = JSON.stringify(ctx); thread.appendChild(d); watch(d); return d; }
  function toBottom(smooth) { requestAnimationFrame(function () { window.scrollTo({ top: document.body.scrollHeight, behavior: smooth === false ? 'auto' : 'smooth' }); }); }

  // a scene fills the screen: a picture on one side, the answer large on the other
  var PH = { moon: '01', crescent: '02', palm: '03', candle: '04', astrolabe: '05', crystal: '06', light: '07', incense: '08', draw: '09', milky: '10', marigold: '11', diya: '12', hourglass: '13', trails: '14' };
  var TOPIC_PIC = { love: 'marigold', marriage: 'marigold', breakup: 'candle', job: 'astrolabe', career: 'astrolabe', money: 'diya', move: 'milky', health: 'crystal', family: 'incense', study: 'light', life: 'trails' };
  function picSrc(k) { return k.indexOf('/') > -1 ? k : 'art/photos/' + (PH[k] || PH.trails) + '.jpg'; }
  function scene(pic, inner, ctx, cls) {
    return node('<figure class="pic"><img src="' + picSrc(pic) + '" alt="" decoding="async"></figure><div class="body">' + inner + '</div>', 'scene ' + (cls || ''), ctx);
  }
  function kText(text, fresh, ctx, lead) { return node(esc(text), 'k' + (lead ? ' lead' : ''), ctx); }
  function meText(text) { return node(esc(text), 'me'); }
  function typing() { return node('<span class="dots"><i></i><i></i><i></i></span>', 'k'); }

  function moonSVG(fr) {
    // lit fraction drawn as two arcs; fr 0..1 through the cycle
    var r = 16, il = (1 - Math.cos(fr * 2 * Math.PI)) / 2, waxing = fr < 0.5, k = Math.abs(1 - 2 * il) * r, sweep = il > 0.5 ? 1 : 0;
    var right = waxing ? 1 : 0;
    var d = 'M17,1 A16,16 0 0,' + right + ' 17,33 A' + k.toFixed(1) + ',16 0 0,' + (right ^ (sweep ? 0 : 1) ? 1 : 0) + ' 17,1';
    return '<svg class="moon" viewBox="0 0 34 34"><circle cx="17" cy="17" r="16" fill="#e8e8e8"/><path d="' + d + '" fill="#0a0a0a"/></svg>';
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

  function todayCard(fresh, date) {
    var C = chart(date), seed = O._fnv(C.pid + '|' + C.day);
    var h = HEAD[C.pd] || HEAD[5], head = h[seed % h.length];
    var dd = date || new Date();
    var html = '<div class="card"><div class="dayhead">' + moonSVG(C.fr) + '<span>' + (date ? 'Tomorrow, ' : '') + DAYS[dd.getDay()] + ' ' + dd.getDate() + ' ' + MONTHS[dd.getMonth()] + '</span></div>' +
      '<div class="big">' + esc(head) + '</div>' +
      '<p>The Moon is a ' + esc(C.phase.toLowerCase()) + ' in ' + esc(C.msign) + ', so ' + esc(MOONSAYS[C.msign] || 'the day turns inward') + '. Your day number is ' + C.pd + ', and ' + esc(C.ruler) + ' rules ' + DAYS[dd.getDay()] + '.</p>' +
      '<div class="move"><b>One move today:</b> ' + esc(DAYDO[C.pd] || 'keep it simple') + '.</div></div>';
    return scene(date ? 'crescent' : 'moon', html, { kind: 'today' });
  }

  var NUMS = { 1: ['The starter', 'You go first; waiting drains you.'], 2: ['The partner', 'You see both sides and hold people together.'], 3: ['The voice', 'You are meant to be heard; silence costs you.'], 4: ['The builder', 'You make things that last, slowly.'], 5: ['The mover', 'You need change the way others need rest.'], 6: ['The carer', 'Love and home are your work.'], 7: ['The seeker', 'You need quiet to know what you know.'], 8: ['The power', 'Money and authority come to you; use them.'], 9: ['The finisher', 'You end things so better ones can start.'], 11: ['The intuitive', 'Your hunches are data.'], 22: ['The master builder', 'You are here to build something big.'] };
  function numbersCard() {
    var C = chart();
    function cell(n, h) { var x = NUMS[n] || ['', '']; return '<div class="num"><div class="big">' + n + '</div><div><b>' + h + '</b>, ' + esc(x[0].toLowerCase()) + '.</div><div class="mute">' + esc(x[1]) + '</div></div>'; }
    return scene('light', '<div class="card"><div class="big">Your numbers</div><div class="nums">' + cell(C.lifePath, 'Life path') + cell(C.py, String(new Date().getFullYear())) + cell(C.pm, MONTHS[new Date().getMonth()]) + cell(C.pd, 'Today') + '</div></div>', { kind: 'numbers' });
  }

  var MAJORS = [['0', 'The Fool', '✦', 'A leap you are allowed to take without the full plan.', 'You are about to jump for the wrong reason; look once more.'], ['I', 'The Magician', '∞', 'You already have every tool you need. Use them today.', 'Someone is performing; check the trick, maybe your own.'], ['II', 'The High Priestess', '☽', 'Say less. What you sense is right.', 'You know, and you are pretending not to.'], ['III', 'The Empress', '♀', 'Something you planted grows. Feed it.', 'You are giving more than you get back.'], ['IV', 'The Emperor', '♂', 'Take charge. Structure wins today.', 'Control is costing you the people.'], ['V', 'The Hierophant', '☧', 'Ask someone who has done it before.', 'The rule you follow isn’t yours.'], ['VI', 'The Lovers', '♡', 'A choice of the heart; choose with your whole self.', 'Two things you want can’t both stay.'], ['VII', 'The Chariot', '↑', 'Drive. Momentum is on your side.', 'You are pulling in two directions.'], ['VIII', 'Strength', '∞', 'Gentle wins over force.', 'You are tired of being the strong one. Say so.'], ['IX', 'The Hermit', '✧', 'Step back to see it clearly.', 'You’ve been alone with this too long.'], ['X', 'Wheel of Fortune', '☸', 'Luck turns your way. Be ready.', 'A delay, not a no.'], ['XI', 'Justice', '⚖', 'What is fair comes back to you.', 'Be honest about your part.'], ['XII', 'The Hanged Man', '☥', 'Pause. A new angle changes everything.', 'Stop waiting for permission.'], ['XIII', 'Death', '☠', 'An ending clears the way.', 'You are holding on to what has already gone.'], ['XIV', 'Temperance', '⚗', 'Mix slowly. Patience makes it work.', 'Too much of one thing.'], ['XV', 'The Devil', '⛧', 'See the chain, and that it is loose.', 'You are free sooner than you think.'], ['XVI', 'The Tower', '⚡', 'What breaks today was already cracked.', 'You are avoiding a necessary fall.'], ['XVII', 'The Star', '★', 'Hope is real. Healing has started.', 'You have stopped believing; start small.'], ['XVIII', 'The Moon', '☾', 'Not everything is what it seems. Wait for daylight.', 'The fog lifts; the fear was bigger than the thing.'], ['XIX', 'The Sun', '☉', 'Yes. Joy, clarity, success.', 'The good news is delayed, not cancelled.'], ['XX', 'Judgement', '♅', 'A calling you can’t ignore. Answer it.', 'Forgive the old version of you.'], ['XXI', 'The World', '◯', 'Completion. A chapter closes well.', 'Almost; one last step.']];
  function tarotCard(topic) {
    var C = chart(), seed = O._fnv(C.pid + '|' + C.day + '|tarot|' + (topic || ''));
    var m = MAJORS[seed % MAJORS.length], rev = (seed >>> 8) % 5 === 0;
    var ix = MAJORS.indexOf(m), num = (ix < 10 ? '0' : '') + ix;
    var html = '<div class="card"><div class="big">' + esc(m[1]) + (rev ? ', reversed' : '') + '</div><p>' + esc(rev ? m[4] : m[3]) + '</p></div>';
    var d = scene('art/cards/' + num + '.jpg', html, { kind: 'tarot' }, 'tarot' + (rev ? ' rev' : ''));
    return d;
  }

  function peopleCard() {
    var ppl = P.people || [];
    if (!ppl.length) return kText('You haven’t told me about anyone yet. Tap “Add someone” and I’ll read them into your answers.', true, { kind: 'people' });
    var html = '<div class="card"><div class="ppl">' + ppl.map(function (p) { return '<div class="pp"><i>' + esc(first(p.name).charAt(0).toUpperCase()) + '</i><div><b>' + esc(p.name) + '</b><span>' + esc(p.role || 'in my life') + '</span></div></div>'; }).join('') + '</div></div>';
    return scene('palm', '<div class="big">Your people</div>' + html, { kind: 'people' });
  }

  function timeline(F) {
    var w = F.window; if (!w) return '';
    var now = new Date(), idx = (w.year - now.getFullYear()) * 12 + (w.month - now.getMonth());
    var bars = '', lab;
    if (idx >= 0 && idx < 18) {
      for (var i = 0; i < 18; i++) { var h = 22 + ((O._fnv(F.py + '|' + i) % 40)); bars += '<i class="' + (i === idx ? 'hit' : '') + '" style="height:' + h + '%"></i>'; }
      var end = new Date(now.getFullYear(), now.getMonth() + 17, 1);
      lab = '<div class="mlabels"><span>' + MONTHS[now.getMonth()].slice(0, 3) + ' ' + now.getFullYear() + '</span><span>' + MONTHS[end.getMonth()].slice(0, 3) + ' ' + end.getFullYear() + '</span></div>';
    } else {
      var yi = w.year - now.getFullYear();
      for (var j = 0; j < 10; j++) bars += '<i class="' + (j === yi ? 'hit' : '') + '" style="height:' + (24 + O._fnv('y' + j) % 30) + '%"></i>';
      bars = bars.replace('class="months"', '');
      lab = '<div class="mlabels"><span>' + now.getFullYear() + '</span><span>' + (now.getFullYear() + 9) + '</span></div>';
      return '<div class="months" style="grid-template-columns:repeat(10,1fr)">' + bars + '</div>' + lab;
    }
    return '<div class="months">' + bars + '</div>' + lab;
  }

  function answerCard(res, text, src, fresh) {
    var F = res.facts, rq = res.q, html = '<div class="card">';
    var whenish = rq.kind === 'when' && F.when;
    if (whenish) html += '<div class="big">' + esc(F.when.replace(/^this month, /, '').replace(/^./, function (c) { return c.toUpperCase(); })) + '</div>' + timeline(F);
    else if (res.tone) html += '<div class="big">' + esc(res.head) + '</div>';
    var body = text || (whenish || res.tone ? res.body : res.head + ' ' + res.body);
    html += '<p>' + esc(body) + '</p>';
    if (!text) html += '<div class="move"><b>Do this:</b> ' + esc(res.move) + '</div>';
    if (src === 'ai') html += '<p class="mute">Worded by your Claude, from your chart.</p>';
    html += '</div>';
    var d = scene(whenish ? 'hourglass' : (TOPIC_PIC[rq.topic] || 'trails'), html, { kind: 'answer', topic: rq.topic, qk: rq.kind, person: F.person ? first(F.person.name) : '' });
        return d;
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
  function aiAvailable() { return sbReady().then(function (sb) { return sb || plHas(); }); }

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
  var DEFAULTS = [['What’s today like?', '@today', 1], ['When will I find love?', 'When will I find love?'], ['Draw a card', '@tarot'], ['Should I change jobs?', 'Should I change jobs?'], ['When will money come?', 'When will money come in?'], ['My numbers', '@numbers'], ['Will this year be good?', 'Will this year be good for me?']];
  function chipsFor(ctx) {
    if (!ctx) return DEFAULTS;
    if (ctx.kind === 'today') return [['Tomorrow?', '@tomorrow', 1], ['What to avoid today?', 'What should I avoid today?'], ['Draw a card', '@tarot'], ['Will today go well?', 'Will today go well?'], ['My numbers', '@numbers']];
    if (ctx.kind === 'tarot') return [['For love?', '@tarot:love', 1], ['For work?', '@tarot:work'], ['What’s today like?', '@today'], ['Ask a question', '@focus']];
    if (ctx.kind === 'numbers') return [['What’s my year about?', 'What is this year about for me?', 1], ['When is my big year?', 'When is my next big money year?'], ['Who am I, really?', 'Who am I at my core?'], ['Draw a card', '@tarot']];
    if (ctx.kind === 'people') return [['Add someone', '@addperson', 1]].concat((P.people || []).slice(0, 3).map(function (p) { return ['About ' + first(p.name), 'What should I know about ' + first(p.name) + ' right now?']; }));
    if (ctx.kind === 'answer') {
      var base = (TOPICQ[ctx.topic] || TOPICQ.life).slice();
      if (ctx.person) base.unshift(['What about ' + ctx.person + '?', 'What should I know about ' + ctx.person + ' right now?']);
      base.push(['Draw a card for it', '@tarot:' + ctx.topic]);
      return base.map(function (c, i) { return i === 0 ? [c[0], c[1], 1] : c; });
    }
    return DEFAULTS;
  }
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
    if (atEnd) best = els[els.length - 1];
    else for (var i = 0; i < els.length; i++) { if (els[i].getBoundingClientRect().top < mid) best = els[i]; else break; }
    if (!best) return setChips(DEFAULTS, 'home');
    try { setChips(chipsFor(JSON.parse(best.dataset.ctx))); } catch (x) { /* none */ }
  }
  addEventListener('scroll', function () { clearTimeout(syncT); syncT = setTimeout(syncChips, 90); }, { passive: true });
  function watch() { clearTimeout(syncT); syncT = setTimeout(syncChips, 400); }

  /* ================= talking ================= */
  var busy = false;
  function onChip(c) {
    var v = c[1];
    if (chipMode !== 'chat') return answerStep(c[1], c[0]);
    if (v === '@focus') { say.focus(); return; }
    ask(v, c[0]);
  }
  var queue = [];
  function ask(v, label) {
    if (busy) { queue.push([v, label]); return; }
    busy = true;
    meText(label || v); logMsg({ t: 'me', s: label || v });
    var done = function () { busy = false; toBottom(); if (queue.length) { var nx = queue.shift(); setTimeout(function () { ask(nx[0], nx[1]); }, 250); } };
    if (v === '@today') { setTimeout(function () { todayCard(true); logMsg({ t: 'today', d: tk() }); done(); }, 350); return; }
    if (v === '@tomorrow') { var tm = new Date(Date.now() + 864e5); setTimeout(function () { todayCard(true, tm); logMsg({ t: 'today', d: tk(tm), tomorrow: 1 }); done(); }, 350); return; }
    if (v === '@numbers') { setTimeout(function () { numbersCard(); logMsg({ t: 'numbers' }); done(); }, 350); return; }
    if (v.indexOf('@tarot') === 0) { var tp = v.split(':')[1] || ''; setTimeout(function () { tarotCard(tp); logMsg({ t: 'tarot', topic: tp, d: tk() }); done(); }, 350); return; }
    if (v === '@people') { setTimeout(function () { peopleCard(); logMsg({ t: 'people' }); done(); }, 300); return; }
    if (v === '@addperson') { busy = false; return startAddPerson(); }
    // typed shortcuts
    var n = O.normalise(v);
    if (/^(today|my day|how is today|whats today like|reading|todays reading)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@today', label || v); }
    if (/^(tomorrow|how is tomorrow|whats tomorrow like)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@tomorrow', label || v); }
    if (/\b(draw|pull)\b.*\bcard\b|^tarot$|^(a )?card$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@tarot', label || v); }
    if (/\b(my numbers|numerology|life path)\b/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@numbers', label || v); }
    if (/^(my people|people|who do you know)$/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@people', label || v); }
    if (/^(add (someone|a person)|add person)/.test(n)) { busy = false; LOG.pop(); thread.lastChild.remove(); return ask('@addperson', label || v); }
    var res = O.compose(chart(), v);
    if (!res) { busy = false; return; }
    var hit = O.cached(chart().pid, res.key);
    if (hit) { setTimeout(function () { answerCard(res, hit.text, hit.src, true); logMsg({ t: 'ans', q: v, key: res.key }); done(); }, 380); return; }
    var dots = typing(); toBottom();
    aiAvailable().then(function (ok) { return ok ? aiWord(res) : null; }).then(function (t) {
      dots.remove();
      var entry = t ? { text: t, src: 'ai' } : { text: null, src: 'chart' };
      O.remember(chart().pid, res.key, entry);
      answerCard(res, entry.text, entry.src, true); logMsg({ t: 'ans', q: v, key: res.key }); done();
    });
  }

  /* ================= getting to know you: one question at a time, in the same box ================= */
  var ROLES = ['Partner', 'Crush', 'Ex', 'Friend', 'Mother', 'Father', 'Sibling', 'Boss', 'Co-founder', 'Colleague'];
  var pendingPerson = null;
  var STEPS = {
    name: { pic: 'draw', ask: function () { return 'First, what should I call you?'; }, input: 'text', ph: 'Your name' },
    dob: { pic: 'crescent', ask: function () { return 'Hi ' + first(P.name) + '. When were you born?'; }, input: 'date' },
    tob: { pic: 'hourglass', ask: function () { return 'Do you know the time? It sharpens the Moon.'; }, input: 'time', chips: [['I don’t know', '']] },
    place: { pic: 'milky', ask: function () { return 'And where were you born?'; }, input: 'text', ph: 'City or town', chips: [['Skip', '']] },
    person: { pic: 'palm', ask: function () { return (P.people && P.people.length) ? 'Who else? Just a first name.' : 'Who matters most to you right now? Just a first name, and I’ll read them into your answers.'; }, input: 'text', ph: 'A first name', chips: [['Skip for now', '']] },
    role: { pic: 'palm', ask: function () { return 'Who is ' + pendingPerson + ' to you?'; }, input: 'text', ph: 'Or type it', chips: ROLES.map(function (r) { return [r, r.toLowerCase()]; }) },
    more: { pic: 'incense', ask: function () { return 'Anyone else I should know about?'; }, input: 'none', chips: [['Add another', 'yes', 1], ['That’s everyone', 'no']] }
  };
  var step = null;
  function setInput(kind, ph) {
    say.type = kind === 'date' ? 'date' : kind === 'time' ? 'time' : 'text';
    say.placeholder = ph || (kind === 'none' ? 'Pick one above' : 'Ask anything…');
    say.value = ''; say.disabled = kind === 'none';
    if (kind === 'date') { say.max = tk(); say.min = '1900-01-01'; } else { say.removeAttribute('max'); say.removeAttribute('min'); }
    $('send').disabled = kind === 'none';
  }
  function goStep(k, fresh) {
    step = k; P.step = k; persist();
    chipMode = 'step';
    var s = STEPS[k];
    if (fresh !== false) { scene(s.pic, '<div class="big">' + esc(s.ask()) + '</div>'); logMsg({ t: 'ask', s: s.ask(), pic: s.pic }); }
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
      var line = 'A ' + sg + ', life path ' + red(String(v.replace(/-/g, '')).split('').reduce(function (a, c) { return a + +c; }, 0)) + '. I can already see a lot.';
      kText(line, true); logMsg({ t: 'k', s: line });
      return setTimeout(function () { goStep('tob'); }, 700);
    }
    if (k === 'tob') { P.tob = /^\d{2}:\d{2}$/.test(v) ? v : ''; meText(P.tob || label || 'I don’t know'); logMsg({ t: 'me', s: P.tob || 'I don’t know' }); return goStep('place'); }
    if (k === 'place') { P.place = v.slice(0, 80); meText(P.place || 'Skip'); logMsg({ t: 'me', s: P.place || 'Skip' }); return goStep('person'); }
    if (k === 'person') {
      if (!v) { meText(label || 'Skip for now'); logMsg({ t: 'me', s: 'Skip for now' }); return finish(); }
      pendingPerson = first(v).slice(0, 30); pendingPerson = pendingPerson.charAt(0).toUpperCase() + pendingPerson.slice(1);
      meText(pendingPerson); logMsg({ t: 'me', s: pendingPerson }); return goStep('role');
    }
    if (k === 'role') {
      if (!v) return; P.people = (P.people || []).concat([{ name: pendingPerson, role: v.toLowerCase().slice(0, 30) }]); pendingPerson = null; persist();
      meText(label || v); logMsg({ t: 'me', s: label || v });
      return P.onboarded ? doneAdding() : goStep('more');
    }
    if (k === 'more') { meText(label); logMsg({ t: 'me', s: label }); return v === 'yes' ? goStep('person') : finish(); }
  }
  function finish() {
    P.onboarded = 1; P.step = null; step = null; persist();
    chipMode = 'chat'; setInput('text'); renderWho();
    var line = 'Here is your day, ' + first(P.name) + '. Then ask me anything: love, work, money, a person, a date.';
    setTimeout(function () {
      todayCard(true); logMsg({ t: 'today', d: tk() });
      setTimeout(function () { kText(line, true, { kind: 'home' }); logMsg({ t: 'k', s: line, ctx: { kind: 'home' } }); setChips(DEFAULTS, 'home'); toBottom(); }, 900);
      toBottom();
    }, 400);
  }
  function startAddPerson() { goStep('person'); }
  function doneAdding() {
    chipMode = 'chat'; step = null; P.step = null; persist(); setInput('text');
    var p = P.people[P.people.length - 1], line = 'Got it. ' + p.name + ' is in your answers now.';
    kText(line, true, { kind: 'people' }); logMsg({ t: 'k', s: line, ctx: { kind: 'people' } });
    setChips(chipsFor({ kind: 'people' })); toBottom();
  }

  /* ================= the box ================= */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = say.value; if (!String(v).trim()) return;
    say.value = '';
    if (chipMode === 'step') return answerStep(v, v);
    ask(v.trim());
  });

  /* ================= menu ================= */
  function renderWho() { var w = $('who'); if (!P.onboarded) { w.hidden = true; return; } w.hidden = false; w.textContent = first(P.name); }
  $('menuBtn').onclick = $('who').onclick = function () { $('menuWho').textContent = P.onboarded ? first(P.name) : 'kismat'; $('menu').showModal(); };
  $('brand').onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  $('menu').addEventListener('click', function (e) {
    var m = e.target && e.target.dataset && e.target.dataset.m; if (!m) { if (e.target === $('menu')) $('menu').close(); return; }
    $('menu').close();
    if (m === 'people') return startAddPerson();
    if (m === 'clear') { LOG = []; save('kismat.thread', LOG); location.reload(); return; }
    if (m === 'reset') { if (!confirm('Start over? This forgets who you are on this device.')) return; localStorage.removeItem('kismat.profile'); localStorage.removeItem('kismat.thread'); location.reload(); return; }
    if (m === 'claude') {
      sbReady().then(function (sb) {
        if (sb) { kText('Your Claude is already connected. New answers will be worded by it.', true); return; }
        if (window.claude && window.claude.isRelay) return window.claude.request({ method: 'claude_connect', params: { models: ['claude-sonnet-5', 'claude-haiku-4-5'], reason: 'Word your kismat answers' } }).then(function () { kText('Connected. New answers will be worded by your Claude.', true); });
        kText('Tell your Claude “call” and the number that appears at the bottom, then type the code it gives you.', true);
        return plGet().then(function (l) { return l.connect(); }).then(function () { kText('Connected through Phone Line. New answers will be worded by your Claude.', true); toBottom(); })
          .catch(function (er) { kText('That didn’t connect (' + String(er && er.message || er).slice(0, 80) + '). Answers still come from your chart.', true); });
      });
    }
  });

  /* ================= start ================= */
  function replay() {
    LOG.forEach(function (m) {
      if (m.t === 'me') meText(m.s);
      else if (m.t === 'k') kText(m.s, false, m.ctx, m.lead);
      else if (m.t === 'ask') scene(m.pic || 'trails', '<div class="big">' + esc(m.s) + '</div>');
      else if (m.t === 'today') todayCard(false, m.tomorrow ? new Date(m.d + 'T12:00') : (m.d === tk() ? undefined : new Date(m.d + 'T12:00')));
      else if (m.t === 'numbers') numbersCard();
      else if (m.t === 'people') peopleCard();
      else if (m.t === 'tarot') { var C = chart(); var keep = C.day; tarotCard(m.topic); }
      else if (m.t === 'ans') { var res = O.compose(chart(), m.q); var hit = res && O.cached(chart().pid, res.key); if (res) answerCard(res, hit && hit.text, hit && hit.src, false); }
    });
      }
  function hero() {
    var h = document.createElement('section'); h.className = 'hero';
    h.innerHTML = '<div class="ring" aria-hidden="true"></div><div class="say"><h1 class="big">Ask your stars anything.</h1><p>Love, work, money, the people in your life. Ask the way you’d ask a friend.</p></div>';
    thread.appendChild(h); ring(h.querySelector('.ring'));
  }

  hero();
  if (P.onboarded && P.dob) {
    replay(); renderWho(); chipMode = 'chat'; setInput('text');
    var last = LOG.length ? LOG[LOG.length - 1] : null;
    var todaySeen = LOG.some(function (m) { return m.t === 'today' && m.d === tk() && !m.tomorrow; });
    if (P.fromProphexy && !LOG.length) { var wl = 'Welcome to kismat, ' + first(P.name) + '. I brought over what you told Prophexy' + (P.people.length ? ', including ' + P.people.map(function (x) { return first(x.name); }).slice(0, 3).join(', ') : '') + '.'; kText(wl, true); logMsg({ t: 'k', s: wl }); delete P.fromProphexy; persist(); }
    if (!todaySeen) { var gl = 'Good to see you, ' + first(P.name) + '. Here is today.'; kText(gl, true); logMsg({ t: 'k', s: gl }); todayCard(true); logMsg({ t: 'today', d: tk() }); }
    setChips(DEFAULTS, 'home'); toBottom(false);
  } else {
    replay();
    var s0 = P.step && STEPS[P.step] ? P.step : 'name';
    if (s0 === 'role' && !pendingPerson) s0 = 'person';
    var lastK = LOG.length && LOG[LOG.length - 1];
    goStep(s0, !(lastK && lastK.t === 'ask'));
  }
})();
