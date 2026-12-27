// The side map as real pixel art: a round, GBA-style town map zoomed in on a slice of the city
// around the player. It is built from the real world: ground materials (grass, water, sand, rock),
// roads and paths, building roofs, trees, rocks and flowers, with a little pixel detail on top.
// Pure and seeded, so the page draws it and the tests check it without a browser.
import { MAT, type VectorGround } from '../../engine/ground'
import { hash } from '../../engine/math'
import { Cell, TILE, type GameMap } from '../../engine/types'
import type { Building } from './city'
import { isHiringSpot, isInvestorSpot } from './spots'

/** Tiles from the player to the edge of the round map, and art pixels per tile. */
export const MINIMAP_RADIUS = 18
export const MINIMAP_TILE_PX = 6
export const MINIMAP_SIZE = (MINIMAP_RADIUS * 2 + 1) * MINIMAP_TILE_PX
/** One tile is about 35 metres on the real city map. */
export const METERS_PER_TILE = 35

type Rgb = readonly [number, number, number]
const C = (r: number, g: number, b: number): Rgb => [r, g, b]

/** The map's small palette. */
export const MM = {
  grass: C(95, 168, 74),
  grassLight: C(124, 196, 90),
  grassDark: C(74, 140, 63),
  forest: C(52, 112, 68),
  forestDark: C(38, 88, 56),
  water: C(63, 134, 200),
  waterDeep: C(44, 95, 158),
  waterLight: C(120, 180, 230),
  foam: C(207, 234, 245),
  path: C(232, 201, 143),
  pathDark: C(196, 160, 100),
  road: C(214, 183, 126),
  roadLine: C(250, 242, 214),
  sand: C(240, 217, 160),
  rock: C(154, 150, 165),
  rockDark: C(104, 100, 120),
  rockLight: C(200, 198, 214),
  plaza: C(236, 214, 170),
  concrete: C(190, 188, 180),
  floor: C(217, 199, 168),
  floorLine: C(190, 170, 136),
  wall: C(90, 82, 116),
  wallTop: C(128, 118, 160),
  trunk: C(102, 72, 48),
  treeGreen: C(47, 112, 64),
  treeGreenLight: C(82, 152, 82),
  treeGreenDark: C(30, 80, 50),
  treePurple: C(132, 84, 184),
  treePurpleLight: C(178, 126, 224),
  treePurpleDark: C(88, 52, 132),
  outline: C(36, 30, 54),
  empty: C(18, 16, 36),
} as const

/** Roof colours for buildings, picked per building. */
export const ROOF_COLORS: readonly Rgb[] = [
  C(200, 85, 61),
  C(217, 131, 60),
  C(74, 111, 165),
  C(63, 125, 122),
  C(123, 94, 167),
  C(138, 100, 72),
  C(90, 140, 160),
  C(170, 78, 96),
]

const K = { deep: 0, water: 1, sand: 2, grass: 3, forest: 4, rock: 5, path: 6, road: 7, building: 8, plaza: 9, flowers: 10, concrete: 11, floor: 12, wall: 13 } as const
type Kind = (typeof K)[keyof typeof K]

const tileKey = (tx: number, ty: number, seed: number) => hash(tx, ty, seed)
const h01 = (tx: number, ty: number, seed: number) => tileKey(tx, ty, seed) / 4294967296
const isWater = (k: Kind) => k === K.deep || k === K.water
const isPaved = (k: Kind) => k === K.path || k === K.road || k === K.building || k === K.plaza

export interface MinimapArtInput {
  map: GameMap
  /** Outdoor ground of the region (when outdoors). */
  ground?: VectorGround
  /** Which building occupies each outdoor tile (index+1, 0 none). */
  owner?: Int32Array
  buildings?: Building[]
  /** The player's tile. */
  ptx: number
  pty: number
  radius?: number
  tilePx?: number
}

