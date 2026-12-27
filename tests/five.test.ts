// The five new changes, checked without a browser: the round pixel-art minimap and its target
// markers, the boss sprites and their lines (including The Bank), the music plan and credit,
// and the server's small jobs and quick loan.
import { describe, expect, test } from 'bun:test'
import { MAT, VectorGround } from '../src/engine/ground'
import { TILE, type GameMap } from '../src/engine/types'
import { GAME_HOUR_MS } from '../src/shared/clock'
import type { ServerMsg } from '../src/shared/protocol'
import { musicCredit, musicFor, TRACKS } from '../src/client/music'
import { BOSS_ART, paintBoss } from '../src/worlds/sf/art/bosses'
import { GIGS, LOW_CASH_HINT, QUICK_LOAN } from '../src/worlds/sf/gigs'
import { buildMinimapPixels, compassDir, distanceMeters, minimapOverlay, MINIMAP_RADIUS, MINIMAP_TILE_PX } from '../src/worlds/sf/minimap'
import type { Building } from '../src/worlds/sf/city'
import { CHAPTERS } from '../src/worlds/sf/story'
import { BOSSES, bossById, newStats } from '../src/worlds/sf/storymode'
import { Store } from '../server/db'
import { World, type Session } from '../server/world'

// ---------------------------------------------------------------- minimap

const W = 40
const H = 40
const R = 10
const P = 4
const SIZE = (R * 2 + 1) * P

function fixture() {
  // Land on rows 0..17 (grass up to row 12), water below; a road along row 8.
  const ground = new VectorGround({
    w: W,
    h: H,
    land: [[0, 0, W, 0, W, 17, 0, 17]],
    areas: [{ pts: [0, 0, W, 0, W, 12, 0, 12], mat: MAT.grass }],
    roads: [{ pts: [5, 8, 35, 8], w: 2, walk: 1, style: 'street' }],
    base: MAT.grass,
    seed: 3,
  })
  const owner = new Int32Array(W * H)
  for (let y = 4; y <= 6; y++) for (let x = 15; x <= 17; x++) owner[y * W + x] = 1
  const buildings = [{ id: 'b1', x: 15, y: 4, w: 3, h: 3 }] as unknown as Building[]
  const map = {
    id: 'sf',
    name: 'Test City',
    w: W,
    h: H,
    outdoor: true,
    cells: new Uint8Array(W * H),
    doors: [],
    objects: [{ kind: 'tree_blossom', x: 22, y: 14, variant: 0 }],
  } as unknown as GameMap
  return { ground, owner, buildings, map }
}

const ptx = 20
const pty = 15
const ox = ptx - R
const oy = pty - R

function rgbAt(px: Uint8ClampedArray, artX: number, artY: number): [number, number, number] {
  const j = (artY * SIZE + artX) * 4
  return [px[j]!, px[j + 1]!, px[j + 2]!]
}

/** Art pixel at the centre of a map tile inside the slice. */
function tilePixel(px: Uint8ClampedArray, tx: number, ty: number, dx = P / 2, dy = P / 2): [number, number, number] {
  return rgbAt(px, (tx - ox) * P + dx, (ty - oy) * P + dy)
}

describe('the pixel-art minimap', () => {
  const { ground, owner, buildings, map } = fixture()
  const px = buildMinimapPixels({ map, ground, owner, buildings, ptx, pty, radius: R, tilePx: P })

  test('it is a full RGBA slice around the player, with real ground, road, water and roofs', () => {
    expect(px.length).toBe(SIZE * SIZE * 4)
    expect(px[3]).toBe(255)
    // Grass: green above red and blue.
    const [gr, gg, gb] = tilePixel(px, 12, 10)
    expect(gg).toBeGreaterThan(gr)
    expect(gg).toBeGreaterThan(gb)
    // Water: blue above green and red.
    const [wr, wg, wb] = tilePixel(px, 11, 23)
    expect(wb).toBeGreaterThan(wg)
    expect(wb).toBeGreaterThan(wr)
    // Road: warm beige.
    const [rr, rg, rb] = tilePixel(px, 20, 8, 1, 3)
    expect(rr).toBeGreaterThan(180)
    expect(rg).toBeGreaterThan(150)
    expect(rr).toBeGreaterThan(rb)
    // Building roof: a warm roof colour with a darker edge, not grass or water.
    const [br, bg, bb] = tilePixel(px, 16, 5)
    expect(br).toBeGreaterThan(140)
    expect(br).toBeGreaterThan(bg * 1.4)
    expect(br).toBeGreaterThan(bb * 1.4)
  })

  test('it has purple trees and rock colours in the palette slice', () => {
    const purple = tilePixel(px, 22, 14) // a tree_blossom object sits here
    expect(purple[2]).toBeGreaterThan(purple[1] + 40) // blue well above green
    expect(purple[0]).toBeGreaterThan(purple[1])
    // Somewhere in the canopy there is a purple pixel (looser than the exact centre).
    let found = false
    for (let y = (14 - oy) * P - 6; y <= (14 - oy) * P + 6 && !found; y++)
      for (let x = (22 - ox) * P - 6; x <= (22 - ox) * P + 6; x++) {
        const [r, g, b] = rgbAt(px, x, y)
        if (b > 150 && r > 100 && g < 130 && b > g + 50) found = true
      }
    expect(found).toBe(true)
  })
})

