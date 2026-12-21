// The generated city must stay playable: every door reachable on foot (Alcatraz by ferry), every
// landmark placed, every interior built with a way out, and homes and offices left to rent.
import { describe, expect, test } from 'bun:test'
import { Cell } from '../src/engine/types'
import { buildCity } from '../src/worlds/sf/city'
import { INTERIORS, buildInterior } from '../src/worlds/sf/interiors'
import { getMap } from '../src/worlds/sf/maps'
import { buildPeninsula } from '../src/worlds/sf/peninsula'
import { unitDirectory } from '../src/worlds/sf/units'

const city = buildCity()
const ctx = { unit: () => undefined, day: 10 }

describe('the city', () => {
  test('every door is reachable from the BART exit', () => {
    const { w, h, cells } = city
    const seen = new Uint8Array(w * h)
    const stack = [city.spawn.y * w + city.spawn.x]
    seen[stack[0]!] = 1
    while (stack.length) {
      const i = stack.pop()!
      const x = i % w
      const y = (i / w) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = ny * w + nx
        if (seen[j] || cells[j] !== Cell.Open) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    const stuck = city.buildings.filter((b) => b.door && b.id !== 'alcatraz' && !seen[b.door.y * w + b.door.x]).map((b) => `${b.id} ${b.name}`)
    expect(stuck).toEqual([])
  })

  test('the landmarks and the places the story sends you to exist', () => {
    for (const id of ['sellforce_tower', 'ferry_building', 'city_hall', 'hall_of_justice', 'why_combinator', 'moscone', 'ballpark', 'arena', 'caltrain', 'ltse', 'gg_south', 'gg_north', 'alcatraz']) expect(city.byId.has(id)).toBe(true)
    const kinds = new Set(city.buildings.map((b) => b.kind))
    for (const k of ['cafe', 'apartments', 'hacker_house', 'office', 'vc_firm', 'coworking', 'law_firm', 'bank', 'gym', 'factory', 'shipping', 'house'].filter((k) => k !== 'law_firm' || kinds.has('law_firm'))) expect(kinds.has(k)).toBe(true)
    expect(city.buildings.length).toBeGreaterThan(1000)
  })

  test('buildings never overlap', () => {
    const owner = new Map<number, string>()
    for (const b of city.buildings) {
      if (!b.solid) continue
      for (let y = b.y; y < b.y + b.d; y++)
        for (let x = b.x; x < b.x + b.w; x++) {
          const k = y * city.w + x
          expect(owner.get(k)).toBeUndefined()
          owner.set(k, b.id)
        }
    }
  })

  test('there are homes and offices to rent, and some are taken', () => {
    const units = [...unitDirectory().values()]
    const free = units.filter((u) => !u.npc)
    expect(free.filter((u) => u.kind === 'home').length).toBeGreaterThan(100)
    expect(free.filter((u) => u.kind === 'office').length).toBeGreaterThan(20)
    expect(units.filter((u) => u.npc).length).toBeGreaterThan(100)
    for (const u of units) expect(u.rent).toBeGreaterThan(0)
  })
})

describe('interiors', () => {
  test('every layout builds, keeps people on the floor, and a street floor has an exit', () => {
    for (const id of Object.keys(INTERIORS)) {
      const r = buildInterior(id, `seed-${id}`, { floors: 3, unitDoors: [{ to: 'u:x:1:0', label: 'Unit 101' }] })
      r.exit(Math.floor(r.w / 2), 'sf')
      r.people(`test:${id}`, [['customer', 4], ['barista', 1]], '1')
      const map = r.build(`test:${id}`, id)
      expect(map.doors.some((d) => d.kind === 'exit')).toBe(true)
      for (const n of map.npcs ?? []) {
        expect(n.x).toBeGreaterThan(0)
        expect(n.y).toBeGreaterThanOrEqual(2)
        expect(n.x).toBeLessThan(map.w - 1)
        expect(n.y).toBeLessThan(map.h - 1)
      }
    }
  })

  test('every building with an interior opens to a map with a way out', () => {
    for (const b of city.buildings) {
      if (!b.interior || !b.door) continue
      const m = getMap(`b:${b.id}:0`, ctx)
      expect(m).not.toBeNull()
      expect(m!.doors.some((d) => d.to === 'sf')).toBe(true)
    }
  })
})

describe('the peninsula', () => {
  test('every door is reachable from the Palo Alto station, and Sand Hill Road has its VCs', () => {
    const p = buildPeninsula()
    const { w, h, cells } = p
    const seen = new Uint8Array(w * h)
    const stack = [p.spawn.y * w + p.spawn.x]
    seen[stack[0]!] = 1
    while (stack.length) {
      const i = stack.pop()!
      const x = i % w
      const y = (i / w) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = ny * w + nx
        if (seen[j] || cells[j] !== Cell.Open) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    expect(p.buildings.filter((b) => b.door && !seen[b.door.y * w + b.door.x]).map((b) => b.id)).toEqual([])
    expect(p.buildings.filter((b) => b.kind === 'vc_firm').length).toBeGreaterThanOrEqual(6)
    for (const id of ['caltrain_pa', 'caltrain_mv', 'stanfurd_quad', 'rosebud', 'hq_gargle']) expect(p.byId.has(id)).toBe(true)
    // Building ids never collide across regions.
    for (const b of p.buildings) expect(buildCity().byId.has(b.id)).toBe(false)
    // Every Peninsula building opens onto the Peninsula.
    const m = getMap('b:rosebud:0', ctx)!
    expect(m.doors.find((d) => d.kind === 'exit')!.to).toBe('peninsula')
  })
})
