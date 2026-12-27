// Hiring and fundraising spots, daily rosters, and the exact requirements for a candidate or an
// investor to say yes. Pure and shared by the server, the maps, the phone apps and the tests, so
// the refusal line a player reads is the same rule the server enforces.

import { money } from '../../engine/math'
import type { Company, Player, Skill } from '../../shared/model'
import type { Building } from './city'
import type { NpcProfile } from './npcs'
import { fairPostMoney, skillLevel } from './sim'

export type OpportunityKind = 'hire' | 'investor'

/** Places where a player can find candidates. Every one gets a fresh pool each day. */
export const HIRING_KINDS = new Set(['office', 'startup_loft', 'cafe', 'coworking', 'recruiter', 'hacker_house', 'climbing'])

/** Places where a player can find an investor. Every one gets at least one investor each day. */
export const INVESTOR_KINDS = new Set(['vc_firm', 'accelerator'])

export function isHiringSpot(b: Building): boolean {
  return HIRING_KINDS.has(b.kind) || b.tags.includes('hiring')
}

export function isInvestorSpot(b: Building): boolean {
  return INVESTOR_KINDS.has(b.kind) || b.tags.includes('investors') || b.tags.includes('investor_dinner')
}

/**
 * The daily people in a hiring or investor spot, best first. A hiring spot always starts with
 * three candidates; an investor spot always starts with at least one investor. The day salt in
 * maps.ts changes these people every game day.
 */
export function spotRoster(b: Building): [string, number][] | null {
  if (b.kind === 'vc_firm') return [['receptionist', 1], ['investor', 4]]
  if (b.kind === 'accelerator') return [['receptionist', 1], ['investor', 4], ['partner', 1]]
  if (b.tags.includes('investor_dinner')) {
    if (b.kind === 'hotel') return [['receptionist', 1], ['investor', 4], ['executive', 1]]
    return [['waiter', 2], ['investor', 4], ['executive', 1]]
  }
  switch (b.kind) {
    case 'coworking':
      return [['receptionist', 1], ['candidate', 3], ['founder', 2], ['engineer', 2]]
    case 'office':
    case 'startup_loft':
      return [['receptionist', 1], ['candidate', 3]]
    case 'cafe':
      return [['barista', 1], ['candidate', 3], ['customer', 3], ['founder', 1], ['investor', 1]]
    case 'recruiter':
      return [['receptionist', 1], ['candidate', 3], ['recruiter', 1]]
    case 'hacker_house':
      return [['candidate', 3], ['founder', 2], ['engineer', 1]]
    case 'climbing':
      return [['trainer', 1], ['candidate', 3], ['engineer', 1], ['founder', 1]]
    default:
      return isHiringSpot(b) ? [['candidate', 3], ['customer', 2]] : null
  }
}

export interface Requirement {
  key: string
  label: string
  ok: boolean
  /** Exact line shown to the player, e.g. "Needs Product 40 or more. You are at 31." */
  line: string
  /** What to do about it when it is not met. */
  fix?: string
}

export interface RequirementCheck {
  ok: boolean
  requirements: Requirement[]
  /** Exact lines for a refusal note, one per unmet requirement. */
  reasons: string[]
}

const need = (key: string, label: string, ok: boolean, needed: string, at: string, fix: string): Requirement => ({
  key,
  label,
  ok,
  line: `Needs ${needed}. ${at}`,
  fix: ok ? undefined : fix,
})

export const isIncorporated = (c: Company | null): boolean => !!c?.log.some((l) => l.text.includes('incorporated'))

export const FIRST_RAISE_USERS = 25
export const FIRST_RAISE_CUSTOMERS = 1
export const FIRST_RAISE_MRR = 100

/** Traction a company needs for its next raise. By the time the story asks, missions give this. */
export function tractionNeed(c: Company): { users: number; customers: number; mrr: number; stage: string } {
  if (c.raised < 1_000_000) return { users: FIRST_RAISE_USERS, customers: FIRST_RAISE_CUSTOMERS, mrr: FIRST_RAISE_MRR, stage: 'first raise' }
  if (c.raised < 5_000_000) return { users: 100, customers: 5, mrr: 1_000, stage: 'seed' }
  return { users: 300, customers: 10, mrr: 10_000, stage: 'growth' }
}

