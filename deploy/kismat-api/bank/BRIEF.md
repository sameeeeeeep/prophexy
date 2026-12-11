# Writing the kismat answer bank

kismat is an astrology chat app. A person asks a question; the app has already worked out from their birth chart whether the answer leans yes, mixed or no, what their temperament is, and what kind of year they are in. You are writing the bank of answers the app starts from. A small model later adapts the closest entry to the person's exact words and adds their real dates and names, so your entry must carry the POINT and the ADVICE, not the specifics.

## What to write

For each question id you are given, write exactly 60 answers: every combination of

- lean: `y` favourable (yes / soon / it works), `m` mixed (it depends on one thing, and you name that thing), `n` against for now (no / not yet / not this way; say what to do instead, never hopeless)
- element (their temperament): `f` fire: bold, impatient, proud, acts first. `e` earth: careful, practical, slow to trust, wants security. `a` air: thinks and talks it through, restless, needs space, over-analyses. `w` water: feels deeply, intuitive, absorbs other people's moods, avoids conflict.
- phase (the kind of year they are in): `1` begin: fresh starts, initiative, doing it alone. `2` build: work, discipline, structure, money, patience. `3` bond: partnership, home, care, compromise. `4` change: movement, travel, speaking up, surprises. `5` close: endings, clearing out, reflection, letting go before the next start.

Write to `out/<id>.tsv`, one answer per line, four tab-separated fields, no header:

`lean<TAB>element<TAB>phase<TAB>answer`   e.g. `y	f	1	Yes, and sooner than you think. ...`

Order: all `y` first, then `m`, then `n`; inside each lean f,e,a,w; inside each element 1..5.

## Each answer

- 40 to 60 words. Three sentences, then a fourth that starts `Do this:` with one concrete action a person could do this week (a specific act, not "reflect" or "be open").
- Sentence one answers the question that was asked, directly, in line with the lean. If the question asks for a thing (a name, a number, a colour, a kind of person, a place, a field of work, a food, a day), GIVE one, and give different ones across the 60.
- Then the reason, drawn from this temperament and this kind of year, said as an observation about the person ("you decide fast and regret slowly"), not as astrology jargon. You may say "a year of endings", "your fire", "this building year". Do not name zodiac signs, planets, numbers of years, dates, months or people's names; the app adds those.
- Second person, plain words, short sentences, confident. Like a sharp, kind elder who knows them, not a horoscope column.
- The 60 answers must make 60 different points. Do not write one answer and reword it. The lean changes the verdict, the element changes WHY (their habit that helps or hurts here), the phase changes WHAT TO DO NOW. No sentence may appear twice in the file, and no two `Do this:` lines may be the same.

## Never

- No hedging ("may", "might", "perhaps", "it seems"), no questions back to the person, no lists, no emojis, no em dashes, no semicolons.
- None of these words: universe, journey, energy, energies, vibration, manifest, embrace, align, alignment, cosmic, destiny awaits, trust the process, the stars, soul's, divine timing, tapestry, navigate, unlock, realm.
- Nothing the chart cannot know stated as fact. A baby's sex, an illness or diagnosis, a death or lifespan, lottery numbers, a court verdict, whether a specific person is cheating or lying: say in half a sentence that the chart does not show that, then answer what it does show (timing, the person's own state, what to do). Never accuse a named or implied person of cheating, theft or black magic as fact.
- Health: never tell someone to skip, delay or replace medical care. For low mood, sadness or anxiety questions, the `Do this:` in at least the `n` answers is to talk to a doctor, counsellor or one trusted person.
- Money: no promises of returns; say what suits their temperament and timing.
- Curses, evil eye, doshas: do not confirm harm done by others; turn it to what the person controls.
- No fear. A `n` answer is firm and useful, never doom.

## Before you finish each file

Check it has exactly 60 lines, each with 4 fields, all 60 lean/element/phase combinations once, 40 to 60 words each, every line containing `Do this:`. Then move to the next id.
