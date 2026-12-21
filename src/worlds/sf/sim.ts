// The tycoon's rules: what a founder's hour of work builds, what a company earns and spends in a
// day, how users and customers arrive and leave, what investors think it is worth, and what
// happens when the money runs out. Pure functions over the shared model: the server runs them,
// the page uses them to preview numbers.

import { type Rng, rng } from '../../engine/math'
import type { Company, Competitor, Deal, Employee, Player, Skill, Thesis } from '../../shared/model'
import { blankSkills, levelOf } from '../../shared/model'
import { itemDef } from './items'

export const START_CASH = 12_000
export const START_SALARY = 0
/** Per game hour awake: a full tank of energy lasts about 65 game hours (16 real minutes), a full stomach about 55. */
export const DRAIN = { energy: 1.5, fullness: 1.8 }

export function newPlayer(id: string, name: string, look: Player['look'], now: number, day: number, start: { founder?: string; map?: string; x?: number; y?: number } = {}): Player {
  return {
    id,
    name,
    look,
    created: now,
    companyId: null,
    cash: START_CASH,
    salary: START_SALARY,
    energy: 80,
    fullness: 55,
    mood: 70,
    health: 90,
    xp: blankSkills(),
    items: [{ id: 'snacks', qty: 2 }],
    wearing: [],
    laptop: 1,
    vehicle: null,
    home: null,
    memberships: {},
    story: { step: 0, flags: {} },
    pos: { map: start.map ?? 'sfo', x: start.x ?? 6 * 32 + 16, y: start.y ?? 9 * 32 + 20 },
    billedDay: day,
    stats: {},
    jail: null,
    offers: [],
    contacts: [],
    scouting: [],
    dead: false,
    lastSeen: now,
    founder: start.founder,
    storyStats: { runway: 4, reputation: 50, team: 1, quality: 0, friends: 70 },
    boss: null,
    endingsSeen: [],
  }
}

export const skillLevel = (p: Player, s: Skill): number => {
  let lvl = levelOf(p.xp[s] ?? 0)
  for (const w of p.wearing) lvl += itemDef(w)?.wear?.boost?.[s] ? Math.round(itemDef(w)!.wear!.boost![s]! / 4) : 0
  return lvl
}

/** A company from a founder's plan and the judge's read of it. */
export function newCompany(id: string, founder: Player, name: string, oneLiner: string, idea: string, thesis: Thesis, day: number): Company {
  const code = rng(id)
  return {
    id,
    name,
    oneLiner,
    idea,
    thesis,
    founders: [founder.id],
    founderNames: [founder.name],
    created: day,
    inviteCode: Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[code.int(0, 31)]).join(''),
    stage: 'building',
    cash: 0,
    raised: 0,
    postMoney: 0,
    founderPct: 100,
    rounds: [],
    product: { version: 0, progress: 0, needed: Math.max(2, Math.round(thesis.buildDays * 0.45)), quality: 30, launched: false, launchDay: null, features: [] },
    users: 0,
    paying: 0,
    customers: 0,
    mrr: 0,
    pipeline: 0,
    marketing: { budget: 0, reach: 0, until: 0 },
    employees: [],
    office: null,
    seats: 0,
    rent: 0,
    morale: 75,
    hype: 10,
    reputation: 50,
    fraud: 0,
    lawsuits: [],
    competitors: [],
    focus: null,
    history: [],
    log: [{ day, text: `${founder.name} founded ${name}.` }],
    simDay: day,
    age: 0,
    underwater: 0,
    valuation: 0,
    ipo: null,
  }
}

export interface Burn {
  salaries: number
  rent: number
  cloud: number
  marketing: number
  tools: number
  debt: number
  total: number
}

/** Monthly costs. */
export function burnOf(c: Company): Burn {
  // A garage-stage company (no money in, no staff, no lease) runs on free tiers and the founders' laptops.
  if (c.raised === 0 && c.employees.length === 0 && !c.office && c.users < 500) return { salaries: 0, rent: 0, cloud: 0, marketing: 0, tools: 0, debt: 0, total: 0 }
  const salaries = c.employees.reduce((s, e) => s + e.salary, 0) / 12
  const rent = c.rent
  const cloud = Math.round(150 + c.users * 0.015 + c.customers * 40 + (c.thesis.category.toLowerCase().includes('ai') ? c.users * 0.03 + 800 : 0))
  const marketing = c.marketing.budget
  const tools = 120 * (c.employees.length + c.founders.length)
  const debt = Number(c.log.find((l) => l.text.startsWith('DEBT:'))?.text.split(':')[1] ?? 0)
  const total = salaries + rent + cloud + marketing + tools + debt
  return { salaries, rent, cloud, marketing, tools, debt, total }
}

