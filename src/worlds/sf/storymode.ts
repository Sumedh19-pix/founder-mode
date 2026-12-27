// Story mode, as data: seven chapters, the choices inside them, four boss fights and four
// endings. The engine here is pure: it takes a flag bag and the five story stats and returns
// the next state, so the server can store it and the tests can play it without a browser.
//
// Nothing in this file reaches into the world. It only knows ids, numbers and words.

/** The five numbers the player can see and move with choices. */
export interface StoryStats {
  /** Months of money left. */
  runway: number
  /** 0..100: what the city thinks of you. */
  reputation: number
  /** People on the team, the player included. */
  team: number
  /** 0..100: how good the product is. */
  quality: number
  /** 0..100: how much the two friends still trust you. */
  friends: number
}

export const newStats = (): StoryStats => ({ runway: 4, reputation: 50, team: 1, quality: 0, friends: 70 })

export const STAT_ORDER: (keyof StoryStats)[] = ['runway', 'reputation', 'team', 'quality', 'friends']

export const STAT_LABEL: Record<keyof StoryStats, string> = {
  runway: 'Runway',
  reputation: 'Reputation',
  team: 'Team',
  quality: 'Product',
  friends: 'Friends',
}

export type FlagValue = boolean | number | string
export type Flags = Record<string, FlagValue>

const clampStat = (k: keyof StoryStats, v: number) => (k === 'runway' ? Math.max(0, Math.min(36, Math.round(v * 10) / 10)) : k === 'team' ? Math.max(1, Math.min(200, Math.round(v))) : Math.max(0, Math.min(100, Math.round(v))))

export function applyStats(stats: StoryStats, patch: Partial<StoryStats>): StoryStats {
  const out = { ...stats }
  for (const k of STAT_ORDER) {
    const d = patch[k]
    if (d === undefined) continue
    out[k] = clampStat(k, out[k] + d)
  }
  return out
}

/** One way to answer a decision. */
export interface ChoiceOption {
  key: string
  label: string
  /** What it costs or gives, written for the player. */
  detail?: string
  flags?: Flags
  stats?: Partial<StoryStats>
  /** Personal savings, USD. Negative spends. */
  cash?: number
  companyCash?: number
  /** A friend says this after the choice. `{friend}` becomes their name. */
  reaction?: string
  /** Choices this one closes. Each sets the flag to false. */
  locks?: string[]
}

export interface DecisionPoint {
  id: string
  chapter: number
  title: string
  /** The scene, one or two lines. */
  setup: string
  /** The building kind where the scene waits. Empty: any place, from the story panel. */
  where?: string
  /** True when this choice helps decide the ending. */
  feedsEnding?: boolean
  options: ChoiceOption[]
}

export interface Chapter {
  n: number
  title: string
  subtitle: string
  /** Story steps this chapter covers (indexes into STORY). */
  from: number
  to: number
  setup: string
  decisions: string[]
  boss?: string
}

// ---------------------------------------------------------------- decisions

/**
 * Eighteen choices over seven chapters. Each one sets flags, moves stats or money, and gets a
 * line from a friend. Six feed the ending; two close a path for good.
 */