/** Builds the RGBA pixels of the round map slice, size = (2 * radius + 1) * tilePx on a side. */
export function buildMinimapPixels(inp: MinimapArtInput): Uint8ClampedArray {
  const R = inp.radius ?? MINIMAP_RADIUS
  const P = inp.tilePx ?? MINIMAP_TILE_PX
  const n = R * 2 + 1
  const size = n * P
  const px = new Uint8ClampedArray(size * size * 4)
  const { map } = inp
  const ox = inp.ptx - R
  const oy = inp.pty - R
  const outdoor = map.outdoor && !!inp.ground

  const kinds = new Uint8Array(n * n)
  const roof = new Int16Array(n * n).fill(-1)

  for (let sy = 0; sy < n; sy++) {
    for (let sx = 0; sx < n; sx++) {
      const tx = ox + sx
      const ty = oy + sy
      const i = sy * n + sx
      if (outdoor) {
        const g = inp.ground!
        const b = inp.owner && tx >= 0 && ty >= 0 && tx < map.w && ty < map.h ? inp.owner[ty * map.w + tx]! - 1 : -1
        if (b >= 0) {
          kinds[i] = K.building
          roof[i] = b
          continue
        }
        if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) {
          kinds[i] = K.deep
          continue
        }
        kinds[i] = outdoorKind(g, tx, ty)
      } else {
        if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) {
          kinds[i] = K.wall
          continue
        }
        kinds[i] = map.cells[ty * map.w + tx] === Cell.Open || map.cells[ty * map.w + tx] === Cell.Swim ? K.floor : K.wall
      }
    }
  }

  const kindAt = (sx: number, sy: number): Kind => (sx < 0 || sy < 0 || sx >= n || sy >= n ? K.deep : (kinds[sy * n + sx]! as Kind))
  const roofAt = (sx: number, sy: number): number => (sx < 0 || sy < 0 || sx >= n || sy >= n ? -1 : roof[sy * n + sx]!)

  const put = (x: number, y: number, c: Rgb) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const j = (y * size + x) * 4
    px[j] = c[0]
    px[j + 1] = c[1]
    px[j + 2] = c[2]
    px[j + 3] = 255
  }
  const light = (c: Rgb, f: number): Rgb => [Math.max(0, Math.min(255, Math.round(c[0] * f))), Math.max(0, Math.min(255, Math.round(c[1] * f))), Math.max(0, Math.min(255, Math.round(c[2] * f)))]

  // ---------------------------------------------------------------- base tiles
  for (let sy = 0; sy < n; sy++) {
    for (let sx = 0; sx < n; sx++) {
      const tx = ox + sx
      const ty = oy + sy
      const k = kindAt(sx, sy) as Kind
      const baseX = sx * P
      const baseY = sy * P
      for (let py = 0; py < P; py++) {
        for (let pp = 0; pp < P; pp++) {
          const ax = baseX + pp
          const ay = baseY + py
          const r = (hash(ax, ay, 11) & 1023) / 1023
          let c: Rgb
          switch (k) {
            case K.deep: {
              c = MM.waterDeep
              if ((ax + ay * 2) % 17 === 0 && r > 0.2) c = light(MM.waterDeep, 1.12)
              break
            }
            case K.water: {
              c = MM.water
              if (((ax + ay * 2) % 19 === 0 && r > 0.3) || (py === 1 && h01(tx, ty, 3) > 0.6)) c = MM.waterLight
              else if (r < 0.05) c = light(MM.water, 0.9)
              // Foam where the water meets land.
              if (pp === 0 && !isWater(kindAt(sx - 1, sy))) c = MM.foam
              else if (pp === P - 1 && !isWater(kindAt(sx + 1, sy))) c = MM.foam
              else if (py === 0 && !isWater(kindAt(sx, sy - 1))) c = MM.foam
              else if (py === P - 1 && !isWater(kindAt(sx, sy + 1))) c = MM.foam
              break
            }
            case K.sand: {
              c = r < 0.08 ? light(MM.sand, 0.93) : r > 0.96 ? light(MM.sand, 1.05) : MM.sand
              break
            }
            case K.grass: {
              c = r < 0.09 ? MM.grassLight : r > 0.92 ? MM.grassDark : MM.grass
              if (r > 0.996) c = h01(tx, ty, 13) > 0.5 ? C(246, 240, 214) : C(240, 214, 80)
              break
            }
            case K.flowers: {
              c = r < 0.08 ? MM.grassLight : MM.grass
              if (hash(ax, ay, 17) % 23 === 0) c = [C(232, 107, 138), C(242, 210, 75), C(244, 241, 228), C(154, 107, 216)][hash(ax, ay, 19) & 3]!
              break
            }
            case K.forest: {
              c = r < 0.12 ? light(MM.forest, 1.15) : r > 0.9 ? MM.forestDark : MM.forest
              break
            }
            case K.rock: {
              c = r < 0.12 ? MM.rockLight : r > 0.88 ? MM.rockDark : MM.rock
              break
            }
            case K.path: {
              c = r < 0.08 ? MM.pathDark : r > 0.95 ? light(MM.path, 1.05) : MM.path
              const edge = pp === 0 || py === 0 || pp === P - 1 || py === P - 1
              if (edge && !isPaved(kindAt(pp === 0 ? sx - 1 : pp === P - 1 ? sx + 1 : sx, py === 0 ? sy - 1 : py === P - 1 ? sy + 1 : sy))) c = MM.pathDark
              break
            }
            case K.road: {
              c = r < 0.1 ? MM.pathDark : r > 0.94 ? MM.roadLine : MM.road
              const edge = pp === 0 || py === 0 || pp === P - 1 || py === P - 1
              if (edge && !isPaved(kindAt(pp === 0 ? sx - 1 : pp === P - 1 ? sx + 1 : sx, py === 0 ? sy - 1 : py === P - 1 ? sy + 1 : sy))) c = MM.pathDark
              // A dashed lane mark down the middle of each road tile.
              if ((tx + ty) % 2 === 0 && pp === 3 && py >= 2 && py <= 3) c = MM.roadLine
              break
            }
            case K.plaza: {
              c = r < 0.08 ? MM.pathDark : r > 0.94 ? light(MM.plaza, 1.04) : MM.plaza
              break
            }
            case K.concrete: {
              c = r < 0.08 ? light(MM.concrete, 0.9) : r > 0.94 ? light(MM.concrete, 1.06) : MM.concrete
              break
            }
            case K.building: {
              const idx = Math.max(0, roofAt(sx, sy))
              const same = (sx2: number, sy2: number) => roofAt(sx2, sy2) === idx
              const base = ROOF_COLORS[idx % ROOF_COLORS.length]!
              c = base
              if (pp === 0 && !same(sx - 1, sy)) c = light(base, 1.22)
              else if (pp === P - 1 && !same(sx + 1, sy)) c = MM.outline
              else if (py === 0 && !same(sx, sy - 1)) c = light(base, 1.15)
              else if (py === P - 1 && !same(sx, sy + 1)) c = MM.outline
              else if (r < 0.07) c = light(base, 0.88)
              else if (hash(ax, ay, 23) % 41 === 0) c = light(base, 1.18)
              break
            }
            case K.floor: {
              const line = pp === 0 || py === 0
              c = line ? MM.floorLine : r < 0.05 ? MM.floorLine : MM.floor
              break
            }
            default: {
              // Wall
              c = py === 0 ? MM.wallTop : py === P - 1 ? light(MM.wall, 0.72) : r > 0.94 ? MM.wallTop : MM.wall
              break
            }
          }
          put(ax, ay, c)
        }
      }

      // Indoor maps: draw furniture and doors as small blocks.
      if (!outdoor && tx >= 0 && ty >= 0 && tx < map.w && ty < map.h) {
        if (map.doors.some((d) => d.x === tx && d.y === ty)) {
          paintRect(put, baseX + 1, baseY + 2, P - 2, P - 3, MM.path)
        }
        const o = map.objects.find((it) => it.x === tx && it.y === ty)
        if (o) {
          const col = furnitureColor(o.kind)
          paintRect(put, baseX + 1, baseY + 1, P - 2, P - 2, col)
          put(baseX + 1, baseY + 1, light(col, 1.3))
        }
      }
    }
  }

  // ---------------------------------------------------------------- props: trees, rocks, flowers
  if (outdoor) {
    // Small decorative trees inside big green areas, like tufts on a GBA town map.
    for (let sy = 0; sy < n; sy++) {
      for (let sx = 0; sx < n; sx++) {
        const k = kindAt(sx, sy)
        const tx = ox + sx
        const ty = oy + sy
        const h = hash(tx, ty, 41)
        if ((k === K.forest && h % 5 === 0) || (k === K.grass && h % 29 === 0)) {
          const mx = sx * P + 1 + (h >>> 4) % Math.max(1, P - 3)
          const my = sy * P + 1 + (h >>> 9) % Math.max(1, P - 3)
          const purple = (h >>> 14) % 3 === 0
          paintMiniTree(put, mx, my, purple, 2)
        }
      }
    }
    for (const o of map.objects) {
      if (o.kind.startsWith('tree_')) {
        const cx = (o.x - ox + 0.5) * P
        const cy = (o.y - oy + 0.5) * P
        if (cx < -P * 3 || cy < -P * 3 || cx > size + P * 3 || cy > size + P * 3) continue
        const big = o.kind === 'tree_redwood' || o.kind === 'tree_eucalyptus' || o.kind === 'tree_cypress' || o.kind === 'tree_pine' || o.kind === 'tree_palm'
        const bigR = (big ? 2.3 : 1.7) * P
        const h = hash(o.x, o.y, 47)
        const purple = o.kind === 'tree_blossom' || h % 3 === 0
        paintTree(put, cx, cy, bigR, purple)
      } else if (o.kind === 'rock') {
        const cx = (o.x - ox + 0.5) * P
        const cy = (o.y - oy + 0.5) * P
        paintRock(put, cx, cy, 1.2 * P)
      } else if (o.kind === 'flower_bed') {
        const cx = (o.x - ox + 0.5) * P
        const cy = (o.y - oy + 0.5) * P
        for (let i = 0; i < 5; i++) {
          const fx = Math.round(cx + ((hash(o.x, i, 51) & 7) - 3.5) * 0.45 * P)
          const fy = Math.round(cy + ((hash(o.x, i, 53) & 7) - 3.5) * 0.45 * P)
          put(fx, fy, [C(232, 107, 138), C(242, 210, 75), C(244, 241, 228), C(154, 107, 216)][i & 3]!)
        }
      }
    }
  }

  return px
}

