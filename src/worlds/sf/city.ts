// Builds San Francisco: the ground, a street grid cut around parks and water, landmarks at their
// real spots, a building facing every stretch of sidewalk (each one a place: somebody's house, a
// coffee shop, a VC firm), and the props that make a street a street. Pure and seeded: the page
// and the server build the same city, so a building id is the same everywhere.

import { MAT, type Mat, type RoadFeature, VectorGround } from '../../engine/ground'
import { hash01, hashStr, inPoly, rng, segDist } from '../../engine/math'
import { Cell, type Door, type Placed, TILE } from '../../engine/types'
import { type BuildingLook, type BuildingStyle } from './art/buildings'
import { landmark } from './art/landmarks'
import { AREAS, type Area, type District, DISTRICTS, districtIn, ISLANDS, ll, MAINLAND, MAP_H, MAP_W, ROADS } from './geo'
import { BIG_TECH, type Character, PLACES, type PlaceKind, placeKind } from './places'

export interface Building {
  id: string
  /** The outdoor map it stands on ('sf', 'peninsula'). */
  map: string
  x: number
  y: number
  w: number
  d: number
  door: { x: number; y: number } | null
  kind: string
  name: string
  district: string
  tier: number
  floors: number
  look?: BuildingLook
  landmark?: string
  solid: boolean
  interior: string | null
  people: readonly (readonly [string, number])[]
  sells: readonly string[]
  tags: readonly string[]
  /** The company inside an office, if it is one of the named ones. */
  company?: { name: string; industry: string; blurb?: string }
  hours?: readonly [number, number]
}

export interface Station {
  id: string
  name: string
  line: 'bart' | 'caltrain' | 'ferry' | 'cable'
  /** Where the entrance (or dock) is, and where you appear when you arrive. */
  x: number
  y: number
  exit: { x: number; y: number }
  /** A station that is a building (Caltrain): its id. */
  building?: string
}

export interface City {
  /** The outdoor map's id ('sf', 'peninsula'). */
  id: string
  name: string
  spec: RegionSpec
  districtAt(x: number, y: number): District | undefined
  ground: VectorGround
  cells: Uint8Array
  w: number
  h: number
  buildings: Building[]
  byId: Map<string, Building>
  props: Placed[]
  doors: Door[]
  stations: Station[]
  spawn: { x: number; y: number }
  /** Which building occupies each tile (index+1), 0 for none. */
  owner: Int32Array
}

/** A place the region puts at a fixed spot (tile coordinates of its centre). */
export interface FixedPlace {
  id: string
  kind: string
  name: string
  landmark?: string
  at: [number, number]
  foot?: [number, number]
  people?: [string, number][]
  interior?: string
  floors?: number
  sells?: string[]
  tags?: string[]
  company?: string
  /** For a company that isn't one of the city's parody big-tech names. */
  industry?: string
  /** Exterior style for a fixed place without a landmark sprite. */
  style?: BuildingStyle
  solid?: boolean
}

export interface Stop {
  id: string
  name: string
  line: Station['line']
  at: [number, number]
  /** Caltrain stops: the building that is the station. */
  building?: string
}

/** Puts a prop near a tile: kind, x, y, footprint, variant, solid. */
export type Near = (kind: string, x: number, y: number, fw?: number, fh?: number, variant?: number, solid?: boolean) => void

/** Everything that makes one outdoor region: its shape, streets, neighbourhoods and fixed places. */
export interface RegionSpec {
  id: string
  name: string
  /** Building ids start with this (b12_40), so regions never share one. */
  prefix: string
  w: number
  h: number
  land: readonly (readonly number[])[]
  areas: readonly Area[]
  roads: readonly RoadFeature[]
  districts: readonly District[]
  fixed: readonly FixedPlace[]
  stops: readonly Stop[]
  /** A street grid: spacing and offset, in tiles. */
  grid: { gx: number; gy: number; ox: number; oy: number } | null
  seed: string
  swimReach?: number
  spawnStation: string
  /** Streets lined with palms instead of street trees. */
  palms?: readonly string[]
  /** Named props: sea lions, bison, park signs. */
  spots?(near: Near): void
  /** Extra weight for a place kind in a district (Jackson Square's VC firms). */
  kindBoost?(district: District | undefined, kind: string): number
}

