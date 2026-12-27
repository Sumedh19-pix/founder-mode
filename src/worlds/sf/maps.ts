// Every map in the San Francisco world by id, built on demand:
//   sf                       the city
//   b:<building>:<floor>     a floor of a building (0 is the street floor)
//   u:<building>:<floor>:<n> an apartment or hacker-house room
//   s:<building>:<floor>:<n> an office suite
//   station:<id>             a BART station or Caltrain platform
//   sfo                      the airport, where everyone arrives
// Units a player rents are furnished from the server's copy of the world (MapContext).

import { hashStr, rng } from '../../engine/math'
import type { Drawable } from '../../engine/render'
import { FLOOR, Room } from '../../engine/room'
import { Cell, type GameMap, type ObjectKind, type Placed, TILE } from '../../engine/types'
import { buildingSize, paintBuilding, paintBuildingGlow } from './art/buildings'
import { landmark } from './art/landmarks'
import { buildCity, type Building, type City } from './city'
import { buildingById, regionFor } from './regions'
import { eventAt } from './events'
import { isHiringSpot, isInvestorSpot, spotRoster } from './spots'
import { buildInterior, UNIT_SIZES, UNIT_STYLE } from './interiors'
import { objectKind } from './objects'
import { type UnitInfo, unitDirectory, unitsOf } from './units'

/** What the server knows about a unit a player rents. */
export interface UnitState {
  id: string
  tenant?: { id: string; name: string; company?: string; companyId?: string }
  furniture: Placed[]
  /** Monthly rent while leased. */
  rent?: number
}

export interface MapContext {
  unit(id: string): UnitState | undefined
  /** Today's game day, so cafe guests change day to day. */
  day: number
}

const cache = new Map<string, GameMap>()

export function city(): City {
  return buildCity()
}

export function getMap(id: string, ctx: MapContext): GameMap | null {
  const unitMap = id.startsWith('u:') || id.startsWith('s:')
  const key = unitMap ? `${id}|${JSON.stringify(ctx.unit(id) ?? null)}` : id.startsWith('b:') ? `${id}|${ctx.day}` : id
  const hit = cache.get(key)
  if (hit) return hit
  const m = build(id, ctx)
  if (m) {
    if (cache.size > 80) cache.delete(cache.keys().next().value!)
    cache.set(key, m)
  }
  return m
}

function build(id: string, ctx: MapContext): GameMap | null {
  const region = regionFor(id)
  if (region) return outdoor(region)
  if (id === 'sfo') return sfo()
  const parts = id.split(':')
  if (parts[0] === 'b') {
    const b = buildingById(parts[1]!)
    return b ? buildingFloor(b, Number(parts[2] ?? 0), ctx) : null
  }
  if (parts[0] === 'u' || parts[0] === 's') {
    const u = unitDirectory().get(id)
    return u ? unit(u, ctx.unit(id)) : null
  }
  if (parts[0] === 'station') return station(city(), parts[1]!)
  return null
}

function outdoor(c: City): GameMap {
  return {
    id: c.id,
    name: c.name,
    w: c.w,
    h: c.h,
    outdoor: true,
    ground: c.ground,
    cells: c.cells,
    objects: c.props,
    doors: c.doors,
    spawn: c.spawn,
  }
}

/** Where you come out of a building onto the street. */
export function streetExit(b: Building): { x: number; y: number } {
  return b.door ? { x: b.door.x, y: b.door.y + 1 } : { x: b.x + Math.floor(b.w / 2), y: b.y + b.d }
}

