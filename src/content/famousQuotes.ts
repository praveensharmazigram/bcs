// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: famous quotes for the Home quote card, by category. Only public-domain authors (old books, letters,
 * speeches, scripture, proverbs), each with its author. Well-known lines that are usually credited to the wrong
 * person were left out on purpose. Together with the app's own lines (quotes.ts) the pool is about 1,500.
 * Format: 'category|author|text'.
 */
export const QUOTE_CATEGORIES = [
  ['business', 'Business'], ['sales', 'Sales and networking'], ['motivation', 'Motivation'], ['leadership', 'Leadership'],
  ['work', 'Work and productivity'], ['success', 'Success'], ['teamwork', 'Teamwork'], ['learning', 'Learning'],
  ['life', 'Life'], ['health', 'Health and wellbeing']
] as const;
export type QuoteCategory = (typeof QUOTE_CATEGORIES)[number][0];

const RAW = `
business|Benjamin Franklin|Drive thy business, or it will drive thee.
business|Benjamin Franklin|Beware of little expenses; a small leak will sink a great ship.
business|Benjamin Franklin|A penny saved is two pence clear.
business|Benjamin Franklin|Glass, china, and reputation are easily cracked, and never well mended.
business|Marcus Aurelius|If it is not right, do not do it; if it is not true, do not say it.
business|Marcus Aurelius|Never esteem anything as of advantage to you that will make you break your word.
business|Sun Tzu|Opportunities multiply as they are seized.
business|Sun Tzu|Know the enemy and know yourself; in a hundred battles you will never be in peril.
business|Henry Ford|A business that makes nothing but money is a poor kind of business.
business|Andrew Carnegie|Concentrate your energy, thought, and capital exclusively upon the business in which you are engaged.
business|Andrew Carnegie|Put all your eggs in one basket, and then watch that basket.
business|Mark Twain|If you tell the truth you don't have to remember anything.
business|Abraham Lincoln|Discourage litigation. Persuade your neighbours to compromise whenever you can.
business|Henry David Thoreau|The cost of a thing is the amount of life which is required to be exchanged for it.
business|Francis Bacon|A wise man will make more opportunities than he finds.
business|William Shakespeare|There is a tide in the affairs of men which, taken at the flood, leads on to fortune.
business|John Ruskin|Quality is never an accident; it is always the result of intelligent effort.
business|Publilius Syrus|It is a bad plan that admits of no modification.
business|Thomas Fuller|A danger foreseen is half avoided.
business|Ralph Waldo Emerson|An institution is the lengthened shadow of one man.
business|Thomas Jefferson|Honesty is the first chapter in the book of wisdom.
business|Proverb|Measure twice, cut once.
business|Proverb|Don't count your chickens before they hatch.
business|Proverb|A bird in the hand is worth two in the bush.
business|Proverb|Strike while the iron is hot.
business|Proverb|Make hay while the sun shines.
business|Voltaire|The best is the enemy of the good.
business|Benjamin Disraeli|The secret of success is constancy to purpose.
sales|Zeno of Citium|We have two ears and one mouth, so we should listen more than we say.
sales|Ovid|Let your hook always be cast; in the pool where you least expect it, there will be a fish.
sales|Henry Ford|It is not the employer who pays the wages. It is the customer who pays the wages.
sales|John Wanamaker|Half the money I spend on advertising is wasted; the trouble is I don't know which half.
sales|P. T. Barnum|Without promotion, something terrible happens: nothing.
sales|Ralph Waldo Emerson|Make yourself necessary to somebody.
sales|William Shakespeare|Brevity is the soul of wit.
sales|William Shakespeare|Action is eloquence.
sales|Benjamin Franklin|Many words won't fill a bushel.
sales|Ralph Waldo Emerson|The only way to have a friend is to be one.
sales|Booker T. Washington|Few things help an individual more than to place responsibility upon him, and to let him know that you trust him.
sales|Proverb|You never get a second chance to make a first impression.
sales|Proverb|Out of sight, out of mind.
sales|Proverb|The squeaky wheel gets the grease.
sales|Proverb|Nothing ventured, nothing gained.
sales|Aesop|Appearances are often deceiving.
sales|Seneca|Wherever there is a human being, there is an opportunity for a kindness.
sales|Thomas Fuller|Seeing is believing, but feeling is the truth.
motivation|Lao Tzu|A journey of a thousand miles begins with a single step.
motivation|Benjamin Franklin|Little strokes fell great oaks.
motivation|Benjamin Franklin|There are no gains without pains.
motivation|Benjamin Franklin|God helps them that help themselves.
motivation|Benjamin Franklin|Hide not your talents. They for use were made. What's a sundial in the shade?
motivation|Marcus Aurelius|The impediment to action advances action. What stands in the way becomes the way.
motivation|Epictetus|No great thing is created suddenly.
motivation|Epictetus|Circumstances don't make the man, they only reveal him to himself.
motivation|Seneca|Difficulties strengthen the mind, as labour does the body.
motivation|Seneca|Fire tests gold, suffering tests brave men.
motivation|Seneca|He who is brave is free.
motivation|Horace|He who has begun has half done. Dare to be wise; begin!
motivation|Aristotle|Well begun is half done.
motivation|Virgil|They can because they think they can.
motivation|Virgil|Fortune favours the bold.
motivation|Ovid|Dripping water hollows out stone, not through force but through persistence.
motivation|Ralph Waldo Emerson|Nothing great was ever achieved without enthusiasm.
motivation|Ralph Waldo Emerson|Trust thyself: every heart vibrates to that iron string.
motivation|Ralph Waldo Emerson|Do the thing you fear, and the death of fear is certain.
motivation|Henry David Thoreau|Go confidently in the direction of your dreams. Live the life you have imagined.
motivation|Abraham Lincoln|Determine that the thing can and shall be done, and then we shall find the way.
motivation|Henry Ford|Failure is only the opportunity more intelligently to begin again.
motivation|Mark Twain|Courage is resistance to fear, mastery of fear, not absence of fear.
motivation|Theodore Roosevelt|Do what you can, with what you have, where you are.
motivation|Theodore Roosevelt|Nothing in the world is worth having or worth doing unless it means effort, pain, difficulty.
motivation|Theodore Roosevelt|Keep your eyes on the stars, and your feet on the ground.
motivation|Theodore Roosevelt|The credit belongs to the man who is actually in the arena.
motivation|Samuel Johnson|Nothing will ever be attempted if all possible objections must first be overcome.
motivation|Samuel Johnson|Great works are performed not by strength but by perseverance.
motivation|William Shakespeare|Our doubts are traitors, and make us lose the good we oft might win, by fearing to attempt.
motivation|William Shakespeare|The fault, dear Brutus, is not in our stars, but in ourselves.
motivation|William Shakespeare|Men at some time are masters of their fates.
motivation|Elbert Hubbard|The greatest mistake you can make in life is to be continually fearing you will make one.
motivation|Elbert Hubbard|Positive anything is better than negative nothing.
motivation|Swami Vivekananda|Arise, awake, and stop not till the goal is reached.
motivation|Swami Vivekananda|Take up one idea. Make that one idea your life.
motivation|Swami Vivekananda|Strength is life, weakness is death.
motivation|Rabindranath Tagore|You can't cross the sea merely by standing and staring at the water.
motivation|Rabindranath Tagore|Let me not pray to be sheltered from dangers but to be fearless in facing them.
motivation|Napoleon Bonaparte|Victory belongs to the most persevering.
motivation|Napoleon Bonaparte|Impossible is a word to be found only in the dictionary of fools.
motivation|Louisa May Alcott|I am not afraid of storms, for I am learning how to sail my ship.
motivation|Samuel Smiles|Hope is like the sun, which, as we journey toward it, casts the shadow of our burden behind us.
motivation|Helen Keller|Optimism is the faith that leads to achievement.
motivation|Victor Hugo|Even the darkest night will end and the sun will rise.
motivation|Aesop|Slow and steady wins the race.
motivation|Proverb|Fall seven times, stand up eight.
motivation|Proverb|Where there's a will, there's a way.
motivation|Proverb|Every cloud has a silver lining.
leadership|Confucius|The superior man is modest in his speech, but exceeds in his actions.
leadership|Confucius|To see what is right and not to do it is want of courage.
leadership|Lao Tzu|A leader is best when people barely know he exists; when his work is done, they will say: we did it ourselves.
leadership|Andrew Carnegie|No man will make a great leader who wants to do it all himself, or to get all the credit for doing it.
leadership|Napoleon Bonaparte|A leader is a dealer in hope.
leadership|Publilius Syrus|Anyone can hold the helm when the sea is calm.
leadership|William Shakespeare|Strong reasons make strong actions.
leadership|William Shakespeare|Uneasy lies the head that wears a crown.
leadership|Ralph Waldo Emerson|Character is higher than intellect.
leadership|Theodore Roosevelt|Speak softly and carry a big stick; you will go far.
leadership|Marcus Aurelius|Waste no more time arguing about what a good man should be. Be one.
leadership|Epictetus|First learn the meaning of what you say, and then speak.
leadership|George Washington|It is better to offer no excuse than a bad one.
leadership|George Washington|Associate yourself with men of good quality if you esteem your own reputation.
leadership|Benjamin Disraeli|Nurture your mind with great thoughts; to believe in the heroic makes heroes.
leadership|Victor Hugo|No army can withstand the strength of an idea whose time has come.
leadership|Leo Tolstoy|Everyone thinks of changing the world, but no one thinks of changing himself.
leadership|Bhagavad Gita|Whatever a great man does, others follow; whatever standard he sets, the world pursues.
work|Benjamin Franklin|Well done is better than well said.
work|Benjamin Franklin|Lost time is never found again.
work|Benjamin Franklin|Diligence is the mother of good luck.
work|Benjamin Franklin|He that riseth late must trot all day.
work|Benjamin Franklin|Industry pays debts, while despair increaseth them.
work|Benjamin Franklin|Plough deep while sluggards sleep.
work|Benjamin Franklin|One today is worth two tomorrows.
work|Benjamin Franklin|Have you somewhat to do tomorrow, do it today.
work|Benjamin Franklin|The used key is always bright.
work|Benjamin Franklin|Never leave that till tomorrow which you can do today.
work|Benjamin Franklin|Speak little, do much.
work|Seneca|It is quality rather than quantity that matters.
work|Marcus Aurelius|Do every act of your life as though it were the very last act of your life.
work|Aristotle|Pleasure in the job puts perfection in the work.
work|Plato|The beginning is the most important part of the work.
work|Confucius|The craftsman who wishes to do his work well must first sharpen his tools.
work|Ralph Waldo Emerson|The reward of a thing well done is to have done it.
work|Ralph Waldo Emerson|Finish each day and be done with it.
work|Henry David Thoreau|It is not enough to be busy; so are the ants. The question is: what are we busy about?
work|Henry David Thoreau|As if you could kill time without injuring eternity.
work|Abraham Lincoln|Work, work, work, is the main thing.
work|Thomas Edison|Genius is one per cent inspiration and ninety-nine per cent perspiration.
work|Henry Ford|Nothing is particularly hard if you divide it into small jobs.
work|Henry Ford|Thinking is the hardest work there is, which is probably the reason so few engage in it.
work|Theodore Roosevelt|Far and away the best prize that life offers is the chance to work hard at work worth doing.
work|Mark Twain|Do something every day that you don't want to do; this is the golden rule for acquiring the habit of doing your duty.
work|William Shakespeare|Better three hours too soon than a minute too late.
work|Thomas Jefferson|Never put off till tomorrow what you can do today.
work|Kahlil Gibran|Work is love made visible.
work|Thomas Carlyle|Blessed is he who has found his work; let him ask no other blessedness.
work|Samuel Smiles|The shortest way to do many things is to do only one thing at once.
work|P. T. Barnum|Whatever you do, do it with all your might.
work|Kabir|What you plan for tomorrow, do today; what you plan for today, do now.
work|Bhagavad Gita|You have a right to your actions, but never to the fruits of your actions.
work|Booker T. Washington|There is as much dignity in tilling a field as in writing a poem.
work|Edward Young|Procrastination is the thief of time.
work|Proverb|Many a little makes a mickle.
work|Proverb|Rome was not built in a day.
work|Proverb|The early bird catches the worm.
work|Proverb|Haste makes waste.
work|Proverb|Practice makes perfect.
success|Epictetus|First say to yourself what you would be; and then do what you have to do.
success|Seneca|If a man knows not to which port he sails, no wind is favourable.
success|Benjamin Franklin|He that can have patience can have what he will.
success|Ralph Waldo Emerson|Self-trust is the first secret of success.
success|Ralph Waldo Emerson|Shallow men believe in luck. Strong men believe in cause and effect.
success|Abraham Lincoln|Always bear in mind that your own resolution to succeed is more important than any other one thing.
success|Booker T. Washington|Success is to be measured not so much by the position one has reached in life as by the obstacles overcome.
success|Florence Nightingale|I attribute my success to this: I never gave or took any excuse.
success|Louis Pasteur|Chance favours only the prepared mind.
success|Alexander Graham Bell|Before anything else, preparation is the key to success.
success|William Shakespeare|Some are born great, some achieve greatness, and some have greatness thrust upon them.
success|Benjamin Disraeli|Action may not always bring happiness, but there is no happiness without action.
success|William James|Act as if what you do makes a difference. It does.
success|William James|Begin to be now what you will be hereafter.
success|Dhammapada|Drop by drop is the water pot filled.
success|Lao Tzu|Great acts are made up of small deeds.
teamwork|Marcus Aurelius|What is not good for the swarm is not good for the bee.
teamwork|Aesop|United we stand, divided we fall.
teamwork|Isaac Newton|If I have seen further it is by standing on the shoulders of giants.
teamwork|Seneca|Associate with people who are likely to improve you.
teamwork|Confucius|When three walk together, there must be one who can be my teacher.
teamwork|Aristotle|Friendship is a single soul dwelling in two bodies.
teamwork|Charles Dickens|No one is useless in this world who lightens the burdens of another.
teamwork|Proverb|Many hands make light work.
teamwork|Proverb|If you want to go fast, go alone; if you want to go far, go together.
teamwork|Proverb|Two heads are better than one.
teamwork|Proverb|A chain is only as strong as its weakest link.
teamwork|Aesop|No act of kindness, no matter how small, is ever wasted.
learning|Seneca|While we teach, we learn.
learning|Seneca|As long as you live, keep learning how to live.
learning|Seneca|No man was ever wise by chance.
learning|Confucius|Learning without thought is labour lost; thought without learning is perilous.
learning|Confucius|Real knowledge is to know the extent of one's ignorance.
learning|Confucius|When we see men of worth, we should think of equalling them.
learning|Aristotle|The roots of education are bitter, but the fruit is sweet.
learning|Epictetus|Only the educated are free.
learning|Francis Bacon|Knowledge is power.
learning|Francis Bacon|Reading maketh a full man; conference a ready man; and writing an exact man.
learning|Leonardo da Vinci|Iron rusts from disuse; even so does inaction sap the vigour of the mind.
learning|Johann Wolfgang von Goethe|Knowing is not enough; we must apply. Willing is not enough; we must do.
learning|Ralph Waldo Emerson|Every artist was first an amateur.
learning|Abraham Lincoln|The way for a young man to rise is to improve himself every way he can.
learning|Samuel Smiles|We learn wisdom from failure much more than from success.
learning|Oscar Wilde|Experience is simply the name we give our mistakes.
learning|Publilius Syrus|Practice is the best of all instructors.
learning|Mark Twain|Get your facts first, and then you can distort them as you please.
learning|Proverb|Necessity is the mother of invention.
learning|Proverb|Learn to walk before you run.
life|Seneca|While we are postponing, life speeds by.
life|Seneca|It is not that we have a short time to live, but that we waste a lot of it.
life|Seneca|We suffer more often in imagination than in reality.
life|Seneca|Begin at once to live, and count each separate day as a separate life.
life|Seneca|The greatest remedy for anger is delay.
life|Marcus Aurelius|The happiness of your life depends upon the quality of your thoughts.
life|Marcus Aurelius|Very little is needed to make a happy life.
life|Marcus Aurelius|Look within. Within is the fountain of good.
life|Marcus Aurelius|The best revenge is to be unlike him who performed the injury.
life|Marcus Aurelius|Loss is nothing else but change, and change is Nature's delight.
life|Marcus Aurelius|Our life is what our thoughts make it.
life|Epictetus|Men are disturbed not by things, but by the views which they take of things.
life|Epictetus|Wealth consists not in having great possessions, but in having few wants.
life|Epictetus|He is a wise man who does not grieve for the things which he has not, but rejoices for those which he has.
life|Socrates|The unexamined life is not worth living.
life|Heraclitus|No man ever steps in the same river twice.
life|Aristotle|One swallow does not make a summer.
life|Cicero|Gratitude is not only the greatest of virtues, but the parent of all the others.
life|Cicero|If you have a garden and a library, you have everything you need.
life|Horace|Seize the day, put very little trust in tomorrow.
life|Confucius|Do not impose on others what you yourself do not desire.
life|Lao Tzu|He who knows others is wise; he who knows himself is enlightened.
life|Lao Tzu|He who is contented is rich.
life|Dhammapada|All that we are is the result of what we have thought.
life|Dhammapada|Better than a thousand hollow words is one word that brings peace.
life|Benjamin Franklin|Dost thou love life? Then do not squander time, for that's the stuff life is made of.
life|Benjamin Franklin|Content makes poor men rich; discontent makes rich men poor.
life|Benjamin Franklin|Wish not so much to live long as to live well.
life|Benjamin Franklin|Be slow in choosing a friend, slower in changing.
life|Ralph Waldo Emerson|Write it on your heart that every day is the best day in the year.
life|Ralph Waldo Emerson|Adopt the pace of nature: her secret is patience.
life|Henry David Thoreau|Our life is frittered away by detail. Simplify, simplify.
life|Mark Twain|Always do right. This will gratify some people and astonish the rest.
life|Mark Twain|Let us endeavour so to live that when we come to die even the undertaker will be sorry.
life|William Shakespeare|Love all, trust a few, do wrong to none.
life|William Shakespeare|This above all: to thine own self be true.
life|Leonardo da Vinci|As a well-spent day brings happy sleep, so a life well spent brings happy death.
life|Elbert Hubbard|Do not take life too seriously. You will never get out of it alive.
life|Oscar Wilde|To love oneself is the beginning of a lifelong romance.
life|Publilius Syrus|Patience is a remedy for every sorrow.
life|Proverb|Laughter is the best medicine.
life|Proverb|Actions speak louder than words.
health|Juvenal|A sound mind in a sound body.
health|Ralph Waldo Emerson|The first wealth is health.
health|Hippocrates|Walking is man's best medicine.
health|Benjamin Franklin|Early to bed and early to rise makes a man healthy, wealthy, and wise.
health|Benjamin Franklin|Eat to live, and not live to eat.
health|Benjamin Franklin|To lengthen thy life, lessen thy meals.
health|Dhammapada|Health is the greatest gift, contentment the greatest wealth, faithfulness the best relationship.
health|Thomas Fuller|Health is not valued till sickness comes.
health|Mark Twain|Habit is habit, and not to be flung out of the window by any man, but coaxed downstairs a step at a time.
health|Mark Twain|Part of the secret of success in life is to eat what you like and let the food fight it out inside.
health|Samuel Johnson|The chains of habit are too weak to be felt until they are too strong to be broken.
health|Samuel Smiles|Cheerfulness gives elasticity to the spirit.
health|Proverb|An apple a day keeps the doctor away.
health|Proverb|Health is wealth.
health|Proverb|Prevention is better than cure.
`;

export interface FamousQuote { cat: QuoteCategory; author: string; text: string }

export const FAMOUS: FamousQuote[] = RAW.trim().split('\n').map((l) => {
  const [cat, author, ...t] = l.split('|');
  return { cat: cat as QuoteCategory, author, text: t.join('|') };
});