/** The fixed places: landmarks and named offices at their real addresses. */
const FIXED: FixedPlace[] = [
  { id: 'sellforce_tower', kind: 'office', name: 'Sellforce Tower', landmark: 'sellforce_tower', at: ll(37.7897, -122.3972), floors: 61, company: 'Sellforce' },
  { id: 'transamerica', kind: 'office', name: 'Transamerica Pyramid', landmark: 'transamerica_pyramid', at: ll(37.7952, -122.4028), floors: 48 },
  { id: 'ferry_building', kind: 'market_hall', name: 'Ferry Building', landmark: 'ferry_building', at: ll(37.7956, -122.3909), interior: 'market_hall', people: [['vendor', 3], ['customer', 6], ['founder', 2], ['investor', 2]], sells: ['oysters', 'latte', 'sourdough', 'cheese_plate'], tags: ['network', 'ferry'] },
  { id: 'city_hall', kind: 'city_hall', name: 'City Hall', landmark: 'city_hall', at: ll(37.7793, -122.4193), interior: 'city_hall', people: [['clerk', 2], ['official', 2], ['customer', 3]], sells: ['business_license', 'incorporate'], tags: ['civic'] },
  { id: 'hall_of_justice', kind: 'courthouse', name: 'Hall of Justice', landmark: 'hall_of_justice', at: ll(37.7753, -122.4037), interior: 'courthouse', people: [['judge', 1], ['lawyer', 2], ['officer', 2]], sells: ['bail', 'lawsuit_file'], tags: ['court', 'jail'], floors: 2 },
  { id: 'yap', kind: 'office', name: 'Yap HQ', at: ll(37.7749, -122.3988), foot: [6, 4], style: 'storefront', floors: 2, interior: 'yap_office', tags: ['startup', 'network'] },
  { id: 'why_combinator', kind: 'accelerator', name: 'Why Combinator', landmark: 'why_combinator', at: ll(37.7603, -122.3889), interior: 'accelerator', people: [['partner', 3], ['founder', 8], ['investor', 2]], tags: ['accelerator', 'network'] },
  { id: 'moscone', kind: 'expo', name: 'Moscone Center', landmark: 'moscone_center', at: ll(37.7838, -122.4008), interior: 'expo_hall', people: [['founder', 6], ['investor', 3], ['executive', 3], ['customer', 6]], tags: ['events', 'network'] },
  { id: 'sfmoma', kind: 'museum', name: 'SFMoMA', landmark: 'sfmoma', at: ll(37.7858, -122.4012), interior: 'museum', people: [['guard', 1], ['customer', 5], ['investor', 1]], sells: ['museum_ticket'] },
  { id: 'transit_center', kind: 'transit_center', name: 'Sellforce Transit Center', landmark: 'transit_center', at: ll(37.7882, -122.3925), interior: 'rooftop_park', people: [['customer', 6], ['founder', 2], ['engineer', 2]], tags: ['park'] },
  { id: 'ballpark', kind: 'stadium', name: 'Bay Ballpark', landmark: 'ballpark', at: ll(37.7735, -122.3893), interior: 'arena', people: [['vendor', 2], ['customer', 10], ['executive', 1]], sells: ['ballgame_ticket', 'garlic_fries'] },
  { id: 'arena', kind: 'stadium', name: 'Chaise Center', landmark: 'arena', at: ll(37.769, -122.3872), interior: 'arena', people: [['vendor', 2], ['customer', 10], ['executive', 2]], sells: ['concert_ticket'] },
  { id: 'caltrain', kind: 'station', name: '4th & King Caltrain', landmark: 'caltrain_station', at: ll(37.7765, -122.3952), interior: 'caltrain_station', people: [['officer', 1], ['customer', 4]], tags: ['caltrain'] },
  { id: 'hospital', kind: 'hospital', name: 'Mission Bay Hospital', landmark: 'hospital', at: ll(37.7655, -122.3918), interior: 'hospital', people: [['doctor', 2], ['nurse', 2], ['customer', 2]], sells: ['checkup', 'er_visit'], tags: ['heal'] },
  { id: 'ltse', kind: 'exchange', name: 'Longterm Exchange', at: ll(37.7918, -122.3995), foot: [6, 5], interior: 'bank', people: [['banker', 2], ['executive', 3], ['investor', 2]], tags: ['ipo'], floors: 12 },
  { id: 'coit_tower', kind: 'viewpoint', name: 'Coit Tower', landmark: 'coit_tower', at: ll(37.8024, -122.4058), interior: 'viewpoint', people: [['customer', 3]], sells: ['tower_ticket'] },
  { id: 'palace', kind: 'venue', name: 'Palace of Fine Arts', landmark: 'palace_fine_arts', at: ll(37.8028, -122.4484), people: [['customer', 3]] },
  { id: 'de_young', kind: 'museum', name: 'de Young-ish Museum', landmark: 'de_young', at: ll(37.7713, -122.4688), interior: 'museum', people: [['guard', 1], ['customer', 4]], sells: ['museum_ticket'] },
  { id: 'conservatory', kind: 'museum', name: 'Conservatory of Flowers', landmark: 'conservatory', at: ll(37.7724, -122.4602), interior: 'museum', people: [['customer', 3]], sells: ['museum_ticket'] },
  { id: 'cliff_house', kind: 'restaurant', name: 'Cliff House', landmark: 'cliff_house', at: ll(37.7783, -122.5122), interior: 'fine_dining', people: [['waiter', 1], ['customer', 4], ['investor', 1]], sells: ['dinner', 'clam_chowder'] },
  { id: 'ghirardolce', kind: 'chocolate', name: 'Ghirardolce Square', landmark: 'ghirardolce', at: ll(37.8058, -122.4227), interior: 'cafe', people: [['barista', 1], ['customer', 5]], sells: ['hot_fudge_sundae', 'latte'] },
  { id: 'pier39', kind: 'shops', name: 'Pier 39', landmark: 'pier39_gate', at: ll(37.8083, -122.4098), interior: 'market_hall', people: [['vendor', 3], ['customer', 8]], sells: ['clam_chowder', 'souvenir', 'sourdough'] },
  { id: 'grace', kind: 'cathedral', name: 'Grace Cathedral', landmark: 'grace_cathedral', at: ll(37.7918, -122.4134), interior: 'museum', people: [['customer', 3]] },
  { id: 'mission_dolores', kind: 'cathedral', name: 'Mission Dolores', landmark: 'mission_dolores', at: ll(37.7645, -122.4269), interior: 'museum', people: [['customer', 2]] },
  { id: 'alcatraz', kind: 'museum', name: 'Alcatraz', landmark: 'alcatraz', at: ll(37.8268, -122.423), interior: 'jail', people: [['guard', 1], ['customer', 4]], sells: ['museum_ticket'] },
  { id: 'fort_point', kind: 'museum', name: 'Fort Point', landmark: 'fort_point', at: ll(37.8098, -122.4768), interior: 'museum', people: [['guard', 1], ['customer', 2]] },
  { id: 'windmill', kind: 'viewpoint', name: 'Dutch Windmill', landmark: 'dutch_windmill', at: ll(37.7697, -122.5088) },
  { id: 'sutro_tower', kind: 'viewpoint', name: 'Sutro Tower', landmark: 'sutro_tower', at: ll(37.7552, -122.4528) },
  { id: 'gg_south', kind: 'bridge', name: 'Golden Gate Bridge', landmark: 'golden_gate_tower', at: ll(37.8117, -122.4762), solid: false },
  { id: 'gg_north', kind: 'bridge', name: 'Golden Gate Bridge', landmark: 'golden_gate_tower', at: ll(37.8258, -122.4778), solid: false },
  { id: 'bb_tower1', kind: 'bridge', name: 'Bay Bridge', landmark: 'bay_bridge_tower', at: ll(37.7925, -122.3855), solid: false },
  { id: 'bb_tower2', kind: 'bridge', name: 'Bay Bridge', landmark: 'bay_bridge_tower', at: ll(37.8005, -122.3765), solid: false },
  { id: 'chinatown_gate', kind: 'gate', name: 'Dragon Gate', landmark: 'chinatown_gate', at: ll(37.7906, -122.4057), solid: false },
  ...BIG_TECH.filter((c) => c.name !== 'Sellforce').map((c, i) => {
    const spots: [number, number][] = [
      [37.7768, -122.4167], [37.7621, -122.4146], [37.7735, -122.3925], [37.7706, -122.3935], [37.7713, -122.405], [37.7884, -122.3975], [37.7672, -122.3952], [37.7866, -122.4047],
      [37.7915, -122.3967], [37.7612, -122.4112], [37.7642, -122.4015], [37.7909, -122.3929], [37.7705, -122.4027], [37.7838, -122.3925], [37.7781, -122.3973], [37.7735, -122.4093],
      [37.7754, -122.3985], [37.7852, -122.3966], [37.7765, -122.3922], [37.7795, -122.4062], [37.7702, -122.3986], [37.7801, -122.3896], [37.7745, -122.4115],
    ]
    const [lat, lon] = spots[i % spots.length]!
    return { id: `hq_${c.name.toLowerCase().replace(/[^a-z]/g, '')}`, kind: 'office', name: `${c.name} HQ`, at: ll(lat, lon), foot: [6, 5] as [number, number], floors: 8 + ((i * 7) % 20), company: c.name }
  }),
]