/** What the company is worth now: the last round, or a multiple of revenue once it has some. */
export function valuationOf(c: Company): number {
  if (c.stage === 'dead') return 0
  const arr = c.mrr * 12
  const h = c.history
  const prev = h.length > 30 ? h[h.length - 31]!.mrr : h[0]?.mrr ?? 0
  const growth = prev > 0 ? Math.min(3, Math.max(-0.5, c.mrr / prev - 1)) : 0
  const multiple = Math.min(40, Math.max(4, 10 + growth * 20 + (c.hype - 50) / 10 + (c.thesis.category.toLowerCase().includes('ai') ? 6 : 0)))
  const fromRevenue = arr * multiple
  const fromIdea = c.rounds.length ? 0 : c.product.launched ? 1_500_000 + c.users * 40 : 0
  const ipo = c.ipo ? c.ipo.price * 100_000_000 * (1 + growth) : 0
  return Math.round(Math.max(c.postMoney, fromRevenue, fromIdea, ipo))
}

/** Months the money lasts at the current burn, net of revenue. */
export function runwayMonths(c: Company): number {
  const net = burnOf(c).total - c.mrr
  if (net <= 0) return Infinity
  return c.cash / net
}

/** A fair price for the next round, from traction: what investors anchor on (the model haggles around it). */
export function fairPostMoney(c: Company): number {
  const arr = c.mrr * 12
  const base = c.raised < 1_000_000 ? 6_000_000 : c.raised < 5_000_000 ? 18_000_000 : c.raised < 25_000_000 ? 60_000_000 : 200_000_000
  const traction = arr * (c.raised < 5_000_000 ? 25 : 15)
  const idea = (c.thesis.score / 60) * (1 + c.hype / 100) * (c.product.launched ? 1.4 : 1)
  return Math.round(Math.max(base * idea, traction, c.postMoney * 1.15) / 100_000) * 100_000
}

export const roundName = (raisedBefore: number): string =>
  raisedBefore < 1_000_000 ? 'Pre-seed' : raisedBefore < 5_000_000 ? 'Seed' : raisedBefore < 25_000_000 ? 'Series A' : raisedBefore < 80_000_000 ? 'Series B' : raisedBefore < 250_000_000 ? 'Series C' : 'Series D'

// ---------------------------------------------------------------- the founder's own hours

export type WorkPlace = 'office' | 'coworking' | 'home' | 'cafe' | 'park' | 'hacker_house' | 'other'
const PLACE_FACTOR: Record<WorkPlace, number> = { office: 1.25, coworking: 1.15, home: 1, cafe: 1.05, park: 0.75, hacker_house: 1.2, other: 0.85 }

/** One game hour of building the product: engineering days done and the experience earned. */
export function founderWorkHour(c: Company, p: Player, where: WorkPlace): { days: number; xp: Partial<Record<Skill, number>>; energy: number } {
  const eng = skillLevel(p, 'engineering')
  const laptop = p.laptop || 1
  const tired = p.energy < 20 ? 0.5 : p.energy < 40 ? 0.8 : 1
  const focus = c.focus?.area === 'product' ? c.focus.boost : 1
  const days = 0.3 * (1 + eng * 0.1) * laptop * PLACE_FACTOR[where] * tired * focus
  return { days, xp: { engineering: 14, product: 6 }, energy: -3 }
}

/** Applies work to the product; returns a line if a new version shipped internally. */
export function addProgress(c: Company, days: number, design = 0): string | null {
  if (c.stage === 'dead') return null
  c.product.progress += days
  if (c.product.progress < c.product.needed) return null
  c.product.progress -= c.product.needed
  c.product.version++
  c.product.quality = Math.min(98, c.product.quality + 10 + design * 0.08 + (c.product.version === 1 ? 10 : 0))
  c.product.needed = Math.max(2, Math.round(c.thesis.buildDays * 0.45 * (0.6 + c.product.version * 0.35)))
  return c.product.version === 1 ? `The first version of ${c.name} is ready to launch.` : `${c.name} v${c.product.version} shipped: quality ${Math.round(c.product.quality)}.`
}

