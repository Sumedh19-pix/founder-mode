// The three Yap founders in chapter one: seventeen, broke, just off the plane. This file holds
// what they say: their own lines, the banter they share while walking, and what they blurt out
// the first time they see something. The server uses it for dialogue, the page for banter.

export type FounderId = 'sumedh' | 'yedhu' | 'atharv'

export interface FounderMeta {
  id: FounderId
  name: string
  age: number
  /** Plain, pre-company label for the cards and nametags. */
  tag: string
  /** Card colour, matching the art. */
  color: string
}

export const FOUNDER_META: FounderMeta[] = [
  { id: 'sumedh', name: 'Sumedh', age: 17, tag: 'the builder', color: '#d9833c' },
  { id: 'yedhu', name: 'Yedhu', age: 17, tag: 'the nerd', color: '#7aa6d6' },
  { id: 'atharv', name: 'Atharv', age: 17, tag: 'the rich one', color: '#8c1f2b' },
]

export const FOUNDER_IDS = FOUNDER_META.map((f) => f.id)

export const founderMeta = (id: string) => FOUNDER_META.find((f) => f.id === id)

interface Voice {
  hello: string
  who: string[]
  build: string[]
  money: string[]
  food: string[]
  city: string[]
  other: string[]
  /** Said while walking, not tied to anything. */
  walk: string[]
}

/** Their own voice: short, Hinglish where it fits, never a paragraph. */
export const FOUNDER_LINES: Record<FounderId, Voice> = {
  sumedh: {
    hello: 'Arre, you made it! Sumedh. Seventeen. I fix things and break them in the same hour.',
    who: [
      'Sumedh. I am the builder. Give me a laptop and a problem and I vanish for six hours.',
      'Seventeen, no degree, one very fast typing speed. That is the whole resume.',
      'I write code. The good kind, mostly. The other kind is also mine.',
    ],
    build: [
      'Bhai, the whole internet is just a few thousand if-statements with good marketing.',
      'I can build that in a weekend. Shipping it is the hard part, not the code.',
      'Your idea is fine, but the demo has to be so good that nobody asks questions.',
    ],
    money: [
      'Paisa is Atharv department. I run on chai and free Wi-Fi.',
      'Twelve thousand dollars between three of us? Cool cool cool. So we have a budget.',
    ],
    food: ['Airport coffee is eight dollars and tastes like a mistake. I still want one.', 'Yaar, I am hungry enough to eat a boarding pass.'],
    city: ['This city has a bridge and also fog and I love both of them, no filter.', 'Every person here has a startup. Even the guy selling flowers has a deck.'],
    other: ['Wait, say that again, I want it in the README.', 'Ha! Stealing that. It is mine now.', 'One sec, my brain is compiling.'],
    walk: ['Bhai, imagine a million people using something we wrote on a borrowed laptop.', 'I checked, the free tier covers us until we are rich. Probably.', 'Three of us, one plan: make the internet fun again.', 'Bro my shoe is untied and my life is also slightly untied.'],
  },
  yedhu: {
    hello: 'Yedhu. Seventeen. I am the one who checks the numbers before we say them out loud.',
    who: [
      'Yedhu. I write the precise part. Someone has to.',
      'Seventeen. I read documentation for fun. Yes, actually fun.',
      'I am the nerd. It is not an insult if it is accurate.',
    ],
    build: [
      'Write it down first. An idea that cannot be written in one line is not an idea yet.',
      'If you cannot test it, you do not understand it.',
      'Fast and wrong is worse than slow and correct. Ask me again in a week.',
    ],
    money: [
      'Runway is a number, not a mood. Ours is small. Do the maths.',
      'Ask Atharv. He says infinity. I say eleven weeks.',
    ],
    food: ['That coffee costs more than my lunch budget. Get the drip.', 'Eat now. You are useless when hungry, and you are already loud.'],
    city: ['Everything here is uphill. I respect the honesty.', 'People talk fast. Numbers talk faster.'],
    other: ['Noted.', 'That is either a good point or a distraction. I will know by Thursday.', 'Mm.'],
    walk: ['Do not plan the IPO. Plan the first file.', 'You are walking too fast. My bag has wheels, not opinions.', 'This fog is just clouds with low standards.', 'One of us should know where we are sleeping. Currently nobody does.'],
  },
  atharv: {
    hello: 'Atharv. Seventeen. I own the ambition and, for now, the nicest jacket here.',
    who: [
      'Atharv. The rich one. Family money, my own ego. Both useful.',
      'Seventeen, no company yet, but I already talk like there is one.',
      'I do the talking, the pricing and the vision. And I look good doing it.',
    ],
    build: [
      'The product is the excuse. Distribution is the business.',
      'Make it expensive and scarce first. Nobody trusts free.',
      'Build the demo, then I sell it to someone who has not seen it. That is called hustle.',
    ],
    money: [
      'We need momentum. Momentum is a cheque with a story attached.',
      'Never say we are broke. Say pre-revenue. It costs nothing and sounds expensive.',
      'My father says get a degree. I say get a customer.',
    ],
    food: ['Eight dollar coffee is cheap if you call it a meeting. I will expense it. Somehow.', 'Let us eat somewhere with napkins, not a kiosk.'],
    city: ['Look at this skyline. Every one of those buildings was a small idea once.', 'We should be in that city, not watching it from an airport.', 'Somewhere in this town is the person who writes our first cheque.'],
    other: ['Good. I like numbers that go up.', 'Say it in a deck and I will believe it.', 'We should talk properly. I do not do small talk before noon.'],
    walk: ['Confidence is free. We should use a lot of it.', 'Three founders, zero product, infinite upside. Classic.', 'Do not look lost. Look early.', 'I already picked the name in my head. It is good.'],
  },
}

