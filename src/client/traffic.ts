// Cars, buses, Waymores and cable cars driving the streets: drawn only, never solid.
//
// Vehicles have four facings, so they drive only the straight (near north-south or east-west)
// stretches of each road, called runs here. A vehicle keeps to the right-hand lane of its run
// (cable cars ride the tracks in the middle), keeps its distance from the one ahead, stops for
// the player, and at the end of its run turns onto a crossing street or turns around. It fades
// in where it appears and out where it is dropped, and appears off screen when it can.

import { type Actor, makeActor, say } from '../engine/actors'
import type { Look } from '../engine/art/people'
import type { RoadFeature } from '../engine/ground'
import { TILE } from '../engine/types'
import { type VehicleKind, vehicleSize } from '../worlds/sf/art/vehicles'

interface Piece {
  ax: number
  ay: number
  ux: number
  uy: number
  len: number
  /** Distance along the run where this piece starts, px. */
  start: number
}

interface Run {
  road: RoadFeature
  pieces: Piece[]
  len: number
  /** Runs a vehicle can turn onto at each end: [at the start, at the end]. */
  next: [Link[], Link[]]
}

interface Link {
  run: Run
  /** Where the crossing is along that run, px. */
  at: number
}

export interface Car extends Actor {
  run: Run
  /** Distance along the run, px. */
  d: number
  sign: 1 | -1
  /** Speed now and the speed it likes, px per second. */
  v: number
  cruise: number
  kind: VehicleKind
  /** Lane centre's distance right of the road's centre line, px. */
  lane: number
  /** 0..1, how visible it is. */
  fade: number
  leaving: boolean
  /** Seconds spent stopped for the player. */
  waited: number
}

type Segment = { ax: number; ay: number; bx: number; by: number; len: number; road: RoadFeature }

const DRIVEABLE = new Set(['street', 'arterial', 'boulevard', 'highway', 'bridge'])
/** How far off north-south or east-west a piece of road can lean and still count as straight. */
const STRAIGHT = Math.sin((15 * Math.PI) / 180)
const ACCEL = 3 * TILE
const BRAKE = 9 * TILE
const FADE_PER_S = 2.5

/** Splits the driveable roads into straight runs and links each run's ends to the streets they meet. */
export function buildRuns(segments: readonly Segment[]): Run[] {
  const runs: Run[] = []
  let cur: Run | null = null
  let prev: Segment | null = null
  for (const s of segments) {
    const ux = (s.bx - s.ax) / (s.len || 1)
    const uy = (s.by - s.ay) / (s.len || 1)
    const ok = DRIVEABLE.has(s.road.style) && s.len >= 1 && Math.min(Math.abs(ux), Math.abs(uy)) < STRAIGHT
    if (!ok) {
      cur = null
      prev = s
      continue
    }
    const joined = cur && prev && prev.road === s.road && Math.hypot(prev.bx - s.ax, prev.by - s.ay) < 1
    if (!joined || !cur) {
      cur = { road: s.road, pieces: [], len: 0, next: [[], []] }
      runs.push(cur)
    }
    cur.pieces.push({ ax: s.ax, ay: s.ay, ux, uy, len: s.len, start: cur.len })
    cur.len += s.len
    prev = s
  }
  const long = runs.filter((r) => r.len > TILE * 6)
  for (const r of long)
    for (const end of [0, 1] as const) {
      const [ex, ey] = pointAt(r, end ? r.len : 0)
      for (const o of long) {
        if (o === r) continue
        const reach = ((r.road.w + o.road.w) / 2) * TILE * 0.75 + 8
        const at = nearestAlong(o, ex, ey, reach)
        if (at !== null) r.next[end].push({ run: o, at })
      }
    }
  return long
}

function pieceAt(r: Run, d: number): Piece {
  for (const p of r.pieces) if (d < p.start + p.len) return p
  return r.pieces[r.pieces.length - 1]!
}

function pointAt(r: Run, d: number): [number, number] {
  const p = pieceAt(r, d)
  const t = Math.max(0, Math.min(p.len, d - p.start))
  return [p.ax + p.ux * t, p.ay + p.uy * t]
}