/** What one outdoor tile shows: road, path, water, park, building land or rock. */
function outdoorKind(g: VectorGround, tx: number, ty: number): Kind {
  const cx = (tx + 0.5) * TILE
  const cy = (ty + 0.5) * TILE
  const hit = g.roadAt(cx, cy)
  if (hit) {
    const half = (hit.road.w / 2) * TILE
    const off = Math.abs(hit.off)
    if (hit.road.style === 'path' || hit.road.style === 'bikeway') {
      if (off <= half) return K.path
    } else if (off <= half) return K.road
    else if (hit.road.walk > 0 && off <= half + hit.road.walk * TILE) return K.path
  }
  const mat = g.areaAt(cx, cy)
  switch (mat) {
    case MAT.water:
      return g.depthAt(cx, cy) <= 3 ? K.water : K.deep
    case MAT.sand:
    case MAT.pier:
      return K.sand
    case MAT.grass:
    case MAT.lawn:
    case MAT.garden:
    case MAT.turf:
    case MAT.yard:
      return K.grass
    case MAT.flowers:
      return K.flowers
    case MAT.forest:
    case MAT.marsh:
      return K.forest
    case MAT.rock:
      return K.rock
    case MAT.plaza:
      return K.plaza
    case MAT.sidewalk:
    case MAT.dirt:
    case MAT.brick:
      return K.path
    case MAT.asphalt:
    case MAT.rail:
    case MAT.court:
    case MAT.rubber:
      return K.road
    case MAT.concrete:
      return K.concrete
    default:
      return K.grass
  }
}

