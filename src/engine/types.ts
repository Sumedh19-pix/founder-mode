// The engine's world format. A world is a set of maps (one large outdoor map per region and
// small indoor maps for every floor of every building), the object kinds placed on them and the
// doors between them. A world module (src/worlds/<name>) builds these from plain data; nothing
// here knows about San Francisco.

import type { Color, Pix } from './art/pix'

/** Art pixels per tile edge. Characters are 32 x 48. */
export const TILE = 32

export type Dir = 0 | 1 | 2 | 3 // down, left, right, up
export const DIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -1],
]

/** What an object does when the player uses it. The world decides what each means. */
export type UseKind =
  | 'sit'
  | 'sleep'
  | 'work'
  | 'eat'
  | 'shop'
  | 'read'
  | 'exercise'
  | 'swim'
  | 'ride'
  | 'look'
  | 'plan'
  | 'cook'
  | 'play'
  | 'knock'
  | 'call'
  | 'computer'
  | 'transit'
  | 'board'

/** Something that can be placed on a map: furniture, a street lamp, a tree, a car. */
export interface ObjectKind {
  id: string
  name: string
  /** Footprint in tiles. Its tiles are solid unless `solid` is false. */
  foot: readonly [number, number]
  solid?: boolean
  /** Sprite size in art pixels. */
  size: readonly [number, number]
  /**
   * Where the sprite's top-left sits, in pixels from the footprint's top-left. By default the sprite
   * is centred across the footprint and its bottom edge meets the footprint's bottom edge.
   */
  offset?: readonly [number, number]
  /** Floor things (rugs, mats, painted lines) draw under everyone; the rest sort by their base. */
  layer?: 'floor' | 'stand'
  frames?: number
  fps?: number
  variants?: number
  paint(p: Pix, frame: number, variant: number): void
  /**
   * Only the pixels that give off light (a lit screen, a neon tube, a lamp's bulb), painted on a
   * clear buffer of the same size. Drawn over the night darkness so they glow.
   */
  glow?(p: Pix, frame: number, variant: number): void
  /** Glows at night: radius in tiles, centred on the footprint unless `at` (pixels in the sprite) says. */
  light?: { radius: number; color: Color; at?: readonly [number, number] }
  use?: UseKind
  tags?: readonly string[]
  /** Furniture the player can buy: its price, shop category and how much it lifts a room. */
  price?: number
  category?: string
  comfort?: number
}

/** An object on a map. `x`, `y` is its footprint's top-left tile. */
export interface Placed {
  kind: string
  x: number
  y: number
  variant?: number
  /** Free data the world attaches (a building id, an owner, a label). */
  data?: Record<string, unknown>
}

/** A drawable the renderer caches by key: objects, buildings, landmarks. */
export interface Visual {
  key: string
  w: number
  h: number
  /** Sprite top-left relative to the anchor tile's top-left, in pixels. */
  ox: number
  oy: number
  /** The y (in map pixels, from the anchor tile's top) that sorts this against actors. */
  base: number
  frames: number
  fps: number
  layer: 'floor' | 'stand'
  paint(p: Pix, frame: number): void
}

export type DoorKind = 'door' | 'stairs' | 'elevator' | 'station' | 'gate' | 'exit' | 'knock'

/** A tile that leads somewhere: stepping on it (or using it, for knock doors) moves the player. */
export interface Door {
  x: number
  y: number
  /** Map id to load, or '' for a door handled by the world (a house you knock on, a station menu). */
  to: string
  tx: number
  ty: number
  kind: DoorKind
  label?: string
  /** The direction the player faces on arrival. */
  face?: Dir
  data?: Record<string, unknown>
}

/** Per-tile walkability. */
export const Cell = {
  Open: 0,
  Solid: 1,
  /** Water you can swim in. */
  Swim: 2,
  /** Deep water nobody can cross on foot. */
  Deep: 3,
} as const
export type Cell = (typeof Cell)[keyof typeof Cell]

/** Paints the ground of a map region; the renderer calls it per chunk. */
export interface GroundPainter {
  /** Paints `p` (a chunk) whose top-left is map pixel (px, py), for water animation frame `frame`. */
  paint(p: Pix, px: number, py: number, frame: number): void
  /** Whether a chunk has animated water (painted for 4 frames). */
  animated(px: number, py: number, w: number, h: number): boolean
}

/** A non-player character the world spawned: the world's generator decides who they are. */
export interface NpcSpawn {
  key: string
  x: number
  y: number
  dir?: Dir
  /** Stay put (a barista, someone at a desk) or wander within `range` tiles. */
  still?: boolean
  range?: number
  /** Sitting, talking with someone, jogging... the world's activity name. */
  activity?: string
  /** Another spawn's key this one is in conversation with. */
  partner?: string
  role?: string
}

export interface GameMap {
  id: string
  name: string
  /** For the HUD: "Mission District", "Sellforce Tower, 41st floor". */
  area?: string
  w: number
  h: number
  outdoor: boolean
  ground: GroundPainter
  cells: Uint8Array
  objects: Placed[]
  doors: Door[]
  spawn: { x: number; y: number }
  /** Indoor light level (0 dark .. 1 bright) when the map ignores the time of day. */
  light?: number
  /** Where an indoor map sits in the outdoors, for the minimap and "you are here". */
  world?: { map: string; x: number; y: number }
  /** NPCs that belong here (for indoor maps; outdoor maps spawn around the player). */
  npcs?: NpcSpawn[]
  /** Background colour beyond the map's edges. */
  void?: Color
  data?: Record<string, unknown>
}

export const cellAt = (m: GameMap, x: number, y: number): Cell =>
  x < 0 || y < 0 || x >= m.w || y >= m.h ? Cell.Solid : (m.cells[y * m.w + x]! as Cell)