export const DECISIONS: DecisionPoint[] = [
  {
    id: 'airport_money',
    chapter: 1,
    title: 'The money in the envelope',
    setup: 'Between the three of you there is $12,000. Sumedh wants one shared envelope. You are the one holding it.',
    where: 'sfo',
    options: [
      {
        key: 'share',
        label: 'One shared envelope for all three',
        detail: 'Friends +8, cash -2000',
        stats: { friends: 8 },
        cash: -2000,
        flags: { money_style: 'shared' },
        reaction: '{friend}: Shared means shared. Even the bad coffee.',
      },
      {
        key: 'keep',
        label: 'Keep your own savings separate',
        detail: 'Runway +0.3, friends -6',
        stats: { runway: 0.3, friends: -6 },
        flags: { money_style: 'separate' },
        reaction: '{friend}: Your money, your call. I will remember that word: separate.',
      },
    ],
  },
  {
    id: 'rhea_offer',
    chapter: 1,
    title: 'Rhea has a number',
    setup: 'Rhea, by the departure board, says she knows two investors who met their founders in an airport once. She can make an introduction.',
    where: 'sfo',
    options: [
      {
        key: 'take',
        label: 'Take her number and call',
        detail: 'Reputation +5, friends +2',
        stats: { reputation: 5, friends: 2 },
        flags: { rhea_intro: true },
        reaction: '{friend}: You called her before we even got on the train. Fine, that is hustle.',
      },
      {
        key: 'pass',
        label: 'Say no: we do this alone',
        detail: 'Friends +5, reputation -2',
        stats: { friends: 5, reputation: -2 },
        flags: { rhea_intro: false },
        reaction: '{friend}: Alone from the airport. That is a good first sentence for a story.',
      },
    ],
  },
  {
    id: 'housing_choice',
    chapter: 2,
    title: 'A room, or a roof with strangers',
    setup: 'A hacker house has a bunk and twenty roommates. A small studio costs twice as much and has a door that closes.',
    where: 'hacker_house',
    options: [
      {
        key: 'house',
        label: 'Take the bunk in the hacker house',
        detail: 'Runway +1, friends +6, reputation +3',
        stats: { runway: 1, friends: 6, reputation: 3 },
        flags: { housing: 'hacker_house' },
        reaction: '{friend}: Twenty people, one bathroom, infinite ideas. I love it and I hate it.',
      },
      {
        key: 'studio',
        label: 'Rent the small studio',
        detail: 'Quality +4, runway -0.5, friends -2',
        stats: { quality: 4, runway: -0.5, friends: -2 },
        flags: { housing: 'studio' },
        reaction: '{friend}: A door that closes. I did not know I wanted that until now.',
      },
    ],
  },
  {
    id: 'idea_focus',
    chapter: 2,
    title: 'Money first, or the good idea first',
    setup: 'At the cafe table, one plan pays the rent this month. The other one is the thing you actually want to build.',
    where: 'cafe',
    options: [
      {
        key: 'money',
        label: 'Build for the money first',
        detail: 'Runway +1, quality +2, friends -4',
        stats: { runway: 1, quality: 2, friends: -4 },
        flags: { focus_idea: 'money' },
        reaction: '{friend}: It pays the rent. I will keep the good idea in my notebook.',
      },
      {
        key: 'love',
        label: 'Build the thing you would use',
        detail: 'Quality +8, friends +5, runway -0.3',
        stats: { quality: 8, friends: 5, runway: -0.3 },
        flags: { focus_idea: 'love' },
        reaction: '{friend}: This is the first thing we have made that I would actually use.',
      },
    ],
  },
  {
    id: 'first_hire_who',
    chapter: 3,
    title: 'Who writes the first real code?',
    setup: 'A freelance engineer offers one week of work for $4,000. Yedhu says he can do it himself in two weeks, for free.',
    where: 'cafe',
    feedsEnding: true,
    options: [
      {
        key: 'pay',
        label: 'Pay the engineer ($4,000)',
        detail: 'Product +14, runway -0.4',
        stats: { quality: 14, runway: -0.4 },
        flags: { hired_first: 'freelancer' },
        companyCash: -4000,
        reaction: '{friend}: Money out, but the thing works. I can live with that.',
      },
      {
        key: 'self',
        label: 'Build it with your friends',
        detail: 'Product +6, friends +8, runway -0.2',
        stats: { quality: 6, friends: 8, runway: -0.2 },
        flags: { hired_first: 'friends' },
        reaction: '{friend}: Two weeks, three of us, one table. This is the part I will remember.',
      },
    ],
  },
  {
    id: 'name_the_company',
    chapter: 2,
    title: 'The name on the door',
    setup: 'The lawyer asks what to put on the incorporation papers. Atharv wants something loud. Yedhu wants something honest.',
    where: 'city_hall',
    options: [
      {
        key: 'loud',
        label: 'A loud, big name',
        detail: 'Reputation +6, friends -4',
        stats: { reputation: 6, friends: -4 },
        flags: { brand: 'loud' },
        reaction: '{friend}: Loud. Fine. Just do not make me say it to my mother.',
      },
      {
        key: 'honest',
        label: 'An honest, small name',
        detail: 'Reputation +2, friends +6',
        stats: { reputation: 2, friends: 6 },
        flags: { brand: 'honest' },
        reaction: '{friend}: That sounds like us. Good.',
      },
    ],
  },
  {
    id: 'launch_how',
    chapter: 3,
    title: 'How do you launch?',
    setup: 'The build is done. You can shout on every feed, or show ten real users and say nothing.',
    where: 'coworking',
    feedsEnding: true,
    options: [
      {
        key: 'loud',
        label: 'Post everywhere, promise a lot',
        detail: 'Reputation +10, quality -4, friends -6',
        stats: { reputation: 10, quality: -4, friends: -6 },
        flags: { launch: 'loud' },
        reaction: '{friend}: We promised a roadmap we do not have. I hope you know what you are doing.',
      },
      {
        key: 'quiet',
        label: 'Ten users, one honest post',
        detail: 'Quality +8, reputation +3, friends +5',
        stats: { quality: 8, reputation: 3, friends: 5 },
        flags: { launch: 'quiet' },
        reaction: '{friend}: Ten people who actually use it. Better than a thousand who clap.',
      },
    ],
  },
  {
    id: 'first_customer_deal',
    chapter: 4,
    title: 'The first real contract',
    setup: 'A logistics firm will pay $3,000 a month, if you build the one feature they want and drop the other two.',
    where: 'office',
    feedsEnding: true,
    options: [
      {
        key: 'take',
        label: 'Take the deal, build their feature',
        detail: 'Company +$12,000, quality +6, reputation +4',
        stats: { quality: 6, reputation: 4, runway: 0.6 },
        flags: { first_customer: 'enterprise', focused: true },
        companyCash: 12000,
        reaction: '{friend}: One customer who pays is worth ten who might. I will take the desk.',
      },
      {
        key: 'refuse',
        label: 'Refuse: keep building for everyone',
        detail: 'Quality +10, runway -0.5, friends +4',
        stats: { quality: 10, runway: -0.5, friends: 4 },
        flags: { first_customer: 'none' },
        reaction: '{friend}: No money, but we keep the thing we wanted to build. Brave. Scary.',
      },
    ],
  },
  {
    id: 'pre_seed_terms',
    chapter: 4,
    title: 'The first cheque',
    setup: 'An angel offers $250,000 for 20%. Another offers $120,000 for 8% and a lot of advice.',
    where: 'vc_firm',
    feedsEnding: true,
    options: [
      {
        key: 'big',
        label: 'Take the big cheque (20%)',
        detail: 'Runway +3, reputation +6, friends -5',
        stats: { runway: 3, reputation: 6, friends: -5 },
        flags: { investor: 'big', dilution: 'heavy' },
        companyCash: 250000,
        reaction: '{friend}: Twenty percent. I counted it twice. That is a lot of us to give away.',
      },
      {
        key: 'small',
        label: 'Take the small cheque (8%)',
        detail: 'Runway +1.5, reputation +2, friends +4',
        stats: { runway: 1.5, reputation: 2, friends: 4 },
        flags: { investor: 'small', dilution: 'light' },
        companyCash: 120000,
        reaction: '{friend}: Less money, more of us. I like this version of the story.',
      },
    ],
  },
  {
    id: 'cofounder_equity',
    chapter: 4,
    title: 'What are your friends worth?',
    setup: 'The lawyer asks for equity numbers. Your friends have worked for free since the airport.',
    where: 'office',
    feedsEnding: true,
    options: [
      {
        key: 'equal',
        label: 'Split it evenly',
        detail: 'Friends +15, reputation +3',
        stats: { friends: 15, reputation: 3 },
        flags: { equity: 'equal' },
        reaction: '{friend}: Even. You did not have to do that. I will not forget it.',
      },
      {
        key: 'keep',
        label: 'Keep most of it: you are the founder',
        detail: 'Friends -18, reputation -2',
        stats: { friends: -18, reputation: -2 },
        flags: { equity: 'uneven' },
        reaction: '{friend}: Right. You are the founder. I am the guy who carried the bags.',
      },
    ],
  },
  {
    id: 'sales_style',
    chapter: 5,
    title: 'How you sell',
    setup: 'A big prospect asks for numbers you do not have yet. The room is quiet.',
    where: 'office',
    options: [
      {
        key: 'truth',
        label: 'Show the real numbers',
        detail: 'Reputation +8, quality +2',
        stats: { reputation: 8, quality: 2 },
        flags: { honest_sales: true },
        reaction: '{friend}: Honest in the room. That is rarer than a good demo.',
      },
      {
        key: 'stretch',
        label: 'Stretch the numbers a little',
        detail: 'Reputation +4 now, risk later; friends -8',
        stats: { reputation: 4, friends: -8 },
        flags: { honest_sales: false, stretched: true },
        reaction: '{friend}: That number was not true. I was in the room. I saw their faces.',
      },
    ],
  },
  {
    id: 'office_choice',
    chapter: 5,
    title: 'Where the team sits',
    setup: 'You can afford one nice office in the Financial District, or two cheap rooms in the Mission.',
    where: 'office',
    options: [
      {
        key: 'fidi',
        label: 'The glass tower office',
        detail: 'Reputation +8, runway -0.8',
        stats: { reputation: 8, runway: -0.8 },
        flags: { office_style: 'fidi' },
        reaction: '{friend}: Investors will love the view. My bus ride got longer.',
      },
      {
        key: 'mission',
        label: 'Cheap rooms, short walk home',
        detail: 'Runway +0.6, friends +6, reputation -2',
        stats: { runway: 0.6, friends: 6, reputation: -2 },
        flags: { office_style: 'mission' },
        reaction: '{friend}: Ten minutes from the flat and the burritos. This is a real company now.',
      },
    ],
  },
  {
    id: 'key_hire',
    chapter: 5,
    title: 'The person who could change it',
    setup: 'A senior engineer from a big company will join, but she wants a title and 2% of the company.',
    where: 'coworking',
    options: [
      {
        key: 'hire',
        label: 'Hire her: title and 2%',
        detail: 'Team +1, quality +12, runway -0.6',
        stats: { team: 1, quality: 12, runway: -0.6 },
        flags: { key_hire: true },
        reaction: '{friend}: She is better than all of us. That is the point of hiring.',
      },
      {
        key: 'pass',
        label: 'Pass: too expensive',
        detail: 'Friends +3, quality -3',
        stats: { friends: 3, quality: -3 },
        flags: { key_hire: false },
        reaction: '{friend}: We will do it ourselves then. Like always.',
      },
    ],
  },
  {
    id: 'burnout_warning',
    chapter: 5,
    title: 'Three weeks without a day off',
    setup: 'Yedhu falls asleep at the desk. Sumedh has stopped joking. The release is not done.',
    where: 'office',
    feedsEnding: true,
    options: [
      {
        key: 'rest',
        label: 'Stop for a week. Everyone rests.',
        detail: 'Friends +10, quality +4, runway -0.4',
        stats: { friends: 10, quality: 4, runway: -0.4 },
        flags: { rested: true },
        reaction: '{friend}: I slept nine hours. I had forgotten what that was like. Thank you.',
      },
      {
        key: 'push',
        label: 'Push through the release',
        detail: 'Quality +10, friends -14, energy falls',
        stats: { quality: 10, friends: -14 },
        flags: { pushed: true, burnout_risk: true },
        reaction: '{friend}: Fine. But do not ask me why I am quiet.',
      },
    ],
  },
  {
    id: 'press_story',
    chapter: 7,
    title: 'The reporter calls',
    setup: 'A tech reporter wants a story. She can write you as the young geniuses, or as the kids who lied.',
    where: 'cafe',
    options: [
      {
        key: 'profile',
        label: 'Give her the big profile',
        detail: 'Reputation +10, friends -6',
        stats: { reputation: 10, friends: -6 },
        flags: { press: 'profile' },
        reaction: '{friend}: That photo of me is from the airport. At least ask first.',
      },
      {
        key: 'honest',
        label: 'Tell her the boring true version',
        detail: 'Reputation +4, friends +5',
        stats: { reputation: 4, friends: 5 },
        flags: { press: 'honest' },
        reaction: '{friend}: “Three kids, one idea, still here.” I would read that.',
      },
    ],
  },
  {
    id: 'rival_offer',
    chapter: 6,
    title: 'A rival wants to merge',
    setup: 'A bigger company offers to merge. You would run “the innovation lab”. Your friends would report to their managers.',
    where: 'coworking',
    feedsEnding: true,
    options: [
      {
        key: 'merge',
        label: 'Merge with them',
        detail: 'Runway +4, reputation +6, friends -10',
        stats: { runway: 4, reputation: 6, friends: -10 },
        flags: { merged: true },
        companyCash: 400000,
        reaction: '{friend}: An innovation lab. That is where companies put people they do not want to fire.',
      },
      {
        key: 'stay',
        label: 'Stay independent',
        detail: 'Friends +8, reputation +2, runway -0.5',
        stats: { friends: 8, reputation: 2, runway: -0.5 },
        flags: { merged: false },
        reaction: '{friend}: Good. I did not want a badge with someone else name on it.',
      },
    ],
  },
  {
    id: 'layoffs',
    chapter: 6,
    title: 'The hard meeting',
    setup: 'Money is tight. You can cut the team by a third, or cut every salary, yours included.',
    where: 'office',
    feedsEnding: true,
    options: [
      {
        key: 'layoff',
        label: 'Let a third of the team go',
        detail: 'Runway +1.2, reputation -6, friends -10',
        stats: { runway: 1.2, reputation: -6, friends: -10, team: -3 },
        flags: { layoffs: true },
        reaction: '{friend}: I had to watch them pack. You did not even come out of your office.',
      },
      {
        key: 'cut_all',
        label: 'Cut every salary, including yours',
        detail: 'Runway +0.7, friends +9, reputation +2',
        stats: { runway: 0.7, friends: 9, reputation: 2 },
        flags: { layoffs: false },
        reaction: '{friend}: You took the same cut. That is the only reason I am still here.',
      },
    ],
  },
  {
    id: 'buyout',
    chapter: 6,
    title: 'The offer to buy you',
    setup: 'A big company offers $40M. It is more money than your family will ever see. Your friends would get enough to stop worrying.',
    where: 'vc_firm',
    feedsEnding: true,
    options: [
      {
        key: 'sell',
        label: 'Sell the company',
        detail: 'Cash out; friends may leave',
        flags: { sold: true, ipo: false },
        stats: { runway: 12, reputation: 4 },
        reaction: '{friend}: You sold. I signed the paper. I am not sure what I am now.',
        locks: ['ipo'],
      },
      {
        key: 'refuse',
        label: 'Refuse: we finish this',
        detail: 'Friends +6, runway -0.4',
        stats: { friends: 6, runway: -0.4 },
        flags: { sold: false, refused_buyout: true },
        reaction: '{friend}: They offered forty million and you said no. I need to sit down.',
        locks: ['sold'],
      },
    ],
  },
  {
    id: 'small_path',
    chapter: 6,
    title: 'Small on purpose',
    setup: 'A friend asks the quiet question: why not stay small, profitable and free?',
    where: 'cafe',
    feedsEnding: true,
    options: [
      {
        key: 'small',
        label: 'Choose small and honest',
        detail: 'Runway +2, friends +10, reputation +4; ends the big path',
        stats: { runway: 2, friends: 10, reputation: 4 },
        flags: { small: true, ipo: false },
        reaction: '{friend}: A company that pays us and does not eat us. I would like that.',
        locks: ['ipo', 'sold'],
      },
      {
        key: 'big',
        label: 'Keep going for the big thing',
        detail: 'Reputation +5, runway -0.4',
        stats: { reputation: 5, runway: -0.4 },
        flags: { small: false },
        reaction: '{friend}: Big it is. I am in, all the way.',
      },
    ],
  },
  {
    id: 'ipo_terms',
    chapter: 7,
    title: 'The price of the bell',
    setup: 'The bankers want a bigger raise and a bigger price. The team wants to stay small enough to know each other.',
    where: 'vc_firm',
    feedsEnding: true,
    options: [
      {
        key: 'big',
        label: 'Take the biggest raise',
        detail: 'Reputation +10, friends -8',
        stats: { reputation: 10, friends: -8 },
        flags: { ipo: true, ipo_size: 'big' },
        reaction: '{friend}: A hundred people I do not know, and a stage I have to stand on. Okay.',
        locks: ['small'],
      },
      {
        key: 'team',
        label: 'Keep the team you have',
        detail: 'Friends +8, reputation +3',
        stats: { friends: 8, reputation: 3 },
        flags: { ipo: true, ipo_size: 'team' },
        reaction: '{friend}: Same three of us on the podium. That is the photo I want.',
        locks: ['small'],
      },
    ],
  },
  {
    id: 'friends_last_word',
    chapter: 7,
    title: 'Before the bell',
    setup: 'The night before the listing, your friends ask for one promise.',
    where: 'office',
    feedsEnding: true,
    options: [
      {
        key: 'stay',
        label: 'Promise they stay and run it with you',
        detail: 'Friends +12',
        stats: { friends: 12 },
        flags: { friends_stay: true },
        reaction: '{friend}: Then we finish it together. Like the airport, but with better shoes.',
      },
      {
        key: 'alone',
        label: 'Say you will run it alone from here',
        detail: 'Friends -20',
        stats: { friends: -20 },
        flags: { friends_stay: false },
        reaction: '{friend}: Alone. Okay. We will watch from the crowd, I guess.',
      },
    ],
  },
]

