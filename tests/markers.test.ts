// Every mission marker must point at a real, fixed, walkable place with something to do there:
// on the outdoor map and, for place missions, once inside the building too. These tests walk
// the map graph from the spawn point to each target, so a marker in a wall, on a counter, or
// on a solid tile fails.
import { describe, expect, test } from 'bun:test'
import type { Look } from '../src/engine/art/people'
import { Cell, TILE, type GameMap } from '../src/engine/types'
import type { Company, Player } from '../src/shared/model'
import { buildCity } from '../src/worlds/sf/city'
import { getMap } from '../src/worlds/sf/maps'
import { compassDir, distanceMeters } from '../src/worlds/sf/minimap'
import { objectKind } from '../src/worlds/sf/objects'
import { buildingById } from '../src/worlds/sf/regions'
import { newPlayer } from '../src/worlds/sf/sim'
import { STORY, type Step, type Target } from '../src/worlds/sf/story'
import { buildingIdOfMap, isOpenTile, resolveMissionTarget, type ResolvedTarget, type TargetPartyMember } from '../src/worlds/sf/targets'
import { unitDirectory } from '../src/worlds/sf/units'

const city = buildCity()
const ctx = { unit: () => undefined, day: 10 }
const sfo = getMap('sfo', ctx)!
const sf = getMap('sf', ctx)!
const look = {} as Look

const freeHome = [...unitDirectory().values()].find((u) => u.kind === 'home' && !u.npc)!
const homeBuilding = buildingById(freeHome.id.split(':')[1]!)!
const anchor = { x: city.spawn.x, y: city.spawn.y }
const lookalikeCompany = (customer = 'consumer') => ({ thesis: { customer } } as unknown as Company)

/** The four missions that are faced from the Story panel, not by walking somewhere. */
const PANEL_ONLY = new Set(['face_demo_day', 'face_mnc_poach', 'face_crunch', 'founder_forever'])

function founder(home: string | null = freeHome.id): Player {
  const p = newPlayer('p_markers', 'Tester', look, Date.now(), 1, { founder: 'sumedh' })
  p.home = home
  return p
}

function waitingFriends(met = false): TargetPartyMember[] {
  return [
    { name: 'Yedhu', x: 7 * TILE + 16, y: 7 * TILE + 20, met },
    { name: 'Atharv', x: 8 * TILE + 16, y: 7 * TILE + 20, met },
  ]
}

const pixelOf = (tx: number, ty: number) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 + 4 })
const tileOfPixel = (r: { x: number; y: number }): [number, number] => [Math.floor(r.x / TILE), Math.floor(r.y / TILE)]

// Flood fill from the place the player appears on each map, cached per map.
const floods = new Map<string, Uint8Array>()
function reachableFrom(map: GameMap, from: [number, number]): Uint8Array {
  const key = `${map.id}|${from[0]},${from[1]}`
  const cache = floods.get(key)
  if (cache) return cache
  const seen = new Uint8Array(map.w * map.h)
  if (isOpenTile(map, from[0], from[1])) {
    const stack = [from[1] * map.w + from[0]]
    seen[stack[0]!] = 1
    while (stack.length) {
      const i = stack.pop()!
      const x = i % map.w
      const y = (i / map.w) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (!isOpenTile(map, nx, ny)) continue
        const j = ny * map.w + nx
        if (seen[j]) continue
        seen[j] = 1
        stack.push(j)
      }
    }
  }
  floods.set(key, seen)
  return seen
}

function assertWalkable(map: GameMap, target: ResolvedTarget, from: [number, number], where: string): void {
  const [tx, ty] = tileOfPixel(target)
  expect(target.map, where).toBe(map.id)
  expect(isOpenTile(map, tx, ty), `${where}: target tile (${tx},${ty}) on ${map.id} must be open`).toBe(true)
  expect(map.cells[ty * map.w + tx], `${where}: target tile must be a floor`).toBe(Cell.Open)
  const seen = reachableFrom(map, from)
  expect(!!seen[ty * map.w + tx], `${where}: target tile (${tx},${ty}) on ${map.id} must be reachable on foot`).toBe(true)
}

