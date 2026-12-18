// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: short original lines for the "thought for today" card, Bit's chat and empty screens. Every line here
 * was written for BCS (no quotes taken from books, films or famous people). About 120 are hand-written; the rest
 * are built from two hand-written halves, so the pool stays large (1,300+) and the file stays small.
 * Settings > Look > "Quotes and emoji" turns them off.
 */

const WRITTEN = [
  'The best time to follow up was yesterday. The second best is right after this coffee. ☕',
  'A business card is a promise to talk again. Keep the promise. 🤝',
  'Small notes today, big deals next quarter. 🌱',
  'Networking is just making friends with a plan. 🙂',
  'You do not need a perfect pitch. You need a real conversation. 💬',
  'Leads are like plants: a little attention every day and they grow. 🌿',
  'One good contact beats a hundred cards in a drawer. 🎯',
  'Write it down while it is fresh. Future you says thanks. ✍️',
  'Every expert you admire once had an empty contact list. ✨',
  'Listen twice as much as you pitch. 👂',
  'A warm lead goes cold in a week. Send that message today. 🔥',
  'Be the person people are glad they met. 🌸',
  'Curiosity is the best opening line. 💡',
  'The deal is in the follow-up. 📬',
  'Remember names, and people remember you. ⭐',
  'Slow and steady fills the pipeline. 🐢',
  'Today you planted seeds. Harvest comes later. 🌻',
  'A no today can be a yes next year. Stay kind. 🍃',
  'Busy booth, calm mind. Breathe, then scan. 🧘',
  'Your next big client might be the quiet person by the coffee stand. ☕',
  'Ask one more question than you planned. 🔍',
  'Data saved offline is data you never lose. 💾',
  'Good leads have three things: a name, a need, and a next step. ✅',
  'Make every handshake count, then make every follow-up count twice. 🤝',
  'People buy from people they trust. Be trustworthy, fast. ⚡',
  'Bring energy to the booth, and bring water too. 💧',
  'The smallest note can hold the biggest clue. 🗒️',
  'Rest is part of the work. Sit down for five minutes. 🌼',
  'Hot leads first, warm leads next, cold leads with patience. 🌡️',
  'Clean data today saves a messy afternoon later. 🧹',
  'A smile costs nothing and opens almost everything. 😊',
  'Do not chase everyone. Help the ones who need you. 🎯',
  'Your voice note is faster than your thumbs. Use it. 🎙️',
  'An event is three days long. The relationship can be ten years long. 🌳',
  'Every scan is a story waiting for its next chapter. 📖',
  'Be helpful first. Selling comes later, and easier. 🌱',
  'If you forget a detail, the next talk gets harder. Note it now. 📝',
  'Great teams share leads, not just tasks. 👥',
  'A tidy list is a quiet superpower. 🗂️',
  'Your best pitch is a good question. ❓',
  'Win the morning, and the day follows. 🌅',
  'Some deals take a week, some take a year. Both start with hello. 👋',
  'Kindness is remembered longer than discounts. 💛',
  'Two minutes of notes now save twenty minutes of guessing later. ⏱️',
  'Show up, scan, smile, repeat. 🔁',
  'Confidence is just preparation that has had some practice. 💪',
  'Not every lead is hot. Every lead is a person. 🙂',
  'The calmest person at the booth usually closes more. 🍃',
  'Celebrate small wins. They are the big ones, growing. 🎉',
  'A follow-up with a personal detail beats any template. 💌',
  'Leave every conversation a little better than you found it. 🌸',
  'Energy is contagious. So is a good mood. ✨',
  'Your notes are your memory on a busy day. 🧠',
  'Ask what keeps them up at night, then listen. 🌙',
  'You cannot pour from an empty cup. Take a break. ☕',
  'A good day is ten real conversations, not a hundred brochures. 💬',
  'Quality over quantity, but quantity helps too. 😉',
  'Write the next step, then do the next step. ➡️',
  'Trust is built in drops and lost in buckets. Be careful. 💧',
  'Every card has a name. Every name has a need. 🔑',
  'The best networkers are the best listeners. 👂',
  'Plan the day, but leave room for luck. 🍀',
  'Done is better than perfect. Save the lead. ✅',
  'Gratitude turns contacts into community. 🙏',
  'One honest answer is worth more than a clever one. 💬',
  'A strong week starts with a clean inbox and a full pipeline. 📈',
  'Every leaf on a tree started as a tiny bud. Keep going. 🍃',
  'Make it easy for people to say yes. 🎯',
  'Be early to the meeting and early with the follow-up. ⏰',
  'Your reputation walks into the room before you do. 🌟',
  'Teach, share, help. Sales follow. 📚',
  'A quiet phone at an event is a phone that is working offline. 📴',
  'The first meeting is a hello. The fifth is a partnership. 🤝',
  'Treat every lead like a guest. 🏡',
  'Write the summary today; tomorrow it will be fuzzy. 🌫️',
  'Notice the details: the city, the coffee order, the kid’s cricket match. ⚾',
  'Momentum is a habit. Keep it small and daily. 🔄',
  'Good notes make great follow-ups. 📝',
  'You are one conversation away from a new opportunity. 🚪',
  'Even the tallest tree started as a seed. 🌳',
  'Your future pipeline is built by today’s curiosity. 🔭',
  'Respect people’s time, and they will give you more of it. ⏳',
  'A thank-you note never goes out of style. 💌',
  'The network you build is the net that catches you. 🕸️',
  'Fresh flowers, fresh leads, fresh start. 💐',
  'Be bold in the ask and gentle in the follow-up. 🌿',
  'Your pipeline is a garden. Water it daily. 🌱',
  'Every event ends; good relationships do not. ♾️',
  'Stretch, smile, then scan the next card. 🙆',
  'A clear next step is a gift to both sides. 🎁',
  'Be memorable for the right reasons. ⭐',
  'Leads remember how you made them feel. 💛',
  'Make your follow-up the easiest email they read today. 📧',
  'Data is just stories with good manners. 📊',
  'When in doubt, ask how you can help. 🤲',
  'You are building a network, not a list. 🕸️',
  'A full card wallet is good. A full calendar of follow-ups is better. 📅',
  'Even a cold lead warms up with sunshine. ☀️',
  'Small effort, every day, beats big effort, sometimes. 🌱',
  'Breathe in calm, breathe out the next hello. 🌬️',
  'Your best work happens when you are rested. 😴',
  'Patience is a sales skill. So is persistence. 🧭',
  'The right lead at the right time feels like magic. It is mostly follow-up. ✨',
  'Say their name, remember their need, send the note. 🔁',
  'Every great company was once someone’s cold lead. 🧊',
  'Collect stories, not just contacts. 📚',
  'Be the reason someone’s event was worth it. 🌟',
  'A good team shares the credit and the leads. 🏆',
  'Little by little, the list becomes a business. 🧱',
  'Make the first message short and the second one useful. ✉️',
  'Stay curious, stay kind, stay offline-ready. 📡',
  'Your scanner is ready. Are you? 😄',
  'The leaf does not rush, yet the tree grows. 🍂',
  'A gentle nudge is not pushy. Silence is forgettable. 🔔',
  'Your energy sets the tone of the booth. ⚡',
  'Today’s cards are tomorrow’s customers. 💼',
  'Good morning to everyone who follows up. 🌞',
  'Turn “nice to meet you” into “nice to work with you”. 🤝',
  'Great things grow from regular watering. 🪴',
  'Hydrate, scan, follow up, sleep. Repeat. 💤'
];