function buildingFloor(b: Building, floor: number, ctx: MapContext): GameMap | null {
  const mapId = `b:${b.id}:${floor}`
  const units = unitsOf(b)
  const floors = Math.max(1, b.floors)
  let layout = b.interior ?? 'office_lobby'
  let unitDoors: { to: string; label: string }[] | undefined
  if (floor > 0) {
    const here = units.filter((u) => u.floor === floor)
    if (b.id === 'hall_of_justice') layout = 'jail'
    else if (b.tags.includes('lease_home')) layout = 'apartment_hall'
    else if (here.length) layout = 'suite_hall'
    else layout = b.kind === 'hotel' ? 'apartment_hall' : 'office_floor'
    unitDoors = here.map((u) => ({ to: u.id, label: `${u.label}${u.npc ? ` · ${u.occupant}` : tenantLabel(ctx.unit(u.id))}` }))
  }
  const dailySpot = floor === 0 && (isHiringSpot(b) || isInvestorSpot(b))
  const staffSalt = dailySpot ? String(ctx.day) : layout === 'office_floor' || layout === 'apartment_hall' ? 'staff' : String(ctx.day)
  const r = buildInterior(layout, mapId, { floors, unitDoors, company: b.company?.name })
  if (floor === 0) {
    const out = streetExit(b)
    r.exit(Math.floor(r.w / 2), b.map, 'Exit to street', { tx: out.x, ty: out.y })
    for (const d of r.doors) if (d.kind === 'exit') ((d.tx = out.x), (d.ty = out.y))
  } else {
    // Upper floors: you arrive by the elevator.
    r.spawn = { x: 2, y: 3 }
    if (layout === 'office_floor' || layout === 'jail') r.spawn = { x: 3, y: r.h - 3 }
    // The cells are on the first floor up: a door back down to the courtroom.
    if (layout === 'jail') r.exit(Math.floor(r.w / 2), `b:${b.id}:0`, 'Back to the court')
  }
  // The hacker house's rooms are doors in its back wall.
  if (floor === 0 && b.tags.includes('lease_room')) {
    units.filter((u) => u.kind === 'room').forEach((u, i) => r.wallDoor(r.w - 4 - i * 2, u.id, `${u.label}${u.npc ? ' · taken' : tenantLabel(ctx.unit(u.id))}`))
  }
  const ev = floor === 0 && b.map === 'sf' ? eventAt(city(), ctx.day, b.id) : undefined
  if (ev)
    for (let i = 0; i < 40; i++) {
      const sx = 2 + ((i * 5) % Math.max(3, r.w - 4))
      const sy = 3 + ((i * 3) % Math.max(2, r.h - 5))
      if (r.free(sx, sy)) r.spot(sx, sy, 'stand', (i % 4) as 0)
    }
  r.people(mapId, floor === 0 ? (ev ? [...(spotRoster(b) ?? b.people), ...ev.people] : (spotRoster(b) ?? b.people)) : layout === 'office_floor' ? [['employee', 8], ['manager', 1], ['executive', 1]] : layout === 'jail' ? [['guard', 1]] : [['resident', 1]], staffSalt)
  if (floor === 0 && b.id === 'yap') r.spawn = { x: 7, y: 9 }
  const area = floor > 0 ? `${b.name}, floor ${floor + 1}` : b.name
  return r.build(mapId, b.name, { area, world: { map: b.map, x: b.door?.x ?? b.x, y: b.door?.y ?? b.y }, data: { building: b.id, floor, floors, kind: b.kind, company: b.company?.name, event: ev?.name } })
}

const tenantLabel = (s: UnitState | undefined) => (s?.tenant ? ` · ${s.tenant.company ?? s.tenant.name}` : ' · for rent')