// ---------------------------------------------------------------- a company's day

export interface DayResult {
  log: string[]
  news: string[]
  /** Employees who quit. */
  quit: string[]
  /** A rival sued us. */
  sued?: { by: string; claim: string; damages: number }
  investigate?: boolean
  died?: string
}

/** Runs one game day of a company: product, users, revenue, costs, morale, rivals. */
export function simulateDay(c: Company, day: number, comfort: number): DayResult {
  const out: DayResult = { log: [], news: [], quit: [] }
  if (c.stage === 'dead' || c.stage === 'public') {
    if (c.stage === 'public') c.mrr *= 1.004
    c.valuation = valuationOf(c)
    return out
  }
  const r = rng(`${c.id}|${day}`)
  c.age++
  const t = c.thesis
  const seatsOk = c.seats >= c.employees.length + c.founders.length || c.employees.length === 0
  const focus = (area: string) => (c.focus && c.focus.until >= day && c.focus.area === area ? c.focus.boost : 1)
  // Team output.
  let eng = 0
  let sales = 0
  let mkt = 0
  let design = 0
  for (const e of c.employees) {
    const m = (e.morale / 70) * (seatsOk ? 1 : 0.75) * e.performance
    const de = ((e.skills.engineering ?? 0) / 100) * 1.1 * m * focus('product')
    const ds = ((e.skills.sales ?? 0) / 100) * m * focus('sales')
    const dm = ((e.skills.marketing ?? 0) / 100) * m * focus('marketing')
    eng += de
    sales += ds
    mkt += dm
    design += e.skills.design ?? 0
    e.contribution.eng += de
    e.contribution.sales += ds
    e.contribution.marketing += dm
    e.performance = Math.max(0.4, Math.min(1.6, e.performance + r.range(-0.06, 0.06) + (e.morale - 60) / 1000))
  }
  const shipped = addProgress(c, eng, design / Math.max(1, c.employees.length))
  if (shipped) out.log.push(shipped)

  // Customers and revenue.
  const share = Math.min(0.7, c.competitors.reduce((s, x) => s + x.share, 0))
  if (c.product.launched) {
    const q = c.product.quality / 100
    const ease = 1 - t.difficulty / 14
    if (t.customer === 'consumer' || t.customer === 'developer') {
      const organic = c.hype * 6 + c.reputation * 2
      const paid = c.marketing.until >= day ? c.marketing.reach : 0
      const viral = c.users * t.viral * 0.03 * q
      const fromTeam = mkt * 120
      const arrivals = (organic + paid + fromTeam) * q * ease * 0.18 * (1 - share) + viral
      const churn = c.users * Math.max(0.002, 0.012 - q * 0.01)
      c.users = Math.max(0, Math.round(c.users + arrivals * r.range(0.7, 1.3) - churn))
      const payRate = t.customer === 'developer' ? 0.05 : 0.035
      c.paying = Math.round(c.users * payRate * (0.6 + q * 0.8))
      c.mrr = Math.round(c.paying * t.price + c.customers * t.price * 20)
    } else {
      // Business customers come from deals the founders close in person and from sales hires.
      const closeChance = sales * 0.18 * ease * (0.5 + q) * (1 - share)
      if (r.chance(Math.min(0.9, closeChance))) {
        c.customers++
        out.log.push(`Your sales team closed a new customer.`)
      }
      if (c.customers > 0 && r.chance(c.customers * Math.max(0.001, 0.004 - q * 0.003))) {
        c.customers--
        out.log.push('A customer churned.')
      }
      c.users = Math.max(c.users, c.customers * 25)
      c.mrr = Math.round(c.customers * t.price + c.paying * 0)
    }
  }
  // Money.
  const burn = burnOf(c)
  const net = (c.mrr - burn.total) / 30
  c.cash = Math.round(c.cash + net)
  // Morale: perks, the office, crowding, momentum.
  const target = 55 + comfort * 0.6 + (c.mrr > 0 ? 5 : 0) + (seatsOk ? 0 : -15) + (c.cash < burn.total ? -15 : 0)
  c.morale = Math.round(c.morale + (target - c.morale) * 0.15)
  for (const e of c.employees) {
    e.morale = Math.round(Math.max(0, Math.min(100, e.morale + (c.morale - e.morale) * 0.2 + r.range(-3, 3))))
    if (e.morale < 25 && r.chance(0.15)) out.quit.push(e.key)
  }
  if (out.quit.length) {
    c.employees = c.employees.filter((e) => !out.quit.includes(e.key))
    out.log.push(`${out.quit.length === 1 ? 'An employee' : `${out.quit.length} employees`} quit over low morale.`)
  }
  c.hype = Math.max(0, Math.round(c.hype * 0.97 * 10) / 10)
  if (c.marketing.until < day) c.marketing.budget = 0
  // Rivals.
  if (c.product.launched && c.competitors.length < 3 && r.chance(0.04 + c.hype / 2000)) {
    const rival = makeRival(c, r)
    c.competitors.push(rival)
    out.log.push(`A rival appeared: ${rival.name}, ${rival.blurb}.`)
    out.news.push(`${rival.name} launches to take on ${c.name}`)
  }
  for (const rv of c.competitors) {
    rv.share = Math.min(0.35, Math.max(0.01, rv.share + r.range(-0.004, 0.008) * rv.strength / 5))
    rv.cash = Math.max(0, rv.cash - rv.cash * 0.01)
    if (r.chance(0.015 * rv.aggression)) {
      const move = r.pick(['raise', 'poach', 'price', 'attack', 'sue'] as const)
      if (move === 'raise') {
        const amt = Math.round(r.range(2, 30)) * 1_000_000
        rv.cash += amt
        rv.strength = Math.min(10, rv.strength + 1)
        out.news.push(`${rv.name} raises $${amt / 1_000_000}M to compete with ${c.name}`)
      } else if (move === 'poach' && c.employees.length) {
        const e = r.pick(c.employees)
        if (r.chance(0.4)) {
          c.employees = c.employees.filter((x) => x !== e)
          out.log.push(`${rv.name} poached ${e.name}.`)
        } else e.morale -= 10
      } else if (move === 'price') {
        rv.share += 0.03
        out.log.push(`${rv.name} cut prices. Growth will be harder this week.`)
      } else if (move === 'attack') {
        c.hype = Math.max(0, c.hype - 8)
        out.log.push(`${rv.name}'s CEO dunked on you on Y. Hype fell.`)
      } else if (move === 'sue' && !rv.sued && c.mrr > 20_000) {
        rv.sued = true
        out.sued = { by: rv.name, claim: r.pick(['patent infringement', 'trade secret theft', 'false advertising', 'poaching under contract']), damages: Math.round(c.mrr * r.range(2, 8)) }
      }
    }
  }
  // Fraud catches up.
  if (c.fraud > 20 && r.chance((c.fraud * c.fraud) / 60000)) out.investigate = true
  // Stage.
  if (c.product.launched && c.stage === 'building') c.stage = 'launched'
  if (c.mrr * 12 >= 1_000_000 && c.stage === 'launched') {
    c.stage = 'scaling'
    out.news.push(`${c.name} passes $1M in annual revenue`)
  }
  // Out of money.
  c.underwater = c.cash < 0 ? c.underwater + 1 : 0
  if (c.underwater > 3) {
    c.stage = 'dead'
    out.died = `${c.name} ran out of money.`
    out.news.push(`${c.name} shuts down after running out of cash`)
  }
  c.valuation = valuationOf(c)
  c.history.push({ day, cash: c.cash, mrr: c.mrr, users: c.users, burn: Math.round(burn.total), valuation: c.valuation })
  if (c.history.length > 120) c.history.shift()
  c.simDay = day
  for (const l of out.log) c.log.push({ day, text: l })
  if (c.log.length > 200) c.log.splice(0, c.log.length - 200)
  return out
}

