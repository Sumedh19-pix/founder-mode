// Indoor maps: a room builder (back wall two tiles tall, side walls, an exit in the bottom wall)
// and the floor and wall painter. A world's interior layouts call the builder; the engine paints.

import { type Color, type Pix, hex, hueShade, mix, rgb, shade } from './art/pix'
import { TileGround } from './ground'
import { hash } from './math'
import { Cell, type Door, type GameMap, type NpcSpawn, type Placed, TILE } from './types'

export const FLOOR = {
  oak: 3,
  walnut: 4,
  herringbone: 5,
  tile: 6,
  checker: 7,
  terrazzo: 8,
  carpet: 9,
  carpetBlue: 10,
  carpetRed: 11,
  concrete: 12,
  marble: 13,
  rubber: 14,
  lino: 15,
  tactile: 16,
  track: 17,
  pool: 18,
  turf: 19,
  mat: 20,
  brick: 21,
  stone: 22,
  stage: 23,
  dirt: 24,
} as const
export type FloorMat = (typeof FLOOR)[keyof typeof FLOOR]

const T_VOID = 0
const T_WALL = 1
const T_TOP = 2
const T_WINDOW = 25
const T_WALLDOOR = 26
const T_OPENING = 27

export type WallMat = 'paint' | 'brick' | 'wood' | 'glass' | 'tile' | 'concrete' | 'stone' | 'wallpaper'

export interface RoomStyle {
  wall: WallMat
  wallColor: string
  floor: FloorMat
  /** Windows in the back wall every n tiles (0: none). */
  windows?: number
  /** What the windows look out on. */
  view?: 'city' | 'sky' | 'bay' | 'trees' | 'night'
  light?: number
}

export interface Spot {
  x: number
  y: number
  dir: 0 | 1 | 2 | 3
  kind: 'staff' | 'seat' | 'stand'
  /** Seats at one table share a group: people there talk to each other. */
  group?: number
}

export class Room {
  readonly tiles: Uint8Array
  readonly cells: Uint8Array
  readonly objects: Placed[] = []
  readonly doors: Door[] = []
  readonly npcs: NpcSpawn[] = []
  readonly spots: Spot[] = []
  private group = 0
  spawn = { x: 1, y: 2 }

  constructor(
    readonly w: number,
    readonly h: number,
    readonly style: RoomStyle,
  ) {
    this.tiles = new Uint8Array(w * h)
    this.cells = new Uint8Array(w * h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const edge = x === 0 || x === w - 1 || y === h - 1
        if (y < 2 && !edge) {
          this.tiles[i] = T_WALL
          this.cells[i] = Cell.Solid
        } else if (edge || y < 2) {
          this.tiles[i] = T_TOP
          this.cells[i] = Cell.Solid
        } else this.tiles[i] = style.floor
      }
    if (style.windows) for (let x = 2; x < w - 2; x += style.windows) this.tiles[x] = T_WINDOW
  }