export const decisionById = (id: string) => DECISIONS.find((d) => d.id === id)

export const decided = (flags: Flags, id: string) => flags[`decided_${id}`] === true

/** A choice is open when its chapter has come and the player has not made it yet. */
export function decisionOpen(d: DecisionPoint, chapter: number, flags: Flags): boolean {
  if (d.chapter > chapter) return false
  if (decided(flags, d.id)) return false
  for (const o of d.options) if (o.key === flags[`choice_${d.id}`]) return false
  return true
}

/** Every choice still open in this chapter or an earlier one, in order. */
export function openDecisions(chapter: number, flags: Flags): DecisionPoint[] {
  return DECISIONS.filter((d) => decisionOpen(d, chapter, flags))
}

export interface ChoiceResult {
  ok: boolean
  msg?: string
  flags: Flags
  stats: StoryStats
  cash: number
  companyCash: number
  reaction: string
  feedEnding: boolean
}

/**
 * Applies a choice. The server adds the money and saves. A locked path sets its flag false and
 * records why, so later scenes can tell the player what closed.
 */
export function choose(d: DecisionPoint, key: string, flags: Flags, stats: StoryStats): ChoiceResult {
  const option = d.options.find((o) => o.key === key)
  if (!option) return { ok: false, msg: 'That is not one of the options.', flags, stats, cash: 0, companyCash: 0, reaction: '', feedEnding: false }
  const next: Flags = { ...flags, ...(option.flags ?? {}), [`decided_${d.id}`]: true, [`choice_${d.id}`]: option.key }
  for (const lock of option.locks ?? []) {
    next[lock] = false
    next[`locked_${lock}`] = d.id
  }
  next.lastChoice = d.title
  next.lastChoiceLine = option.label
  return {
    ok: true,
    flags: next,
    stats: applyStats(stats, option.stats ?? {}),
    cash: option.cash ?? 0,
    companyCash: option.companyCash ?? 0,
    reaction: option.reaction ?? '',
    feedEnding: !!d.feedsEnding,
  }
}