/** A home: one bed per bedroom, with a wall between the bedrooms and a living room below. */
function homeLayout(r: Room, beds: number): void {
  const put = (kind: string, x: number, y: number, fw = 1, fh = 1, v = 0) => {
    if (r.free(x, y, fw, fh)) r.put(kind, x, y, fw, fh, v)
  }
  if (beds <= 1) {
    put('bed_single', 2, 2, 1, 2)
    put('nightstand', 3, 2)
  } else if (beds === 2) {
    put('bed_double', 2, 2, 2, 2, 1)
    put('nightstand', 4, 2)
    r.wallV(5, 2, 4, [3])
    put('bed_single', 7, 2, 1, 2)
    put('nightstand', 8, 2)
    r.wallV(9, 2, 4, [3])
  } else {
    put('bed_double', 2, 2, 2, 2, 1)
    put('nightstand', 4, 2)
    r.wallV(5, 2, 4, [3])
    put('bed_single', 7, 2, 1, 2)
    put('nightstand', 6, 2)
    r.wallV(8, 2, 4, [3])
    put('bed_double', 9, 2, 2, 2, 2)
    put('nightstand', 11, 2)
  }
  const ly = Math.max(5, r.h - 4)
  put('couch', 2, ly, 3, 1, 2)
  put('coffee_table', 2, ly + 2, 2, 1)
  put('dining_table', r.w - 4, ly, 2, 1)
  put('plant_monstera', r.w - 2, 2)
}

function unit(u: UnitInfo, state: UnitState | undefined): GameMap {
  const [w, h] = UNIT_SIZES[u.size]
  const office = u.kind === 'office'
  const r = new Room(w, h, UNIT_STYLE(u.id, office))
  const back = `b:${u.building}:${u.kind === 'room' ? 0 : u.floor}`
  r.exit(Math.floor(w / 2), back, 'Hallway')
  if (!office) {
    // Homes are furnished with the beds their name promises, and they hold no strangers.
    homeLayout(r, u.capacity)
    r.npcs.length = 0
  }
  if (state?.furniture.length) {
    for (const f of state.furniture) {
      const k = objectKind(f.kind)
      if (!k) continue
      if (k.tags?.includes('wall')) r.onWall(f.kind, f.x, f.variant ?? 0)
      else {
        // Do not draw a saved piece through a wall or the bed that came with the place.
        let fits = true
        for (let yy = f.y; yy < f.y + k.foot[1]; yy++)
          for (let xx = f.x; xx < f.x + k.foot[0]; xx++)
            if (xx <= 0 || yy < 2 || xx >= r.w - 1 || yy >= r.h - 1 || r.cells[yy * r.w + xx] !== Cell.Open) fits = false
        if (!fits) continue
        r.put(f.kind, f.x, f.y, k.foot[0], k.foot[1], f.variant ?? 0, k.solid !== false)
      }
    }
  } else if (u.npc && office) {
    // Another company's office: desks, a meeting table, people to sell to.
    r.onWall('whiteboard', 2)
    r.onWall(rng(u.id).pick(['monitor_wall', 'neon_sign', 'framed_art']), w - 4)
    for (let x = 2; x + 1 < w - 1; x += 4)
      for (let y = 4; y + 1 < h - 2; y += 4) {
        if (!r.free(x, y, 2, 2)) continue
        r.put('desk_pod', x, y, 2, 2)
        r.spot(x, y - 1, 'seat', 0)
        r.spot(x + 1, y + 2, 'seat', 3)
      }
    if (r.free(w - 3, h - 3)) r.put('plant_fiddle', w - 3, h - 3)
    r.spot(w - 3, 3, 'stand', 1)
    r.spot(3, h - 3, 'stand', 0)
    r.people(u.id, [['manager', 1], ['employee', 4], ['executive', 1]], 'staff')
  } else if (!state?.tenant && !u.npc) {
    // Empty, ready to rent: a sign on the first clear bit of floor.
    let sx = 2
    let sy = r.h - 3
    outer: for (let y = 2; y < r.h - 1; y++)
      for (let x = 1; x + 2 < r.w; x++)
        if (r.free(x, y, 2, 1)) {
          sx = x
          sy = y
          break outer
        }
    r.put('sign_board', sx, sy, 2, 1, 0, true, { forRent: true })
  }
  const b = buildingById(u.building)
  const title = u.npc && office ? `${u.occupant}, ${u.label}` : `${u.label}, ${b?.name ?? ''}`
  return r.build(u.id, title, {
    area: title,
    world: b ? { map: b.map, x: b.door?.x ?? b.x, y: b.door?.y ?? b.y } : undefined,
    data: { unit: u.id, office, rent: u.rent, capacity: u.capacity, tenant: state?.tenant, occupant: u.npc ? u.occupant : undefined },
  })
}

