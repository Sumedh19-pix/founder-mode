// The game on the page: loads maps, moves the player and everyone around them, finds what's in
// front of you to talk to or use, rides scooters and Waymores and trains, and draws it all.
// Money and stats live on the server; this file asks for them through `net`.

import { type Actor, followPath, makeActor, moveActor, say, standSpot, tileOf } from '../engine/actors'
import { Input } from '../engine/input'
import { hash01, hashStr } from '../engine/math'
import { findPath } from '../engine/path'
import { Renderer } from '../engine/render'
import { Cell, DIRS, type Dir, type Door, type GameMap, type NpcSpawn, type Placed, TILE, cellAt } from '../engine/types'
import { darkness, fogLevel, isOpen, worldTime } from '../shared/clock'
import type { Company, Player } from '../shared/model'
import type { ServerMsg } from '../shared/protocol'
import { riderLift, type VehicleKind, paintVehicle, vehicleSize } from '../worlds/sf/art/vehicles'
import { buildCity, type Building, type City } from '../worlds/sf/city'
import { allStations, buildingById, districtIdByName, regionFor } from '../worlds/sf/regions'
import { itemDef, TRANSIT } from '../worlds/sf/items'
import { drawablesFor, getMap, type MapContext, type UnitState } from '../worlds/sf/maps'
import { FOUNDERS, founder as founderProfile, type NpcProfile } from '../worlds/sf/npcs'
import { FOUNDER_LINES, FOUNDER_META, PARTY_CHOICES, PARTY_TALK, founderMeta, type FounderId, type PartySituation } from '../worlds/sf/founders'
import { objectKind } from '../worlds/sf/objects'
import { ambientLine, type Bias, crowdDistrict, crowdIn, npcFromKey, roomEmployer } from '../worlds/sf/people'
import { cityPois, compassDir, distanceMeters } from '../worlds/sf/minimap'
import { currentStep } from '../worlds/sf/story'
import { resolveMissionTarget } from '../worlds/sf/targets'
import { DECISIONS, decided, decisionById } from '../worlds/sf/storymode'
import { unitDirectory } from '../worlds/sf/units'
import { net } from './net'
import { audio } from './audio'
import { Traffic } from './traffic'
import { type DialogTurn, getUi, setUi, toast, uiBusy, type UiState } from './store'

type UiStateMinimap = NonNullable<UiState['minimap']>

interface NpcData {
  spawn: NpcSpawn
  profile?: NpcProfile
  homeX: number
  homeY: number
  next: number
  talking?: boolean
}

export interface Interaction {
  label: string
  run: () => void
}

const BUILDING_WORK = new Set(['cafe', 'coworking', 'hacker_house', 'office', 'startup_loft', 'library', 'bookstore', 'accelerator'])

export class Game {
  readonly renderer: Renderer
  readonly input: Input
  me!: Actor
  player!: Player
  company: Company | null = null
  map!: GameMap
  private npcs = new Map<string, Actor>()
  /** The friends who walk with you: Sumedh, Yedhu and Atharv, minus the one you play. */
  private party = new Map<string, { actor: Actor; path: [number, number][] | null; nextPath: number; stuckSince: number }>()
  private banterAt = 0
  /** The last line said out loud, so nobody repeats it or follows themselves. */
  private lastLine = ''
  private lastSpeaker = ''