/** BART, Caltrain and ferry stops: the entrance's spot and its station name. */
const STOPS: Stop[] = [
  { id: 'embarcadero', name: 'Embarcadero', line: 'bart', at: ll(37.7929, -122.3974) },
  { id: 'montgomery', name: 'Montgomery St', line: 'bart', at: ll(37.7893, -122.4018) },
  { id: 'powell', name: 'Powell St', line: 'bart', at: ll(37.7847, -122.4085) },
  { id: 'civic', name: 'Civic Center', line: 'bart', at: ll(37.7797, -122.4148) },
  { id: '16th', name: '16th St Mission', line: 'bart', at: ll(37.7652, -122.4202) },
  { id: '24th', name: '24th St Mission', line: 'bart', at: ll(37.7524, -122.419) },
  { id: 'glenpark', name: 'Glen Park', line: 'bart', at: ll(37.7331, -122.4342) },
  { id: 'balboa', name: 'Balboa Park', line: 'bart', at: ll(37.7217, -122.4474) },
  { id: 'ferry', name: 'Ferry Building', line: 'ferry', at: ll(37.7953, -122.3925) },
  { id: 'pier33', name: 'Pier 33 (Alcatraz)', line: 'ferry', at: ll(37.8075, -122.4045) },
  { id: 'alcatraz_dock', name: 'Alcatraz', line: 'ferry', at: ll(37.8262, -122.4232) },
  { id: 'caltrain', name: '4th & King', line: 'caltrain', at: ll(37.7765, -122.3952), building: 'caltrain' },
  { id: '22nd', name: '22nd St', line: 'caltrain', at: ll(37.7573, -122.3925) },
]

/** The neighbourhood's own ground: lawn in leafy places, concrete downtown. */
function baseMat(c: Character): Mat {
  if (c === 'downtown' || c === 'soma' || c === 'campus') return MAT.concrete
  if (c === 'industrial' || c === 'port') return MAT.yard
  if (c === 'park') return MAT.lawn
  return MAT.lawn
}

const rectPts = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1]

/** Grid streets, cut where they would cross parks, water, landmarks or run beside a named road. */
function gridStreets(spec: RegionSpec, ground: VectorGround, reserved: number[][]): RoadFeature[] {
  const out: RoadFeature[] = []
  if (!spec.grid) return out
  const { gx: GX, gy: GY, ox: OX, oy: OY } = spec.grid
  const districtAt = (x: number, y: number) => districtIn(spec.districts, x, y)
  const parks = spec.areas.filter((a) => a.noStreets).map((a) => a.pts)
  const named: [number, number, number, number, number, number][] = []
  for (const r of spec.roads)
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, ay, bx, by] = [r.pts[i]!, r.pts[i + 1]!, r.pts[i + 2]!, r.pts[i + 3]!]
      const len = Math.hypot(bx - ax, by - ay) || 1
      named.push([ax, ay, bx, by, (bx - ax) / len, (by - ay) / len])
    }
  const ok = (x: number, y: number, dx: number, dy: number) => {
    const cx = Math.floor(x * 4)
    const cy = Math.floor(y * 4)
    if (cx < 0 || cy < 0 || cx >= ground.rw || cy >= ground.rh) return false
    if (ground.raster[cy * ground.rw + cx] === MAT.water) return false
    for (const p of parks) if (inPoly(x, y, p)) return false
    for (const r of reserved) if (inPoly(x, y, r)) return false
    for (const [ax, ay, bx, by, ux, uy] of named) {
      if (Math.abs(ux * dx + uy * dy) < 0.85) continue
      if (segDist(x, y, ax, ay, bx, by)[0] < 6.5) return false
    }
    return true
  }
  const emit = (pts: [number, number][], alley: boolean) => {
    if (pts.length < 2) return
    const [a, b] = [pts[0]!, pts[pts.length - 1]!]
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 5) return
    out.push({ style: alley ? 'alley' : 'street', w: alley ? 1.5 : 2, walk: alley ? 0 : 1, pts: [a[0], a[1], b[0], b[1]] })
  }
  for (let k = 0; OY + k * GY < spec.h; k++) {
    const y = OY + k * GY
    let run: [number, number][] = []
    let alley = false
    for (let x = 0; x <= spec.w; x += 0.5) {
      const d = districtAt(x, y)
      const thisAlley = !!d && (d.character === 'downtown' || d.character === 'soma' || d.character === 'campus') && k % 2 === 1
      if (ok(x, y, 1, 0) && (run.length === 0 || thisAlley === alley)) {
        if (run.length === 0) alley = thisAlley
        run.push([x, y])
      } else {
        emit(run, alley)
        run = ok(x, y, 1, 0) ? [[x, y]] : []
        alley = thisAlley
      }
    }
    emit(run, alley)
  }
  for (let k = 0; OX + k * GX < spec.w; k++) {
    const x = OX + k * GX
    let run: [number, number][] = []
    for (let y = 0; y <= spec.h; y += 0.5) {
      if (ok(x, y, 0, 1)) run.push([x, y])
      else {
        emit(run, false)
        run = []
      }
    }
    emit(run, false)
  }
  return out
}

