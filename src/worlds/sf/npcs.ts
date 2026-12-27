// Who an NPC is, generated from a key and where you met them: a name, a face, a job at a
// company in some industry, net worth and income, how smart and how warm, what they're good
// at, and whether they'd buy, invest or work for you. Deterministic, so the page and the server
// agree on every number without sending them. The model later adds a voice and a backstory.
//
// The crowd leans toward the player's market: building for logistics, you meet more
// dispatchers at the port; building for lawyers, more associates in the Financial District.

import { type Look, randomLook } from '../../engine/art/people'
import { hashStr, rng, type Rng } from '../../engine/math'
import type { Skill, Skills } from '../../shared/model'
import { BIG_TECH, VC_FIRMS } from './places'
import { npcStartupName } from './units'

export interface NpcProfile {
  key: string
  name: string
  age: number
  look: Look
  role: string
  title: string
  employer: string
  industry: string
  /** 0 entry .. 4 partner, C-suite. */
  seniority: number
  netWorth: number
  income: number
  smarts: number
  personality: { warmth: number; skepticism: number; energy: number; humor: number; ego: number }
  quirk: string
  interests: string[]
  skills: Partial<Skills>
  investor: { check: [number, number]; style: string; quality: number; firm: string } | null
  buyer: { budget: number; decider: boolean; pain: string } | null
  hire: { open: boolean; salary: number; as: string } | null
  greeting: string
}

export interface NpcContext {
  role: string
  district?: string
  tier?: number
  /** The district's own industries. */
  industries?: readonly string[]
  /** The player's company's target industries and how hard to lean toward them (0..1). */
  bias?: readonly string[]
  biasStrength?: number
  /** The place they're in (an office of a named company, a VC firm). */
  employer?: string
  employerIndustry?: string
}

/** A hand-written person: keys `n|<id>` always build the same founder, on the page and the server. */
interface NamedCharacter {
  name: string
  age: number
  title: string
  startup: string
  industry: string
  netWorth: number
  income: number
  smarts: number
  personality: NpcProfile['personality']
  quirk: string
  interests: string[]
  greeting: string
  formal?: number
  look?: Partial<Look>
  investor?: NpcProfile['investor']
  hire?: NpcProfile['hire']
}

/** The three friends who land at SFO together at seventeen, with no company and no plan. */
export const NAMED: Record<string, NamedCharacter> = {
  'n|sumedh': {
    name: 'Sumedh',
    age: 17,
    title: 'the builder',
    startup: '',
    industry: 'social',
    netWorth: 34_000,
    income: 48_000,
    smarts: 6,
    personality: { warmth: 10, skepticism: 2, energy: 10, humor: 10, ego: 3 },
    quirk: 'starts building before anyone finishes the sentence',
    interests: ['gaming', 'music', 'running'],
    greeting: 'Arre, you made it! Sumedh. Seventeen. I fix things and break them in the same hour.',
    look: { skin: 4, hair: 'curly', hairColor: 0, top: 'hoodie', topColor: '#d9833c', topColor2: '#b84a3a', bottom: 'jeans', bottomColor: '#2b3a55', shoes: 'sneakers', shoeColor: '#f2f0ea', hat: 'cap', hatColor: '#3e6fb0', glasses: 'none', extras: ['backpack', 'stubble'], build: 1 },
  },
  'n|yedhu': {
    name: 'Yedhu',
    age: 17,
    title: 'the nerd',
    startup: '',
    industry: 'ai',
    netWorth: 21_000,
    income: 44_000,
    smarts: 10,
    personality: { warmth: 4, skepticism: 9, energy: 5, humor: 4, ego: 4 },
    quirk: 'explains everything with a diagram on the nearest napkin',
    interests: ['AI', 'chess', 'gaming'],
    greeting: 'Yedhu. Seventeen. I am the one who checks the numbers before we say them out loud.',
    formal: 0.1,
    look: { skin: 3, hair: 'short', hairColor: 0, top: 'shirt', topColor: '#7aa6d6', topColor2: '#f2f0ea', bottom: 'chinos', bottomColor: '#2b3a55', shoes: 'sneakers', shoeColor: '#f2f0ea', hat: 'none', glasses: 'square', extras: ['airpods', 'lanyard'], build: 1 },
  },
  'n|atharv': {
    name: 'Atharv',
    age: 17,
    title: 'the rich one',
    startup: '',
    industry: 'social',
    netWorth: 8_500_000,
    income: 120_000,
    smarts: 8,
    personality: { warmth: 6, skepticism: 7, energy: 9, humor: 6, ego: 9 },
    quirk: 'has already told three people he will be a billionaire',
    interests: ['poker', 'fashion', 'cars'],
    greeting: 'Atharv. Seventeen. I own the ambition and, for now, the nicest jacket here.',
    formal: 0.7,
    look: { skin: 3, hair: 'short', hairColor: 1, top: 'blazer', topColor: '#1f2228', topColor2: '#f2f0ea', bottom: 'slacks', bottomColor: '#1f2228', shoes: 'loafers', shoeColor: '#3a2d28', hat: 'none', glasses: 'sun', extras: ['watch', 'stubble'], build: 1 },
  },
  // Not a founder. A scout from a seed fund, stuck at the airport with everyone else. She comes
  // back later, when there is something to invest in.
  'n|rhea': {
    name: 'Rhea',
    age: 31,
    title: 'Scout at North Peak Capital',
    startup: 'North Peak Capital',
    industry: 'venture',
    netWorth: 240_000,
    income: 165_000,
    smarts: 8,
    personality: { warmth: 7, skepticism: 6, energy: 8, humor: 7, ego: 5 },
    quirk: 'collects founders the way other people collect stickers',
    interests: ['coffee', 'running', 'AI'],
    greeting: 'Rhea. North Peak Capital. You three look like you just landed with a plan and no money. Am I close?',
    formal: 0.3,
    investor: { check: [25_000, 150_000], style: 'first cheques', quality: 8, firm: 'North Peak Capital' },
  },
}

