/* kismat tarot: the full 78-card deck (Rider-Waite order, matching art/cards/00-77.jpg), in plain words.
 * Each card: name, upright, reversed, and how it leans on a yes/no question (+1 yes, 0 depends, -1 no).
 * Draws are seeded, so the same question in the same week draws the same cards. Sets window.PXTarot. */
(function () {
  'use strict';
  var MAJ = [
    ['The Fool', 'A leap you are allowed to take without the full plan. Begin.', 'You are about to jump for the wrong reason. Look once more.', 1],
    ['The Magician', 'You already have what you need. This is yours to make happen.', 'Someone is performing, maybe you. Check what is real.', 1],
    ['The High Priestess', 'Say less and trust what you sense. The answer is not out loud yet.', 'You know, and you are pretending not to.', 0],
    ['The Empress', 'Something you planted is growing. Feed it and let it.', 'You are giving more than you get back.', 1],
    ['The Emperor', 'Take charge. Structure and a firm hand win this.', 'Control is costing you the people.', 1],
    ['The Hierophant', 'Do it the proven way. Ask someone who has done it.', 'The rule you are following isn’t yours.', 0],
    ['The Lovers', 'A real choice of the heart. Choose with your whole self.', 'Two things you want can’t both stay.', 1],
    ['The Chariot', 'Drive. Momentum is on your side if you hold the reins.', 'You are pulling in two directions at once.', 1],
    ['Strength', 'Gentleness wins over force here. Stay soft and steady.', 'You are tired of being the strong one. Say so.', 1],
    ['The Hermit', 'Step back. You need quiet to see this clearly.', 'You’ve been alone with this too long.', 0],
    ['Wheel of Fortune', 'Luck turns your way. Be ready when it does.', 'A delay, not a no. The wheel is still turning.', 1],
    ['Justice', 'What is fair comes back to you. Tell the truth.', 'Be honest about your part before you judge theirs.', 0],
    ['The Hanged Man', 'Pause. Seeing it from another angle changes everything.', 'Stop waiting for permission.', -1],
    ['Death', 'Something ends so something else can start. Let it.', 'You are holding on to what has already gone.', -1],
    ['Temperance', 'Slowly, and in balance. Patience makes it work.', 'Too much of one thing. Even it out.', 1],
    ['The Devil', 'See the chain, and see that it is loose.', 'You are freer than you think. Walk.', -1],
    ['The Tower', 'What breaks now was already cracked. It clears the ground.', 'You are avoiding a fall that has to happen.', -1],
    ['The Star', 'Hope is real here. Healing has started.', 'You stopped believing. Start small again.', 1],
    ['The Moon', 'Not everything is what it seems. Wait for daylight.', 'The fog is lifting; the fear was bigger than the thing.', -1],
    ['The Sun', 'Yes. Warmth, clarity and things going right.', 'The good news is delayed, not cancelled.', 1],
    ['Judgement', 'A call you can’t ignore. Answer it.', 'Forgive the old version of you and move.', 1],
    ['The World', 'Completion. A chapter closes well and you get what you worked for.', 'Almost. One last step is left.', 1]
  ];
  // the four suits: Wands (drive, work), Cups (feelings, love), Swords (the mind, conflict), Pentacles (money, body, home)
  var SUITS = [
    ['Wands', [
      ['A spark: a new idea, project or desire. Start it while it is hot.', 'The spark is there but you are stalling. Delay kills it.', 1],
      ['You are planning the bigger move. Choose where you are going.', 'Fear of leaving the safe place is keeping you small.', 0],
      ['Your ships are coming in. What you sent out is coming back.', 'Help is slower than you hoped. Keep going without it.', 1],
      ['Something to celebrate: a home, a homecoming, a milestone.', 'The celebration is held back; the ground is still settling.', 1],
      ['Competition and friction. Everyone wants their way.', 'The fight is mostly inside you. Pick one aim.', -1],
      ['A win, and people see it. Take the credit.', 'You want recognition more than the result. Wait for it.', 1],
      ['Hold your ground. You are right; defend it.', 'You are worn out from defending. Choose which fight matters.', 0],
      ['Things move fast now: news, travel, replies.', 'Hold on; timing is off and messages cross.', 1],
      ['You are tired but close. One more push.', 'You are guarding against a hurt that is already over.', 0],
      ['You are carrying too much. Put some of it down.', 'Drop the weight that was never yours.', -1],
      ['Exciting news or an invitation. Say yes to finding out.', 'Lots of ideas, no follow-through yet.', 1],
      ['Bold, fast action. Go after it.', 'Rushing. Slow down before you burn it.', 1],
      ['Confidence draws people to you. Lead with warmth.', 'Jealousy or self-doubt is making you sharp.', 1],
      ['Vision and leadership. Set the direction and others follow.', 'Big talk, little patience. Plan before you push.', 1]
    ]],
    ['Cups', [
      ['A new feeling opens: love, friendship, a full heart.', 'You are holding feelings in. Let one out.', 1],
      ['A real connection between two people. It is mutual.', 'Something is off between you. Talk before it grows.', 1],
      ['Friends, joy, a reason to gather.', 'Too much of a good time, or a third person in the way.', 1],
      ['You are bored with what is offered. Look up; something new is there.', 'You are ready to engage again.', 0],
      ['Grief over what was lost. Two cups still stand behind you.', 'You are starting to let it go.', -1],
      ['The past, sweetly. Someone or something from before returns.', 'Living in the past is holding you back.', 0],
      ['Too many options, some of them fantasies. Pick the real one.', 'The fog clears and you see what you want.', 0],
      ['Walking away from what no longer feeds you.', 'Afraid to leave, or leaving too soon.', -1],
      ['Your wish card. What you want is likely to come.', 'Getting it won’t fill the gap. Ask what you really want.', 1],
      ['Happiness at home and in love. The full picture.', 'The picture looks fine from outside; something isn’t.', 1],
      ['A sweet message or a gentle start of feeling.', 'Moodiness; feelings not yet ready.', 1],
      ['Romance arrives, an offer from the heart.', 'Charm without follow-through. Watch actions, not words.', 1],
      ['Care and intuition. Trust what you feel about people.', 'You are taking on everyone’s feelings. Look after yourself.', 1],
      ['Calm under feeling. Steady love, steady head.', 'Feelings pushed down come out sideways.', 1]
    ]],
    ['Swords', [
      ['A clear truth cuts through. Say it.', 'Confusion and mixed signals. Don’t decide yet.', 1],
      ['You are refusing to choose. The blindfold has to come off.', 'Too much information; decide on what you know.', -1],
      ['Heartbreak or a painful truth. It hurts and it heals.', 'The worst of the hurt is passing.', -1],
      ['Rest. Step out and recover before the next move.', 'You are restless to start again. Almost.', 0],
      ['A win that costs more than it’s worth. Is it worth it?', 'Time to make peace and stop keeping score.', -1],
      ['Leaving troubled water for calmer water. Things get easier.', 'You are taking the trouble with you.', 1],
      ['Someone is not being straight, maybe you. Be careful.', 'The truth comes out.', -1],
      ['You feel trapped, but the binding is loose. Step out.', 'You are freeing yourself.', -1],
      ['Worry at 3 a.m. It is bigger in your head than in life.', 'The worst fear is easing.', -1],
      ['A painful end, and the bottom. From here it only rises.', 'Recovery, slowly.', -1],
      ['Curiosity and new information. Ask the question.', 'Gossip or all talk. Check the facts.', 0],
      ['Charge ahead with the truth. Fast, direct.', 'Too fast and too sharp. Words wound.', 0],
      ['Clear eyes and honest words, earned from experience.', 'Coldness or bitterness getting in the way.', 0],
      ['Reason and fairness. Decide with your head.', 'Using logic to control people.', 0]
    ]],
    ['Pentacles', [
      ['A real opportunity with money, work or health. Take it.', 'An opportunity slips. Plan better before you grab.', 1],
      ['Juggling. Keep the balance and adapt.', 'Too many things at once. Drop one.', 0],
      ['Teamwork and skill get noticed. Build it together.', 'People aren’t pulling together.', 1],
      ['Holding on for security. Save, but don’t clutch.', 'Too tight with money or love. Loosen.', 0],
      ['Hard times, feeling left out. Help is closer than you think.', 'The worst of the money worry is behind you.', -1],
      ['Giving and receiving. Help flows.', 'Strings attached. Watch who owes what.', 1],
      ['Patience. You have planted; the harvest is later.', 'Effort without return. Change the crop.', 0],
      ['Practice and steady work. Get better every day.', 'Cutting corners. Do it properly.', 1],
      ['Money and comfort you earned yourself. Enjoy it.', 'Independence is costing you closeness.', 1],
      ['Lasting wealth, family, legacy. This one is for the long run.', 'Family money or property trouble.', 1],
      ['A study, a job offer, a small first step with money.', 'Planning without doing. Start.', 1],
      ['Slow, reliable progress. It gets there.', 'Stuck in routine. Too slow now.', 1],
      ['Practical care. Look after the home and the body.', 'Work and home out of balance.', 1],
      ['Success and security. You can afford it.', 'Greed or stubbornness; money ruling you.', 1]
    ]]
  ];
  var RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
  var CARDS = MAJ.map(function (c, i) { return { n: i, name: c[0], up: c[1], rev: c[2], yes: c[3], suit: 'Major' }; });
  SUITS.forEach(function (s, si) { s[1].forEach(function (c, ri) { CARDS.push({ n: 22 + si * 14 + ri, name: RANKS[ri] + ' of ' + s[0], up: c[0], rev: c[1], yes: c[2], suit: s[0] }); }); });

  // which suit speaks to which topic (a card from the matching suit is a stronger signal)
  var SUIT_FOR = { love: 'Cups', marriage: 'Cups', breakup: 'Cups', friends: 'Cups', family: 'Cups', children: 'Cups', conflict: 'Swords', study: 'Swords',
    job: 'Wands', career: 'Wands', create: 'Wands', move: 'Wands', money: 'Pentacles', home: 'Pentacles', health: 'Pentacles' };

  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // draw k distinct cards, about one in four reversed
  function draw(seed, k) {
    var r = mulberry(seed), deck = CARDS.slice(), out = [];
    for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    for (var x = 0; x < (k || 1); x++) out.push({ card: deck[x], reversed: r() < 0.25 });
    return out;
  }
  function img(c) { return 'art/cards/' + (c.n < 10 ? '0' : '') + c.n + '.jpg?a=2'; }
  function meaning(d) { return d.reversed ? d.card.rev : d.card.up; }
  function title(d) { return d.card.name + (d.reversed ? ', reversed' : ''); }
  // how a draw leans on a yes/no: a reversed card weakens a yes and softens a no
  function lean(d) { var y = d.card.yes; return d.reversed ? (y > 0 ? -0.5 : y < 0 ? 0.5 : 0) : y; }

  window.PXTarot = { CARDS: CARDS, SUIT_FOR: SUIT_FOR, draw: draw, img: img, meaning: meaning, title: title, lean: lean };
})();