/** Where on land a footprint fits (no water, no road, nothing reserved), nearest to (x, y). */
function placeNear(fits: (x: number, y: number) => boolean, x: number, y: number, radius = 10): [number, number] | null {
  for (let r = 0; r <= radius; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (fits(x + dx, y + dy)) return [x + dx, y + dy]
      }
  return null
}

const built = new Map<string, City>()

/** Builds (once) and returns a region. */
export function buildRegion(spec: RegionSpec): City {
  const hit = built.get(spec.id)
  if (hit) return hit
  const seed = hashStr(spec.seed)
  const districtAt = (x: number, y: number) => districtIn(spec.districts, x, y)
  // 1. Landmark footprints, so streets avoid them.
  const fixedFoot = spec.fixed.map((f) => {
    const lm = f.landmark ? landmark(f.landmark) : undefined
    const foot = f.foot ?? (lm ? [lm.foot[0], lm.foot[1]] : [6, 5])
    return { f, foot: foot as [number, number], x: Math.round(f.at[0] - foot[0] / 2), y: Math.round(f.at[1] - foot[1] / 2) }
  })
  const reserved = fixedFoot.filter((f) => f.f.solid !== false && f.f.landmark).map((f) => rectPts(f.x - 1, f.y - 1, f.x + f.foot[0] + 1, f.y + f.foot[1] + 1))
  // 2. Ground with only named roads first, to cut the grid; then the full ground.
  const districtAreas = spec.districts
    .slice()
    .reverse()
    .map((d) => ({ pts: rectPts(d.rect[0], d.rect[1], d.rect[2], d.rect[3]), mat: baseMat(d.character), onLand: true }))
  const def = { w: spec.w, h: spec.h, land: spec.land, areas: [...districtAreas, ...spec.areas], roads: spec.roads, base: MAT.lawn, seed, swimReach: spec.swimReach ?? 6 }
  const pre = new VectorGround(def)
  const streets = gridStreets(spec, pre, reserved)
  const ground = new VectorGround({ ...def, roads: [...spec.roads, ...streets] })
  const W = spec.w
  const H = spec.h
  const cells = ground.cells()
  // Tile classes for placement: 0 buildable, 1 road, 2 sidewalk, 3 water, 4 park, 5 taken.
  const cls = new Uint8Array(W * H)
  const parks = spec.areas.filter((a) => a.noStreets && a.mat !== MAT.water)
  const corridorOf = new Array<string | undefined>(W * H)
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx
      if (cells[i] === Cell.Swim || cells[i] === Cell.Deep) {
        cls[i] = 3
        continue
      }
      const hit = ground.roadAt(tx * TILE + 16, ty * TILE + 16)
      if (hit) {
        cls[i] = Math.abs(hit.off) <= (hit.road.w / 2) * TILE ? 1 : 2
        corridorOf[i] = hit.road.name
        continue
      }
      const m = ground.tileMat(tx, ty)
      if (m === MAT.pier || m === MAT.sand || m === MAT.water) cls[i] = 4
      else if (parks.some((a) => inPoly(tx + 0.5, ty + 0.5, a.pts))) cls[i] = 4
    }

  /** Reserves the shortest open path from a door to the nearest sidewalk, so later buildings can't wall it in. */
  const keepPathToStreet = (sx: number, sy: number) => {
    const prev = new Map<number, number>()
    const start = sy * W + sx
    prev.set(start, start)
    const queue = [start]
    while (queue.length) {
      const cur = queue.shift()!
      const c = cls[cur]
      if (c === 1 || c === 2) {
        for (let k = prev.get(cur)!; k !== start; k = prev.get(k)!) if (cls[k] === 0 || cls[k] === 4) cls[k] = 7
        if (cls[start] === 0) cls[start] = 7
        return
      }
      if (prev.size > 4000) return
      const x = cur % W
      const y = (cur / W) | 0
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const ni = ny * W + nx
        if (prev.has(ni)) continue
        const nc = cls[ni]
        if (nc !== 0 && nc !== 4 && nc !== 7 && nc !== 1 && nc !== 2) continue
        prev.set(ni, cur)
        queue.push(ni)
      }
    }
  }
  const buildings: Building[] = []
  const owner = new Int32Array(W * H)
  const take = (b: Building) => {
    buildings.push(b)
    for (let y = b.y; y < b.y + b.d; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue
        owner[y * W + x] = buildings.length
        if (b.solid) {
          cls[y * W + x] = 5
          cells[y * W + x] = Cell.Solid
        }
      }
    if (b.door) {
      cells[b.door.y * W + b.door.x] = Cell.Open
      // Keep the step in front of every door clear of other buildings.
      const front = (b.door.y + 1) * W + b.door.x
      if (b.door.y + 1 < H && cls[front] === 0) cls[front] = 7
    }
  }

  // 3. Fixed places.
  for (const { f, foot, x, y } of fixedFoot) {
    const lm = f.landmark ? landmark(f.landmark) : undefined
    const solid = f.solid ?? lm?.solid ?? true
    const fits = (fx: number, fy: number) => {
      for (let yy = fy; yy < fy + foot[1]; yy++)
        for (let xx = fx; xx < fx + foot[0]; xx++) {
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false
          const c = cls[yy * W + xx]!
          if (solid ? c !== 0 && c !== 4 : c === 5) return false
        }
      // Offices without a landmark sprite open onto a sidewalk, like every other building.
      if (!f.landmark) {
        const fc = cls[(fy + foot[1]) * W + fx + Math.floor(foot[0] / 2)]
        if (fc !== 1 && fc !== 2) return false
      }
      return true
    }
    const spot = solid ? placeNear(fits, x, y, 24) : [x, y]
    if (!spot) continue
    const doorCol = f.landmark ? (lm?.door ?? null) : Math.floor(foot[0] / 2)
    const district = districtAt(spot[0], spot[1])
    const company = f.company ? (BIG_TECH.find((c) => c.name === f.company) ?? { name: f.company, industry: f.industry ?? 'saas', blurb: undefined }) : undefined
    const kind = f.kind
    const pk = PLACES.find((p) => p.id === kind)
    const b: Building = {
      id: f.id,
      map: spec.id,
      x: spot[0],
      y: spot[1],
      w: foot[0],
      d: foot[1],
      door: doorCol === null || !solid ? null : { x: spot[0] + doorCol, y: spot[1] + foot[1] - 1 },
      kind,
      name: f.name,
      district: district?.name ?? spec.name,
      tier: district?.tier ?? 3,
      floors: f.floors ?? 1,
      landmark: f.landmark,
      solid,
      interior: f.interior ?? pk?.interior ?? (kind === 'office' ? 'office_lobby' : null),
      people: f.people ?? pk?.people ?? [['employee', 3]],
      sells: f.sells ?? pk?.sells ?? [],
      tags: f.tags ?? pk?.tags ?? (kind === 'office' ? ['tenants', 'lease_office'] : []),
      company: company ? { name: company.name, industry: company.industry, blurb: company.blurb } : undefined,
    }
    if (!f.landmark) b.look = lookFor(b, district, rng(hashStr(f.id)), [f.style ?? 'glass'])
    take(b)
    if (b.door) keepPathToStreet(b.door.x, b.door.y + 1)
  }

  // 4. Stations: an entrance object beside the sidewalk.
  const stations: Station[] = []
  const props: Placed[] = []
  const propTaken = new Uint8Array(W * H)
  const putProp = (kind: string, x: number, y: number, fw = 1, fh = 1, variant = 0, solid = true, data?: Record<string, unknown>) => {
    for (let yy = y; yy < y + fh; yy++)
      for (let xx = x; xx < x + fw; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false
        if (propTaken[yy * W + xx]) return false
      }
    for (let yy = y; yy < y + fh; yy++)
      for (let xx = x; xx < x + fw; xx++) {
        propTaken[yy * W + xx] = 1
        if (solid) cells[yy * W + xx] = Cell.Solid
      }
    props.push({ kind, x, y, variant, data })
    return true
  }
  for (const s of spec.stops) {
    const [sx, sy] = [Math.round(s.at[0]), Math.round(s.at[1])]
    if (s.line === 'caltrain') {
      const b = s.building ? buildings.find((bb) => bb.id === s.building) : undefined
      const exit = b?.door ? { x: b.door.x, y: b.door.y + 1 } : { x: sx, y: sy }
      stations.push({ id: s.id, name: s.name, line: 'caltrain', x: exit.x, y: exit.y - 1, exit, building: b?.id })
      continue
    }
    if (s.line === 'ferry') {
      // A dock: the walkable tile nearest the water.
      const spot = placeNear((x, y) => cls[y * W + x] !== 3 && cls[y * W + x] !== 5 && [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => cls[(y + dy!) * W + x + dx!] === 3), sx, sy, 10)
      if (!spot) continue
      stations.push({ id: s.id, name: s.name, line: 'ferry', x: spot[0], y: spot[1], exit: { x: spot[0], y: spot[1] } })
      putProp('buoy', spot[0], spot[1], 1, 1, 0, false, { station: s.id })
      continue
    }
    // BART: a 2x2 entrance on buildable ground with a sidewalk or road just below.
    const spot = placeNear(
      (x, y) => {
        for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) if (cls[yy * W + xx] !== 0 && cls[yy * W + xx] !== 4) return false
        return cls[(y + 2) * W + x] === 2 || cls[(y + 2) * W + x] === 1
      },
      sx,
      sy - 2,
      12,
    )
    if (!spot) continue
    putProp('bart_entrance', spot[0], spot[1], 2, 2, 0, true, { station: s.id })
    cells[(spot[1] + 1) * W + spot[0]] = Cell.Open
    cells[(spot[1] + 1) * W + spot[0] + 1] = Cell.Open
    for (let yy = spot[1]; yy < spot[1] + 2; yy++) for (let xx = spot[0]; xx < spot[0] + 2; xx++) cls[yy * W + xx] = 5
    stations.push({ id: s.id, name: s.name, line: 'bart', x: spot[0], y: spot[1] + 1, exit: { x: spot[0], y: spot[1] + 2 } })
  }

  // 5. Buildings facing every east-west stretch of sidewalk.
  const buildable = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && cls[y * W + x] === 0
  const front = (x: number, y: number) => {
    const c = cls[y * W + x]
    return c === 2 || c === 1
  }
  for (let y = 1; y < H - 1; y++) {
    let x = 0
    while (x < W) {
      if (!buildable(x, y) || !front(x, y + 1)) {
        x++
        continue
      }
      const district = districtAt(x, y)
      const r = rng(hashStr(`b${x},${y}`) ^ seed)
      const corridor = !!district?.corridors?.includes(corridorOf[(y + 1) * W + x] ?? '')
      const kind = chooseKind(spec, r, district, corridor)
      // Size within the kind's range, shrunk to fit.
      let w = r.int(kind.w[0], kind.w[1])
      let d = r.int(kind.d[0], kind.d[1])
      if (district && (district.character === 'downtown' || district.character === 'campus') && kind.id === 'office') d = Math.max(d, 5)
      let placed = false
      for (; w >= 2 && !placed; w--) {
        let ok = true
        for (let xx = x; xx < x + w && ok; xx++) if (!buildable(xx, y) || !front(xx, y + 1)) ok = false
        if (!ok) continue
        // Depth: as deep as the block allows, at least 3.
        let dd = 1
        while (dd < d) {
          let row = true
          for (let xx = x; xx < x + w; xx++) if (!buildable(xx, y - dd)) row = false
          if (!row) break
          dd++
        }
        if (dd < 3) continue
        const b = makeBuilding(spec, kind, x, y - dd + 1, w, dd, district, r)
        take(b)
        placed = true
        x += w
      }
      if (!placed) x++
      else if (r.chance(gapChance(district))) x++
    }
  }
  // 6. Buildings along north-south streets: stacked with a walkway below each.
  for (let x = 1; x < W - 1; x++) {
    for (const side of [-1, 1] as const) {
      let y = 0
      while (y < H - 1) {
        const sx = x + side
        if (!(cls[y * W + sx] === 2) || !buildable(x, y)) {
          y++
          continue
        }
        const district = districtAt(x, y)
        const r = rng(hashStr(`v${x},${y},${side}`) ^ seed)
        const corridor = !!district?.corridors?.includes(corridorOf[y * W + sx] ?? '')
        const kind = chooseKind(spec, r, district, corridor)
        const d = r.int(3, 4)
        const want = r.int(Math.max(3, kind.w[0]), Math.max(3, kind.w[1]))
        // Grow away from the street.
        let w = 0
        while (w < want) {
          const xx = side < 0 ? x + w : x - w
          let col = true
          for (let yy = y; yy < y + d + 1; yy++) if (!buildable(xx, yy)) col = false
          if (!col) break
          w++
        }
        if (w < 3) {
          y++
          continue
        }
        const bx = side < 0 ? x : x - w + 1
        const b = makeBuilding(spec, kind, bx, y, w, d, district, r)
        // The door sits on the column next to the street; the walkway below reaches the sidewalk.
        if (b.door) b.door = { x, y: y + d - 1 }
        if (b.look) b.look.door = b.door ? b.door.x - bx : b.look.door
        take(b)
        for (let xx = bx; xx < bx + w; xx++) cls[(y + d) * W + xx] = 6 // walkway, kept clear
        y += d + 1
      }
    }
  }
  for (let i = 0; i < cls.length; i++) if (cls[i] === 6) cls[i] = 0

  // 7. Props.
  scatterProps(spec, ground, cls, cells, owner, putProp, seed, W, H)
  for (let i = 0; i < cls.length; i++) if (cls[i] === 7) cls[i] = 0

  // 8. Doors.
  const doors: Door[] = []
  for (const b of buildings) {
    if (!b.door) continue
    const knock = !b.interior
    doors.push({ x: b.door.x, y: b.door.y, to: knock ? '' : `b:${b.id}:0`, tx: 0, ty: 0, kind: knock ? 'knock' : 'door', label: b.name || undefined, data: { building: b.id } })
  }
  for (const s of stations) {
    if (s.line !== 'bart') continue
    doors.push({ x: s.x, y: s.y, to: `station:${s.id}`, tx: 0, ty: 0, kind: 'station', label: `${s.name} BART`, data: { station: s.id } })
    doors.push({ x: s.x + 1, y: s.y, to: `station:${s.id}`, tx: 0, ty: 0, kind: 'station', label: `${s.name} BART`, data: { station: s.id } })
  }

  const spawn = stations.find((s) => s.id === spec.spawnStation)?.exit ?? { x: Math.floor(W / 2), y: Math.floor(H / 2) }
  const region: City = { id: spec.id, name: spec.name, spec, districtAt, ground, cells, w: W, h: H, buildings, byId: new Map(buildings.map((b) => [b.id, b])), props, doors, stations, spawn, owner }
  built.set(spec.id, region)
  return region
}

