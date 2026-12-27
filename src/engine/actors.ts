// People and vehicles that move around a map: smooth pixel movement against the tile grid,
// facing, a walk cycle, swimming in shallow water, riding a scooter, speech bubbles.

import type { Look } from './art/people'
import { Cell, type Dir, type GameMap, TILE, cellAt } from './types'

/** Feet hitbox, pixels, centred on the actor's position. */
const HALF_W = 9
const HALF_H = 5

export type Ride = 'scooter' | 'bike' | 'car' | 'waymore' | null

export interface Actor {
  id: string
  name: string
  look: Look
  /** Position of the feet, map pixels. */
  x: number
  y: number
  dir: Dir
  moving: boolean
  /** Seconds of walking, drives the walk cycle. */
  walk: number
  /** Tiles per second. */
  speed: number
  pose: 'walk' | 'sit' | 'swim'
  ride: Ride
  /** A car's colour or kind when riding one. */
  rideVariant?: number
  bubble?: { text: string; until: number; since?: number; name?: string; color?: string }
  /** Shown above the head: a player's gamertag, an NPC's role. */
  tag?: string
  tagColor?: string
  /** Tiles to walk, front first. */
  path?: [number, number][]
  /** Players can swim; NPCs stay ashore. */
  swims?: boolean
  /** Ignores collisions (a car driving the street grid, a cutscene). */
  ghost?: boolean
  /** 0..1 when fading in or out; drawn solid when unset. */
  alpha?: number
  /** Sitting and typing, for the work timelapse. */
  typing?: boolean
  data?: Record<string, unknown>
}

export function makeActor(id: string, name: string, look: Look, x: number, y: number): Actor {
  return { id, name, look, x, y, dir: 0, moving: false, walk: 0, speed: 4.2, pose: 'walk', ride: null }
}

export const tileOf = (a: Actor): [number, number] => [Math.floor(a.x / TILE), Math.floor(a.y / TILE)]

/** True when the feet hitbox fits wholly on open floor at (x, y). */
function fitsOpen(map: GameMap, x: number, y: number): boolean {
  const x0 = Math.floor((x - HALF_W) / TILE)
  const x1 = Math.floor((x + HALF_W) / TILE)
  const y0 = Math.floor((y - HALF_H) / TILE)
  const y1 = Math.floor((y + HALF_H) / TILE)
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) if (cellAt(map, tx, ty) !== Cell.Open) return false
  return true
}

/**
 * The nearest open tile to (x, y), as a pixel spot for the feet. Used when standing up from a seat
 * and when loading a save: a player inside a solid tile (a desk, a wall) is moved back out.
 */
export function standSpot(map: GameMap, x: number, y: number): [number, number] | null {
  const tx = Math.floor(x / TILE)
  const ty = Math.floor(y / TILE)
  for (let r = 0; r <= 10; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const cx = (tx + dx) * TILE + TILE / 2
        const cy = (ty + dy) * TILE + TILE / 2 + 4
        if (fitsOpen(map, cx, cy)) return [cx, cy]
      }
  return null
}

function blocked(map: GameMap, a: Actor, x: number, y: number): boolean {
  if (a.ghost) return false
  const x0 = Math.floor((x - HALF_W) / TILE)
  const x1 = Math.floor((x + HALF_W) / TILE)
  const y0 = Math.floor((y - HALF_H) / TILE)
  const y1 = Math.floor((y + HALF_H) / TILE)
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      const c = cellAt(map, tx, ty)
      if (c === Cell.Solid || c === Cell.Deep) return true
      if (c === Cell.Swim && (!a.swims || a.ride)) return true
    }
  return false
}

/**
 * Moves an actor by (dx, dy) in pixels, sliding along walls. Returns whether it moved.
 * Corners are forgiving: a near miss nudges the actor around the corner.
 */
export function moveActor(map: GameMap, a: Actor, dx: number, dy: number): boolean {
  let moved = false
  if (dx !== 0) {
    if (!blocked(map, a, a.x + dx, a.y)) {
      a.x += dx
      moved = true
    } else if (dy === 0) {
      for (const n of [4, -4, 8, -8]) if (!blocked(map, a, a.x + dx, a.y + n) && !blocked(map, a, a.x, a.y + n)) {
        a.y += Math.sign(n) * Math.min(Math.abs(dx), 2)
        moved = true
        break
      }
    }
  }
  if (dy !== 0) {
    if (!blocked(map, a, a.x, a.y + dy)) {
      a.y += dy
      moved = true
    } else if (dx === 0) {
      for (const n of [6, -6, 12, -12]) if (!blocked(map, a, a.x + n, a.y + dy) && !blocked(map, a, a.x + n, a.y)) {
        a.x += Math.sign(n) * Math.min(Math.abs(dy), 2)
        moved = true
        break
      }
    }
  }
  // Water decides the pose.
  const [tx, ty] = tileOf(a)
  const inWater = cellAt(map, tx, ty) === Cell.Swim
  if (inWater && a.pose !== 'swim') a.pose = 'swim'
  else if (!inWater && a.pose === 'swim') a.pose = 'walk'
  return moved
}

/** Steps an actor along its path (if any). Returns true while it is walking one. */
export function followPath(map: GameMap, a: Actor, dt: number): boolean {
  if (!a.path?.length) return false
  const [tx, ty] = a.path[0]!
  const gx = tx * TILE + TILE / 2
  const gy = ty * TILE + TILE / 2 + 4
  const ddx = gx - a.x
  const ddy = gy - a.y
  const dist = Math.hypot(ddx, ddy)
  const step = a.speed * TILE * dt
  if (dist <= step + 0.5) {
    a.x = gx
    a.y = gy
    a.path.shift()
    if (!a.path.length) a.moving = false
    return true
  }
  const mx = (ddx / dist) * step
  const my = (ddy / dist) * step
  a.dir = Math.abs(ddx) > Math.abs(ddy) ? (ddx < 0 ? 1 : 2) : ddy < 0 ? 3 : 0
  const ok = moveActor(map, a, mx, my)
  a.moving = true
  a.walk += dt
  if (!ok) {
    a.path = undefined
    a.moving = false
  }
  return true
}

/** The walk-cycle frame (0..3) to draw. */
export const walkFrame = (a: Actor) => (a.moving ? Math.floor(a.walk * (a.ride ? 4 : 8)) % 4 : 0)

export function say(a: Actor, text: string, now: number, seconds = 4): void {
  const b = a.bubble
  // Reuse the bubble when we can: a walking crowd says a lot of lines.
  if (b) {
    b.text = text
    b.until = now + seconds * 1000
    b.name = a.name || undefined
    b.color = a.tagColor
  } else a.bubble = { text, until: now + seconds * 1000, since: now, name: a.name || undefined, color: a.tagColor }
}