/** One of the others says something while you walk. Every so often, not every step. */
export const BANTER: { who: FounderId; text: string }[] = [
  { who: 'sumedh', text: 'Bhai, my laptop is at 4%. My whole future is at 4%.' },
  { who: 'yedhu', text: 'Then plug it in. That is the entire plan.' },
  { who: 'atharv', text: 'We are not broke. We are pre-revenue. Learn the words.' },
  { who: 'sumedh', text: 'I already made a logo. It is a triangle. It is iconic.' },
  { who: 'yedhu', text: 'A triangle is not a logo. It is a shape.' },
  { who: 'atharv', text: 'If it works I am calling it a brand system.' },
  { who: 'sumedh', text: 'Arre what if the app just, like, yaps at you? In a nice way.' },
  { who: 'yedhu', text: 'That is either genius or a noise complaint.' },
  { who: 'atharv', text: 'Genius. We will charge for it monthly.' },
  { who: 'sumedh', text: 'Are we walking the right way? I think we are walking the confident way.' },
  { who: 'yedhu', text: 'Confident is not a direction.' },
  { who: 'atharv', text: 'It is when I do it.' },
  { who: 'yedhu', text: 'We have three bags, one laptop and no place to sleep. Fun.' },
  { who: 'sumedh', text: 'But we have vibe. Vibe is a resource.' },
  { who: 'atharv', text: 'Vibe does not pay rent. I checked.' },
  { who: 'sumedh', text: 'My mother thinks I am at my cousin house. So, clock is ticking.' },
  { who: 'yedhu', text: 'This is why I keep the calendar.' },
  { who: 'atharv', text: 'Somebody in this airport is going to fund us. I can feel it.' },
]

/** Things to say the first time the group sees a place. Keyed by map id or kind. */
export const FIRST_LOOK: { who: FounderId; text: string }[] = [
  { who: 'sumedh', text: 'Bhai, we are actually here. San Francisco. The internet lives here.' },
  { who: 'atharv', text: 'Remember this terminal. This is where the story starts.' },
  { who: 'yedhu', text: 'We landed. Now nothing is planned. Great.' },
]


/** Every kind of thing a friend says. Each founder has their own pool for each one. */
export type PartySituation = 'idle' | 'walk' | 'enter' | 'spoken' | 'reply' | 'ask'

/**
 * Lines by founder and situation. `{player}` is the name of the friend they talk to,
 * `{place}` the place, `{goal}` the chapter goal, `{other}` the third founder,
 * `{answer}` what the player said the last time. The game fills these in.
 */
