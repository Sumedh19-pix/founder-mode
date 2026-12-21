// Homes and offices you can rent. Every apartment building has units on each floor above the
// lobby, every office building has suites; some are already lived in or worked in by the city's
// own people (so housing really is limited), the rest are free until a player signs a lease.

import { hash01, hashStr, rng } from '../../engine/math'
import { regions } from './regions'
import type { Building } from './city'
import type { UnitSize } from './interiors'

export interface UnitInfo {
  id: string
  building: string
  floor: number
  n: number
  label: string
  kind: 'home' | 'office' | 'room'
  size: UnitSize
  /** Monthly rent, USD. */
  rent: number
  /** Desks it holds (offices) or beds (homes). */
  capacity: number
  /** Taken by someone who isn't a player. */
  npc: boolean
  /** The NPC company or household there. */
  occupant?: string
}

const HOME_BASE = [0, 1850, 2300, 2850, 3350, 3950]
const OFFICE_TIER = [0, 0.7, 0.85, 1, 1.2, 1.45]
const HOME_FACTOR: Record<string, number> = { studio: 1, one_bed: 1.35, two_bed: 1.85, penthouse: 3.4 }
const SUITE_BASE: Record<string, number> = { suite_small: 4200, suite_medium: 9800, suite_floor: 24000 }
export const SUITE_DESKS: Record<string, number> = { suite_small: 6, suite_medium: 14, suite_floor: 32 }
/** Beds, and bedrooms, that fit the name: one_bed has one, two_bed has two. */
const HOME_BEDS: Record<string, number> = { studio: 1, one_bed: 1, two_bed: 2, penthouse: 3 }

const STARTUP_A = ['Hyper', 'Quantum', 'Neural', 'Cloud', 'Meta', 'Flux', 'Nova', 'Vector', 'Prism', 'Orbit', 'Pulse', 'Lumen', 'Atlas', 'Forge', 'Signal']
const STARTUP_B = ['ly', 'ify', 'Labs', 'AI', 'HQ', 'Stack', 'Base', 'Loop', 'Works', 'Dash', 'Grid', 'Hub', 'io', 'OS', 'Kit']

export function npcStartupName(seed: string): string {
  const r = rng(seed)
  const a = r.pick(STARTUP_A)
  const b = r.pick(STARTUP_B)
  return b.length <= 3 && b !== 'HQ' && b !== 'OS' && b !== 'AI' ? `${a}${b}` : `${a} ${b}`
}

/** Every rentable unit in a building, stable for the building. */
export function unitsOf(b: Building): UnitInfo[] {
  const out: UnitInfo[] = []
  const tags = b.tags
  if (tags.includes('lease_home')) {
    for (let f = 1; f < Math.max(2, b.floors); f++)
      for (let n = 0; n < 4; n++) {
        const size: UnitSize = f === b.floors - 1 && n === 3 && b.floors > 3 ? 'penthouse' : (['studio', 'one_bed', 'studio', 'two_bed'] as const)[(n + f) % 4]!
        const id = `u:${b.id}:${f}:${n}`
        const occupied = hash01(hashStr(id)) < 0.55
        out.push({
          id,
          building: b.id,
          floor: f,
          n,
          label: `Unit ${f + 1}${String(n + 1).padStart(2, '0')}`,
          kind: 'home',
          size,
          rent: Math.round((HOME_BASE[b.tier]! * HOME_FACTOR[size]! * (1 + f * 0.02)) / 25) * 25,
          capacity: HOME_BEDS[size]!,
          npc: occupied,
          occupant: occupied ? `${rng(id).pick(['Chen', 'Garcia', 'Patel', 'Nguyen', 'Kim', 'Johnson', 'Rossi', 'Okafor', 'Silva', 'Cohen', 'Novak', 'Haddad'])} household` : undefined,
        })
      }
  }
  if (tags.includes('lease_room')) {
    for (let n = 0; n < 3; n++) {
      const id = `u:${b.id}:0:${n}`
      out.push({ id, building: b.id, floor: 0, n, label: `Room ${n + 1}`, kind: 'room', size: 'studio', rent: 900 + b.tier * 130, capacity: 1, npc: hash01(hashStr(id)) < 0.4 })
    }
  }
  if (tags.includes('lease_office') && !b.company) {
    for (let f = 1; f < Math.max(2, b.floors); f++) {
      const perFloor = b.floors > 12 ? 2 : 3
      for (let n = 0; n < perFloor; n++) {
        const size: UnitSize = b.floors > 12 && n === 0 ? 'suite_floor' : n === perFloor - 1 ? 'suite_medium' : 'suite_small'
        const id = `s:${b.id}:${f}:${n}`
        const occupied = hash01(hashStr(id)) < 0.5
        const height = 1 + Math.min(0.6, f * 0.012)
        out.push({
          id,
          building: b.id,
          floor: f,
          n,
          label: `Suite ${f + 1}${String(n + 1).padStart(2, '0')}`,
          kind: 'office',
          size,
          rent: Math.round((SUITE_BASE[size]! * OFFICE_TIER[b.tier]! * height) / 50) * 50,
          capacity: SUITE_DESKS[size]!,
          npc: occupied,
          occupant: occupied ? npcStartupName(id) : undefined,
        })
      }
    }
  }
  return out
}

let directory: Map<string, UnitInfo> | undefined

/** All units in the world, by id. */
export function unitDirectory(): Map<string, UnitInfo> {
  if (directory) return directory
  directory = new Map()
  for (const r of regions()) for (const b of r.buildings) for (const u of unitsOf(b)) directory.set(u.id, u)
  return directory
}

export const unitBuildingId = (unitId: string) => unitId.split(':')[1]!

const SUITE_INDUSTRIES = ['ai', 'saas', 'fintech', 'logistics', 'health', 'consumer', 'devtools', 'real estate', 'insurance', 'data', 'marketing', 'education', 'climate', 'manufacturing', 'law', 'media']
/** The industry of the company renting an office suite the city filled. */
export const suiteIndustry = (unitId: string) => rng(`${unitId}|ind`).pick(SUITE_INDUSTRIES)

/** Coworking desks: a monthly membership instead of a lease. */
export const COWORK_DESK_MONTH = 450