function paintRect(put: (x: number, y: number, c: Rgb) => void, x: number, y: number, w: number, h: number, c: Rgb): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, c)
}

function paintTree(put: (x: number, y: number, c: Rgb) => void, cx: number, cy: number, r: number, purple: boolean): void {
  const base = purple ? MM.treePurple : MM.treeGreen
  const hi = purple ? MM.treePurpleLight : MM.treeGreenLight
  const lo = purple ? MM.treePurpleDark : MM.treeGreenDark
  // Trunk.
  const ty = Math.round(cy + r * 0.55)
  paintRect(put, Math.round(cx) - 1, ty, 2, Math.max(2, Math.round(r * 0.7)), MM.trunk)
  // Canopy.
  const y0 = Math.floor(cy - r)
  const y1 = Math.ceil(cy + r)
  for (let y = y0; y <= y1; y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      if (d > r) continue
      const edge = d > r - 1.05
      let c = base
      if (edge) c = MM.outline
      else if (dx + dy < -r * 0.35 && d < r * 0.68) c = hi
      else if (dx + dy > r * 0.45) c = lo
      put(x, y, c)
    }
  }
  // A couple of leaf pixels.
  put(Math.round(cx - r * 0.3), Math.round(cy - r * 0.35), hi)
  put(Math.round(cx + r * 0.25), Math.round(cy - r * 0.05), lo)
}