// ---------------------------------------------------------------- boss fights

export interface BossReply {
  label: string
  /** A stat high enough, or a flag already set, makes this reply land. */
  stat?: [keyof StoryStats, number]
  flag?: string
  /** Good line when the reply lands; bad line when it does not. */
  good: string
  bad: string
  /** A friend who can step in for this reply. */
  friend?: string
}

export interface BossMove {
  boss: string
  replies: BossReply[]
}

export interface BossOutcome {
  line: string
  flags?: Flags
  stats?: Partial<StoryStats>
  friend?: string
}

export interface BossFight {
  id: string
  chapter: number
  name: string
  /** What the fight is really about, shown under the name. */
  stake: string
  intro: string
  /** One short line the boss opens with, shown on the battle intro banner. */
  taunt: string
  moves: BossMove[]
  win: BossOutcome
  lose: BossOutcome
  draw: BossOutcome
}

export interface BossState {
  id: string
  /** 5 down to 0: the boss's grip on the company. */
  bossHp: number
  /** 5 down to 0: your company, your people, your name. */
  stake: number
  turn: number
  friendUsed: boolean
  log: string[]
  over: 'win' | 'lose' | 'draw' | null
}

export const BOSS_HP = 4
export const BOSS_TURNS = 8

export const BOSSES: BossFight[] = [
  {
    id: 'demo_day',
    chapter: 3,
    name: 'Demo Day',
    stake: 'The room decides if you exist',
    intro: 'Why Combinator demo day. Five hundred investors, one stage, four minutes. Your friends are in the front row with your laptop bag.',
    taunt: '“Four minutes, five hundred investors. Go.”',
    moves: [
      {
        boss: 'The timer starts. The projector does not.',
        replies: [
          { label: 'Talk without slides: tell the room the problem', stat: ['reputation', 45], good: 'You speak for ninety seconds with no slides. The room leans in.', bad: 'You freeze at the blank screen. Awkward laughter.', friend: '{friend} holds up the laptop and mouths the first line. You take it.' },
          { label: 'Restart the machine, calm and slow', stat: ['quality', 20], good: 'You fix it in eight seconds. Nobody will remember the pause.', bad: 'You stab at the keyboard. Four minutes become two.' },
        ],
      },
      {
        boss: 'An investor asks: “What stops Gargle from doing this?”',
        replies: [
          { label: 'Show the customers who already pay', stat: ['quality', 35], good: 'Three names, three invoices. The room writes them down.', bad: 'You say “our culture”. The investor closes the laptop.' },
          { label: 'Be honest: nothing yet, but we are faster', flag: 'honest_sales', good: 'The honesty lands. A partner nods at the back.', bad: 'It sounds like an excuse, and everyone hears it.' },
        ],
      },
      {
        boss: 'Your cofounder freezes on the numbers question.',
        replies: [
          { label: 'Step in and take the question yourself', stat: ['friends', 60], good: 'You cover for them without a pause. They breathe again.', bad: 'You talk over them. The front row sees it.', friend: '{friend} answers quietly and correctly. You let them finish.' },
          { label: 'Give them a second, then help', stat: ['team', 2], good: 'A small pause, then a clean answer from both of you.', bad: 'The pause is too long. The timer runs out.' },
        ],
      },
    ],
    win: { line: 'Demo day ends with a line of investors at your table. The three of you take one photo outside and say nothing.', flags: { demo_day: 'win' }, stats: { reputation: 8, runway: 1, friends: 3 } },
    lose: { line: 'The room claps politely. Nobody comes to the table. You walk to the bus stop with the banner under your arm.', flags: { demo_day: 'lose', burned: false }, stats: { reputation: -8, runway: -0.5, friends: -4 } },
    draw: { line: 'One investor takes your card and says “keep me posted”. You are not sure if that is good.', flags: { demo_day: 'draw' }, stats: { reputation: 1 } },
  },
  {
    id: 'mnc_poach',
    chapter: 4,
    name: 'Sellforce Comes Calling',
    stake: 'Your cofounder, or the whole company',
    intro: 'A Sellforce VP books the room upstairs. There is fruit. There is a contract. They want to buy the company, or take your best friend to run their new lab.',
    taunt: '“We will pay $6M. Or we take your best friend.”',
    moves: [
      {
        boss: '“We will pay $6M for the company, today.”',
        replies: [
          { label: 'Point at the growth chart', stat: ['quality', 40], good: 'You show the graph going up. They stop smiling and start calculating.', bad: 'They have a bigger chart. Yours looks like a drawing.' },
          { label: 'Ask what happens to your friends', stat: ['friends', 65], good: 'The room goes quiet. That question is worth more than the offer.', bad: 'They say “integration” and nobody in the room believes them.' },
        ],
      },
      {
        boss: '“Your cofounder would do very well here. Alone.”',
        replies: [
          { label: 'Let your friend answer for themselves', stat: ['friends', 55], good: 'They say no, in their own words. It means more than anything you could say.', bad: 'They hesitate. The VP writes something down.', friend: '{friend} says: “I came with him from the airport.” That ends it.' },
          { label: 'Counter with a better role and real equity', stat: ['reputation', 55], good: 'You offer something real. The VP has to work for it now.', bad: 'You offer a title. The VP laughs, gently.' },
        ],
      },
      {
        boss: 'The deadline: “Sign by five, or the offer is gone.”',
        replies: [
          { label: 'Call their bluff and keep building', stat: ['runway', 2], good: 'Five comes and goes. At six, they call back with a smaller ask.', bad: 'You needed that money more than you said.' },
          { label: 'Negotiate a partnership instead of a sale', stat: ['reputation', 50], good: 'You leave with a pilot contract and your name still on the door.', bad: 'They wanted a purchase, not a partner. The fruit goes in the bin.' },
        ],
      },
    ],
    win: { line: 'Sellforce leaves with a pilot contract, not your cofounder. The team eats the fruit upstairs because it was paid for.', flags: { mnc: 'win', poach: false }, stats: { reputation: 6, runway: 1.5, friends: 6 } },
    lose: { line: 'Your cofounder takes the card. They are not gone yet, but the desk is empty on Monday.', flags: { mnc: 'lose', poach: true }, stats: { friends: -18, reputation: -3 } },
    draw: { line: 'Nobody signs anything. The offer sits in an inbox, and so does the question.', flags: { mnc: 'draw' }, stats: { friends: -2 } },
  },
  {
    id: 'patent_suit',
    chapter: 6,
    name: 'The Patent Letter',
    stake: 'The company can be shut down',
    intro: 'A shell company with one patent and no product sends a letter: $8M, or court. Your friends read it twice.',
    taunt: '“$8M, or court. Your choice.”',
    moves: [
      {
        boss: '“We own the idea of a list that updates.”',
        replies: [
          { label: 'Read the patent and find the gap', stat: ['quality', 45], good: 'Claim 4 is about pagers. Your lawyer is delighted.', bad: 'The patent is broader than you hoped. You rub your eyes.' },
          { label: 'Ask your friends to search the old code', stat: ['team', 3], good: 'They find your first commit: a year before the patent. Exhibit A.', bad: 'The commit log is gone. The laptop died last winter.', friend: '{friend} finds the timestamped screenshots from the demo day post.' },
        ],
      },
      {
        boss: '“$8M settles it. Cheaper than a trial.”',
        replies: [
          { label: 'Counter at $300K', stat: ['runway', 2], good: 'They take $450K. It stings, but the company lives.', bad: 'They want the company, not the cash. The offer grows teeth.' },
          { label: 'Refuse to pay and go public with the letter', stat: ['reputation', 60], good: 'A reporter picks it up. The shell company goes quiet.', bad: 'The press calls you “the kids who got sued”. Not a good headline.' },
        ],
      },
      {
        boss: '“Your investor is asking about the case. They might walk.”',
        replies: [
          { label: 'Tell the investor the whole truth', flag: 'honest_sales', good: 'Your investor stays. They have seen this before.', bad: 'They ask for a side letter. Then another one.' },
          { label: 'Show them the evidence file', stat: ['quality', 40], good: 'The file is thick and clean. The investor exhales.', bad: 'The file is thin. The investor checks their watch.' },
        ],
      },
    ],
    win: { line: 'The case is dismissed with prejudice. Your friends make a small, terrible cake to celebrate.', flags: { patent: 'win', lawsuit: false }, stats: { reputation: 6, runway: -0.5, friends: 5 } },
    lose: { line: 'You settle and shut the product down for a month. The money is gone and so is the momentum.', flags: { patent: 'lose', burned: true }, stats: { runway: -2, reputation: -12, quality: -10 } },
    draw: { line: 'A settlement you can survive, for a product you no longer love. The letter goes in a drawer.', flags: { patent: 'draw' }, stats: { runway: -1, quality: -4 } },
  },
  {
    id: 'crunch',
    chapter: 5,
    name: 'The Money Runs Out',
    stake: 'Payroll on Friday',
    intro: 'The bank balance is a number you check twice. Payroll is Friday. Two engineers have already updated their profiles.',
    taunt: '“Payroll is Friday. Good luck.”',
    moves: [
      {
        boss: 'The lead engineer puts a resignation letter on the table.',
        replies: [
          { label: 'Ask what is actually wrong', stat: ['friends', 60], good: 'It is not the money. It is the weekends. You fix the weekends.', bad: 'You offer a bonus. They wanted a life, not a bonus.', friend: '{friend} talks to them for an hour. They stay for one more month.' },
          { label: 'Match their new offer', stat: ['runway', 2], good: 'You match it. They stay, and they know you moved mountains.', bad: 'You cannot match it. They take the other job on Friday.' },
        ],
      },
      {
        boss: 'A customer offers to prepay a year, at a 40% discount.',
        replies: [
          { label: 'Take the prepay', stat: ['reputation', 40], good: 'Cash in the bank beats a perfect price sheet.', bad: 'The discount sets the price for every other customer.' },
          { label: 'Hold the price and sell harder', stat: ['quality', 35], good: 'Two new customers at full price. Your friends cheer.', bad: 'The pipeline is dry. Friday comes fast.' },
        ],
      },
      {
        boss: 'The investor calls: “I can bridge you, at a price.”',
        replies: [
          { label: 'Take the bridge and the terms', stat: ['runway', -1], good: 'You survive the quarter. It costs you, but you survive.', bad: 'The terms include a board seat and your best hire. You sign anyway.' },
          { label: 'Cut your own salary to zero first', stat: ['friends', 55], good: 'You go first. The team follows. Nobody quits this week.', bad: 'They see it as a stunt. Two of them leave.', friend: '{friend} puts their savings in the company account without asking.' },
        ],
      },
    ],
    win: { line: 'Payroll clears on Friday. Nobody says much. Your friends order pizza and put it on the company card, just because they can.', flags: { crunch: 'win' }, stats: { runway: 2, friends: 8, reputation: 3 } },
    lose: { line: 'Friday comes. Three people are gone by noon, and the office is very quiet.', flags: { crunch: 'lose', burned: true }, stats: { team: -2, friends: -12, runway: -1, reputation: -8 } },
    draw: { line: 'You make payroll by a day. The month after is a question nobody asks out loud.', flags: { crunch: 'draw' }, stats: { runway: 0.5, friends: -2 } },
  },
  {
    id: 'bank',
    chapter: 7,
    name: 'The Bank',
    stake: 'The price of the bell',
    intro: 'The bankers behind the listing call you into a marble room. There is cold coffee and a term sheet with a lot of zeroes. They want a bigger raise, a bigger price, and a piece of everything you have not promised yet.',
    taunt: '“Sign here, and the bell is yours.”',
    moves: [
      {
        boss: 'The banker taps the term sheet: “The raise is too small. Double it, or we walk.”',
        replies: [
          { label: 'Walk them through the real numbers', stat: ['quality', 50], good: 'You show the growth and the margins. They stop tapping and start writing.', bad: 'The numbers do not hold up under the marble lights. They exchange a look.' },
          { label: 'Hold your price and your pace', stat: ['reputation', 60], good: 'You say the company is worth what it is worth. The room believes you.', bad: 'They have heard that line from every founder in the city.' },
        ],
      },
      {
        boss: '“A lock-up. None of the founders sell for a year. And your friends sign too.”',
        replies: [
          { label: 'Ask your friends what they think first', stat: ['friends', 60], good: 'The bankers see three people who trust each other. They relax the clause.', bad: 'Your friends read the fine print after you already agreed. It sits badly.', friend: '{friend} reads the clause out loud. The bankers quietly cross out a line.' },
          { label: 'Counter with a shorter lock-up', stat: ['runway', 2], good: 'Six months instead of twelve. They take it, and the room moves on.', bad: 'The bankers want a year, and they have the paperwork.' },
        ],
      },
      {
        boss: '“One last thing. A board seat for the bank.”',
        replies: [
          { label: 'Offer an observer seat instead', stat: ['reputation', 55], good: 'An observer sits in, listens, and does not vote. They agree.', bad: 'The bank wants a vote, not a listener. The room turns cold.' },
          { label: 'Refuse and remind them who built it', stat: ['quality', 45], good: 'You remind them the bell does not ring without your product. They drop it.', bad: 'Your voice cracks. The bankers smile like they won already.', friend: '{friend} slides the product numbers across the table. The board seat vanishes.' },
        ],
      },
    ],
    win: { line: 'You leave the marble room with the bell still in reach and your name still on the door. The bankers wait for you at the exchange.', flags: { bank: 'win' }, stats: { reputation: 6, runway: 1, friends: 2 } },
    lose: { line: 'You sign the sheet as it is. The listing is alive, but the bankers own the room. The coffee in the lobby tastes like theirs.', flags: { bank: 'lose' }, stats: { reputation: -6, runway: -1, friends: -2 } },
    draw: { line: 'Nobody moves. The term sheet sits on the table, half signed, while both sides wait for the other to blink.', flags: { bank: 'draw' }, stats: { reputation: 1 } },
  },
]