function gapChance(d: District | undefined): number {
  if (!d) return 0.5
  if (d.character === 'residential') return d.styles.includes('sunset') ? 0.15 : 0.3
  if (d.character === 'industrial' || d.character === 'port' || d.character === 'campus') return 0.6
  return 0.35
}

function chooseKind(spec: RegionSpec, r: ReturnType<typeof rng>, d: District | undefined, corridor: boolean): PlaceKind {
  const c: Character = d?.character ?? 'residential'
  const list: [PlaceKind, number][] = []
  for (const p of PLACES) {
    let w = p.where[c] ?? 0
    if (p.corridor) w = corridor ? w * 3 : w * 0.6
    else if (corridor && (p.id === 'house' || p.id === 'apartments')) w *= 0.3
    w += spec.kindBoost?.(d, p.id) ?? 0
    if (w > 0) list.push([p, w])
  }
  return list.length ? r.weighted(list) : placeKind('house')
}

function makeBuilding(spec: RegionSpec, kind: PlaceKind, x: number, y: number, w: number, d: number, district: District | undefined, r: ReturnType<typeof rng>): Building {
  const floorsRange = kind.floors ?? district?.floors ?? [1, 3]
  let floors = r.int(floorsRange[0], floorsRange[1])
  if (district) floors = Math.max(district.floors[0], Math.min(floors, district.floors[1] + (kind.id === 'office' ? 6 : 0)))
  if (!kind.floors && kind.id !== 'house') floors = Math.min(floors, 4)
  const b: Building = {
    id: `${spec.prefix}${x}_${y}`,
    map: spec.id,
    x,
    y,
    w,
    d,
    door: { x: x + Math.floor(w / 2), y: y + d - 1 },
    kind: kind.id,
    name: kind.name(r, district?.id ?? ''),
    district: district?.name ?? spec.name,
    tier: district?.tier ?? 3,
    floors,
    solid: true,
    interior: kind.interior,
    people: kind.people,
    sells: kind.sells ?? [],
    tags: kind.tags ?? [],
    hours: kind.hours,
  }
  if (kind.id === 'office' || kind.id === 'startup_loft') {
    // Some offices belong to a parody big-tech company; most hold several small tenants.
    if (r.chance(0.12)) {
      const c = r.pick(BIG_TECH)
      b.company = { name: c.name, industry: c.industry, blurb: c.blurb }
    }
  }
  b.look = lookFor(b, district, r, kind.styles)
  return b
}