function paintMiniTree(put: (x: number, y: number, c: Rgb) => void, mx: number, my: number, purple: boolean, r: number): void {
  const base = purple ? MM.treePurple : MM.treeGreen
  const hi = purple ? MM.treePurpleLight : MM.treeGreenLight
  const lo = purple ? MM.treePurpleDark : MM.treeGreenDark
  put(mx, my + r + 1, MM.trunk)
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (Math.abs(x) + Math.abs(y) > r + 1) continue
      const edge = Math.abs(x) + Math.abs(y) > r
      put(mx + x, my + y, edge ? MM.outline : x + y < 0 ? hi : x + y > 1 ? lo : base)
    }
  }
}

function paintRock(put: (x: number, y: number, c: Rgb) => void, cx: number, cy: number, r: number): void {
  for (let y = Math.floor(cy - r * 0.8); y <= Math.ceil(cy + r * 0.8); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = (x + 0.5 - cx) / r
      const dy = (y + 0.5 - cy) / (r * 0.8)
      if (dx * dx + dy * dy > 1) continue
      const edge = dx * dx + dy * dy > 0.72
      put(x, y, edge ? MM.outline : dx + dy < -0.35 ? MM.rockLight : dx + dy > 0.5 ? MM.rockDark : MM.rock)
    }
  }
}

function furnitureColor(kind: string): Rgb {
  const h = hash(kind.length, kind.charCodeAt(0) || 0, 61)
  return [C(140, 104, 72), C(110, 120, 160), C(150, 80, 90), C(90, 130, 110), C(160, 140, 90), C(120, 100, 150)][h % 6]!
}

// ---------------------------------------------------------------- marker overlay

/** Distance in metres between two map positions (pixels). */
export function distanceMeters(dx: number, dy: number): number {
  return Math.round((Math.hypot(dx, dy) / TILE) * METERS_PER_TILE)
}

