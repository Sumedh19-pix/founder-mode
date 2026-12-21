// The storyline: from landing at SFO with a suitcase and an idea to ringing the bell at the
// IPO. Each chapter has 6 or 7 small missions in a row: one finishes, the next appears. The HUD
// shows only the current mission, and a mission that holds a story choice opens that choice
// only when the player is at the right place.

import type { Company, Player } from '../../shared/model'
import { ipoGaps, valuationOf } from './sim'
import { decisionById } from './storymode'

export interface Target {
  /** Go to a building of this kind (nearest), a specific building, or a map. */
  kind?: string
  tag?: string
  building?: string
  map?: string
  /** Use something here (the phone app that does it, if any). */
  app?: string
}

export interface Step {
  /** Stable short id, used by tests and for old-save migration. */
  id: string
  title: string
  text: string
  hint: string
  done(p: Player, c: Company | null): boolean
  target?(p: Player, c: Company | null): Target | null
  /** A story decision that opens at this mission, at its place, with E. */
  decision?: string
  /** A boss fight that is faced from this mission. */
  boss?: string
  reward?: { xp?: number; cash?: number }
}

const incorporated = (c: Company | null) => !!c?.log.some((l) => l.text.includes('incorporated'))

/** A story chapter: a title card, a subtitle, and the missions it covers. */
export interface Chapter {
  n: number
  title: string
  subtitle: string
  from: number
  to: number
  /** A short scene setter, shown on the chapter card under the subtitle. */
  setup: string
  /** The boss fight that opens in this chapter, if any (see storymode.ts). */
  boss?: string
}

const leftAirport = (p: Player) => p.pos.map !== 'sfo' && !p.pos.map.startsWith('station:sfo')

/** The two or three friends the player walks with: everyone except the founder they play. */
export const companions = (p: Player) => (p.founder ? ['sumedh', 'yedhu', 'atharv'].filter((id) => id !== p.founder) : [])

/** True when this character travels alone (a custom character, or no founder). */
export const isSolo = (p: Player) => !p.founder

const decided = (id: string) => (p: Player) => !!p.story.flags[`decided_${id}`]

/** Where a decision's place kind sits, for the mission arrow and the side map. */
export function decisionTarget(where?: string): Target | null {
  if (!where) return null
  if (where === 'sfo') return { map: 'sfo', kind: 'bart' }
  if (where === 'city_hall') return { building: 'city_hall' }
  if (where === 'office') return { kind: 'office' }
  return { kind: where }
}

/** A mission that holds one story choice. The choice opens at its place, with E. */
function choiceStep(id: string): Step {
  const d = decisionById(id)!
  const at = d.where ? d.where.replace('_', ' ') : 'where you are'
  return {
    id: `choice_${id}`,
    title: d.title,
    text: d.setup,
    hint: d.where === 'sfo' ? `You are at SFO now. Find the spot: ${d.title}.` : `Go to a ${at}. The choice opens there (look for the prompt, then press E).`,
    done: decided(id),
    decision: id,
    target: (p) => (d.where === 'sfo' && p.pos.map === 'sfo' ? null : decisionTarget(d.where)),
  }
}

const BART_STEP: Step = {
  id: 'leave_airport',
  title: 'Get out of the airport',
  text: 'The city is at the end of the BART line. You have no money and no plan. That is the plan.',
  hint: 'Walk to the BART door at the back of the terminal and pick a station. Powell St is downtown.',
  done: (p) => leftAirport(p),
  target: () => ({ map: 'sfo', kind: 'bart' }),
}