/** Exact hiring requirements for a candidate. First hire is reachable in chapter 3. */
export function evaluateHire(npc: NpcProfile, p: Player, c: Company | null): RequirementCheck {
  const requirements: Requirement[] = []
  if (!c) {
    requirements.push(need('company', 'Company', false, 'a company first', 'You do not have one yet.', 'Sit at a coffee shop table and plan your company first.'))
    return { ok: false, requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
  }
  if (!npc.hire?.open || !npc.hire.salary) {
    requirements.push(need('open', 'Open to work', false, 'someone open to work', 'They are happy where they are.', 'Talk to a candidate at a pink HIRE spot: offices, cafes, coworking spaces, recruiting firms, hacker houses or the climbing gym.'))
    return { ok: false, requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
  }
  const team = c.employees.length
  const leadershipNeed = team >= 3 ? 2 : 1
  const leadership = skillLevel(p, 'leadership')
  const productNeed = 30 + Math.min(30, team * 5)
  const product = Math.round(c.product.quality)
  const month = Math.ceil(npc.hire.salary / 12 / 100) * 100 || 1
  const available = Math.max(0, Math.round(c.cash + p.cash))
  requirements.push(
    need('leadership', 'Leadership', leadership >= leadershipNeed, `Leadership Lv ${leadershipNeed} or more`, `You are at Lv ${leadership}.`, `Hold a planning meeting, hire or read a leadership book in Phone → Amazin.`),
    need('product', 'Product', product >= productNeed, `Product ${productNeed} or more`, `You are at ${product}.`, `Ship a new version: choose “Work on product” at a desk or cafe table.`),
    need('cash', 'Cash', available >= month, `${money(month)} for the first month's salary`, `You have ${money(available)} in company cash and savings.`, `Move savings into the company in Phone → Bank, or raise money first.`),
  )
  return { ok: requirements.every((r) => r.ok), requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
}

/** Exact investor requirements. A normal early pitch with traction is accepted. */
export function evaluateInvest(npc: NpcProfile, p: Player, c: Company | null): RequirementCheck {
  const requirements: Requirement[] = []
  if (!npc.investor) {
    requirements.push(need('investor', 'Investor', false, 'an investor', 'This person does not write cheques.', 'Go to a cyan INVESTOR spot on the map: a VC firm, Why Combinator, a fine restaurant or The Rosebud.'))
    if (!c) requirements.unshift(need('company', 'Company', false, 'a company first', 'You do not have one yet.', 'Sit at a coffee shop table and plan your company first.'))
    return { ok: false, requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
  }
  if (!c) {
    requirements.push(need('company', 'Company', false, 'a company first', 'You do not have one yet.', 'Sit at a coffee shop table and plan your company first.'))
    return { ok: false, requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
  }
  const incorporated = isIncorporated(c)
  const productNeed = 40
  const product = Math.round(c.product.quality)
  const traction = tractionNeed(c)
  const hasTraction = c.users >= traction.users || c.customers >= traction.customers || c.mrr >= traction.mrr
  const fundraisingNeed = c.raised >= 1_000_000 ? 2 : 1
  const fundraising = skillLevel(p, 'fundraising')
  requirements.push(
    need('incorporated', 'Incorporated', incorporated, 'an incorporated company', incorporated ? 'You are incorporated.' : 'You are not incorporated yet.', 'Open Phone → Atlas and incorporate ($500), or visit the City Hall clerk.'),
    need('product', 'Product', product >= productNeed, `Product ${productNeed} or more`, `You are at ${product}.`, 'Ship version 1 (and version 2 if needed) at a desk or cafe table.'),
    need('traction', 'Traction', hasTraction, `traction (${traction.users}+ users, ${traction.customers}+ customers, or ${money(traction.mrr)} MRR)`, `You have ${c.users} users, ${c.customers} customers and ${money(c.mrr)} MRR.`, 'Talk to customers, run ads in Phone → Ads and ship versions to grow users, customers and MRR.'),
    need('fundraising', 'Fundraising', fundraising >= fundraisingNeed, `Fundraising Lv ${fundraisingNeed} or more`, `You are at Lv ${fundraising}.`, 'Pitch investors or read a fundraising book in Phone → Amazin.'),
  )
  return { ok: requirements.every((r) => r.ok), requirements, reasons: requirements.filter((r) => !r.ok).map((r) => r.line) }
}

/** A pitch is decent at 50+. Short demands or no case fail; real numbers and a clear ask pass. */
export const PITCH_MIN_QUALITY = 50

export function pitchQuality(said: string, npc: NpcProfile): number {
  const t = said.toLowerCase()
  let q = 55
  if (t.length >= 60) q += 8
  if (t.length >= 140) q += 4
  if (/\d/.test(t)) q += 8
  if (/\b(mrr|users|customers|revenue|growth|traction|launched|live|paying|pilot|product)\b/.test(t)) q += 7
  if (npc.investor && /\b(round|raise|invest|check|valuation|term sheet|pre-seed|seed|series a)\b/.test(t)) q += 4
  if (t.trim().length < 8) q -= 20
  return Math.max(0, Math.min(100, q))
}

/** A sensible opening offer from an investor's real cheque range. */
export function firstInvestAmount(npc: NpcProfile, _c: Company): number {
  if (!npc.investor) return 0
  const [lo, hi] = npc.investor.check
  const mid = Math.round((lo + hi) / 2 / 1000) * 1000
  return Math.max(lo, Math.min(hi, mid))
}

export function fairInvestValuation(_npc: NpcProfile, c: Company, amount: number): number {
  const fair = fairPostMoney(c)
  const post = Math.round(fair / 50_000) * 50_000
  return Math.max(post, amount * 4)
}

/** A better second offer: 50% more money, up to the investor's top cheque, and a better valuation. */
export function improvedInvestOffer(previous: { amount: number; terms: number }, npc: NpcProfile, c: Company): { amount: number; terms: number; improved: boolean } {
  if (!npc.investor) return { ...previous, improved: false }
  const [lo, hi] = npc.investor.check
  const amount = Math.max(lo, Math.min(hi, Math.round((previous.amount * 1.5) / 1000) * 1000))
  const fair = fairPostMoney(c)
  const cap = Math.round((fair * 1.8) / 50_000) * 50_000
  const better = Math.round(((amount > previous.amount ? previous.terms * 1.1 : previous.terms) || fair) / 50_000) * 50_000
  const terms = Math.max(previous.terms, amount * 4, Math.min(cap, better))
  return { amount, terms, improved: amount > previous.amount || terms > previous.terms }
}

export const skillName = (s: Skill): string => s.charAt(0).toUpperCase() + s.slice(1)