  /** Shuffled line queues per founder and situation: no line repeats until its pool is used. */
  private lineQueues = new Map<string, string[]>()
  /** What the player just said, for lines that refer back to it. */
  private lastPlayerSaid = ''
  /** What each friend remembers the player saying, and when. */
  private answers = new Map<string, { text: string; at: number }>()
  private lapseToken = 0
  /** Scratch numbers for the followers: no per-frame objects. */
  private spotX = 0
  private spotY = 0
  private lastStepSound = 0
  private seenPlaces = new Set<string>()
  private peers = new Map<string, Actor>()
  private peerInfo = new Map<string, { name: string; look: Actor['look']; company: string | null }>()
  readonly units = new Map<string, UnitState>()
  private chunks = new Set<string>()
  private objAt = new Map<number, Placed>()
  private last = performance.now()
  private lastSent = 0
  private lastSentKey = ''
  private lastDoor = -1
  private running = false
  private ride: { mode: 'scooter' | 'bike' | 'car' | 'ebike'; since: number; own: boolean } | null = null
  private drive: { path: [number, number][]; i: number; then: () => void } | null = null
  private sitting: Placed | null = null
  private workTimer: ReturnType<typeof setInterval> | null = null
  private swimSince = 0
  target: { x: number; y: number; label: string; at?: string } | null = null
  /** The last target we told the player they arrived at, so the hint shows once per place. */
  private arrivedKey = ''
  private stepTick = 0
  private crowdTick = 0
  private ambientTick = 0
  /** Cars, buses, Waymores and cable cars driving past: drawn only, never solid. */
  private traffic!: Traffic

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas)
    this.input = new Input()
    this.renderer.vehicleSprite = (a) => {
      const kind = (a.ride === 'scooter' ? 'scooter' : a.ride === 'bike' ? 'bike' : a.ride === 'waymore' ? 'waymore' : String(a.data?.car ?? 'car')) as VehicleKind
      const [w, h] = vehicleSize(kind, a.dir)
      const frame = a.moving ? Math.floor(performance.now() / 150) % 2 : 0
      return { key: `veh|${kind}|${a.dir}|${frame}|${a.rideVariant ?? 0}`, w, h, lift: riderLift(kind), paint: (p) => paintVehicle(p, kind, a.dir, frame, a.rideVariant ?? 0) }
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (uiBusy()) return
      const [mx, my] = this.renderer.screenToMap(e.offsetX, e.offsetY)
      this.clickTo(Math.floor(mx / TILE), Math.floor(my / TILE))
    })
    window.addEventListener('resize', () => this.renderer.resize())
    net.on((m) => this.onMessage(m))
  }

  get ctx(): MapContext {
    return { unit: (id) => this.units.get(id), day: worldTime(this.gameNow()).day }
  }

  get bias(): Bias {
    return { owner: this.player.companyId ?? this.player.id, industries: this.company?.thesis.industries ?? [] }
  }

  start(p: Player, c: Company | null): void {
    this.player = p
    this.company = c
    // Friends still remember what the player told them before the game was closed.
    this.answers = new Map(Object.entries(p.partyAnswers ?? {}).map(([id, v]) => [id, { text: String(v.text ?? ''), at: Date.now() }]))
    this.me = makeActor(p.id, p.name, p.look, p.pos.x, p.pos.y)
    this.me.swims = true
    // Nametags: name, and the age when we know it. Founders are all seventeen.
    this.me.tag = p.founder ? `${p.name} 17` : p.name
    this.me.tagColor = founderColor(p.founder)
    this.loadSeen()
    audio.attach()
    audio.setScreen('game')
    this.traffic = new Traffic(p.look)
    this.renderer.resize()
    this.enter(p.pos.map, p.pos.x, p.pos.y)
    if (!this.running) {
      this.running = true
      requestAnimationFrame(this.frame)
    }
  }

  /** Save the game now, including what the friends remember, and say so. */
  async saveGame(): Promise<void> {
    if (!this.player) return
    const answers = Object.fromEntries([...this.answers.entries()].map(([id, a]) => [id, { text: a.text.slice(0, 200), at: a.at }]))
    const r = await net.act('save', { answers })
    if (r.ok) toast('Saved', 'good')
    else toast(r.msg ?? 'Could not save.', 'bad')
  }

  stop(): void {
    this.running = false
    this.stopWork()
    audio.setScreen('loading')
  }

  // ---------------------------------------------------------------- server messages

  private onMessage(m: ServerMsg): void {
    if (!this.player) return
    switch (m.t) {
      case 'me': {
        const lookChanged = JSON.stringify(m.me.look) !== JSON.stringify(this.player.look) || m.me.wearing.join() !== this.player.wearing.join()
        this.player = m.me
        if (lookChanged) this.me.look = wornLook(m.me)
        break
      }
      case 'co':
        this.company = m.company
        break
      case 'peer': {
        this.peerInfo.set(m.id, { name: m.name, look: m.look, company: m.company })
        // A founder who is here as a real player is not also an NPC.
        for (const [key, a] of this.npcs) if (a.id.startsWith('n|') && a.name === m.name) this.npcs.delete(key)
        break
      }
      case 'peers': {
        if (m.map !== this.map?.id) break
        const seen = new Set<string>()
        for (const [id, x, y, dir, pose, ride, moving] of m.list) {
          const info = this.peerInfo.get(id)
          if (!info) continue
          seen.add(id)
          let a = this.peers.get(id)
          if (!a) {
            a = makeActor(id, info.name, info.look, x, y)
            a.ghost = true
            a.tag = info.company ? `${info.name} · ${info.company}` : info.name
            a.tagColor = '#a8e6ff'
            this.peers.set(id, a)
          }
          a.look = info.look
          a.data = { tx: x, ty: y }
          a.dir = (dir & 3) as Dir
          a.pose = pose === 'sit' || pose === 'swim' ? pose : 'walk'
          a.ride = (ride as Actor['ride']) ?? null
          a.moving = moving
        }
        for (const id of this.peers.keys()) if (!seen.has(id)) this.peers.delete(id)
        break
      }
      case 'chat': {
        const a = m.from === this.player.id ? this.me : this.peers.get(m.from)
        if (a && m.ch === 'local') say(a, m.text, performance.now(), 6)
        break
      }
      case 'unit':
        this.units.set(m.unit.id, m.unit)
        if (this.map && (this.map.id === m.unit.id || this.map.id.startsWith(`b:${m.unit.id.split(':')[1]}:`))) this.reload()
        break
      case 'warp':
        toast(m.why, 'bad')
        this.enter(m.map, m.x, m.y)
        break
    }
  }

  // ---------------------------------------------------------------- maps

  private reload(): void {
    const x = this.me.x
    const y = this.me.y
    this.enter(this.map.id, x, y, true)
  }

  enter(id: string, x?: number, y?: number, keepNpcs = false): void {
    const previous = this.map?.id
    const map = getMap(id, this.ctx)
    if (!map) {
      toast(`Can't go there (${id}).`, 'bad')
      return
    }
    this.stopWork()
    this.sitting = null
    this.me.pose = 'walk'
    if (this.drive) {
      // Arriving somewhere else ends the ride.
      this.drive = null
      this.me.ride = null
      this.me.ghost = false
      this.me.moving = false
      setUi({ ride: null })
    }
    this.map = map
    this.renderer.setMap(map, drawablesFor(map))
    // A short curtain between maps: no hard cut, no flash of the old place.
    if (previous && previous !== map.id) {
      setUi({ fade: '' })
      window.setTimeout(() => {
        if (getUi().fade === '') setUi({ fade: null })
      }, 160)
    }
    if (x === undefined || y === undefined) {
      x = map.spawn.x * TILE + TILE / 2
      y = map.spawn.y * TILE + TILE / 2 + 4
    }
    // Arriving or loading must never put the player inside a building, a wall or a desk.
    if (cellAt(map, Math.floor(x / TILE), Math.floor(y / TILE)) !== Cell.Open) {
      const spot = standSpot(map, x, y)
      if (spot) {
        x = spot[0]
        y = spot[1]
      }
    }
    this.me.x = x
    this.me.y = y
    this.me.path = undefined
    this.lastDoor = this.tileIndex(this.me)
    if (!keepNpcs) {
      this.npcs.clear()
      this.peers.clear()
      this.chunks.clear()
    }
    this.objAt.clear()
    for (const o of map.objects) {
      const k = objectKind(o.kind)
      if (!k) continue
      const wall = !!o.data?.wall || !!k.tags?.includes('wall')
      for (let yy = o.y; yy < o.y + (wall ? 1 : k.foot[1]); yy++) for (let xx = o.x; xx < o.x + k.foot[0]; xx++) this.objAt.set(yy * map.w + xx, o)
    }
    if (!map.outdoor && !keepNpcs)
      for (const s of map.npcs ?? []) {
        // The founder you play as, and any founder another real player is playing, stays out.
        if (s.key.startsWith('n|') && this.founderHereToo(s.key.slice(2))) continue
        this.spawnNpc(s)
      }
    // A home holds only the people who live there: no stranger by the door or on the doormat.
    if (map.id.startsWith('u:') && !map.data?.office) this.npcs.clear()
    if (map.outdoor) this.updateCrowd(true)
    if (this.ride && !map.outdoor) this.endRide()
    // Units' furniture: ask for the building's units once.
    const b = this.buildingHere()
    if (b && !keepNpcs) {
      void net.act('units', { building: b.id }).then((r) => {
        if (!r.ok || !Array.isArray(r.data)) return
        let changed = false
        for (const u of r.data as UnitState[]) {
          if (JSON.stringify(this.units.get(u.id) ?? { id: u.id, furniture: [] }) !== JSON.stringify(u)) changed = true
          this.units.set(u.id, u)
        }
        if (changed && this.map.id === map.id) this.reload()
      })
    }
    this.renderer.follow(this.me.x, this.me.y, -1)
    const district = map.outdoor ? this.regionHere()?.districtAt(this.me.x / TILE, this.me.y / TILE)?.name ?? this.map.name : map.area ?? map.name
    setUi({ area: district })
    this.syncParty()
    if (previous !== map.id) this.placeParty()
    audio.setWorld(map.outdoor, worldTime(this.gameNow()).hour)
    this.firstLook(map.id)
    this.sendPos(true)
    if (map.data?.event && !keepNpcs) {
      toast(`${map.data.event} is happening here right now.`, 'good')
      void net.act('event', { id: String(map.data.event) })
    }
  }

  /** True while a friend waits at SFO for the first hello: they stay put until greeted. */
  private friendWaiting(id: string): boolean {
    if (this.map?.id !== 'sfo') return false
    const step = currentStep(this.player, this.company).step
    if (step.id !== 'bags' && step.id !== 'say_hi') return false
    return !this.player.story.flags[`met_${id}`]
  }

  /** Where a friend stands in the arrivals hall until you say hi: right of the carousel. */
  private friendWaitSpot(i: number): { x: number; y: number } {
    return { x: (7 + (i % 2)) * TILE + TILE / 2, y: 7 * TILE + TILE / 2 + 4 }
  }

  /** After a door, train or map change, the friends stand by the player again. */
  private placeParty(): void {
    const n = this.party.size
    let i = 0
    for (const [id, p] of this.party) {
      if (this.friendWaiting(id)) {
        const wait = this.friendWaitSpot(i)
        p.actor.x = wait.x
        p.actor.y = wait.y
        p.actor.path = undefined
        p.actor.moving = false
        p.path = null
        p.nextPath = 0
        i++
        continue
      }
      this.partySpotInto(i, n)
      i++
      const open = cellAt(this.map, Math.floor(this.spotX / TILE), Math.floor(this.spotY / TILE)) === Cell.Open
      p.actor.x = open ? this.spotX : this.me.x
      p.actor.y = open ? this.spotY : this.me.y
      p.actor.path = undefined
      p.actor.moving = false
      p.path = null
      p.nextPath = 0
    }
  }

  /** The game clock for this player: a night's sleep moves it, and the light follows. */
  private gameNow(): number {
    return net.now() + (this.player?.clockShift ?? 0)
  }

  /** The friends who walk with the player, in key order. */
  private partyIds(): FounderId[] {
    return [...this.party.keys()] as FounderId[]
  }

  /** A fresh line for a situation, filled with the place, goal and what was just said. */
  private freshPartyLine(id: FounderId, situation: PartySituation, other?: FounderId): string {
    const key = `${id}|${situation}`
    let queue = this.lineQueues.get(key)
    if (!queue?.length) {
      queue = [...PARTY_TALK[id][situation]]
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[queue[i], queue[j]] = [queue[j]!, queue[i]!]
      }
      this.lineQueues.set(key, queue)
    }
    const otherName = other ? founderMeta(other)?.name ?? '' : ''
    const answer = this.answers.get(id)
    const memory = answer && Date.now() - answer.at < 5 * 60_000 ? answer.text.slice(0, 60) : ''
    for (let tries = 0; tries < 4 && queue.length; tries++) {
      let line = queue.pop()!
      if (!other && line.includes('{other}')) continue
      line = line
        .replaceAll('{player}', this.me.name)
        .replaceAll('{other}', otherName)
        .replaceAll('{place}', this.map.area ?? this.map.name)
        .replaceAll('{goal}', currentStep(this.player, this.company).step.title)
        .replaceAll('{said}', this.lastPlayerSaid.slice(0, 60))
        .replaceAll('{answer}', memory)
      if (line !== this.lastLine) return line
    }
    return queue.length ? queue.pop()! : ''
  }

  private partyTurn(id: FounderId, text: string): DialogTurn {
    const prof = founderMeta(id)
    return { who: 'npc', name: prof?.name ?? id, color: founderColor(id), text }
  }

  /** True when this founder is the player, or a real player in the room already. */
  private founderHereToo(id: string): boolean {
    if (this.player.founder === id) return true
    const name = FOUNDERS.find((f) => f.id === id)?.name
    if (!name) return false
    for (const info of this.peerInfo.values()) if (info.name === name) return true
    return false
  }

  // ---------------------------------------------------------------- the people you landed with

  private loadSeen(): void {
    try {
      const raw = localStorage.getItem(`pixelworld.seen.${this.player.id}`)
      if (raw) for (const k of JSON.parse(raw) as string[]) this.seenPlaces.add(k)
    } catch {
      // No memory is fine: they just react again.
    }
  }

  private rememberPlace(key: string): boolean {
    if (this.seenPlaces.has(key)) return false
    this.seenPlaces.add(key)
    try {
      localStorage.setItem(`pixelworld.seen.${this.player.id}`, JSON.stringify([...this.seenPlaces].slice(-200)))
    } catch {
      // Ignore a full or blocked store.
    }
    return true
  }

  /** The other two (or all three, for your own character) who walk with you. */
  private companions(): { id: FounderId; name: string; age: number; look: Actor['look'] }[] {
    // A custom character (not one of the three founders) travels alone: no followers, no talk keys.
    if (!this.player.founder) return []
    return FOUNDERS.filter(
      (f) => f.id !== this.player.founder && f.name !== this.player.name && !this.founderHereToo(f.id),
    ).map((f) => ({ id: f.id as FounderId, name: f.name, age: f.age, look: f.look }))
  }

  /** Build, or rebuild, the walking group after a map change. */
  private syncParty(): void {
    const want = new Map(this.companions().map((c) => [c.id as string, c] as const))
    for (const id of [...this.party.keys()]) if (!want.has(id)) this.party.delete(id)
    let i = 0
    const n = want.size
    for (const c of want.values()) {
      let p = this.party.get(c.id)
      if (!p) {
        const a = makeActor(`party|${c.id}`, c.name, c.look, this.me.x, this.me.y)
        a.tag = `${c.name} ${c.age}`
        a.tagColor = founderColor(c.id)
        a.speed = 3.4
        const spot = this.partySpot(i, n)
        a.x = spot.x
        a.y = spot.y
        p = { actor: a, path: null, nextPath: 0, stuckSince: 0 }
        this.party.set(c.id, p)
      }
      if (this.friendWaiting(c.id)) {
        const wait = this.friendWaitSpot(i)
        p.actor.x = wait.x
        p.actor.y = wait.y
        p.actor.path = undefined
        p.actor.moving = false
        p.path = null
      }
      p.actor.look = c.look
      i++
    }
  }

  /** Where a friend should stand: behind and to the sides, never in a straight line. */
  private partySpot(i: number, n: number): { x: number; y: number } {
    this.partySpotInto(i, n)
    return { x: this.spotX, y: this.spotY }
  }

  /** The same spot, written into two numbers so walking allocates nothing. */
  private partySpotInto(i: number, n: number): void {
    const [dx, dy] = DIRS[this.me.dir]!
    const slot = i === 0 ? -1 : i === 1 ? 1 : 0
    const push = i === 2 ? -2 : -1
    const spread = n > 1 ? slot * 22 : 0
    this.spotX = this.me.x - dx * 22 + -dy * spread
    this.spotY = this.me.y - dy * 22 + dx * spread + push * (push < 0 ? 6 : 0)
  }

  /** A straight walkable line between two points, so a close follower does not need a path. */
  private clearLine(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0)
    const steps = Math.ceil(d / 12)
    for (let s = 1; s <= steps; s++) {
      const x = Math.floor((x0 + ((x1 - x0) * s) / steps) / TILE)
      const y = Math.floor((y0 + ((y1 - y0) * s) / steps) / TILE)
      const c = cellAt(this.map, x, y)
      if (c !== Cell.Open) return false
    }
    return true
  }

  /** Walk to the group: straight when close and clear, a path only when blocked or far. */
  private followParty(dt: number, now: number): void {
    const n = this.party.size
    let i = 0
    for (const [id, p] of this.party) {
      const a = p.actor
      if (this.friendWaiting(id)) {
        a.moving = false
        a.path = undefined
        p.path = null
        i++
        continue
      }
      this.partySpotInto(i, n)
      i++
      let spotX = this.spotX
      let spotY = this.spotY
      // A slot can land in a wall or a row of seats: stand behind the player instead of pushing.
      if (cellAt(this.map, Math.floor(spotX / TILE), Math.floor(spotY / TILE)) !== Cell.Open) {
        const [ddx, ddy] = DIRS[this.me.dir]!
        spotX = this.me.x - ddx * 10 + (i === 1 ? 10 : -10) * -ddy
        spotY = this.me.y - ddy * 10 + (i === 1 ? 10 : -10) * ddx
      }
      const ax = a.x - this.me.x
      const ay = a.y - this.me.y
      // Too far away to walk (a train, a ride, a door): appear next to the player.
      if (ax * ax + ay * ay > 49 * TILE * TILE) {
        a.x = spotX
        a.y = spotY
        a.path = undefined
        p.path = null
        continue
      }
      const dx = spotX - a.x
      const dy = spotY - a.y
      const d2 = dx * dx + dy * dy
      if (d2 < 36) {
        a.moving = false
        a.path = undefined
        p.path = null
        continue
      }
      // Close with a clear straight line: no pathfinding at all.
      if (d2 < 36 * TILE * TILE && this.clearLine(a.x, a.y, spotX, spotY)) {
        if (p.path) {
          p.path = null
          a.path = undefined
        }
        const d = Math.sqrt(d2)
        const speed = d > 2.5 * TILE ? 6.6 : 4.6
        const step = Math.min(d, speed * TILE * dt)
        a.moving = moveActor(this.map, a, (dx / d) * step, (dy / d) * step)
        a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
        if (a.moving) a.walk += dt
        continue
      }
      // Blocked or far: a new path a few times a second, staggered between the two.
      if (now >= p.nextPath) {
        p.nextPath = now + 420 + i * 137
        const [tx0, ty0] = tileOf(a)
        const tx = Math.floor(spotX / TILE)
        const ty = Math.floor(spotY / TILE)
        p.path = cellAt(this.map, tx, ty) === Cell.Open ? findPath(this.map, tx0, ty0, tx, ty, { maxNodes: 300 }) ?? null : null
        a.path = p.path ?? undefined
      }
      const d = Math.sqrt(d2)
      const speed = d > 2.5 * TILE ? 6.6 : 4.6
      if (p.path?.length) {
        a.speed = speed
        a.moving = followPath(this.map, a, dt)
      } else {
        const step = Math.min(d, 4.4 * TILE * dt)
        a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
        a.moving = moveActor(this.map, a, (dx / d) * step, (dy / d) * step)
      }
      if (a.moving && !a.path?.length) a.walk += dt
      // Wedged behind something with no way around: step to the player rather than fall behind.
      if (a.moving) p.stuckSince = 0
      else if (!p.stuckSince) p.stuckSince = now
      if (p.stuckSince && now - p.stuckSince > 2500) {
        a.x = spotX
        a.y = spotY
        a.moving = false
        a.path = undefined
        p.path = null
        p.stuckSince = 0
      }
    }
  }

  /** The first time the group sees a place, someone says something about it. */
  private firstLook(mapId: string): void {
    const b = this.buildingHere()
    const key = mapId === 'sfo' ? 'sfo' : `${mapId}|${b?.kind ?? ''}`
    if (!this.rememberPlace(key)) return
    const ids = this.partyIds()
    if (!ids.length) return
    const id = ids[Math.floor(Math.random() * ids.length)]!
    const who = this.party.get(id)?.actor
    if (!who) return
    const text = this.freshPartyLine(id, 'enter')
    if (!text) return
    setTimeout(() => {
      if (this.map?.id === mapId) this.speak(who, text, performance.now(), 6)
    }, 900)
  }

  /** Says a line and remembers it, so nobody repeats themselves. */
  private speak(a: Actor, text: string, now: number, seconds = 4): void {
    if (!text || (text === this.lastLine && this.lastSpeaker === a.id)) return
    this.lastLine = text
    this.lastSpeaker = a.id
    say(a, text, now, seconds)
  }

  /** Someone in the group says something while you walk. Not too often, never twice. */
  private maybeBanter(now: number): void {
    if (!this.party.size || now < this.banterAt) return
    this.banterAt = now + 16_000 + Math.random() * 14_000
    if (this.sitting) return
    // Never the same voice twice in a row.
    const ids = this.partyIds().filter((id) => this.party.get(id)?.actor.id !== this.lastSpeaker)
    const id = (ids.length ? ids : this.partyIds())[Math.floor(Math.random() * (ids.length || this.party.size))]
    if (!id) return
    const a = this.party.get(id)?.actor
    if (!a) return
    const other = this.partyIds().find((x) => x !== id)
    const text = this.freshPartyLine(id, this.me.moving ? 'walk' : 'idle', other)
    if (text) this.speak(a, text, now, 5)
  }

  buildingHere(): Building | undefined {
    const id = this.map?.id ?? ''
    if (id.startsWith('b:') || id.startsWith('u:') || id.startsWith('s:')) return buildingById(id.split(':')[1]!)
    return undefined
  }

  /** The outdoor region the player is in (or whose building they're inside). */
  regionHere() {
    return regionFor(this.map?.outdoor ? this.map.id : (this.map?.world?.map ?? 'sf'))
  }

  private tileIndex(a: Actor): number {
    const [tx, ty] = tileOf(a)
    return ty * this.map.w + tx
  }

  // ---------------------------------------------------------------- people

  private spawnNpc(s: NpcSpawn): void {
    if (this.npcs.has(s.key)) return
    const prof = this.profileOf(s)
    // A founder exists once, as the player or as one of their followers.
    if (FOUNDER_META.some((f) => f.name === prof.name)) return
    // Nobody on this map shares a name with anyone else already here.
    for (const a of this.npcs.values()) if (a.name === prof.name) return
    const look = prof.look
    const a = makeActor(s.key, prof.name, look, s.x * TILE + TILE / 2, s.y * TILE + TILE / 2 + 4)
    a.dir = (s.dir ?? 0) as Dir
    a.speed = s.activity === 'jog' ? 5.6 : 2.2 + hash01(hashStr(s.key)) * 1.2
    if (s.activity === 'sit' || s.activity === 'chat') a.pose = s.activity === 'sit' || (!this.map.outdoor && s.still) ? 'sit' : 'walk'
    if (s.still && !this.map.outdoor && s.activity !== 'sit') a.pose = 'walk'
    const data: NpcData = { spawn: s, homeX: s.x, homeY: s.y, next: performance.now() + 1000 + hash01(hashStr(s.key), 1) * 5000 }
    a.data = data as unknown as Record<string, unknown>
    if (s.activity === 'dog') a.tag = undefined
    this.npcs.set(s.key, a)
  }

  profileOf(s: NpcSpawn): NpcProfile {
    const a = this.npcs.get(s.key)
    const d = a?.data as NpcData | undefined
    if (d?.profile) return d.profile
    const b = this.buildingHere()
    const unit = this.map?.id.startsWith('s:') ? unitDirectory().get(this.map.id) : undefined
    const role = s.role ?? 'customer'
    const work = roomEmployer(role, b, unit)
    const district = s.key.startsWith('c|') ? crowdDistrict(this.regionHere()!, s.key) : b ? districtIdByName(b.district) : undefined
    const scouted = s.key.startsWith('x|') ? this.player.scouting.find((x) => x.key === s.key) : undefined
    const prof = npcFromKey(s.key, this.bias, {
      role: s.role ?? 'customer',
      district,
      employer: work.employer,
      employerIndustry: work.employerIndustry,
      scouted: scouted ? { key: scouted.key, title: scouted.desc.split('|')[0]!, industry: scouted.desc.split('|')[1]!, map: scouted.map, x: scouted.x, y: scouted.y } : undefined,
    })
    if (d) d.profile = prof
    return prof
  }

  private updateCrowd(force = false): void {
    const [tx, ty] = tileOf(this.me)
    const cx = Math.floor(tx / 16)
    const cy = Math.floor(ty / 16)
    const t = worldTime(this.gameNow())
    const want = new Set<string>()
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) want.add(`${cx + dx},${cy + dy},${t.day}`)
    if (!force && [...want].every((k) => this.chunks.has(k))) return
    for (const k of this.chunks)
      if (!want.has(k)) {
        this.chunks.delete(k)
        const [kx, ky] = k.split(',')
        for (const [key, a] of this.npcs) if (key.startsWith('c|') && key.split('|')[3] === kx && key.split('|')[4] === ky && !(a.data as unknown as NpcData).talking) this.npcs.delete(key)
      }
    const city = this.regionHere()!
    for (const k of want) {
      if (this.chunks.has(k)) continue
      this.chunks.add(k)
      const [kx, ky] = k.split(',').map(Number) as [number, number]
      for (const s of crowdIn(city, this.bias, t.day, t.hour, kx, ky)) this.spawnNpc(s)
    }
    // People the player asked the city to find, standing where they were said to be.
    for (const sc of this.player.scouting)
      if (sc.map === this.map.id && sc.until >= t.day) this.spawnNpc({ key: sc.key, x: Math.floor(sc.x / TILE), y: Math.floor(sc.y / TILE), role: 'executive', still: true, dir: 0 })
  }

  private thinkNpc(a: Actor, dt: number, now: number): void {
    const d = a.data as unknown as NpcData
    if (d.talking) {
      a.moving = false
      return
    }
    if (followPath(this.map, a, dt)) return
    a.moving = false
    if (now < d.next) return
    d.next = now + 2500 + hash01(hashStr(a.id), now | 0) * 6000
    const s = d.spawn
    if (s.partner) {
      if (hash01(hashStr(a.id), now / 7000) < 0.25) say(a, hash01(hashStr(a.id), now) < 0.5 ? overheard(a.id, now) : '…', now, 3)
      return
    }
    if (s.still || !s.range) return
    const r = s.range
    for (let tries = 0; tries < 4; tries++) {
      const tx = d.homeX + Math.round((hash01(hashStr(a.id), now + tries) - 0.5) * 2 * r)
      const ty = d.homeY + Math.round((hash01(hashStr(a.id), now - tries) - 0.5) * 2 * r)
      if (cellAt(this.map, tx, ty) !== Cell.Open) continue
      const [ax, ay] = tileOf(a)
      const path = findPath(this.map, ax, ay, tx, ty, { maxNodes: 250 })
      if (path?.length) {
        a.path = path
        break
      }
    }
  }

  // ---------------------------------------------------------------- the frame

  private frame = (t: number) => {
    if (!this.running) return
    const dt = Math.min(0.05, (t - this.last) / 1000)
    this.last = t
    try {
      this.update(dt, t)
      this.draw(t)
    } catch (e) {
      console.error(e)
    }
    requestAnimationFrame(this.frame)
  }

  private update(dt: number, now: number): void {
    const busy = uiBusy()
    this.input.enabled = !busy
    if (this.drive) this.stepDrive(dt)
    else if (!busy) this.movePlayer(dt)
    for (const a of this.npcs.values()) this.thinkNpc(a, dt, now)
    this.updateTraffic(dt, now)
    for (const a of this.peers.values()) {
      const tx = Number(a.data?.tx ?? a.x)
      const ty = Number(a.data?.ty ?? a.y)
      const k = 1 - Math.exp(-dt * 12)
      a.x += (tx - a.x) * k
      a.y += (ty - a.y) * k
      if (a.moving) a.walk += dt
    }
    this.followParty(dt, now)
    this.maybeBanter(now)
    if (this.me.moving && now - this.lastStepSound > 340) {
      this.lastStepSound = now
      audio.play('step')
    }
    this.renderer.follow(this.me.x, this.me.y, dt)
    if (!busy && this.input.took('KeyE', 'Space', 'Enter')) this.interact()
    if (!busy && this.input.took('KeyP', 'Tab')) setUi({ phone: 'home', mapOpen: false })
    if (!busy && this.input.took('KeyM')) setUi({ phone: 'map', mapOpen: false })
    if (!busy && this.input.took('KeyN')) setUi((s) => ({ mapOpen: !s.mapOpen, phone: null }))
    if (!busy && this.input.took('KeyT')) setUi({ chatOpen: true })
    if (!busy && this.input.took('KeyV')) this.toggleOwnVehicle()
    if (!busy && this.input.took('Escape')) setUi({ panel: { kind: 'pause' } })
    if (!busy) {
      const ids = this.partyIds()
      if (this.input.took('Digit1')) this.talkToFriend(ids[0])
      if (this.input.took('Digit2')) this.talkToFriend(ids[1])
    }
    if (this.input.took('Equal', 'NumpadAdd')) this.zoom(-3)
    if (this.input.took('Minus', 'NumpadSubtract')) this.zoom(3)
    this.sendPos(false)
    if (now - this.stepTick > 400) {
      this.stepTick = now
      this.refreshHud()
    }
    if (this.map.outdoor && now - this.crowdTick > 500) {
      this.crowdTick = now
      this.updateCrowd()
    }
    if (this.map.outdoor && now - this.ambientTick > 900) {
      this.ambientTick = now
      // Strangers you brush past say something.
      for (const a of this.npcs.values())
        if (Math.hypot(a.x - this.me.x, a.y - this.me.y) < 24 && !a.bubble && hash01(hashStr(a.id), now) < 0.2) say(a, overheard(a.id, now), now, 3)
    }
  }

  private tilesAcross = 26

  zoom(d: number): void {
    this.tilesAcross = Math.max(14, Math.min(48, this.tilesAcross + d))
    this.renderer.resize(this.tilesAcross)
  }

  private movePlayer(dt: number): void {
    const inp = this.input.state()
    const me = this.me
    if (this.sitting && (inp.dx || inp.dy)) this.standUp()
    if (this.sitting) return
    let speed: number = TRANSIT.walk.speed
    if (this.ride) speed = this.ride.mode === 'scooter' ? TRANSIT.scooter.speed : this.ride.mode === 'bike' ? TRANSIT.bike.speed : this.ride.mode === 'ebike' ? TRANSIT.ebike.speed : TRANSIT.car.speed
    else if (inp.run) speed = TRANSIT.walk.run
    if (me.pose === 'swim') speed = 2.4
    if (this.player.energy < 10 && !this.ride) speed *= 0.6
    if (inp.dx || inp.dy) {
      me.path = undefined
      const len = Math.hypot(inp.dx, inp.dy)
      const step = speed * TILE * dt
      const mx = (inp.dx / len) * step
      const my = (inp.dy / len) * step
      me.dir = Math.abs(inp.dx) > Math.abs(inp.dy) ? (inp.dx < 0 ? 1 : 2) : inp.dy < 0 ? 3 : 0
      me.moving = moveActor(this.map, me, mx, my)
      if (me.moving) me.walk += dt
      if (this.workTimer) this.stopWork()
    } else if (me.path?.length) {
      me.speed = speed
      followPath(this.map, me, dt)
    } else me.moving = false
    if (me.pose === 'swim') {
      if (!this.swimSince) {
        this.swimSince = performance.now()
        toast('Brr. The bay is cold. Swimming costs energy.', 'info')
      } else if (performance.now() - this.swimSince > 20_000) {
        this.swimSince = performance.now()
        void net.act('exercise', { kind: 'swim' })
      }
    } else this.swimSince = 0
    this.checkDoor()
  }

  private clickTo(tx: number, ty: number): void {
    if (this.drive || this.sitting) return
    // Clicking someone or something nearby uses it.
    const near = Math.hypot(tx * TILE + 16 - this.me.x, ty * TILE + 16 - this.me.y) < TILE * 1.8
    if (near) {
      const it = this.interactionAt(tx, ty)
      if (it) {
        it.run()
        return
      }
    }
    const [sx, sy] = tileOf(this.me)
    const path = findPath(this.map, sx, sy, tx, ty, { maxNodes: 4000, swim: true })
    if (path) this.me.path = path
  }

  private checkDoor(): void {
    const idx = this.tileIndex(this.me)
    if (idx === this.lastDoor) return
    this.lastDoor = idx
    const [tx, ty] = tileOf(this.me)
    const door = this.map.doors.find((d) => d.x === tx && d.y === ty)
    if (!door || door.kind === 'knock') return
    this.useDoor(door)
  }

  useDoor(door: Door): void {
    if (this.player.jail && (door.to === 'sf' || door.kind === 'exit')) {
      toast(`You're in custody: ${this.player.jail.charge}. Pay bail (${money(this.player.jail.bail)}) from your phone, or argue your case before the judge.`, 'bad')
      this.me.y -= 12
      return
    }
    audio.play('door')
    if (this.ride && door.kind !== 'exit') this.endRide()
    if (door.data?.rideshare) {
      setUi({ panel: { kind: 'rideshare' } })
      this.me.y -= 10
      return
    }
    if (door.to === 'station:sfo_bart') {
      setUi({ panel: { kind: 'transit', line: 'bart', from: 'sfo' } })
      this.me.y += 10
      return
    }
    const b = door.data?.building ? buildingById(String(door.data.building)) : undefined
    if (b && b.hours && !isOpen(b.hours, worldTime(this.gameNow()).hour)) {
      toast(`${b.name} is closed. Open ${fmtHour(b.hours[0])}–${fmtHour(b.hours[1] % 24)}.`, 'info')
      this.me.y += 12
      return
    }
    // Going back out to a hallway: appear outside the unit's door.
    const fromUnit = this.map.id.startsWith('u:') || this.map.id.startsWith('s:')
    if (door.to === 'sf') this.enter('sf', door.tx * TILE + TILE / 2, door.ty * TILE + TILE / 2 + 4)
    else if (fromUnit) {
      const hall = getMap(door.to, this.ctx)
      const back = hall?.doors.find((d) => d.to === this.map.id)
      this.enter(door.to, back ? back.x * TILE + 16 : undefined, back ? (back.y + 1) * TILE + 20 : undefined)
    } else if (door.to.startsWith('u:') || door.to.startsWith('s:')) {
      const info = unitDirectory().get(door.to)
      const st = this.units.get(door.to)
      if (info?.npc && info.kind !== 'office') {
        this.me.y += 14
        void this.knockUnit(door, info.occupant ?? 'the neighbours')
        return
      }
      this.enter(door.to)
      if (!st?.tenant) setUi({ panel: { kind: 'unit', unit: door.to } })
    } else if (door.to) this.enter(door.to)
  }

  // ---------------------------------------------------------------- what's in front of you

  private facing(): [number, number] {
    const [tx, ty] = tileOf(this.me)
    const [dx, dy] = DIRS[this.me.dir]!
    return [tx + dx!, ty + dy!]
  }

  /** The thing the player would use: someone to talk to, an object, a door to knock on. */
  currentInteraction(): Interaction | null {
    // A story choice opens anywhere in the right place, so E makes the choice when you arrive.
    const here = this.storyMoment()
    if (here) return { label: `Decide: ${here.title}`, run: () => setUi({ panel: { kind: 'story', focus: here.id } }) }
    // At the Longterm Exchange on the last mission, E at the counter rings the IPO bell.
    if (this.map.id === 'b:ltse:0' && currentStep(this.player, this.company).step.id === 'ring_bell')
      return { label: 'Ring the IPO bell', run: () => this.ringIpo() }
    // People next: anyone a step in front.
    const [fx, fy] = this.facing()
    let best: Actor | null = null
    let bestD = 44
    const ahead = { x: this.me.x + DIRS[this.me.dir]![0]! * 20, y: this.me.y + DIRS[this.me.dir]![1]! * 20 }
    // E is for the world. Your friends are reached with 1 and 2, never with E.
    for (const a of this.npcs.values()) {
      const d = Math.hypot(a.x - ahead.x, a.y - ahead.y)
      if (d < bestD) {
        bestD = d
        best = a
      }
    }
    if (best) {
      const a = best
      const d = a.data as unknown as NpcData
      const prof = this.profileOf(d.spawn)
      const known = this.player.contacts.some((c) => c.key === a.id)
      const partner = d.spawn.partner ? this.npcs.get(d.spawn.partner) : undefined
      return { label: partner ? `Interrupt ${known ? prof.name.split(' ')[0] : 'their conversation'}` : `Talk to ${known ? prof.name : 'this person'}`, run: () => this.openDialog(a) }
    }
    for (const a of this.peers.values())
      if (Math.hypot(a.x - ahead.x, a.y - ahead.y) < 40) return { label: `Wave at ${a.name}`, run: () => this.wave(a) }
    return this.interactionAt(fx, fy) ?? this.interactionAt(...tileOf(this.me))
  }

  /** The place kinds the player is in now: building kind, unit kind, and map id. */
  storyPlace(): string[] {
    const out: string[] = [this.map.id]
    const b = this.buildingHere()
    if (b?.kind) out.push(b.kind)
    if (this.map.id.startsWith('u:')) out.push('home')
    return out
  }

  /** The choice for the current mission, if this is its place. Nothing pops up anywhere else. */
  storyMoment() {
    const { step } = currentStep(this.player, this.company)
    if (!step.decision) return null
    const d = decisionById(step.decision)
    if (!d || decided(this.player.story.flags, d.id)) return null
    if (!d.where) return d
    return this.storyPlace().includes(d.where) ? d : null
  }

  /** A friend reacts out loud to a story choice the player just made. */
  reactToChoice(text: string): void {
    if (!text) return
    const ids = this.partyIds()
    if (!ids.length) {
      toast(text, 'info')
      return
    }
    const id = ids[Math.floor(Math.random() * ids.length)]!
    const a = this.party.get(id)?.actor
    if (a) this.speak(a, text, performance.now(), 7)
    toast(text, 'info')
  }

  private interactionAt(tx: number, ty: number): Interaction | null {
    const o = this.objAt.get(ty * this.map.w + tx) ?? (this.map.outdoor ? undefined : this.objAt.get((ty - 1) * this.map.w + tx))
    if (o) {
      const it = this.objectUse(o)
      if (it) return it
    }
    const door = this.map.doors.find((d) => d.x === tx && d.y === ty)
    if (door?.kind === 'knock') return { label: 'Knock on the door', run: () => this.knock(door) }
    if (door && (door.kind === 'door' || door.kind === 'station')) return { label: door.label ? `Enter ${door.label}` : 'Enter', run: () => this.useDoor(door) }
    return null
  }

  private objectUse(o: Placed): Interaction | null {
    const k = objectKind(o.kind)
    if (!k) return null
    const b = this.buildingHere()
    const name = k.name
    if (o.kind === 'luggage_carousel') return { label: 'Grab your bag', run: () => this.grabBag() }
    // The SFO coffee shop and any cafe counter are real shops: E opens the menu.
    if (o.kind === 'coffee_counter' && (this.map.id === 'sfo' || (b?.sells.length ?? 0) > 0))
      return { label: this.map.id === 'sfo' ? 'Buy coffee (SFO Coffee)' : 'Buy coffee', run: () => this.openShop() }
    if (o.kind === 'reception_desk') {
      if (b?.id === 'ltse' || b?.kind === 'exchange') return { label: 'Ring the IPO bell', run: () => this.ringIpo() }
      if ((b?.sells.length ?? 0) > 0) return { label: b!.kind === 'city_hall' ? 'Talk to the city clerk' : 'Talk to reception', run: () => this.openShop() }
    }
    if (o.data?.forRent) return { label: 'Read the "For rent" sign', run: () => setUi({ panel: { kind: 'unit', unit: this.map.id } }) }
    if (o.data?.elevator || o.kind === 'elevator')
      return { label: 'Call the elevator', run: () => setUi({ panel: { kind: 'elevator', building: b?.id ?? '', floors: Number(this.map.data?.floors ?? 1), current: Number(this.map.data?.floor ?? 0) } }) }
    if (o.data?.station) {
      const st = allStations().find((x) => x.id === o.data!.station)
      if (st?.line === 'ferry') return { label: `Take the ferry from ${st.name}`, run: () => setUi({ panel: { kind: 'transit', line: 'ferry', from: st.id } }) }
      return null
    }
    switch (k.use) {
      case 'sit':
      case 'work':
      case 'computer':
        return { label: k.use === 'sit' ? `Sit (${name})` : `Use the ${name.toLowerCase()}`, run: () => this.sit(o) }
      case 'eat':
        return { label: `Sit at the ${name.toLowerCase()}`, run: () => this.sit(o) }
      case 'sleep':
        return { label: o.kind === 'jail_cot' ? 'Lie down' : 'Sleep', run: () => this.sleep(o.kind === 'hospital_bed' ? 'hospital' : 'bed') }
      case 'cook':
        return { label: `Use the ${name.toLowerCase()}`, run: () => this.eatHome() }
      case 'shop':
        return { label: o.kind === 'car_display' ? 'Look at the car' : 'Buy something', run: () => this.openShop() }
      case 'exercise':
        return { label: `Work out (${name.toLowerCase()})`, run: () => this.exercise(b?.kind === 'climbing' ? 'climb' : b?.kind === 'yoga' ? 'yoga' : 'gym') }
      case 'swim':
        return { label: 'Cold plunge', run: () => this.exercise('cold_plunge') }
      case 'read':
        return { label: 'Read for a while', run: () => void net.act('read').then(report) }
      case 'plan':
        return { label: this.company ? 'Hold a planning meeting' : 'Plan my company', run: () => setUi({ panel: this.company ? { kind: 'meeting' } : { kind: 'plan' } }) }
      case 'play':
        return { label: o.kind === 'gong' ? 'Bang the sales gong' : `Play (${name.toLowerCase()})`, run: () => void net.act('play', { kind: o.kind }).then(report) }
      case 'look':
        return { label: `Look (${name.toLowerCase()})`, run: () => say(this.me, lookLine(o.kind), performance.now(), 4) }
      case 'call':
        return { label: 'Make a call', run: () => setUi({ phone: 'contacts' }) }
      case 'transit':
        if (o.kind === 'stairs_up' || o.kind === 'stairs_down') return { label: o.kind === 'stairs_up' ? 'Go upstairs' : 'Go downstairs', run: () => this.stairs(o.kind === 'stairs_up' ? 1 : -1) }
        if (o.kind === 'ticket_machine' || o.kind === 'bus_shelter') return { label: o.kind === 'bus_shelter' ? 'Check the Muni sign' : 'Buy a ticket', run: () => (o.kind === 'bus_shelter' ? say(this.me, 'Next 38 Geary: 27 minutes. Classic.', performance.now(), 4) : this.openTransit()) }
        return null
      case 'board':
        return { label: 'Board the train', run: () => this.openTransit() }
      case 'ride':
        return { label: o.kind === 'bike_dock' ? `Rent a Bay Wheelz bike (${money(TRANSIT.bike.perRide)})` : `Ride the Lemon scooter ($1 + 39¢/min)`, run: () => this.startRide(o.kind === 'bike_dock' ? 'bike' : 'scooter', o) }
      default:
        return null
    }
  }

  interact(): void {
    if (this.drive) return
    if (this.sitting) {
      this.openSitMenu()
      return
    }
    const it = this.currentInteraction()
    if (it) {
      it.run()
      return
    }
    // E on a mission target with nothing in reach: say what is missing and what to do.
    const { step } = currentStep(this.player, this.company)
    const tg = this.target
    const line = tg?.at ?? step.at
    if (line && tg && Math.hypot(tg.x - this.me.x, tg.y - this.me.y) <= 2.6 * TILE)
      toast(`Nothing happened here. ${line}`, 'info')
  }

  /** Ring the IPO bell at the Longterm Exchange; the reply says what is still missing. */
  private ringIpo(): void {
    void net.act('ipo').then((r) => report(r))
  }

  // ---------------------------------------------------------------- doing things

  /** The first story beat: get the bag off the carousel. */
  grabBag(): void {
    audio.play('bag')
    if (this.player.story.flags.bags) {
      say(this.me, 'That is somebody else bag. Mine is the boring one.', performance.now(), 3)
      return
    }
    say(this.me, 'Got it. Nothing in here but clothes and a charger.', performance.now(), 3)
    toast('Bag secured. Now nobody has an excuse.', 'good')
    void net.act('chapter', { flag: 'bags' })
  }

  private sit(o: Placed): void {
    const k = objectKind(o.kind)!
    this.sitting = o
    this.me.path = undefined
    this.me.x = o.x * TILE + (k.foot[0] * TILE) / 2
    this.me.y = o.y * TILE + TILE / 2 + 6
    this.me.pose = k.use === 'sit' || k.use === 'eat' ? 'sit' : 'walk'
    if (k.use === 'work' || k.use === 'computer') {
      // Screens face the room: sit behind the desk, facing out.
      if (cellAt(this.map, o.x, o.y - 1) === Cell.Open || this.objAt.get((o.y - 1) * this.map.w + o.x)?.kind.includes('chair')) this.me.y = (o.y - 1) * TILE + TILE / 2 + 6
      this.me.pose = 'sit'
      this.me.dir = 0
    } else if (k.use !== 'sit') this.me.dir = 3
    this.openSitMenu()
  }

  private standUp(): void {
    this.sitting = null
    this.me.pose = 'walk'
    this.stopWork()
    // Step out to the nearest open tile: a desk sits behind the player, so moving down would
    // put the player inside the desk tile and lock all movement.
    const spot = standSpot(this.map, this.me.x, this.me.y)
    if (spot) {
      this.me.x = spot[0]
      this.me.y = spot[1]
    }
  }

  private openSitMenu(): void {
    const o = this.sitting
    if (!o) return
    const k = objectKind(o.kind)!
    const b = this.buildingHere()
    const options: { label: string; action: string }[] = []
    const canWork = k.use === 'work' || k.use === 'computer' || (b && BUILDING_WORK.has(b.kind)) || this.map.id === this.player.home || this.map.id === this.company?.office || !!this.company?.extraOffices?.includes(this.map.id) || this.map.id.startsWith('u:')
    if (!this.company) options.push({ label: 'Plan my company', action: 'plan' })
    if (this.company && canWork) options.push({ label: 'Work on product', action: 'work' })
    if (this.company && canWork) options.push({ label: 'Hold a planning meeting', action: 'meeting' })
    if (b?.sells.length) options.push({ label: 'Order something', action: 'shop' })
    if (k.id === 'bench') options.push({ label: 'Nap here', action: 'nap' })
    options.push({ label: 'Stand up', action: 'stand' })
    setUi({ panel: { kind: 'sit', title: b?.name ?? k.name, options } })
  }

  sitAction(action: string): void {
    setUi({ panel: null })
    if (action === 'plan') setUi({ panel: { kind: 'plan' } })
    else if (action === 'meeting') setUi({ panel: { kind: 'meeting' } })
    else if (action === 'work') this.startWork()
    else if (action === 'shop') this.openShop()
    else if (action === 'nap') this.sleep('bench')
    else if (action === 'stand') this.standUp()
  }

  /** Building is a short coding mini-game, not a long progress bar. */
  startWork(): void {
    if (!this.company) return
    if (this.company.stage === 'dead') return toast(`${this.company.name} has shut down.`, 'bad')
    if (this.player.energy < 5) return toast('You’re exhausted. Sleep, or get a coffee.', 'bad')
    const b = this.buildingHere()
    if (b?.kind === 'coworking' && !this.player.memberships.desk_day && !this.player.memberships.desk_month) return toast('This is a members-only desk. Buy a day pass at the front desk.', 'bad')
    this.stopWork()
    const pr = this.company.product
    setUi({ minigame: { version: pr.version + 1, kind: Math.floor(Math.random() * 5), progress: pr.progress, needed: pr.needed } })
  }

  cancelMinigame(): void {
    setUi({ minigame: null })
  }

  /** The mini-game ended: send the score (0..1) and show a short timelapse of the work. */
  async submitMinigame(score: number): Promise<void> {
    setUi({ minigame: null })
    const s = Math.max(0, Math.min(1, score))
    const r = await net.act('work', { lapse: true, score: s })
    if (!r.ok) return report(r)
    const d = r.data as { progress: number; needed: number; version: number; days?: number; hours?: number }
    say(this.me, workLine(this.company), performance.now(), 2.5)
    toast(s >= 0.8 ? 'Clean round. Big progress.' : s >= 0.4 ? 'Round done. Some progress.' : 'Sloppy round. A little progress.', s >= 0.8 ? 'good' : 'info')
    setUi({ work: { active: true, ...d } })
    void this.timeLapse('work', d.hours || 6, s >= 0.8 ? 'Clean build round…' : 'Building…').then(() => {
      // Keep the progress bar up for a few seconds after the timelapse so the result is clear.
      setTimeout(() => {
        const w = getUi().work
        if (w && w.progress === d.progress && w.version === d.version) setUi({ work: null })
      }, 6000)
    })
  }

  stopWork(): void {
    if (this.workTimer) clearInterval(this.workTimer)
    this.workTimer = null
    this.lapseToken++
    this.me.typing = false
    if (getUi().timelapse?.kind === 'work') setUi({ timelapse: null })
    if (getUi().work) setUi({ work: null })
  }

  /** Six seconds of work, or three of sleep: the light moves and the hours fly by. */
  private async timeLapse(kind: 'work' | 'sleep', hours: number, note: string): Promise<void> {
    const ms = kind === 'work' ? 6000 : 3600
    const start = performance.now()
    const token = ++this.lapseToken
    if (kind === 'work') this.me.typing = true
    setUi({ timelapse: { kind, t: 0, hours, note } })
    await new Promise<void>((resolve) => {
      const step = () => {
        if (token !== this.lapseToken) return resolve()
        const t = Math.min(1, (performance.now() - start) / ms)
        setUi({ timelapse: { kind, t, hours, note } })
        if (t < 1) setTimeout(step, 100)
        else resolve()
      }
      step()
    })
    if (token !== this.lapseToken) return
    this.me.typing = false
    setUi({ timelapse: null })
  }

  private async sleep(where: string): Promise<void> {
    const pending = net.act('sleep', { where })
    await this.timeLapse('sleep', 7.5, where === 'bench' ? 'A short nap' : 'Sleeping')
    const r = await pending
    report(r)
    const hours = (r.data as { hours?: number } | undefined)?.hours ?? 0
    // A real night: someone says good morning as the light comes back.
    if (r.ok && hours >= 7) {
      const ids = this.partyIds()
      const id = ids[Math.floor(Math.random() * ids.length)]
      const a = id ? this.party.get(id)?.actor : undefined
      const text = id ? MORNING[id][Math.floor(Math.random() * MORNING[id].length)]!.replaceAll('{player}', this.me.name) : ''
      if (a && text) setTimeout(() => this.speak(a, text, performance.now(), 6), 900)
    }
  }

  private async eatHome(): Promise<void> {
    report(await net.act('eat_home'))
  }

  private async exercise(kind: string): Promise<void> {
    setUi({ fade: kind === 'cold_plunge' ? 'Two minutes in ice water…' : 'Working out…' })
    await new Promise((r) => setTimeout(r, 1500))
    const r = await net.act('exercise', { kind })
    setUi({ fade: null })
    report(r)
  }

  openShop(): void {
    const b = this.buildingHere()
    let items = b?.sells.slice() ?? []
    if (this.map.id === 'sfo') items = ['latte', 'drip', 'croissant', 'sandwich', 'energy_drink', 'snacks']
    if (b?.kind === 'furniture') {
      toast('Fjord delivers anywhere: open your phone → Home → Decorate inside your apartment or office.', 'info')
      items = ['ebike']
    }
    if (!items.length) {
      toast('Nothing for sale here.', 'info')
      return
    }
    setUi({ panel: { kind: 'shop', title: this.map.id === 'sfo' ? 'SFO Coffee' : b?.name ?? 'Shop', items } })
  }

  private stairs(dir: number): void {
    const b = this.buildingHere()
    if (!b) return
    const floor = Number(this.map.data?.floor ?? 0) + dir
    if (floor < 0) return
    if (floor >= Math.max(2, b.floors)) {
      toast('That’s the roof. The door is alarmed.', 'info')
      return
    }
    this.enter(`b:${b.id}:${floor}`)
  }

  goFloor(floor: number): void {
    const b = this.buildingHere()
    setUi({ panel: null })
    if (!b) return
    this.enter(`b:${b.id}:${floor}`)
  }

  openTransit(): void {
    const here = this.buildingHere()
    const caltrain = allStations().find((s) => s.building && s.building === here?.id)
    const line = caltrain ? 'caltrain' : String(this.map.data?.line ?? 'bart')
    const from = caltrain?.id ?? String(this.map.data?.station ?? (this.map.id === 'sfo' ? 'sfo' : 'caltrain'))
    setUi({ panel: { kind: 'transit', line: line === 'caltrain' ? 'caltrain' : 'bart', from } })
  }

  async travel(line: 'bart' | 'caltrain' | 'ferry', from: string, to: string): Promise<void> {
    const order = ['sfo', 'balboa', 'glenpark', '24th', '16th', 'civic', 'powell', 'montgomery', 'embarcadero']
    const stops = Math.abs(order.indexOf(from) - order.indexOf(to))
    const r = await net.act('fare', { mode: line, from, to, stops })
    if (!r.ok) return report(r)
    setUi({ panel: null, fade: line === 'bart' ? 'Riding BART… (the screech is normal)' : line === 'caltrain' ? 'Riding Caltrain down the Peninsula…' : 'Crossing the bay…' })
    await new Promise((res) => setTimeout(res, 2600))
    setUi({ fade: null })
    if (to === 'sfo') return this.enter('sfo')
    const st = allStations().find((s) => s.id === to)
    if (!st) return this.enter('sf')
    if (st.line === 'bart') this.enter(`station:${to}`)
    else if (st.building) this.enter(`b:${st.building}:0`)
    else this.enter(st.region, st.exit.x * TILE + 16, st.exit.y * TILE + 20)
    toast(`Arrived: ${st.name}. ${money(Number((r.data as { fare: number }).fare))}`, 'info')
  }

  private startRide(mode: 'scooter' | 'bike', o: Placed): void {
    if (!this.map.outdoor) return
    if (this.player.cash < 4) return toast('You can’t afford a ride.', 'bad')
    this.ride = { mode, since: performance.now(), own: false }
    this.me.ride = mode
    if (mode === 'scooter') {
      // The scooter leaves its spot with you.
      this.map.objects = this.map.objects.filter((x) => x !== o)
      this.renderer.setMap(this.map, drawablesFor(this.map))
      for (const [k, v] of this.objAt) if (v === o) this.objAt.delete(k)
    }
    setUi({ ride: mode })
    toast(mode === 'scooter' ? 'Lemon unlocked. Zoom. Press E to park.' : 'Bike unlocked. Press E to dock it.', 'good')
  }

  endRide(): void {
    const r = this.ride
    if (!r) return
    this.ride = null
    this.me.ride = null
    setUi({ ride: null })
    if (r.own) return
    const minutes = ((performance.now() - r.since) / 1000) * (60 / 15) // game minutes
    void net.act('fare', { mode: r.mode, minutes }).then((res) => res.ok && toast(`Ride ended: ${res.msg}`, 'info'))
  }

  private toggleOwnVehicle(): void {
    if (!this.map.outdoor) return
    if (this.ride) return this.endRide()
    const v = this.player.vehicle
    if (!v) return toast('You don’t own a vehicle. Lemon scooters are everywhere, or buy one.', 'info')
    const car = v !== 'ebike'
    this.ride = { mode: car ? 'car' : 'ebike', since: performance.now(), own: true }
    this.me.ride = car ? 'car' : 'bike'
    this.me.data = { ...(this.me.data ?? {}), car: v === 'cyberbruck' ? 'cyberbruck' : v === 'tezla' ? 'tezla' : 'car' }
    setUi({ ride: this.ride.mode })
  }

  /** A Waymore picks you up and drives you to (tx, ty) along the streets. */
  async waymore(tx: number, ty: number, label: string): Promise<void> {
    setUi({ phone: null, panel: null })
    if (this.drive) {
      toast('You’re already in a Waymore.', 'info')
      return
    }
    if (!this.map.outdoor) {
      toast('Step outside first: Waymores pick up at the curb.', 'info')
      return
    }
    const [sx, sy] = tileOf(this.me)
    const path = roadPath(this.map, this.regionHere()!, sx, sy, tx, ty)
    if (!path) return toast('No route there.', 'bad')
    const r = await net.act('fare', { mode: 'waymore', tiles: path.length })
    if (!r.ok) return report(r)
    toast(`Your Waymore is here. ${money(Number((r.data as { fare: number }).fare))} to ${label}.`, 'good')
    this.me.ride = 'waymore'
    this.me.ghost = true
    this.drive = {
      path,
      i: 0,
      then: () => {
        this.me.ride = null
        this.me.ghost = false
        setUi({ ride: null })
        toast(`Arrived at ${label}. Rate your ride: ★★★★★`, 'info')
      },
    }
    setUi({ ride: 'waymore' })
  }

  private stepDrive(dt: number): void {
    const d = this.drive!
    let step = 26 * TILE * dt
    while (step > 0 && d.i < d.path.length) {
      const [tx, ty] = d.path[d.i]!
      const gx = tx * TILE + 16
      const gy = ty * TILE + 20
      const dx = gx - this.me.x
      const dy = gy - this.me.y
      const dist = Math.hypot(dx, dy)
      if (dist <= step) {
        this.me.x = gx
        this.me.y = gy
        step -= dist
        d.i++
      } else {
        this.me.x += (dx / dist) * step
        this.me.y += (dy / dist) * step
        this.me.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
        step = 0
      }
    }
    this.me.moving = true
    if (d.i >= d.path.length) {
      this.drive = null
      this.me.moving = false
      this.lastDoor = this.tileIndex(this.me)
      d.then()
    }
  }

  private async knock(door: Door): Promise<void> {
    const b = door.data?.building ? buildingById(String(door.data.building)) : undefined
    const [tx, ty] = [door.x, door.y + 1]
    const key = `c|${this.bias.owner}|${worldTime(this.gameNow()).day}|${Math.floor(tx / 16)}|${Math.floor(ty / 16)}|h${b?.id ?? tx}`
    const h = hash01(hashStr(key))
    const hour = worldTime(this.gameNow()).hour
    if (hour < 7 || hour > 22 || h < 0.25) {
      say(this.me, h < 0.12 ? '*knock knock* … nobody home.' : '*knock knock* … a dog barks. Nobody comes.', performance.now(), 3)
      return
    }
    const spawn: NpcSpawn = { key, x: tx, y: ty, dir: 0, still: true, role: 'resident' }
    this.spawnNpc(spawn)
    const a = this.npcs.get(key)!
    a.y = (door.y + 1) * TILE + 2
    a.dir = 0
    this.me.dir = 3
    say(a, 'Yes? Can I help you?', performance.now(), 3)
    this.openDialog(a, `Standing at the front door of their home in ${b?.district ?? 'the city'}. The player knocked; you answered.`)
  }

  /** Knocking on an apartment someone lives in: they open the door into the hallway. */
  private async knockUnit(door: Door, who: string): Promise<void> {
    const key = `${this.map.id}#k${door.x}`
    const h = hash01(hashStr(`${key}|${worldTime(this.gameNow()).day}`))
    if (h < 0.3) {
      say(this.me, `*knock knock* … nobody's home at the ${who.replace(' household', 's')}.`, performance.now(), 3)
      return
    }
    const spawn: NpcSpawn = { key, x: door.x, y: door.y + 1, dir: 0, still: true, role: 'resident' }
    this.map.npcs = [...(this.map.npcs ?? []).filter((n) => n.key !== key), spawn]
    this.spawnNpc(spawn)
    const a = this.npcs.get(key)!
    this.me.dir = 3
    say(a, 'Hi? Can I help you?', performance.now(), 3)
    this.openDialog(a, `Standing in the doorway of your apartment; a stranger from the hallway knocked.`)
  }

  private wave(a: Actor): void {
    net.send({ t: 'chat', ch: 'local', text: `👋 Hey ${a.name}!` })
    say(this.me, `Hey ${a.name}!`, performance.now(), 3)
  }

  openDialog(a: Actor, situationOverride?: string): void {
    const d = a.data as unknown as NpcData
    d.talking = true
    // The scout by the departure board is a story beat: meeting her counts.
    if (a.id === 'n|rhea' && !this.player.story.flags.met_rhea) void net.act('chapter', { flag: 'met_rhea' })
    a.path = undefined
    a.moving = false
    // Face each other.
    const dx = this.me.x - a.x
    const dy = this.me.y - a.y
    if (d.spawn.activity !== 'sit' || this.map.outdoor) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
    const prof = this.profileOf(d.spawn)
    audio.play('dialogOpen')
    const partner = d.spawn.partner ? this.npcs.get(d.spawn.partner) : undefined
    const b = this.buildingHere()
    const place = this.map.outdoor ? `${this.regionHere()?.districtAt(this.me.x / TILE, this.me.y / TILE)?.name ?? this.map.name} (outdoors)` : `${this.map.area ?? this.map.name}${b ? `, ${b.district}` : ''}`
    const t = worldTime(this.gameNow())
    const act = d.spawn.activity
    const situation =
      situationOverride ??
      `${t.label}. ${partner ? 'You are in the middle of a conversation.' : act === 'jog' ? 'You are out for a run.' : act === 'dog' ? 'You are walking your dog.' : act === 'phone' ? 'You were looking at your phone.' : act === 'sit' ? 'You are sitting down.' : d.spawn.role === 'barista' || d.spawn.role === 'clerk' || d.spawn.role === 'bartender' ? 'You are working behind the counter.' : 'You are going about your day.'}${this.map.data?.event ? ` There's an event here: ${this.map.data.event}.` : ''}`
    const known = this.player.contacts.some((c) => c.key === a.id)
    const co = this.company
    const choices = [
      known ? 'Good to see you again!' : 'Hi! Who are you?',
      ...(partner ? ['Sorry to interrupt — what are you two talking about?'] : []),
      co ? `Can I tell you about ${co.name}?` : 'I just moved here to start a company.',
      'Do you invest in startups?',
      co ? `Want to join ${co.name}?` : 'Any advice for a new founder?',
    ].slice(0, 4)
    const first = partner ? '(They stop talking and look at you.)' : known ? `${prof.name.split(' ')[0]} recognizes you.` : '(They look up.)'
    const opener = { who: 'npc' as const, name: prof.name, color: '#f0d9a0', text: first }
    if (!getUi().ai) {
      setUi({ dialog: { key: a.id, partner: partner?.id, npc: prof, place, situation, turns: [opener], choices, busy: false, known } })
      return
    }
    // With a model connected, they speak first, in character, about where you are and who you are.
    setUi({ dialog: { key: a.id, partner: partner?.id, npc: prof, place, situation, turns: [opener], choices: [], busy: true, known } })
    void net.act('talk', { npc: a.id, partner: partner?.id, open: true, place, situation }).then((r) => {
      const cur = getUi().dialog
      if (!cur || cur.key !== a.id || cur.turns.length > 1) return
      const res = r.data as { reply?: string; choices?: string[]; mood?: string; interest?: number; trust?: number } | undefined
      if (!r.ok || !res?.reply) {
        setUi({ dialog: { ...cur, busy: false, choices } })
        return
      }
      this.speak(a, res.reply, performance.now(), 5)
      setUi({ dialog: { ...cur, busy: false, turns: [{ who: 'npc', name: prof.name, color: '#f0d9a0', text: res.reply }], choices: res.choices?.length ? res.choices : choices, mood: res.mood, interest: res.interest, trust: res.trust } })
    })
  }

  /** 1 and 2: talk to exactly that friend, from a step or two away, never across maps. */
  private talkToFriend(id?: FounderId): void {
    if (!id) return
    const p = this.party.get(id)
    if (!p) return
    const d = Math.hypot(p.actor.x - this.me.x, p.actor.y - this.me.y)
    if (d > 4 * TILE) {
      toast(`${p.actor.name} is too far away. Walk closer, then press ${id === this.partyIds()[0] ? '1' : '2'}.`, 'info')
      return
    }
    this.openPartyDialog(id)
  }

  /** Talking to one of the three you walk with: it never needs the server for the words. */
  openPartyDialog(id: FounderId): void {
    const prof = founderMeta(id)
    const npcProf = founderProfile(id)
    const voice = FOUNDER_LINES[id]
    const p = this.party.get(id)
    if (!prof || !voice || !npcProf) return
    if (p) {
      const a = p.actor
      a.moving = false
      a.path = undefined
      p.path = null
      const dx = this.me.x - a.x
      const dy = this.me.y - a.y
      a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
    }
    audio.play('dialogOpen')
    const where = this.map.area ?? this.map.name
    const known = !!this.player.story.flags[`met_${id}`]
    const other = [...this.party.entries()].find(([k]) => k !== id)
    const otherId = other?.[0] as FounderId | undefined
    const turns: DialogTurn[] = []
    turns.push(this.partyTurn(id, known ? this.freshPartyLine(id, 'spoken', otherId) : voice.hello))
    // A friend brings up an earlier choice, in their own voice: the story remembers it, so they do too.
    const chosen = DECISIONS.filter((d) => this.player.story.flags[`choice_${d.id}`])
    const lastChoice = chosen[chosen.length - 1]
    if (lastChoice) {
      const line = String(lastChoice.options.find((o) => o.key === this.player.story.flags[`choice_${lastChoice.id}`])?.label ?? '')
      if (line) turns.push(this.partyTurn(id, `${this.me.name}, about “${line}” — ${voice.other[0]}`))
    }
    const remembered = this.answers.get(id)
    if (remembered && Date.now() - remembered.at < 5 * 60_000 && remembered.text.trim()) {
      const said = remembered.text.trim().slice(0, 70)
      turns.push(this.partyTurn(id, `${this.me.name}, before you said “${said}”. I did not forget.`))
    }
    // A friend who only answers is not a friend: they ask something too.
    turns.push(this.partyTurn(id, this.freshPartyLine(id, 'ask', otherId)))
    this.lastPlayerSaid = ''
    // The other friend answers too: it should read like three people, not a voice from nowhere.
    if (other && otherId) {
      const aside = this.freshPartyLine(otherId, 'reply', id)
      turns.push(this.partyTurn(otherId, aside))
      this.speak(other[1].actor, aside, performance.now(), 4)
    }
    setUi({
      dialog: {
        key: `party|${id}`,
        npc: npcProf,
        place: where,
        situation: `${prof.name} and the others are walking with ${this.me.name}, holding bags and no plan.`,
        turns,
        choices: PARTY_CHOICES[id],
        busy: false,
        known: true,
        askedBy: id,
        mood: 'warm',
      },
    })
    if (!known) void net.act('chapter', { flag: `met_${id}` })
  }

  closeDialog(): void {
    const d = getUi().dialog
    if (d) {
      const a = this.npcs.get(d.key)
      if (a) (a.data as unknown as NpcData).talking = false
      audio.play('dialogClose')
    }
    setUi({ dialog: null })
  }

  async say(text: string): Promise<void> {
    const d = getUi().dialog
    if (!d || d.busy || !text.trim()) return
    if (d.key.startsWith('party|')) {
      // One of your friends: the answer comes from their own lines, at once.
      const id = d.key.slice(6) as FounderId
      const prof = founderMeta(id)
      const a = this.party.get(id)?.actor
      this.lastPlayerSaid = text
      // If they asked a question, the answer is remembered for the next few minutes.
      const answering = d.askedBy === id
      if (answering) this.answers.set(id, { text, at: Date.now() })
      const other = [...this.party.entries()].find(([k]) => k !== id)
      const otherId = other?.[0] as FounderId | undefined
      const reply = this.freshPartyLine(id, 'reply', otherId)
      const answer: DialogTurn[] = [
        { who: 'player', name: this.me.name, color: founderColor(this.player.founder), text },
        { who: 'npc', name: prof?.name ?? id, color: founderColor(id), text: reply },
      ]
      // The other friend adds a fresh line, so all three are in the conversation.
      if (other && otherId) {
        const aside = this.freshPartyLine(otherId, 'reply', id)
        if (aside !== reply) answer.push(this.partyTurn(otherId, aside))
        this.speak(other[1].actor, aside, performance.now(), 4)
      }
      setUi({ dialog: { ...d, askedBy: answering ? undefined : d.askedBy, turns: [...d.turns, ...answer], choices: d.choices } })
      say(this.me, text, performance.now(), 3)
      if (a) this.speak(a, reply, performance.now(), 5)
      return
    }
    const mine = { who: 'player' as const, name: this.me.name, color: founderColor(this.player.founder), text }
    setUi({ dialog: { ...d, busy: true, turns: [...d.turns, mine], choices: [] } })
    say(this.me, text, performance.now(), 3)
    const r = await net.act('talk', { npc: d.key, partner: d.partner, text, place: d.place, situation: d.situation })
    const cur = getUi().dialog
    if (!cur || cur.key !== d.key) return
    if (!r.ok) {
      setUi({ dialog: { ...cur, busy: false, turns: [...cur.turns, { who: 'system', text: r.msg ?? 'They didn’t hear you.' }], choices: d.choices } })
      return
    }
    const res = r.data as { reply: string; choices: string[]; mood: string; interest: number; trust: number; note?: string; deal?: { kind: string }; kicked?: boolean; liedAbout?: string | null }
    const a = this.npcs.get(d.key)
    if (a) this.speak(a, res.reply, performance.now(), 5)
    const turns: DialogTurn[] = [...cur.turns, { who: 'npc' as const, name: d.npc.name, color: '#f0d9a0', text: res.reply }]
    if (res.note) turns.push({ who: 'system', text: res.note })
    if (res.deal) turns.push({ who: 'system', text: dealLine(res.deal.kind) })
    setUi({ dialog: { ...cur, busy: false, turns, choices: res.choices?.length ? res.choices : ['Tell me more.', 'Thanks, see you around!'], mood: res.mood, interest: res.interest, trust: res.trust, known: true } })
    if (res.kicked) {
      this.closeDialog()
      const b = this.buildingHere()
      if (b?.door) this.enter('sf', b.door.x * TILE + 16, (b.door.y + 1) * TILE + 20)
    }
  }

  // ---------------------------------------------------------------- HUD and network

  private refreshHud(): void {
    const t = worldTime(this.gameNow())
    const area = this.map.outdoor ? this.regionHere()?.districtAt(this.me.x / TILE, this.me.y / TILE)?.name ?? this.map.name : this.map.area ?? this.map.name
    const it = uiBusy() || this.drive ? null : this.sitting ? 'Sitting — E for options, move to stand' : this.currentInteraction()?.label ?? null
    const party = this.partyIds().map((id, i) => ({ n: i + 1, name: founderMeta(id)?.name ?? id }))
    // The music follows the clock: the night track after dark, the day track in daylight.
    audio.setWorld(this.map.outdoor, t.hour)
    const tg = this.computeTarget()
    this.target = tg
    this.arrivalHint(tg)
    setUi({ clock: t.label, area, prompt: it, party, minimap: this.computeMinimap(tg) })
  }

  /** Tell the player what to do once, when they reach the current mission target. */
  private arrivalHint(tg: { x: number; y: number; label: string; at?: string } | null): void {
    if (!tg || this.drive || uiBusy()) return
    const { step } = currentStep(this.player, this.company)
    const line = tg.at ?? step.at
    const d = Math.hypot(tg.x - this.me.x, tg.y - this.me.y)
    const key = `${step.id}|${Math.round(tg.x)}|${Math.round(tg.y)}`
    if (d <= 2.2 * TILE && this.arrivedKey !== key) {
      this.arrivedKey = key
      if (line) toast(line, 'info')
    } else if (d > 3.5 * TILE && this.arrivedKey === key) {
      this.arrivedKey = ''
    }
  }

  /** The player's tile and facing, the one current mission target, and the places marked on the map. */
  private computeMinimap(tg: { x: number; y: number; label: string; at?: string } | null): UiStateMinimap {
    const [ptx, pty] = tileOf(this.me)
    const target = tg ? { x: tg.x, y: tg.y, label: tg.label, meters: distanceMeters(tg.x - this.me.x, tg.y - this.me.y), dir: compassDir(tg.x - this.me.x, tg.y - this.me.y) } : null
    const city = this.regionHere()
    const homeId = this.player.home ? this.player.home.split(':')[1]! : null
    const pois = city ? cityPois(city, { homeBuilding: homeId }) : []
    return { px: ptx, py: pty, dir: this.me.dir, target, area: this.map.area ?? this.map.name, pois, region: city?.id ?? this.map.id }
  }

  private sendPos(force: boolean): void {
    const now = performance.now()
    const me = this.me
    const key = `${this.map.id}|${Math.round(me.x)}|${Math.round(me.y)}|${me.dir}|${me.pose}|${me.ride}|${me.moving}`
    if (!force && (now - this.lastSent < 100 || (key === this.lastSentKey && now - this.lastSent < 2000))) return
    this.lastSent = now
    this.lastSentKey = key
    net.send({ t: 'pos', map: this.map.id, x: me.x, y: me.y, dir: me.dir, pose: me.pose, ride: me.ride, moving: me.moving })
  }

  /** Where the arrow points: the current mission target, at a fixed reachable place. */
  private computeTarget(): { x: number; y: number; label: string; at?: string } | null {
    const { step } = currentStep(this.player, this.company)
    const tgt = step.target?.(this.player, this.company)
    if (!tgt) return null
    const city = this.regionHere() ?? buildCity()
    const homeB = this.player.home ? buildingById(this.player.home.split(':')[1]!) : undefined
    const anchor = homeB?.door && homeB.map === city.id ? { x: homeB.door.x, y: homeB.door.y } : { x: city.spawn.x, y: city.spawn.y }
    return resolveMissionTarget({
      target: tgt,
      map: this.map,
      city,
      me: { x: this.me.x, y: this.me.y },
      anchor,
      party: [...this.party.entries()].map(([id, p]) => ({ name: p.actor.name, x: p.actor.x, y: p.actor.y, met: !!this.player.story.flags[`met_${id}`] })),
    })
  }

  /** The player's position in the city, even indoors. */
  worldPos(): { x: number; y: number } {
    if (this.map.outdoor) return { x: this.me.x / TILE, y: this.me.y / TILE }
    return { x: this.map.world?.x ?? 268, y: this.map.world?.y ?? 168 }
  }

  private draw(now: number): void {
    const t = worldTime(this.gameNow())
    const outdoor = this.map.outdoor
    const dark = outdoor ? darkness(t.hour) : (1 - (this.map.light ?? 1)) * 0.9
    const dusk = t.hour > 16.5 && t.hour < 20 ? 1 - Math.abs(t.hour - 18.5) / 2 : t.hour > 5 && t.hour < 8 ? 1 - Math.abs(t.hour - 6.5) / 1.5 : 0
    const fog = outdoor ? fogLevel(t.day, t.hour, this.me.x / TILE) : 0
    const actors = [...this.traffic.cars, ...this.npcs.values(), ...[...this.party.values()].map((p) => p.actor), ...this.peers.values(), this.me]
    this.me.data = { ...(this.me.data ?? {}), lamp: dark > 0.5 }
    this.renderer.draw(actors, now, { dark, tint: dusk > 0 ? '#ff9a50' : undefined, tintAlpha: dusk * 0.35, fog, time: now / 1000 }, this.me)
    if (outdoor) this.drawHqs()
    this.drawTarget(now)
  }

  private updateTraffic(dt: number, now: number): void {
    const region = this.map.outdoor ? this.regionHere() : undefined
    const r = this.renderer
    this.traffic.update(dt, now, region && { id: region.id, segments: () => region.ground.segments() }, this.me, { x: r.cam.x, y: r.cam.y, w: r.viewW, h: r.viewH })
  }

  /** The leaderboard's top companies, written over the buildings their offices are in. */
  private drawHqs(): void {
    const board = getUi().board.slice(0, 10)
    if (!board.length) return
    const c = this.renderer.canvas
    const ctx = c.getContext('2d')!
    const dpr = c.width / c.clientWidth
    ctx.save()
    ctx.font = `600 ${Math.round(12 * dpr)}px "Pixelify Sans", monospace`
    ctx.textAlign = 'center'
    board.forEach((row, i) => {
      if (!row.office) return
      const b = buildingById(row.office.split(':')[1]!)
      if (!b || b.map !== this.map.id) return
      const [sx, sy] = this.renderer.mapToScreen((b.x + b.w / 2) * TILE, b.y * TILE)
      const x = sx * dpr
      const y = sy * dpr
      if (x < -200 || y < -40 || x > c.width + 200 || y > c.height + 40) return
      const label = `#${i + 1} ${row.name}`
      const w = ctx.measureText(label).width + 14 * dpr
      ctx.fillStyle = '#1c1a2b'
      ctx.fillRect(x - w / 2 - 2 * dpr, y - 20 * dpr, w + 4 * dpr, 20 * dpr)
      ctx.fillStyle = i === 0 ? '#ffd34a' : '#c49a3a'
      ctx.fillRect(x - w / 2, y - 18 * dpr, w, 16 * dpr)
      ctx.fillStyle = '#1c1a2b'
      ctx.fillText(label, x, y - 6 * dpr)
    })
    ctx.restore()
  }

  private drawTarget(now: number): void {
    const tg = this.target
    if (!tg) return
    const c = this.renderer.canvas
    const ctx = c.getContext('2d')!
    const dpr = c.width / c.clientWidth
    const [sx, sy] = this.renderer.mapToScreen(tg.x, tg.y)
    const x = sx * dpr
    const y = sy * dpr
    const pad = 40 * dpr
    const onScreen = x > pad && y > pad && x < c.width - pad && y < c.height - pad
    const dist = distanceMeters(tg.x - this.me.x, tg.y - this.me.y)
    const dir = compassDir(tg.x - this.me.x, tg.y - this.me.y)
    const label = tg.label.length > 26 ? `${tg.label.slice(0, 25)}…` : tg.label
    const font = `600 ${Math.round(11 * dpr)}px "Pixelify Sans", monospace`
    ctx.save()
    if (onScreen) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 260)
      const bob = Math.sin(now / 200) * 5 * dpr
      // A soft beam from the ground up, so the waypoint reads as "here".
      const beamH = 86 * dpr
      const g = ctx.createLinearGradient(x, y - beamH, x, y)
      g.addColorStop(0, 'rgba(255, 211, 74, 0)')
      g.addColorStop(0.65, `rgba(255, 211, 74, ${0.24 + pulse * 0.12})`)
      g.addColorStop(1, `rgba(255, 211, 74, ${0.5 + pulse * 0.15})`)
      ctx.fillStyle = g
      ctx.fillRect(x - 9 * dpr, y - beamH, 18 * dpr, beamH)
      // A pulsing ring on the ground under it.
      ctx.strokeStyle = `rgba(255, 211, 74, ${0.55 + pulse * 0.35})`
      ctx.lineWidth = 2.5 * dpr
      ctx.beginPath()
      ctx.ellipse(x, y, (20 + pulse * 7) * dpr, (9 + pulse * 3) * dpr, 0, 0, Math.PI * 2)
      ctx.stroke()
      // The bobbing arrow above the beam.
      ctx.fillStyle = '#ffd34a'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 2 * dpr
      ctx.beginPath()
      ctx.moveTo(x, y - 30 * dpr + bob)
      ctx.lineTo(x - 10 * dpr, y - 48 * dpr + bob)
      ctx.lineTo(x + 10 * dpr, y - 48 * dpr + bob)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      // Name and distance in metres.
      const text = `${label} · ${dist} m`
      ctx.font = font
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 3 * dpr
      ctx.strokeText(text, x, y - 56 * dpr + bob)
      ctx.fillText(text, x, y - 56 * dpr + bob)
    } else {
      // Off the screen: a rim arrow plus the name and the distance.
      const cx = c.width / 2
      const cy = c.height / 2
      const ang = Math.atan2(y - cy, x - cx)
      const r = Math.min(c.width, c.height) / 2 - pad
      const ex = cx + Math.cos(ang) * r
      const ey = cy + Math.sin(ang) * r
      ctx.translate(ex, ey)
      ctx.rotate(ang)
      ctx.fillStyle = '#ffd34a'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 2 * dpr
      ctx.beginPath()
      ctx.moveTo(16 * dpr, 0)
      ctx.lineTo(-8 * dpr, -11 * dpr)
      ctx.lineTo(-8 * dpr, 11 * dpr)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.rotate(-ang)
      ctx.font = font
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 3 * dpr
      const text = `${label} · ${dist} m${dir === 'here' ? '' : ` ${dir}`}`
      ctx.strokeText(text, 0, -18 * dpr)
      ctx.fillText(text, 0, -18 * dpr)
    }
    ctx.restore()
  }
}

