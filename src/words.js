/* Murasaki is purple, kiroku is a record. Lines about ink, dusk, seasons and keeping a record. */
// Traditional Japanese proverbs, in English.
const PROVERBS = ['Fall seven times, stand up eight.', 'Keeping on is itself a strength.', 'Even dust, piled up, becomes a mountain.', 'A journey of a thousand ri begins with one step.', 'Three years on a cold stone will warm it.', 'Raindrops will wear through stone.', 'Don’t forget the spirit you began with.', 'Even monkeys fall from trees.'];
const OWN = ['One brushstroke a day still fills the scroll.', 'Ink dries. What you did today stays done.', 'The page is blank until you move your hand.', 'Dusk comes either way. Give it something to record.', 'Wisteria climbs slowly, then covers the whole gate.', 'Write today in ink, not in pencil.', 'Deep purple takes many dips in the dye.', 'A quiet hour of work glows longer than a lantern.', 'You are the author. Today is one line.', 'The moon is never late. It simply returns.', 'Keep the record, and the record will keep you.', 'Your brush remembers what your mood forgets.', 'No one sees the roots. Everyone sees the blossom.', 'A steady hand is only a hand that came back.', 'Tonight’s sky is purple. Earn it.', 'Long scrolls are written in short sittings.', 'Begin with a dot. Lines are dots that kept going.', 'Practice until the difficult stroke feels like breathing.', 'The best chapter needs an ordinary Thursday in it.', 'Let the evening find you finished.', 'Grind the ink first. The words will follow.', 'Small marks, made daily, become a hand of your own.', 'Even a smudged page moves the story on.'];
export const QUOTES = OWN.flatMap((q, i) => i % 3 === 2 && PROVERBS[(i - 2) / 3] ? [q, PROVERBS[(i - 2) / 3]] : [q]).concat(PROVERBS[7]);
const byDay = (list, day) => list[Math.floor(Date.parse(day) / 864e5) % list.length];
export const quoteFor = day => byDay(QUOTES, day);

// The small line under the streak follows how long the streak is.
const STREAK = [
  [100, ['A hundred pages deep. This is who you are now.', 'Few records run this long.']],
  [30, ['A month of ink. The habit is writing itself.', 'The dye has set. Keep the colour deep.']],
  [7, ['A full week on the scroll. Keep the brush wet.', 'The vine has found the gate.']],
  [2, ['The ink is fresh. Add another line.', 'Two marks make a line. Keep drawing it.']],
  [1, ['The first mark is made. Come back tomorrow.']],
  [0, ['A clean page. Make the first mark.', 'Every long record starts at zero.']],
];
export const streakLine = (n, frozen, day) => frozen ? 'The ink is resting, not gone. Pick up the brush today.' : byDay(STREAK.find(([min]) => n >= min)[1], day);

export const PRAISE = ['Beautifully done!', 'That’s one for the record!', 'A clean stroke!', 'Written in ink!', 'You kept your word!', 'Strong finish!', 'Masterful!'];
export const PUSH = ['Today’s page is richer for it.', 'You said you would, and you did.', 'The colour deepens with every day.', 'Carry that steady hand to the next one.', 'Small marks like this fill long scrolls.', 'You’re becoming someone who follows through.'];
export const IDEAS = [['25 push-ups', 'Fitness', 'easy'], ['Workout', 'Fitness', 'hard'], ['Play the piano', 'Creative', 'medium'], ['Coding session', 'Work', 'hard'], ['Studying', 'Study', 'hard'], ['Reading', 'Study', 'easy'], ['30-minute walk', 'Health', 'easy'], ['Meditation', 'Health', 'easy']].map(([name, cat, hard]) => ({ name, cat, hard }));
export const pick = a => a[Math.floor(Math.random() * a.length)];