/** A hand-written founder: the generated profile gives the numbers, the table gives the person. */
function namedProfile(key: string, c: NamedCharacter, ctx: NpcContext): NpcProfile {
  const base = generateNpc(`${key}|vitals`, { ...ctx, role: 'founder', employer: c.startup, employerIndustry: c.industry, bias: undefined })
  return {
    ...base,
    // The key stays the named one, never the throwaway vitals key the base was built from.
    key,
    name: c.name,
    age: c.age,
    title: c.title,
    employer: c.startup,
    industry: c.industry,
    netWorth: c.netWorth,
    income: c.income,
    smarts: c.smarts,
    personality: c.personality,
    quirk: c.quirk,
    interests: c.interests,
    greeting: c.greeting,
    look: { ...randomLook(`${key}|look`, { tech: 0.9, formal: c.formal ?? 0.2 }), ...c.look },
    investor: c.investor ?? null,
    hire: c.hire ?? null,
  }
}

const FIRST = ['Maya', 'Jordan', 'Priya', 'Alex', 'Sam', 'Wei', 'Diego', 'Aisha', 'Noah', 'Lena', 'Kai', 'Sofia', 'Ethan', 'Zara', 'Mateo', 'Hana', 'Omar', 'Chloe', 'Ravi', 'Ines', 'Theo', 'Amara', 'Lucas', 'Mei', 'Jonah', 'Yara', 'Felix', 'Nia', 'Arjun', 'Elena', 'Marcus', 'Leila', 'Ben', 'Sana', 'Isaac', 'Talia', 'Dev', 'Ruby', 'Hugo', 'Ana', 'Kenji', 'Fatima', 'Ezra', 'Lucia', 'Tariq', 'Nora', 'Malik', 'Ivy', 'Rohan', 'Clara', 'Jae', 'Bea', 'Andre', 'Mira', 'Owen', 'Zoe', 'Luis', 'Grace', 'Emeka', 'Freya', 'Kofi', 'Ada', 'Viktor', 'Tess', 'Ming', 'Rosa', 'Nikhil', 'June', 'Paolo', 'Esme', 'Dmitri', 'Layla', 'Sven', 'Abby', 'Chidi', 'Mina', 'Rafael', 'Quinn', 'Hiro', 'Jade']
const LAST = ['Chen', 'Patel', 'Garcia', 'Kim', 'Nguyen', 'Okafor', 'Rossi', 'Cohen', 'Silva', 'Novak', 'Haddad', 'Tanaka', 'Murphy', 'Singh', 'Lopez', 'Park', 'Mensah', 'Larsen', 'Ivanova', 'Ali', 'Fischer', 'Moreau', 'Sato', 'Reyes', 'Shah', 'Kowalski', 'Adeyemi', 'Wong', 'Bauer', 'Costa', 'Huang', 'Ortiz', 'Levi', 'Das', 'Andersen', 'Yamamoto', 'Ruiz', 'Byrne', 'Osei', 'Petrov', 'Lin', 'Kaur', 'Vargas', 'Schmidt', 'Abebe', 'Morales', 'Zhou', 'Romero', 'Iyer', 'Brennan']