function lookFor(b: Building, district: District | undefined, r: ReturnType<typeof rng>, kindStyles?: readonly BuildingStyle[]): BuildingLook {
  const dStyles = (district?.styles ?? ['edwardian']) as BuildingStyle[]
  let style: BuildingStyle
  if (b.kind === 'house') style = r.pick(dStyles.filter((s) => s !== 'storefront' && s !== 'garage' && s !== 'glass' && s !== 'tower').concat(['edwardian'])) as BuildingStyle
  else if (kindStyles?.length) style = dStyles.find((s) => kindStyles.includes(s)) ?? kindStyles[0]!
  else if (b.kind === 'office') style = r.pick(dStyles.filter((s) => s === 'tower' || s === 'glass' || s === 'stone' || s === 'warehouse').concat(['glass'])) as BuildingStyle
  else style = r.pick(dStyles)
  if (style === 'tower' && b.floors < 8) style = 'glass'
  const palette = district?.palette ?? ['#c9c2b0']
  const pk = PLACES.find((p) => p.id === b.kind)
  return {
    style,
    w: b.w,
    d: b.d,
    floors: b.floors,
    color: r.pick(palette),
    trim: r.pick(['#f2efe6', '#e8e0cc', '#3a3a44', '#d8c8a8', '#ffffff']),
    roof: r.pick(['#6b6560', '#5a5048', '#7a5a4a', '#4a4a52']),
    door: b.door ? b.door.x - b.x : Math.floor(b.w / 2),
    sign: pk?.sign || b.company ? (b.company ? b.company.name.toUpperCase() : b.name.toUpperCase()).slice(0, Math.max(4, b.w * 7)) : undefined,
    awning: pk?.awnings ? r.pick(pk.awnings) : undefined,
    shop: !!pk && pk.id !== 'house' && pk.id !== 'apartments' && pk.id !== 'office' && pk.id !== 'hacker_house',
    mural: (district?.id === 'mission' || district?.id === 'soma') && r.chance(0.2),
    garage: style === 'sunset' || (style === 'marina' && r.chance(0.6)),
    seed: hashStr(b.id),
  }
}

