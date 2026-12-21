// Outdoor ground from vector shapes. A world describes land, water, parks and plazas as polygons
// and streets as polylines with widths; this module rasterises the areas onto an 8 px grid (with a
// little noise so edges look hand-drawn), keeps the streets analytic so diagonals and curbs stay
// crisp, and paints any region per pixel with procedural materials. It also derives each tile's
// walkability for the map.

import { type Color, type Pix, hex, mix, rgb, shade } from './art/pix'
import { clamp, hash, noise2, segDist } from './math'
import { Cell, type GroundPainter, TILE } from './types'

export const MAT = {
  water: 0,
  sand: 1,
  grass: 2,
  lawn: 3,
  dry: 4,
  forest: 5,
  dirt: 6,
  plaza: 7,
  sidewalk: 8,
  asphalt: 9,
  yard: 10,
  rail: 11,
  pier: 12,
  court: 13,
  rock: 14,
  garden: 15,
  brick: 16,
  turf: 17,
  rubber: 18,
  concrete: 19,
  marsh: 20,
  flowers: 21,
} as const
export type Mat = (typeof MAT)[keyof typeof MAT]

/** A filled polygon in tile coordinates ([x0, y0, x1, y1, ...]), painted in list order. */
export interface AreaFeature {
  pts: readonly number[]
  mat: Mat
  /** Paint only over land (a neighbourhood's ground stops at the shore). */
  onLand?: boolean
}

export type RoadStyle = 'street' | 'arterial' | 'boulevard' | 'path' | 'highway' | 'bridge' | 'rail' | 'alley' | 'bikeway'

/** A street, path or track along a polyline in tile coordinates. */
export interface RoadFeature {
  pts: readonly number[]
  /** Width of the paved surface, tiles. */
  w: number
  /** Width of the sidewalk on each side, tiles. */
  walk: number
  style: RoadStyle
  name?: string
  /** Paint cable car tracks or light rail in the roadway. */
  tracks?: boolean
}

export interface GroundDef {
  w: number
  h: number
  /** Polygons of land (everything else is water). */
  land: readonly (readonly number[])[]
  areas: readonly AreaFeature[]
  roads: readonly RoadFeature[]
  /** Material for land no area covers. */
  base: Mat
  seed: number
  /** Water further than this many tiles from land is too deep to swim in. */
  swimReach?: number
}

const CELL = 8 // px per raster cell
const PER_TILE = TILE / CELL
const BUCKET = 8 // tiles per road bucket

interface Seg {
  ax: number
  ay: number
  bx: number
  by: number
  len: number
  road: number
  /** Distance along the road at this segment's start, px. */
  start: number
  /** Crossings with other roads: distance along this segment (px) and the other road's half width (px). */
  cross: { at: number; half: number }[]
  /** The road ends here (square end, not a rounded one). */
  capA: boolean
  capB: boolean
}

export interface RoadHit {
  road: RoadFeature
  /** Distance from the centre line, px (signed: left negative). */
  off: number
  /** Distance along the road, px. */
  along: number
  /** Distance to the nearest crossing on this segment, px, and that road's half width. */
  cross: number
  crossHalf: number
}

export class VectorGround implements GroundPainter {
  readonly w: number
  readonly h: number
  /** Area material per 8 px cell. */
  readonly raster: Uint8Array
  readonly rw: number
  readonly rh: number
  /** Distance (cells, capped at 255) from each water cell to land. */
  readonly depth: Uint8Array
  private readonly segs: Seg[] = []
  private readonly buckets = new Map<number, number[]>()
  private readonly bw: number
  readonly def: GroundDef

  constructor(def: GroundDef) {
    this.def = def
    this.w = def.w
    this.h = def.h
    this.rw = def.w * PER_TILE
    this.rh = def.h * PER_TILE
    this.raster = new Uint8Array(this.rw * this.rh) // 0 = water
    for (const poly of def.land) this.fill(poly, def.base)
    for (const a of def.areas) this.fill(a.pts, a.mat, a.onLand)
    this.depth = this.waterDepth()
    this.bw = Math.ceil(def.w / BUCKET)
    def.roads.forEach((road, ri) => this.addRoad(road, ri))
    this.findCrossings()
  }

