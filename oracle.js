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
    { k: 'job', w: /\b(job|interview|hired|offer letter|resign|quit|fired|layoff|laid off|boss|manager|promotion|raise|appraisal|colleague|office|switch jobs?)\b/, cyc: 8 },
    { k: 'career', w: /\b(career|calling|purpose|path|work|profession|startup|business|company|founder|launch|clients?|customers?|product)\b/, cyc: 8 },
    { k: 'money', w: /\b(money|rich|wealth|debt|loan|salary|income|invest\w*|savings?|afford|financ\w*|paid|funding|raise money|crypto|stocks?)\b/, cyc: 8 },
    { k: 'home', w: /\b(house|home|flat|apartment|buy a|property|rent|mortgage|land)\b/, cyc: 4 },
    { k: 'move', w: /\b(move|moving|relocat\w*|abroad|visa|emigrat\w*|new city|country|travel|trip|journey)\b/, cyc: 5 },
    { k: 'health', w: /\b(health|sick|ill|illness|pain|doctor|surgery|anxiety|depress\w*|sleep|weight|body|heal\w*|stress)\b/, cyc: 7 },
    { k: 'study', w: /\b(exam|study|studies|college|university|admission|course|degree|result|test|learn)\b/, cyc: 7 },
    { k: 'create', w: /\b(write|book|art|music|creative|create|design|content|famous|audience|followers|viral|post)\b/, cyc: 3 },
    { k: 'luck', w: /\b(luck|lucky|lottery|win|chance|fortune|blessing)\b/, cyc: 1 },
    { k: 'self', w: /\b(who am i|my purpose|my nature|personality|strength|weakness|i keep|why do i|what am i)\b/, cyc: 7 },
    { k: 'today', w: /\b(today|tonight|this morning|this evening|right now)\b/, cyc: 0 }
  ];
  var TOPIC_WORD = { marriage: 'marriage', breakup: 'an ending', love: 'love', children: 'a child', family: 'family', friends: 'your people', conflict: 'this rift',
    job: 'the job', career: 'your work', money: 'money', home: 'a home', move: 'the move', health: 'your body', study: 'the result', create: 'your work getting seen', luck: 'luck', self: 'you', today: 'today', life: 'this' };

  function readQuestion(n, people) {
    var topic = null;
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].w.test(n)) { topic = TOPICS[i]; break; }
    var kind = /^(when|how long|how soon|what (year|month|time)|by when)\b/.test(n) || /\b(when will|how long until|how soon)\b/.test(n) ? 'when'
      : /^(should i|shall i|is it (a )?(good|right|wise)|do i|would it be wise)\b/.test(n) ? 'should'
      : /^(will|is|are|am|does|do|did|can|could|would|has|have|was)\b/.test(n) ? 'yesno'
      : /^why\b/.test(n) ? 'why'
      : /^how\b/.test(n) ? 'how'
      : /^(who|which)\b/.test(n) ? 'who'
      : 'what';
    var named = (people || []).filter(function (p) { var nm = String(p.name || '').toLowerCase().split(/\s+/)[0]; return nm.length > 1 && new RegExp('\\b' + nm.replace(/[^a-z0-9]/g, '') + '\\b').test(n); });
    var scope = /\b(today|tonight|right now|this morning|this evening)\b/.test(n) ? 'day' : /\b(this week|tomorrow|weekend)\b/.test(n) ? 'week' : /\b(this month)\b/.test(n) ? 'month' : 'life';
    var ROLE_TOPIC = function (role) { role = String(role || '').toLowerCase();
      return /partner|crush|date|husband|wife|boyfriend|girlfriend/.test(role) ? 'love' : /^ex/.test(role) ? 'breakup' : /boss|manager|colleague|founder|client|mentor/.test(role) ? 'career'
        : /mother|mom|mum|father|dad|sister|brother|parent|family|son|daughter/.test(role) ? 'family' : /friend/.test(role) ? 'friends' : 'love'; };
    var byRole = named.length ? ROLE_TOPIC(named[0].role) : null;
    var CYC = { love: 6, breakup: 9, career: 8, family: 4, friends: 3 };
    if (!topic && byRole) topic = { k: byRole, cyc: CYC[byRole] };
    return { topic: topic ? topic.k : 'life', cycle: topic ? topic.cyc : 0, kind: kind, named: named, scope: scope };
  }

  /* ---------- computing the facts ---------- */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var CYCLE_NAME = { 1: 'a 1 year, the year things start', 2: 'a 2 year, the year of partners and waiting', 3: 'a 3 year, the year you get seen', 4: 'a 4 year, the year you build', 5: 'a 5 year, the year things move', 6: 'a 6 year, the year of love and home', 7: 'a 7 year, the quiet year', 8: 'an 8 year, the money and power year', 9: 'a 9 year, the year things end to make room', 11: 'an 11 year, a year of insight', 22: 'a 22 year, a year to build something big' };
  // how well this year's number carries each topic: +2 strongly, +1 helps, 0 neutral, -1 slows
  var AFFINITY = {
    1: { career: 2, job: 1, money: 1, move: 1, create: 1, love: 0, marriage: -1, breakup: 1, luck: 2, study: 0, health: 1, home: 0 },
    2: { love: 2, marriage: 1, conflict: 2, friends: 1, career: -1, job: 0, money: -1, move: -1, breakup: -1, family: 1 },
    3: { create: 2, friends: 2, love: 1, career: 1, job: 1, study: 1, money: 0, home: -1 },
    4: { home: 2, job: 1, career: 1, money: 1, family: 1, health: 1, move: -1, love: 0, luck: -1 },
    5: { move: 2, breakup: 1, career: 1, job: 2, luck: 1, love: 1, marriage: -1, home: -1 },
    6: { marriage: 2, love: 2, family: 2, children: 2, home: 1, health: 1, career: 0, move: -1 },
    7: { study: 2, health: 1, self: 2, money: -1, career: -1, love: -1, marriage: -1, move: 0 },
    8: { money: 2, career: 2, job: 2, home: 1, luck: 1, love: -1, health: -1 },
    9: { breakup: 2, move: 1, health: 0, love: -1, marriage: -1, career: 0, job: 1, conflict: 1 },
    11: { self: 2, create: 1, study: 1, love: 1, money: -1 },
    22: { career: 2, home: 2, money: 1, love: -1 }
  };
  var MOON_TOPIC = { Aries: 'drive', Taurus: 'money and comfort', Gemini: 'messages and talk', Cancer: 'home and family', Leo: 'being seen', Virgo: 'work and health', Libra: 'partners', Scorpio: 'what is hidden', Sagittarius: 'travel and big ideas', Capricorn: 'career', Aquarius: 'friends and the future', Pisces: 'feelings and rest' };
  var RULER_SAYS = { Sun: 'Sunday favours being seen', Moon: 'Monday favours feelings over plans', Mars: 'Tuesday favours a bold move', Mercury: 'Wednesday favours the message, the call, the contract', Jupiter: 'Thursday favours asking for more', Venus: 'Friday favours love and money', Saturn: 'Saturday favours finishing, not starting' };
  var ROLE_FOR = { love: ['partner', 'crush', 'date', 'ex'], marriage: ['partner'], breakup: ['ex', 'partner'], family: ['mother', 'mom', 'mum', 'father', 'dad', 'sister', 'brother', 'parent', 'family'], job: ['boss', 'manager', 'colleague', 'cofounder', 'co-founder'], career: ['cofounder', 'co-founder', 'boss', 'colleague', 'mentor'], friends: ['friend', 'best friend'], conflict: [] };

  function red(n) { while (n > 9 && n !== 11 && n !== 22) n = String(n).split('').reduce(function (a, c) { return a + +c; }, 0); return n; }
  function yearNum(dob, y) { var q = dob.split('-'); return red(red(+q[1]) + red(+q[2]) + red(y)); }
  function monthNum(dob, y, m) { return red(yearNum(dob, y) + red(m + 1)); }
  function matches(v, t) { return v === t || (t === 2 && v === 11) || (t === 4 && v === 22); }

  // the window for a topic: the next year whose number carries it, then the month inside it whose number does too
  function windowFor(dob, cycle, now, r) {
    if (!cycle) return null;
    var y0 = now.getFullYear(), m0 = now.getMonth();
    for (var i = 0; i < 10; i++) {
      var y = y0 + i, inYear = matches(yearNum(dob, y), cycle);
      var months = [];
      for (var m = (i === 0 ? m0 : 0); m < 12; m++) if (matches(monthNum(dob, y, m), cycle)) months.push(m);
      if (inYear && months.length) return { year: y, month: months[0], strong: true, yearsOut: i };
      if (i === 0 && months.length && !inYear) { var soft = { year: y, month: months[0], strong: false, yearsOut: 0 }; var later = windowFor(dob, cycle, new Date(y0 + 1, 0, 1), r); soft.full = later; return soft; }
      if (inYear) return { year: y, month: (m0 + 2 + Math.floor(r() * 4)) % 12, strong: true, yearsOut: i };
    }
    return null;
  }
  function whenText(w, now) {
    if (!w) return '';
    var t = MONTHS[w.month] + (w.year !== now.getFullYear() ? ' ' + w.year : '');
    if (w.year === now.getFullYear() && w.month === now.getMonth()) t = 'this month, ' + MONTHS[w.month];
    return t;
  }

  function facts(ctx, rq, r) {
    var now = ctx.now || new Date(), dob = ctx.dob;
    var py = yearNum(dob, now.getFullYear()), pm = monthNum(dob, now.getFullYear(), now.getMonth());
    var aff = (AFFINITY[py] || {})[rq.topic] || 0, affM = (AFFINITY[pm] || {})[rq.topic] || 0;
    var waxing = /waxing|new|first/i.test(ctx.phase || '');
    var score = aff * 2 + affM + (waxing ? 1 : 0) + (ctx.pd && matches(ctx.pd, rq.cycle) ? 1 : 0);
    var w = windowFor(dob, rq.cycle, now, r);
    var role = ROLE_FOR[rq.topic] || [];
    var person = rq.named[0] || (ctx.people || []).find(function (p) { return role.indexOf(String(p.role || '').toLowerCase()) >= 0; }) || null;
    return { py: py, pm: pm, pd: ctx.pd, score: score, aff: aff, waxing: waxing, window: w, when: whenText(w, now), person: person,
      moon: ctx.msign, moonTopic: MOON_TOPIC[ctx.msign] || '', phase: ctx.phase, ruler: ctx.ruler, sun: ctx.sun, animal: ctx.animal, lifePath: ctx.lifePath,
      yearName: CYCLE_NAME[py] || ('a ' + py + ' year'), monthNum: pm };
  }

  /* ---------- writing the answer (seeded, so the same question reads the same) ---------- */
  function nm(p) { return p ? String(p.name || '').split(/\s+/)[0] : ''; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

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
    return s >= 4 ? pick(r, yes) : s >= 2 ? pick(r, lean) : s >= 0 ? pick(r, wait) : pick(r, no);
  }

  function why(F, rq, r) {
    var tw = TOPIC_WORD[rq.topic] || 'this';
    var lines = F.aff > 0 ? [
      'You are in ' + F.yearName + ', and ' + tw + ' is exactly what this year is built to carry.',
      'This is ' + F.yearName + '; ' + tw + ' is the current you’re already in, not one you have to fight.',
      'Your year number is ' + F.py + ', and it pushes ' + tw + ' forward whether you push or not.'
    ] : F.aff < 0 ? [
      'You are in ' + F.yearName + ', which pulls the other way from ' + tw + '.',
      'This is ' + F.yearName + '. It is not built for ' + tw + ', so forcing it now costs double.',
      'Your year number is ' + F.py + ', and it asks you to finish something else before ' + tw + '.'
    ] : [
      'You are in ' + F.yearName + ': it neither blocks nor gifts ' + tw + '; your effort decides it.',
      'This is ' + F.yearName + ', neutral ground for ' + tw + ': what you do this month counts more than luck.'
    ];
    var moon = F.waxing ? ['The Moon is building', 'The Moon is filling', 'A growing Moon'] : ['The Moon is emptying', 'The Moon is letting go', 'A shrinking Moon'];
    var tail = F.waxing ? ', which favours starting.' : ', which favours closing a loop first.';
    return pick(r, lines) + ' ' + pick(r, moon) + ' in ' + F.moon + tail;
  }

  function personLine(F, rq, r) {
    if (!F.person) return '';
    var n = nm(F.person), vibe = String(F.person.vibe || '').toLowerCase();
    var tense = /tense|complicated|hard|distant/.test(vibe);
    var a = tense ? [
      n + ' is part of the knot. The first move is yours, and it is smaller than you think: one plain sentence.',
      'With ' + n + ' it goes better if you say the quiet part out loud, once, without a speech.',
      n + ' is waiting for you to name it first. Short and calm beats right.'
    ] : [
      n + ' matters here more than you are letting on. Tell them before you decide.',
      'Bring ' + n + ' in early; they see something about this you don’t.',
      n + ' is on your side in this. Use that.'
    ];
    return pick(r, a);
  }

  function windowLine(F, rq, r) {
    if (!F.window) return '';
    var w = F.window, when = F.when;
    if (rq.kind === 'when') {
      var outer = w.full ? (MONTHS[w.full.month] + ' ' + w.full.year) : (MONTHS[(w.month + 3) % 12] + (w.month + 3 > 11 ? ' ' + (w.year + 1) : (w.year !== new Date().getFullYear() ? ' ' + w.year : '')));
      return pick(r, ['Most likely ' + when + '. ', 'Watch ' + when + '. ', 'It turns in ' + when + '. ']) +
        pick(r, ['If it slips, ' + outer + ' at the latest.', 'At the outside, ' + outer + '.', 'Give it until ' + outer + ' before you call it.']);
    }
    return pick(r, ['The window opens in ' + when + '.', 'Your best window is ' + when + '.', 'Mark ' + when + '; that is when it moves.']);
  }

  function todayLine(F, ctx, r) {
    var a = [RULER_SAYS[F.ruler] + ', and the Moon in ' + F.moon + ' points at ' + F.moonTopic + '.',
      'Today the Moon sits in ' + F.moon + ', so ' + F.moonTopic + ' is where the day leans; ' + RULER_SAYS[F.ruler].replace(/^\w+ /, 'the day ') + '.'];
    var pdW = { 1: 'start something', 2: 'wait for the other side', 3: 'say it out loud', 4: 'do the boring part', 5: 'take the detour', 6: 'look after someone', 7: 'be alone for an hour', 8: 'ask for the money', 9: 'finish something', 11: 'trust the first instinct', 22: 'think one size bigger' };
    return pick(r, a) + ' Your day number is ' + F.pd + ': ' + (pdW[F.pd] || 'keep it simple') + '.';
  }

  var MOVES = {
    love: ['Send the message you drafted and deleted.', 'Ask for the plan, not the feeling.', 'Say what you want in one sentence.'],
    marriage: ['Talk about the when, not the if.', 'Ask the practical question you have been avoiding.', 'Name a month out loud.'],
    breakup: ['Stop checking. One week, no looking.', 'Write the goodbye; you don’t have to send it.', 'Give back what is still theirs.'],
    job: ['Apply to the one you think is out of reach.', 'Ask for the number, in writing.', 'Update the one line on your profile that undersells you.'],
    career: ['Tell one person the real plan.', 'Ship the small version this week.', 'Cut the task you keep for show.'],
    money: ['Move one fixed amount on the 1st, every month.', 'Raise your price for the next new client.', 'Chase the payment you are owed.'],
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
    life: ['Do the one thing you would do if you were sure.', 'Make it smaller and start today.', 'Ask the person who would know.'],
    today: ['Do the hardest thing before noon.', 'Leave one evening hour empty.', 'Answer the message you are avoiding.']
  };

  function compose(ctx, q) {
    var n = normalise(q);
    if (!n) return null;
    var rq = readQuestion(n, ctx.people);
    var now = ctx.now || new Date();
    var bucket = rq.scope === 'day' ? ctx.day : rq.scope === 'week' ? ctx.day.slice(0, 8) + Math.ceil(now.getDate() / 7) : rq.scope === 'month' ? ctx.day.slice(0, 7) : 'life';
    var key = fnv(ctx.pid + '|' + n + '|' + bucket).toString(36);
    var r = rng(fnv(key + '|' + ctx.dob));
    var F = facts(ctx, rq, r);
    var parts = [];
    if (rq.topic === 'today' || rq.scope === 'day') {
      parts.push(todayLine(F, ctx, r));
      if (rq.kind === 'yesno' || rq.kind === 'should') parts.unshift(verdict(F, rq, r));
    } else if (rq.kind === 'when') {
      parts.push(windowLine(F, rq, r) || 'Not on a date; on a decision. It moves the week you decide.');
      parts.push(why(F, rq, r));
    } else if (rq.kind === 'yesno' || rq.kind === 'should') {
      parts.push(verdict(F, rq, r));
      parts.push(why(F, rq, r));
      var wl = windowLine(F, rq, r); if (wl) parts.push(wl);
    } else if (rq.kind === 'why') {
      parts.push(pick(r, ['Because it is meant to teach you to ask sooner.', 'Because you are carrying someone else’s pace.', 'Because the old version of this ended and the new one hasn’t started yet.', 'Because you are ready before the timing is.']));
      parts.push(why(F, rq, r));
    } else if (rq.kind === 'who') {
      parts.push(F.person ? cap(nm(F.person)) + '. You already know it.' : pick(r, ['Someone you already know, met through work or a friend, not a stranger.', 'Someone older than you expect, and calmer.', 'The person who answers fastest when you need help.']));
      parts.push(why(F, rq, r));
    } else {
      parts.push(why(F, rq, r));
      var wl2 = windowLine(F, rq, r); if (wl2) parts.push(wl2);
    }
    var pl = personLine(F, rq, r); if (pl) parts.push(pl);
    var move = pick(r, MOVES[rq.topic] || MOVES.life);
    var head = parts[0], body = parts.slice(1).join(' ');
    parts.push('Do this: ' + move);
    var tone = rq.kind === 'yesno' || rq.kind === 'should' ? (F.score >= 2 ? 'yes' : F.score >= 0 ? 'hold' : 'no') : null;
    return { key: key, text: parts.join(' '), head: head, body: body, move: move, tone: tone, facts: F, q: rq, norm: n, bucket: bucket };
  }

  /* the brief an AI gets, so it re-phrases the computed answer and never contradicts it */
  function brief(res) {
    var F = res.facts, rq = res.q;
    var L = ['COMPUTED ANSWER (from the chart; keep its verdict, its window and its move, word them your way, add one specific detail from my life if you know one):', res.text,
      'FACTS: topic ' + rq.topic + '; question type ' + rq.kind + '; personal year ' + F.py + ' (' + F.yearName + '); personal month ' + F.pm + '; day number ' + F.pd + '; Moon ' + F.phase + ' in ' + F.moon + '; day ruler ' + F.ruler + (F.when ? '; window ' + F.when : '') + (F.person ? '; person ' + nm(F.person) + ' (' + (F.person.role || '') + ')' : '') + '.',
      'Answer in at most 4 short sentences, plain words, second person, no astrology jargon, no hedging, no emojis.'];
    return L.join('\n');
  }

  /* ---------- the cache: same person + same question = same answer ---------- */
  function cacheKey(pid) { return 'prophexy.answers::' + pid; }
  function cached(pid, key) { try { var c = JSON.parse(localStorage.getItem(cacheKey(pid))) || {}; return c[key] || null; } catch (e) { return null; } }
  function remember(pid, key, entry) {
    try { var c = JSON.parse(localStorage.getItem(cacheKey(pid))) || {}; c[key] = entry; var ks = Object.keys(c); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete c[k]; }); localStorage.setItem(cacheKey(pid), JSON.stringify(c)); } catch (e) { /* full */ }
  }

  window.PXOracle = { compose: compose, brief: brief, cached: cached, remember: remember, normalise: normalise, _fnv: fnv };
})();
