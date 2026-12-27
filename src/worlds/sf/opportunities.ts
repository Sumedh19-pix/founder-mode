// The daily candidate and investor roster at a building, rebuilt exactly as the server sees it.
// The phone apps use this to show who is available and what they need before the player walks in.
import type { MapContext } from './maps'
import { getMap } from './maps'
import { npcFromKey, roomEmployer, type Bias } from './people'
import { districtIdByName } from './regions'
import type { Building } from './city'
import type { NpcProfile } from './npcs'

function profilesAt(b: Building, ctx: MapContext, bias: Bias): NpcProfile[] {
  const map = getMap(`b:${b.id}:0`, ctx)
  if (!map?.npcs?.length) return []
  const district = districtIdByName(b.district)
  const out: NpcProfile[] = []
  for (const spawn of map.npcs) {
    const role = spawn.role ?? 'customer'
    const work = roomEmployer(role, b, undefined)
    const npc = npcFromKey(spawn.key, bias, { role, district, ...work })
    if (b.kind === 'vc_firm' && npc.investor) npc.investor.firm = b.name
    out.push(npc)
  }
  return out
}

/** Candidates available at a hiring spot today (always at least three in a hiring spot). */
export function candidatesAt(b: Building, ctx: MapContext, bias: Bias): NpcProfile[] {
  return profilesAt(b, ctx, bias).filter((n) => n.role === 'candidate' && n.hire?.open)
}

/** Investors available at an investor spot today (always at least one). */
export function investorsAt(b: Building, ctx: MapContext, bias: Bias): NpcProfile[] {
  return profilesAt(b, ctx, bias).filter((n) => !!n.investor)
}
