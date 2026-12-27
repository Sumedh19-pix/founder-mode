// The storyline: from landing at SFO with a suitcase and an idea to ringing the bell at the
// IPO. Each chapter has 6 or 7 small missions in a row: one finishes, the next appears. The HUD
// shows only the current mission, and a mission that holds a story choice opens that choice
// only when the player is at the right place.

import type { Company, Player } from '../../shared/model'
import { ipoGaps, valuationOf } from './sim'
import { decisionById } from './storymode'
import type { Target } from './targets'

export type { Target } from './targets'

export interface Step {
  /** Stable short id, used by tests and for old-save migration. */
  id: string
  title: string
  text: string
  hint: string
  /** Step-by-step: exactly what to do, in order, so the player never has to guess. */
  guide: string[]
  /** What to do on arrival at the marker, and when pressing E there does nothing. */
  at?: string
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
  if (where === 'city_hall') return { building: 'city_hall', need: 'choice' }
  if (where === 'office') return { kind: 'office', need: 'choice' }
  return { kind: where, need: 'choice' }
}

/** A mission that holds one story choice. The choice opens at its place, with E. */
function choiceStep(id: string): Step {
  const d = decisionById(id)!
  const at = d.where ? d.where.replace('_', ' ') : 'where you are'
  const whereName: Record<string, string> = {
    sfo: 'the SFO terminal',
    hacker_house: 'a hacker house',
    cafe: 'a coffee shop',
    city_hall: 'City Hall',
    coworking: 'a coworking space',
    office: 'an office',
    vc_firm: 'a venture capital firm',
  }
  const place = d.where ? (whereName[d.where] ?? `a ${at}`) : 'where you are'
  return {
    id: `choice_${id}`,
    title: d.title,
    text: d.setup,
    hint: d.where === 'sfo' ? `You are at SFO now. Find the spot: ${d.title}.` : `Go to ${place}. The choice opens there (look for the prompt, then press E).`,
    guide:
      d.where === 'sfo'
        ? ['You are already at SFO, so this choice is open here.', 'Follow the ! marker to the seats, or press E anywhere in the terminal to open it.', 'Pick the option you want. A friend reacts to your choice.']
        : [`Open your full map (N or the Map button) and follow the ! marker to ${place}.`, 'Walk to the door and go in.', 'Inside, walk to the marker spot and press E when the prompt says "Decide".', 'Pick an option. Friends and employees remember what you choose.'],
    done: decided(id),
    decision: id,
    target: (p) => (d.where === 'sfo' && p.pos.map === 'sfo' ? { spot: 'seats' } : decisionTarget(d.where)),
  }
}