function scatterProps(
  spec: RegionSpec,
  ground: VectorGround,
  cls: Uint8Array,
  cells: Uint8Array,
  owner: Int32Array,
  put: (kind: string, x: number, y: number, fw?: number, fh?: number, variant?: number, solid?: boolean, data?: Record<string, unknown>) => boolean,
  seed: number,
  W: number,
  H: number,
): void {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 9 : cls[y * W + x]!)
  const free = (x: number, y: number) => at(x, y) === 0 && !owner[y * W + x]
  const districtAt = (x: number, y: number) => districtIn(spec.districts, x, y)
  // Park trees and furniture.
  for (const area of spec.areas) {
    if (!area.trees && !area.name) continue
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < area.pts.length; i += 2) {
      minX = Math.min(minX, area.pts[i]!)
      maxX = Math.max(maxX, area.pts[i]!)
      minY = Math.min(minY, area.pts[i + 1]!)
      maxY = Math.max(maxY, area.pts[i + 1]!)
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue
        if (!inPoly(x + 0.5, y + 0.5, area.pts)) continue
        const c = at(x, y)
        if (c !== 4 && c !== 0) continue
        if (cells[y * W + x] !== Cell.Open) continue
        const h = hash01(x, y, seed)
        const m = ground.tileMat(x, y)
        if (m === 'road' || m === 'walk') continue
        if (area.trees && h < area.trees.density) {
          const kinds = area.trees.kinds
          const kind = kinds[Math.floor(hash01(x, y, 7) * kinds.length)]!
          if (kind === 'tree_cypress') put(kind, x, y, 2, 1, 0)
          else put(kind, x, y, 1, 1, Math.floor(h * 1000))
        } else if (m === MAT.lawn || m === MAT.grass) {
          if (h > 0.996) put('bench', x, y, 2, 1, 0)
          else if (h > 0.993) put('picnic_table', x, y, 2, 2)
          else if (h > 0.99) put('flower_bed', x, y, 1, 1, Math.floor(h * 100), false)
        } else if (m === MAT.dry && h > 0.93) put('tall_grass', x, y, 1, 1, 0, false)
        else if (m === MAT.plaza && h > 0.985) put('bench', x, y, 2, 1, 1)
        else if (m === MAT.sand && area.name === 'Ocean Beach' && h > 0.997) put('bonfire_ring', x, y)
      }
  }
  // Street furniture along sidewalks: trees, lamps, hydrants, scooters.
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (at(x, y) !== 2) continue
      const h = hash01(x, y, seed + 1)
      // Not in front of doors.
      if (at(x, y - 1) === 5 && cells[(y - 1) * W + x] === Cell.Open) continue
      if (at(x, y - 1) === 7 || at(x - 1, y) === 7 || at(x + 1, y) === 7) continue
      const district = districtAt(x, y)
      const leafy = district && district.character !== 'industrial' && district.character !== 'port'
      if (h < 0.035 && leafy) {
        const hit = ground.roadAt(x * TILE + 16, y * TILE + 16)
        const name = hit?.road.name ?? ''
        const palm = !!spec.palms?.includes(name)
        put(palm ? 'tree_palm' : 'tree_street', x, y, 1, 1, Math.floor(h * 997))
      } else if (h < 0.05) put('lamp_post', x, y)
      else if (h < 0.054 && district && district.character !== 'park') put('lemon_scooter', x, y, 1, 1, 0, false)
      else if (h < 0.057) put('fire_hydrant', x, y, 1, 1, Math.floor(h * 1000))
      else if (h < 0.06) put('trash_bins', x, y)
      else if (h < 0.0615 && (district?.character === 'mixed' || district?.character === 'downtown')) put('newspaper_box', x, y)
      else if (h < 0.063 && district?.character === 'soma') put('delivery_robot', x, y, 1, 1, 0, false)
    }
  // Lots beside sidewalks: bike docks, bus shelters, billboards, food trucks.
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 4; x++) {
      const h = hash01(x, y, seed + 2)
      if (h > 0.012) continue
      if (!free(x, y) || !free(x + 1, y) || !free(x + 2, y)) continue
      if (at(x, y + 1) !== 2 || at(x + 1, y + 1) !== 2 || at(x + 2, y + 1) !== 2) continue
      const district = districtAt(x, y)
      const c = district?.character
      if (h < 0.004) put('bike_dock', x, y, 3, 1)
      else if (h < 0.007 && (c === 'soma' || c === 'industrial') && free(x + 3, y)) put('billboard', x, y, 4, 1, Math.floor(h * 1e5))
      else if (h < 0.01) put('bus_shelter', x, y, 3, 1)
      else if (c === 'soma' || c === 'downtown') put('food_truck', x, y - 1, 3, 2, Math.floor(h * 1e5))
    }
  // Named spots.
  const near: Near = (kind, x, y, fw = 1, fh = 1, variant = 0, solid = true) => {
    const spot = placeNear((px, py) => {
      for (let yy = py; yy < py + fh; yy++) for (let xx = px; xx < px + fw; xx++) if (at(xx, yy) !== 0 && at(xx, yy) !== 4) return false
      return true
    }, Math.round(x), Math.round(y), 8)
    if (spot) put(kind, spot[0], spot[1], fw, fh, variant, solid)
  }
  spec.spots?.(near)
}