function station(c: City, id: string): GameMap | null {
  const s = c.stations.find((st) => st.id === id)
  if (id === 'sfo') return sfo()
  if (!s) return null
  const r = new Room(18, 10, { wall: 'tile', wallColor: '#c8b88a', floor: FLOOR.terrazzo, light: 0.9 })
  r.floor(1, 2, 16, 2, FLOOR.track)
  r.floor(1, 4, 16, 1, FLOOR.tactile)
  r.put('train_doors', 3, 2, 4, 2, 0, true, { line: 'bart' })
  r.put('train_doors', 10, 2, 4, 2, 0, true, { line: 'bart' })
  r.put('ticket_machine', 2, 7, 1, 1, 0, true, { line: 'bart' })
  r.put('ticket_machine', 3, 7, 1, 1, 0, true, { line: 'bart' })
  r.put('airport_seating', 8, 6, 3, 1)
  r.onWall('departure_board', 7, 0, { line: 'bart' })
  r.exit(14, 'sf', 'Up to the street', { tx: s.exit.x, ty: s.exit.y })
  for (const d of r.doors) if (d.kind === 'exit') ((d.tx = s.exit.x), (d.ty = s.exit.y))
  r.spot(15, 6, 'staff', 1)
  r.spot(6, 6, 'stand', 0)
  r.spot(12, 5, 'stand', 3)
  r.people(`station:${id}`, [['officer', 1], ['customer', 3], ['engineer', 1]], 'x')
  return r.build(`station:${id}`, `${s.name} BART`, { area: `${s.name} station`, world: { map: 'sf', x: s.x, y: s.y }, data: { station: id, line: 'bart' } })
}

function sfo(): GameMap {
  const r = new Room(30, 16, { wall: 'glass', wallColor: '#dfe8ee', floor: FLOOR.terrazzo, windows: 3, view: 'sky' })
  r.onWall('departure_board', 4, 0, { line: 'sfo' })
  r.onWall('departure_board', 22, 0, { line: 'sfo' })
  r.onWall('menu_board', 8, 0)
  r.put('luggage_carousel', 3, 5, 4, 2)
  r.put('luggage_carousel', 9, 5, 4, 2)
  for (let x = 16; x < 28; x += 4) r.put('airport_seating', x, 5, 3, 1)
  for (let x = 16; x < 28; x += 4) r.put('airport_seating', x, 9, 3, 1)
  r.put('coffee_counter', 3, 10, 1, 1, 2)
  r.put('coffee_counter', 4, 10, 1, 1, 1)
  r.put('coffee_counter', 5, 10, 1, 1, 3)
  r.spot(4, 9, 'staff', 0)
  r.put('reception_desk', 10, 10, 3, 1)
  r.spot(11, 9, 'staff', 0)
  r.put('plant_fiddle', 14, 3)
  r.put('plant_fiddle', 1, 3)
  r.wallDoor(26, 'station:sfo_bart', 'BART to the city')
  for (const d of r.doors) if (d.to === 'station:sfo_bart') d.kind = 'station'
  r.exit(20, '', 'Rideshare pickup', { rideshare: true })
  for (let i = 0; i < 9; i++) r.spot(2 + ((i * 7) % 24), 7 + (i % 3) * 2, 'stand', (i % 4) as 0)
  r.people('sfo', [['officer', 1], ['barista', 1], ['clerk', 1], ['customer', 6], ['founder', 2], ['investor', 1]], 'x')
  // Someone who matters later, waiting for a delayed flight with a laptop and a coffee.
  r.npcs.push({ key: 'n|rhea', x: 19, y: 11, dir: 3, still: true, role: 'investor' })
  r.spawn = { x: 6, y: 9 }
  return r.build('sfo', 'SFO International Terminal', { area: 'SFO', data: { airport: true } })
}

