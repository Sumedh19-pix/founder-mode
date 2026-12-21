// Everything with a price: coffee and burritos, gym memberships, Patagucci vests, laptops, cars,
// lawyers, billboards. Effects are what using it does to you (energy, fullness, mood, health,
// skill experience); `company` items are paid from the company's account.

import type { Skill } from '../../shared/model'

export type ItemKind = 'food' | 'drink' | 'membership' | 'wear' | 'laptop' | 'vehicle' | 'book' | 'ticket' | 'service' | 'campaign' | 'collectible' | 'consumable' | 'stay'

export interface ItemDef {
  id: string
  name: string
  price: number
  kind: ItemKind
  /** One emoji-free word for the icon painter. */
  icon?: string
  energy?: number
  fullness?: number
  mood?: number
  health?: number
  xp?: Partial<Record<Skill, number>>
  /** Membership length in game days. */
  days?: number
  /** Worn items change the look and lift a skill while worn. */
  wear?: { slot: 'top' | 'shoes' | 'hat' | 'glasses' | 'extra'; patch: Record<string, unknown>; boost?: Partial<Record<Skill, number>> }
  /** Laptops: work speed multiplier. */
  speed?: number
  /** Paid by the company, not the player. */
  company?: boolean
  note?: string
  /** Kept in the inventory (consumed later) rather than used on the spot. */
  keep?: boolean
}

