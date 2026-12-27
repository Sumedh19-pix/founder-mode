// Mission markers: one place in the world for the current mission. Pure and testable, so the
// page and the tests agree on where every target is and that it can be reached on foot.
//
// A resolved target is always a walkable tile the player can stand on. For a counter, table,
// bed or person, it is the tile right next to it (usually the tile below it, facing up).
// Nearest-place targets pick from a fixed anchor (the player's home, or the city spawn) so
// the marker stays at the same place while the player walks around.

import { Cell, TILE, type GameMap, type Placed } from '../../engine/types'
import type { Building, City } from './city'
import { objectKind } from './objects'
import { buildingById } from './regions'
import { unitDirectory } from './units'

export interface Target {
  /** Go to a building of this kind (nearest), a specific building, or a map. */
  kind?: string
  tag?: string
  building?: string
  map?: string
  /** Use something here (the phone app that does it, if any). */
  app?: string
  /** A fixed spot inside SFO (the carousel, coffee counter, Rhea, friends or the seats). */
  spot?: 'carousel' | 'coffee' | 'rhea' | 'friends' | 'seats'
  /** What to use once inside: a bed, a desk/table, or a story choice at the place. */
  need?: 'bed' | 'work' | 'choice'
}

export interface ResolvedTarget {
  map: string
  x: number
  y: number
  label: string
  /** What to do here when this is a travel waypoint rather than the mission's final place. */
  at?: string
}

export interface TargetPartyMember {
  name: string
  x: number
  y: number
  met: boolean
}

export interface ResolveTargetInput {
  target: Target
  /** The map the player is on now. */
  map: GameMap
  /** Current region of the player (San Francisco or the Peninsula). */
  city: City
  me: { x: number; y: number }
  /** The friends walking with the player. The SFO friends wait at a fixed spot until greeted. */
  party?: TargetPartyMember[]
  /** Fixed reference point in city tiles for choosing the nearest place. */
  anchor: { x: number; y: number }
}

const ROLE_LABEL: Record<string, string> = {
  candidate: 'Candidate',
  investor: 'Investor',
  banker: 'Banker',
  clerk: 'City clerk',
  barista: 'Barista',
  marketer: 'Marketer',
  founder: 'Founder',
  engineer: 'Engineer',
  customer: 'Customer',
  receptionist: 'Receptionist',
  employee: 'Employee',
  recruiter: 'Recruiter',
  associate: 'Associate',
  official: 'Official',
  executive: 'Executive',
}

/** Roles to look for inside each kind of place, best first. */
const ROLES_BY_KIND: Record<string, string[]> = {
  vc_firm: ['investor', 'associate', 'receptionist'],
  accelerator: ['investor', 'associate', 'receptionist'],
  fine_dining: ['investor', 'waiter'],
  hotel: ['investor', 'receptionist'],
  coworking: ['candidate', 'founder', 'engineer', 'receptionist'],
  agency: ['marketer', 'receptionist'],
  office: ['candidate', 'employee', 'receptionist'],
  startup_loft: ['candidate', 'employee', 'founder'],
  cafe: ['candidate', 'customer', 'barista'],
  bakery: ['customer', 'barista'],
  hacker_house: ['candidate', 'founder', 'engineer', 'customer'],
  recruiter: ['candidate', 'recruiter', 'receptionist'],
  climbing: ['candidate', 'founder', 'engineer', 'trainer'],
}

const tileCenter = (tx: number, ty: number): { x: number; y: number } => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })

export function isOpenTile(map: GameMap, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < map.w && ty < map.h && map.cells[ty * map.w + tx] === Cell.Open
}

/** The building id an interior map belongs to (`b:`, `u:` or `s:` maps). */
export function buildingIdOfMap(mapId: string): string | undefined {
  const p = mapId.split(':')
  return p[0] === 'b' || p[0] === 'u' || p[0] === 's' ? p[1] : undefined
}

/** An open tile next to (tx, ty): below first, then left, right, above, then a small ring. */
export function standTileNear(map: GameMap, tx: number, ty: number): [number, number] | null {
  for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]] as const) if (isOpenTile(map, tx + dx, ty + dy)) return [tx + dx, ty + dy]
  for (let r = 2; r <= 5; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (isOpenTile(map, tx + dx, ty + dy)) return [tx + dx, ty + dy]
      }
    }
  }
  return null
}

