/* Prophexy oracle — the computed answer engine.
 *
 * Every answer starts from facts computed from the person's chart (numerology cycles, the Moon, the day's ruler,
 * their signs and animal, their people), never from a template alone. Rules:
 *   - the same person asking the same question gets the same answer (a seed from person + normalised question +
 *     time bucket, and a cache), so the oracle can be trusted;
 *   - different questions get different answers: the topic, the kind of question, the people named and the window
 *     all change what is computed, and the wording is drawn from the seed;
 *   - an AI (your Claude, or the hosted model) may only re-phrase the computed answer: it gets the facts and the
 *     verdict and must keep them.
 * Plain script: sets window.PXOracle. No dependencies.
 */
(function () {
  'use strict';

  /* ---------- seeds ---------- */
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }

  var FILLER = /\b(please|pls|plz|can you|could you|tell me|i want to know|i wanna know|do you think|oracle|prophexy|kindly|hey|hi|hello|so|just|actually|really)\b/g;
  function normalise(q) {
    return String(q || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(FILLER, ' ')
      .replace(/\bim\b/g, 'i am').replace(/\bwont\b/g, 'will not').replace(/\bgonna\b/g, 'going to').replace(/\s+/g, ' ').trim();
  }

  /* ---------- reading the question ---------- */
  var TOPICS = [
    { k: 'marriage', w: /\b(marr(y|ied|iage)|wedding|propos\w*|engag\w*|husband|wife|spouse|settle down)\b/, cyc: 6 },
    { k: 'breakup', w: /\b(break ?up|broke up|ex\b|divorce|separat\w*|leave (him|her|them)|cheat\w*|get back together|move on)\b/, cyc: 9 },
    { k: 'love', w: /\b(love|crush|date|dating|relationship|partner|boyfriend|girlfriend|bf|gf|soulmate|romance|single|feelings for|like me|text me|miss me)\b/, cyc: 6 },
    { k: 'children', w: /\b(baby|pregnan\w*|child(ren)?|kids?|conceive|son|daughter)\b/, cyc: 6 },
    { k: 'family', w: /\b(mom|mum|mother|dad|father|parents?|brother|sister|sibling|family|in laws?|grand\w+)\b/, cyc: 4 },
    { k: 'friends', w: /\b(friends?|friendship|bestie|social|lonely|loneliness)\b/, cyc: 3 },
    { k: 'conflict', w: /\b(fight|argu\w*|angry|upset with|enemy|conflict|forgive|apolog\w*|hurt me|betray\w*)\b/, cyc: 2 },
    { k: 'job', w: /\b(jobs?|interview|hired|offer letter|resign|quit|fired|layoff|laid off|boss|manager|promot\w*|raises?|hike|increment|pay rise|appraisal|colleagues?|coworkers?|office|switch jobs?|teams?|role|position|workplace|hr|notice period|transfer|department|new joiner|onboarding|probation)\b/, cyc: 8 },
    { k: 'career', w: /\b(career|calling|purpose|path|work|profession|startup|business|company|founder|launch|clients?|customers?|product)\b/, cyc: 8 },
    { k: 'money', w: /\b(money|rich|wealth|debt|loan|salary|income|invest\w*|savings?|afford|financ\w*|paid|funding|raise money|crypto|stocks?)\b/, cyc: 8 },
    { k: 'home', w: /\b(house|home|flat|apartment|buy a|property|rent|mortgage|land|flatmates?|roommates?|landlord)\b/, cyc: 4 },
    { k: 'move', w: /\b(move|moving|relocat\w*|abroad|visa|emigrat\w*|new city|country|travel|trip|journey)\b/, cyc: 5 },
    { k: 'health', w: /\b(health|sick|ill|illness|pain|doctor|surgery|anxiety|depress\w*|sleep|weight|body|heal\w*|stress|therap\w*|burn ?out|burnt out|exhausted|tired|rest|gym|diet)\b/, cyc: 7 },
    { k: 'study', w: /\b(exam|study|studies|college|university|admission|course|degree|result|test|learn)\b/, cyc: 7 },
    { k: 'create', w: /\b(write|book|art|music|creative|create|design|content|famous|audience|followers|viral|post)\b/, cyc: 3 },
    { k: 'luck', w: /\b(luck|lucky|lottery|win|chance|fortune|blessing)\b/, cyc: 1 },
    { k: 'self', w: /\b(who am i|my purpose|my nature|trust my gut|my intuition|personality|strengths?|weakness(es)?|i keep|why do i|what am i|my gifts?|my talents?|good at|superpower|holds? me back|holding me back|blocks? me|my shadow|blind spot|my fears?|sabotag\w*|meant to|my calling|my path|what am i here)\b/, cyc: 7 },
    { k: 'today', w: /\b(today|tonight|this morning|this evening|right now)\b/, cyc: 0 }
  ];
  var TOPIC_WORD = { marriage: 'marriage', breakup: 'an ending', love: 'love', children: 'a child', family: 'family', friends: 'your people', conflict: 'this rift',
    job: 'the job', career: 'your work', money: 'money', home: 'a home', move: 'the move', health: 'your body', study: 'the result', create: 'your work getting seen', luck: 'luck', self: 'you', today: 'today', life: 'this' };

  function readQuestion(n, people) {
    var topic = null;
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].w.test(n)) { topic = TOPICS[i]; break; }
    // questions about the person themselves win over the work and money words inside them
    if (/\b(my purpose|my gifts?|my talents?|my strengths?|my weakness(es)?|holds? me back|holding me back|my calling|who am i|what am i here)\b/.test(n)) topic = TOPICS.filter(function (t) { return t.k === 'self'; })[0];
    var kind = /\b(which|what|best|good|right|lucky|auspicious) (day|date)\b|\bmuhurat\w*/.test(n) ? 'day'
      : /^(when|how long|how soon|what (year|month|time)|by when)\b/.test(n) || /\b(when will|how long until|how soon)\b/.test(n) ? 'when'
      : /^(should i|shall i|is it (a )?(good|right|wise)|do i|would it be wise)\b/.test(n) ? 'should'
      : /^(will|is|are|am|does|do|did|can|could|would|has|have|was)\b/.test(n) ? 'yesno'
      : /^why\b/.test(n) ? 'why'
      : /^how\b/.test(n) ? 'how'
      : /^(who|which)\b/.test(n) ? 'who'
      : 'what';
    var named = (people || []).filter(function (p) { var nm = String(p.name || '').toLowerCase().split(/\s+/)[0]; return nm.length > 1 && new RegExp('\\b' + nm.replace(/[^a-z0-9]/g, '') + '\\b').test(n); });
    var scope = /\b(today|tonight|right now|this morning|this evening)\b/.test(n) ? 'day' : /\b(this week|tomorrow|weekend)\b/.test(n) ? 'week' : /\b(this month)\b/.test(n) ? 'month'
      : /\b(next year|in 20\d\d)\b/.test(n) ? 'nextyear' : /\b(this year)\b/.test(n) ? 'year' : 'life';
    var ROLE_TOPIC = function (role) { role = String(role || '').toLowerCase();
      return /partner|crush|date|husband|wife|boyfriend|girlfriend/.test(role) ? 'love' : /^ex/.test(role) ? 'breakup' : /boss|manager|colleague|founder|client|mentor/.test(role) ? 'career'
        : /mother|mom|mum|father|dad|sister|brother|parent|family|son|daughter/.test(role) ? 'family' : /friend/.test(role) ? 'friends' : 'love'; };
    var byRole = named.length ? ROLE_TOPIC(named[0].role) : null;
    var CYC = { love: 6, breakup: 9, career: 8, family: 4, friends: 3 };
    if (!topic && byRole) topic = { k: byRole, cyc: CYC[byRole] };
    // a question about him or her, or the one, is about love unless it says otherwise
    if (!topic && /\b(he|she|him|her|his|the one|soul ?mate)\b/.test(n)) topic = { k: 'love', cyc: 6 };
    return { topic: topic ? topic.k : 'life', cycle: topic ? topic.cyc : 0, kind: kind, named: named, scope: scope };
  }

  /* ---------- computing the facts ---------- */
  // Everything here is computed from the date asked, the real sky (sky.js) and the person's birth date, so an answer
  // talks about this December, this Venus, this new moon, not a number in a vacuum.
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  var YEAR_IS = { 1: 'the year things start', 2: 'the year of partners and patience', 3: 'the year you get seen', 4: 'the year you build', 5: 'the year things move', 6: 'the year of love and home', 7: 'the quiet, inward year', 8: 'the money and power year', 9: 'the year things end to make room', 11: 'a year of insight', 22: 'a year to build something big' };
  var MONTH_IS = { 1: 'a month for starting', 2: 'a month for patience and the other person', 3: 'a month for talking and being seen', 4: 'a month for work and order', 5: 'a month for change', 6: 'a month for home and the people you love', 7: 'a month for rest and thinking', 8: 'a month for money and decisions', 9: 'a month for finishing and clearing out', 11: 'a month for trusting your gut', 22: 'a month for big plans' };
  // how well a year or month number carries each topic: +2 strongly, +1 helps, 0 neutral, -1 slows
  var AFFINITY = {
    1: { career: 2, job: 1, money: 1, move: 1, create: 1, love: 0, marriage: -1, breakup: 1, luck: 2, study: 0, health: 1, home: 0, self: 1 },
    2: { love: 2, marriage: 1, conflict: 2, friends: 1, career: -1, job: 0, money: -1, move: -1, breakup: -1, family: 1 },
    3: { create: 2, friends: 2, love: 1, career: 1, job: 1, study: 1, money: 0, home: -1, conflict: 1 },
    4: { home: 2, job: 1, career: 1, money: 1, family: 1, health: 1, study: 1, move: -1, love: 0, luck: -1 },
    5: { move: 2, breakup: 1, career: 1, job: 2, luck: 1, love: 1, marriage: -1, home: -1 },
    6: { marriage: 2, love: 2, family: 2, children: 2, home: 1, health: 1, conflict: 1, career: 0, move: -1 },
    7: { study: 2, health: 1, self: 2, money: -1, career: -1, love: -1, marriage: -1, move: 0 },
    8: { money: 2, career: 2, job: 2, home: 1, luck: 1, love: -1, health: -1 },
    9: { breakup: 2, move: 1, health: 0, love: -1, marriage: -1, career: 0, job: 1, conflict: 1, self: 1 },
    11: { self: 2, create: 1, study: 1, love: 1, money: -1 },
    22: { career: 2, home: 2, money: 1, love: -1 }
  };
  // which planet answers which question, and what it stands for in plain words
  var PLANET_FOR = { love: 'Venus', marriage: 'Venus', breakup: 'Venus', friends: 'Venus', children: 'Jupiter', family: 'Moon', home: 'Saturn', conflict: 'Mars',
    job: 'Saturn', career: 'Saturn', money: 'Jupiter', move: 'Jupiter', luck: 'Jupiter', health: 'Mars', study: 'Mercury', create: 'Venus', self: 'Sun', life: 'Jupiter', today: 'Moon' };
  var PLANET_IS = { Venus: 'Venus, the planet of love and what you value,', Jupiter: 'Jupiter, the planet of growth and luck,', Saturn: 'Saturn, the planet of work and what lasts,',
    Mars: 'Mars, the planet of drive and fights,', Mercury: 'Mercury, the planet of words and plans,', Sun: 'the Sun', Moon: 'the Moon' };
  var BENEFIC = { Venus: 1, Jupiter: 1, Sun: 1, Moon: 1, Mercury: 1 };

  function red(n) { while (n > 9 && n !== 11 && n !== 22) n = String(n).split('').reduce(function (a, c) { return a + +c; }, 0); return n; }
  function yearNum(dob, y) { var q = dob.split('-'); return red(red(+q[1]) + red(+q[2]) + red(y)); }
  function monthNum(dob, y, m) { return red(yearNum(dob, y) + red(m + 1)); }
  function aff(n, topic) { return (AFFINITY[n] || {})[topic] || 0; }
  function aYear(n) { return (n === 8 || n === 11 ? 'an ' : 'a ') + n + ' year'; }
  function aMonth(n) { return (n === 8 || n === 11 ? 'an ' : 'a ') + n + ' month'; }
  function dayStr(d, now) { return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : ''); }
  function addDays(d, n) { return new Date(d.getTime() + n * 864e5); }

  var SKY = function () { return (typeof window !== 'undefined' && window.PXSky) || null; };
  function signIdx(body, date) { var S = SKY(); return Math.floor(S.lonOf(body, date) / 30) % 12; }
  // the next day the body changes sign (searches up to ~14 months)
  function nextIngress(body, from) {
    var s0 = signIdx(body, from);
    for (var i = 1; i < 420; i++) { var d = addDays(from, i); var s = signIdx(body, d); if (s !== s0) return { date: d, sign: SIGNS[s] }; }
    return null;
  }
  // retrograde now, or starting within `days`: { now, start, end }
  function retroSpan(body, from, days) {
    var S = SKY(); if (body === 'Sun' || body === 'Moon') return null;
    var now = S.retro(body, from), start = null, end = null;
    for (var i = 0; i < (days || 60) + 160; i++) {
      var d = addDays(from, i), r = S.retro(body, d);
      if (!now && !start && r && i <= (days || 60)) start = d;
      if ((now || start) && !r && i > 0) { end = d; break; }
      if (!now && !start && i > (days || 60)) break;
    }
    return now || start ? { now: now, start: start, end: end } : null;
  }
  // new and full moons in the next `days`
  function lunations(from, days) {
    var S = SKY(), out = [], prev = null;
    for (var h = 0; h <= days * 24; h += 3) {
      var d = new Date(from.getTime() + h * 36e5), p = S.positions(d), el = ((p.Moon - p.Sun) % 360 + 360) % 360;
      if (prev !== null) {
        if (prev > 300 && el < 60) out.push({ type: 'new', date: d, sign: SIGNS[Math.floor(p.Moon / 30) % 12] });
        if (prev < 180 && el >= 180) out.push({ type: 'full', date: d, sign: SIGNS[Math.floor(p.Moon / 30) % 12] });
      }
      prev = el;
    }
    return out;
  }
  /* ---------- the Vedic layer: sidereal Moon, birth star (nakshatra), the nine-day star cycle (tara), planetary periods (dasha) ---------- */
  var NAK = [['Ashwini', 'quick to start and quick to heal; you move before others have decided', 'swift'], ['Bharani', 'you carry a lot and hold it steady, including other people’s weight', 'fierce'],
    ['Krittika', 'sharp and honest; you cut through what is false', 'mixed'], ['Rohini', 'you want beauty and comfort, and you grow things that last', 'fixed'],
    ['Mrigashira', 'always searching, curious and restless for the next thing', 'soft'], ['Ardra', 'you feel storms fully and come out clearer after them', 'sharp'],
    ['Punarvasu', 'you bounce back; whatever falls apart, you rebuild and come home', 'movable'], ['Pushya', 'you look after people, and being needed matters to you', 'swift'],
    ['Ashlesha', 'you read people deeply and hold on tight to those you choose', 'sharp'], ['Magha', 'you carry your family’s pride and want to be respected', 'fierce'],
    ['Purva Phalguni', 'you love pleasure, rest and romance, and you are generous with it', 'fierce'], ['Uttara Phalguni', 'loyal and dependable; you keep your promises', 'fixed'],
    ['Hasta', 'clever with your hands and your words; you make things work', 'swift'], ['Chitra', 'you want to build something beautiful that people notice', 'soft'],
    ['Swati', 'independent; you need room to move and hate being boxed in', 'movable'], ['Vishakha', 'set on a goal and patient until you get there', 'mixed'],
    ['Anuradha', 'devoted to your people; friendship runs deep for you', 'soft'], ['Jyeshtha', 'the one others lean on, and you feel that weight', 'sharp'],
    ['Mula', 'you go to the root of things and aren’t afraid to tear down to rebuild', 'sharp'], ['Purva Ashadha', 'you believe you will win, and that belief carries you', 'fierce'],
    ['Uttara Ashadha', 'steady and principled; your wins come late and they last', 'fixed'], ['Shravana', 'you listen closely and learn from everyone around you', 'movable'],
    ['Dhanishta', 'you have rhythm and drive, and success comes with it', 'movable'], ['Shatabhisha', 'private, a healer who keeps secrets well', 'movable'],
    ['Purva Bhadrapada', 'intense, with two sides: idealistic and fierce', 'fierce'], ['Uttara Bhadrapada', 'deep and calm; you hold still in a crisis', 'fixed'],
    ['Revati', 'gentle and kind, looking out for anyone who is lost', 'soft']];
  var CLASS_IS = { fixed: 'a steady star, good for things meant to last', movable: 'a moving star, good for travel and change', swift: 'a quick star, good for starting, buying, learning and healing',
    soft: 'a gentle star, good for love, friends and anything beautiful', fierce: 'a fierce star, better for hard decisions than for beginnings', sharp: 'a sharp star, good for endings and cutting ties, not for starting',
    mixed: 'a mixed star, good for everyday work rather than big beginnings' };
  var CLASS_FOR = { marriage: ['fixed', 'soft'], home: ['fixed'], love: ['soft', 'fixed'], friends: ['soft'], create: ['soft', 'swift'], move: ['movable'], job: ['swift', 'fixed'], career: ['fixed', 'swift'],
    money: ['swift', 'fixed'], study: ['swift', 'soft'], health: ['swift'], luck: ['swift'], breakup: ['sharp'], conflict: ['soft'], family: ['fixed', 'soft'], children: ['fixed', 'soft'], life: ['swift', 'fixed'] };
  // counted from your birth star, each day's Moon falls on one of nine stations, and they repeat three times round the sky
  var TARA = [['your own star', 'a sensitive day; keep it simple', -0.5], ['a wealth day', 'good for money and gains', 1], ['a danger day', 'things go wrong easily; don’t start anything', -1],
    ['a safe day', 'calm and comfortable, good for anything you want to keep', 1], ['a blocked day', 'expect pushback and delays', -1], ['an achieving day', 'what you push for, you get', 1.5],
    ['the hardest day of your cycle', 'rest; don’t begin anything', -1.5], ['a friendly day', 'people help you', 1], ['the best day of your cycle', 'the luckiest of your nine', 1.5]];
  var DASHA = [['Ketu', 7, 'letting go and turning inward'], ['Venus', 20, 'love, comfort and pleasure'], ['Sun', 6, 'standing out and taking charge'], ['Moon', 10, 'feelings, home and family'],
    ['Mars', 7, 'drive, property and fights worth having'], ['Rahu', 18, 'hunger, ambition and the unfamiliar'], ['Jupiter', 16, 'growth, teachers and children'], ['Saturn', 19, 'slow, earned work that lasts'],
    ['Mercury', 17, 'learning, trade and talk']];
  var NSPAN = 360 / 27;
  function ayan(d) { return 23.853 + 0.013969 * (d.getFullYear() + d.getMonth() / 12 - 2000); }
  function sidMoon(d) { var S = SKY(); return ((S.lonOf('Moon', d) - ayan(d)) % 360 + 360) % 360; }
  function nakAt(d) { return Math.floor(sidMoon(d) / NSPAN) % 27; }
  function birthMoment(ctx) {
    var q = String(ctx.dob).split('-').map(Number), t = /^(\d{1,2}):(\d{2})/.exec(ctx.tob || '');
    return new Date(q[0], q[1] - 1, q[2], t ? +t[1] : 12, t ? +t[2] : 0);
  }
  function taraOf(birthNak, d) { return ((nakAt(d) - birthNak + 27) % 27) % 9; }
  function vedic(ctx, now, topic) {
    if (!SKY()) return null;
    var b = birthMoment(ctx), lon = sidMoon(b), bn = Math.floor(lon / NSPAN) % 27, known = /^\d{1,2}:\d{2}/.test(ctx.tob || '');
    var sure = known || (nakAt(new Date(b.getFullYear(), b.getMonth(), b.getDate(), 0, 1)) === bn && nakAt(new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59)) === bn);
    var tn = nakAt(now), t = taraOf(bn, now);
    var V = { birthNak: bn, birthName: NAK[bn][0], birthIs: NAK[bn][1], sure: sure, timeKnown: known, moonSign: SIGNS[Math.floor(lon / 30)],
      todayNak: tn, todayName: NAK[tn][0], todayClass: NAK[tn][2], tara: t, taraName: TARA[t][0], taraIs: TARA[t][1], taraScore: TARA[t][2] };
    // the next good day for this topic in three weeks: a good station for you and a star of the right kind
    var want = CLASS_FOR[topic] || CLASS_FOR.life, best = null;
    for (var i = 0; i < 21; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 10), n = nakAt(d), tt = taraOf(bn, d);
      var sc = TARA[tt][2] + (want.indexOf(NAK[n][2]) === 0 ? 1.5 : want.indexOf(NAK[n][2]) > 0 ? 1 : NAK[n][2] === 'sharp' || NAK[n][2] === 'fierce' ? -1 : 0) - i * 0.03;
      if (!best || sc > best.sc) best = { sc: sc, date: d, nak: NAK[n][0], cls: NAK[n][2], tara: tt };
    }
    V.goodDay = best;
    // planetary periods, only with a birth time: an hour moves the Moon half a degree, a day moves the period by years
    if (known) {
      var lord = bn % 9, frac = (lon % NSPAN) / NSPAN, start = new Date(b.getTime() - frac * DASHA[lord][1] * 365.25 * 864e5), k = lord;
      while (true) { var end = new Date(start.getTime() + DASHA[k][1] * 365.25 * 864e5); if (end > now) break; start = end; k = (k + 1) % 9; }
      var mEnd = new Date(start.getTime() + DASHA[k][1] * 365.25 * 864e5), a = k, aStart = start;
      for (var j = 0; j < 9; j++) { var len = DASHA[k][1] * DASHA[a][1] / 120 * 365.25 * 864e5, aEnd = new Date(aStart.getTime() + len); if (aEnd > now) break; aStart = aEnd; a = (a + 1) % 9; }
      V.dasha = { lord: DASHA[k][0], is: DASHA[k][2], start: start, end: mEnd, sub: DASHA[a][0], subIs: DASHA[a][2], subEnd: new Date(aStart.getTime() + DASHA[k][1] * DASHA[a][1] / 120 * 365.25 * 864e5) };
    }
    return V;
  }
  function weekday(d) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]; }
  function birthStarLine(V) {
    return 'You were born with the Moon in ' + V.birthName + (V.sure ? '' : ' (or the star next to it; a birth time would settle it)') + ', your birth star: ' + V.birthIs + '.';
  }
  function dayStarLine(V, now, d) {
    var same = !d || d.toDateString() === now.toDateString();
    return (same ? 'Today the Moon is in ' + V.todayName + ', ' + CLASS_IS[V.todayClass] + '. Counted from your birth star, it is ' + V.taraName + ': ' + V.taraIs + '.' : '');
  }
  function goodDayLine(V, now, tw, act) {
    var g = V.goodDay; if (!g) return '';
    var when = g.date.toDateString() === now.toDateString() ? 'today' : g.date.toDateString() === addDays(now, 1).toDateString() ? 'tomorrow' : weekday(g.date) + ' ' + dayStr(g.date, now);
    return 'The best day in the next three weeks ' + (act ? act.replace(/\bmy\b/g, 'your').replace(/\bi\b/g, 'you') : 'for ' + tw) + ' is ' + when + ': the Moon is in ' + g.nak + ', ' + CLASS_IS[g.cls] + ', and for you it is ' + TARA[g.tara][0] + '.';
  }
  function goodDayShort(V, now) {
    var g = V && V.goodDay; if (!g) return '';
    return g.date.toDateString() === now.toDateString() ? 'today' : g.date.toDateString() === addDays(now, 1).toDateString() ? 'tomorrow' : weekday(g.date) + ' ' + dayStr(g.date, now);
  }
  function dashaLine(V, now) {
    var D = V && V.dasha; if (!D) return '';
    return 'You are living your ' + D.lord + ' years, ' + D.start.getFullYear() + ' to ' + D.end.getFullYear() + ': years of ' + D.is + '. Right now you are in a ' + D.sub + ' chapter inside them, for ' + D.subIs + ', until ' + MONTHS[D.subEnd.getMonth()] + ' ' + D.subEnd.getFullYear() + '.';
  }

  /* ---------- tarot, for the questions it answers best: feelings, other people, and decisions ---------- */
  var TAROT = function () { return (typeof window !== 'undefined' && window.PXTarot) || null; };
  function wantsCard(rq, n) {
    if (rq.kind === 'when' || rq.scope === 'day' || rq.topic === 'today') return false;
    if (/\b(think|feel|feels|love me|like me|want me|miss me|intentions?|honest|cheat\w*|lying|trust)\b/.test(n)) return true;
    if (rq.named.length) return true;
    if (rq.kind === 'why') return false;
    if (/love|marriage|breakup|friends|family|conflict|self/.test(rq.topic)) return true;
    return rq.kind === 'should' || rq.kind === 'how';
  }
  function cardLine(d, rq) {
    var T = TAROT(), c = d.card, suitHit = T.SUIT_FOR[rq.topic] === c.suit;
    var lead = rq.kind === 'should' ? 'For this decision I drew ' : rq.kind === 'how' ? 'For the how, I drew ' : 'I drew ';
    return lead + T.title(d) + ' for you' + (c.suit === 'Major' ? ': a big card, so this matters more than it looks' : suitHit ? ', and its suit speaks straight to this' : '') + '. ' + (rq.kind === 'yesno' || rq.kind === 'should' ? T.meaning(d) : T.meaning(d).replace(/^Yes\. /, ''));
  }

  // how a sign sits to the person's Sun sign
  function relation(a, b) {
    var d = ((a - b) % 12 + 12) % 12;
    return d === 0 ? 'conj' : d === 4 || d === 8 ? 'trine' : d === 2 || d === 10 ? 'sextile' : d === 3 || d === 9 ? 'square' : d === 6 ? 'opp' : 'quiet';
  }
  function relScore(rel, planet, topic) {
    var good = !!BENEFIC[planet];
    return rel === 'trine' ? 2 : rel === 'sextile' ? 1 : rel === 'conj' ? (good ? 2 : 0) : rel === 'square' ? -1 : rel === 'opp' ? (/love|marriage|conflict|friends/.test(topic) ? 1 : 0) : 0;
  }

  function facts(ctx, rq, r) {
    var now = ctx.now || new Date(), dob = ctx.dob, y = now.getFullYear(), m = now.getMonth();
    var S = SKY();
    var yEnd = new Date(y, 11, 31, 23, 59), daysLeft = Math.max(0, Math.ceil((yEnd - now) / 864e5));
    var lateYear = m >= 10; // November, December: the year that matters is the one starting
    var py = yearNum(dob, y), pyNext = yearNum(dob, y + 1), pm = monthNum(dob, y, m);
    var focusYear = rq.scope === 'nextyear' || (lateYear && rq.scope !== 'day' && rq.scope !== 'week' && rq.scope !== 'month' && rq.scope !== 'year') ? y + 1 : y;   // "this year" always means this year
    var fy = yearNum(dob, focusYear);
    var sunIdx = SIGNS.indexOf(ctx.sun); if (sunIdx < 0) sunIdx = 0;
    var planet = PLANET_FOR[rq.topic] || 'Jupiter';
    var F = { now: now, py: py, pyNext: pyNext, pm: pm, pd: ctx.pd, fy: fy, focusYear: focusYear, lateYear: lateYear, daysLeft: daysLeft,
      moon: ctx.msign, phase: ctx.phase, ruler: ctx.ruler, sun: ctx.sun, animal: ctx.animal, lifePath: ctx.lifePath, planet: planet };
    F.affYear = aff(fy, rq.topic); F.affMonth = aff(pm, rq.topic);
    if (S) {
      var ps = planet === 'Moon' ? null : signIdx(planet, now);
      if (ps !== null) {
        F.pSign = SIGNS[ps]; F.rel = relation(ps, sunIdx); F.relScore = relScore(F.rel, planet, rq.topic);
        F.ingress = nextIngress(planet, now);
        if (F.ingress) F.nextRel = relation(SIGNS.indexOf(F.ingress.sign), sunIdx);
        F.retro = retroSpan(planet, now, 45);
      }
      F.mercury = /job|career|money|move|study|love|breakup|conflict|home/.test(rq.topic) ? retroSpan('Mercury', now, 40) : null;
      var lun = lunations(now, 32);
      F.newMoon = lun.filter(function (x) { return x.type === 'new'; })[0] || null;
      F.fullMoon = lun.filter(function (x) { return x.type === 'full'; })[0] || null;
    }
    F.waxing = /waxing|new|first/i.test(ctx.phase || '');
    F.score = F.affYear * 2 + F.affMonth + (F.relScore || 0) - (F.retro && F.retro.now ? 1 : 0) + (F.waxing ? 0.5 : 0);
    F.window = rq.cycle || rq.kind === 'when' ? bestWindow(dob, rq.topic, planet, sunIdx, now, rq.scope === 'nextyear' ? y + 1 : rq.scope === 'year' ? y : null) : null;
    F.when = F.window ? F.window.text : '';
    // asked about a year and the best month falls inside it: the answer is yes, at that time
    if (F.window && (rq.scope === 'nextyear' || rq.scope === 'year') && F.window.year === (rq.scope === 'year' ? y : y + 1) && F.window.score > 0) F.score = Math.max(F.score, 1.5);
    var ROLE_FOR = { love: ['partner', 'crush', 'date', 'ex'], marriage: ['partner'], breakup: ['ex'], family: ['mother', 'mom', 'mum', 'father', 'dad', 'sister', 'brother', 'parent', 'family'], job: ['boss', 'manager', 'colleague', 'cofounder', 'co-founder'], career: ['cofounder', 'co-founder', 'boss', 'colleague', 'mentor'], friends: ['friend', 'best friend'] };
    var role = ROLE_FOR[rq.topic] || [];
    F.person = rq.named[0] || (ctx.people || []).find(function (p) { return role.indexOf(String(p.role || '').toLowerCase()) >= 0; }) || null;
    F.V = vedic(ctx, now, rq.topic);
    var T = TAROT();
    if (T && wantsCard(rq, rq.norm || '')) {
      F.card = T.draw(fnv('card|' + ctx.pid + '|' + (rq.norm || '') + '|' + (rq.bucket || '')), 1)[0];
      F.cardLean = T.lean(F.card);
      F.score += F.cardLean * (/love|marriage|breakup|friends|family|conflict|self/.test(rq.topic) || rq.named.length ? 1.5 : 0.75);
    }
    if (F.V && (rq.scope === 'day' || rq.topic === 'today')) F.score = F.V.taraScore * 2 + F.affMonth * 0.5 + (F.waxing ? 0.5 : 0) + (F.cardLean || 0);
    F.yearName = aYear(fy) + ', ' + (YEAR_IS[fy] || ''); // kept for the AI brief
    F.yearPhase = PHASE_WORD[PHASE[fy] || 2];   // the same year, in the words the answer uses
    return F;
  }

  // search the next 18 months for the month that carries this topic best; land it on that month's new moon
  function bestWindow(dob, topic, planet, sunIdx, now, onlyYear) {
    var S = SKY(), best = null, all = [];
    for (var i = 0; i < 15; i++) {
      var y = now.getFullYear() + Math.floor((now.getMonth() + i) / 12), m = (now.getMonth() + i) % 12;
      if (onlyYear && y !== onlyYear) continue;
      var mid = new Date(y, m, 15);
      var sc = aff(yearNum(dob, y), topic) * 2 + aff(monthNum(dob, y, m), topic) * 1.5;
      if (S && planet !== 'Moon') { sc += relScore(relation(signIdx(planet, mid), sunIdx), planet, topic); if (S.retro(planet, mid)) sc -= 1; }
      sc -= i * 0.15; // sooner wins unless later is clearly better
      all.push({ year: y, month: m, sc: sc });
      if (!best || sc > best.sc) best = { sc: sc, year: y, month: m };
    }
    if (!best) return null;
    var start = new Date(best.year, best.month, 1), day = null;
    if (S) { var ln = lunations(start, 31).filter(function (x) { return x.type === 'new' && x.date.getMonth() === best.month; })[0]; if (ln) day = ln.date; }
    var t = day ? 'around ' + dayStr(day, now) : MONTHS[best.month] + (best.year !== now.getFullYear() ? ' ' + best.year : '');
    if (best.year === now.getFullYear() && best.month === now.getMonth()) t = day && day.toDateString() === now.toDateString() ? 'today, at the new moon' : day && day > now ? 'this month, around ' + dayStr(day, now) : 'this month';
    return { year: best.year, month: best.month, day: day, text: t, score: best.sc, months: all, monthsOut: (best.year - now.getFullYear()) * 12 + best.month - now.getMonth() };
  }

  /* ---------- writing the answer (seeded, so the same question reads the same) ---------- */
  function nm(p) { return p ? String(p.name || '').split(/\s+/)[0] : ''; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  var TOPIC_WORD = { marriage: 'marriage', breakup: 'letting go', love: 'love', children: 'a child', family: 'family', friends: 'friendship', conflict: 'making peace', job: 'a job change', career: 'your work',
    money: 'money', home: 'a home', move: 'a move', health: 'your health', study: 'your results', create: 'your work being seen', luck: 'luck', self: 'knowing yourself', today: 'today', life: 'what you want' };

  function verdict(F, rq, r) {
    var s = F.score;
    var yes = ['Yes.', 'Yes, and sooner than it feels.', 'Yes, clearly.', 'Yes, it lands.'],
        lean = ['Yes, but not on your schedule.', 'Yes, once one thing shifts.', 'Leaning yes, slowly.', 'It can, if you go first.'],
        wait = ['Not yet.', 'Not this round.', 'Not in the shape you picture.', 'Not now; the door is later.'],
        no = ['No, and that is a mercy.', 'No. Let this one go.', 'No; this isn’t the one.'];
    if (rq.kind === 'should') {
      yes = ['Yes. Do it.', 'Do it, and don’t ask twice.', 'Yes, move.']; lean = ['Yes, but small first.', 'Yes, after one honest conversation.', 'Do it, but not this week.'];
      wait = ['Wait.', 'Hold, for now.', 'Not yet; prepare instead.']; no = ['No.', 'Don’t.', 'Leave it.'];
    }
    return s >= 4 ? pick(r, yes) : s >= 1.5 ? pick(r, lean) : s >= -0.5 ? pick(r, wait) : pick(r, no);
  }


  // who you are, by Sun sign: the gift and what trips it
  var GIFT = { Aries: 'Your gift is starting. You go first when everyone else is still deciding, and that courage pulls people with you.',
    Taurus: 'Your gift is staying power. What you build, you build to last, and people trust you because you do not wobble.',
    Gemini: 'Your gift is connection. You link people and ideas faster than anyone in the room, and you make hard things sound simple.',
    Cancer: 'Your gift is care that people can feel. You make others safe, and safe people do their best work around you.',
    Leo: 'Your gift is warmth with a spotlight. When you show up fully, the room lifts, and people remember how you made them feel.',
    Virgo: 'Your gift is making things better. You see the fix nobody else noticed, and you quietly make it work.',
    Libra: 'Your gift is balance. You see every side, you make things beautiful and fair, and people come to you to settle what is stuck.',
    Scorpio: 'Your gift is depth. You see through people and situations, you never quit halfway, and you can rebuild anything from the ground.',
    Sagittarius: 'Your gift is the big picture. You see the open road where others see walls, and your honesty frees people.',
    Capricorn: 'Your gift is turning ambition into structure. You climb slowly and you do not fall, and others can lean on what you make.',
    Aquarius: 'Your gift is seeing the future early. You think in ways others catch up to years later, and you stand by it.',
    Pisces: 'Your gift is feeling what others cannot say. Your imagination and empathy turn into art, healing and the right word at the right time.' };
  var SHADOW = { Aries: 'Impatience. You quit what does not move fast enough, and the slow things are often the ones that would have paid.',
    Taurus: 'Holding on too long. Comfort keeps you in places, jobs and habits you outgrew a while ago.',
    Gemini: 'Scattering. Ten open doors and none walked through; you lose interest right before it gets good.',
    Cancer: 'Protecting yourself before anyone hurts you. You pull back first, and people read it as not caring.',
    Leo: 'Needing to be seen to keep going. When nobody claps, you doubt work that was good.',
    Virgo: 'Waiting until it is perfect. You fix the draft forever and never send it.',
    Libra: 'Keeping the peace at your own cost. You choose what keeps everyone happy, then wonder why you are not.',
    Scorpio: 'Trusting nobody. You test people so hard that the good ones give up before they get in.',
    Sagittarius: 'Running before it gets real. The moment something asks for commitment, the horizon starts calling.',
    Capricorn: 'Making everything work. You postpone joy until you have earned it, and the finish line keeps moving.',
    Aquarius: 'Distance. You keep feelings at arm\u2019s length, so people admire you but cannot reach you.',
    Pisces: 'Escaping. When life gets heavy you drift, avoid or dream it away instead of saying the hard thing.' };
  var PURPOSE = { 1: 'You are here to lead and to start things on your own terms.', 2: 'You are here to bring people together and make partnerships work.', 3: 'You are here to express: to speak, write, make and lift people with it.',
    4: 'You are here to build something solid that outlasts you.', 5: 'You are here to live freely and show others what change can give.', 6: 'You are here to care for people and make a home of the world around you.',
    7: 'You are here to understand: to dig until you find what is true.', 8: 'You are here to build power and wealth, and use it well.', 9: 'You are here to give back: to finish things and leave people better.',
    11: 'You are here to inspire, to say out loud what others only sense.', 22: 'You are here to build something big that serves many people.', 33: 'You are here to teach and heal through the way you love.' };
  function selfHead(F, n) {
    if (/\b(gifts?|talents?|strengths?|good at|superpower)\b/.test(n) && GIFT[F.sun]) return { head: GIFT[F.sun].split('. ')[0] + '.', body: GIFT[F.sun].split('. ').slice(1).join('. ') };
    if (/\b(holds? me back|holding me back|blocks?|weakness(es)?|shadow|blind spot|fears?|sabotag\w*|i keep|why do i)\b/.test(n) && SHADOW[F.sun]) return { head: SHADOW[F.sun].split('. ')[0] + '.', body: SHADOW[F.sun].split('. ').slice(1).join('. ') };
    if (/\b(purpose|meant to|calling|path|here for|here to)\b/.test(n) && PURPOSE[F.lifePath]) return { head: PURPOSE[F.lifePath], body: 'That is your life path, ' + F.lifePath + '.' };
    return null;
  }
  // the year, said with the calendar in mind
  function yearLine(F, rq, r) {
    var tw = TOPIC_WORD[rq.topic] || 'this', y = F.now.getFullYear();
    var effect = F.affYear > 0 ? pick(r, [tw + ' is what that year is built to carry', 'it pushes ' + tw + ' forward', 'it is on your side for ' + tw])
      : F.affYear < 0 ? pick(r, ['it is not built for ' + tw + ', so forcing it costs double', 'it pulls away from ' + tw + ' and toward something else first'])
      : pick(r, ['for ' + tw + ' your effort decides it', 'for ' + tw + ' it is neutral ground']);
    if (F.focusYear !== y && F.lateYear) {
      return (y + 1) + ' is ' + YEAR_IS[F.pyNext] + ', and ' + effect + '.';
    }
    if (F.focusYear !== y) return (y + 1) + ' is ' + YEAR_IS[F.pyNext] + ', and ' + effect + '.';
    var left = 11 - F.now.getMonth();
    return 'This is ' + YEAR_IS[F.py] + ', and ' + effect + '.';
  }

  // the planet for this question, where it is relative to their Sun, and when that changes
  function skyLine(F, rq, r) {
    if (F._sky) return F._sky;
    if (!F.pSign) return '';
    var REL = {
      conj: 'right on your ' + F.sun + ' Sun, so this is personal',
      trine: 'in ' + F.pSign + ', which gets on easily with your ' + F.sun + ' Sun',
      sextile: 'in ' + F.pSign + ', friendly to your ' + F.sun + ' Sun: a door that opens if you knock',
      square: 'in ' + F.pSign + ', rubbing against your ' + F.sun + ' Sun, so expect friction before it works',
      opp: 'in ' + F.pSign + ', opposite your ' + F.sun + ' Sun, so it comes to you through another person',
      quiet: 'in ' + F.pSign + ', out of your ' + F.sun + ' Sun’s line of sight, working in the background'
    };
    var s = cap(PLANET_IS[F.planet]) + ' is ' + REL[F.rel];
    if (F.rel === 'conj') s = cap(PLANET_IS[F.planet]) + ' is in ' + F.pSign + ', ' + REL.conj;
    var KV = (typeof window !== 'undefined' ? window : globalThis).KVOICE;
    if (KV) { var ks = KV.sky(F.planet, F.rel, F.pSign, F.sun, r); if (ks) s = ks.replace(/\.$/, ''); }
    if (F.retro && F.retro.now) s += ', and it is moving backwards until ' + (F.retro.end ? dayStr(F.retro.end, F.now) : 'later this season') + ': review, don’t launch';
    else if (F.retro && F.retro.start) s += '; it turns backwards on ' + dayStr(F.retro.start, F.now) + ', so act before then';
    if (F.ingress && !(F.retro && F.retro.now)) {
      var better = relScore(F.nextRel, F.planet, rq.topic) > (F.relScore || 0), worse = relScore(F.nextRel, F.planet, rq.topic) < (F.relScore || 0);
      s += '. On ' + dayStr(F.ingress.date, F.now) + ' it moves into ' + F.ingress.sign + (better ? ', and things get easier from there' : worse ? ', and this easy stretch closes' : '');
    }
    return (F._sky = s + '.');
  }

  // this month, and the next new moon
  function monthLine(F, rq, r) {
    var tw = TOPIC_WORD[rq.topic] || 'this', mName = MONTHS[F.now.getMonth()];
    var s = mName + ' is ' + aMonth(F.pm) + ' for you, ' + MONTH_IS[F.pm] + (F.affMonth > 0 ? ', good timing for ' + tw : F.affMonth < 0 ? ', so don’t force ' + tw + ' this month' : '');
    var nmToday = F.newMoon && F.newMoon.date.toDateString() === F.now.toDateString(), nmTomorrow = F.newMoon && addDays(F.now, 1).toDateString() === F.newMoon.date.toDateString();
    if (F.newMoon) s += (nmToday ? '. Today is the new moon, in ' + F.newMoon.sign : nmTomorrow ? '. Tomorrow is the new moon, in ' + F.newMoon.sign : '. The next new moon is on ' + dayStr(F.newMoon.date, F.now) + ' in ' + F.newMoon.sign) + (F.affMonth >= 0 ? ', the day to begin' : ', a quiet day to plan rather than act');
    if (F.mercury && F.mercury.start) s += '. Mercury turns backwards on ' + dayStr(F.mercury.start, F.now) + (F.mercury.end ? ' until ' + dayStr(F.mercury.end, F.now) : '') + '; sign nothing important in that stretch';
    else if (F.mercury && F.mercury.now) s += '. Mercury is moving backwards until ' + (F.mercury.end ? dayStr(F.mercury.end, F.now) : 'later this month') + '; check every message twice';
    return s + '.';
  }

  function windowLine(F, rq, r) {
    if (!F.window) return '';
    if (rq.kind === 'when') return pick(r, ['Most likely ' + F.when + '.', 'Watch ' + F.when + '.', (/^today/.test(F.when) ? 'Today, at the new moon.' : 'Give it until ' + F.when.replace(/^around /, '').replace(/^this month, around /, '') + '.')]);
    return pick(r, ['Your best window is ' + F.when + '.', 'The window opens ' + F.when + '.', /^(this month|today)/.test(F.when) ? 'The time to act is ' + F.when + '.' : 'Circle ' + F.when.replace(/^around /, '') + ' on your calendar.']);
  }

  function todayLine(F, ctx, r) {
    var RULER_SAYS = { Sun: 'Sunday favours being seen', Moon: 'Monday favours feelings over plans', Mars: 'Tuesday favours a bold move', Mercury: 'Wednesday favours the message, the call, the contract', Jupiter: 'Thursday favours asking for more', Venus: 'Friday favours love and money', Saturn: 'Saturday favours finishing, not starting' };
    var MOON_TOPIC = { Aries: 'drive', Taurus: 'money and comfort', Gemini: 'messages and talk', Cancer: 'home and family', Leo: 'being seen', Virgo: 'work and health', Libra: 'partners', Scorpio: 'what is hidden', Sagittarius: 'travel and big ideas', Capricorn: 'career', Aquarius: 'friends and the future', Pisces: 'feelings and rest' };
    var pdW = { 1: 'start something', 2: 'wait for the other side', 3: 'say it out loud', 4: 'do the boring part', 5: 'take the detour', 6: 'look after someone', 7: 'be alone for an hour', 8: 'ask for the money', 9: 'finish something', 11: 'trust the first instinct', 22: 'think one size bigger' };
    return (RULER_SAYS[F.ruler] || '') + ', and the Moon in ' + F.moon + ' points at ' + (MOON_TOPIC[F.moon] || 'the inner life') + '. Your day number is ' + F.pd + ': ' + (pdW[F.pd] || 'keep it simple') + '.';
  }

  function personLine(F, rq, r) {
    if (!F.person) return '';
    var n = nm(F.person);
    if (rq.kind === 'who' || (rq.named.indexOf(F.person) >= 0 && rq.kind === 'yesno')) return '';
    var vibe = String(F.person.vibe || '').toLowerCase(), tense = /tense|complicated|hard|distant/.test(vibe);
    var opp = F.rel === 'opp' ? ' This season it comes through them more than through you.' : '';
    return pick(r, tense ? [n + ' is part of the knot. The first move is yours: one plain sentence.', 'With ' + n + ', say the quiet part out loud, once, without a speech.']
      : [n + ' matters here more than you are letting on. Tell them before you decide.', 'Bring ' + n + ' in early; they see something about this you don’t.', n + ' is on your side in this. Use that.']) + opp;
  }

  var WHY = {
    stuck: ['You are at the end of one cycle and not yet in the next, and that gap feels like being stuck.', 'Part of you has already left the old plan; the rest hasn’t been told yet.'],
    generic: ['Because you are ready before the timing is.', 'Because the old version of this ended and the new one hasn’t started.', 'Because you are carrying someone else’s pace.']
  };
  var HOW = {
    family: ['Go first, and go small.', 'Start with a visit, not a conversation.'], conflict: ['Apologise for your part only, then stop talking.', 'Ask what they heard before saying what you meant.'],
    love: ['Say what you want in one sentence, then listen.', 'Make one plan, with a date on it.'], money: ['Fix the leak before chasing the raise.', 'Price what you do, then raise it once.'],
    career: ['Pick the one project that would change everything and give it your mornings.', 'Tell one person the real plan.'], generic: ['Smaller than you think, and sooner.', 'One step, with a date on it.']
  };

  var MOVES = {
    love: ['Send the message you drafted and deleted.', 'Ask for the plan, not the feeling.', 'Say what you want in one sentence.'],
    marriage: ['Talk about the when, not the if.', 'Ask the practical question you have been avoiding.', 'Name a month out loud.'],
    breakup: ['Stop checking. One week, no looking.', 'Write the goodbye; you don’t have to send it.', 'Give back what is still theirs.'],
    job: ['Apply to the one you think is out of reach.', 'Ask for the number, in writing.', 'Update the one line on your profile that undersells you.'],
    career: ['Tell one person the real plan.', 'Ship the small version.', 'Cut the task you keep for show.'],
    money: ['Set a fixed amount to go into savings on the 1st of every month.', 'Raise your price for the next new client.', 'Chase the payment you are owed.'],
    home: ['Set the number you will not go above.', 'Visit the place twice, once at night.', 'Ask what it cost the last owner.'],
    move: ['Book the scouting trip.', 'Start the paperwork, even half of it.', 'Ask someone who already moved.'],
    health: ['Book the check-up you keep moving.', 'Sleep before eleven for seven days.', 'Walk every day this week, same time.'],
    study: ['Do one past paper under a timer.', 'Study the weak chapter first.', 'Sleep the night before; it scores.'],
    family: ['Call, don’t text.', 'Visit with no agenda.', 'Ask them about their own year.'],
    friends: ['Make the plan yourself.', 'Reply to the one you left on read.', 'Say yes to the next invite.'],
    conflict: ['Apologise for your part only.', 'Ask what they heard, before what you meant.', 'Wait 48 hours, then talk.'],
    create: ['Post the unfinished one.', 'Make it every day for a week.', 'Show it to one person who will be honest.'],
    children: ['Talk about it plainly, together.', 'Take care of your own body first.', 'Ask the doctor the direct question.'],
    luck: ['Say yes to the odd invite.', 'Enter. You can’t win what you don’t enter.', 'Take the long way home.'],
    self: ['Write down the three things people always come to you for.', 'Notice what you do when nobody is grading.', 'Do the thing you lose time in.'],
    life: ['Write down the one thing you would do if you were sure.', 'Make it smaller and start.', 'Ask the person who would know.'],
    today: ['Do the hardest thing before noon.', 'Leave one evening hour empty.', 'Answer the message you are avoiding.']
  };

  function compose(ctx, q) {
    var n = normalise(q);
    if (!n) return null;
    var rq = readQuestion(n, ctx.people);
    var now = ctx.now || new Date();
    var bucket = rq.scope === 'day' || rq.kind === 'day' || rq.topic === 'today' ? ctx.day : rq.scope === 'week' ? ctx.day.slice(0, 8) + Math.ceil(now.getDate() / 7) : ctx.day.slice(0, 7);
    rq.norm = n; rq.bucket = bucket;
    // life questions are re-read each month, because the sky they quote moves; within a month they stay identical
    var key = fnv((/\b(avoid|stay away|steer clear|careful|watch out|not do|shouldn'?t i?)\b/.test(n) ? 'v11a|' : 'v11|') + ctx.pid + '|' + n + '|' + bucket + '|' + (ctx.tob || '')).toString(36);
    var r = rng(fnv(key + '|' + ctx.dob));
    var F = facts(ctx, rq, r), V = F.V, tw = TOPIC_WORD[rq.topic] || 'this';
    var KV = (typeof window !== 'undefined' ? window : globalThis).KVOICE, rv = rng(fnv(key + '|voice'));
    var head, paras = [];
    var card = F.card ? cardLine(F.card, rq) : '';
    var feelings = /love|marriage|breakup|friends|family|conflict/.test(rq.topic) || rq.named.length;
    var avoidQ = /\b(avoid|stay away|steer clear|careful|watch out|not do|shouldn'?t i?)\b/.test(n);
    var R0 = avoidQ && (rq.scope === 'day' || rq.topic === 'today' || /\b(tomorrow)\b/.test(n)) ? day(ctx, /\btomorrow\b/.test(n) ? new Date(now.getTime() + 864e5) : now) : null;
    if (R0 && R0.avoid && R0.avoid.length) {
      // a question about what to avoid gets what to avoid first, each with its reason, then what the day is good for instead
      var av = R0.avoid.map(function (a) { var m = /^anything important between (.+) \(Rahu Kaal\)$/.exec(a); return m ? ['anything important between ' + m[1], 'that stretch is Rahu Kaal, the weak part of the day'] : a.split('; '); });
      var main = av.filter(function (a) { return !/^anything important between/.test(a[0]); })[0] || av[0];
      head = 'Avoid ' + main[0].replace(/^avoid /i, '') + '.';
      if (main[1]) paras.push(cap(main[1]) + '.'); else if (V) paras.push(dayStarLine(V, now));
      av.forEach(function (a) { if (a !== main && !(/^pushing/.test(a[0]) && /delays/.test(paras.join(' ')))) paras.push('Also avoid ' + a[0] + (a[1] ? ': ' + a[1] : '') + '.'); });
      if (R0.dos && R0.dos[0]) paras.push('Good for instead: ' + R0.dos[0] + '.');
    } else if (rq.kind === 'day') {
      var gd = goodDayShort(V, now);
      head = gd ? cap(gd) + '.' : 'Any day this week; the timing matters less than the doing.';
      var act = (/\b(?:day|date)\b (?:is )?(?:best |good |right )?((?:to|for) .+)$/.exec(n) || [])[1];
      paras.push(V ? goodDayLine(V, now, tw, act) : '', V ? dayStarLine(V, now) : '', monthLine(F, rq, r));
    } else if (rq.topic === 'today' || rq.scope === 'day') {
      head = rq.kind === 'yesno' || rq.kind === 'should' ? verdict(F, rq, r) : todayLine(F, ctx, r);
      paras.push(V ? dayStarLine(V, now) : '', head !== todayLine(F, ctx, r) ? todayLine(F, ctx, r) : '', monthLine(F, rq, r));
    } else if (rq.kind === 'when') {
      head = windowLine(F, rq, r) || 'Not on a date; on a decision.';
      paras.push(yearLine(F, rq, r), skyLine(F, rq, r), dashaLine(V, now), monthLine(F, rq, r));
    } else if (rq.kind === 'yesno' || rq.kind === 'should') {
      head = KV && rq.kind === 'yesno' ? KV.head(rq.topic, F.score, rv) : verdict(F, rq, r);
      if (feelings) paras.push(card, skyLine(F, rq, r), yearLine(F, rq, r));
      else paras.push(yearLine(F, rq, r) + ' ' + skyLine(F, rq, r), card);
      paras.push(windowLine(F, rq, r), dashaLine(V, now), rq.kind === 'should' && V ? goodDayLine(V, now, tw) : monthLine(F, rq, r));
    } else if (rq.kind === 'why') {
      head = pick(r, /stuck|lost|nothing|same/.test(n) ? WHY.stuck : WHY.generic);
      paras.push(yearLine(F, rq, r), dashaLine(V, now), skyLine(F, rq, r));
    } else if (rq.kind === 'how') {
      head = pick(r, HOW[rq.topic] || HOW.generic);
      paras.push(card, skyLine(F, rq, r), V ? goodDayLine(V, now, tw) : monthLine(F, rq, r));
    } else if (F.card && rq.kind === 'what' && /\b(think|feel|feels|want|wants)\b/.test(n)) {
      head = TAROT().meaning(F.card).split('. ')[0].replace(/\.$/, '') + '.';
      paras.push(card.slice(0, card.indexOf('. ' + TAROT().meaning(F.card)) + 1), skyLine(F, rq, r));
    } else if (rq.topic === 'self' && selfHead(F, n)) {
      var SH = selfHead(F, n); head = SH.head;
      paras.push(SH.body, V ? birthStarLine(V) : '', 'Your life path is ' + F.lifePath + '. ' + yearLine(F, rq, r), card);
    } else if (rq.topic === 'self' && (rq.kind === 'who' || rq.kind === 'what')) {
      head = V ? 'Your birth star is ' + V.birthName + '.' : yearLine(F, rq, r);
      paras.push(V ? birthStarLine(V) + ' Your Moon sits in ' + V.moonSign + ' in the Vedic chart, and your Sun is in ' + F.sun + ' in the Western one.' : '', 'Your life path is ' + F.lifePath + '. ' + yearLine(F, rq, r), dashaLine(V, now), card);
    } else if (rq.kind === 'who') {
      head = F.person ? cap(nm(F.person)) + (F.cardLean < 0 ? ', but not as things stand. Something has to change first.' : '. You already know it.') : pick(r, ['Someone you already know, through work or a friend, not a stranger.', 'Someone older than you expect, and calmer.', 'The person who answers fastest when you need help.']);
      paras.push(card, skyLine(F, rq, r), windowLine(F, rq, r));
    } else if (rq.topic === 'self') {
      head = V ? 'Your birth star is ' + V.birthName + '.' : yearLine(F, rq, r);
      paras.push(V ? birthStarLine(V) + ' Your Moon sits in ' + V.moonSign + ' in the Vedic chart, and your Sun is in ' + F.sun + ' in the Western one.' : '', 'Your life path is ' + F.lifePath + '. ' + yearLine(F, rq, r), dashaLine(V, now), card);
    } else {
      head = yearLine(F, rq, r);
      paras.push(skyLine(F, rq, r), dashaLine(V, now), monthLine(F, rq, r), card);
    }
    paras.push(personLine(F, rq, r));
    paras = paras.filter(function (x) { return x && x.trim(); });
    var move = KV ? KV.move(rq.topic, rv) : pick(r, MOVES[rq.topic] || MOVES.life);
    var seen = KV && F.sun && !R0 && rq.topic !== 'today' && rq.scope !== 'day' ? KV.seen(rq.topic === 'job' && /\b(promot\w*|raises?|hike|increment|pay rise|appraisal|recogni[sz]\w*|lead the team|grow here)\b/.test(n) ? 'jobgrow' : rq.topic, F.sun, rv) : '';
    if (seen) paras.unshift(seen);
    var gday = goodDayShort(V, now);
    if ((rq.kind === 'should' || rq.kind === 'day' || rq.kind === 'how') && gday) move = move + (gday === 'today' || gday === 'tomorrow' ? ' Do it ' + gday + '.' : ' The day for it: ' + gday + '.');
    else if (F.newMoon && (F.newMoon.date - now) / 864e5 < 21 && F.affMonth >= 0 && rq.scope !== 'day') move = move.replace(/\.$/, '') + (F.newMoon.date.toDateString() === now.toDateString() ? '. Start today: it is the new moon, the day for beginnings.' : '. Start on the new moon, ' + dayStr(F.newMoon.date, now) + ', the day for beginnings.');
    var body = paras.join(' ');
    var tone = rq.kind === 'yesno' || rq.kind === 'should' ? (F.score >= 1.5 ? 'yes' : F.score >= -0.5 ? 'hold' : 'no') : null;
    var skyTxt = ''; try { if (F.planet) skyTxt = skyLine(F, rq, r); } catch (e) {}
    return { key: key, sky: skyTxt, text: head + ' ' + body + ' Do this: ' + move, head: head, seen: seen, body: body, paras: paras, move: move, tone: tone, facts: F, q: rq, norm: n, bucket: bucket,
      card: F.card ? { img: TAROT().img(F.card.card), name: TAROT().title(F.card), reversed: F.card.reversed } : null, next: nextFor(rq, F, ctx) };
  }

  // what to offer next: the tool that answers the follow-up best
  var TOPIC_ASK = { love: 'love', marriage: 'marriage', breakup: 'moving on', job: 'a job change', career: 'my work', money: 'money', move: 'a move', home: 'a home', health: 'my health', study: 'studying', family: 'family', friends: 'friends', conflict: 'making peace', create: 'my work', luck: 'luck', life: 'a fresh start', self: 'a fresh start', children: 'family' };
  // follow-ups that fit this question: a pool per topic and per question type, picked by the question itself so they change every time
  var NEXT_T = {
    love: [['Are they the one?', 'Is this person right for me?'], ['What is blocking love?', 'What is blocking love for me?'], ['Where will I meet them?', 'Where will I meet the right person?'], ['What do I keep repeating?', 'What pattern do I repeat in love?'], ['Should I make the first move?', 'Should I make the first move?']],
    marriage: [['Love or arranged?', 'Will my marriage be love or arranged?'], ['What will they be like?', 'What will my partner be like?'], ['Is this year the year?', 'Will I get married this year?'], ['What should I fix first?', 'What should I work on before marriage?']],
    breakup: [['Will they come back?', 'Will they come back?'], ['How do I let go?', 'How do I move on?'], ['When does it stop hurting?', 'When will I feel better?'], ['Was it meant to end?', 'Was it meant to end?']],
    job: [['Should I quit?', 'Should I quit my job?'], ['When will the offer come?', 'When will I get a job offer?'], ['Which field suits me?', 'What work suits me best?'], ['Ask for a raise?', 'Should I ask for a raise?']],
    career: [['Am I on the right path?', 'Am I on the right career path?'], ['When do I get promoted?', 'When will I get promoted?'], ['Start my own thing?', 'Should I start my own business?'], ['What am I meant to do?', 'What is my purpose?']],
    money: [['Where will it come from?', 'Where will money come from?'], ['Should I invest now?', 'Is this a good time to put money in?'], ['Why does it slip away?', 'Why does money leave me?'], ['Will I be rich?', 'Will I be wealthy?']],
    health: [['What should I eat?', 'What should I eat for my health?'], ['When will I feel better?', 'When will my health improve?'], ['What drains me?', 'What drains my energy?']],
    move: [['Abroad or stay?', 'Should I move abroad?'], ['Which city suits me?', 'Which place suits me?'], ['When should I move?', 'When should I move?']],
    family: [['How do I make peace?', 'How do I make peace with my family?'], ['Will they understand me?', 'Will my family understand me?']],
    friends: [['Who is a true friend?', 'Who is a true friend to me?'], ['Why do I feel alone?', 'Why do I feel alone?']],
    study: [['Will I pass?', 'Will I pass my exam?'], ['Which course?', 'Which subject suits me?'], ['How do I focus?', 'How do I focus better?']],
    self: [['What is my gift?', 'What is my gift?'], ['What holds me back?', 'What holds me back?'], ['What is this year about?', 'What is this year about for me?']],
    today: [['What to avoid today?', 'What should I avoid today?'], ['What about tomorrow?', 'What is tomorrow like?'], ['Lucky colour today?', 'What is my lucky colour today?'], ['Best hour today?', 'What is the best time today?']]
  };
  function nextFor(rq, F, ctx) {
    var t = rq.topic, ask = TOPIC_ASK[t] || 'it', who = F.person ? nm(F.person) : '', pool = [];
    var h = 0; for (var i = 0; i < (rq.norm || '').length; i++) h = (h * 31 + rq.norm.charCodeAt(i)) >>> 0;
    var seen = function (q) { return q.toLowerCase().replace(/[^a-z ]/g, '') === (rq.norm || '').replace(/[^a-z ]/g, ''); };
    if (rq.kind === 'when' && !/day|date/.test(rq.norm)) pool.push(['Which day exactly?', 'Which day is best for ' + ask + '?']);
    if (rq.kind === 'yesno') pool.push(['What if I wait?', 'Should I wait on ' + ask + '?']);
    if (rq.kind === 'day') pool.push(['What could go wrong?', 'What should I watch out for with ' + ask + '?']);
    if (who && !/feel|think/.test(rq.norm)) pool.push(['What does ' + who + ' feel?', 'What does ' + who + ' feel about me?']);
    (NEXT_T[t] || NEXT_T.self).forEach(function (x) { if (!seen(x[1])) pool.push(x); });
    // keep the first fitted one, then rotate the rest by the question
    var head = pool.length && rq.kind !== 'how' ? [pool.shift()] : [];
    var k = pool.length ? h % pool.length : 0; pool = pool.slice(k).concat(pool.slice(0, k));
    var out = head.concat(pool.slice(0, 2));
    out.push(F.card ? ['Three cards on it', '@spread:' + t] : ['Pull a card on it', '@spread:' + t]);
    if ((!F.V || !F.V.timeKnown) && rq.kind === 'when' && h % 3 === 0) out.push(['Add my birth time', '@tob']);
    return out.slice(0, 4);
  }

  /* the brief an AI gets, so it re-phrases the computed answer and never contradicts it */
  function brief(res) {
    var F = res.facts, rq = res.q;
    var L = ['COMPUTED ANSWER (from the chart; keep its verdict, its window and its move, word them your way, add one specific detail from my life if you know one):', res.text,
      'FACTS: topic ' + rq.topic + '; question type ' + rq.kind + '; personal year ' + F.py + ' (' + F.yearName + '); personal month ' + F.pm + '; day number ' + F.pd + '; Moon ' + F.phase + ' in ' + F.moon + '; day ruler ' + F.ruler + (F.when ? '; window ' + F.when : '') + (F.person ? '; person ' + nm(F.person) + ' (' + (F.person.role || '') + ')' : '') + '.',
      (F.V ? 'VEDIC: birth star ' + F.V.birthName + '; Moon today in ' + F.V.todayName + ' (' + F.V.todayClass + ' star); today is ' + F.V.taraName + ' for them' + (F.V.goodDay ? '; best day for this ' + goodDayShort(F.V, F.now) : '') + (F.V.dasha ? '; in their ' + F.V.dasha.lord + ' period with a ' + F.V.dasha.sub + ' stretch' : '') + '.' : ''),
      (F.card ? 'CARD DRAWN: ' + TAROT().title(F.card) + ': ' + TAROT().meaning(F.card) : ''),
      'Answer in at most 5 short sentences, plain words, second person, no hedging, no emojis. Name a star or card only with what it means in plain words.'];
    return L.filter(Boolean).join('\n');
  }


  /* what the hosted model gets: which bank entry fits this chart (lean, element, year phase), the verdict and the
     window it must keep, and the chart facts in plain words. No name, birth date or account goes with it; only the first name of someone they ask about. */
  var ELEMENT = { Aries: 'f', Leo: 'f', Sagittarius: 'f', Taurus: 'e', Virgo: 'e', Capricorn: 'e', Gemini: 'a', Libra: 'a', Aquarius: 'a', Cancer: 'w', Scorpio: 'w', Pisces: 'w' };
  var EL_WORD = { f: 'fire: bold, quick, proud', e: 'earth: careful, practical, steady', a: 'air: a thinker and talker, restless', w: 'water: feeling, intuitive, private' };
  var PHASE = { 1: 1, 4: 2, 8: 2, 22: 2, 2: 3, 6: 3, 11: 3, 3: 4, 5: 4, 7: 5, 9: 5 };
  var PHASE_WORD = { 1: 'a year of fresh starts', 2: 'a year of building and steady work', 3: 'a year of partnership and home', 4: 'a year of change and movement', 5: 'a year of endings and clearing out' };
  function hosted(res, q) {
    var F = res.facts, rq = res.q, el = ELEMENT[F.sun] || 'e', ph = PHASE[F.fy] || 2, thisY = F.focusYear === F.now.getFullYear();   // the year the answer is about, the same one the verdict was scored on
    var lean = F.score >= 1.5 ? 'y' : F.score >= -0.5 ? 'm' : 'n';
    var yn = rq.kind === 'yesno' || rq.kind === 'should';
    var verdict = yn ? (lean === 'y' ? 'Yes.' : lean === 'm' ? 'Not settled: it depends on one thing they do.' : 'No, not as things stand.')
      : (lean === 'y' ? 'The chart favours this.' : lean === 'm' ? 'Mixed: their own effort decides it.' : 'The chart is against this for now.');
    var facts = ['Sun in ' + F.sun + ' (' + EL_WORD[el] + ').', (thisY ? 'This year is ' : F.focusYear + ' is ') + PHASE_WORD[ph] + ' for them (a ' + F.fy + ' year in numerology).', F.lifePath ? 'Life path ' + F.lifePath + '.' : '',
      F.person ? 'The person this is about: ' + nm(F.person) + (F.person.role ? ', their ' + String(F.person.role).toLowerCase() : '') + '.' : '']
      .concat((res.paras || []).filter(function (x) { return x !== res.seen; })).filter(Boolean).join(' ').replace(/\s+/g, ' ');
    return { q: String(q || res.asked || '').slice(0, 300), lean: lean, el: el, phase: ph, verdict: verdict, timing: (F.when || '').slice(0, 160), facts: facts.slice(0, 800), topic: rq.topic };
  }

  /* ---------- the cache: same person + same question = same answer ---------- */
  function cacheKey(pid) { return 'prophexy.answers::' + pid; }
  function cached(pid, key) { try { var c = JSON.parse(localStorage.getItem(cacheKey(pid))) || {}; return c[key] || null; } catch (e) { return null; } }
  function remember(pid, key, entry) {
    try { var c = JSON.parse(localStorage.getItem(cacheKey(pid))) || {}; c[key] = entry; var ks = Object.keys(c); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete c[k]; }); localStorage.setItem(cacheKey(pid), JSON.stringify(c)); } catch (e) { /* full */ }
  }

  /* ================= the day: every system read for one date, then put together ================= */
  // Vedic weekday colours, a direction to face, and the day you should not travel toward (disha shool)
  var LORD = {
    Sun: { colour: ['Orange', '#e8772e'], face: 'east', stone: 'ruby' }, Moon: { colour: ['White', '#f4f1ea'], face: 'north-west', stone: 'pearl' },
    Mars: { colour: ['Red', '#c8322b'], face: 'south', stone: 'red coral' }, Mercury: { colour: ['Green', '#2f8f4e'], face: 'north', stone: 'emerald' },
    Jupiter: { colour: ['Yellow', '#e9c13b'], face: 'north-east', stone: 'yellow sapphire' }, Venus: { colour: ['Pink', '#e7a1b0'], face: 'south-east', stone: 'diamond or white sapphire' },
    Saturn: { colour: ['Navy blue', '#1f2f5c'], face: 'west', stone: 'blue sapphire' }, Rahu: { stone: 'hessonite' }, Ketu: { stone: 'cat’s eye' } };
  var NO_TRAVEL = ['west', 'east', 'north', 'north', 'south', 'west', 'east'];          // Sun..Sat
  var RAHU_KAAL = [[16.5, 18], [7.5, 9], [15, 16.5], [12, 13.5], [13.5, 15], [10.5, 12], [9, 10.5]]; // Sun..Sat, with sunrise about 6
  var CHALDEAN = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
  var DAY_LORD = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  var SIGN_LORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  var HORA_FOR = { Jupiter: 'asking, money and anything you want to grow', Venus: 'love, beauty and buying', Mercury: 'messages, calls and signing', Sun: 'being seen and meeting people in charge',
    Moon: 'family and anything gentle', Mars: 'hard work, sport and a fight worth having', Saturn: 'finishing chores and paperwork' };
  var CLASS_DO = { fixed: ['sign or commit to something long-term', 'plant, build, or move in'], movable: ['travel or make the change', 'buy a vehicle or try somewhere new'],
    swift: ['start the new thing', 'buy, learn, or see a doctor'], soft: ['meet someone, dress up, make something beautiful', 'repair a friendship'],
    fierce: ['have the hard conversation', 'compete; go for the win'], sharp: ['end what has run its course', 'cut, clear out, declutter'], mixed: ['do the everyday work well', 'tidy loose ends'] };
  var CLASS_AVOID = { fixed: 'travel for something new', movable: 'signing anything for life', swift: 'promises meant to last years', soft: 'picking fights',
    fierce: 'launches, weddings and first dates', sharp: 'starting anything you want to keep', mixed: 'big beginnings' };
  var PD_SCORE = { 1: 1, 2: 0, 3: 0.5, 4: 0, 5: 0, 6: 0.5, 7: -0.5, 8: 1, 9: -0.5, 11: 0.5, 22: 0.5 };
  var PD_IS = { 1: 'a day for starting', 2: 'a day for partners and patience', 3: 'a day for being heard', 4: 'a day for steady work', 5: 'a day of change', 6: 'a day for home and love',
    7: 'a quiet, inward day', 8: 'a day of money and power', 9: 'a day for endings', 11: 'a day of strong hunches', 22: 'a day for big plans' };
  var AREAS = [['love', 'Love', 'Venus', ['soft', 'fixed']], ['money', 'Money', 'Jupiter', ['swift', 'fixed']], ['work', 'Work', 'Saturn', ['fixed', 'swift']], ['health', 'Health', 'Mars', ['swift', 'soft']]];
  function hhmm(h) { var H = Math.floor(h), M = Math.round((h - H) * 60); return (H < 10 ? '0' : '') + H + ':' + (M < 10 ? '0' : '') + M; }
  function word(sc) { return sc >= 0.5 ? 'Go' : sc <= -0.5 ? 'Wait' : 'Mixed'; }

  // where today's Moon sits counted from your own sign: the part of your life the day lights up. Different for each sign.
  var HOUSE = [null,
    { on: 'you', 'do': 'do the one thing you want for yourself', avoid: 'saying yes just to be liked', night: 'the evening is yours; you are noticed more than usual', night2: 'people still look to you tonight; say what you want plainly', do2: 'ask for what you want in plain words', avoid2: 'putting yourself last again' },
    { on: 'money and food', 'do': 'look at what you earned and spent this week', avoid: 'buying something to feel better', night: 'money and a good meal are on your mind', night2: 'you want comfort tonight: good food, your own bed, nothing new', do2: 'cook or eat one proper meal', avoid2: 'lending what you cannot spare' },
    { on: 'messages and short trips', 'do': 'send the message you have been drafting', avoid: 'passing on gossip', night: 'your phone stays busy and small errands pile up', night2: 'a conversation runs longer than you planned tonight', do2: 'make the short call you keep putting off', avoid2: 'replying to everything at once' },
    { on: 'home and rest', 'do': 'fix one thing at home', avoid: 'bringing work home', night: 'you want to be home early, and you should be', night2: 'family or the house takes your evening; let it', do2: 'call home or sit with family for a while', avoid2: 'staying out late' },
    { on: 'love and play', 'do': 'make time for what you enjoy', avoid: 'betting on a hunch', night: 'you feel playful and a little romantic', night2: 'you want fun more than rest tonight; make a small plan', do2: 'tell someone you like them, or show it', avoid2: 'showing off' },
    { on: 'daily work and health', 'do': 'clear the task you have been dodging', avoid: 'skipping meals or sleep', night: 'your body asks for an early night', night2: 'small chores nag at you tonight; do one and stop', do2: 'tidy your desk or your list before you start', avoid2: 'taking on other people’s chores' },
    { on: 'partners', 'do': 'ask the other person what they want', avoid: 'deciding alone for two people', night: 'one person takes up most of your evening', night2: 'someone wants your full attention tonight; give it for an hour', do2: 'meet them halfway on one small thing', avoid2: 'keeping score' },
    { on: 'shared money and secrets', 'do': 'check a bill, a loan or a password', avoid: 'lending money or sharing a secret', night: 'you feel more than you show', night2: 'something private sits on your mind tonight; you do not have to share it yet', do2: 'settle one thing you owe', avoid2: 'digging into someone else’s business' },
    { on: 'luck and learning', 'do': 'say yes to the plan that takes you somewhere new', avoid: 'arguing about beliefs', night: 'you feel lucky and restless; plan a trip', night2: 'your mind is far from home tonight; read, watch or plan something big', do2: 'learn one thing from someone who knows more', avoid2: 'promising more than you can do' },
    { on: 'career', 'do': 'show your work to the person who decides', avoid: 'cutting corners where it shows', night: 'work follows you home, and it is worth it', night2: 'you think about where your work is going tonight; write down one next step', do2: 'finish the piece of work people will see', avoid2: 'arguing with the boss' },
    { on: 'friends and gains', 'do': 'ask a friend for the favour', avoid: 'cancelling on people', night: 'friends pull you out, or into a long chat', night2: 'a group plan or an old friend comes up tonight; say yes', do2: 'reach out to a friend you have not spoken to in a while', avoid2: 'going along with the group against your own sense' },
    { on: 'rest and letting go', 'do': 'finish early and switch off', avoid: 'overspending and late nights', night: 'you need quiet and a long sleep', night2: 'you are slower than usual tonight; cancel one thing', do2: 'spend an hour alone with no plan', avoid2: 'crowds and noise' }];
  // what the day's star, counted from your birth star, asks of you
  var TARA_DO = ['keep the day simple and close to home', 'ask about money; it is your wealth day', 'double-check before you send or sign', 'settle something you want to last', 'do the slow, patient task', 'go after the thing you want most', 'rest more than you think you need', 'lean on a friend; people help you today', 'make your biggest ask of the month'];
  var TARA_AVOID = ['taking on anything extra; it is your own star, a sensitive day', '', 'starting anything new; it is a danger day', '', 'pushing; expect delays', '', 'starting anything new; it is the hardest day of your cycle', '', ''];
  var NUM_LORD = { 1: 'Sun', 2: 'Moon', 3: 'Jupiter', 4: 'Rahu', 5: 'Mercury', 6: 'Venus', 7: 'Ketu', 8: 'Saturn', 9: 'Mars', 11: 'Moon', 22: 'Rahu' };
  var NODE_COLOUR = { Rahu: ['Smoky grey', '#6b6b72'], Ketu: ['Brown', '#7a5a3c'] };
  function day(ctx, date, card) {
    var S = SKY(); if (!S) return null;
    var now = date || new Date(), wd = now.getDay(), noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    var q = String(ctx.dob).split('-').map(Number), sunIdx = Math.max(0, SIGNS.indexOf(ctx.sun));
    var pos = S.positions(noon), V = vedic(ctx, noon, 'life'), sys = [];
    // 1. western: where today's Moon and the fast planets sit against your Sun sign
    var moonIdx = Math.floor(pos.Moon / 30) % 12, rel = relation(moonIdx, sunIdx), wsc = rel === 'trine' || rel === 'sextile' ? 1 : rel === 'square' || rel === 'opp' ? -1 : rel === 'conj' ? 0.5 : 0;
    var hits = [];
    ['Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury'].forEach(function (pl) {
      var r = relation(Math.floor(pos[pl] / 30) % 12, sunIdx), x = relScore(r, pl, 'life') * (pl === 'Jupiter' || pl === 'Saturn' ? 0.35 : 0.5);
      wsc += x; if (Math.abs(x) >= 0.5) hits.push([pl, r, x]);
    });
    var RELW = { trine: 'in harmony with', sextile: 'friendly to', conj: 'right on', square: 'rubbing against', opp: 'opposite' };
    var top = hits.sort(function (a, b) { return Math.abs(b[2]) - Math.abs(a[2]); })[0];
    sys.push({ k: 'western', name: 'Your signs', score: wsc, word: word(wsc),
      line: 'The Moon is in ' + SIGNS[moonIdx] + (RELW[rel] ? ', ' + RELW[rel] + ' your ' + ctx.sun + ' Sun' : '') + (top ? '; ' + top[0] + ' is ' + RELW[top[1]] + ' it' : '') + '.' });
    // 2. vedic: the day's star counted from your birth star
    var vsc = V ? V.taraScore + (V.todayClass === 'sharp' || V.todayClass === 'fierce' ? -0.3 : 0) : 0;
    // the minute the Moon leaves today's star, and what the next one is for you
    var change = '';
    if (V) {
      var t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1), n0 = nakAt(t0), lo = t0, hi = null;
      for (var m10 = 1; m10 <= 180 && !hi; m10++) { var tt = new Date(t0.getTime() + m10 * 6e5); if (nakAt(tt) !== n0) hi = tt; else lo = tt; }
      if (hi) { while (hi - lo > 6e4) { var mid = new Date((lo.getTime() + hi.getTime()) / 2); if (nakAt(mid) === n0) lo = mid; else hi = mid; }
        var nn = nakAt(hi), nt = ((nn - V.birthNak) % 27 + 27) % 27 % 9, same = hi.getDate() === now.getDate();
        change = (hi.getHours() < 10 ? '0' : '') + hi.getHours() + ':' + (hi.getMinutes() < 10 ? '0' : '') + hi.getMinutes() + (same ? '' : ' tomorrow');
        V.until = { at: change, nextName: NAK[nn][0], nextTara: TARA[nt][0], nextScore: TARA[nt][2], startNak: NAK[n0][0], startTara: TARA[((n0 - V.birthNak) % 27 + 27) % 27 % 9][0] }; }
    }
    var U = V && V.until;
    if (V) sys.push({ k: 'vedic', name: 'Vedic stars', score: vsc, word: word(vsc), line: U && U.startNak !== V.todayName ? 'The Moon moved into ' + V.todayName + ' at ' + U.at + '; from your birth star ' + V.birthName + ', that is ' + V.taraName + '.' :
      'The Moon is in ' + V.todayName + ' until ' + (U ? U.at : 'tonight') + '; from your birth star ' + V.birthName + ', that is ' + V.taraName + (U ? '. Then it moves into ' + U.nextName + ', ' + U.nextTara : '') + '.' });
    // 3. numbers: your personal day
    var pd = red(red(q[1]) + red(q[2]) + red(now.getFullYear()) + red(now.getMonth() + 1) + red(now.getDate())), nsc = PD_SCORE[pd] || 0;
    sys.push({ k: 'numbers', name: 'Your numbers', score: nsc, word: word(nsc), line: 'Personal day ' + pd + ', ' + PD_IS[pd] + '.' });
    // 4. the Moon's phase
    var el = ((pos.Moon - pos.Sun) % 360 + 360) % 360, age = el / 360 * 29.53;
    var ph = age < 1.85 || age > 27.68 ? ['new', 0.3, 'New moon: set the intention, start small.'] : age < 13 ? ['waxing', 0.5, 'Waxing Moon: things you start now grow.'] : age < 16.6 ? ['full', 0, 'Full Moon: finish, show, celebrate; don’t start.'] : ['waning', -0.5, 'Waning Moon: clear out and finish, don’t launch.'];
    sys.push({ k: 'moon', name: 'The Moon', score: ph[1], word: word(ph[1]), line: ph[2] });
    // 5. the card
    if (card && window.PXTarot) { var tl = window.PXTarot.lean(card); sys.push({ k: 'tarot', name: 'Your card', score: tl, word: word(tl), line: window.PXTarot.title(card) + ': ' + String(window.PXTarot.meaning(card)).split(/[.;]/)[0].replace(/^Yes, /, '').toLowerCase() + '.' }); }
    var go = sys.filter(function (x) { return x.word === 'Go'; }).length, wait = sys.filter(function (x) { return x.word === 'Wait'; }).length;
    var total = sys.reduce(function (a, x) { return a + x.score; }, 0), verdict = go - wait >= 2 && go >= 3 ? 'go' : wait - go >= 1 || total < -0.5 ? 'wait' : 'mixed';
    var agree = verdict === 'wait' ? wait + ' of ' + sys.length + ' say hold back' : go + ' of ' + sys.length + ' say go' + (wait ? ', ' + wait + ' say wait' : '');
    // areas of life, each 1 to 5
    var areas = AREAS.map(function (a) {
      var r = relation(Math.floor(pos[a[2]] / 30) % 12, sunIdx), sc = 3 + relScore(r, a[2], a[0]) * 0.6 + (V ? V.taraScore * 0.4 + (a[3].indexOf(V.todayClass) >= 0 ? 0.6 : 0) : 0) + (S.retro(a[2], noon) ? -0.6 : 0);
      if (a[0] === 'money' && (pd === 8 || (V && V.tara === 1))) sc += 0.6; if (a[0] === 'love' && (pd === 6 || pd === 2)) sc += 0.6;
      return { k: a[0], name: a[1], score: Math.max(1, Math.min(5, Math.round(sc))) };
    });
    // lucky things
    var lordD = DAY_LORD[wd], L = LORD[lordD], start = 6, horas = [];
    var firstIdx = CHALDEAN.indexOf(lordD);
    for (var i = 0; i < 16; i++) horas.push({ from: start + i, lord: CHALDEAN[(firstIdx + i) % 7] });
    var mine = SIGN_LORD[sunIdx], rk = RAHU_KAAL[wd];
    // your best hour is the hour of your own planet: the lord of your sign, or of your birth star when that one is harsh
    var birthLord = V ? DASHA[V.birthNak % 9][0] : mine, soft = function (pl) { return pl && pl !== 'Saturn' && pl !== 'Mars' && pl !== 'Rahu' && pl !== 'Ketu'; };
    var myHour = soft(mine) ? mine : soft(birthLord) ? birthLord : 'Jupiter', hourWhy = myHour === mine ? 'the planet of your sign, ' + ctx.sun : myHour === birthLord ? 'the planet of your birth star' : 'the kindest planet of the day';
    var pickH = horas.filter(function (h) { return h.from >= 8 && h.from <= 20 && !(h.from < rk[1] && h.from + 1 > rk[0]); })
      .sort(function (a, b) { var r = function (h) { return (h.lord === myHour ? 4 : h.lord === 'Jupiter' ? 3 : h.lord === 'Venus' ? 2.5 : h.lord === 'Mercury' ? 1.5 : BENEFIC[h.lord] ? 1 : 0) - h.from * 0.01; }; return r(b) - r(a); })[0];
    // your colour is the colour of the planet that rules your own day number, so it differs person to person
    var numLord = NUM_LORD[pd] || lordD; L = { colour: NODE_COLOUR[numLord] || (LORD[numLord] && LORD[numLord].colour) || L.colour };
    var house = ((moonIdx - sunIdx) % 12 + 12) % 12 + 1, HS = HOUSE[house];
    var lucky = { colour: L.colour[0], hex: L.colour[1], colourLord: numLord, hourWhy: hourWhy, number: pd, hour: hhmm(pickH.from) + '–' + hhmm(pickH.from + 1), hourLord: pickH.lord, hourFor: HORA_FOR[pickH.lord],
      noTravel: NO_TRAVEL[wd], rahu: hhmm(rk[0]) + '–' + hhmm(rk[1]), stone: LORD[birthLord].stone, stoneLord: birthLord };
    // what to do, what to avoid
    var dos = [], avoid = [];
    // yours first: the part of life the Moon lights for your sign, then what the day's star is from your birth star; what is the same for everyone comes last
    // the Moon stays in one sign for two or three days: each house has a second line for the second day, so two days in a row never read the same
    var signAt = function (k) { return Math.floor(S.positions(new Date(noon.getTime() - k * 864e5)).Moon / 30) % 12; }, moonDay = signAt(1) !== moonIdx ? 0 : signAt(2) !== moonIdx ? 1 : 2;
    var two = moonDay === 1; dos.push(two ? HS.do2 : HS['do']); avoid.push(two ? HS.avoid2 : HS.avoid);
    if (V) { dos.push(TARA_DO[V.tara]); if (TARA_AVOID[V.tara]) avoid.unshift(TARA_AVOID[V.tara]); }
    var PD_DO = { 1: 'start the thing you keep postponing', 2: 'reply instead of pushing', 3: 'post, call, or say it out loud', 4: 'clear the boring task first', 5: 'take the unplanned option', 6: 'check on the person who never asks', 7: 'take an hour with no screen', 8: 'send the invoice or ask for the raise', 9: 'finish or end one thing', 11: 'act on your first instinct', 22: 'plan one size bigger' };
    dos.push(PD_DO[pd]);
    var PD_AVOID = { 1: 'waiting for permission', 2: 'forcing an answer out of someone', 3: 'saying more than you mean', 4: 'shortcuts', 5: 'locking in a plan too early', 6: 'carrying everyone else’s load', 7: 'crowded plans', 8: 'underpricing yourself', 9: 'holding on to what is finished', 11: 'talking yourself out of a hunch', 22: 'thinking small' };
    avoid.push(PD_AVOID[pd]);
    if (V) { dos.push(CLASS_DO[V.todayClass][0]); avoid.push(CLASS_AVOID[V.todayClass]); }
    if (S.retro('Mercury', noon)) avoid.push('signing contracts or buying gadgets; Mercury is moving backwards');
    if (S.retro('Venus', noon)) avoid.push('new romance or a new look; Venus is moving backwards');
    if (S.retro('Mars', noon)) avoid.push('picking fights; Mars is moving backwards');
    if (ph[0] === 'waning') avoid.push('launching; the Moon is waning');
    avoid.push('anything important between ' + lucky.rahu + ' (Rahu Kaal)');
    var uniq = function (a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); };
    // the lines come from different readers, so one can tell you to do what another tells you to avoid. Each line is tagged with what it pushes (p) and what it warns against (f); a line that clashes with one already kept is dropped. Avoid is settled first (the star's warning leads it), then Do.
    var PUSH = { start: /start the (thing|new)|go after|unplanned|say yes to the plan|make the change|somewhere new|one size bigger|biggest ask|one thing you want for yourself|go for the win|first instinct|waiting for permission|thinking small/, rest: /rest more|keep the day simple|finish early|hour alone|no screen|slow, patient/, commit: /sign or commit|want to last|plant, build/, flex: /unplanned|make the change|travel or|somewhere new/, hunch: /first instinct|unplanned|out of a hunch/, check: /double-check/, ask: /biggest ask|for the favour|ask for the raise|ask for what you want/, social: /lean on a friend|reach out to a friend|meet someone|ask a friend|show your work/, alone: /hour alone|no screen|switch off|close to home/, fight: /hard conversation|compete/, romance: /like them|dress up|meet someone/, spend: /\bbuy\b/, travel: /travel or|somewhere new/ };
    var WARN = { start: /starting anything|big beginnings|launch|anything extra|pushing; expect/, ask: /anything extra|pushing; expect/, commit: /locking in|signing|promis/, hunch: /betting on a hunch/, check: /out of a hunch/, travel: /travel for something new/, rest: /thinking small/, social: /crowd|staying out late|late nights/, alone: /cancelling on people/, fight: /picking fights|arguing|forcing an answer/, romance: /new romance|first dates/, spend: /buying|overspending/ };
    var OPP = { start: 'rest', rest: 'start', commit: 'flex', flex: 'commit', hunch: 'check', check: 'hunch', social: 'alone', alone: 'social' };
    var tagsOf = function (x, T) { var o = []; for (var k in T) if (T[k].test(x)) o.push(k); return o; }, keptP = [], keptF = [];
    var keep = function (list, isDo) { return uniq(list).filter(function (x) { var p = tagsOf(x, PUSH), f = isDo ? [] : tagsOf(x, WARN);
      var bad = p.some(function (t) { return keptF.indexOf(t) >= 0 || (keptP.indexOf(OPP[t]) >= 0 && p.indexOf(OPP[t]) < 0); }) || f.some(function (t) { return keptP.indexOf(t) >= 0; });
      if (!bad) { keptP = keptP.concat(p); keptF = keptF.concat(f); } return !bad; }); };
    if (V) dos.push(CLASS_DO[V.todayClass][1]);
    avoid = keep(avoid, false); dos = keep(dos, true); if (!dos.length) dos = ['keep to your usual routine'];
    return { date: now, verdict: verdict, total: total, agree: agree, systems: sys, areas: areas, lucky: lucky, dos: dos.slice(0, 3), avoid: avoid.slice(0, 4), pd: pd, vedic: V, phase: ph[0], house: house, houseOn: HS.on, night: two ? HS.night2 : HS.night, moonDay: moonDay, moonSign: SIGNS[moonIdx] };
  }

  /* ================= the look back: years that should have turned your life, so you can check us ================= */
  var PAST_IS = {
    'Saturn|0': ['Saturn came back to where it was when you were born', 'a reckoning. You had to grow up fast: more responsibility, a harder job, or something you had outgrown fell away'],
    'Saturn|180': ['Saturn stood opposite its place at your birth', 'pushback from outside. Someone or something tested you hard, and you found out what you would stand for'],
    'Saturn|90': ['Saturn squared its place at your birth', 'pressure. A wall at work or at home that you had to climb, slowly'],
    'Jupiter|0': ['Jupiter came back to where it was when you were born', 'an opening. A new place, a new teacher, or an offer that made your life bigger'],
    'Rahu|0': ['the Moon’s nodes came back to their place at your birth', 'a change of direction. You turned toward something that felt more like you'],
    dasha: ['a new planetary period began for you', ''] };
  function past(ctx, now) {
    var S = SKY(); if (!S) return [];
    now = now || new Date();
    var b = birthMoment(ctx), by = b.getFullYear(), out = [];
    var natal = { Saturn: S.lonOf('Saturn', b), Jupiter: S.lonOf('Jupiter', b), Rahu: S.lonOf('Rahu', b) };
    var seen = {};
    for (var t = new Date(by + 6, b.getMonth(), 1); t < now; t = new Date(t.getFullYear(), t.getMonth() + 1, 1)) {
      ['Saturn', 'Jupiter', 'Rahu'].forEach(function (pl) {
        var d = ((S.lonOf(pl, t) - natal[pl]) % 360 + 360) % 360;
        [0, 90, 180, 270].forEach(function (ang) {
          if (pl !== 'Saturn' && ang) return;
          var off = Math.min(Math.abs(d - ang), 360 - Math.abs(d - ang)); if (off > 2.5) return;
          var key = pl + '|' + (ang === 270 ? 90 : ang), last = seen[key];
          if (last && t.getFullYear() - last < 4) return;
          seen[key] = t.getFullYear();
          out.push({ key: key, year: t.getFullYear(), w: pl === 'Saturn' ? (ang === 0 ? 5 : ang === 180 ? 4 : 3) : pl === 'Rahu' ? 3.5 : 2.5 });
        });
      });
    }
    if (/^\d{1,2}:\d{2}/.test(ctx.tob || '')) {
      var lon = sidMoon(b), bn = Math.floor(lon / NSPAN) % 27, k = bn % 9, frac = (lon % NSPAN) / NSPAN;
      var st = new Date(b.getTime() - frac * DASHA[k][1] * 365.25 * 864e5);
      for (var i = 0; i < 9; i++) { st = new Date(st.getTime() + DASHA[k][1] * 365.25 * 864e5); k = (k + 1) % 9; if (st > now) break;
        if (st.getFullYear() - by >= 6) out.push({ key: 'dasha', year: st.getFullYear(), w: 4.5, lord: DASHA[k][0], is: DASHA[k][2] }); }
    }
    var q = String(ctx.dob).split('-').map(Number);
    var pyOf = function (y) { return red(red(q[1]) + red(q[2]) + red(y)); };
    out.forEach(function (e) { var age = e.year - by; e.age = age; e.sc = e.w + Math.max(0, 15 - (now.getFullYear() - e.year)) * 0.15 - (age < 16 ? 3 : 0) - (e.year >= now.getFullYear() ? 4 : 0); });
    out.sort(function (a, c) { return c.sc - a.sc; });
    var pick = [], years = {};
    out.forEach(function (e) { if (pick.length < 3 && !years[e.year] && !years[e.year - 1] && !years[e.year + 1] && e.age >= 12 && e.year < now.getFullYear()) { pick.push(e); years[e.year] = 1; } });
    return pick.sort(function (a, c) { return a.year - c.year; }).map(function (e) {
      var P0 = PAST_IS[e.key], py = pyOf(e.year);
      var why = e.key === 'dasha' ? 'Your ' + e.lord + ' period began, years of ' + e.is : cap0(P0[0]);
      var felt = e.key === 'dasha' ? 'life started asking different things of you' : P0[1];
      var num = py === 1 ? ' It was also a 1 year for you, a year of beginnings.' : py === 9 ? ' It was also a 9 year for you, a year of endings.' : '';
      return { id: e.key + '|' + e.year, year: e.year, age: e.age, why: why + '.', felt: cap0(felt) + '.', num: num };
    });
  }
  function cap0(x) { return x.charAt(0).toUpperCase() + x.slice(1); }

  /* ================= you and them: two charts side by side ================= */
  var GANA = 'DMRMDMDDRRMMDRDRDRRMMDRRMMD';
  var GANA_IS = { D: 'gentle and giving', M: 'practical and human', R: 'fierce and independent' };
  var ELEM = ['fire', 'earth', 'air', 'water'];
  function lpOf(dob) { return red(String(dob).replace(/-/g, '').split('').reduce(function (a, c) { return a + +c; }, 0)); }
  function sunOfDob(dob) { var q = String(dob).split('-').map(Number), m = q[1], d = q[2];
    var T = [[1, 20, 'Capricorn'], [2, 19, 'Aquarius'], [3, 21, 'Pisces'], [4, 20, 'Aries'], [5, 21, 'Taurus'], [6, 21, 'Gemini'], [7, 23, 'Cancer'], [8, 23, 'Leo'], [9, 23, 'Virgo'], [10, 23, 'Libra'], [11, 22, 'Scorpio'], [12, 22, 'Sagittarius']];
    for (var i = 0; i < T.length; i++) if (m < T[i][0] || (m === T[i][0] && d < T[i][1])) return T[i][2]; return 'Capricorn'; }
  function pair(A, B, now, cardB) {
    if (!SKY()) return null;
    now = now || new Date();
    var nm = String(B.name).split(' ')[0], sys = [], plus = [], minus = [];
    var sa = SIGNS.indexOf(A.sun), sbN = sunOfDob(B.dob), sb = SIGNS.indexOf(sbN), rel = relation(sb, sa);
    var REL = { conj: [1, 'You are both ' + sbN + ': you get each other fast, and you share the same blind spots.'], trine: [1.5, 'You are both ' + ELEM[sa % 4] + ' signs, ' + A.sun + ' and ' + sbN + ': it flows without trying.'],
      sextile: [1, A.sun + ' and ' + sbN + ' feed each other: ' + ELEM[sa % 4] + ' and ' + ELEM[sb % 4] + '.'], opp: [0.5, A.sun + ' and ' + sbN + ' are opposites: a strong pull, and real tension.'],
      square: [-1, A.sun + ' and ' + sbN + ' want different things at the same time; you’ll clash on pace.'], quiet: [-0.5, A.sun + ' and ' + sbN + ' speak different languages; it takes translating.'] };
    sys.push({ name: 'Your signs', score: REL[rel][0], word: word(REL[rel][0]), line: REL[rel][1] });
    var na = birthMoment(A), nb = birthMoment({ dob: B.dob, tob: B.tob || '' }), ka = Math.floor(sidMoon(na) / NSPAN) % 27, kb = Math.floor(sidMoon(nb) / NSPAN) % 27;
    var ga = GANA[ka], gb = GANA[kb], gsc = ga === gb ? 1 : (ga + gb).indexOf('R') < 0 ? 0.5 : (ga + gb).indexOf('D') < 0 ? -0.5 : -1;
    var t1 = ((kb - ka) % 27 + 27) % 27 % 9, t2 = ((ka - kb) % 27 + 27) % 27 % 9, good = function (t) { return TARA[t][2] > 0; };
    var tsc = good(t1) && good(t2) ? 1 : good(t1) || good(t2) ? 0 : -1, vsc = gsc + tsc;
    sys.push({ name: 'Vedic stars', score: vsc, word: word(vsc), line: 'Your birth star is ' + NAK[ka][0] + ', ' + nm + '’s is ' + NAK[kb][0] + '. ' +
      (ga === gb ? 'You share a temperament: both ' + GANA_IS[ga] + '. ' : 'You are ' + GANA_IS[ga] + '; ' + nm + ' is ' + GANA_IS[gb] + '. ') +
      (tsc > 0 ? 'Counted either way, each star is good for the other.' : tsc === 0 ? 'Counted one way your stars help each other; the other way, less so.' : 'Counted either way, your stars get in each other’s way.') });
    var la = lpOf(A.dob), lb = lpOf(B.dob), g = function (x) { x = x === 11 ? 2 : x === 22 ? 4 : x; return [1, 5, 7].indexOf(x) >= 0 ? 0 : [2, 4, 8].indexOf(x) >= 0 ? 1 : 2; };
    var pairS = [la, lb].sort().join('-'), nsc = /^(1-8|4-5|8-1|5-4)$/.test(pairS) ? -0.5 : g(la) === g(lb) ? 1 : 0;
    var NUMW = { 0: 'free spirits who need room', 1: 'builders who need things settled', 2: 'feelers who need to be heard' };
    sys.push({ name: 'Your numbers', score: nsc, word: word(nsc), line: 'Life paths ' + la + ' and ' + lb + '. ' + (nsc > 0 ? 'You are both ' + NUMW[g(la)] + '.' : nsc < 0 ? (pairS === '1-8' ? 'You both want to lead; take turns.' : 'One of you wants it steady, the other wants it new.') : 'Different needs; that can cover each other’s gaps.') });
    if (cardB && window.PXTarot) { var tl = window.PXTarot.lean(cardB); sys.push({ name: 'Your card', score: tl, word: word(tl), line: window.PXTarot.title(cardB) + ': ' + String(window.PXTarot.meaning(cardB)).split(/[.;]/)[0].replace(/^Yes, /, '').toLowerCase() + '.' }); }
    var go = sys.filter(function (x) { return x.word === 'Go'; }).length, wait = sys.filter(function (x) { return x.word === 'Wait'; }).length;
    var verdict = go >= 3 || (go >= 2 && !wait) ? 'go' : wait >= 2 ? 'wait' : 'mixed';
    // the next day both your stars are good: the day to talk
    var best = null;
    for (var i = 0; i < 14; i++) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 10), x1 = taraOf(ka, d), x2 = taraOf(kb, d), sc = TARA[x1][2] + TARA[x2][2] - i * 0.05;
      if (TARA[x1][2] > 0 && TARA[x2][2] > 0 && (!best || sc > best.sc)) best = { sc: sc, date: d }; }
    var when = best ? (best.date.toDateString() === now.toDateString() ? 'today' : best.date.toDateString() === addDays(now, 1).toDateString() ? 'tomorrow' : weekday(best.date) + ' ' + dayStr(best.date, now)) : '';
    return { name: nm, sunB: sbN, verdict: verdict, agree: go + ' of ' + sys.length + ' say you fit' + (wait ? ', ' + wait + ' say it takes work' : ''), systems: sys, talk: when };
  }

  window.PXOracle = { compose: compose, vedic: vedic, day: day, past: past, pair: pair, brief: brief, hosted: hosted, cached: cached, remember: remember, normalise: normalise, sunOf: sunOfDob, _fnv: fnv,
    topicOf: function (q, people) { var n = normalise(q); return n ? readQuestion(n, people || []).topic : null; } };
})();