/** Breadth-first search along streets and sidewalks (cars stay on the road). */
function roadPath(map: GameMap, city: City, sx: number, sy: number, tx: number, ty: number): [number, number][] | null {
  const { w, h } = map
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && map.cells[y * w + x] === Cell.Open
  // Start and end on the nearest road tiles.
  const near = (x: number, y: number): [number, number] | null => {
    for (let r = 0; r < 12; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const m = city.ground.tileMat(x + dx, y + dy)
          if ((m === 'road' || m === 'walk') && ok(x + dx, y + dy)) return [x + dx, y + dy]
        }
    return null
  }
  const a = near(sx, sy)
  const b = near(tx, ty)
  if (!a || !b) return null
  const prev = new Int32Array(w * h).fill(-1)
  const q = new Int32Array(w * h)
  let head = 0
  let tail = 0
  const start = a[1] * w + a[0]
  const goal = b[1] * w + b[0]
  prev[start] = start
  q[tail++] = start
  while (head < tail) {
    const cur = q[head++]!
    if (cur === goal) break
    const cx = cur % w
    const cy = (cur / w) | 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const ni = ny * w + nx
      if (prev[ni] !== -1) continue
      const m = city.ground.tileMat(nx, ny)
      if (m !== 'road' && m !== 'walk') continue
      prev[ni] = cur
      q[tail++] = ni
    }
  }
  if (prev[goal] === -1) return null
  const out: [number, number][] = []
  for (let k = goal; k !== start; k = prev[k]!) out.push([k % w, (k / w) | 0])
  out.reverse()
  // Smooth: keep corners only.
  return out.filter((_, i) => i === out.length - 1 || i % 2 === 0)
}