export const bossById = (id: string) => BOSSES.find((b) => b.id === id)

export function startBoss(fight: BossFight): BossState {
  return { id: fight.id, bossHp: BOSS_HP, stake: BOSS_HP, turn: 0, friendUsed: false, log: [fight.intro], over: null }
}

export const currentMove = (fight: BossFight, state: BossState): BossMove => fight.moves[state.turn % fight.moves.length]!

export function replyLands(reply: BossReply, stats: StoryStats, flags: Flags): boolean {
  if (reply.stat && stats[reply.stat[0]] < reply.stat[1]) return false
  if (reply.flag && !flags[reply.flag]) return false
  return true
}

export interface BossStep {
  state: BossState
  line: string
  good: boolean
  outcome?: BossOutcome
}

/** One reply. A reply that needs a stat or flag lands; otherwise it costs one point. */
export function answerBoss(fight: BossFight, state: BossState, replyIndex: number, stats: StoryStats, flags: Flags): BossStep {
  if (state.over) return { state, line: 'This fight is over.', good: false }
  const move = currentMove(fight, state)
  const reply = move.replies[replyIndex] ?? move.replies[0]!
  const good = replyLands(reply, stats, flags)
  const next: BossState = {
    ...state,
    bossHp: good ? state.bossHp - 1 : state.bossHp,
    stake: good ? state.stake : state.stake - 1,
    turn: state.turn + 1,
    log: [...state.log, reply.label, good ? reply.good : reply.bad],
  }
  const outcome = next.bossHp <= 0 ? fight.win : next.stake <= 0 ? fight.lose : next.turn >= BOSS_TURNS ? fight.draw : undefined
  if (outcome) {
    next.over = next.bossHp <= 0 ? 'win' : next.stake <= 0 ? 'lose' : 'draw'
    next.log.push(outcome.line)
  }
  return { state: next, line: good ? reply.good : reply.bad, good, outcome }
}