  /** Scanline-fills a tile-space polygon onto the raster. */
  private fill(pts: readonly number[], mat: Mat, onLand = false): void {
    const n = pts.length / 2
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      minY = Math.min(minY, pts[i * 2 + 1]!)
      maxY = Math.max(maxY, pts[i * 2 + 1]!)
    }
    const y0 = Math.max(0, Math.floor(minY * PER_TILE))
    const y1 = Math.min(this.rh - 1, Math.ceil(maxY * PER_TILE))
    const xs: number[] = []
    for (let cy = y0; cy <= y1; cy++) {
      const py = (cy + 0.5) / PER_TILE
      xs.length = 0
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = pts[i * 2 + 1]!
        const yj = pts[j * 2 + 1]!
        if (yi > py !== yj > py) xs.push(pts[i * 2]! + ((py - yi) / (yj - yi)) * (pts[j * 2]! - pts[i * 2]!))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.round(xs[k]! * PER_TILE))
        const b = Math.min(this.rw, Math.round(xs[k + 1]! * PER_TILE))
        if (!onLand) this.raster.fill(mat, cy * this.rw + a, cy * this.rw + b)
        else for (let i = cy * this.rw + a; i < cy * this.rw + b; i++) if (this.raster[i] !== MAT.water) this.raster[i] = mat
      }
    }
  }

  /** Two-pass chamfer distance from water cells to the nearest land cell. */
  private waterDepth(): Uint8Array {
    const { rw, rh, raster } = this
    const d = new Uint8Array(rw * rh)
    for (let i = 0; i < d.length; i++) d[i] = raster[i] === MAT.water ? 255 : 0
    for (let y = 0; y < rh; y++)
      for (let x = 0; x < rw; x++) {
        const i = y * rw + x
        if (!d[i]) continue
        let v = d[i]!
        if (x > 0) v = Math.min(v, d[i - 1]! + 1)
        if (y > 0) v = Math.min(v, d[i - rw]! + 1)
        if (x > 0 && y > 0) v = Math.min(v, d[i - rw - 1]! + 1)
        if (x < rw - 1 && y > 0) v = Math.min(v, d[i - rw + 1]! + 1)
        d[i] = v
      }
    for (let y = rh - 1; y >= 0; y--)
      for (let x = rw - 1; x >= 0; x--) {
        const i = y * rw + x
        if (!d[i]) continue
        let v = d[i]!
        if (x < rw - 1) v = Math.min(v, d[i + 1]! + 1)
        if (y < rh - 1) v = Math.min(v, d[i + rw]! + 1)
        if (x < rw - 1 && y < rh - 1) v = Math.min(v, d[i + rw + 1]! + 1)
        if (x > 0 && y < rh - 1) v = Math.min(v, d[i + rw - 1]! + 1)
        d[i] = v
      }
    return d
  }

  private addRoad(road: RoadFeature, ri: number): void {
    let start = 0
    for (let i = 0; i + 3 < road.pts.length; i += 2) {
      const ax = road.pts[i]! * TILE
      const ay = road.pts[i + 1]! * TILE
      const bx = road.pts[i + 2]! * TILE
      const by = road.pts[i + 3]! * TILE
      const len = Math.hypot(bx - ax, by - ay)
      const seg: Seg = { ax, ay, bx, by, len, road: ri, start, cross: [], capA: i === 0, capB: i + 4 >= road.pts.length }
      start += len
      const si = this.segs.push(seg) - 1
      const pad = (road.w / 2 + road.walk + 1) * TILE
      const x0 = Math.floor((Math.min(ax, bx) - pad) / TILE / BUCKET)
      const x1 = Math.floor((Math.max(ax, bx) + pad) / TILE / BUCKET)
      const y0 = Math.floor((Math.min(ay, by) - pad) / TILE / BUCKET)
      const y1 = Math.floor((Math.max(ay, by) + pad) / TILE / BUCKET)
      for (let by2 = y0; by2 <= y1; by2++)
        for (let bx2 = x0; bx2 <= x1; bx2++) {
          if (bx2 < 0 || by2 < 0) continue
          const key = by2 * this.bw + bx2
          const list = this.buckets.get(key)
          if (list) list.push(si)
          else this.buckets.set(key, [si])
        }
    }
  }

  private findCrossings(): void {
    const seen = new Set<string>()
    for (const list of this.buckets.values())
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
          const a = this.segs[list[i]!]!
          const b = this.segs[list[j]!]!
          if (a.road === b.road) continue
          const key = list[i]! < list[j]! ? `${list[i]},${list[j]}` : `${list[j]},${list[i]}`
          if (seen.has(key)) continue
          seen.add(key)
          const hit = intersect(a, b)
          if (!hit) continue
          const ra = this.def.roads[a.road]!
          const rb = this.def.roads[b.road]!
          if (ra.style === 'rail' || rb.style === 'rail' || ra.style === 'path' || rb.style === 'path') continue
          a.cross.push({ at: hit[0] * a.len, half: (rb.w / 2) * TILE })
          b.cross.push({ at: hit[1] * b.len, half: (ra.w / 2) * TILE })
        }
  }

  /** Every straight piece of road (pixels), for traffic to drive along. */
  segments(): { ax: number; ay: number; bx: number; by: number; len: number; road: RoadFeature }[] {
    return this.segs.map((s) => ({ ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, len: s.len, road: this.def.roads[s.road]! }))
  }

  /** The road surface under a map pixel, if any (the widest-priority one wins). */
  roadAt(px: number, py: number, near?: number[]): RoadHit | null {
    const list = near ?? this.buckets.get(Math.floor(py / TILE / BUCKET) * this.bw + Math.floor(px / TILE / BUCKET))
    if (!list) return null
    let best: RoadHit | null = null
    let bestScore = Infinity
    for (const si of list) {
      const s = this.segs[si]!
      const road = this.def.roads[s.road]!
      const [d, t] = segDist(px, py, s.ax, s.ay, s.bx, s.by)
      const reach = (road.w / 2 + road.walk) * TILE
      if (d > reach) continue
      if ((s.capA && t <= 0) || (s.capB && t >= 1)) {
        // Past the end of the road: square it off.
        const raw = ((px - s.ax) * (s.bx - s.ax) + (py - s.ay) * (s.by - s.ay)) / (s.len * s.len)
        if (raw < 0 || raw > 1) continue
      }
      // Prefer the surface (asphalt over sidewalk), then the bigger road.
      const onPave = d <= (road.w / 2) * TILE
      const score = (onPave ? 0 : 1000) - road.w * 10 + (road.style === 'path' || road.style === 'rail' ? 500 : 0) + d * 0.01
      if (score < bestScore) {
        bestScore = score
        const along = s.start + t * s.len
        const cross = (s.bx - s.ax) * (py - s.ay) - (s.by - s.ay) * (px - s.ax)
        let cd = Infinity
        let ch = 0
        for (const c of s.cross) {
          const dd = Math.abs(t * s.len - c.at)
          if (dd < cd) {
            cd = dd
            ch = c.half
          }
        }
        best = { road, off: cross < 0 ? -d : d, along, cross: cd, crossHalf: ch }
      }
    }
    return best
  }

  /** Raster material at a map pixel, with a little positional noise so area edges look organic. */
  areaAt(px: number, py: number): Mat {
    const j = hash(px >> 2, py >> 2, this.def.seed)
    const jx = ((j & 7) - 3.5) * 0.9
    const jy = (((j >> 3) & 7) - 3.5) * 0.9
    const cx = clamp(Math.floor((px + jx) / CELL), 0, this.rw - 1)
    const cy = clamp(Math.floor((py + jy) / CELL), 0, this.rh - 1)
    return this.raster[cy * this.rw + cx] as Mat
  }

  depthAt(px: number, py: number): number {
    const cx = clamp(Math.floor(px / CELL), 0, this.rw - 1)
    const cy = clamp(Math.floor(py / CELL), 0, this.rh - 1)
    return this.depth[cy * this.rw + cx]!
  }

  /** Walkability per tile: water by depth, roads and bridges open, everything else open (objects add solids later). */
  cells(): Uint8Array {
    const out = new Uint8Array(this.w * this.h)
    const reach = (this.def.swimReach ?? 5) * PER_TILE
    for (let ty = 0; ty < this.h; ty++)
      for (let tx = 0; tx < this.w; tx++) {
        const px = tx * TILE + TILE / 2
        const py = ty * TILE + TILE / 2
        const hit = this.roadAt(px, py)
        if (hit) {
          continue
        }
        const ci = (ty * PER_TILE + PER_TILE / 2) * this.rw + tx * PER_TILE + PER_TILE / 2
        if (this.raster[ci] === MAT.water) out[ty * this.w + tx] = this.depth[ci]! > reach ? Cell.Deep : Cell.Swim
      }
    return out
  }

  /** The material a tile's centre shows (for placement decisions). */
  tileMat(tx: number, ty: number): Mat | 'road' | 'walk' {
    const px = tx * TILE + TILE / 2
    const py = ty * TILE + TILE / 2
    const hit = this.roadAt(px, py)
    if (hit) return Math.abs(hit.off) <= (hit.road.w / 2) * TILE ? 'road' : 'walk'
    const ci = (ty * PER_TILE + PER_TILE / 2) * this.rw + tx * PER_TILE + PER_TILE / 2
    return this.raster[ci] as Mat
  }

  animated(px: number, py: number, w: number, h: number): boolean {
    for (let y = Math.floor(py / CELL); y < Math.ceil((py + h) / CELL); y += 2)
      for (let x = Math.floor(px / CELL); x < Math.ceil((px + w) / CELL); x += 2) {
        if (x < 0 || y < 0 || x >= this.rw || y >= this.rh) return true
        if (this.raster[y * this.rw + x] === MAT.water) return true
      }
    return false
  }

  paint(p: Pix, px0: number, py0: number, frame: number): void {
    const seed = this.def.seed
    for (let ty = 0; ty < p.h / TILE; ty++)
      for (let tx = 0; tx < p.w / TILE; tx++) {
        const mx = px0 + tx * TILE
        const my = py0 + ty * TILE
        const list = this.buckets.get(Math.floor(my / TILE / BUCKET) * this.bw + Math.floor(mx / TILE / BUCKET))
        // Only roads that can reach this tile.
        let near: number[] | undefined
        if (list) {
          for (const si of list) {
            const s = this.segs[si]!
            const road = this.def.roads[s.road]!
            const [d] = segDist(mx + TILE / 2, my + TILE / 2, s.ax, s.ay, s.bx, s.by)
            if (d <= (road.w / 2 + road.walk) * TILE + TILE) (near ??= []).push(si)
          }
        }
        for (let y = 0; y < TILE; y++)
          for (let x = 0; x < TILE; x++) {
            const gx = mx + x
            const gy = my + y
            const hit = near ? this.roadAt(gx, gy, near) : null
            const c = hit ? this.roadColor(hit, gx, gy, frame) : this.areaColor(gx, gy, frame, seed)
            p.data[(ty * TILE + y) * p.w + tx * TILE + x] = c
          }
      }
  }

  /** The colour of one map pixel (for overviews and minimaps). */
  colorAt(x: number, y: number, frame = 0): Color {
    const hit = this.roadAt(x, y)
    return hit ? this.roadColor(hit, x, y, frame) : this.areaColor(x, y, frame, this.def.seed)
  }

  private areaColor(x: number, y: number, frame: number, seed: number): Color {
    const mat = this.areaAt(x, y)
    if (mat === MAT.water) return water(this.depthAt(x, y), x, y, frame)
    // Wet sand and foam where land meets water.
    return material(mat, x, y, seed)
  }

  private roadColor(hit: RoadHit, x: number, y: number, frame: number): Color {
    const road = hit.road
    const half = (road.w / 2) * TILE
    const d = Math.abs(hit.off)
    const h = hash(x, y, 77)
    if (road.style === 'path' || road.style === 'bikeway') {
      if (d > half) return this.areaColor(x, y, frame, this.def.seed)
      if (road.style === 'bikeway') return d < 1 ? rgb(240, 240, 230) : speckle(hex('#4f6b4a'), h, 0.08)
      return speckle(hex('#c2a173'), h, 0.12)
    }
    if (road.style === 'rail' && d <= half) return railColor(hit, h)
    if (d > half) {
      // sidewalk with curb and slab seams
      const out = d - half
      if (out < 2) return out < 1 ? hex('#8d8a84') : hex('#e2ddd2')
      if (road.walk <= 0) return this.areaColor(x, y, frame, this.def.seed)
      const seamA = Math.floor(hit.along) % 32 === 0
      const seamO = Math.floor(out) % 32 === 0
      if (seamA || seamO) return hex('#b2ac9f')
      if ((h & 1023) === 7) return hex('#9f998c') // gum
      return speckle(hex('#cdc7bb'), h, 0.06)
    }
    if (road.style === 'bridge' && hit.road.name === 'Golden Gate Bridge' && d > half - 3) return hex('#c0362c')
    // asphalt
    let c = speckle(hex(road.style === 'highway' ? '#55565d' : '#4b4c52'), h, 0.1)
    if (noise2(x / 23, y / 23, 5) > 0.82) c = shade(c, 0.92) // patches
    if (d > half - 2) return mix(c, rgb(30, 30, 34), 0.35) // gutter
    // Crosswalks outside each crossing, stripes across the road.
    const toCross = hit.cross - hit.crossHalf
    if (road.style !== 'highway' && road.style !== 'bridge' && toCross > 2 && toCross < 14 && Math.floor(d + half) % 8 < 4) return hex('#e9e6dc')
    if (hit.cross < hit.crossHalf) return c // inside the intersection: no lines
    if (road.tracks) {
      const t = Math.abs(d - 9)
      if (t < 1) return hex('#a7a9ad')
      if (t < 2.5) return shade(c, 0.85)
    }
    if (road.style === 'arterial' || road.style === 'boulevard' || road.style === 'highway' || road.style === 'bridge') {
      if (d < 2 && d > 0.5) return hex('#e0b83a') // double yellow
      if (road.w >= 4 && Math.abs(d - half / 2) < 1 && Math.floor(hit.along / 16) % 2 === 0) return hex('#d9d6cc')
    } else if (road.style === 'street' && d < 1 && Math.floor(hit.along / 16) % 2 === 0 && road.w >= 2) {
      return hex('#cfc9b8')
    }
    if (road.name === 'Valencia St' && d > half - 14 && d < half - 4) return hex('#3f8f5a') // green bike lane
    return c
  }
}

