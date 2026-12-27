// The new map, guide and phone-alert helpers, checked without a browser.
import { describe, expect, test } from 'bun:test'
import { phoneAlerts } from '../src/client/notifications'
import { newPlayer } from '../src/worlds/sf/sim'
import { buildCity } from '../src/worlds/sf/city'
import { buildCityMapPixels, cityPois, POI_INFO, POI_ORDER } from '../src/worlds/sf/minimap'
import { STORY } from '../src/worlds/sf/story'
import type { Look } from '../src/engine/art/people'
import type { Company } from '../src/shared/model'

const city = buildCity()

describe('missions guide', () => {
  test('every mission has a step-by-step guide and no empty lines', () => {
    for (const s of STORY) {
      expect(s.guide.length).toBeGreaterThanOrEqual(2)
      for (const line of s.guide) expect(line.trim().length).toBeGreaterThan(8)
    }
  })

  test('hiring and marketing missions tell the player where to go and who to talk to', () => {
    const hire = STORY.find((s) => s.id === 'hire_first')!
    expect(hire.hint.toLowerCase()).toContain('hire')
    expect(hire.guide.join(' ').toLowerCase()).toContain('want to join')
    expect(hire.target!({ pos: { map: 'sf' } } as never, null)).toEqual({ kind: 'coworking' })
    const mrr = STORY.find((s) => s.id === 'mrr_10k')!
    expect(mrr.target!({ pos: { map: 'sf' } } as never, null)).toEqual({ kind: 'agency' })
    expect(mrr.guide.join(' ').toLowerCase()).toContain('marketing')
  })
})

describe('the city map', () => {
  test('the legend has every requested place kind, with a colour and label', () => {
    for (const k of ['home', 'coworking', 'hire', 'marketing', 'food', 'jobs', 'bank', 'target'] as const) {
      expect(POI_ORDER).toContain(k)
      expect(POI_INFO[k].label.length).toBeGreaterThan(2)
      expect(POI_INFO[k].color).toMatch(/^#/)
    }
  })

  test('markers include hire spots, marketing agencies, banks and investors', () => {
    const pois = cityPois(city, { homeBuilding: null })
    const kinds = new Set(pois.map((p) => p.kind))
    for (const k of ['coworking', 'hire', 'marketing', 'food', 'jobs', 'bank', 'investor'] as const) expect(kinds.has(k)).toBe(true)
    expect(pois.filter((p) => p.kind === 'hire').length).toBeGreaterThan(0)
    expect(pois.filter((p) => p.kind === 'marketing').length).toBeGreaterThan(0)
    // The home marker only appears for the player's own building.
    const home = city.buildings.find((b) => b.door)!
    const withHome = cityPois(city, { homeBuilding: home.id })
    expect(withHome.filter((p) => p.kind === 'home')).toHaveLength(1)
  })

  test('the whole city map has real pixel detail, not a flat outline', () => {
    const map = { id: 'sf', name: 'SF', w: city.w, h: city.h, outdoor: true, cells: city.cells, doors: city.doors, objects: [] }
    const out = buildCityMapPixels({ map: map as never, ground: city.ground, owner: city.owner, buildings: city.buildings, tilePx: 1 })
    expect(out.w).toBe(city.w)
    expect(out.h).toBe(city.h)
    expect(out.px.length).toBe(city.w * city.h * 4)
    const colours = new Set<string>()
    for (let i = 0; i < out.px.length; i += 4 * 97) colours.add(`${out.px[i]},${out.px[i + 1]},${out.px[i + 2]}`)
    expect(colours.size).toBeGreaterThan(50)
  })
})

describe('phone alerts', () => {
  const look = {} as Look
  const base = () => {
    const me = newPlayer('p_alert', 'Sumedh', look, Date.now(), 1, { founder: 'sumedh' })
    me.energy = 90
    me.fullness = 90
    me.cash = 500
    return me
  }

  test('low energy, low money and a far target make useful alerts', () => {
    const me = base()
    me.energy = 10
    me.cash = 5
    const list = phoneAlerts({ me, co: null, clock: 'Mon 09:00', target: { label: 'City Hall', meters: 900, dir: 'north' } })
    const ids = list.map((a) => a.id)
    expect(ids).toContain('energy')
    expect(ids).toContain('cash')
    expect(ids).toContain('waymore')
    expect(list.find((a) => a.id === 'waymore')!.title).toContain('Waymore')
    expect(list.length).toBeLessThanOrEqual(5)
  })

  test('mission reminders, posting and launch alerts come from the company state', () => {
    const me = base()
    const co = {
      cash: 100_000,
      mrr: 0,
      hype: 20,
      product: { version: 1, progress: 0, needed: 4, quality: 50, launched: true, launchDay: 1, features: [] },
      thesis: { buildDays: 20 },
      employees: [],
      marketing: { budget: 0, reach: 0, until: 0 },
      raised: 0,
      users: 0,
      customers: 0,
      office: null,
    } as unknown as Company
    const list = phoneAlerts({ me, co, clock: 'Mon 09:00', target: null })
    expect(list.some((a) => a.id.startsWith('mission:'))).toBe(true)
    expect(list.some((a) => a.id === 'post')).toBe(true)
  })
})