  floor(x: number, y: number, w: number, h: number, mat: FloorMat, solid = false): this {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (xx <= 0 || yy < 2 || xx >= this.w - 1 || yy >= this.h - 1) continue
        this.tiles[yy * this.w + xx] = mat
        this.cells[yy * this.w + xx] = mat === FLOOR.pool ? Cell.Swim : solid || mat === FLOOR.track ? Cell.Solid : Cell.Open
      }
    return this
  }

  /** An inner wall running across the room (with its own two-tile face), with gaps. */
  wall(y: number, x0: number, x1: number, gaps: number[] = []): this {
    for (let x = x0; x <= x1; x++) {
      if (gaps.includes(x)) continue
      this.tiles[y * this.w + x] = T_TOP
      this.cells[y * this.w + x] = Cell.Solid
      if (y + 1 < this.h - 1) {
        this.tiles[(y + 1) * this.w + x] = T_WALL
        this.cells[(y + 1) * this.w + x] = Cell.Solid
      }
    }
    return this
  }

  /** A wall running down the room (seen from above: just its top). */
  wallV(x: number, y0: number, y1: number, gaps: number[] = []): this {
    for (let y = y0; y <= y1; y++) {
      if (gaps.includes(y)) continue
      this.tiles[y * this.w + x] = T_TOP
      this.cells[y * this.w + x] = Cell.Solid
    }
    return this
  }

  free(x: number, y: number, w = 1, h = 1): boolean {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (xx <= 0 || yy < 2 || xx >= this.w - 1 || yy >= this.h - 1) return false
        if (this.cells[yy * this.w + xx] !== Cell.Open) return false
      }
    return true
  }

  /** Places an object (footprint w x h). Wall things go on row 1 (`wall: true`) and don't block the floor. */
  put(kind: string, x: number, y: number, fw = 1, fh = 1, variant = 0, solid = true, data?: Record<string, unknown>): this {
    this.objects.push({ kind, x, y, variant, data })
    if (solid)
      for (let yy = y; yy < y + fh; yy++)
        for (let xx = x; xx < x + fw; xx++) if (xx >= 0 && yy >= 0 && xx < this.w && yy < this.h) this.cells[yy * this.w + xx] = Cell.Solid
    return this
  }

  onWall(kind: string, x: number, variant = 0, data?: Record<string, unknown>): this {
    this.objects.push({ kind, x, y: 1, variant, data: { ...data, wall: true } })
    return this
  }

  /** A door in the back wall (row 1) that leads to `to`. */
  wallDoor(x: number, to: string, label?: string, data?: Record<string, unknown>): this {
    this.tiles[1 * this.w + x] = T_WALLDOOR
    this.cells[1 * this.w + x] = Cell.Open
    this.doors.push({ x, y: 1, to, tx: 0, ty: 0, kind: 'door', label, data })
    return this
  }

  /** The way out, in the bottom wall. It moves along the wall if furniture blocks the tile above. */
  exit(x: number, to: string, label = 'Exit', data?: Record<string, unknown>): this {
    const y = this.h - 1
    // The tile above the door must be clear, or the player arrives in a sealed shop.
    let ex = x
    let found = false
    search: for (let r = 0; r < this.w; r++)
      for (const sx of r === 0 ? [x] : [x - r, x + r]) {
        if (sx <= 0 || sx >= this.w - 1) continue
        if (this.cells[(y - 1) * this.w + sx] === Cell.Open) {
          ex = sx
          found = true
          break search
        }
      }
    if (!found) ex = Math.max(1, Math.min(this.w - 2, x))
    this.tiles[y * this.w + ex] = FLOOR.mat
    this.cells[y * this.w + ex] = Cell.Open
    this.doors.push({ x: ex, y, to, tx: 0, ty: 0, kind: 'exit', label, data })
    this.spawn = { x: ex, y: y - 1 }
    return this
  }

  /** An opening in the bottom wall that leads somewhere other than outside (a platform's track side). */
  opening(x: number, y: number): this {
    this.tiles[y * this.w + x] = T_OPENING
    this.cells[y * this.w + x] = Cell.Open
    return this
  }

  spot(x: number, y: number, kind: Spot['kind'], dir: Spot['dir'] = 0, group?: number): this {
    this.spots.push({ x, y, kind, dir, group })
    return this
  }

  newGroup(): number {
    return ++this.group
  }

  /** People: staff on staff spots, everyone else on seats and stands; people sharing a table talk. */
  people(mapId: string, roles: readonly (readonly [string, number])[], salt: string): this {
    const staffRoles = new Set(['barista', 'cook', 'bartender', 'clerk', 'receptionist', 'waiter', 'trainer', 'guard', 'judge', 'officer', 'official', 'banker', 'doctor', 'nurse', 'vendor', 'agent', 'salesperson', 'partner'])
    const staffSpots = this.spots.filter((s) => s.kind === 'staff')
    const others = this.spots.filter((s) => s.kind !== 'staff')
    // Spread guests across spots in a seeded order, so a busy cafe fills whole tables.
    const order = others.map((s, i) => ({ s, k: hash(i, s.group ?? 0, salt.length) })).sort((a, b) => a.k - b.k)
    let si = 0
    let oi = 0
    let n = 0
    for (const [role, count] of roles)
      for (let c = 0; c < count; c++) {
        const isStaff = staffRoles.has(role)
        const spot = isStaff ? staffSpots[si++] ?? order[oi++]?.s : order[oi++]?.s
        if (!spot) continue
        const key = `${mapId}#${n++}${isStaff ? '' : `@${salt}`}`
        this.npcs.push({ key, x: spot.x, y: spot.y, dir: spot.dir, still: spot.kind !== 'stand', range: spot.kind === 'stand' ? 3 : 0, role, activity: spot.kind === 'seat' ? 'sit' : undefined })
      }
    // Partners: guests seated at the same table.
    const byGroup = new Map<number, NpcSpawn[]>()
    for (const npc of this.npcs) {
      const spot = this.spots.find((s) => s.x === npc.x && s.y === npc.y)
      if (spot?.group === undefined || staffRoles.has(npc.role ?? '')) continue
      const list = byGroup.get(spot.group) ?? []
      list.push(npc)
      byGroup.set(spot.group, list)
    }
    for (const list of byGroup.values())
      if (list.length >= 2) {
        list[0]!.partner = list[1]!.key
        list[1]!.partner = list[0]!.key
        list[0]!.activity = list[1]!.activity = 'chat'
      }
    return this
  }

  /** A place to stand that is open and not on top of anyone: the player must never arrive in a wall. */
  private safeSpawn(): { x: number; y: number } {
    const free = (x: number, y: number) => {
      if (x <= 0 || y <= 0 || x >= this.w - 1 || y >= this.h - 1) return false
      if (this.cells[y * this.w + x] !== Cell.Open) return false
      for (const n of this.npcs) if (Math.abs(n.x - x) <= 1 && Math.abs(n.y - y) <= 1) return false
      return true
    }
    const { x, y } = this.spawn
    if (free(x, y)) return { x, y }
    const max = Math.max(this.w, this.h)
    for (let r = 1; r <= max; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
          if (free(x + dx, y + dy)) return { x: x + dx, y: y + dy }
        }
    return { x, y }
  }

  build(id: string, name: string, opts: Partial<GameMap> = {}): GameMap {
    const style = this.style
    const ground = new TileGround(this.w, this.h, this.tiles, (p, t, tx, ty, ox, oy) => paintRoomTile(p, t, tx, ty, ox, oy, style))
    return {
      id,
      name,
      w: this.w,
      h: this.h,
      outdoor: false,
      ground,
      cells: this.cells,
      objects: this.objects,
      doors: this.doors,
      spawn: this.safeSpawn(),
      npcs: this.npcs,
      light: style.light ?? 1,
      void: hex('#1a1622'),
      ...opts,
    }
  }
}