const BART_STEP: Step = {
  id: 'leave_airport',
  title: 'Get out of the airport',
  text: 'The city is at the end of the BART line. You have no money and no plan. That is the plan.',
  hint: 'The BART station is the doorway in the back-right corner of the terminal (top wall, right of the desks). Walk there and pick Powell St.',
  guide: ['Follow the ! marker to the doorway in the back-right corner of the terminal (on the top wall, to the right of the check-in desks, near the right wall).', 'Step into the BART doorway and press E (or just walk into it).', 'Pick Powell St to go downtown. Embarcadero is also close.'],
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
    guide: ['Follow the ! marker to a luggage carousel in the terminal.', 'Face the carousel and press E to pick up your bag.', 'Check the HUD: the mission moves on as soon as you have it.'],
    target: () => ({ spot: 'carousel' }),
    done: (p) => !!p.story.flags.bags || leftAirport(p),
  },
  {
    id: 'say_hi',
    title: 'Say hi to the others',
    text: 'You landed together. Nobody has a plan yet, so start with a hello.',
    hint: 'Your friends wait for you by the baggage claim, just to the right of your bag. Walk up and press 1 or 2 to say hi. If you made your own character, you travel alone: this one is already done.',
    guide: ['Your friends wait near the baggage carousel, to the right of where you landed.', 'Walk close to one and press 1 or 2 (or the Talk button) to say hi. E is for the world, not for your friends.', 'Say hello to each friend you start with. Once greeted, they follow you.'],
    target: () => ({ spot: 'friends' }),
    done: (p) => isSolo(p) || companions(p).every((id) => !!p.story.flags[`met_${id}`]) || leftAirport(p),
  },
  {
    id: 'coffee',
    title: 'Buy something cheap',
    text: 'First lesson of San Francisco: everything costs more than it should.',
    hint: 'The SFO coffee shop is on the left of the terminal, below the baggage carousels. Press E at the counter and buy the drip.',
    guide: ['Follow the ! marker to the coffee counter on the lower-left of the terminal, below the baggage carousels.', 'Face the counter and press E to open the SFO Coffee menu.', 'Buy the cheap Drip coffee ($4). It is the first item on the left.'],
    target: () => ({ spot: 'coffee' }),
    done: (p) => !!p.story.flags.coffee || leftAirport(p),
  },
  choiceStep('airport_money'),
  {
    id: 'meet_rhea',
    title: 'Meet someone who matters',
    text: 'A woman by the departure board keeps looking at you. She has seen this before.',
    hint: 'Rhea is sitting near the departure board with a laptop. Say hi.',
    guide: ['Follow the ! marker to the seats by the departure board.', 'Find Rhea, the woman with a laptop and a coffee.', 'Face her and press E to say hi.'],
    target: () => ({ spot: 'rhea' }),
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
    guide: ['Open your full map (N) and follow the ! marker to an apartment building, or use Phone → Zillo to pick a unit.', 'Go inside and ride the elevator to a free unit.', 'Press E at the door and sign the lease. Ask your friends (1/2) which place they like.'],
    done: (p) => !!p.home,
    target: () => ({ tag: 'lease_home', app: 'zillo' }),
  },
  {
    id: 'sleep_home',
    title: 'Sleep one night at home',
    text: 'A real bed, a real night. The city looks different after eight hours of sleep.',
    hint: 'Walk home, find the bed and press E. Sleep moves the clock seven or eight hours.',
    guide: ['Follow the ! marker to your home building.', 'Go in, take the elevator to your unit, and walk to the bed.', 'Press E at the bed and choose Sleep. Your energy refills.'],
    done: (p) => !!p.story.flags.slept_home,
    target: (p) => (p.home ? { map: p.home, need: 'bed' } : { map: 'sf' }),
  },
  {
    id: 'plan_company',
    title: 'Plan your startup over coffee',
    text: 'Every great company started in a coffee shop. Grab a table and write down your idea.',
    hint: 'Walk into a coffee shop, sit at a table (E), and choose "Plan my company". Be specific: who is it for and why will they pay?',
    guide: ['Follow the ! marker to a coffee shop (an orange FOOD dot on the full map).', 'Go in, find a table, and press E.', 'Choose "Plan my company" and answer the questions.', 'Ask your friends (1/2) for their view before you pick.'],
    done: (p) => !!p.companyId,
    target: () => ({ kind: 'cafe', need: 'work' }),
  },
  choiceStep('idea_focus'),
  {
    id: 'incorporate',
    title: 'Make it official',
    text: 'Investors can’t wire money to an idea. Incorporate your company.',
    hint: 'Visit City Hall or a startup law firm in the Financial District, or use the Stripr Atlas app on your phone ($500).',
    guide: ['Go to City Hall (follow the ! marker), or open Phone → Atlas to file online for $500.', 'If you go in person: go inside, find the clerk counter, and press E.', 'Choose Incorporate. A friend can come with you for support.'],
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
    guide: ['Go home or to a cafe/office (follow the ! marker).', 'Sit at a desk or table with E and choose "Work on product".', 'Finish the coding mini-game. A clean round adds more progress.', 'Watch the Build v1 bar: it shows your progress during the round and after it. Repeat until it reaches 100%.'],
    done: (_p, c) => (c?.product.version ?? 0) >= 1,
    target: (p) => (p.home ? { map: p.home, need: 'work' } : { kind: 'cafe', need: 'work' }),
  },
  choiceStep('launch_how'),
  {
    id: 'launch',
    title: 'Launch',
    text: 'Ship it. Post your launch on Product Hunted and Hacker Gnus.',
    hint: 'Phone → Launch. Write a launch post: what it does, who it’s for, why now. The crowd judges it.',
    guide: ['Open your phone (P) and tap Launch.', 'Write a clear post: what it does, who it is for, and why now.', 'Post it. Ask your friends (1/2) to share it after.'],
    done: (_p, c) => !!c?.product.launched,
    target: (p) => (p.home ? { map: p.home, need: 'work', app: 'launch' } : { kind: 'cafe', need: 'work', app: 'launch' }),
  },
  {
    id: 'build_v2',
    title: 'Ship version 2',
    text: 'Version one is out. Make it better with a few more coding mini-games.',
    hint: 'Sit at a desk and choose "Work on product". Each short mini-game adds progress.',
    guide: ['Go to a desk at home, a cafe or your office (follow the ! marker).', 'Press E and choose "Work on product".', 'Finish the mini-game. Watch the Build v2 bar until it fills.'],
    done: (_p, c) => (c?.product.version ?? 0) >= 2,
    target: (p) => (p.home ? { map: p.home, need: 'work' } : { kind: 'cafe', need: 'work' }),
  },
  {
    id: 'face_demo_day',
    title: 'Face Demo Day',
    text: 'Five hundred investors, one stage, four minutes. Your friends are in the front row.',
    hint: 'Open the Story panel in the dock and press "Face it: Demo Day". Pick a reply each turn. A friend can step in once.',
    guide: ['Open the Story panel in the dock at the bottom right.', 'Press "Face it: Demo Day".', 'Pick a reply each turn. Use the friend button once when you need help.'],
    done: (p) => !!p.story.flags.boss_demo_day,
    boss: 'demo_day',
  },

  // ---------------------------------------------------------------- chapter 4: First customers (7)
  {
    id: 'first_customers',
    title: 'Get your first customers',
    text: 'Nobody uses it yet. Go find them.',
    hint: 'Consumer apps: talk to people in parks and cafes, run a campaign. Business software: walk into offices and knock on doors where your customers work. Your idea card says who to look for.',
    guide: ['Open Phone → Company → idea to see who your customer is.', 'Follow the ! marker: cafes and parks for consumers, offices for businesses.', 'Walk up to people, press E, and pitch them. Ask "Would you use this?"', 'Run an ad in Phone → Ads, or ask your friends and employees to help sell.'],
    done: (_p, c) => !!c && (c.users >= 25 || c.customers >= 1),
    target: (_p, c) => (c && (c.thesis.customer === 'enterprise' || c.thesis.customer === 'smb' || c.thesis.customer === 'government') ? { kind: 'office' } : { kind: 'cafe' }),
  },
  choiceStep('first_customer_deal'),
  {
    id: 'raise_preseed',
    title: 'Raise a pre-seed',
    text: 'You need runway. Convince an angel or a fund to invest.',
    hint: 'Investors hang out in Jackson Square, FiDi coffee shops, fine dining, and at events. Ask people "Do you invest?" and pitch them your true numbers. Lying works until it doesn’t.',
    guide: ['Follow the ! marker to a VC firm (a white INVESTORS dot on the full map).', 'Go in and talk to an investor. Ask "Do you invest?"', 'Pitch your real numbers. When they offer, accept it in Phone → Offers.', 'Your friends (1/2) can warm up the room first.'],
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
    guide: ['Open the Story panel in the dock at the bottom right.', 'Press "Face it: Sellforce Comes Calling".', 'Pick a reply each turn. A friend can step in once.'],
    done: (p) => !!p.story.flags.boss_mnc_poach,
    boss: 'mnc_poach',
  },
  {
    id: 'ship_v3',
    title: 'Ship version 3',
    text: 'The product has to get better after the money lands. Ship again.',
    hint: 'Sit at a desk and choose "Work on product" until version three is out.',
    guide: ['Go to a desk at home, a cafe or your office (follow the ! marker).', 'Press E and choose "Work on product".', 'Finish mini-games and watch the Build v3 bar until it fills.'],
    done: (_p, c) => (c?.product.version ?? 0) >= 3,
    target: (p) => (p.home ? { map: p.home, need: 'work' } : { kind: 'cafe', need: 'work' }),
  },

  // ---------------------------------------------------------------- chapter 5: Payroll (7)
  {
    id: 'hire_first',
    title: 'Hire your first employee',
    text: 'You can’t do it all yourself. Find someone great and make them an offer.',
    hint: 'Look for pink HIRE dots on the full map (N): recruiting firms and hacker houses. Engineers also hang out at coworking spaces and climbing gyms. Walk up, press E, and ask "Want to join us?" Then give your team desks: an office suite or a coworking membership.',
    guide: ['Open your full map (N). Pink HIRE dots are recruiting firms and hacker houses. Blue COWORKING dots are coworking spaces.', 'Follow the ! marker to one of them (a coworking space is nearest), go in, and look for founders, engineers and recruiters.', 'Face someone and press E. Ask: "Want to join us?" or "Are you looking for work?"', 'Open Phone → Offers and accept the hire offer.', 'Your friends (1/2) can suggest who is worth hiring.'],
    done: (_p, c) => (c?.employees.length ?? 0) >= 1,
    target: () => ({ kind: 'coworking' }),
  },
  {
    id: 'get_office',
    title: 'Get an office',
    text: 'Your team needs desks. Lease an office suite.',
    hint: 'Office buildings in SoMa and FiDi have suites for rent: ride the elevator and look for "for rent". Or Phone → Zillo → Offices.',
    guide: ['Open your full map (N) and follow the ! marker to an office building, or use Phone → Zillo → Offices.', 'Go in, ride the elevator to a floor, and find a suite door marked for rent.', 'Press E at the door and sign the lease. Check the desk count: it must fit your team.'],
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
    guide: ['Open the full map (N) and follow the ! marker to a marketing agency (pink MARKET dot).', 'Go in and talk to marketers: press E and ask "Want to join us?"', 'Accept them in Phone → Offers, then assign them with Phone → Company → Team → focus marketing.', 'Also run a campaign in Phone → Ads. Ask your current employees to focus on sales and marketing.', 'Keep shipping versions to raise MRR until it reaches $10K.'],
    target: () => ({ kind: 'agency' }),
    done: (_p, c) => (c?.mrr ?? 0) >= 10_000,
  },
  {
    id: 'face_crunch',
    title: 'Face The Money Runs Out',
    text: 'Payroll is Friday. The bank balance is a number you check twice.',
    hint: 'Open the Story panel in the dock and press "Face it: The Money Runs Out".',
    guide: ['Open the Story panel in the dock at the bottom right.', 'Press "Face it: The Money Runs Out".', 'Pick a reply each turn. A friend can step in once.'],
    done: (p) => !!p.story.flags.boss_crunch,
    boss: 'crunch',
  },

  // ---------------------------------------------------------------- chapter 6: Scale or sell (7)
  {
    id: 'raise_seed',
    title: 'Raise a seed round',
    text: 'Raise at least $1M in total.',
    hint: 'Partners at VC firms write bigger checks. Take one to dinner. Show momentum.',
    guide: ['Follow the ! marker to a VC firm (white INVESTORS dot on the full map).', 'Go in and talk to a partner: press E, ask "Do you invest?", and pitch.', 'Accept the investment offer in Phone → Offers.', 'You can also take an investor to dinner from the dialog (Phone → Contacts lists who you know).'],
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
    guide: ['Keep shipping versions and hire sales and marketing people (Phone → Company → Team).', 'Run a planning meeting at Phone → Company or at your office, and focus the team on growth.', 'Follow the ! marker to a VC firm and raise more. Accept offers in Phone → Offers.', 'Reach both goals: $5M raised in total and $100K MRR.'],
    target: () => ({ kind: 'vc_firm' }),
    done: (_p, c) => (c?.raised ?? 0) >= 5_000_000 && (c?.mrr ?? 0) >= 100_000,
  },

  // ---------------------------------------------------------------- chapter 7: Ring the bell (7)
  {
    id: 'scale',
    title: 'Scale the company',
    text: 'Reach $1M in annual revenue and a team of 10.',
    hint: 'Bigger offices, better perks, higher morale. Watch out for rivals.',
    guide: ['Hire until you have 10 employees: use the hire spots on the map (pink HIRE dots) and Phone → Offers.', 'Get a bigger office (Phone → Zillo → Offices) so everyone has a desk.', 'Keep morale high with perks and planning meetings, and grow revenue to $1M a year.', 'Ask your friends (1/2) and your team what is holding growth back.'],
    target: () => ({ kind: 'office' }),
    done: (_p, c) => !!c && c.mrr * 12 >= 1_000_000 && c.employees.length >= 10,
  },
  {
    id: 'unicorn',
    title: 'Become a unicorn',
    text: 'Reach a $1B valuation.',
    hint: 'Growth and hype drive valuation. Late-stage funds live on Sand Hill Road and in FiDi towers.',
    guide: ['Raise a big round: follow the ! marker to a VC firm and pitch, or take the Caltrain to Sand Hill Road on the Peninsula.', 'Post about the company in Phone → Y every few days to build hype.', 'Ship better versions and grow MRR. Check valuation in Phone → Company.', 'Ask your friends (1/2) for their advice before you sign.'],
    target: () => ({ kind: 'vc_firm' }),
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
    guide: ['Check the IPO checklist in Phone → Company (it lists any gaps).', 'Follow the ! marker to the Longterm Exchange in the Financial District.', 'Go in and find the bankers. Press E to ring the bell and go public.', 'Ask your friends (1/2) for one last word before you do.'],
    done: (_p, c) => !!c?.ipo,
    target: () => ({ building: 'ltse' }),
  },
  {
    id: 'founder_forever',
    title: 'Founder mode, forever',
    text: 'You did it. The city is yours: keep growing, buy the penthouse, sue your rivals, start again.',
    hint: 'Finish the run from the Story panel to see your ending, or make a new character for another company.',
    guide: ['Open the Story panel in the dock.', 'Press "Finish the run" to see the ending you earned.', 'Or keep playing: grow the company, decorate your home, or start a new character.'],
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
  { n: 7, title: 'Ring the bell', subtitle: 'The city is watching now.', from: 41, to: 47, setup: 'A billion-dollar valuation, then the listing. Decide what you are willing to trade for the bell.', boss: 'bank' },
]