export const STORY: Step[] = [
  // ---------------------------------------------------------------- chapter 1: Touchdown (7)
  {
    id: 'bags',
    title: 'Pick up your bags',
    text: 'Three seventeen-year-olds, one carousel, and a lot of shouting. Get your bag before someone else does.',
    hint: 'Walk to the luggage carousel and press E.',
    done: (p) => !!p.story.flags.bags || leftAirport(p),
  },
  {
    id: 'say_hi',
    title: 'Say hi to the others',
    text: 'You landed together. Nobody has a plan yet, so start with a hello.',
    hint: 'Walk up to your friends and talk. They follow you, so they are always close. If you made your own character, you travel alone: this one is already done.',
    done: (p) => isSolo(p) || companions(p).every((id) => !!p.story.flags[`met_${id}`]) || leftAirport(p),
  },
  {
    id: 'coffee',
    title: 'Buy something cheap',
    text: 'First lesson of San Francisco: everything costs more than it should.',
    hint: 'The coffee counter is on the left of the terminal. Buy the drip.',
    done: (p) => !!p.story.flags.coffee || leftAirport(p),
  },
  choiceStep('airport_money'),
  {
    id: 'meet_rhea',
    title: 'Meet someone who matters',
    text: 'A woman by the departure board keeps looking at you. She has seen this before.',
    hint: 'Rhea is sitting near the departure board with a laptop. Say hi.',
    done: (p) => !!p.story.flags.met_rhea || leftAirport(p),
  },
  choiceStep('rhea_offer'),
  BART_STEP,

  // ---------------------------------------------------------------- chapter 2: A place to crash (7)
  choiceStep('housing_choice'),
  {
    id: 'find_home',
    title: 'Find a place to live',
    text: 'You need somewhere to sleep. Rent an apartment, or a cheap room in a hacker house.',
    hint: 'Open your phone (P) → Zillo to see what’s for rent, or walk into any apartment building and ride up to a unit marked "for rent".',
    done: (p) => !!p.home,
    target: () => ({ tag: 'lease_home', app: 'zillo' }),
  },
  {
    id: 'sleep_home',
    title: 'Sleep one night at home',
    text: 'A real bed, a real night. The city looks different after eight hours of sleep.',
    hint: 'Walk home, find the bed and press E. Sleep moves the clock seven or eight hours.',
    done: (p) => !!p.story.flags.slept_home,
    target: (p) => (p.home ? { map: p.home } : { map: 'sf' }),
  },
  {
    id: 'plan_company',
    title: 'Plan your startup over coffee',
    text: 'Every great company started in a coffee shop. Grab a table and write down your idea.',
    hint: 'Walk into a coffee shop, sit at a table (E), and choose "Plan my company". Be specific: who is it for and why will they pay?',
    done: (p) => !!p.companyId,
    target: () => ({ kind: 'cafe' }),
  },
  choiceStep('idea_focus'),
  {
    id: 'incorporate',
    title: 'Make it official',
    text: 'Investors can’t wire money to an idea. Incorporate your company.',
    hint: 'Visit City Hall or a startup law firm in the Financial District, or use the Stripr Atlas app on your phone ($500).',
    done: (_p, c) => incorporated(c),
    target: () => ({ building: 'city_hall', app: 'atlas' }),
    reward: { xp: 50 },
  },
  choiceStep('name_the_company'),

  // ---------------------------------------------------------------- chapter 3: Build it (6)
  choiceStep('first_hire_who'),
  {
    id: 'build_v1',
    title: 'Build the first version',
    text: 'Build your product. Each coding round is a short mini-game at the desk or cafe table.',
    hint: 'Sit at a desk or cafe table with your laptop and choose "Work on product". Finish the mini-game to add progress. Better laptops, coffee and a good spot make you faster.',
    done: (_p, c) => (c?.product.version ?? 0) >= 1,
    target: (p) => (p.home ? { map: p.home } : { kind: 'cafe' }),
  },
  choiceStep('launch_how'),
  {
    id: 'launch',
    title: 'Launch',
    text: 'Ship it. Post your launch on Product Hunted and Hacker Gnus.',
    hint: 'Phone → Launch. Write a launch post: what it does, who it’s for, why now. The crowd judges it.',
    done: (_p, c) => !!c?.product.launched,
    target: () => ({ app: 'launch' }),
  },
  {
    id: 'build_v2',
    title: 'Ship version 2',
    text: 'Version one is out. Make it better with a few more coding mini-games.',
    hint: 'Sit at a desk and choose "Work on product". Each short mini-game adds progress.',
    done: (_p, c) => (c?.product.version ?? 0) >= 2,
    target: (p) => (p.home ? { map: p.home } : { kind: 'cafe' }),
  },
  {
    id: 'face_demo_day',
    title: 'Face Demo Day',
    text: 'Five hundred investors, one stage, four minutes. Your friends are in the front row.',
    hint: 'Open the Story panel in the dock and press "Face it: Demo Day". Pick a reply each turn. A friend can step in once.',
    done: (p) => !!p.story.flags.boss_demo_day,
    boss: 'demo_day',
  },

  // ---------------------------------------------------------------- chapter 4: First customers (7)
  {
    id: 'first_customers',
    title: 'Get your first customers',
    text: 'Nobody uses it yet. Go find them.',
    hint: 'Consumer apps: talk to people in parks and cafes, run a campaign. Business software: walk into offices and knock on doors where your customers work. Your idea card says who to look for.',
    done: (_p, c) => !!c && (c.users >= 25 || c.customers >= 1),
    target: (_p, c) => (c && (c.thesis.customer === 'enterprise' || c.thesis.customer === 'smb' || c.thesis.customer === 'government') ? { kind: 'office' } : { kind: 'cafe' }),
  },
  choiceStep('first_customer_deal'),
  {
    id: 'raise_preseed',
    title: 'Raise a pre-seed',
    text: 'You need runway. Convince an angel or a fund to invest.',
    hint: 'Investors hang out in Jackson Square, FiDi coffee shops, fine dining, and at events. Ask people "Do you invest?" and pitch them your true numbers. Lying works until it doesn’t.',
    done: (_p, c) => (c?.raised ?? 0) > 0,
    target: () => ({ kind: 'vc_firm' }),
  },
  choiceStep('pre_seed_terms'),
  choiceStep('cofounder_equity'),
  {
    id: 'face_mnc_poach',
    title: 'Face Sellforce',
    text: 'A Sellforce VP wants to buy the company, or take your best friend to run their new lab.',
    hint: 'Open the Story panel in the dock and press "Face it: Sellforce Comes Calling".',
    done: (p) => !!p.story.flags.boss_mnc_poach,
    boss: 'mnc_poach',
  },
  {
    id: 'ship_v3',
    title: 'Ship version 3',
    text: 'The product has to get better after the money lands. Ship again.',
    hint: 'Sit at a desk and choose "Work on product" until version three is out.',
    done: (_p, c) => (c?.product.version ?? 0) >= 3,
    target: (p) => (p.home ? { map: p.home } : { kind: 'cafe' }),
  },

  // ---------------------------------------------------------------- chapter 5: Payroll (7)
  {
    id: 'hire_first',
    title: 'Hire your first employee',
    text: 'You can’t do it all yourself. Find someone great and make them an offer.',
    hint: 'Engineers hang out at coworking spaces, climbing gyms and hacker houses. Ask "Want to join us?" Give your team desks: an office suite or coworking membership.',
    done: (_p, c) => (c?.employees.length ?? 0) >= 1,
    target: () => ({ kind: 'coworking' }),
  },
  {
    id: 'get_office',
    title: 'Get an office',
    text: 'Your team needs desks. Lease an office suite.',
    hint: 'Office buildings in SoMa and FiDi have suites for rent: ride the elevator and look for "for rent". Or Phone → Zillo → Offices.',
    done: (_p, c) => !!c?.office,
    target: () => ({ tag: 'lease_office', app: 'zillo' }),
  },
  choiceStep('office_choice'),
  choiceStep('key_hire'),
  choiceStep('sales_style'),
  {
    id: 'mrr_10k',
    title: 'Reach $10K MRR',
    text: 'Real revenue changes everything. Get to $10,000 in monthly recurring revenue.',
    hint: 'Hire salespeople or marketers, run campaigns, ship better versions, close bigger customers.',
    done: (_p, c) => (c?.mrr ?? 0) >= 10_000,
  },
  {
    id: 'face_crunch',
    title: 'Face The Money Runs Out',
    text: 'Payroll is Friday. The bank balance is a number you check twice.',
    hint: 'Open the Story panel in the dock and press "Face it: The Money Runs Out".',
    done: (p) => !!p.story.flags.boss_crunch,
    boss: 'crunch',
  },

  // ---------------------------------------------------------------- chapter 6: Scale or sell (7)
  {
    id: 'raise_seed',
    title: 'Raise a seed round',
    text: 'Raise at least $1M in total.',
    hint: 'Partners at VC firms write bigger checks. Take one to dinner. Show momentum.',
    done: (_p, c) => (c?.raised ?? 0) >= 1_000_000,
    target: () => ({ kind: 'vc_firm' }),
  },
  choiceStep('burnout_warning'),
  choiceStep('rival_offer'),
  choiceStep('layoffs'),
  choiceStep('buyout'),
  choiceStep('small_path'),
  {
    id: 'series_a',
    title: 'Series A',
    text: 'Raise $5M+ in total and reach $100K MRR.',
    hint: 'Series A investors want a repeatable growth engine. Plan meetings help the team focus.',
    done: (_p, c) => (c?.raised ?? 0) >= 5_000_000 && (c?.mrr ?? 0) >= 100_000,
  },

  // ---------------------------------------------------------------- chapter 7: Ring the bell (7)
  {
    id: 'scale',
    title: 'Scale the company',
    text: 'Reach $1M in annual revenue and a team of 10.',
    hint: 'Bigger offices, better perks, higher morale. Watch out for rivals.',
    done: (_p, c) => !!c && c.mrr * 12 >= 1_000_000 && c.employees.length >= 10,
  },
  {
    id: 'unicorn',
    title: 'Become a unicorn',
    text: 'Reach a $1B valuation.',
    hint: 'Growth and hype drive valuation. Late-stage funds live on Sand Hill Road and in FiDi towers.',
    done: (_p, c) => !!c && valuationOf(c) >= 1_000_000_000,
  },
  choiceStep('press_story'),
  choiceStep('ipo_terms'),
  choiceStep('friends_last_word'),
  {
    id: 'ring_bell',
    title: 'Ring the bell',
    text: 'Take the company public.',
    hint: 'Meet the IPO requirements, then visit the Longterm Exchange in the Financial District.',
    done: (_p, c) => !!c?.ipo,
    target: () => ({ building: 'ltse' }),
  },
  {
    id: 'founder_forever',
    title: 'Founder mode, forever',
    text: 'You did it. The city is yours: keep growing, buy the penthouse, sue your rivals, start again.',
    hint: 'Finish the run from the Story panel to see your ending, or make a new character for another company.',
    done: () => false,
  },
]

