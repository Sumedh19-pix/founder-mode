// Small jobs and the quick loan: the way a founder with no personal cash earns a little back.
// Each job pays a little, takes game hours and costs energy. The loan costs reputation and a
// favour. Pure data, so the server applies it and the tests can check it.
import type { Skill } from '../../shared/model'

export interface Gig {
  id: string
  name: string
  blurb: string
  /** Pay in USD. */
  pay: number
  /** Game hours the job takes. */
  hours: number
  /** Energy change (negative: the job tires you). */
  energy: number
  mood: number
  xp: Partial<Record<Skill, number>>
  /** Selling old gear can be done once per game day. */
  oncePerDay?: boolean
}

/** Personal cash under this amount shows the "low on cash" hint. */
export const LOW_CASH = 60

export const GIGS: Gig[] = [
  { id: 'cafe_shift', name: 'Cafe shift', blurb: 'Steam milk and wipe tables at a neighborhood cafe.', pay: 55, hours: 3, energy: -20, mood: -2, xp: { charisma: 4 } },
  { id: 'delivery', name: 'Delivery', blurb: 'Carry DoorDosh orders around on a bike.', pay: 42, hours: 2, energy: -14, mood: 0, xp: { charisma: 3 } },
  { id: 'tutoring', name: 'Tutoring', blurb: 'Help a kid with algebra for two hours.', pay: 75, hours: 2, energy: -6, mood: 2, xp: { leadership: 3 } },
  { id: 'sell_gear', name: 'Sell old gear', blurb: 'Sell an old gadget or spare headphones. Once a day.', pay: 60, hours: 1, energy: -3, mood: -1, xp: {}, oncePerDay: true },
]

export const gigById = (id: string): Gig | undefined => GIGS.find((g) => g.id === id)

/** Quick loan: cash now, paid for with reputation and a favour. One per game day. */
export const QUICK_LOAN = { amount: 120, reputation: -4 }

/** One short hint on where to earn money, shown when personal cash is low. */
export const LOW_CASH_HINT = 'Low on cash? Open Phone → Gigs to earn (cafe shift, delivery, tutoring, sell old gear), or Bank for a quick loan.'