/** A short direction hint: north, north-east, east, and so on. */
export function compassDir(dx: number, dy: number): string {
  const d = Math.hypot(dx, dy)
  if (d < TILE * 1.2) return 'here'
  const ns = dy < -0.4 * d ? 'north' : dy > 0.4 * d ? 'south' : ''
  const ew = dx > 0.4 * d ? 'east' : dx < -0.4 * d ? 'west' : ''
  const out = [ns, ew].filter(Boolean).join('-')
  return out || 'here'
}

/** The nearest POIs of one kind, closest first. */
export function nearestPois(pois: readonly Poi[], px: number, py: number, kind: Poi['kind'], limit = 1): { poi: Poi; meters: number; dir: string }[] {
  return pois
    .filter((p) => p.kind === kind)
    .map((p) => ({ poi: p, meters: distanceMeters((p.x - px) * TILE, (p.y - py) * TILE), dir: compassDir((p.x - px) * TILE, (p.y - py) * TILE) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit)
}

// ---------------------------------------------------------------- city map and places

/** Places shown on the maps, by the legend names. */
export type PoiKind = 'home' | 'coworking' | 'hire' | 'marketing' | 'food' | 'jobs' | 'bank' | 'investor' | 'target'

export interface PoiInfo {
  label: string
  color: string
  icon: string
}

/** The map legend: what each kind of marker is and how it looks. */
export const POI_INFO: Record<PoiKind, PoiInfo> = {
  home: { label: 'Home', color: '#5fd28a', icon: '⌂' },
  coworking: { label: 'Coworking', color: '#8ecbff', icon: '▣' },
  hire: { label: 'Hire spots', color: '#ff6ec7', icon: '☺' },
  marketing: { label: 'Marketing', color: '#b87adf', icon: '✦' },
  food: { label: 'Food', color: '#ffb35a', icon: '♨' },
  jobs: { label: 'Jobs', color: '#ffd34a', icon: '✎' },
  bank: { label: 'Banks', color: '#7ee0a0', icon: '¤' },
  investor: { label: 'Investor spots', color: '#4be3ff', icon: '$' },
  target: { label: 'Mission target', color: '#ffd34a', icon: '!' },
}

/** Order in which the legend is shown. */
export const POI_ORDER: PoiKind[] = ['home', 'coworking', 'hire', 'marketing', 'food', 'jobs', 'bank', 'investor', 'target']

export interface Poi {
  kind: Exclude<PoiKind, 'target'>
  /** Door tile, for drawing on the map. */
  x: number
  y: number
  name: string
  id: string
}

const FOOD_KINDS = new Set(['cafe', 'restaurant', 'taqueria', 'fine_dining', 'bar', 'boba', 'bakery', 'grocery', 'bodega', 'fish_market'])
const JOB_KINDS = new Set(['cafe', 'restaurant', 'taqueria', 'bakery', 'grocery', 'bodega', 'clothing', 'pear_store', 'dealership'])

/** Every place worth marking on the city map: your home, coworking, hire spots, marketing,
 *  food, gig jobs, banks and investors. One marker per door, so the map stays readable. */
export function cityPois(city: { buildings: readonly Building[] }, opts: { homeBuilding?: string | null } = {}): Poi[] {
  const out: Poi[] = []
  for (const b of city.buildings) {
    if (!b.door) continue
    const base = { x: b.door.x, y: b.door.y, name: b.name || b.kind, id: b.id }
    if (opts.homeBuilding && b.id === opts.homeBuilding) out.push({ kind: 'home', ...base })
    if (b.kind === 'coworking') out.push({ kind: 'coworking', ...base })
    if (isHiringSpot(b)) out.push({ kind: 'hire', ...base })
    if (b.kind === 'agency') out.push({ kind: 'marketing', ...base })
    if (FOOD_KINDS.has(b.kind)) out.push({ kind: 'food', ...base })
    if (JOB_KINDS.has(b.kind)) out.push({ kind: 'jobs', ...base })
    if (b.kind === 'bank') out.push({ kind: 'bank', ...base })
    if (isInvestorSpot(b)) out.push({ kind: 'investor', ...base })
  }
  // Draw hiring and investor markers last, so they stay visible on shared doors (cafes, coworking).
  const first = out.filter((p) => p.kind !== 'hire' && p.kind !== 'investor')
  const last = out.filter((p) => p.kind === 'hire' || p.kind === 'investor')
  return [...first, ...last]
}

/**
 * The whole outdoor city in the same pixel-art style as the side map, at `tilePx` art pixels
 * per tile. Used by the full-screen map: it is real ground, roads, roofs and trees, not an outline.
 */
export function buildCityMapPixels(inp: { map: GameMap; ground: VectorGround; owner: Int32Array; buildings?: Building[]; tilePx?: number }): { px: Uint8ClampedArray; w: number; h: number; tilePx: number } {
  const P = inp.tilePx ?? 3
  const R = Math.ceil(Math.max(inp.map.w, inp.map.h) / 2)
  const ptx = Math.floor(inp.map.w / 2)
  const pty = Math.floor(inp.map.h / 2)
  const side = (R * 2 + 1) * P
  const px = buildMinimapPixels({ ...inp, ptx, pty, radius: R, tilePx: P })
  const ox = ptx - R
  const oy = pty - R
  const w = inp.map.w * P
  const h = inp.map.h * P
  const out = new Uint8ClampedArray(w * h * 4)
  for (let ty = 0; ty < inp.map.h; ty++) {
    const sy = ty - oy
    for (let tx = 0; tx < inp.map.w; tx++) {
      const sx = tx - ox
      for (let py = 0; py < P; py++) {
        const src = ((sy * P + py) * side + sx * P) * 4
        const dst = ((ty * P + py) * w + tx * P) * 4
        out.set(px.subarray(src, src + P * 4), dst)
      }
    }
  }
  return { px: out, w, h, tilePx: P }
}

export interface MinimapOverlay {
  /** Art-pixel side of the square map. */
  size: number
  player: { x: number; y: number; dir: number }
  /** The mission target on the map, or pinned to the rim when it is off the slice. */
  target: { x: number; y: number; onMap: boolean; angle: number } | null
  /** Dotted route from the player to the target (art pixels). */
  route: { x: number; y: number }[]
}

/**
 * Where the player arrow, the mission blip, the rim arrow and the route sit on the map slice.
 * `target` is in outdoor map pixels (the same as Game.target). The player tile is the centre.
 */
export function minimapOverlay(opts: { ptx: number; pty: number; dir: number; target?: { x: number; y: number } | null; radius?: number; tilePx?: number }): MinimapOverlay {
  const R = opts.radius ?? MINIMAP_RADIUS
  const P = opts.tilePx ?? MINIMAP_TILE_PX
  const size = (2 * R + 1) * P
  const c = size / 2
  const player = { x: c, y: c, dir: opts.dir }
  if (!opts.target) return { size, player, target: null, route: [] }
  const tx = opts.target.x / TILE
  const ty = opts.target.y / TILE
  const arx = (tx - opts.ptx + R) * P
  const ary = (ty - opts.pty + R) * P
  const dx = arx - c
  const dy = ary - c
  const dist = Math.hypot(dx, dy)
  const rim = (R - 2.2) * P
  const onMap = dist <= rim
  const angle = dist > 0.001 ? Math.atan2(dy, dx) : -Math.PI / 2
  const ex = onMap ? arx : c + Math.cos(angle) * rim
  const ey = onMap ? ary : c + Math.sin(angle) * rim
  // Dotted route from the player to the blip (or to the rim arrow).
  const route: { x: number; y: number }[] = []
  const steps = Math.max(2, Math.round(dist / (P * 1.3)))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    route.push({ x: c + (ex - c) * t, y: c + (ey - c) * t })
  }
  return { size, player, target: { x: ex, y: ey, onMap, angle }, route }
}