const CHAPTER_LIST: Chapter[] = [
  { n: 1, title: 'Touchdown', subtitle: 'Three seventeen-year-olds, one arrivals hall, no plan.', from: 0, to: 6, setup: 'Grab your bag, say hi, buy a coffee, meet Rhea, and take the BART into the city.' },
  { n: 2, title: 'A place to crash', subtitle: 'San Francisco is expensive. Find a roof, then an idea.', from: 7, to: 13, setup: 'Find a room you can afford, plan the company in a cafe, and make it official.' },
  { n: 3, title: 'Build it', subtitle: 'Now the hard part starts.', from: 14, to: 19, setup: 'Build the first version with coding mini-games, launch it, and face Demo Day.', boss: 'demo_day' },
  { n: 4, title: 'First customers', subtitle: 'Somebody has to pay you.', from: 20, to: 26, setup: 'Find your first customers, take a cheque, and face Sellforce.', boss: 'mnc_poach' },
  { n: 5, title: 'Payroll', subtitle: 'Money is a clock that never stops.', from: 27, to: 33, setup: 'Hire, get an office, reach $10K a month, and keep the lights on.', boss: 'crunch' },
  { n: 6, title: 'Scale or sell', subtitle: 'Every company meets this year.', from: 34, to: 40, setup: 'Raise a seed, grow the team, and decide what you are willing to sell. The patent letter may arrive too.', boss: 'patent_suit' },
  { n: 7, title: 'Ring the bell', subtitle: 'The city is watching now.', from: 41, to: 47, setup: 'A billion-dollar valuation, then the listing. Decide what you are willing to trade for the bell.' },
]