describe('the minimap target overlay', () => {
  const size = (MINIMAP_RADIUS * 2 + 1) * MINIMAP_TILE_PX
  const c = size / 2

  test('the player sits in the centre and the target is on the map when it is near', () => {
    const ov = minimapOverlay({ ptx: 20, pty: 15, dir: 2, target: { x: 22 * TILE + 16, y: 15 * TILE + 16 } })
    expect(ov.size).toBe(size)
    expect(ov.player).toEqual({ x: c, y: c, dir: 2 })
    expect(ov.target).not.toBeNull()
    expect(ov.target!.onMap).toBe(true)
    expect(ov.target!.x).toBeGreaterThan(c)
    expect(ov.route.length).toBeGreaterThan(0)
  })

  test('a far target is pinned to the rim as an arrow pointing at it', () => {
    const far = minimapOverlay({ ptx: 20, pty: 15, dir: 0, target: { x: -200 * TILE, y: 15 * TILE } })
    expect(far.target!.onMap).toBe(false)
    expect(Math.hypot(far.target!.x - c, far.target!.y - c)).toBeLessThanOrEqual(c)
    // The rim arrow points left (or almost left, along the line to the target).
    expect(Math.cos(far.target!.angle)).toBeLessThan(-0.95)
    expect(Math.abs(Math.sin(far.target!.angle))).toBeLessThan(0.2)
  })

  test('without a target there is no blip and no route', () => {
    const none = minimapOverlay({ ptx: 20, pty: 15, dir: 0 })
    expect(none.target).toBeNull()
    expect(none.route).toEqual([])
  })

  test('distance is in metres and direction is a short compass word', () => {
    expect(distanceMeters(0, 0)).toBe(0)
    expect(distanceMeters(2 * TILE, 0)).toBe(70)
    expect(compassDir(0, 0)).toBe('here')
    expect(compassDir(100, 0)).toBe('east')
    expect(compassDir(-100, 0)).toBe('west')
    expect(compassDir(0, -100)).toBe('north')
    expect(compassDir(100, -100)).toBe('north-east')
  })
})

// ---------------------------------------------------------------- bosses

describe('the boss battles', () => {
  test('all five story bosses exist, with a short line and their own sprite look', () => {
    const ids = BOSSES.map((b) => b.id)
    for (const id of ['demo_day', 'mnc_poach', 'bank', 'patent_suit', 'crunch']) expect(ids).toContain(id)
    for (const b of BOSSES) {
      expect(b.taunt.length).toBeGreaterThan(5)
      expect(BOSS_ART[b.id]).toBeDefined()
      expect(BOSS_ART[b.id]!.look.length).toBeGreaterThan(5)
      const p = paintBoss(b.id)
      expect(p.w).toBe(48)
      expect(p.h).toBe(48)
      let painted = 0
      for (const v of p.data) if (v !== 0) painted++
      expect(painted).toBeGreaterThan(200)
      expect(painted).toBeLessThanOrEqual(48 * 48)
      // Frame 1 is a small idle bob of frame 0.
      expect(Array.from(paintBoss(b.id, 1).data)).not.toEqual(Array.from(p.data))
    }
    // Every boss looks different: no two sprites are the same.
    const sigs = BOSSES.map((b) => Array.from(paintBoss(b.id).data).join(','))
    expect(new Set(sigs).size).toBe(BOSSES.length)
  })

  test('The Bank is the chapter 7 boss and can be started', () => {
    const bank = bossById('bank')!
    expect(bank.name).toBe('The Bank')
    expect(bank.chapter).toBe(7)
    expect(bank.moves.length).toBeGreaterThanOrEqual(3)
    expect(CHAPTERS.find((c) => c.n === 7)!.boss).toBe('bank')
  })
})

// ---------------------------------------------------------------- music