const SUBJECT = [
  'One honest hello', 'A card in your pocket', 'A follow-up sent today', 'A small note', 'Every handshake',
  'A good question', 'One more conversation', 'A kind word', 'A clear next step', 'Every name you remember',
  'A smile at the booth', 'A promise kept', 'A quick voice note', 'One curious minute', 'A lead captured early',
  'A warm introduction', 'A patient reply', 'A single good contact', 'One focused hour', 'A thank-you message',
  'A tidy pipeline', 'Showing up again', 'A well-timed call', 'A listening ear', 'A fresh start each morning',
  'One brave ask', 'A shared idea', 'A detail written down', 'A reply before lunch', 'A friendly follow-up',
  'A cup of chai and a plan', 'One step past comfort', 'Every event you attend', 'An idea said out loud',
  'A notebook full of names', 'Today’s small effort', 'A helpful answer', 'A meeting that ends with a plan'
];

const PREDICATE = [
  'can open a door you did not know was there.', 'is worth more than a perfect plan never started.',
  'grows quietly into something big.', 'turns strangers into partners.', 'beats waiting for the right moment.',
  'is how trust begins.', 'plants a seed for next quarter.', 'makes tomorrow a little easier.',
  'is a deal in disguise.', 'travels further than you think.', 'is never wasted.',
  'adds up faster than you expect.', 'keeps the story going.', 'is the start of a good week.',
  'is the best kind of marketing.', 'costs little and returns a lot.', 'builds the bridge one plank at a time.',
  'is a small win worth celebrating.', 'turns a busy day into a good one.', 'is where momentum comes from.',
  'puts you one step ahead.', 'lights the path to the next yes.', 'outlasts any slide deck.',
  'is how great teams are built.', 'brings the right people closer.', 'makes the next talk easier.',
  'is quiet progress, and progress counts.', 'is a gift to your future self.', 'can change a whole year.',
  'is the habit behind every big number.', 'deserves a little pride today.'
];