export const CHAPTERS = CHAPTER_LIST

export function chapterOf(index: number): Chapter {
  return CHAPTER_LIST.find((c) => index >= c.from && index <= c.to) ?? CHAPTER_LIST[CHAPTER_LIST.length - 1]!
}

export function currentStep(p: Player, c: Company | null): { index: number; step: Step } {
  let i = Math.max(0, Math.min(p.story.step, STORY.length - 1))
  // Skip steps already satisfied (a cofounder who joined late, someone who rented early).
  while (i < STORY.length - 1 && STORY[i]!.done(p, c)) i++
  return { index: i, step: STORY[i]! }
}

/** The old 24-step list by index, in order, for migrating saves made before missions. */
const OLD_STEP_IDS = ['bags', 'say_hi', 'coffee', 'meet_rhea', 'leave_airport', 'find_home', 'sleep_home', 'plan_company', 'incorporate', 'build_v1', 'launch', 'first_customers', 'raise_preseed', 'hire_first', 'get_office', 'mrr_10k', 'raise_seed', 'series_a', 'ship_v3', 'scale', 'unicorn', 'ring_bell', 'founder_forever']
const MIGRATION = 'story_v'

/**
 * Old saves stored a step number in the 24-step list. Move it to the matching mission in
 * the new list, once. The id is saved in the flags so it never runs twice.
 */
export function migrateStoryStep(p: Player): boolean {
  if (p.story.flags[MIGRATION] === 2) return false
  const old = Math.max(0, Math.min(Math.floor(p.story.step), OLD_STEP_IDS.length - 1))
  const oldId = OLD_STEP_IDS[old]!
  const at = STORY.findIndex((s) => s.id === oldId)
  p.story.step = at >= 0 ? at : Math.max(0, Math.min(p.story.step, STORY.length - 1))
  p.story.flags[MIGRATION] = 2
  return true
}

export function ipoChecklist(c: Company): string[] {
  return ipoGaps(c)
}