/** A friend steps in: one point back for you, one off the boss. Once per fight. */
export function friendAssist(fight: BossFight, state: BossState, name: string): BossStep {
  if (state.over || state.friendUsed) return { state, line: 'Nobody can step in again.', good: false }
  const next: BossState = {
    ...state,
    bossHp: Math.max(0, state.bossHp - 1),
    stake: Math.min(BOSS_HP, state.stake + 1),
    friendUsed: true,
    turn: state.turn + 1,
    log: [...state.log, `${name} steps in.`, `${name} says the thing you could not say. The room turns.`],
  }
  const outcome = next.bossHp <= 0 ? fight.win : next.turn >= BOSS_TURNS ? fight.draw : undefined
  if (outcome) {
    next.over = next.bossHp <= 0 ? 'win' : 'draw'
    next.log.push(outcome.line)
  }
  return { state: next, line: `${name} steps in and takes one for the company.`, good: true, outcome }
}

/** Careful player tip, so a bad run is never a dead end. */
export const bossHint = (stats: StoryStats): string => {
  if (stats.friends < 40) return 'Your friends are angry. One is still willing to step in.'
  if (stats.reputation < 40) return 'Reputation is low. A good product story still lands.'
  return 'Your friends are behind you. Use them once.'
}

// ---------------------------------------------------------------- endings