// What to do on arrival at the marker (and when E does nothing there). Missions that hold a
// story choice get their line from the decision itself, further down.
const ARRIVAL: Record<string, string> = {
  bags: 'You are at the luggage carousel. Face it and press E to grab your bag.',
  say_hi: 'Your friends are waiting here. Press 1 or 2 to say hi to each one. E is for the world, not for your friends.',
  coffee: 'You are at the SFO coffee counter. Face the counter and press E, then buy the Drip coffee ($4).',
  meet_rhea: 'Rhea is sitting here. Face her and press E to say hi.',
  leave_airport: 'This is the BART doorway. Step into it and press E (or walk in), then pick Powell St to go downtown.',
  find_home: 'Take the elevator to a floor with a unit marked “for rent”, then face that door and press E to sign the lease. Or use Phone → Zillo.',
  sleep_home: 'You are home. Walk to the bed, face it and press E, then choose Sleep.',
  plan_company: 'You are at the cafe table. Face the table and press E, then choose “Plan my company”.',
  incorporate: 'Face the city clerk counter and press E, then choose Delaware incorporation ($500). You can also file from Phone → Atlas.',
  build_v1: 'Face the desk or table and press E, choose “Work on product”, and finish the coding mini-game.',
  launch: 'Open your Phone (P) and tap Launch to write and post your launch post. You can do this from anywhere, including here.',
  build_v2: 'Face the desk or table and press E, choose “Work on product”, and finish the coding mini-game.',
  first_customers: 'Face a person here and press E to talk, then pitch them and ask “Would you use this?”.',
  raise_preseed: 'Face a cyan INVESTOR spot on the map and press E. Ask “Do you invest?” and pitch your real numbers, then accept the offer in Phone → Offers. Phone → Raise lists the nearest investor and what they need.',
  ship_v3: 'Face the desk or table and press E, choose “Work on product”, and finish the mini-games.',
  hire_first: 'Face a pink HIRE spot on the map and press E. Ask “Want to join us?”, then accept the offer in Phone → Offers. Phone → Hire lists the nearest hiring spot and what they need.',
  get_office: 'Take the elevator to a floor with a suite marked “for rent”, then face that door and press E to sign the lease. Or use Phone → Zillo → Offices.',
  mrr_10k: 'Face the marketer and press E. Ask “Want to join us?”, then accept them in Phone → Offers and set their focus to marketing.',
  raise_seed: 'Face the investor and press E. Ask “Do you invest?” and pitch, then accept the offer in Phone → Offers.',
  series_a: 'Face the investor and press E. Pitch your growth, then accept the offer in Phone → Offers.',
  scale: 'Face someone in the office and press E to talk, or use Phone → Zillo for a bigger office. Hire until you have 10 employees and reach $1M a year.',
  unicorn: 'Face the investor and press E to raise a big round. Check your valuation in Phone → Company.',
  ring_bell: 'Face the bankers’ desk and press E to ring the IPO bell. If you are not ready, the bankers tell you what is missing (check Phone → Company).',
}

const CHOICE_PLACE: Record<string, string> = {
  sfo: 'in the SFO terminal',
  hacker_house: 'at a hacker house',
  cafe: 'in a coffee shop',
  city_hall: 'at City Hall',
  coworking: 'in a coworking space',
  office: 'in an office',
  vc_firm: 'at a venture capital firm',
}

for (const s of STORY) {
  if (s.decision) {
    const d = decisionById(s.decision)
    const place = d?.where ? CHOICE_PLACE[d.where] ?? `at a ${d.where.replace('_', ' ')}` : 'in the right place'
    s.at = `You are ${place}. Press E here to open the choice “${d?.title ?? s.title}”.`
  } else if (ARRIVAL[s.id]) s.at = ARRIVAL[s.id]
}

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