/** A walkable tile in front of an object (usually below it). */
export function frontTileOf(map: GameMap, o: Placed): [number, number] | null {
  const k = objectKind(o.kind)
  const foot = k?.foot ?? [1, 1]
  const right = o.x + foot[0] - 1
  const bottom = o.y + foot[1] - 1
  const centerX = o.x + Math.floor(foot[0] / 2)
  const cands: [number, number][] = [[centerX, bottom + 1]]
  for (let x = o.x; x <= right; x++) if (x !== centerX) cands.push([x, bottom + 1])
  for (let y = o.y; y <= bottom; y++) {
    cands.push([o.x - 1, y])
    cands.push([right + 1, y])
  }
  for (let x = o.x; x <= right; x++) cands.push([x, o.y - 1])
  for (const [x, y] of cands) if (isOpenTile(map, x, y)) return [x, y]
  return null
}

function objectTarget(map: GameMap, o: Placed, label: string): ResolvedTarget | null {
  const t = frontTileOf(map, o)
  return t ? { map: map.id, ...tileCenter(t[0], t[1]), label } : null
}

function doorTarget(map: GameMap, d: { x: number; y: number }, label: string): ResolvedTarget {
  return { map: map.id, ...tileCenter(d.x, d.y), label }
}

function npcTarget(map: GameMap, n: { x: number; y: number }, label: string): ResolvedTarget | null {
  // Stand next to them (below first), so the marker is a free tile and facing them works.
  const t = standTileNear(map, n.x, n.y)
  return t ? { map: map.id, ...tileCenter(t[0], t[1]), label } : null
}

function exitTarget(map: GameMap, at = 'Step out to the street, then follow the marker.'): ResolvedTarget | null {
  const exit = map.doors.find((d) => d.kind === 'exit') ?? map.doors.find((d) => d.to === 'sf' || d.to === 'peninsula')
  if (exit) return { ...doorTarget(map, exit, 'Exit to the street'), at }
  const t = standTileNear(map, map.spawn.x, map.spawn.y)
  return t ? { map: map.id, ...tileCenter(t[0], t[1]), label: 'Exit', at } : null
}

/** Inside a building that is not the target: point at the way out. */
function insideOther(map: GameMap): ResolvedTarget | null {
  const exit = map.doors.find((d) => d.kind === 'exit') ?? map.doors.find((d) => d.to === 'sf' || d.to === 'peninsula')
  if (exit) return { ...doorTarget(map, exit, 'Exit to the street'), at: 'Step out to the street, then follow the marker.' }
  // A BART station platform: the exit door may be labelled just "Up to the street".
  const other = map.doors.find((d) => d.kind === 'door' && !d.to.startsWith('b:') && !d.to.startsWith('u:') && !d.to.startsWith('s:'))
  return other ? { ...doorTarget(map, other, 'Exit to the street'), at: 'Step out to the street, then follow the marker.' } : null
}

function bartStationIn(city: City, anchor: { x: number; y: number }): City['stations'][number] | undefined {
  return city.stations
    .filter((s) => s.line === 'bart')
    .sort((a, b) => Math.hypot(a.x - anchor.x, a.y - anchor.y) - Math.hypot(b.x - anchor.x, b.y - anchor.y))[0]
}

/** The BART to SFO, or the BART doorway inside SFO. Never depends on where the player stands. */
function sfoRoute(map: GameMap, city: City, anchor: { x: number; y: number }): ResolvedTarget | null {
  if (map.id === 'sfo') {
    const d = map.doors.find((x) => x.to === 'station:sfo_bart')
    return d ? doorTarget(map, d, 'BART station (back right)') : null
  }
  if (map.id.startsWith('station:')) {
    const doors = map.objects.find((o) => o.kind === 'train_doors' || objectKind(o.kind)?.use === 'board')
    if (doors) {
      const t = objectTarget(map, doors, 'BART train to SFO')
      if (t) return { ...t, at: 'Board the BART train to SFO.' }
    }
    return exitTarget(map)
  }
  if (!map.outdoor) {
    const out = exitTarget(map)
    if (out) return out
  }
  const st = bartStationIn(city, anchor)
      if (st) return { map: city.id, ...tileCenter(st.x, st.y), label: `${st.name} BART (to SFO)`, at: 'Enter this BART station and ride to SFO.' }
  return null
}

