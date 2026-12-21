// Networking events: three a day around the city, each filling a place with the people you'd
// want to meet there. The calendar is the same for everyone (seeded by the day).

import { hashStr, rng } from '../../engine/math'
import type { Building, City } from './city'

export interface CityEvent {
  id: string
  name: string
  blurb: string
  building: string
  where: string
  start: number
  end: number
  people: [string, number][]
}

const KINDS: { name: string; blurb: string; kinds: string[]; ids?: string[]; start: [number, number]; len: number; people: [string, number][] }[] = [
  { name: 'Founder Mixer', blurb: 'Warm beer, cold pitches, and everyone is "pre-seed".', kinds: ['bar'], start: [18, 20], len: 4, people: [['founder', 6], ['investor', 2], ['engineer', 2]] },
  { name: 'Demo Day', blurb: 'Batch companies pitch two minutes each. Investors with checkbooks.', kinds: [], ids: ['why_combinator'], start: [10, 12], len: 6, people: [['founder', 8], ['investor', 7]] },
  { name: 'AI Hackathon', blurb: 'Free pizza, sleeping bags and a lot of agents.', kinds: ['coworking'], start: [9, 11], len: 12, people: [['engineer', 8], ['founder', 4], ['investor', 1]] },
  { name: 'VC Office Hours', blurb: 'Fifteen-minute slots with partners. Bring numbers.', kinds: ['vc_firm'], start: [13, 15], len: 4, people: [['investor', 4], ['founder', 4]] },
  { name: 'Dreamfarce', blurb: 'The biggest enterprise conference on earth. Buyers everywhere.', kinds: [], ids: ['moscone'], start: [9, 9], len: 9, people: [['executive', 8], ['manager', 6], ['investor', 2]] },
  { name: 'TechScrunch Disrupt', blurb: 'Startup Battlefield on stage, media in the halls.', kinds: [], ids: ['moscone'], start: [10, 10], len: 8, people: [['founder', 6], ['investor', 4], ['executive', 3]] },
  { name: 'Climbing Social', blurb: 'Bouldering, then beers. Half the room is engineers.', kinds: ['climbing'], start: [18, 19], len: 4, people: [['engineer', 6], ['founder', 3]] },
  { name: 'Rooftop Party', blurb: 'An open bar at a hotel nobody can afford.', kinds: ['hotel'], start: [19, 21], len: 5, people: [['investor', 3], ['executive', 4], ['founder', 3]] },
  { name: 'Crypto Meetup', blurb: 'Someone will say "it’s still early". Someone will mean it.', kinds: ['bar', 'coworking'], start: [18, 19], len: 3, people: [['founder', 5], ['investor', 3]] },
  { name: 'Pitch Night', blurb: 'Five founders, three judges, one $25K prize.', kinds: ['coworking', 'accelerator'], start: [18, 19], len: 3, people: [['founder', 6], ['investor', 4]] },
  { name: 'Hacker House Party', blurb: 'Bring a laptop. Leave with a cofounder.', kinds: ['hacker_house'], start: [20, 21], len: 5, people: [['founder', 5], ['engineer', 5]] },
  { name: 'Sales Leaders Breakfast', blurb: 'VPs of Sales comparing pipeline over eggs.', kinds: ['restaurant', 'hotel'], start: [7, 8], len: 3, people: [['executive', 5], ['manager', 4]] },
]

const cacheByDay = new Map<number, CityEvent[]>()

export function eventsOn(city: City, day: number): CityEvent[] {
  const hit = cacheByDay.get(day)
  if (hit) return hit
  const r = rng(hashStr(`events|${day}`))
  const out: CityEvent[] = []
  const used = new Set<string>()
  const weekday = ((day % 7) + 8) % 7
  for (let i = 0; i < 12 && out.length < 3; i++) {
    const k = r.pick(KINDS)
    if (used.has(k.name)) continue
    if (k.name === 'Demo Day' && weekday !== 3) continue
    if ((k.name === 'Dreamfarce' || k.name === 'TechScrunch Disrupt') && r.chance(0.6)) continue
    let b: Building | undefined
    if (k.ids) b = city.byId.get(k.ids[0]!)
    else {
      const options = city.buildings.filter((x) => k.kinds.includes(x.kind) && x.door && ['SoMa', 'Mission', 'Financial District', 'Jackson Square', 'Hayes Valley', 'Lower Haight', 'Dogpatch', 'Union Square', 'Marina', 'North Beach'].includes(x.district))
      b = options.length ? r.pick(options) : undefined
    }
    if (!b) continue
    used.add(k.name)
    const start = r.int(k.start[0], k.start[1])
    out.push({ id: `${day}-${out.length}`, name: k.name, blurb: k.blurb, building: b.id, where: `${b.name}, ${b.district}`, start, end: Math.min(28, start + k.len), people: k.people })
  }
  cacheByDay.set(day, out)
  if (cacheByDay.size > 10) cacheByDay.delete(cacheByDay.keys().next().value!)
  return out
}

export const eventAt = (city: City, day: number, building: string) => eventsOn(city, day).find((e) => e.building === building)
