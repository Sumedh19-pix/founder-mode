// Extra mission-guide lines that depend on where the player is standing.
import { nearestPois } from '../worlds/sf/minimap'
import type { Poi } from '../worlds/sf/minimap'

const HIRE_STEPS = new Set(['hire_first', 'scale'])
const RAISE_STEPS = new Set(['raise_preseed', 'raise_seed', 'series_a', 'unicorn'])

export function opportunityGuide(stepId: string, mm: { pois?: Poi[]; px: number; py: number } | null | undefined): string[] {
  if (!mm?.pois?.length) return []
  const out: string[] = []
  if (HIRE_STEPS.has(stepId)) {
    const n = nearestPois(mm.pois, mm.px, mm.py, 'hire', 1)[0]
    if (n) out.push(`Nearest hiring spot: ${n.poi.name}, ${n.meters} m ${n.dir === 'here' ? 'you are here' : `head ${n.dir}`}. It has 3 candidates today.`)
  }
  if (RAISE_STEPS.has(stepId)) {
    const n = nearestPois(mm.pois, mm.px, mm.py, 'investor', 1)[0]
    if (n) out.push(`Nearest investor spot: ${n.poi.name}, ${n.meters} m ${n.dir === 'here' ? 'you are here' : `head ${n.dir}`}. Investors are available there today.`)
  }
  return out
}