const PARK_SIGN_ORDER = ['DOLORES PARK', 'GOLDEN GATE PARK', 'PRESIDIO', 'CRISSY FIELD', 'OCEAN BEACH', 'ALAMO SQUARE', 'LANDS END', 'TWIN PEAKS', 'UNION SQUARE', 'MARINA GREEN', 'WASHINGTON SQ', 'BUENA VISTA', 'BERNAL HILL', 'MISSION BAY', 'SELLFORCE PARK', 'STERN GROVE', 'LAKE MERCED', 'AQUATIC PARK', 'PANHANDLE', 'GLEN CANYON']

/** San Francisco itself. */
export const SF_SPEC: RegionSpec = {
  id: 'sf',
  name: 'San Francisco',
  prefix: 'b',
  w: MAP_W,
  h: MAP_H,
  land: [MAINLAND, ...ISLANDS],
  areas: AREAS,
  roads: ROADS,
  districts: DISTRICTS,
  fixed: FIXED,
  stops: STOPS,
  grid: { gx: 12, gy: 10, ox: 4, oy: 3 },
  seed: 'san-francisco',
  swimReach: 6,
  spawnStation: 'powell',
  palms: ['The Embarcadero', 'Market St', 'Valencia St'],
  kindBoost(d, kind) {
    if (kind === 'vc_firm') return d?.id === 'jacksonsq' ? 30 : d?.id === 'fidi' ? 3 : 0
    if (kind === 'hacker_house') return d?.id === 'lowerhaight' ? 6 : d?.id === 'hayes' ? 3 : d?.id === 'mission' ? 2 : d?.id === 'pacheights' ? 1 : 0
    if (kind === 'office' && d?.id === 'presidio') return 10
    return 0
  },
  spots(near) {
    const at = (kind: string, lat: number, lon: number, fw = 1, fh = 1, variant = 0, solid = true) => {
      const [x, y] = ll(lat, lon)
      near(kind, x, y, fw, fh, variant, solid)
    }
    at('sea_lions', 37.8095, -122.4105, 3, 2)
    at('sea_lions', 37.8098, -122.4095, 3, 2, 1)
    for (let i = 0; i < 5; i++) at('dog', 37.7598 + (i % 3) * 0.0008, -122.4278 + i * 0.0005, 1, 1, i, false)
    at('bison', 37.7695, -122.4985, 2, 1)
    at('bison', 37.7698, -122.4975, 2, 1, 1)
    at('telescope', 37.7545, -122.4478)
    at('telescope', 37.7865, -122.5045)
    at('fountain', 37.7875, -122.4072, 2, 2)
    at('dewey_monument', 37.7877, -122.4072, 2, 2)
    at('fountain', 37.7948, -122.3955, 2, 2)
    at('statue', 37.8005, -122.4095)
    at('chess_table', 37.7835, -122.4085)
    at('chess_table', 37.7832, -122.4082)
    at('playground', 37.7605, -122.4262, 3, 2)
    at('tent_event', 37.8062, -122.4385, 3, 3)
    at('food_truck', 37.8058, -122.4305, 3, 2, 0)
    at('food_truck', 37.8058, -122.4295, 3, 2, 1)
    at('food_truck', 37.8058, -122.4285, 3, 2, 2)
    at('rainbow_flag', 37.7625, -122.4352)
    at('lifeguard_tower', 37.7605, -122.5095, 2, 2)
    at('boat_fishing', 37.8092, -122.4175, 3, 2)
    at('boat_fishing', 37.8094, -122.4155, 3, 2, 1)
    at('sailboat_moored', 37.8075, -122.4425, 2, 2)
    at('sailboat_moored', 37.8078, -122.4415, 2, 2, 1)
    for (let i = 0; i < 4; i++) at('port_crane', 37.7445 - i * 0.0015, -122.3855 + i * 0.0018, 3, 2)
    for (let i = 0; i < 14; i++) at('shipping_container', 37.7425 - (i % 5) * 0.0009, -122.3835 + Math.floor(i / 5) * 0.0016, 2, 1, i)
    const signs: [string, number, number][] = [
      ['DOLORES PARK', 37.7613, -122.427], ['GOLDEN GATE PARK', 37.7735, -122.4548], ['PRESIDIO', 37.7885, -122.4485], ['CRISSY FIELD', 37.8035, -122.4505],
      ['OCEAN BEACH', 37.7605, -122.5088], ['ALAMO SQUARE', 37.7773, -122.4345], ['LANDS END', 37.7835, -122.5045], ['TWIN PEAKS', 37.7575, -122.4458],
      ['UNION SQUARE', 37.788, -122.4075], ['MARINA GREEN', 37.807, -122.438], ['WASHINGTON SQ', 37.801, -122.4098], ['BUENA VISTA', 37.7702, -122.4405],
      ['BERNAL HILL', 37.7445, -122.4148], ['MISSION BAY', 37.7725, -122.391], ['STERN GROVE', 37.7375, -122.476], ['LAKE MERCED', 37.733, -122.4935],
      ['AQUATIC PARK', 37.807, -122.4225], ['PANHANDLE', 37.7738, -122.446], ['GLEN CANYON', 37.7425, -122.441],
    ]
    for (const [text, lat, lon] of signs) at('sign_board', lat, lon, 2, 1, Math.max(0, PARK_SIGN_ORDER.indexOf(text)))
  },
}

/** San Francisco. */
export function buildCity(): City {
  return buildRegion(SF_SPEC)
}

/** The building at a tile, if any. */
export function buildingAt(city: City, x: number, y: number): Building | undefined {
  if (x < 0 || y < 0 || x >= city.w || y >= city.h) return undefined
  const i = city.owner[y * city.w + x]!
  return i ? city.buildings[i - 1] : undefined
}