const WALL_EDGE = hex('#2a2430')

function wallColor(style: RoomStyle): Color {
  return hex(style.wallColor)
}

/** Paints one interior tile at (ox, oy) of `p`. */
export function paintRoomTile(p: Pix, t: number, tx: number, ty: number, ox: number, oy: number, style: RoomStyle): void {
  const h = (x: number, y: number) => hash(tx * TILE + x, ty * TILE + y, 3)
  if (t === T_VOID) {
    p.rect(ox, oy, TILE, TILE, hex('#1a1622'))
    return
  }
  if (t === T_TOP || t === T_OPENING) {
    // Seen from above: the top of a wall, dark with a lit inner edge.
    p.rect(ox, oy, TILE, TILE, t === T_OPENING ? hex('#3a3440') : WALL_EDGE)
    p.rect(ox, oy, TILE, 2, hueShade(wallColor(style), 0.55))
    return
  }
  if (t === T_WALL || t === T_WINDOW || t === T_WALLDOOR) {
    paintWallTile(p, t, tx, ty, ox, oy, style, h)
    return
  }
  paintFloorTile(p, t, tx, ty, ox, oy, h)
}

function paintWallTile(p: Pix, t: number, tx: number, ty: number, ox: number, oy: number, style: RoomStyle, h: (x: number, y: number) => number): void {
  const base = wallColor(style)
  const top = ty === 0
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const gy = ty * TILE + y
      let c = base
      switch (style.wall) {
        case 'brick': {
          const row = Math.floor(gy / 8)
          const bx = (tx * TILE + x + (row % 2) * 8) % 16
          c = gy % 8 === 0 || bx === 0 ? hueShade(base, 0.72) : shade(base, 0.92 + ((h(x, y) >>> 8) & 31) / 200)
          break
        }
        case 'wood':
          c = (tx * TILE + x) % 12 === 0 ? hueShade(base, 0.7) : shade(base, 0.95 + ((h(x >> 2, y) >>> 8) & 15) / 160)
          break
        case 'tile':
          c = x % 8 === 0 || gy % 8 === 0 ? hueShade(base, 0.85) : base
          break
        case 'concrete':
          c = shade(base, 0.94 + ((h(x, y) >>> 8) & 31) / 300)
          if ((tx * TILE + x) % 64 === 0) c = hueShade(base, 0.85)
          break
        case 'stone':
          c = gy % 16 === 0 || (tx * TILE + x + Math.floor(gy / 16) * 12) % 24 === 0 ? hueShade(base, 0.8) : shade(base, 0.96 + ((h(x, y) >>> 8) & 15) / 200)
          break
        case 'wallpaper':
          c = (x + gy) % 8 === 0 ? hueShade(base, 0.9) : base
          break
        case 'glass':
          c = mix(base, hex('#b8d8e8'), 0.5)
          if ((tx * TILE + x) % 32 === 0) c = hex('#4a5058')
          break
        default:
          c = shade(base, 0.98 + ((h(x, y) >>> 8) & 7) / 300)
      }
      p.set(ox + x, oy + y, c)
    }
  if (top) {
    // The ceiling line and crown moulding.
    p.rect(ox, oy, TILE, 3, WALL_EDGE)
    p.rect(ox, oy + 3, TILE, 1, hueShade(base, 1.2))
  } else {
    // Skirting board where the wall meets the floor.
    p.rect(ox, oy + TILE - 4, TILE, 3, hueShade(base, 0.62))
    p.rect(ox, oy + TILE - 1, TILE, 1, hueShade(base, 0.45))
  }
  if (t === T_WINDOW) {
    // A window spanning both wall rows: frame, glass, the view.
    const y0 = top ? 8 : 0
    const y1 = top ? TILE : TILE - 10
    const view = style.view ?? 'city'
    for (let y = y0; y < y1; y++)
      for (let x = 4; x < TILE - 4; x++) {
        const gy = ty * TILE + y
        let c: Color
        if (view === 'night') c = gy % 13 === 0 && x % 5 === 2 ? hex('#f2d27a') : hex('#1d2440')
        else if (view === 'trees') c = gy < 30 ? hex('#a8d0e8') : hex('#5f8f4f')
        else if (view === 'bay') c = gy < 34 ? hex('#b8d8ec') : hex('#4f86a8')
        else if (view === 'sky') c = hex('#a8d0ec')
        else c = gy < 22 ? hex('#a8d0ec') : (x + Math.floor(gy / 6)) % 7 < 3 ? hex('#7a8aa0') : hex('#9aaabb')
        if ((x + gy) % 11 === 0) c = shade(c, 1.12)
        p.set(ox + x, oy + y, c)
      }
    p.rect(ox + 3, oy + y0, 1, y1 - y0, hex('#e8e4dc'))
    p.rect(ox + TILE - 4, oy + y0, 1, y1 - y0, hex('#e8e4dc'))
    p.rect(ox + 15, oy + y0, 2, y1 - y0, hex('#e8e4dc'))
    if (top) p.rect(ox + 3, oy + 7, TILE - 6, 1, hex('#e8e4dc'))
    else p.rect(ox + 2, oy + y1, TILE - 4, 2, hex('#e8e4dc'))
  }
  if (t === T_WALLDOOR) {
    const door = hex('#7a5034')
    p.rect(ox + 5, oy, 22, TILE, hueShade(door, 0.7))
    p.rect(ox + 7, oy, 18, TILE - 1, door)
    p.rect(ox + 9, oy + 4, 14, 10, hueShade(door, 1.15))
    p.rect(ox + 9, oy + 17, 14, 10, hueShade(door, 1.15))
    p.rect(ox + 21, oy + 16, 2, 2, hex('#e6c26a'))
  }
}