function caltrainRoute(map: GameMap, city: City, dest: string): ResolvedTarget | null {
  if (!map.outdoor) {
    const out = exitTarget(map)
    if (out) return out
  }
  const st = city.stations.find((s) => s.line === 'caltrain' && s.building)
  const b = st?.building ? buildingById(st.building) : undefined
  const at = `Take the Caltrain to ${dest}.`
  if (b?.door) return { map: city.id, ...tileCenter(b.door.x, b.door.y), label: `${b.name} (Caltrain to ${dest})`, at }
  if (st) return { map: city.id, ...tileCenter(st.x, st.y), label: `Caltrain to ${dest}`, at }
  return null
}

function freeBuildingsFor(tag: string): Set<string> {
  const kind = tag === 'lease_home' ? 'home' : 'office'
  const out = new Set<string>()
  for (const u of unitDirectory().values()) if (!u.npc && u.kind === kind) out.add(u.id.split(':')[1]!)
  return out
}

function pickBuilding(city: City, tgt: Target, anchor: { x: number; y: number }): Building | undefined {
  if (tgt.building) return buildingById(tgt.building)
  if (!tgt.kind && !tgt.tag) return undefined
  let list = city.buildings.filter((b) => !!b.door && (!tgt.kind || b.kind === tgt.kind) && (!tgt.tag || b.tags.includes(tgt.tag)))
  if (tgt.tag === 'lease_home' || tgt.tag === 'lease_office') {
    const free = freeBuildingsFor(tgt.tag)
    const withFree = list.filter((b) => free.has(b.id))
    if (withFree.length) list = withFree
  }
  let best: Building | undefined
  let bestD = Infinity
  for (const b of list) {
    const d = Math.hypot(b.door!.x - anchor.x, b.door!.y - anchor.y)
    if (d < bestD) {
      bestD = d
      best = b
    }
  }
  return best
}

function findObject(map: GameMap, test: (o: Placed) => boolean): Placed | undefined {
  return map.objects.find(test)
}

function bedOrWorkTarget(map: GameMap, tgt: Target): ResolvedTarget | null {
  if (tgt.need === 'bed') {
    const bed =
      findObject(map, (o) => o.kind.includes('bed') || objectKind(o.kind)?.use === 'sleep') ??
      findObject(map, (o) => objectKind(o.kind)?.use === 'sit' && map.id.startsWith('u:'))
    if (bed) return objectTarget(map, bed, objectKind(bed.kind)?.name ?? 'Bed')
  }
  if (tgt.need === 'work') {
    const desk =
      findObject(map, (o) => objectKind(o.kind)?.use === 'work' || objectKind(o.kind)?.use === 'computer') ??
      findObject(map, (o) => ['cafe_table', 'dining_table', 'restaurant_table', 'table'].includes(o.kind) && !!objectKind(o.kind)?.use) ??
      findObject(map, (o) => objectKind(o.kind)?.use === 'eat')
    if (desk) return objectTarget(map, desk, objectKind(desk.kind)?.name ?? 'Table')
  }
  return null
}

function roleTarget(map: GameMap, b: Building, roles?: string[]): ResolvedTarget | null {
  const order = roles ?? ROLES_BY_KIND[b.kind] ?? []
  const npcs = map.npcs ?? []
  for (const role of order) {
    const n = npcs.find((x) => x.role === role)
    if (n) {
      const hit = npcTarget(map, n, ROLE_LABEL[role] ?? role.charAt(0).toUpperCase() + role.slice(1))
      if (hit) return hit
    }
  }
  return null
}