export const PARTY_TALK: Record<FounderId, Record<PartySituation, string[]>> = {
  sumedh: {
    idle: [
      '{player}, I have nine browser tabs open and none of them is the product.',
      'Bhai, I could write this whole app in a weekend. The weekend is the problem.',
      'I fixed a bug by deleting the file. Do not tell Yedhu.',
      'My laptop fan sounds like a small airport. We are home.',
      '{place} is nice. My chair at home is nicer. I do not have a chair at home.',
      'I made a plan. Then I made a second plan. The second one has snacks.',
      'My code has comments. Most of them say “why”.',
      'I am not tired, I am compiling.',
      'Do we have a logo? I can make a logo. It will be a triangle.',
      'Every founder here has a podcast. We should have a podcast about not having a podcast.',
      '{player}, look at this city. Somebody built all of it. Why not us?',
      'I found a bug so old it has a family now.',
    ],
    walk: [
      'Bhai, walk faster, the future is this way. Probably.',
      'I read that walking helps thinking. I am testing it right now.',
      'If we get rich, I am buying the same hoodie in twelve colours.',
      '{player}, {goal} first, IPO second. Fine, IPO first.',
      'The fog is just clouds with low confidence.',
      'My shoes are making a sound like a slow modem.',
      'Three founders walking is called a standup, I think.',
      'I count the hills. There are eleven. I stopped at eleven.',
      'This street smells like coffee and money. Mostly money.',
      'I could jog, but then I would sweat on the pitch deck.',
      'Do not look lost, {player}. Look early.',
      'If we are lost, I blame the map. I drew the map.',
    ],
    enter: [
      'Okay, {place}. New place, new idea. Go.',
      'Bhai, this is nice. Too nice. Do not touch anything.',
      '{place}. I am already thinking about the Wi-Fi password.',
      'I like it here. I would like it more with a chair and a monitor.',
      'This is where somebody is going to say no to us. Let us go hear it.',
      'Every room is a demo room if we believe.',
      '{player}, take notes. Or I will, later, badly.',
      'First rule of {place}: look like we belong.',
      'I smell opportunity. Or noodles. Both help.',
      'We walked in. That is already more than most people do.',
      'If anyone asks, we are the founders. That part is true.',
      'New place, same three idiots. I mean founders.',
    ],
    spoken: [
      '{player}, haan, boli? I was half in the code.',
      'Bhai, say it again but slower. My brain is buffering.',
      '{player}, I heard the first four words. Those were good words.',
      'Yes? No? Maybe? I support all three.',
      'I am listening. Mostly. My laptop is not.',
      '{player}, good timing. I was about to talk to myself.',
      'Talk to me. I answer fast and wrong.',
      'Ek second. Okay, I am here now.',
      'Say the idea again. I am already building it in my head.',
      '{player} said my name, so this must be important. Or a bug report.',
      'I am all ears. The ears are also tired.',
      '{player}, if this is about the triangle logo, it is still iconic.',
    ],
    reply: [
      'That is a Yedhu question. I am a Sumedh answer.',
      'Bhai, {other} is right. Do not tell him I said that.',
      'I have a demo. It is ugly. It works.',
      'Write it down before it becomes a feature.',
      'I can build that. Give me a weekend and no meetings.',
      'That sounds like work. I love work. When do we start?',
      'Hold on, I am renaming the repo in my head.',
      'If it ships, it counts. That is the whole rule.',
      'I already made a branch for this. It is called “maybe”.',
      'Ask me again after coffee and I will say yes louder.',
      '{other}, back me up here. Or do not. I am fine alone.',
      'I have notes. They are mostly doodles of servers.',
    ],
    ask: [
      '{player}, what do we build first?',
      'Bhai, who is this thing for?',
      'Do we charge money, or do we become famous first?',
      '{player}, what is the one feature that makes people say “oh”?',
      'How do we explain this in one line? I keep using nine.',
      'What do we cut? I can cut a lot. I am scared.',
      '{player}, who is our first user? Name a real person.',
      'Do we need a name today? I have three bad ones ready.',
      'What breaks first when a hundred people show up?',
      '{player}, is this a real company or a very long hackathon?',
      'What would make anyone quit this?',
      'Tell me the demo. Not the deck. The demo.',
    ],
  },
  yedhu: {
    idle: [
      '{player}, I made a spreadsheet. It says we are fine for eleven weeks.',
      'The plan is a document. The document is empty. That is the plan.',
      'I read the docs. All of them. Twice.',
      'Our burn rate is a number. My worry is also a number.',
      '{place} has no quiet corner. I checked twice.',
      'I can explain our architecture in one line. I will not.',
      'The bug is not in the code. It is in the assumptions. It is always the assumptions.',
      'I keep a calendar. It keeps me honest.',
      '{player}, what is the smallest thing we can ship this week?',
      'I fixed the test. Now the test says nothing works.',
      'Three founders, one plan, zero written requirements. I am calm.',
      'If we cannot measure it, we are guessing. I do not like guessing.',
    ],
    walk: [
      '{player}, {goal} is on the list. We are walking past it.',
      'This hill has a 12 percent grade. I checked. Of course I checked.',
      'Walk on the right. People here take that seriously.',
      'I am not slow. I am reading the street signs.',
      'Two more blocks. Then two more. That is how cities work.',
      'The fog makes every building look like a valuation.',
      '{player}, is that a cafe? That is a cafe. We are stopping.',
      'Do not cross yet. The light is a suggestion here, but I follow it.',
      'My bag has wheels. The street does not.',
      'Every street here has a startup on it. I counted forty.',
      'If we get lost, the map is wrong. I did not make the map.',
      'Walking is free. I like the price.',
    ],
    enter: [
      'We are in {place}. Note the exits.',
      'This place is {place}. Please act normal.',
      'I count four ways out. One is the door we came in.',
      'The lighting here is doing a lot of work.',
      '{place}. No loud demo, {player}.',
      'If there is a sign, I read it. There is a sign.',
      'This room is a good place to be wrong quietly.',
      'I will stand near the wall and take notes.',
      'Everything here is priced. I can feel it.',
      'One room, one goal. {goal}. Remember.',
      'Do not touch the art. I am serious, Sumedh.',
      'Okay. We are inside. Now what?',
    ],
    spoken: [
      '{player}. I am listening. Precisely.',
      'Ask me the question in one sentence. I will answer in three.',
      'I have a note on that. Give me a second.',
      '{player}, that is either a good point or a distraction. I will know by Thursday.',
      'Go on. I am writing this down.',
      '{player} said my name. That usually means a bug.',
      'I am here. The numbers are also here.',
      'Be specific, {player}. Specific is kindness.',
      '{player}, I heard that. I am deciding whether to agree.',
      'Say the assumption out loud, then we can test it.',
      'This is the part where we choose the boring correct option.',
      '{player}, I am one coffee away from a very clear answer.',
    ],
    reply: [
      '{other} is optimistic. I am the footnote.',
      'I wrote that down. It is now a requirement.',
      'That is testable. I like testable.',
      'We can do it, but it will take two weeks. Not two days.',
      'The maths says yes. The maths is tired.',
      'One risk: we are measuring the wrong thing. Again.',
      'Fine. But we ship it with a test.',
      'I have a counter-argument. It is short. No.',
      '{other}, that is a slogan, not a plan.',
      'Agreed, with one condition. I will write the condition down.',
      'That is the third time this week. The pattern is the point.',
      'Good. Now who owns it? “Everyone” is nobody.',
    ],
    ask: [
      '{player}, what is the one metric we move this week?',
      'Who is the user, exactly? Job title, not vibe.',
      '{player}, what did we decide last time? I have it written down.',
      'How do we know it worked? Name the number.',
      'What is the risk we are pretending not to see?',
      '{player}, how many hours did this take? Real hours.',
      'Which assumption is cheapest to test today?',
      'Do we need this, or do we want it?',
      'What is our deadline, and who set it?',
      '{player}, what did the last person we spoke to actually say?',
      'If this fails, what will we have learned?',
      'What is the first file we write?',
    ],
  },
  atharv: {
    idle: [
      '{player}, this place is a good backdrop for the story. I like the light.',
      'I already picked the company name in my head. It is very good.',
      'Money is not the goal. It is the scoreboard.',
      'I have three investor names and one shirt. We are close.',
      '{place} would look better with our logo on the wall.',
      'Confidence is free, {player}. We should use more of it.',
      'I do not do small talk before noon. It is always noon somewhere.',
      'My father says get a degree. I say get a customer.',
      'The pitch is fine. The posture needs work.',
      'We are pre-revenue, not broke. Words matter.',
      '{player}, look at that building. Somebody just lost money in there. We will not.',
      'I can sell this to a person who has not seen it. That is called vision.',
    ],
    walk: [
      'Do not look lost. Look early.',
      '{player}, walk like the meeting is already booked.',
      'Every one of these shops is a customer or a competitor.',
      'I tip well. It is an investment in the neighbourhood.',
      'If we are going to be late, we are going to be late with a story.',
      'This city is a runway. We are the show.',
      'I could take a Waymore. I am walking for the brand.',
      'The hill is steep. So is the valuation curve.',
      '{player}, say less. Walk more.',
      'I already know what I am ordering. I always know.',
      'Keep the bag close. It looks expensive. It is not.',
      'When we are rich, we will miss these walks. Probably not.',
    ],
    enter: [
      '{place}. Remember it. We will tell this story later.',
      'I like the energy here. It is almost ours.',
      'Do not explain the company unless they ask. Then explain it fast.',
      'This is where the next cheque lives. Behave.',
      '{player}, stand up straight. We are the product today.',
      'I have a one-liner ready. It is very short.',
      'Good room. Bad coffee. Classic.',
      'We are not visitors. We are early.',
      'If anyone asks, {goal} is going well.',
      'Make eye contact, then say the one line.',
      'The first ten seconds are the whole meeting.',
      '{place}. I have already priced the corner table.',
    ],
    spoken: [
      '{player}. Talk to me. Make it interesting.',
      'I am listening. I am also judging. Both are free.',
      'Say it in a deck and I will believe it.',
      'Good. Now say it to someone with money.',
      'You have thirty seconds. Use them well.',
      'I like where this is going. Keep going.',
      'That is a strong sentence. Put it on the website.',
      'I hear that. I am already thinking about the story.',
      '{player}, if this is a no, make it a fast no.',
      'Give me the version for investors.',
      'I am not convinced yet. Continue.',
      'Good. Who do we know who needs this?',
    ],
    reply: [
      '{other} is being careful. That is his job.',
      'I can sell that. Give me a room and ten minutes.',
      'That is a real company, not a feature. Good.',
      'We should charge more. Nobody trusts free.',
      'Boring is fine. Boring pays.',
      'Say it in one line and I will put it on the site.',
      'If it works, I am calling it a brand system.',
      '{other}, be quiet, I am closing something.',
      'We need momentum, not perfection. Momentum is a story with numbers.',
      'I like it. I do not love it. Make me love it.',
      'That is a first cheque, not a business. Still, a first cheque.',
      'Fine. I will do the talking. That is not new.',
    ],
    ask: [
      '{player}, who is the one customer we want first?',
      'What do we tell an investor in one sentence?',
      'How much do we charge? Say a number with a face.',
      '{player}, what is the story of this company?',
      'Who says no to us, and why?',
      'What is our competition doing wrong?',
      'What do we want to be true in a year?',
      '{player}, what is the pitch? Not the deck. The pitch.',
      'Should we raise, or should we sell first?',
      'What is the one thing we will not compromise on?',
      'Who do we need in the room to make this real?',
      '{player}, tell me the version for my father.',
    ],
  },
}