export interface Ending {
  id: 'good' | 'rich' | 'burnt' | 'quiet'
  title: string
  kicker: string
  lines: string[]
  /** The one line on the ending card that says what decided it. */
  decidedBy: string
}

export const ENDINGS: Ending[] = [
  {
    id: 'good',
    title: 'Founder Mode',
    kicker: 'The good one',
    lines: [
      'The bell rings and the three of you are on the podium. Nobody is missing.',
      'The first trade prints. Your mother calls. Yedhu is crying and pretending it is the lights.',
      'You built a real company, and you still know the names of everyone who built it with you.',
    ],
    decidedBy: 'You took the company public with your friends still with you.',
  },
  {
    id: 'rich',
    title: 'The Exit',
    kicker: 'The rich one',
    lines: [
      'The wire clears on a Tuesday. The number is very large and very quiet.',
      'Your friends sign, shake hands, and leave one by one. The group chat goes still by spring.',
      'You are rich. You walk around the old neighbourhood and nobody recognises you, which is new.',
    ],
    decidedBy: 'You sold the company for the big number, and the friends did not stay.',
  },
  {
    id: 'burnt',
    title: 'Burn Out',
    kicker: 'The burnt one',
    lines: [
      'The servers go dark on a Friday. The lease ends at the end of the month.',
      'One friend moves home. One stops answering. You keep the laptop and the mug.',
      'You learned everything the hard way, and the city keeps moving without you.',
    ],
    decidedBy: 'The company died: no money, a lost fight, or the friends splitting.',
  },
  {
    id: 'quiet',
    title: 'Small And Honest',
    kicker: 'The quiet one',
    lines: [
      'No bell. No podium. A small office over a bakery, six people, rent paid.',
      'Your friends come in on Mondays. You still build the thing you wanted to build.',
      'It is not a unicorn. It is yours, and it is enough.',
    ],
    decidedBy: 'You refused the big path and kept the company small and honest.',
  },
]

export const endingById = (id: string) => ENDINGS.find((e) => e.id === id)

/**
 * The ending comes from the whole run, not one last click. Burnt beats everything: a dead
 * company has no ending to celebrate. Then the sell flag, then the listing, then the quiet life.
 */
export function endingFor(flags: Flags, stats: StoryStats): Ending {
  if (flags.burned === true || stats.runway <= 0 || stats.reputation <= 5) return ENDINGS[2]!
  if (flags.sold === true) return ENDINGS[1]!
  if (flags.small === true) return ENDINGS[3]!
  if (flags.ipo === true) {
    if (flags.friends_stay === false || stats.friends < 35) return ENDINGS[1]!
    return ENDINGS[0]!
  }
  return ENDINGS[3]!
}

/** A short line from a friend, with {friend} replaced by the name the caller picks. */
export function fillFriend(template: string, name: string, player: string): string {
  return template.replaceAll('{friend}', name).replaceAll('{player}', player)
}
