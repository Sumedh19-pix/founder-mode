// The people on the street and in every room, and how a person's key turns back into who they
// are. Crowds are generated per 16-tile chunk for the player's company (cofounders see the same
// strangers; other companies' founders see their own), change every game day, and lean toward
// the industries the company sells to. Keys are self-describing, so the server can rebuild any
// NPC the page talks to and check what they could really offer.
//
//   c|<company>|<day>|<cx>|<cy>|<i>   a stranger in the street
//   <mapId>#<n>[@<salt>]             someone in a room (staff have no salt: same barista every day)
//   x|<player>|<n>                   someone the player asked the city to find

import { hash01, hashStr, rng } from '../../engine/math'
import type { NpcSpawn } from '../../engine/types'
import { Cell } from '../../engine/types'
import type { Building, City } from './city'
import { PLACES } from './places'
import { suiteIndustry, type UnitInfo } from './units'
import { districtById } from './regions'
import { generateNpc, type NpcContext, type NpcProfile } from './npcs'

export interface Bias {
  /** Company id (or player id with no company): whose crowd this is. */
  owner: string
  industries: readonly string[]
}

const CROWD: Record<string, number> = { downtown: 7, soma: 6, mixed: 5, campus: 4, residential: 2.5, waterfront: 5, industrial: 2, port: 2, park: 2 }

/** Strangers in one 16x16-tile chunk of the city. */
export function crowdIn(city: City, bias: Bias, day: number, hour: number, cx: number, cy: number): NpcSpawn[] {
  const r = rng(hashStr(`c|${bias.owner}|${day}|${cx}|${cy}`))
  const midX = cx * 16 + 8
  const midY = cy * 16 + 8
  const d = city.districtAt(midX, midY)
  const night = hour < 6 || hour > 22 ? 0.3 : hour < 8 || hour > 20 ? 0.7 : 1
  const n = Math.round((CROWD[d?.character ?? 'residential'] ?? 2) * night * r.range(0.6, 1.3))
  const out: NpcSpawn[] = []
  for (let i = 0; i < n * 3 && out.length < n; i++) {
    const x = cx * 16 + r.int(0, 15)
    const y = cy * 16 + r.int(0, 15)
    if (x < 0 || y < 0 || x >= city.w || y >= city.h) continue
    if (city.cells[y * city.w + x] !== Cell.Open) continue
    const mat = city.ground.tileMat(x, y)
    if (mat === 'road') continue
    const role = crowdRole(r, d?.character ?? 'residential', d?.id ?? '')
    const key = `c|${bias.owner}|${day}|${cx}|${cy}|${out.length}`
    const park = mat !== 'walk'
    const activity = park && r.chance(0.3) ? r.pick(['jog', 'dog', 'picnic', 'phone']) : r.chance(0.2) ? 'phone' : undefined
    out.push({ key, x, y, dir: r.pick([0, 1, 2, 3] as const), range: activity === 'jog' ? 10 : 4, role, activity })
  }
  // Some strangers walk in pairs, deep in conversation.
  for (let i = 0; i + 1 < out.length; i += 3) {
    const a = out[i]!
    const b = out[i + 1]!
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 20) continue
    if (city.cells[a.y * city.w + a.x + 1] !== Cell.Open) continue
    b.x = a.x + 1
    b.y = a.y
    a.dir = 2
    b.dir = 1
    a.partner = b.key
    b.partner = a.key
    a.activity = b.activity = 'chat'
    a.still = b.still = true
  }
  return out
}

function crowdRole(r: ReturnType<typeof rng>, character: string, district: string): string {
  const w: [string, number][] = [
    ['customer', 5],
    ['resident', character === 'residential' ? 6 : 1],
    ['founder', character === 'soma' || district === 'mission' || district === 'lowerhaight' ? 3 : 0.6],
    ['engineer', character === 'soma' || character === 'campus' ? 3 : 1],
    ['investor', district === 'jacksonsq' || district === 'fidi' || district === 'pacheights' || district === 'marina' ? 2.5 : 0.35],
    ['executive', character === 'downtown' ? 2 : 0.3],
    ['worker', character === 'industrial' || character === 'port' ? 5 : 0.3],
    ['fisher', district === 'wharf' || character === 'port' ? 3 : 0],
    ['lawyer', district === 'fidi' ? 1.5 : 0.1],
  ]
  return r.weighted(w)
}