/** Industries and their job ladders: entry, mid, senior, exec. */
export const INDUSTRIES: Record<string, { label: string; jobs: [string, string, string, string]; companies: string[] }> = {
  ai: { label: 'AI', jobs: ['ML Engineer', 'Research Engineer', 'Staff Researcher', 'Chief Scientist'], companies: ['OpenMind', 'Scale-y AI', 'Gradient Labs', 'Tensor Co'] },
  saas: { label: 'SaaS', jobs: ['SDR', 'Account Executive', 'Director of Product', 'CEO'], companies: ['Slakr', 'Notional', 'Dropbin', 'Sellforce'] },
  devtools: { label: 'developer tools', jobs: ['Developer Advocate', 'Software Engineer', 'Staff Engineer', 'CTO'], companies: ['Vercelt', 'Cloudfare', 'Commitly', 'Stackwise'] },
  fintech: { label: 'fintech', jobs: ['Risk Analyst', 'Product Manager', 'Head of Payments', 'CFO'], companies: ['Stripr', 'Plaidd', 'Rampp', 'Robbinghood'] },
  crypto: { label: 'crypto', jobs: ['Community Mod', 'Solidity Engineer', 'Head of Growth', 'Founder'], companies: ['Coinbass', 'ChainLoop', 'Wagmi Labs', 'BlockFog'] },
  enterprise: { label: 'enterprise software', jobs: ['Solutions Engineer', 'Enterprise AE', 'VP Sales', 'Chief Revenue Officer'], companies: ['Sellforce', 'Databrickz', 'Orbitek', 'Workdayz'] },
  media: { label: 'media', jobs: ['Producer', 'Reporter', 'Editor', 'Publisher'], companies: ['TechScrunch', 'The Infomercial', 'Bay Daily', 'Fog Radio'] },
  social: { label: 'social apps', jobs: ['Community Manager', 'Growth PM', 'Head of Trust & Safety', 'Chief Product Officer'], companies: ['Y', 'Pinboard', 'Discordia', 'Vibez'] },
  design: { label: 'design', jobs: ['Junior Designer', 'Product Designer', 'Design Director', 'Chief Design Officer'], companies: ['Figmint', 'Studio Fog', 'Pixel & Co', 'Kern Labs'] },
  consumer: { label: 'consumer products', jobs: ['Brand Associate', 'Brand Manager', 'Head of Marketing', 'Founder'], companies: ['Allbirbs', 'Patagucci', 'Glossy', 'Sip Co'] },
  health: { label: 'healthcare', jobs: ['Nurse', 'Physician', 'Clinic Director', 'Chief Medical Officer'], companies: ['One Medically', 'Mission Bay Hospital', 'CareLoop', 'Pulse Health'] },
  biotech: { label: 'biotech', jobs: ['Lab Tech', 'Scientist', 'Principal Scientist', 'CSO'], companies: ['Genentick', 'CellForge', 'Helix Bay', 'ProteinCo'] },
  education: { label: 'education', jobs: ['Teacher', 'Curriculum Lead', 'Principal', 'Superintendent'], companies: ['SFUSD', 'Lowell High', 'Khan-ish Academy', 'Bay Tutors'] },
  food: { label: 'food and restaurants', jobs: ['Line Cook', 'Sous Chef', 'Restaurant Owner', 'Restaurant Group CEO'], companies: ['Tartinee', 'La Taqueria del Fundador', 'Sweetgrin', 'Stately Bird'] },
  retail: { label: 'retail', jobs: ['Sales Associate', 'Store Manager', 'Regional Manager', 'COO'], companies: ['Nordstorm', 'Hole Foods', 'Walgrins', 'Pear Store'] },
  fashion: { label: 'fashion', jobs: ['Stylist', 'Buyer', 'Creative Director', 'Founder'], companies: ['Everlame', 'Rag & Bone-ish', 'Vest Coast', 'Lulu Lemons'] },
  'real estate': { label: 'real estate', jobs: ['Leasing Agent', 'Broker', 'Managing Broker', 'Developer'], companies: ['Craigsmist Rentals', 'Zillo', 'Compass-ish', 'Fog City Properties'] },
  law: { label: 'law', jobs: ['Paralegal', 'Associate', 'Senior Counsel', 'Managing Partner'], companies: ['Wilson Sonsonic', 'Coolee LLP', 'Gunderstorm', 'Fenwick & Wessed'] },
  finance: { label: 'finance', jobs: ['Analyst', 'Associate', 'Managing Director', 'CIO'], companies: ['Goldman Sax', 'JPMorgue', 'Wells Fargone', 'Bay Capital'] },
  consulting: { label: 'consulting', jobs: ['Business Analyst', 'Consultant', 'Engagement Manager', 'Senior Partner'], companies: ['McKinsley', 'Bain & Co-ish', 'Deloitte-ish', 'Accentured'] },
  venture: { label: 'venture capital', jobs: ['Analyst', 'Associate', 'Principal', 'General Partner'], companies: [...VC_FIRMS] },
  logistics: { label: 'logistics', jobs: ['Dispatcher', 'Ops Manager', 'Director of Logistics', 'VP Supply Chain'], companies: ['Bay Freight', 'Pacific Rim Logistics', 'Harbor Cold Storage', 'Transbay Freight'] },
  shipping: { label: 'shipping', jobs: ['Longshore Worker', 'Terminal Supervisor', 'Port Operations Manager', 'Shipping Line Exec'], companies: ['Oceanic Container Co', 'Golden Gate Shipping', 'Port of SF', 'Harbor Lines'] },
  manufacturing: { label: 'manufacturing', jobs: ['Machinist', 'Shift Supervisor', 'Plant Manager', 'CEO'], companies: ['Dogpatch Metalworks', 'Bay Fabrication', 'Islais Robotics', 'Golden Foods'] },
  construction: { label: 'construction', jobs: ['Laborer', 'Foreman', 'Project Manager', 'General Contractor'], companies: ['Bay Builders', 'Mission Construction', 'Fog City Concrete', 'Hunters Point Homes'] },
  fishing: { label: 'fishing', jobs: ['Deckhand', 'Boat Captain', 'Fleet Manager', 'Seafood Wholesaler'], companies: ['Dungeness & Sons', 'Pier Fish Co', 'Wharf Seafood', 'Bay Crab Co'] },
  tourism: { label: 'tourism', jobs: ['Tour Guide', 'Hotel Concierge', 'Tour Company Owner', 'Tourism Board Director'], companies: ['Alcatraz Tours', 'Cable Car Tours', 'Bay Cruises', 'Wharf Tours'] },
  hospitality: { label: 'hospitality', jobs: ['Front Desk Agent', 'Event Manager', 'Hotel GM', 'Hotel Group VP'], companies: ['The Fairmount', 'Hotel Zephyrr', 'The Ritz-Carlsun', 'Proper-ish Hotel'] },
  government: { label: 'city government', jobs: ['Clerk', 'Policy Analyst', 'Department Head', 'Supervisor'], companies: ['City of SF', 'SFMTA', 'Planning Dept', 'Mayor’s Office'] },
  nonprofit: { label: 'nonprofits', jobs: ['Program Coordinator', 'Development Officer', 'Program Director', 'Executive Director'], companies: ['Glide-ish', 'Bay Food Bank', 'Code for Fog', 'Tenderloin Commons'] },
  art: { label: 'the arts', jobs: ['Gallery Assistant', 'Artist', 'Curator', 'Museum Director'], companies: ['SFMoMA', 'Clarion Alley Collective', 'Minnesota St Project-ish', 'Fog Gallery'] },
  music: { label: 'music', jobs: ['Sound Engineer', 'Musician', 'Booking Agent', 'Label Head'], companies: ['The Fillmore-ish', 'Fog Records', 'Haight St Studios', 'Bay Beats'] },
  sports: { label: 'sports', jobs: ['Trainer', 'Coach', 'Team Ops Director', 'Team President'], companies: ['Bay Giants-ish', 'Warriorz', 'SF Run Club', 'Equilibrium'] },
  gaming: { label: 'games', jobs: ['QA Tester', 'Game Designer', 'Creative Director', 'Studio Head'], companies: ['Discordia', 'Fog Games', 'Pixel Bay Studios', 'Riotous Games'] },
  climate: { label: 'climate tech', jobs: ['Field Engineer', 'Climate Analyst', 'Head of Deployment', 'CEO'], companies: ['SolarFog', 'Carbon Capture Co', 'GridWise', 'Heat Pump Labs'] },
  hardware: { label: 'hardware', jobs: ['Hardware Tech', 'EE Engineer', 'Head of Hardware', 'CEO'], companies: ['Pear', 'Dogpatch Robotics', 'Circuitry', 'Bay Drones'] },
  robotics: { label: 'robotics', jobs: ['Robot Operator', 'Robotics Engineer', 'Head of Autonomy', 'CTO'], companies: ['Waymore', 'Islais Robotics', 'Botpatch', 'Starship-ish'] },
  mobility: { label: 'mobility', jobs: ['Fleet Tech', 'Ops Analyst', 'City GM', 'VP Mobility'], companies: ['Uver', 'Lyfted', 'Waymore', 'Lemon'] },
  delivery: { label: 'delivery', jobs: ['Courier', 'Ops Lead', 'Head of Logistics', 'VP Operations'], companies: ['DoorDosh', 'Instakart', 'Gopuff-ish', 'Amazin'] },
  travel: { label: 'travel', jobs: ['Travel Agent', 'Host Ops', 'Head of Partnerships', 'CEO'], companies: ['Airbnc', 'Expedio', 'Bay Cruises', 'Hopperz'] },
  events: { label: 'events', jobs: ['Event Staff', 'Event Producer', 'Head of Events', 'Founder'], companies: ['Dreamfarce', 'TechScrunch Disrupt', 'Treasure Island Fest', 'Fog Fest'] },
  data: { label: 'data infrastructure', jobs: ['Data Analyst', 'Data Engineer', 'Head of Data', 'CDO'], companies: ['Databrickz', 'Snowflakey', 'Fivetranz', 'dbt-ish Labs'] },
  infra: { label: 'cloud infrastructure', jobs: ['SRE', 'Platform Engineer', 'Head of Infra', 'CTO'], companies: ['Cloudfare', 'AWZ', 'Vercelt', 'Fog Compute'] },
  import: { label: 'import and wholesale', jobs: ['Warehouse Clerk', 'Buyer', 'Import Manager', 'Owner'], companies: ['Golden Dragon Imports', 'Pacific Trading Co', 'Stockton St Wholesale', 'Jade Supply'] },
  philanthropy: { label: 'philanthropy', jobs: ['Program Officer', 'Grants Manager', 'Foundation Director', 'Philanthropist'], companies: ['Fog Foundation', 'Bay Giving Fund', 'Moonshot Philanthropy', 'Chan-ish Initiative'] },
  surfing: { label: 'surf shops', jobs: ['Surf Instructor', 'Shop Manager', 'Board Shaper', 'Shop Owner'], companies: ['Mollusk-ish Surf', 'Ocean Beach Surf', 'Fog Boards', 'Sunset Surf Co'] },
  sales: { label: 'sales', jobs: ['SDR', 'Account Executive', 'Sales Director', 'CRO'], companies: ['Gong-ish', 'Outreachy', 'Sellforce', 'Clari-ish'] },
  marketing: { label: 'marketing', jobs: ['Marketing Coordinator', 'Growth Marketer', 'Head of Brand', 'CMO'], companies: ['Hype Machine Agency', 'Viral Loop Co', 'Brand New Brand', 'Growth Hackers Inc'] },
  insurance: { label: 'insurance', jobs: ['Claims Adjuster', 'Underwriter', 'Head of Underwriting', 'CEO'], companies: ['Lemonaid', 'Fog Mutual', 'Bay Assurance', 'Root-ish'] },
}