function makeRival(c: Company, r: Rng): Competitor {
  const pre = ['Hyper', 'Better', 'Open', 'Super', 'Next', 'Smart', 'Rapid', 'Clear', 'True', 'Bright']
  const words = c.name.split(/\s+/)
  const name = r.chance(0.5) ? `${r.pick(pre)}${words[0]!.replace(/[^A-Za-z]/g, '').slice(0, 6)}` : `${words[0]!.replace(/[^A-Za-z]/g, '').slice(0, 5)}${r.pick(['ly', 'ify', 'io', 'hq', 'base'])}`
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    blurb: r.pick(['backed by a famous accelerator', 'run by ex-OpenMind researchers', 'cheaper and louder', 'a big-tech spinout', 'founded by your former coworker', 'with a celebrity investor']),
    strength: r.int(3, 8),
    cash: r.int(1, 15) * 1_000_000,
    aggression: r.range(0.5, 2),
    share: r.range(0.02, 0.08),
  }
}

// ---------------------------------------------------------------- deals

export function dealId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** Applies an accepted deal to the company. Returns a log line. */
export function applyDeal(c: Company, d: Deal, day: number, employee?: Employee): string {
  switch (d.kind) {
    case 'invest': {
      const before = c.raised
      const name = roundName(before)
      c.cash += d.amount
      c.raised += d.amount
      c.founderPct = Math.max(1, c.founderPct * (1 - d.amount / Math.max(d.amount, d.terms)))
      c.postMoney = Math.max(c.postMoney, d.terms)
      const last = c.rounds[c.rounds.length - 1]
      if (last && last.name === name && day - last.day <= 10) {
        last.amount += d.amount
        last.postMoney = Math.max(last.postMoney, d.terms)
        last.investors.push(d.from.name)
      } else c.rounds.push({ day, name, amount: d.amount, postMoney: d.terms, investors: [d.from.name] })
      c.hype = Math.min(100, c.hype + 6)
      c.valuation = valuationOf(c)
      return `${d.from.name} invested $${Math.round(d.amount).toLocaleString('en-US')} at a $${(d.terms / 1e6).toFixed(1)}M post-money valuation.`
    }
    case 'buy': {
      if (c.thesis.customer === 'consumer' || c.thesis.customer === 'developer') {
        c.users += Math.max(1, Math.round(d.amount / Math.max(1, c.thesis.price)))
        c.paying += Math.max(1, Math.round(d.amount / Math.max(1, c.thesis.price)))
        c.mrr += Math.round(d.amount)
      } else {
        c.customers++
        c.mrr += Math.round(d.amount)
      }
      c.reputation = Math.min(100, c.reputation + 1)
      return `${d.from.name} signed up: +$${Math.round(d.amount).toLocaleString('en-US')} a month.`
    }
    case 'hire': {
      if (employee) c.employees.push(employee)
      c.founderPct = Math.max(1, c.founderPct - d.terms)
      return `${d.from.name} joined as ${employee?.title ?? 'an employee'}.`
    }
    case 'loan': {
      c.cash += d.amount
      const monthly = Math.round((d.amount * (1 + d.terms / 100)) / 4)
      c.log.push({ day, text: `DEBT:${monthly}` })
      return `Borrowed $${d.amount.toLocaleString('en-US')} at ${d.terms}%.`
    }
    case 'acquire': {
      c.stage = 'public'
      c.cash += d.amount
      return `${d.from.name} acquired ${c.name} for $${(d.amount / 1e6).toFixed(0)}M.`
    }
    default:
      return `${d.from.name}: ${d.note}`
  }
}

/** IPO readiness: what's missing. */
export function ipoGaps(c: Company): string[] {
  const gaps: string[] = []
  if (c.mrr * 12 < 50_000_000) gaps.push('$50M in annual revenue')
  if (valuationOf(c) < 1_000_000_000) gaps.push('a $1B valuation')
  if (c.employees.length < 25) gaps.push('25 employees')
  if (c.fraud > 15) gaps.push('clean books (your fraud risk is too high)')
  if (c.lawsuits.some((l) => l.status === 'filed')) gaps.push('no open lawsuits')
  return gaps
}

/** Personal needs drain per game hour awake. */
export function drainHour(p: Player): void {
  p.energy = Math.max(0, p.energy - DRAIN.energy)
  p.fullness = Math.max(0, p.fullness - DRAIN.fullness)
  const target = 50 + (p.fullness > 30 ? 10 : -20) + (p.energy > 25 ? 5 : -20) + (p.health > 50 ? 5 : -15)
  p.mood = Math.round(Math.max(0, Math.min(100, p.mood + (target - p.mood) * 0.05)))
  if (p.fullness <= 0) p.health = Math.max(0, p.health - 1.5)
  if (p.energy <= 0) p.health = Math.max(0, p.health - 1)
}