function paintFloorTile(p: Pix, t: number, tx: number, ty: number, ox: number, oy: number, h: (x: number, y: number) => number): void {
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const gx = tx * TILE + x
      const gy = ty * TILE + y
      const r = ((h(x, y) >>> 8) & 255) / 255
      let c: Color
      switch (t) {
        case FLOOR.oak:
        case FLOOR.walnut:
        case FLOOR.stage: {
          const base = t === FLOOR.oak ? hex('#c89a64') : t === FLOOR.walnut ? hex('#7a5236') : hex('#4a3a30')
          const plank = Math.floor(gy / 8)
          const seam = (gx + plank * 21) % 48 === 0
          c = gy % 8 === 0 || seam ? hueShade(base, 0.78) : shade(base, 0.94 + ((hash(plank, Math.floor((gx + plank * 21) / 48), 5) >>> 8) & 15) / 140 + r * 0.03)
          break
        }
        case FLOOR.herringbone: {
          const u = (gx + gy) % 16
          const v = (gx - gy + 1024) % 16
          c = u === 0 || v === 0 ? hex('#8a6440') : shade(hex('#b48254'), 0.95 + r * 0.08)
          break
        }
        case FLOOR.tile:
          c = gx % 16 === 0 || gy % 16 === 0 ? hex('#c8c4bc') : shade(hex('#ecebe6'), 0.98 + r * 0.03)
          break
        case FLOOR.checker:
          c = (Math.floor(gx / 16) + Math.floor(gy / 16)) % 2 ? hex('#2a2a30') : hex('#e8e4da')
          break
        case FLOOR.terrazzo:
          c = r > 0.985 ? [hex('#c8463a'), hex('#3a6fa8'), hex('#e6c26a'), hex('#5a5a5a')][Math.floor(r * 1000) % 4]! : r > 0.95 ? hex('#c4beb2') : shade(hex('#d8d2c6'), 0.985 + r * 0.02)
          break
        case FLOOR.carpet:
        case FLOOR.carpetBlue:
        case FLOOR.carpetRed: {
          const base = t === FLOOR.carpet ? hex('#8a8a92') : t === FLOOR.carpetBlue ? hex('#3e5a8a') : hex('#8a2f38')
          c = shade(base, 0.92 + r * 0.12)
          break
        }
        case FLOOR.concrete:
          c = gx % 64 === 0 || gy % 64 === 0 ? hex('#8e8a84') : shade(hex('#a8a49c'), 0.95 + r * 0.08)
          break
        case FLOOR.marble:
          c = shade(hex('#e8e4dc'), 0.97 + r * 0.04)
          if (Math.abs(Math.sin(gx * 0.11 + gy * 0.07) * 6 + Math.cos(gy * 0.05) * 4) < 0.4) c = hex('#b8b0a4')
          if (gx % 32 === 0 || gy % 32 === 0) c = hex('#d0c8bc')
          break
        case FLOOR.rubber:
          c = shade(hex('#3a3a40'), 0.9 + r * 0.2)
          break
        case FLOOR.lino:
          c = gx % 32 === 0 || gy % 32 === 0 ? hex('#a8b4a8') : shade(hex('#c8d2c4'), 0.97 + r * 0.04)
          break
        case FLOOR.tactile:
          c = (gx % 6 < 3 && gy % 6 < 3) ? hex('#e8c43a') : hex('#d8b02a')
          break
        case FLOOR.track: {
          const ly = gy % TILE
          c = ly === 10 || ly === 22 ? hex('#b8bcc4') : gx % 12 < 4 ? hex('#5a4030') : shade(hex('#3a3634'), 0.9 + r * 0.2)
          break
        }
        case FLOOR.pool:
          c = (gx + gy * 2) % 19 < 2 ? hex('#a8e0f0') : hex('#4fa8c8')
          break
        case FLOOR.turf:
          c = shade(hex('#5fa04a'), 0.92 + r * 0.14)
          break
        case FLOOR.mat:
          c = x < 3 || x > TILE - 4 ? hex('#3a3440') : (x + y) % 4 === 0 ? hex('#5a4a3a') : hex('#6a5a48')
          break
        case FLOOR.brick: {
          const row = Math.floor(gy / 8)
          c = gy % 8 === 0 || (gx + (row % 2) * 8) % 16 === 0 ? hex('#7a4a3a') : shade(hex('#9a5a44'), 0.94 + r * 0.1)
          break
        }
        case FLOOR.stone:
          c = gx % 24 === 0 || gy % 24 === 0 ? hex('#6a6660') : shade(hex('#8a867e'), 0.92 + r * 0.12)
          break
        case FLOOR.dirt:
          c = shade(hex('#a8845a'), 0.92 + r * 0.12)
          break
        default:
          c = rgb(255, 0, 255)
      }
      p.set(ox + x, oy + y, c)
    }
}