const GENERAL = Object.keys(INDUSTRIES)
const QUIRKS = [
  'quotes Paul Graham essays from memory',
  'has run every Bay to Breakers in costume',
  'only drinks oat-milk cortados',
  'brings up their sourdough starter constantly',
  'is training for an ultramarathon in the Presidio',
  'swears by cold plunges at 6am',
  'is "between startups" for the third year',
  'has opinions about every Muni line',
  'collects vintage startup swag',
  'keeps a Notional doc of everyone they meet',
  'is suspicious of anything with "AI" in it',
  'thinks everything should be a DAO',
  'speaks almost entirely in acronyms',
  'won’t stop talking about their Waymore rides',
  'is secretly a brilliant poker player',
  'climbs at Mission Crags every night',
  'just got back from Burning Man and won’t shut up about it',
  'has a dog with its own social account',
  'still mourns the old Twitter',
  'is writing a book about "founder mode"',
  'does angel deals over boba',
  'measures everything in "weeks of runway"',
  'is extremely online and extremely kind',
  'runs a Sunday run club at Marina Green',
]
const INTERESTS = ['running', 'climbing', 'AI', 'crypto', 'cooking', 'surfing', 'music', 'film', 'gaming', 'yoga', 'hiking', 'photography', 'poker', 'wine', 'coffee', 'fashion', 'politics', 'urbanism', 'longevity', 'chess', 'basketball', 'art']

