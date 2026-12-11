/* kismat's voice: the words a reading is made of.
   Each answer picks one line from each shelf, seeded by the person and the question,
   so the same question always reads the same and different people get different readings.
   Shelves: HEAD (the verdict, by topic and how strong the sky is), SEEN (what you are going through, by topic and your Sun's element),
   SKY (the reason, said like a person), MOVE (one thing to do). */
(function (root) {
  var ELEMENT = { Aries: 'fire', Leo: 'fire', Sagittarius: 'fire', Taurus: 'earth', Virgo: 'earth', Capricorn: 'earth',
    Gemini: 'air', Libra: 'air', Aquarius: 'air', Cancer: 'water', Scorpio: 'water', Pisces: 'water' };

  // the verdict: yes, leaning yes, wait, no
  var HEAD = {
    love: {
      yes: ['Yes. Love is already on its way to you.', 'Yes, and it will feel easy, which is how you will know.', 'Yes. Someone is about to notice you properly.', 'Yes. This is the year your heart gets answered.', 'Yes. Stop bracing for it.', 'Yes, and it starts with someone you have already met.'],
      lean: ['Yes, once you stop hiding the soft part.', 'Yes, but slower than you want.', 'It is coming. Make room for it first.', 'Yes, if you let yourself be seen first.', 'Closer than it looks. Keep the door open.', 'Yes, after one honest conversation.'],
      wait: ['Not yet. You are still healing the last one.', 'Not this season. This one is for you.', 'Not in the shape you are picturing.', 'Wait. The right one arrives when you stop auditioning.', 'Not yet, and that is protection, not punishment.'],
      no: ['Not this one. Let it go with grace.', 'No. You deserve someone who is sure.', 'No. This is a lesson, not your love story.', 'No, and you already felt that.']
    },
    marriage: {
      yes: ['Yes. The commitment is closer than you think.', 'Yes. It is written, and it is near.', 'Yes, and it will feel like coming home.', 'Yes. Start saying the date out loud.'],
      lean: ['Yes, after one practical conversation.', 'Yes, but the timing is theirs as much as yours.', 'It is on the way. Families need a season first.', 'Yes, once the money question is settled.'],
      wait: ['Not this year. Build the life first.', 'Wait. Rushing it is the only way to get it wrong.', 'Not yet. Something has to be said first.', 'Not now. The foundation is still setting.'],
      no: ['Not with this person.', 'No. Marriage is not the fix for this.', 'No, not as things stand.']
    },
    breakup: {
      yes: ['Yes, you will be free of this. Soon.', 'Yes. The ache is ending.', 'Yes. You are closer to over it than you think.'],
      lean: ['Slowly, then all at once.', 'It eases once you stop checking.', 'Yes, but you have to stop feeding it.'],
      wait: ['Not yet. Grief has its own calendar.', 'It still has something to teach you.', 'Not this month. Be gentle with yourself.'],
      no: ['Not while you keep the door open.', 'No, not until you choose yourself.']
    },
    job: {
      yes: ['Yes. A new role is coming for you.', 'Yes. Apply. The door is open.', 'Yes, and it pays better than you expect.', 'Yes. The call comes sooner than you think.', 'Yes. You have outgrown where you are.'],
      lean: ['Yes, but not through the front door. Through a person.', 'Yes, once you ask for it out loud.', 'Leaning yes. Keep applying.', 'Yes, after one more round.'],
      wait: ['Not yet. Finish what you are building where you are.', 'Hold. A better offer follows this one.', 'Not this month. Prepare instead.', 'Wait. Leaving now costs more than staying.'],
      no: ['No. This one is not your door.', 'No. Do not take it out of fear.', 'Not this role. Yours is still coming.']
    },
    career: {
      yes: ['Yes. You are about to be seen for your work.', 'Yes. This is your rise.', 'Yes. Step forward; it is your turn.', 'Yes, and people will remember this year.'],
      lean: ['Yes, once you stop playing small.', 'It is building. Keep your head down a little longer.', 'Yes, through the person who already believes in you.'],
      wait: ['Not yet. This is the quiet before your season.', 'Wait. Build the skill before the stage.', 'Not this quarter. Plant now.'],
      no: ['Not this path. Yours is elsewhere.', 'No. You are climbing the wrong ladder.']
    },
    money: {
      yes: ['Yes. Money is moving toward you.', 'Yes. Expect more than you planned for.', 'Yes. This is a money year for you.', 'Yes, and it comes from something you already do.'],
      lean: ['It comes, but you have to ask for it.', 'Yes, once you stop undercharging.', 'Slowly. Steady beats sudden this year.', 'Yes, through work, not luck.'],
      wait: ['Not yet. Plug the leak first.', 'Hold on. Spend nothing big this month.', 'Not this quarter. Save and wait.'],
      no: ['Not this way. Do not gamble it.', 'No. This deal is not what it looks like.']
    },
    move: {
      yes: ['Yes. Go. The new place is good to you.', 'Yes. Pack. You will grow there.', 'Yes, and you will wonder why you waited.'],
      lean: ['Yes, but plan it, do not flee.', 'Yes, after one scouting trip.', 'Leaning yes. Start the paperwork.'],
      wait: ['Not yet. Leave when it is a choice, not an escape.', 'Wait. The timing is better in a few months.'],
      no: ['No. What you are running from would come with you.', 'Stay. Your work here is not done.']
    },
    health: {
      yes: ['Yes. Your body is ready to heal.', 'Yes. Energy returns this season.', 'Yes. You are stronger than you feel.'],
      lean: ['Yes, with rest. Real rest.', 'It turns once you change one habit.', 'Slowly. Your body is listening.'],
      wait: ['Not yet. Rest is the treatment now.', 'Slow down. Your body is asking.'],
      no: ['Do not ignore this one. See someone.', 'Not on your own. Get help with it.']
    },
    study: {
      yes: ['Yes. You pass, and well.', 'Yes. Your mind is sharp this season.', 'Yes. The work pays off.'],
      lean: ['Yes, if you put in the final push.', 'Yes, but not by cramming.'],
      wait: ['Not this attempt. The next one is yours.', 'Slow down and go deeper first.'],
      no: ['Not this course. It is not your path.', 'No. Your gift is elsewhere.']
    },
    family: {
      yes: ['Yes. Peace is possible here.', 'Yes. They are softer than they look.', 'Yes. The bond is stronger than this moment.'],
      lean: ['Yes, if you go first.', 'Slowly. Start with a visit, not a talk.'],
      wait: ['Not yet. Give it a season.', 'Wait. Words now would land wrong.'],
      no: ['Not on their terms. Protect your peace.', 'No. Love them from a distance for now.']
    },
    friends: {
      yes: ['Yes. Your people are finding you.', 'Yes. A real friend is close.'],
      lean: ['Yes, if you make the plan.', 'Slowly. Say yes to the next invite.'],
      wait: ['Not yet. This is a season for fewer, closer people.'],
      no: ['No. That friendship has done its work.']
    },
    self: {
      yes: ['Yes. You are becoming who you were meant to be.', 'Yes. Trust yourself. You are right.'],
      lean: ['You are closer than you feel.', 'Yes, once you stop asking permission.'],
      wait: ['Not yet. You are still in the cocoon.', 'Slow down. You are not behind.'],
      no: ['Not this way. That version is not you.']
    },
    life: {
      yes: ['Yes. The life you picture is reachable.', 'Yes. This is a turning year for you.', 'Yes. It is all moving now.'],
      lean: ['Yes, one step at a time.', 'Leaning yes. Keep going.', 'Yes, once you decide.'],
      wait: ['Not yet. You are building the ground.', 'Wait. The next door opens on its own.'],
      no: ['Not this way. Choose again.']
    }
  };
  HEAD.home = HEAD.move; HEAD.conflict = HEAD.family; HEAD.children = HEAD.marriage; HEAD.create = HEAD.career; HEAD.luck = HEAD.money; HEAD.today = HEAD.life;

  // what you are going through right now, by topic and by your Sun's element
  var SEEN = {
    love: {
      fire: ['You fall fast and then wonder why it burned out. You want someone who keeps up.', 'You are done with lukewarm. You want to be chosen loudly.', 'You act like you do not care. You care a lot.'],
      earth: ['You want something real, not a feeling that disappears on Monday.', 'You are tired of investing more than you get back.', 'You love in what you do, and you are waiting for someone who notices.'],
      air: ['You overthink every message before you send it.', 'You want someone you can talk to until three in the morning.', 'You keep your options open because choosing feels like losing.'],
      water: ['You feel everything, and you have been hurt for it.', 'You give more than you ask for, and part of you is tired.', 'You still replay one conversation in your head.']
    },
    marriage: {
      fire: ['You want the big yes, not a slow drift into it.', 'You are ready, and waiting on others is wearing you down.'],
      earth: ['You want it settled: the home, the plan, the person who stays.', 'Family pressure is louder than your own voice right now.'],
      air: ['You are not sure if you want marriage or just the certainty.', 'You keep weighing it, and the weighing itself is tiring.'],
      water: ['You want to belong to someone, completely.', 'You worry about choosing wrong more than not choosing.']
    },
    breakup: {
      fire: ['You are angry, and under the anger you miss them.', 'You want to move on fast so it stops hurting.'],
      earth: ['You keep doing the practical things, and it still hurts at night.', 'You invested years, and walking away feels like waste.'],
      air: ['You have analysed it a hundred ways, and it still does not make sense.', 'You keep checking, just to know.'],
      water: ['You still feel them, even when you do not want to.', 'You blame yourself for something that was not only yours.']
    },
    job: {
      fire: ['You are bored, and boredom is your loudest alarm.', 'You know you are capable of more than this role allows.'],
      earth: ['You want to leave, but the security keeps you.', 'You work hard and the reward is not keeping up.'],
      air: ['You have ten ideas about what is next and cannot choose one.', 'You are tired of meetings that go nowhere.'],
      water: ['The place drains you more than the work does.', 'You care about the people, which makes leaving hard.']
    },
    jobgrow: {
      fire: ['You have been doing the bigger job for a while without the title.', 'You hate asking, and you hate waiting more.'],
      earth: ['You have the numbers to back it up and still feel awkward asking.', 'You work hard and the reward is not keeping up.'],
      air: ['You have rehearsed the conversation more times than you will admit.', 'You can argue for anyone except yourself.'],
      water: ['You worry asking will change how they see you.', 'You give a lot and quietly hope someone notices.']
    },
    career: {
      fire: ['You want to lead, not wait to be picked.', 'You can see the bigger version of yourself and it is impatient.'],
      earth: ['You have built quietly for years. You want it to count.', 'You want proof that the slow work is leading somewhere.'],
      air: ['You are good at many things and want to be known for one.', 'You need work that keeps your mind awake.'],
      water: ['You want work that means something, not just pays.', 'You doubt yourself more than anyone else doubts you.']
    },
    money: {
      fire: ['Money comes to you fast and leaves just as fast.', 'You want freedom, and money is the key to it.'],
      earth: ['You worry about money even when there is enough.', 'You work hard for every rupee and want it to grow.'],
      air: ['You have the ideas. The money has not caught up yet.', 'You avoid looking at the numbers.'],
      water: ['You give to others before yourself.', 'Money feels heavier than it should, emotionally.']
    },
    health: {
      fire: ['You push through until your body forces you to stop.'], earth: ['You carry stress in your body: shoulders, stomach, sleep.'],
      air: ['Your mind does not switch off, and your sleep pays for it.'], water: ['You absorb everyone else’s moods and call it tiredness.']
    },
    move: {
      fire: ['You are restless. You want a bigger stage.'], earth: ['You want to move, but uprooting scares you.'],
      air: ['You crave somewhere new to think and breathe.'], water: ['You are looking for a place that feels like home.']
    },
    family: {
      fire: ['You fight with them because you care.'], earth: ['You carry more of the family than anyone sees.'],
      air: ['You understand them and still cannot get through.'], water: ['Their words land deeper than they know.']
    },
    self: {
      fire: ['You are more powerful than you let yourself be.'], earth: ['You hold everyone together and forget yourself.'],
      air: ['You know a lot about everything except what you want.'], water: ['You feel things others do not even notice.']
    },
    life: {
      fire: ['You want your life to finally start.', 'You are ready for something big and nothing is moving fast enough.'],
      earth: ['You are doing everything right and still waiting.', 'You want a life that feels as solid as you work.'],
      air: ['You see so many possible lives that choosing one feels impossible.'], water: ['You feel a bigger life calling, and you are scared of it.']
    }
  };
  SEEN.home = SEEN.move; SEEN.conflict = SEEN.family; SEEN.friends = SEEN.family; SEEN.children = SEEN.marriage; SEEN.create = SEEN.career;
  SEEN.luck = SEEN.money; SEEN.study = SEEN.career; SEEN.today = SEEN.life;

  // the reason, said like a person: the planet as a character, its mood towards your Sun
  var PLANET = { Venus: 'Venus, who rules your heart,', Mars: 'Mars, your drive,', Jupiter: 'Jupiter, the planet of luck and growth,', Saturn: 'Saturn, the teacher,', Mercury: 'Mercury, who carries your words,', Sun: 'the Sun', Moon: 'the Moon' };
  var MOOD = {
    conj: ['is standing right on your {sun} Sun. This is personal, and it is your turn.', 'sits on top of your {sun} Sun right now. Everything here is about you.'],
    trine: ['is in {sign}, in easy harmony with your {sun} Sun. Things flow if you let them.', 'is in {sign}, smiling at your {sun} Sun. Doors open with less pushing.'],
    sextile: ['is in {sign}, friendly to your {sun} Sun. A door is open, but you have to knock.', 'is in {sign}, offering your {sun} Sun a hand. Take it.'],
    square: ['is in {sign}, rubbing against your {sun} Sun. Friction first, then breakthrough.', 'is in {sign}, testing your {sun} Sun. It is hard because it is real.'],
    opp: ['is in {sign}, facing your {sun} Sun. It comes to you through someone else.', 'is opposite your {sun} Sun, in {sign}. Another person holds the key.'],
    quiet: ['is in {sign}, working quietly behind your {sun} Sun. Nothing loud, but it is moving.', 'is in {sign}, out of view, preparing things for you.']
  };

  var MOVE = {
    love: ['Send the message you drafted and deleted.', 'Say what you want in one sentence, then stop talking.', 'Go somewhere new this week, alone.', 'Stop replying to the one who keeps you half in.', 'Tell a friend you are ready. Out loud.', 'Wear the thing you save for special days.', 'Make the plan yourself, with a date on it.', 'Write down what you will not accept again.'],
    marriage: ['Talk about the when, not the if.', 'Ask the money question this week.', 'Name a month out loud.', 'Meet their family on your terms.', 'Write what a good marriage looks like to you, in five lines.', 'Ask your parents what they wish they had known.'],
    breakup: ['Mute them for thirty days.', 'Write the goodbye. You do not have to send it.', 'Give back what is still theirs.', 'Delete the photos from your camera roll, not your heart.', 'Do one thing this week they never liked doing.', 'Sleep on the other side of the bed.'],
    job: ['Apply to the one you think is out of reach.', 'Message one person at the company you want.', 'Ask for the number, in writing.', 'Rewrite the first line of your profile.', 'Say no to one thing that is not your job.', 'Make the list of what you will not do again.'],
    career: ['Tell one person the real plan.', 'Ship the small version this week.', 'Ask the person ahead of you how they did it.', 'Drop the task you keep only for show.', 'Put your name on your best work.', 'Block your mornings for the one big thing.'],
    money: ['Move a fixed amount to savings on the 1st, automatically.', 'Raise your price for the next new client.', 'Chase the payment you are owed, today.', 'Cancel one subscription you forgot about.', 'Write down every rupee for seven days.', 'Ask for the raise with a number ready.'],
    home: ['Set the number you will not go above.', 'Visit twice, once at night.', 'Ask the neighbours, not the agent.'],
    move: ['Book the scouting trip.', 'Start the paperwork, even half of it.', 'Ask someone who already made the move.', 'Spend one weekend living like a local there.'],
    health: ['Book the check-up you keep moving.', 'Sleep before eleven for seven nights.', 'Walk every day this week, same time.', 'Drink water before coffee.', 'Put the phone in another room at night.'],
    study: ['Do one past paper under a timer.', 'Start with the chapter you avoid.', 'Teach it to someone; that is when it sticks.', 'Sleep the night before; it scores.'],
    family: ['Call, do not text.', 'Visit with no agenda.', 'Ask them about their own year.', 'Say thank you for one specific thing.'],
    friends: ['Make the plan yourself.', 'Reply to the one you left on read.', 'Say yes to the next invite.'],
    conflict: ['Apologise for your part only.', 'Ask what they heard, before what you meant.', 'Wait two days, then talk.'],
    create: ['Post the unfinished one.', 'Make it every day for a week.', 'Show it to one honest person.'],
    children: ['Talk about it plainly, together.', 'Look after your own body first.', 'Ask the doctor the direct question.'],
    luck: ['Say yes to the odd invite.', 'Enter. You cannot win what you do not enter.', 'Take the long way home.'],
    self: ['Write the three things people always come to you for.', 'Spend one hour doing what you lose time in.', 'Say no to one thing without explaining.'],
    life: ['Write the one thing you would do if you were sure.', 'Make it smaller, and start today.', 'Tell one person what you really want.', 'Clear one evening a week for the life you picture.'],
    today: ['Do the hardest thing before noon.', 'Leave one evening hour empty.', 'Answer the message you are avoiding.']
  };

  function band(score) { return score >= 4 ? 'yes' : score >= 1.5 ? 'lean' : score >= -0.5 ? 'wait' : 'no'; }
  function pick(r, a) { return a[Math.floor(r() * a.length) % a.length]; }
  var V = {
    element: function (sun) { return ELEMENT[sun] || 'water'; },
    head: function (topic, score, r) { var t = HEAD[topic] || HEAD.life; return pick(r, t[band(score)] || HEAD.life[band(score)]); },
    seen: function (topic, sun, r) { var t = SEEN[topic] || SEEN.life; return pick(r, t[V.element(sun)] || SEEN.life[V.element(sun)]); },
    sky: function (planet, rel, sign, sun, r) {
      if (!PLANET[planet] || !MOOD[rel]) return '';
      return PLANET[planet].charAt(0).toUpperCase() + PLANET[planet].slice(1) + ' ' + pick(r, MOOD[rel]).replace(/\{sun\}/g, sun).replace(/\{sign\}/g, sign);
    },
    move: function (topic, r) { return pick(r, MOVE[topic] || MOVE.life); },
    count: function () { var n = 0; Object.keys(HEAD).forEach(function (t) { var h = HEAD[t], s = SEEN[t] || SEEN.life, m = MOVE[t] || MOVE.life;
      var hs = Object.keys(h).reduce(function (a, k) { return a + h[k].length; }, 0), ss = Object.keys(s).reduce(function (a, k) { return a + s[k].length; }, 0); n += hs * ss * 2 * m.length; }); return n; }
  };
  root.KVOICE = V;
  if (typeof module !== 'undefined') module.exports = V;
})(typeof window !== 'undefined' ? window : globalThis);