/** What each friend asks, in their own voice. The two talk keys never show the same list. */
export const PARTY_CHOICES: Record<FounderId, string[]> = {
  sumedh: ['What are you building right now?', 'Show me the bug you are stuck on.', 'What should we build first?', 'Nothing. Back to the code.'],
  yedhu: ['What do the numbers say today?', 'What is the one metric for this week?', 'Where do we sleep tonight?', 'Nothing. Keep reading your docs.'],
  atharv: ['Who should we pitch next?', 'What is our one-line story?', 'How much should we charge?', 'Nothing. Go close something.'],
}

/** A short reaction to a place, chosen by map id and building kind. Null when there is nothing. */
export function reactionFor(mapId: string, kind?: string, area?: string): { who: FounderId; text: string } | null {
  if (mapId === 'sfo')
    return { who: 'sumedh', text: 'Airport coffee, eight dollars. This is the economy here.' }
  if (mapId.startsWith('station:')) return { who: 'yedhu', text: 'BART. It screeches, but it goes where we need.' }
  if (mapId === 'sf') return { who: 'atharv', text: 'Look at that skyline, bhai. We are going to be in one of those.' }
  if (kind === 'cafe') return { who: 'sumedh', text: 'A cafe. Free Wi-Fi. This is basically our office now.' }
  if (kind === 'vc_firm') return { who: 'atharv', text: 'That is where the cheques live. One day I walk in with a deck.' }
  if (kind === 'office' || kind === 'startup_loft') return { who: 'yedhu', text: 'Offices like this cost more per month than our entire budget.' }
  if (kind === 'apartment' || kind === 'hacker_house') return { who: 'sumedh', text: 'Imagine a bed. A real bed. With four walls around it.' }
  if (kind === 'store' || kind === 'shop') return { who: 'atharv', text: 'Everything in this city is priced like it knows something we do not.' }
  if (area?.toLowerCase().includes('soMa') || mapId.startsWith('b:yap:')) return { who: 'sumedh', text: 'This could be ours one day. A whole office. With a coffee machine.' }
  return null
}