const STAFF_TITLES: Record<string, string> = {
  barista: 'Barista',
  cook: 'Cook',
  waiter: 'Server',
  bartender: 'Bartender',
  clerk: 'Clerk',
  receptionist: 'Receptionist',
  trainer: 'Personal Trainer',
  guard: 'Security Guard',
  officer: 'Police Officer',
  judge: 'Superior Court Judge',
  official: 'City Official',
  banker: 'Banker',
  doctor: 'Doctor',
  nurse: 'Nurse',
  vendor: 'Vendor',
  agent: 'Leasing Agent',
  salesperson: 'Sales Associate',
}

function pickIndustry(r: Rng, ctx: NpcContext): string {
  if (ctx.employerIndustry && r.chance(0.85)) return ctx.employerIndustry
  const lean = ctx.bias?.length ? (ctx.biasStrength ?? 0.3) : 0
  if (lean > 0 && r.chance(lean)) return r.pick(ctx.bias!)
  if (ctx.industries?.length && r.chance(0.65)) return r.pick(ctx.industries)
  return r.pick(GENERAL)
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step

export function generateNpc(key: string, ctx: NpcContext): NpcProfile {
  const named = NAMED[key]
  if (named) return namedProfile(key, named, ctx)
  const r = rng(hashStr(key))
  const tier = ctx.tier ?? 3
  const role = ctx.role
  const first = r.pick(FIRST)
  const last = r.pick(LAST)
  const name = `${first} ${last}`
  let industry = pickIndustry(r, ctx)
  let seniority = r.weighted([
    [0, 3],
    [1, 4],
    [2, 2.5],
    [3, 1 + tier * 0.2],
    [4, 0.3 + tier * 0.1],
  ])
  let title: string
  let employer = ctx.employer ?? ''
  let investor: NpcProfile['investor'] = null
  let hire: NpcProfile['hire'] = null
  const tech = ['ai', 'saas', 'devtools', 'fintech', 'crypto', 'enterprise', 'data', 'infra', 'social', 'design', 'gaming'].includes(industry)

  switch (role) {
    case 'investor':
    case 'vc':
    case 'partner':
    case 'associate': {
      industry = 'venture'
      const sandHill = role === 'vc'
      const kind =
        role === 'associate'
          ? 'associate'
          : r.weighted<'angel' | 'scout' | 'seed' | 'growth' | 'family'>([
              ['angel', sandHill ? 0.4 : 4],
              ['scout', sandHill ? 0 : 2],
              ['seed', role === 'partner' ? 1 : sandHill ? 4 : 3],
              ['growth', sandHill ? 3.5 : 1.2],
              ['family', 0.6],
            ])
      const firm = role === 'partner' ? 'Why Combinator' : ctx.employer ?? r.pick(VC_FIRMS)
      const ex = r.pick(BIG_TECH).name
      const ranges: Record<string, [number, number]> = { angel: [25_000, 250_000], scout: [10_000, 75_000], seed: [500_000, 3_000_000], growth: [5_000_000, 40_000_000], family: [250_000, 5_000_000], associate: [0, 0] }
      const titles: Record<string, string> = { angel: `Angel investor (ex-${ex})`, scout: `Scout for ${firm}`, seed: `Partner at ${firm}`, growth: `Growth Partner at ${firm}`, family: 'Runs a family office', associate: `Associate at ${firm}` }
      title = role === 'partner' ? 'Group Partner at Why Combinator' : sandHill && kind === 'angel' ? `Venture Partner at ${firm}` : titles[kind]!
      employer = kind === 'angel' && !sandHill ? '' : firm
      seniority = kind === 'associate' ? 1 : 4
      investor = kind === 'associate' ? null : { check: role === 'partner' ? [500_000, 500_000] : ranges[kind]!, style: r.pick(['thesis-driven', 'founder-first', 'momentum', 'contrarian', 'metrics-obsessed', 'vibes-based']), quality: r.int(3, 10), firm }
      break
    }
    case 'founder': {
      const startup = npcStartupName(`${key}|co`)
      title = r.chance(0.7) ? `Founder & CEO of ${startup}` : `Cofounder & CTO of ${startup}`
      employer = startup
      industry = r.chance(0.6) ? r.pick(['ai', 'saas', 'devtools', 'fintech', 'consumer', 'health', 'climate', 'crypto']) : industry
      seniority = 4
      if (r.chance(0.3)) investor = { check: [10_000, 100_000], style: 'founder angel', quality: r.int(4, 9), firm: '' }
      hire = { open: r.chance(0.25), salary: roundTo(r.range(150_000, 260_000), 5000), as: r.pick(['engineer', 'product', 'sales']) }
      break
    }
    case 'candidate': {
      const big = r.pick(BIG_TECH)
      employer = big.name
      industry = big.industry
      const as = r.pick(['engineer', 'product', 'sales', 'design', 'marketing', 'ops'] as const)
      const asTitles = { engineer: 'Software Engineer', product: 'Product Manager', sales: 'Account Executive', design: 'Product Designer', marketing: 'Growth Marketer', ops: 'Operations Lead' }
      title = `${asTitles[as]} at ${employer}`
      seniority = r.weighted([[0, 6], [1, 3]])
      hire = { open: true, salary: roundTo([80_000, 110_000][seniority]! * r.range(0.9, 1.1), 5000), as }
      break
    }
    case 'student': {
      industry = r.chance(0.7) ? 'ai' : r.pick(['biotech', 'robotics', 'climate', 'fintech'])
      title = r.pick(['PhD student in CS at Stanfurd', 'CS undergrad at Stanfurd (thinking of dropping out)', 'MBA student at Stanfurd GSB', 'Robotics PhD at Stanfurd', 'Bioengineering grad student at Stanfurd'])
      employer = 'Stanfurd'
      seniority = 0
      hire = { open: r.chance(0.7), salary: roundTo(r.range(120_000, 190_000), 5000), as: title.includes('MBA') ? r.pick(['sales', 'ops', 'product']) : 'engineer' }
      break
    }
    case 'professor': {
      industry = r.pick(['ai', 'education', 'biotech', 'robotics'])
      title = `Professor of ${r.pick(['Computer Science', 'Electrical Engineering', 'Bioengineering', 'Management Science'])} at Stanfurd`
      employer = 'Stanfurd'
      seniority = 4
      if (r.chance(0.5)) investor = { check: [25_000, 200_000], style: 'professor angel', quality: r.int(5, 10), firm: '' }
      hire = { open: r.chance(0.1), salary: roundTo(r.range(250_000, 400_000), 5000), as: 'engineer' }
      break
    }
    case 'engineer': {
      const big = r.pick(BIG_TECH)
      employer = r.chance(0.6) ? big.name : npcStartupName(`${key}|co`)
      industry = r.chance(0.6) ? big.industry : 'ai'
      const lvl = r.weighted([[0, 2], [1, 4], [2, 3], [3, 1]])
      title = `${['Software Engineer', 'Senior Engineer', 'Staff Engineer', 'Principal Engineer'][lvl]} at ${employer}`
      seniority = lvl
      hire = { open: r.chance(0.55), salary: roundTo([150_000, 210_000, 280_000, 360_000][lvl]! * r.range(0.9, 1.15), 5000), as: 'engineer' }
      break
    }
    case 'employee':
    case 'manager':
    case 'executive':
    case 'worker':
    case 'lawyer':
    case 'banker':
    case 'marketer':
    case 'recruiter':
    case 'fisher':
    case 'resident':
    case 'customer':
    default: {
      if (role === 'lawyer') industry = 'law'
      else if (role === 'banker') industry = 'finance'
      else if (role === 'marketer') industry = 'marketing'
      else if (role === 'recruiter') industry = 'sales'
      else if (role === 'fisher') industry = 'fishing'
      if (role === 'executive') seniority = r.int(3, 4)
      else if (role === 'manager') seniority = r.int(2, 3)
      else if (role === 'worker') seniority = r.int(0, 1)
      const ind = INDUSTRIES[industry] ?? INDUSTRIES.saas!
      if (!employer) employer = r.pick(ind.companies)
      const job = ind.jobs[Math.min(3, Math.max(0, seniority - (seniority === 4 ? 1 : 0)))]!
      const staff = STAFF_TITLES[role]
      title = staff ? `${staff}${employer && role !== 'officer' && role !== 'judge' ? ` at ${employer}` : ''}` : seniority >= 4 ? `${ind.jobs[3]} of ${employer}` : `${job} at ${employer}`
      if (role === 'resident' && r.chance(0.2)) title = r.pick(['Retired teacher', 'Nurse at SF General', 'Muni operator', 'Freelance designer', 'Grad student at UCSF', 'Stay-at-home parent', 'Uver driver', 'Artist', 'Bartender', 'Software engineer (remote)'])
      if (tech || role === 'customer') hire = { open: r.chance(0.3), salary: roundTo(r.range(90_000, 240_000), 5000), as: r.pick(['engineer', 'designer', 'sales', 'marketing', 'ops', 'product']) }
      if (seniority >= 3 && r.chance(0.25)) investor = { check: [10_000, 150_000], style: 'angel on the side', quality: r.int(2, 8), firm: '' }
      break
    }
  }

  // Money: income from seniority and industry, net worth from income and age.
  const age = Math.round(r.normal(role === 'founder' ? 29 : seniority >= 3 ? 44 : 31, 8))
  const payBase = [70_000, 130_000, 210_000, 350_000, 600_000][seniority]!
  const income = roundTo(payBase * (tech || industry === 'finance' || industry === 'venture' ? 1.4 : industry === 'law' ? 1.3 : 0.8) * r.range(0.7, 1.4), 1000)
  let netWorth = roundTo(income * Math.max(0.2, (age - 22) * r.range(0.3, 1.6)) * (tier / 3), 1000)
  if (investor && investor.check[1] > 1_000_000) netWorth = Math.max(netWorth, investor.check[1] * r.range(20, 200))
  if (investor && role !== 'partner') netWorth = Math.max(netWorth, investor.check[1] * r.range(8, 40))

  // A buyer: everyone buys consumer things; managers and up buy for their companies.
  const decider = seniority >= 2 || role === 'resident' || role === 'customer'
  const pains: Record<string, string[]> = {
    logistics: ['trucks leave half empty', 'dispatch runs on spreadsheets', 'customers keep calling for ETAs'],
    law: ['billing hours is a nightmare', 'document review eats every weekend', 'clients want everything faster'],
    fishing: ['fuel costs are killing margins', 'nobody knows where the crab are this season', 'selling to restaurants is a phone tree'],
    food: ['delivery apps take 30%', 'staffing is impossible', 'food waste at closing'],
    health: ['charting takes longer than the visit', 'no-shows', 'insurance paperwork'],
    retail: ['inventory never matches the system', 'foot traffic is down', 'returns'],
    manufacturing: ['machines break without warning', 'supply chain delays', 'hiring skilled workers'],
    construction: ['permits take forever', 'subcontractors miss deadlines', 'cost overruns'],
    'real estate': ['vacancies downtown', 'tenants churn', 'listings take hours to write'],
    finance: ['compliance work', 'too many dashboards', 'clients want AI answers'],
  }
  const buyer: NpcProfile['buyer'] = {
    budget: roundTo((decider ? (seniority >= 3 ? income * 0.4 : income * 0.03) : income * 0.01) / 12, 10),
    decider,
    pain: r.pick(pains[industry] ?? ['too many tools that don’t talk to each other', 'not enough time', 'everything costs more than it should']),
  }

  const skills: Partial<Skills> = {}
  const add = (s: Skill, base: number) => (skills[s] = Math.round(Math.min(100, Math.max(5, r.normal(base, 15)))))
  const sm = r.int(3, 10)
  add('charisma', 40)
  if (['engineer', 'founder'].includes(role) || ['ai', 'devtools', 'infra', 'data'].includes(industry)) add('engineering', 55 + seniority * 8)
  if (['sales', 'enterprise', 'saas'].includes(industry) || role === 'salesperson') add('sales', 50 + seniority * 8)
  if (['marketing', 'consumer', 'media', 'social'].includes(industry) || role === 'marketer') add('marketing', 50 + seniority * 8)
  if (industry === 'design') add('design', 60 + seniority * 6)
  if (role === 'founder' || seniority >= 3) add('leadership', 50 + seniority * 6)
  if (industry === 'finance' || industry === 'venture') add('finance', 55 + seniority * 6)
  if (role === 'founder' || role === 'engineer') add('product', 45 + seniority * 5)

  const personality = { warmth: r.int(1, 10), skepticism: r.int(1, 10), energy: r.int(1, 10), humor: r.int(1, 10), ego: r.int(1, 10) }
  const tech2 = tech || role === 'founder' || role === 'engineer' || role === 'investor'
  const look = randomLook(`${key}|look`, { tech: tech2 ? 0.8 : 0.3, formal: industry === 'law' || industry === 'finance' || role === 'banker' ? 0.9 : role === 'investor' ? 0.4 : 0.15 })
  if (role === 'barista' || role === 'cook' || role === 'waiter' || role === 'bartender') {
    look.top = 'apron'
    look.topColor2 = '#f2f0ea'
  }
  if (role === 'officer' || role === 'guard') {
    look.top = 'suit'
    look.topColor = '#23324a'
    look.topColor2 = '#23324a'
    look.hat = role === 'officer' ? 'cap' : 'none'
    look.hatColor = '#23324a'
  }
  if (investor && role !== 'partner' && r.chance(0.6)) {
    look.top = 'vest'
    look.topColor = r.pick(['#2f3b52', '#46556f', '#1f2228', '#6b7a90'])
  }
  const greetings = [
    `Hey, I'm ${first}.`,
    `Oh, hi! ${first}. ${title.split(' at ')[0]}.`,
    `${first}. What's up?`,
    `Hi there — ${first}. Do I know you from somewhere?`,
    `Yo. ${first}.`,
  ]
  return {
    key,
    name,
    age: Math.max(19, Math.min(78, age)),
    look,
    role,
    title,
    employer,
    industry,
    seniority,
    netWorth,
    income,
    smarts: sm,
    personality,
    quirk: r.pick(QUIRKS),
    interests: r.shuffle([...INTERESTS]).slice(0, 3),
    skills,
    investor,
    buyer,
    hire,
    greeting: r.pick(greetings),
  }
}

/** One-line summary for lists and the model. */
export const npcLine = (n: NpcProfile) => `${n.name}, ${n.age}, ${n.title}`

/** The founders a new character can start as: always the same person, by id. */
export interface FounderCard {
  id: string
  name: string
  age: number
  /** Plain label for the create screen: "the builder". */
  title: string
  look: Look
}

const founderProfiles = new Map<string, NpcProfile>()

/** Who a founder is (name, title, look). The page and the server build the same person. */
export function founder(id: string): NpcProfile | null {
  const c = NAMED[`n|${id}`]
  if (!c) return null
  let p = founderProfiles.get(id)
  if (!p) founderProfiles.set(id, (p = namedProfile(`n|${id}`, c, { role: 'founder' })))
  return p
}

export const isFounderId = (v: unknown): v is string => typeof v === 'string' && !!NAMED[`n|${v}`]

/** In create-screen order: Yedhu, Sumedh, Atharv. */
export const FOUNDERS: FounderCard[] = ['yedhu', 'sumedh', 'atharv'].map((id) => {
  const p = founder(id)!
  return { id, name: p.name, age: p.age, title: p.title, look: p.look }
})