function footprint(o: { kind: string; x: number; y: number }): [number, number] {
  const foot = objectKind(o.kind)?.foot ?? [1, 1]
  return [foot[0], foot[1]]
}

function usableObject(o: { kind: string; data?: Record<string, unknown> }, mapId: string): boolean {
  const k = objectKind(o.kind)
  if (!k) return false
  if (k.use) return true
  if (['luggage_carousel', 'coffee_counter', 'reception_desk', 'elevator', 'train_doors'].includes(o.kind)) return true
  if (o.data?.elevator || o.data?.forRent) return true
  return mapId === 'sfo' && o.kind === 'coffee_counter'
}

/** Something the player can use or talk to from the target tile. */
function interactiveAt(map: GameMap, step: Step, target: Target, r: ResolvedTarget): boolean {
  if (step.decision && (target.need === 'choice' || target.spot === 'seats')) return true
  if (target.spot === 'friends') return true
  const [tx, ty] = tileOfPixel(r)
  const door = map.doors.find((d) => Math.abs(d.x - tx) <= 1 && Math.abs(d.y - ty) <= 1)
  if (door) return true
  const obj = map.objects.find((o) => {
    const [w, h] = footprint(o)
    const dx = Math.max(o.x - tx, 0, tx - (o.x + w - 1))
    const dy = Math.max(o.y - ty, 0, ty - (o.y + h - 1))
    return dx <= 1 && dy <= 1 && usableObject(o, map.id)
  })
  if (obj) return true
  const npc = (map.npcs ?? []).find((n) => Math.hypot(n.x * TILE + 16 - r.x, n.y * TILE + 16 - r.y) <= TILE * 1.6)
  return !!npc
}

function resolve(target: Target, map: GameMap, me: { x: number; y: number }, party = waitingFriends()): ResolvedTarget | null {
  return resolveMissionTarget({ target, map, city, me, anchor, party })
}

function distanceAndDirection(from: { x: number; y: number }, to: { x: number; y: number }): void {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const meters = distanceMeters(dx, dy)
  expect(Number.isFinite(meters)).toBe(true)
  expect(meters).toBeGreaterThanOrEqual(0)
  expect(['here', 'north', 'south', 'east', 'west', 'north-east', 'north-west', 'south-east', 'south-west']).toContain(compassDir(dx, dy))
}

/** Which building does a resolved outdoor target point at? */
function buildingAt(r: ResolvedTarget) {
  const [tx, ty] = tileOfPixel(r)
  return city.buildings.find((b) => b.door && b.door.x === tx && b.door.y === ty)
}

const sfoSteps = STORY.filter((s) => {
  if (!s.target) return false
  const p = founder()
  const raw = s.target(p, lookalikeCompany())
  return !!raw && (!!raw.spot || raw.map === 'sfo' || raw.kind === 'bart')
})