function intersect(a: Seg, b: Seg): [number, number] | null {
  const dx1 = a.bx - a.ax
  const dy1 = a.by - a.ay
  const dx2 = b.bx - b.ax
  const dy2 = b.by - b.ay
  const den = dx1 * dy2 - dy1 * dx2
  if (Math.abs(den) < 1e-6) return null
  const t = ((b.ax - a.ax) * dy2 - (b.ay - a.ay) * dx2) / den
  const u = ((b.ax - a.ax) * dy1 - (b.ay - a.ay) * dx1) / den
  if (t < -0.001 || t > 1.001 || u < -0.001 || u > 1.001) return null
  return [t, u]
}

const speckle = (c: Color, h: number, amount: number) => shade(c, 1 + (((h >>> 8) & 255) / 255 - 0.5) * amount)

function railColor(hit: RoadHit, h: number): Color {
  const d = Math.abs(hit.off)
  const along = Math.floor(hit.along)
  if (Math.abs(d - 8) < 1.2) return hex('#cfd3d8')
  if (Math.abs(d - 8) < 2) return hex('#6f7378')
  if (d < 12 && along % 10 < 4) return hex('#6b4d35')
  return speckle(hex('#7a756e'), h, 0.3)
}

/** Water by depth (cells to land) with moving highlights. */
export function water(depth: number, x: number, y: number, frame: number): Color {
  const h = hash(x >> 1, y >> 1, 9)
  if (depth <= 1) {
    // foam line, shifting with the frame
    const f = (x + y * 2 + frame * 5) % 13
    return f < 4 ? hex('#e8f1f0') : hex('#7fb7b8')
  }
  const t = clamp((depth - 1) / 14, 0, 1)
  let c = mix(hex('#5ea3a8'), hex('#2d5d7c'), t)
  c = mix(c, hex('#24476a'), clamp((depth - 15) / 40, 0, 1))
  const wave = Math.sin(x * 0.11 + y * 0.05 + frame * 1.57) + Math.sin(y * 0.19 - x * 0.03 - frame * 1.1)
  if (wave > 1.75 && (h & 3) !== 0) c = shade(c, 1.18)
  else if (wave < -1.7) c = shade(c, 0.93)
  return c
}