/** Where someone the player asked to meet shows up. */
export interface Scouted {
  key: string
  title: string
  industry: string
  map: string
  x: number
  y: number
}

/** People who are only visiting a place: they don't work there. */
const VISITORS = new Set(['customer', 'founder', 'engineer', 'resident', 'student', 'candidate'])

/**
 * Who someone in a room works for and in what industry: the company in an office, the firm at a VC
 * office, the business for its staff; nobody's employer for its customers. The page and the server
 * both use this, so they build the same person.
 */
export function roomEmployer(role: string, b: Building | undefined, unit: UnitInfo | undefined): { employer?: string; employerIndustry?: string } {
  if (!b || VISITORS.has(role) || (role === 'investor' && b.kind !== 'vc_firm')) return {}
  if (unit?.npc && unit.kind === 'office') return { employer: unit.occupant, employerIndustry: suiteIndustry(unit.id) }
  if (b.company) return { employer: b.company.name, employerIndustry: b.company.industry }
  if (b.kind === 'office' || b.kind === 'startup_loft') return {}
  return { employer: b.name, employerIndustry: PLACES.find((p) => p.id === b.kind)?.industry }
}

/** Rebuilds who a key is. `spawn` tells the role for room keys (the page knows it from the map). */
export function npcFromKey(key: string, bias: Bias | null, info: { role: string; district?: string; employer?: string; employerIndustry?: string; scouted?: Scouted }): NpcProfile {
  const d = districtById(info.district)
  const ctx: NpcContext = {
    role: info.role,
    district: d?.id,
    tier: d?.tier,
    industries: d?.industries,
    bias: bias?.industries,
    biasStrength: bias && d?.industries?.some((i) => bias.industries.includes(i)) ? 0.5 : 0.3,
    employer: info.employer,
    employerIndustry: info.employerIndustry,
  }
  const npc = generateNpc(key, ctx)
  if (info.scouted) {
    npc.title = info.scouted.title
    npc.industry = info.scouted.industry
    npc.employer = info.scouted.title.split(' at ')[1] ?? npc.employer
    if (npc.seniority < 3) npc.seniority = 3
    if (npc.buyer) {
      npc.buyer.decider = true
      npc.buyer.budget = Math.max(npc.buyer.budget, 2000)
    }
  }
  return npc
}

/** The district of a crowd key's chunk, in the region the key belongs to. */
export function crowdDistrict(region: City, key: string): string | undefined {
  const [, , , cx, cy] = key.split('|')
  return region.districtAt(Number(cx) * 16 + 8, Number(cy) * 16 + 8)?.id
}

/** Small talk strangers say unprompted when you walk past or bump into them. */
export const AMBIENT = [
  'Are you going to the demo day?',
  'My Waymore just took the long way round Twin Peaks.',
  'We pivoted to agents.',
  'Is it Karl the Fog or Karl the fog?',
  'I heard a17z is doing a fund just for vibes.',
  'Sorry! Was on a call.',
  'Do you have a Lemon? Mine died on Market.',
  'Run club at 7, Marina Green, be there.',
  'Have you tried the new cortado place on Valencia?',
  'We’re default alive. Barely.',
  'Did you see the billboard on 101? Unhinged.',
  'Hacker house party tonight in Lower Haight.',
  'Rent went up again.',
  'I only wear wool sneakers now.',
  'Raising a pre-seed, you know anyone?',
  'Oops, sorry!',
]

export const ambientLine = (key: string, n: number) => AMBIENT[Math.floor(hash01(hashStr(key), n) * AMBIENT.length)]!