export function money(n: number): string {
  const a = Math.abs(n)
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `$${(a / 1e3).toFixed(1)}K` : `$${a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 })}`
  return n < 0 ? `-${s}` : s
}

export function report(r: { ok: boolean; msg?: string }): void {
  if (r.msg) toast(r.msg, r.ok ? 'good' : 'bad')
}

/** The player's look with what they're wearing on top. */
export function wornLook(p: Player): Player['look'] {
  const look = { ...p.look, extras: [...(p.look.extras ?? [])] }
  for (const id of p.wearing) {
    const patch = itemDef(id)?.wear?.patch
    if (!patch) continue
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'extras') look.extras = [...new Set([...(look.extras ?? []), ...(v as string[])])] as typeof look.extras
      else (look as Record<string, unknown>)[k] = v
    }
  }
  return look
}

function fmtHour(h: number): string {
  const hh = h % 24
  return `${hh % 12 === 0 ? 12 : hh % 12}${hh < 12 ? 'am' : 'pm'}`
}

function dealLine(kind: string): string {
  return kind === 'invest' ? '💰 Investment offer! Check your phone (Offers) to accept.' : kind === 'buy' ? '🤝 They want to buy! Check your phone (Offers).' : kind === 'hire' ? '🧑‍💻 They want to join! Check your phone (Offers).' : 'New offer in your phone.'
}