function keyObjectTarget(map: GameMap, b: Building): ResolvedTarget | null {
  // The LTSE bankers' desk is where the bell is rung; City Hall's desks are the clerk counters.
  if (b.id === 'ltse' || b.kind === 'exchange') {
    const desk = findObject(map, (o) => o.kind === 'reception_desk')
    if (desk) return objectTarget(map, desk, 'Bankers’ desk (ring the bell)')
  }
  if (b.id === 'city_hall' || b.kind === 'city_hall') {
    const desk = findObject(map, (o) => o.kind === 'reception_desk')
    if (desk) return objectTarget(map, desk, 'City clerk counter')
  }
  const shop = findObject(map, (o) => o.kind === 'coffee_counter' || objectKind(o.kind)?.use === 'shop' || objectKind(o.kind)?.use === 'plan' || objectKind(o.kind)?.use === 'work')
  if (shop) return objectTarget(map, shop, objectKind(shop.kind)?.name ?? 'Counter')
  const desk = findObject(map, (o) => o.kind === 'reception_desk')
  if (desk) return objectTarget(map, desk, 'Reception desk')
  return null
}

function liftTarget(map: GameMap): ResolvedTarget | null {
  const lift = findObject(map, (o) => o.kind === 'elevator' || !!o.data?.elevator)
  if (lift) return objectTarget(map, lift, 'Elevator')
  const stairs = findObject(map, (o) => o.kind === 'stairs_up' || o.kind === 'stairs_down')
  if (stairs) return objectTarget(map, stairs, 'Stairs')
  return null
}

function insideBuilding(b: Building, tgt: Target, map: GameMap): ResolvedTarget | null {
  // Already inside the target home or office unit.
  if (tgt.map && map.id === tgt.map) {
    const need = bedOrWorkTarget(map, tgt)
    if (need) return need
    const any = keyObjectTarget(map, b)
    if (any) return any
    return { map: map.id, ...tileCenter(map.spawn.x, map.spawn.y), label: b.name }
  }

  // Target is a home/office unit in this building: the unit door, or the elevator that gets you there.
  if (tgt.map && (tgt.map.startsWith('u:') || tgt.map.startsWith('s:'))) {
    const door = map.doors.find((d) => d.to === tgt.map)
    if (door) return { ...doorTarget(map, door, tgt.map.startsWith('u:') ? 'Your home' : 'Your office'), at: tgt.map.startsWith('u:') ? 'Step into your home.' : 'Step into your office.' }
    const lift = liftTarget(map)
    if (lift)
      return {
        ...lift,
        label: tgt.map.startsWith('u:') ? 'Elevator to your home' : 'Elevator to your office',
        at: tgt.map.startsWith('u:') ? 'Take the elevator to your floor, then find the door to your home.' : 'Take the elevator to your floor, then find the door to your office.',
      }
    return exitTarget(map)
  }

  // A story choice opens anywhere in the right place: point at a quiet tile by the way in.
  if (tgt.need === 'choice') {
    const exit = map.doors.find((d) => d.kind === 'exit') ?? map.doors.find((d) => d.to === 'sf' || d.to === 'peninsula')
    const tile = exit ? standTileNear(map, exit.x, exit.y) : null
    const t = tile ?? [map.spawn.x, map.spawn.y]
    return { map: map.id, ...tileCenter(t[0], t[1]), label: 'Make your choice here' }
  }

  // Renting a home or an office: the door marked "for rent", or the elevator to reach it.
  if (tgt.tag === 'lease_home' || tgt.tag === 'lease_office') {
    const prefix = tgt.tag === 'lease_home' ? 'u:' : 's:'
    // Inside the empty unit itself: the "for rent" sign opens the lease.
    if (map.id.startsWith(prefix)) {
      const sign = findObject(map, (o) => !!o.data?.forRent) ?? findObject(map, (o) => o.kind === 'sign_board')
      const signSpot = sign ? objectTarget(map, sign, 'Lease sign') : null
      if (signSpot) return { ...signSpot, at: 'Face the sign and press E to review the lease.' }
      return { map: map.id, ...tileCenter(map.spawn.x, map.spawn.y), label: 'Lease sign', at: 'Press E to review the lease.' }
    }
    const unitDoors = map.doors.filter((d) => d.to.startsWith(prefix))
    const forRent = unitDoors.find((d) => /for rent|available|vacant/i.test(d.label ?? ''))
    if (forRent) return doorTarget(map, forRent, tgt.tag === 'lease_home' ? 'Apartment for rent' : 'Office for rent')
    // No empty unit on this floor: point back at the elevator, never at a neighbour's door.
    const lift = liftTarget(map)
    if (lift) return { ...lift, at: 'Take the elevator to a floor with a unit marked “for rent”.' }
    return exitTarget(map)
  }

  if (tgt.need === 'bed' || tgt.need === 'work') {
    const need = bedOrWorkTarget(map, tgt)
    if (need) return need
  }

  // City Hall and the Longterm Exchange: stand at the right counter.
  if (b.id === 'city_hall' || b.kind === 'city_hall' || b.id === 'ltse' || b.kind === 'exchange') {
    const counter = keyObjectTarget(map, b)
    if (counter) return counter
  }

  // Talk to someone who works here, by the role that fits the place.
  const byRole = roleTarget(map, b)
  if (byRole) return byRole
  if (tgt.tag === 'lease_home' || tgt.tag === 'lease_office') {
    const lift = liftTarget(map)
    if (lift) return lift
  }

  const obj = keyObjectTarget(map, b)
  if (obj) return obj
  const lift = liftTarget(map)
  if (lift) return lift
  return exitTarget(map)
}