/** Procedural colour of a material at a map pixel. */
export function material(mat: Mat, x: number, y: number, seed = 0): Color {
  const h = hash(x, y, seed)
  const r = (h & 1023) / 1023
  const big = noise2(x / 64, y / 64, seed + mat)
  switch (mat) {
    case MAT.grass:
    case MAT.lawn: {
      const base = mat === MAT.grass ? hex('#5e9a45') : hex('#73a74f')
      let c = shade(base, 0.92 + big * 0.16)
      if (r < 0.09) c = shade(c, 1.15)
      else if (r > 0.93) c = shade(c, 0.85)
      if (mat === MAT.grass && r > 0.9985) c = (h >> 12) & 1 ? hex('#f4f1e4') : hex('#e9cf4a')
      return c
    }
    case MAT.flowers: {
      if (r > 0.92) return [hex('#e36b8a'), hex('#f2d24b'), hex('#f4f1e4'), hex('#9a6bd8')][(h >> 11) & 3]!
      return shade(hex('#5a9343'), 0.9 + big * 0.2)
    }
    case MAT.dry: {
      let c = shade(hex('#c4a55d'), 0.9 + big * 0.2)
      if ((x + (h & 3)) % 5 === 0 && r < 0.5) c = hex('#a88a46')
      if (r > 0.97) c = hex('#8e9a56')
      return c
    }
    case MAT.forest: {
      let c = shade(hex('#4a5e37'), 0.85 + big * 0.25)
      if (r < 0.08) c = hex('#6e5a3c')
      else if (r > 0.95) c = hex('#5f7a45')
      return c
    }
    case MAT.dirt:
      return r > 0.95 ? hex('#9e7f57') : speckle(hex('#bf9c6c'), h, 0.12)
    case MAT.sand: {
      let c = shade(hex('#e6d3a3'), 0.95 + big * 0.08)
      if (r > 0.94) c = hex('#cfb886')
      else if (r < 0.04) c = hex('#f5ead0')
      return c
    }
    case MAT.plaza: {
      const row = Math.floor(y / 8)
      const bx = (x + (row % 2) * 8) % 16
      if (y % 8 === 0 || bx === 0) return hex('#9b9284')
      return speckle(hex('#bdb3a3'), h, 0.08)
    }
    case MAT.brick: {
      const row = Math.floor(y / 8)
      const bx = (x + (row % 2) * 8) % 16
      if (y % 8 === 0 || bx === 0) return hex('#8a5444')
      return speckle(hex('#a8634c'), h, 0.12)
    }
    case MAT.sidewalk:
      if (x % 32 === 0 || y % 32 === 0) return hex('#b2ac9f')
      return speckle(hex('#cdc7bb'), h, 0.06)
    case MAT.asphalt:
      return speckle(hex('#4b4c52'), h, 0.1)
    case MAT.yard:
      return speckle(shade(hex('#bfb7a6'), 0.96 + big * 0.08), h, 0.07)
    case MAT.concrete:
      if (x % 64 === 0 || y % 64 === 0) return hex('#a7a296')
      return speckle(hex('#c2bdb2'), h, 0.05)
    case MAT.pier: {
      if (y % 8 === 0) return hex('#5c4530')
      if ((x + Math.floor(y / 8) * 37) % 64 === 0) return hex('#6b5238')
      return speckle(hex('#9b7955'), h, 0.12)
    }
    case MAT.court:
      if (x % 96 === 4 || y % 64 === 4) return hex('#eef0ea')
      return speckle(hex('#4f8a63'), h, 0.05)
    case MAT.turf:
      return shade(hex('#4fa553'), Math.floor(x / 32) % 2 ? 1.04 : 0.97)
    case MAT.rubber:
      return speckle(hex('#c35a3c'), h, 0.12)
    case MAT.rock: {
      let c = shade(hex('#8d877e'), 0.85 + big * 0.3)
      if (noise2(x / 6, y / 6, 3) > 0.78) c = shade(c, 0.75)
      return speckle(c, h, 0.12)
    }
    case MAT.garden:
      return r > 0.85 ? hex('#5d8a40') : speckle(hex('#6b503a'), h, 0.15)
    case MAT.marsh:
      return r > 0.8 ? hex('#6f9a8a') : speckle(hex('#7a8a4a'), h, 0.15)
    case MAT.rail:
      return speckle(hex('#7a756e'), h, 0.3)
    default:
      return hex('#ff00ff')
  }
}

/** A plain painted floor for indoor maps: a material per tile. */
export class TileGround implements GroundPainter {
  constructor(
    readonly w: number,
    readonly h: number,
    readonly tiles: Uint8Array,
    readonly paintTile: (p: Pix, id: number, tx: number, ty: number, ox: number, oy: number) => void,
  ) {}
  animated(): boolean {
    return false
  }
  paint(p: Pix, px0: number, py0: number): void {
    for (let ty = 0; ty < p.h / TILE; ty++)
      for (let tx = 0; tx < p.w / TILE; tx++) {
        const gx = px0 / TILE + tx
        const gy = py0 / TILE + ty
        if (gx < 0 || gy < 0 || gx >= this.w || gy >= this.h) continue
        this.paintTile(p, this.tiles[gy * this.w + gx]!, gx, gy, tx * TILE, ty * TILE)
      }
  }
}