function workLine(c: Company | null): string {
  const lines = ['*typing furiously*', 'git push --force', 'Fixing one bug, making two.', 'Just one more feature…', 'Shipping it.', 'Why does this work?', 'Refactoring.', `Building ${c?.name ?? 'the thing'}…`]
  return lines[Math.floor(Math.random() * lines.length)]!
}

function lookLine(kind: string): string {
  const lines: Record<string, string> = {
    telescope: 'Through the fog: the bridge, Alcatraz, a Waymore stuck on Lombard.',
    tv_stand: 'A founder podcast is on. They are discussing founder podcasts.',
    monitor_wall: 'A dashboard. Every line goes up and to the right. Suspicious.',
    aquarium: 'The fish seem calm. You envy them.',
    expo_booth: '"AI-native, cloud-first, agentic." The booth person stares into the distance.',
  }
  return lines[kind] ?? 'You take a good look.'
}

/** The colour a founder speaks in: their own, lifted when it is too dark to read. */
function founderColor(id?: string): string {
  const c = FOUNDER_META.find((f) => f.id === id)?.color
  if (!c) return '#ffe9a8'
  const r = parseInt(c.slice(1, 3), 16)
  const g = parseInt(c.slice(3, 5), 16)
  const b = parseInt(c.slice(5, 7), 16)
  if ((0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.4) return c
  const lift = (v: number) => Math.round(v + (255 - v) * 0.5).toString(16).padStart(2, '0')
  return `#${lift(r)}${lift(g)}${lift(b)}`
}

/** Said once, right after a real night's sleep. */
const MORNING: Record<FounderId, string[]> = {
  sumedh: ['{player}, morning. I dreamt in code and the code won.', 'Bhai, the sun is up and so am I. Suspicious.', 'I slept eight hours. I do not know this person.'],
  yedhu: ['{player}, morning. I logged the night: seven hours, two dreams, one bug.', 'The clock moved. I checked twice. Good morning.', 'Coffee first, then the metric we agreed on.'],
  atharv: ['{player}, morning. Today is a good day to close something.', 'I slept well. That is the first win of the day.', 'Look at that light. That is investor light.'],
}

/** Something a stranger says out loud: the model's lines for this moment when there are any. */
function overheard(id: string, now: number): string {
  const lines = getUi().chatter
  const h = hash01(hashStr(id), now | 0)
  if (lines.length && h < 0.85) return lines[Math.floor(hash01(hashStr(id), (now | 0) + 1) * lines.length)]!
  return ambientLine(id, now | 0)
}