// v0.19: exported so the quote card can give every quote its own emoji
export const DECOR = ['🌱', '🌸', '🍃', '✨', '🚀', '☕', '🌼', '💡', '🤝', '🌿', '⭐', '🌻', '🎯', '💬', '🙂', '🌷', '🪴', '🌟'];

/** How many lines there are in all. */
export const QUOTE_COUNT = WRITTEN.length + SUBJECT.length * PREDICATE.length;

/** Line number n (wraps round), the same line on every phone. */
export function quoteAt(n: number): string {
  const i = ((n % QUOTE_COUNT) + QUOTE_COUNT) % QUOTE_COUNT;
  if (i < WRITTEN.length) return WRITTEN[i];
  const k = i - WRITTEN.length;
  // walk the grid diagonally so lines next to each other do not share a first half
  const s = k % SUBJECT.length, p = (k + Math.floor(k / SUBJECT.length)) % PREDICATE.length;
  return `${SUBJECT[s]} ${PREDICATE[p]} ${DECOR[(s + p) % DECOR.length]}`;
}

/** The thought for today: changes at midnight, and differs from yesterday's. */
export function quoteOfDay(d = new Date()): string {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  return quoteAt(day * 7919);
}

export function randomQuote(): string { return quoteAt(Math.floor(Math.random() * QUOTE_COUNT)); }

/** A small emoji for Bit's mood, used when quotes and emoji are on. */
export const MOOD_EMOJI: Record<string, string> = { happy: '🙂', party: '🎉', alert: '👀', scan: '🔍', think: '🤔' };

// ---- v0.15: one pool for the moving Home quote card: famous quotes (with authors) plus the lines above ----
import { FAMOUS, type QuoteCategory } from './famousQuotes';
export interface PoolQuote { text: string; author?: string; cat: QuoteCategory }
let ownCache: PoolQuote[] | null = null;
/** Every quote in the chosen categories (all when none chosen). The app's own lines count as Sales and networking. */
export function quotePool(cats?: string[]): PoolQuote[] {
  ownCache ??= Array.from({ length: QUOTE_COUNT }, (_, i) => ({ text: quoteAt(i), cat: 'sales' as QuoteCategory }));
  const all: PoolQuote[] = [...FAMOUS, ...ownCache];
  const pick = cats?.length ? all.filter((q) => cats.includes(q.cat)) : all;
  return pick.length ? pick : all;
}