export const ITEMS: ItemDef[] = [
  // coffee and snacks
  { id: 'latte', name: 'Oat milk latte', price: 7, kind: 'drink', energy: 18, mood: 3 },
  { id: 'drip', name: 'Drip coffee', price: 4, kind: 'drink', energy: 12 },
  { id: 'matcha', name: 'Iced matcha', price: 8, kind: 'drink', energy: 14, mood: 4 },
  { id: 'boba', name: 'Brown sugar boba', price: 7, kind: 'drink', energy: 6, fullness: 8, mood: 8 },
  { id: 'smoothie', name: 'Protein smoothie', price: 14, kind: 'drink', energy: 10, fullness: 15, health: 2 },
  { id: 'energy_drink', name: 'Energy drink', price: 4, kind: 'drink', energy: 25, health: -2, keep: true },
  { id: 'croissant', name: 'Croissant', price: 6, kind: 'food', fullness: 12, mood: 3 },
  { id: 'avocado_toast', name: 'Avocado toast', price: 16, kind: 'food', fullness: 22, mood: 5 },
  { id: 'cookie', name: 'Cookie', price: 4, kind: 'food', fullness: 6, mood: 4 },
  { id: 'sourdough', name: 'Sourdough loaf', price: 9, kind: 'food', fullness: 25, keep: true },
  { id: 'sandwich', name: 'Deli sandwich', price: 13, kind: 'food', fullness: 35 },
  { id: 'snacks', name: 'Snacks', price: 6, kind: 'food', fullness: 12, keep: true },
  { id: 'soylent', name: 'Meal-replacement shake', price: 4, kind: 'food', fullness: 30, mood: -2, keep: true },
  // meals
  { id: 'burrito', name: 'Mission burrito', price: 14, kind: 'food', fullness: 60, mood: 8, energy: -5 },
  { id: 'tacos', name: 'Tacos al pastor', price: 12, kind: 'food', fullness: 45, mood: 6 },
  { id: 'horchata', name: 'Horchata', price: 4, kind: 'drink', mood: 3, fullness: 5 },
  { id: 'lunch_bowl', name: 'Grain bowl', price: 18, kind: 'food', fullness: 45, health: 2 },
  { id: 'dinner', name: 'Dinner', price: 45, kind: 'food', fullness: 70, mood: 10 },
  { id: 'ramen', name: 'Ramen', price: 19, kind: 'food', fullness: 55, mood: 7 },
  { id: 'pizza_slice', name: 'Pizza slice', price: 6, kind: 'food', fullness: 25, mood: 3 },
  { id: 'tasting_menu', name: 'Tasting menu', price: 380, kind: 'food', fullness: 80, mood: 20, note: 'Bring an investor: dinners make them like you.' },
  { id: 'wine_pairing', name: 'Wine pairing', price: 220, kind: 'drink', mood: 15, energy: -10 },
  { id: 'beer', name: 'Pint', price: 9, kind: 'drink', mood: 8, energy: -4 },
  { id: 'cocktail', name: 'Cocktail', price: 18, kind: 'drink', mood: 10, energy: -5 },
  { id: 'mocktail', name: 'Mocktail', price: 12, kind: 'drink', mood: 5 },
  { id: 'clam_chowder', name: 'Clam chowder in a bread bowl', price: 15, kind: 'food', fullness: 55, mood: 8 },
  { id: 'crab', name: 'Dungeness crab', price: 55, kind: 'food', fullness: 50, mood: 12 },
  { id: 'oysters', name: 'Half dozen oysters', price: 32, kind: 'food', fullness: 20, mood: 10 },
  { id: 'cheese_plate', name: 'Cheese plate', price: 28, kind: 'food', fullness: 30, mood: 8 },
  { id: 'hot_fudge_sundae', name: 'Hot fudge sundae', price: 16, kind: 'food', fullness: 25, mood: 12 },
  { id: 'garlic_fries', name: 'Garlic fries', price: 12, kind: 'food', fullness: 30, mood: 8 },
  { id: 'groceries_week', name: 'A week of groceries', price: 140, kind: 'food', fullness: 30, keep: false, note: 'Fills your fridge: meals at home cost nothing for 7 days.', days: 7 },
  { id: 'meal_kit', name: 'Meal kit', price: 70, kind: 'food', fullness: 40, mood: 4 },
  { id: 'melatonin', name: 'Melatonin', price: 9, kind: 'consumable', energy: 0, keep: true, note: 'Your next sleep restores more.' },
  // memberships and classes
  { id: 'gym_day', name: 'Day pass', price: 40, kind: 'ticket', note: 'Work out here today.' },
  { id: 'gym_month', name: 'Equilibrium membership', price: 260, kind: 'membership', days: 30, note: 'Work out any day: health, energy and mood.' },
  { id: 'climb_day', name: 'Climbing day pass', price: 32, kind: 'ticket' },
  { id: 'climb_month', name: 'Climbing membership', price: 120, kind: 'membership', days: 30 },
  { id: 'yoga_class', name: 'Yoga class', price: 30, kind: 'ticket', mood: 12, health: 3, energy: 5 },
  { id: 'desk_day', name: 'Coworking day pass', price: 35, kind: 'ticket', note: 'A desk for today: work faster, meet founders.' },
  { id: 'desk_month', name: 'Coworking membership', price: 450, kind: 'membership', days: 30, company: true, note: 'Desks for your team without an office.' },
  { id: 'cover', name: 'Club cover', price: 25, kind: 'ticket', mood: 10, energy: -10 },
  { id: 'museum_ticket', name: 'Museum ticket', price: 30, kind: 'ticket', mood: 10, xp: { design: 15 } },
  { id: 'ballgame_ticket', name: 'Ballgame ticket', price: 45, kind: 'ticket', mood: 15 },
  { id: 'concert_ticket', name: 'Concert ticket', price: 110, kind: 'ticket', mood: 20, energy: -10 },
  { id: 'tower_ticket', name: 'Tower ticket', price: 10, kind: 'ticket', mood: 8 },
  { id: 'hotel_night', name: 'Hotel night', price: 420, kind: 'stay', note: 'Sleep here tonight.' },
  { id: 'souvenir', name: 'I ♥ SF hoodie', price: 35, kind: 'wear', wear: { slot: 'top', patch: { top: 'hoodie', topColor: '#c8463a' } } },
  // clothes
  { id: 'vest', name: 'Patagucci fleece vest', price: 159, kind: 'wear', wear: { slot: 'top', patch: { top: 'vest', topColor: '#2f3b52', topColor2: '#7aa6d6' }, boost: { fundraising: 8 } }, note: 'The finance-bro uniform. Investors trust it.' },
  { id: 'hoodie', name: 'Company hoodie', price: 75, kind: 'wear', wear: { slot: 'top', patch: { top: 'hoodie', topColor: '#1f2228' }, boost: { engineering: 3, leadership: 2 } } },
  { id: 'wool_sneakers', name: 'Allbirbs wool runners', price: 110, kind: 'wear', wear: { slot: 'shoes', patch: { shoes: 'wool', shoeColor: '#8a8f99' }, boost: { charisma: 2 } } },
  { id: 'suit', name: 'Tailored suit', price: 1400, kind: 'wear', wear: { slot: 'top', patch: { top: 'suit', topColor: '#23283a', topColor2: '#8c1f2b' }, boost: { sales: 6, fundraising: 4 } }, note: 'Enterprise buyers like a suit. Founders laugh.' },
  { id: 'cap', name: 'Startup cap', price: 30, kind: 'wear', wear: { slot: 'hat', patch: { hat: 'cap', hatColor: '#1f3b5a' } } },
  { id: 'sunglasses', name: 'Sunglasses', price: 180, kind: 'wear', wear: { slot: 'glasses', patch: { glasses: 'sun' }, boost: { charisma: 3 } } },
  { id: 'backpack', name: 'Laptop backpack', price: 120, kind: 'wear', wear: { slot: 'extra', patch: { extras: ['backpack'] } } },
  { id: 'helmet', name: 'Bike helmet', price: 70, kind: 'wear', wear: { slot: 'hat', patch: { hat: 'helmet', hatColor: '#e6c26a' } } },
  // tech
  { id: 'laptop_air', name: 'PearBook Air', price: 1199, kind: 'laptop', speed: 1.25 },
  { id: 'laptop_pro', name: 'PearBook Pro', price: 2499, kind: 'laptop', speed: 1.55 },
  { id: 'laptop_max', name: 'PearBook Pro Max', price: 4299, kind: 'laptop', speed: 1.9 },
  { id: 'phone', name: 'Pear Phone', price: 999, kind: 'collectible', mood: 5 },
  { id: 'airpods', name: 'PearPods', price: 249, kind: 'wear', wear: { slot: 'extra', patch: { extras: ['airpods'] }, boost: { engineering: 1 } } },
  { id: 'monitor', name: 'Studio monitor', price: 1599, kind: 'laptop', speed: 0.15, note: 'Adds to your laptop’s speed at home and at the office.' },
  // vehicles
  { id: 'ebike', name: 'E-bike', price: 2200, kind: 'vehicle', note: 'Your own bike: no fares, faster than a scooter.' },
  { id: 'car_used', name: 'Used hatchback', price: 9500, kind: 'vehicle', note: 'Drive anywhere. Parking tickets not included.' },
  { id: 'tezla', name: 'Tezla Model 3-ish', price: 42000, kind: 'vehicle', note: 'Fast and quiet. Founders notice.' },
  { id: 'cyberbruck', name: 'Cyberbruck', price: 82000, kind: 'vehicle', note: 'Everyone notices. Not all of it good.' },
  // books
  { id: 'book_sales', name: 'The Challenger Sale-ish', price: 28, kind: 'book', xp: { sales: 120 } },
  { id: 'book_fundraising', name: 'Venture Deals-ish', price: 32, kind: 'book', xp: { fundraising: 120, finance: 40 } },
  { id: 'book_engineering', name: 'Designing Data-Intensive Apps-ish', price: 45, kind: 'book', xp: { engineering: 140 } },
  { id: 'book_management', name: 'High Output Management-ish', price: 26, kind: 'book', xp: { leadership: 130 } },
  // services
  { id: 'checkup', name: 'Checkup', price: 120, kind: 'service', health: 25 },
  { id: 'er_visit', name: 'Emergency room', price: 2400, kind: 'service', health: 100, energy: 40 },
  { id: 'business_license', name: 'SF business registration', price: 95, kind: 'service', company: true, note: 'Required to sell in the city.' },
  { id: 'incorporate', name: 'Delaware incorporation', price: 500, kind: 'service', note: 'Makes it a real company: you can raise money.' },
  { id: 'legal_retainer', name: 'Startup lawyer retainer', price: 5000, kind: 'service', company: true, note: 'Better terms, safer contracts, a lawyer in court.' },
  { id: 'lawsuit_file', name: 'File a lawsuit', price: 15000, kind: 'service', company: true },
  { id: 'loan_small', name: 'Small business loan', price: 0, kind: 'service', note: '$50K at 12%: paid back over 120 days.' },
  { id: 'venture_debt', name: 'Venture debt', price: 0, kind: 'service', note: 'Up to a third of your last round, at 14%.' },
  { id: 'recruit_search', name: 'Recruiter search', price: 25000, kind: 'service', company: true, note: 'A recruiter sends you three strong candidates.' },
  { id: 'bail', name: 'Bail', price: 0, kind: 'service' },
  // marketing campaigns, paid by the company
  { id: 'campaign_billboard', name: 'Billboard on 101', price: 30000, kind: 'campaign', company: true, note: 'Two weeks of drivers on the 101. Great for consumer apps.' },
  { id: 'campaign_social', name: 'Social ads', price: 8000, kind: 'campaign', company: true, note: 'Targeted ads: steady users if the message lands.' },
  { id: 'campaign_influencer', name: 'Influencer deal', price: 15000, kind: 'campaign', company: true, note: 'A creator posts about you. High variance.' },
  { id: 'campaign_pr', name: 'PR push', price: 20000, kind: 'campaign', company: true, note: 'TechScrunch coverage if the story is good: hype and inbound.' },
]

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]))
export const itemDef = (id: string): ItemDef | undefined => BY_ID.get(id)

/** Transit fares and speeds (tiles per second). */
export const TRANSIT = {
  walk: { speed: 4.2, run: 6.4 },
  scooter: { unlock: 1, perMinute: 0.39, speed: 9 },
  bike: { perRide: 3.99, speed: 8 },
  ebike: { speed: 10 },
  car: { speed: 14, parking: 6 },
  waymore: { base: 6, perTile: 0.09, wait: 1 },
  bart: { base: 2.4, perStop: 0.45, sfo: 10.95 },
  caltrain: { fare: 9.5 },
  ferry: { fare: 12, alcatraz: 45 },
  cable: { fare: 8 },
} as const

/** What DoorDosh and Amazin sell from the phone. */
export const DELIVERY_MENU = ['burrito', 'ramen', 'lunch_bowl', 'pizza_slice', 'tacos', 'boba', 'dinner'] as const
export const DELIVERY_FEE = 9
export const AMAZIN_CATALOG = ['snacks', 'soylent', 'energy_drink', 'melatonin', 'backpack', 'airpods', 'monitor', 'book_sales', 'book_fundraising', 'book_engineering', 'book_management', 'wool_sneakers', 'hoodie'] as const