/**
 * Resolve the current mission target to a real, fixed, walkable place on a map.
 * Returns null only when there is no place to point at (a phone-only task or the ending).
 */
export function resolveMissionTarget(inp: ResolveTargetInput): ResolvedTarget | null {
  const { target: tgt, map, city, anchor, party } = inp

  if (tgt.spot) {
    if (map.id !== 'sfo') {
      if (tgt.spot === 'friends') return null
      return sfoRoute(map, city, anchor)
    }
    if (tgt.spot === 'carousel') {
      const o = findObject(map, (x) => x.kind === 'luggage_carousel')
      return o ? objectTarget(map, o, 'Luggage carousel') : null
    }
    if (tgt.spot === 'coffee') {
      const all = map.objects.filter((x) => x.kind === 'coffee_counter')
      for (const o of all.length > 1 ? [all[Math.floor(all.length / 2)]!, ...all] : all) {
        const hit = objectTarget(map, o, 'Coffee counter')
        if (hit) return hit
      }
      return null
    }
    if (tgt.spot === 'rhea') {
      const n = (map.npcs ?? []).find((x) => x.key === 'n|rhea') ?? { x: 19, y: 11 }
      return npcTarget(map, n, 'Rhea')
    }
    if (tgt.spot === 'seats') {
      const o = findObject(map, (x) => x.kind === 'airport_seating')
      return o ? objectTarget(map, o, 'SFO seating') : null
    }
    if (tgt.spot === 'friends') {
      const list = party ?? []
      const pick = list.find((p) => !p.met) ?? list[0]
      return pick ? { map: map.id, x: pick.x, y: pick.y, label: `${pick.name} (your friend)` } : null
    }
    return null
  }

  if (tgt.map === 'sfo') return sfoRoute(map, city, anchor)

  // Home or office unit.
  if (tgt.map && (tgt.map.startsWith('u:') || tgt.map.startsWith('s:'))) {
    const b = buildingById(tgt.map.split(':')[1]!)
    if (!b) return null
    if (b.map !== city.id) return caltrainRoute(map, city, 'San Francisco')
    if (map.outdoor) {
      if (!b.door) return null
      const at = tgt.map.startsWith('u:') ? 'Go inside and take the elevator to your home.' : 'Go inside and take the elevator to your office.'
      return { map: map.id, ...tileCenter(b.door.x, b.door.y), label: b.name || 'Your building', at }
    }
    if (buildingIdOfMap(map.id) === b.id) return insideBuilding(b, tgt, map)
    return insideOther(map)
  }

  const b = pickBuilding(city, tgt, anchor)
  if (!b) return null
  if (b.map !== city.id) return caltrainRoute(map, city, 'San Francisco')
  if (map.outdoor) {
    if (!b.door) return null
    return { map: map.id, ...tileCenter(b.door.x, b.door.y), label: b.name || b.kind }
  }
  if (buildingIdOfMap(map.id) === b.id) return insideBuilding(b, tgt, map)
  return insideOther(map)
}