describe('the music plan', () => {
  const scene = { screen: 'game' as const, outdoor: true, hour: 12, boss: false, ending: false }

  test('each moment gets its track: title, day, night, boss and ending', () => {
    expect(musicFor({ ...scene, screen: 'loading' })).toBe('none')
    expect(musicFor({ ...scene, screen: 'title' })).toBe('title')
    expect(musicFor(scene)).toBe('day')
    expect(musicFor({ ...scene, hour: 23 })).toBe('night')
    expect(musicFor({ ...scene, hour: 2 })).toBe('night')
    expect(musicFor({ ...scene, boss: true })).toBe('boss')
    expect(musicFor({ ...scene, ending: true })).toBe('ending')
  })

  test('all five tracks are CC0, with a title-screen credit and quieter boss music', () => {
    for (const theme of ['title', 'day', 'night', 'boss', 'ending'] as const) {
      expect(TRACKS[theme].license).toBe('CC0')
      expect(TRACKS[theme].file.startsWith('/music/')).toBe(true)
      expect(TRACKS[theme].artist.length).toBeGreaterThan(1)
    }
    expect(musicCredit('title')).toBe('Music: Napping on a Cloud by congusbongus (CC0)')
    expect(musicCredit('boss')).toMatch(/^Music: .+ by .+ \(CC0\)$/)
    expect(TRACKS.boss.volume).toBeLessThan(TRACKS.day.volume)
  })
})

// ---------------------------------------------------------------- jobs and loan

function socket(inbox: ServerMsg[]) {
  return { send: (raw: string) => inbox.push(JSON.parse(raw) as ServerMsg), data: { ip: '1.2.3.4' } } as never
}

async function opened(store: Store, inbox: ServerMsg[]): Promise<{ world: World; session: Session }> {
  const world = new World(store)
  const session = world.open(socket(inbox))
  await world.message(session, JSON.stringify({ t: 'hello', key: 'f'.repeat(40) }))
  return { world, session }
}

const last = <T extends ServerMsg['t']>(inbox: ServerMsg[], t: T) => inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined

async function send(world: World, session: Session, inbox: ServerMsg[], id: number, a: string, p: Record<string, unknown> = {}) {
  await world.message(session, JSON.stringify({ t: 'act', id, a, p }))
  const res = inbox.filter((m): m is Extract<ServerMsg, { t: 'res' }> => m.t === 'res' && m.id === id)[0]
  if (!res) throw new Error(`no response to ${a}`)
  return res
}

describe('small jobs and the quick loan', () => {
  test('a gig pays a little, takes game time and costs energy', async () => {
    const inbox: ServerMsg[] = []
    const { world, session } = await opened(new Store(':memory:'), inbox)
    await world.message(session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    const p = world.players.get(last(inbox, 'joined')!.me.id)!
    p.cash = 0
    p.energy = 100
    p.clockShift = 0

    const r = await send(world, session, inbox, 11, 'gig', { job: 'cafe_shift' })
    expect(r.ok).toBe(true)
    expect(p.cash).toBe(55)
    expect(p.energy).toBe(80)
    expect(p.clockShift).toBe(3 * GAME_HOUR_MS)
    expect(p.stats.gigs).toBe(1)

    // Too tired: no work, no pay.
    p.energy = 5
    p.cash = 0
    expect((await send(world, session, inbox, 12, 'gig', { job: 'tutoring' })).ok).toBe(false)
    expect(p.cash).toBe(0)

    // Selling old gear works once a day.
    p.energy = 100
    expect((await send(world, session, inbox, 13, 'gig', { job: 'sell_gear' })).ok).toBe(true)
    expect(p.cash).toBe(60)
    expect((await send(world, session, inbox, 14, 'gig', { job: 'sell_gear' })).ok).toBe(false)
    expect(p.cash).toBe(60)

    // Unknown job fails, and every job has a hint path.
    expect((await send(world, session, inbox, 15, 'gig', { job: 'nap' })).ok).toBe(false)
    expect(GIGS.map((g) => g.id)).toEqual(['cafe_shift', 'delivery', 'tutoring', 'sell_gear'])
    expect(LOW_CASH_HINT).toContain('Gigs')
  })

  test('the quick loan gives cash for reputation and a favour, once a day', async () => {
    const inbox: ServerMsg[] = []
    const { world, session } = await opened(new Store(':memory:'), inbox)
    await world.message(session, JSON.stringify({ t: 'create', name: 'Yedhu', look: {}, founder: 'yedhu' }))
    const p = world.players.get(last(inbox, 'joined')!.me.id)!
    p.cash = 10
    p.storyStats = newStats() // reputation 50

    const r = await send(world, session, inbox, 21, 'quick_loan')
    expect(r.ok).toBe(true)
    expect(p.cash).toBe(10 + QUICK_LOAN.amount)
    expect(p.storyStats!.reputation).toBe(50 + QUICK_LOAN.reputation)
    expect(p.story.flags.favour_owed).toBe(true)

    const again = await send(world, session, inbox, 22, 'quick_loan')
    expect(again.ok).toBe(false)
    expect(p.cash).toBe(10 + QUICK_LOAN.amount)
  })
})