describe('mission markers: every mission in every chapter', () => {
  test('every mission has a target and an arrival line, except the four Story-panel endings', () => {
    for (const step of STORY) {
      if (PANEL_ONLY.has(step.id)) {
        expect(step.target, step.id).toBeUndefined()
        continue
      }
      expect(step.target, `${step.id} needs a world target`).toBeDefined()
      expect((step.at ?? '').length, `${step.id} needs a clear arrival line`).toBeGreaterThan(10)
      expect(step.hint.length, step.id).toBeGreaterThan(5)
      expect(step.guide.length, step.id).toBeGreaterThan(0)
    }
    const withoutTarget = STORY.filter((s) => !s.target).map((s) => s.id)
    expect(new Set(withoutTarget)).toEqual(PANEL_ONLY)
  })

  test('every SFO marker is fixed, reachable on foot and has something to use there', () => {
    const meA = pixelOf(sfo.spawn.x, sfo.spawn.y)
    const meB = { x: 24 * TILE + 16, y: 14 * TILE + 20 }
    for (const step of sfoSteps) {
      const p = founder()
      const raw = step.target!(p, lookalikeCompany())!
      const a = resolve(raw, sfo, meA)
      const b = resolve(raw, sfo, meB)
      expect(a, `${step.id} must resolve at SFO`).not.toBeNull()
      expect(b, `${step.id} must resolve at SFO from another spot`).toEqual(a)
      assertWalkable(sfo, a!, [sfo.spawn.x, sfo.spawn.y], `SFO ${step.id}`)
      expect(a!.label.length, step.id).toBeGreaterThan(0)
      expect(interactiveAt(sfo, step, raw, a!), `${step.id} marker needs something to use at ${a!.label}`).toBe(true)
      distanceAndDirection(meA, a!)
    }
  })

  test('the friends marker stays on the next friend who has not said hi yet', () => {
    const step = STORY.find((s) => s.id === 'say_hi')!
    const raw = step.target!(founder(), null)!
    const both = resolve(raw, sfo, pixelOf(sfo.spawn.x, sfo.spawn.y), waitingFriends(false))!
    expect(both.x).toBe(7 * TILE + 16)
    expect(both.y).toBe(7 * TILE + 20)
    const firstMet = waitingFriends(false)
    firstMet[0]!.met = true
    const second = resolve(raw, sfo, pixelOf(sfo.spawn.x, sfo.spawn.y), firstMet)!
    expect(second.x).toBe(8 * TILE + 16)
    expect(second.y).toBe(7 * TILE + 20)
    // Walking around does not move the marker.
    expect(resolve(raw, sfo, { x: 900, y: 100 }, firstMet)).toEqual(second)
  })

  test('SFO has a working coffee shop and the BART marker stays on the BART doorway with directions', () => {
    const counters = sfo.objects.filter((o) => o.kind === 'coffee_counter')
    expect(counters.length).toBeGreaterThanOrEqual(1)
    expect(sfo.objects.some((o) => o.kind === 'menu_board')).toBe(true)
    const coffeeStep = STORY.find((s) => s.id === 'coffee')!
    const coffee = resolve(coffeeStep.target!(founder(), null)!, sfo, pixelOf(sfo.spawn.x, sfo.spawn.y))!
    const [cx, cy] = tileOfPixel(coffee)
    expect(coffee.label.toLowerCase()).toContain('coffee')
    expect(
      counters.some((o) => {
        const [w, h] = footprint(o)
        return Math.max(o.x - cx, 0, cx - (o.x + w - 1)) <= 1 && Math.max(o.y - cy, 0, cy - (o.y + h - 1)) <= 1
      }),
      'coffee marker must stand next to a coffee counter',
    ).toBe(true)
    // The marker tile is open floor, not the counter itself.
    expect(isOpenTile(sfo, cx, cy)).toBe(true)
    expect(coffeeStep.hint.toLowerCase()).toContain('sfo coffee shop')
    expect(coffeeStep.hint.toLowerCase()).toContain('press e')
    expect(coffeeStep.guide.join(' ')).toContain('SFO Coffee')
    expect(coffeeStep.at ?? '').toContain('E')

    const bart = STORY.find((s) => s.id === 'leave_airport')!
    const door = sfo.doors.find((d) => d.to === 'station:sfo_bart')!
    const bartA = resolve(bart.target!(founder(), null)!, sfo, pixelOf(sfo.spawn.x, sfo.spawn.y))!
    const bartB = resolve(bart.target!(founder(), null)!, sfo, { x: 100, y: 300 })!
    expect(bartA).toEqual(bartB)
    expect(tileOfPixel(bartA)).toEqual([door.x, door.y])
    expect(bartA.label).toContain('BART')
    expect(`${bart.hint} ${bart.guide.join(' ')} ${bart.at}`).toMatch(/back-right corner|top wall|right wall/)
    expect(bart.at ?? '').toContain('Powell St')
    expect(interactiveAt(sfo, bart, { map: 'sfo', kind: 'bart' }, bartA)).toBe(true)
  })

  test('the BART marker outside SFO is a fixed BART station, not the player', () => {
    const target: Target = { map: 'sfo', kind: 'bart' }
    const a = resolve(target, sf, pixelOf(city.spawn.x, city.spawn.y))!
    const b = resolve(target, sf, { x: 3200, y: 2600 })!
    expect(a).toEqual(b)
    expect(a.map).toBe('sf')
    expect(a.label).toContain('BART')
    assertWalkable(sf, a, [city.spawn.x, city.spawn.y], 'SF BART')
    expect(sf.doors.some((d) => Math.abs(d.x - tileOfPixel(a)[0]) <= 1 && Math.abs(d.y - tileOfPixel(a)[1]) <= 1), 'BART marker must be at a station door').toBe(true)
  })

  test('every other chapter place target is fixed, reachable and interactive outside and inside', () => {
    for (const step of STORY) {
      if (!step.target || sfoSteps.includes(step)) continue
      const variants: { label: string; p: Player; customer: string }[] = [
        { label: 'with home', p: founder(), customer: 'consumer' },
      ]
      if (step.id === 'first_customers') variants.push({ label: 'enterprise', p: founder(), customer: 'enterprise' })
      if (['build_v1', 'build_v2', 'ship_v3', 'launch'].includes(step.id)) variants.push({ label: 'no home', p: founder(null), customer: 'consumer' })

      for (const v of variants) {
        const raw = step.target(v.p, lookalikeCompany(v.customer))
        expect(raw, `${step.id} ${v.label}: target function must return a place`).not.toBeNull()
        const meA = pixelOf(city.spawn.x, city.spawn.y)
        const meB = { x: 3600, y: 3000 }
        const out = resolve(raw!, sf, meA)
        const outAgain = resolve(raw!, sf, meB)
        expect(out, `${step.id} ${v.label}: must resolve on the street`).not.toBeNull()
        expect(outAgain, `${step.id} ${v.label}: fixed on the street`).toEqual(out)
        assertWalkable(sf, out!, [city.spawn.x, city.spawn.y], `${step.id} ${v.label} street`)
        expect(out!.label.length).toBeGreaterThan(0)
        distanceAndDirection(meA, out!)
        const door = sf.doors.find((d) => d.x === tileOfPixel(out!)[0] && d.y === tileOfPixel(out!)[1])
        expect(door, `${step.id} ${v.label}: street marker must be on a door`).toBeDefined()

        // Which building should this lead to?
        let b = buildingAt(out!)
        if (!b && raw!.map && (raw!.map.startsWith('u:') || raw!.map.startsWith('s:'))) b = buildingById(raw!.map.split(':')[1]!)
        expect(b, `${step.id} ${v.label}: marker must point at a real building`).toBeDefined()
        if (raw!.building) expect(b!.id).toBe(raw!.building)
        if (raw!.kind) expect(b!.kind).toBe(raw!.kind)
        if (raw!.tag) expect(b!.tags).toContain(raw!.tag)
        if (v.label === 'no home' && raw!.kind) expect(raw!.map).toBeUndefined()
        if (raw!.map?.startsWith('u:')) expect(b!.id).toBe(homeBuilding.id)

        // The building's street floor: the marker must lead to something usable inside.
        const floor0Id = `b:${b!.id}:0`
        const floor0 = getMap(floor0Id, ctx)
        expect(floor0, `${step.id}: ${floor0Id} must exist`).not.toBeNull()
        const inside = resolve(raw!, floor0!, { x: 0, y: 0 })
        expect(inside, `${step.id} ${v.label}: must resolve inside ${b!.name}`).not.toBeNull()
        expect(inside!.map, `${step.id} ${v.label}: inside marker stays on ${floor0Id}`).toBe(floor0Id)
        const from: [number, number] = [floor0!.spawn.x, floor0!.spawn.y]
        assertWalkable(floor0!, inside!, from, `${step.id} ${v.label} inside ${floor0Id}`)
        expect(interactiveAt(floor0!, step, raw!, inside!), `${step.id} ${v.label}: inside ${floor0Id} marker at ${inside!.label} needs something usable`).toBe(true)

        // Renting: on a floor with a free unit, the marker is the door marked "for rent".
        if (raw!.tag === 'lease_home' || raw!.tag === 'lease_office') {
          const unitKind = raw!.tag === 'lease_home' ? 'home' : 'office'
          const free = [...unitDirectory().values()].filter((u) => u.kind === unitKind && !u.npc && u.id.startsWith(`${unitKind === 'home' ? 'u' : 's'}:${b!.id}:`))
          expect(free.length, `${step.id}: chosen building must have a free ${unitKind}`).toBeGreaterThan(0)
          const floorNo = free[0]!.floor
          const floorId = `b:${b!.id}:${floorNo}`
          const floor = getMap(floorId, ctx)!
          const atFloor = resolve(raw!, floor, { x: 0, y: 0 })!
          assertWalkable(floor, atFloor, [floor.spawn.x, floor.spawn.y], `${step.id} on ${floorId}`)
          const d = floor.doors.find((x) => x.x === tileOfPixel(atFloor)[0] && x.y === tileOfPixel(atFloor)[1])
          expect(d, `${step.id}: rent marker must be on a unit door`).toBeDefined()
          expect(d!.label ?? '', `${step.id}: rent door must be marked for rent`).toMatch(/for rent/i)
          // Stepping into the empty unit: the marker leads to the lease sign inside it.
          const unitMap = getMap(d!.to, ctx)!
          const inUnit = resolve(raw!, unitMap, { x: 0, y: 0 })!
          expect(inUnit.map).toBe(unitMap.id)
          assertWalkable(unitMap, inUnit, [unitMap.spawn.x, unitMap.spawn.y], `${step.id} inside empty unit`)
          expect(interactiveAt(unitMap, step, raw!, inUnit), `${step.id}: inside the empty unit the marker must lead to the lease sign`).toBe(true)
        }

        // A home unit: inside, the marker is beside the bed or the desk/table.
        if (raw!.map === freeHome.id) {
          const unitMap = getMap(freeHome.id, ctx)!
          const insideUnit = resolve(raw!, unitMap, { x: 0, y: 0 })!
          expect(insideUnit.map).toBe(freeHome.id)
          assertWalkable(unitMap, insideUnit, [unitMap.spawn.x, unitMap.spawn.y], `${step.id} in unit`)
          expect(interactiveAt(unitMap, step, raw!, insideUnit), `${step.id}: home marker must be beside furniture to use`).toBe(true)
          expect(buildingIdOfMap(unitMap.id)).toBe(homeBuilding.id)
        }
      }
    }
  })

  test('travel and way-out markers give their own direction, not the final place line', () => {
    // In the wrong building, the marker points out and says to step outside.
    const planStep = STORY.find((s) => s.id === 'plan_company')!
    const planRaw = planStep.target!(founder(), null)!
    const vcFloor = getMap('b:b281_133:0', ctx)!
    const out = resolve(planRaw, vcFloor, { x: 0, y: 0 })!
    expect(out.label).toContain('Exit')
    expect(out.at).toBeTruthy()
    expect(out.at).not.toBe(planStep.at)
    assertWalkable(vcFloor, out, [vcFloor.spawn.x, vcFloor.spawn.y], 'wrong building exit')

    // At the street BART station, the marker says to ride to SFO, not that you are in the terminal.
    const bart = resolve({ map: 'sfo', kind: 'bart' }, sf, pixelOf(city.spawn.x, city.spawn.y))!
    expect(bart.at ?? '').toContain('BART')
    expect(bart.at).not.toContain('SFO terminal')

    // In the lobby of home, the marker says to take the elevator, not to walk to the bed yet.
    const sleepStep = STORY.find((s) => s.id === 'sleep_home')!
    const sleepRaw = sleepStep.target!(founder(), null)!
    const lobby = getMap(`b:${homeBuilding.id}:0`, ctx)!
    const lift = resolve(sleepRaw, lobby, { x: 0, y: 0 })!
    expect(lift.label).toContain('Elevator')
    expect(lift.at ?? '').toContain('elevator')
    assertWalkable(lobby, lift, [lobby.spawn.x, lobby.spawn.y], 'home lobby elevator')
  })
})