/** Distance along `r` of the point nearest (x, y), if it is within `reach` px. */
function nearestAlong(r: Run, x: number, y: number, reach: number): number | null {
  let best: number | null = null
  let bestD = reach
  for (const p of r.pieces) {
    const t = Math.max(0, Math.min(p.len, (x - p.ax) * p.ux + (y - p.ay) * p.uy))
    const dd = Math.hypot(p.ax + p.ux * t - x, p.ay + p.uy * t - y)
    if (dd < bestD) {
      bestD = dd
      best = p.start + t
    }
  }
  return best
}

const lengthOf = (kind: VehicleKind) => vehicleSize(kind, 1)[0]

export interface TrafficView {
  /** The visible part of the map, px. */
  x: number
  y: number
  w: number
  h: number
}

export class Traffic {
  cars: Car[] = []
  private runs: Run[] = []
  private region = ''

  constructor(private look: Look) {}

  clear(): void {
    this.cars.length = 0
  }

  update(dt: number, now: number, region: { id: string; segments: () => readonly Segment[] } | undefined, me: Actor, view: TrafficView): void {
    if (!region) {
      this.cars.length = 0
      return
    }
    if (this.region !== region.id) {
      this.region = region.id
      this.cars.length = 0
      this.runs = buildRuns(region.segments())
    }
    if (!this.runs.length) return
    const box = 34 * TILE
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i]!
      this.drive(car, dt, now, me)
      const far = Math.abs(car.x - me.x) > box * 1.3 || Math.abs(car.y - me.y) > box * 1.3
      if (far || (car.leaving && car.fade <= 0)) this.cars.splice(i, 1)
    }
    const want = Math.min(22, Math.round(this.runs.length / 20) + 10)
    const filling = this.cars.length < want / 2
    for (let tries = 0; this.cars.length < want && tries < 30; tries++) this.spawn(me, view, box, filling)
  }

  private drive(car: Car, dt: number, now: number, me: Actor): void {
    let limit = car.leaving ? 0 : car.cruise
    // The vehicle ahead in the same lane.
    let gapAhead = Infinity
    let leader: Car | null = null
    for (const o of this.cars) {
      if (o === car || o.run !== car.run || o.sign !== car.sign || o.leaving) continue
      const ahead = (o.d - car.d) * car.sign
      if (ahead > 0 && ahead < gapAhead) {
        gapAhead = ahead
        leader = o
      }
    }
    if (leader) {
      const gap = gapAhead - (lengthOf(car.kind) + lengthOf(leader.kind)) / 2
      if (gap < TILE * 0.8) limit = 0
      else if (gap < TILE * 4) limit = Math.min(limit, leader.v + (gap - TILE * 0.8) * 0.9)
    }
    // The player standing (or walking) in this lane, just ahead.
    const p = pieceAt(car.run, car.d)
    const tx = p.ux * car.sign
    const ty = p.uy * car.sign
    const [cx, cy] = pointAt(car.run, car.d)
    const lx = cx - ty * car.lane
    const ly = cy + tx * car.lane
    const along = (me.x - lx) * tx + (me.y - ly) * ty
    const side = (me.x - lx) * -ty + (me.y - ly) * tx
    const blockedByMe = !me.ride && along > 0 && along < lengthOf(car.kind) / 2 + TILE * 1.6 && Math.abs(side) < 22
    if (blockedByMe) {
      limit = 0
      car.waited += dt
      if (car.waited > 1.2 && !car.bubble) {
        say(car, car.kind === 'waymore' ? '*polite chime*' : car.kind === 'cable_car' ? '*clang clang*' : 'HONK!', now, 1.5)
        car.waited = -2.5
      }
    } else car.waited = Math.min(car.waited, 0)
    car.v = car.v < limit ? Math.min(limit, car.v + ACCEL * dt) : Math.max(limit, car.v - BRAKE * dt)
    car.d += car.v * car.sign * dt
    car.moving = car.v > 1
    car.walk += dt
    // The end of the run: turn onto a street that meets it, or turn around.
    if (!car.leaving && (car.d <= 0 || car.d >= car.run.len)) this.turn(car)
    car.fade = car.leaving ? car.fade - dt * FADE_PER_S : Math.min(1, car.fade + dt * FADE_PER_S)
    car.alpha = Math.max(0, car.fade)
    this.place(car, dt)
  }

  private turn(car: Car): void {
    const end = car.d >= car.run.len ? 1 : 0
    const choices: { run: Run; at: number; sign: 1 | -1 }[] = []
    for (const l of car.run.next[end]) {
      if (car.kind === 'cable_car') continue
      for (const sign of [1, -1] as const) {
        const room = sign > 0 ? l.run.len - l.at : l.at
        if (room > TILE * 5) choices.push({ run: l.run, at: l.at, sign })
      }
    }
    if (choices.length) {
      const c = choices[Math.floor(Math.random() * choices.length)]!
      car.run = c.run
      car.d = c.at + c.sign * TILE * 0.5
      car.sign = c.sign
      car.lane = laneFor(car.kind, c.run.road)
      car.v = Math.min(car.v, car.cruise * 0.6)
      return
    }
    // A dead end: big vehicles and cable cars turn back; the rest pull over and are gone.
    if (car.kind === 'cable_car' || Math.random() < 0.5) {
      car.sign = car.sign > 0 ? -1 : 1
      car.d = Math.max(0, Math.min(car.run.len, car.d))
      car.v = 0
    } else car.leaving = true
  }

  /** Puts the sprite on its lane: the lane's centre line goes through the middle of the vehicle. */
  private place(car: Car, dt: number): void {
    const d = Math.max(0, Math.min(car.run.len, car.d))
    const p = pieceAt(car.run, d)
    const tx = p.ux * car.sign
    const ty = p.uy * car.sign
    const [cx, cy] = pointAt(car.run, d)
    const lx = cx - ty * car.lane
    const ly = cy + tx * car.lane
    car.dir = Math.abs(tx) > Math.abs(ty) ? (tx < 0 ? 1 : 2) : ty < 0 ? 3 : 0
    const h = vehicleSize(car.kind, car.dir)[1]
    // The renderer draws a vehicle's bottom edge 6 px below its position: centre the sprite on the lane.
    const x = lx
    const y = ly + h * 0.5 - 6
    const jump = Math.hypot(x - car.x, y - car.y)
    if (jump > TILE * 3 || car.fade <= 0.05) {
      car.x = x
      car.y = y
    } else {
      const k = Math.min(1, dt * 10)
      car.x += (x - car.x) * k
      car.y += (y - car.y) * k
    }
  }

  private spawn(me: Actor, view: TrafficView, box: number, onScreen: boolean): void {
    const run = this.runs[Math.floor(Math.random() * this.runs.length)]!
    const d = Math.random() * run.len
    const [x, y] = pointAt(run, d)
    if (Math.abs(x - me.x) > box * 0.6 || Math.abs(y - me.y) > box * 0.45) return
    const pad = TILE * 3
    const visible = x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad
    if (visible && !onScreen) return
    const sign: 1 | -1 = Math.random() < 0.5 ? 1 : -1
    if (this.cars.some((c) => c.run === run && c.sign === sign && Math.abs(c.d - d) < TILE * 4)) return
    const name = run.road.name ?? ''
    const cable = !!run.road.tracks && (name === 'Powell St' || name === 'California St')
    const big = run.road.style === 'arterial' || run.road.style === 'boulevard'
    const roll = Math.random()
    const kind: VehicleKind = cable ? 'cable_car' : big && roll < 0.12 ? 'bus' : roll < 0.32 ? 'waymore' : roll < 0.4 ? 'tezla' : roll < 0.42 ? 'police' : roll < 0.44 ? 'cyberbruck' : 'car'
    const cruise = (kind === 'cable_car' ? 2 : kind === 'bus' ? 3.2 : 3.8 + Math.random() * 1.4) * TILE
    const car = makeActor(`car${Math.random().toString(36).slice(2, 8)}`, '', this.look, x, y) as Car
    Object.assign(car, { run, d, sign, v: cruise, cruise, kind, lane: laneFor(kind, run.road), fade: 0, leaving: false, waited: 0 })
    car.ride = kind === 'waymore' ? 'waymore' : 'car'
    car.data = { car: kind }
    car.rideVariant = Math.floor(Math.random() * 8)
    car.ghost = true
    car.moving = true
    car.alpha = 0
    this.place(car, 0)
    this.cars.push(car)
  }
}

/** Cable cars ride the tracks in the middle of the street; everything else keeps right. */
function laneFor(kind: VehicleKind, road: RoadFeature): number {
  return kind === 'cable_car' ? 0 : (road.w * TILE) / 4
}