/** Units for sale in a building, with what the server says about each. */
export function listings(b: Building, ctx: MapContext): (UnitInfo & { tenant?: UnitState['tenant'] })[] {
  return unitsOf(b).map((u) => ({ ...u, tenant: ctx.unit(u.id)?.tenant }))
}

// ---------------------------------------------------------------- drawables

function objectDrawable(o: Placed, k: ObjectKind, map: GameMap): Drawable {
  const wall = !!o.data?.wall || !!k.tags?.includes('wall')
  const ox = k.offset ? k.offset[0] : (k.foot[0] * TILE - k.size[0]) / 2
  let oy = k.offset ? k.offset[1] : k.foot[1] * TILE - k.size[1]
  let base = (o.y + k.foot[1]) * TILE
  if (wall) {
    // Hung on the two-tile wall band: tall things stand on the floor line, small ones hang mid-wall.
    const top = k.size[1] >= 56 ? 2 * TILE - k.size[1] : Math.round((2 * TILE - k.size[1]) / 2) + 2
    oy = top - o.y * TILE
    base = 2 * TILE - 1
  }
  const x = o.x * TILE + ox
  const y = o.y * TILE + oy
  const v = o.variant ?? 0
  return {
    key: `o|${k.id}|${v}`,
    x,
    y,
    w: k.size[0],
    h: k.size[1],
    base: k.layer === 'floor' ? -1 : base,
    floor: k.layer === 'floor',
    frames: k.frames ?? 1,
    fps: k.fps ?? 4,
    paint: (p, f) => k.paint(p, f, v),
    glow: k.glow ? (p, f) => k.glow!(p, f, v) : undefined,
    light: k.light ? { x: x + (k.light.at ? k.light.at[0] : k.size[0] / 2), y: y + (k.light.at ? k.light.at[1] : k.size[1] / 3), radius: k.light.radius, color: cssColor(k.light.color) } : undefined,
    fade: !map.outdoor ? false : k.size[1] > 80,
  }
}

const cssColor = (c: number) => `rgba(${c & 255}, ${(c >>> 8) & 255}, ${(c >>> 16) & 255}, 1)`

const missing: ObjectKind = {
  id: 'missing',
  name: '?',
  foot: [1, 1],
  size: [24, 24],
  paint: (p) => p.rect(2, 2, 20, 20, 0xffff00ff),
}

/** Everything the renderer draws for a map besides the ground and the people. */
export function drawablesFor(map: GameMap): Drawable[] {
  const out: Drawable[] = []
  for (const o of map.objects) out.push(objectDrawable(o, objectKind(o.kind) ?? { ...missing, id: o.kind }, map))
  const region = regionFor(map.id)
  if (region) {
    for (const b of region.buildings) {
      const baseY = (b.y + b.d) * TILE
      if (b.landmark) {
        const lm = landmark(b.landmark)
        if (!lm) continue
        out.push({
          key: `lm|${lm.id}`,
          x: b.x * TILE + (b.w * TILE - lm.size[0]) / 2,
          y: baseY - lm.size[1],
          w: lm.size[0],
          h: lm.size[1],
          base: b.solid ? baseY : baseY - TILE,
          frames: lm.frames ?? 1,
          fps: 3,
          paint: (p, f) => lm.paint(p, f),
          glow: lm.glow ? (p, f) => lm.glow!(p, f) : undefined,
          fade: true,
        })
      } else if (b.look) {
        const look = b.look
        const [w, h] = buildingSize(look)
        out.push({
          key: `b|${b.id}`,
          x: b.x * TILE,
          y: baseY - h,
          w,
          h,
          base: baseY,
          frames: 1,
          fps: 1,
          paint: (p) => paintBuilding(p, look),
          glow: (p) => paintBuildingGlow(p, look),
          fade: h > 6 * TILE,
        })
      }
    }
  }
  return out
}

/** The NPC salt for outdoor crowds: they change every game day and differ per company. */
export const crowdSeed = (company: string, day: number) => hashStr(`${company}|${day}`)

