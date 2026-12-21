// The mission list, old-save migration, solo custom characters, the longer day, distinct friend
// voices, faster building and desktop save pickup.
import { describe, expect, test } from 'bun:test'
import { GAME_HOUR_MS } from '../src/shared/clock'
import type { Look } from '../src/engine/art/people'
import type { Company } from '../src/shared/model'
import type { ServerMsg } from '../src/shared/protocol'
import { PARTY_CHOICES, PARTY_TALK } from '../src/worlds/sf/founders'
import { addProgress } from '../src/worlds/sf/sim'
import { CHAPTERS, companions, currentStep, isSolo, migrateStoryStep, STORY } from '../src/worlds/sf/story'
import { newPlayer } from '../src/worlds/sf/sim'
import { Store } from '../server/db'
import { World, type Session } from '../server/world'

const look = {} as Look

function socket(inbox: ServerMsg[]) {
  return { send: (raw: string) => inbox.push(JSON.parse(raw) as ServerMsg), data: { ip: '1.2.3.4' } } as never
}

async function opened(store: Store, inbox: ServerMsg[], opts: { adoptOrphans?: boolean } = {}): Promise<{ world: World; session: Session }> {
  const world = new World(store, opts)
  const session = world.open(socket(inbox))
  await world.message(session, JSON.stringify({ t: 'hello', key: 'k'.repeat(40) }))
  return { world, session }
}

const last = <T extends ServerMsg['t']>(inbox: ServerMsg[], t: T) => inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined

describe('the mission list', () => {
  test('seven chapters, each with 6 or 7 missions, in one clean row', () => {
    expect(STORY).toHaveLength(48)
    expect(CHAPTERS).toHaveLength(7)
    expect(new Set(STORY.map((s) => s.id)).size).toBe(STORY.length)
    let next = 0
    for (const ch of CHAPTERS) {
      expect(ch.from).toBe(next)
      const count = ch.to - ch.from + 1
      expect(count).toBeGreaterThanOrEqual(6)
      expect(count).toBeLessThanOrEqual(7)
      next = ch.to + 1
    }
    expect(next).toBe(STORY.length)
  })

  test('every story decision sits in exactly one mission', () => {
    const bound = STORY.filter((s) => s.decision).map((s) => s.decision!)
    expect(new Set(bound).size).toBe(bound.length)
    expect(bound).toContain('airport_money')
    expect(bound).toContain('friends_last_word')
  })

  test('an old 24-step save moves to the same mission once', () => {
    const p = newPlayer('p_old', 'Old Run', look, Date.now(), 1, { founder: 'sumedh' })
    p.story.step = 11 // old index 11 was 'first_customers'
    expect(migrateStoryStep(p)).toBe(true)
    expect(STORY[p.story.step]!.id).toBe('first_customers')
    expect(p.story.flags.story_v).toBe(2)
    expect(migrateStoryStep(p)).toBe(false)
  })
})

describe('solo custom characters', () => {
  test('a custom character has no friends walking with them', () => {
    const p = newPlayer('p_custom', 'Alex', look, Date.now(), 1, {})
    expect(isSolo(p)).toBe(true)
    expect(companions(p)).toEqual([])
    const f = newPlayer('p_founder', 'Sumedh', look, Date.now(), 1, { founder: 'sumedh' })
    expect(isSolo(f)).toBe(false)
    expect(companions(f)).toEqual(['yedhu', 'atharv'])
  })

  test('the say-hi mission is already done for a solo character', () => {
    const p = newPlayer('p_custom', 'Alex', look, Date.now(), 1, {})
    p.story.step = 1
    p.story.flags.bags = true
    const { step } = currentStep(p, null)
    expect(step.id).not.toBe('say_hi')
  })
})

describe('longer day', () => {
  test('one game hour is 40 seconds, so a full day is 16 minutes', () => {
    expect(GAME_HOUR_MS).toBe(40_000)
    expect((GAME_HOUR_MS * 24) / 60_000).toBe(16)
  })
})

describe('distinct friends', () => {
  test('Yedhu and Atharv never show the same question list or the same lines', () => {
    expect(PARTY_CHOICES.yedhu).not.toEqual(PARTY_CHOICES.atharv)
    expect(new Set(PARTY_CHOICES.yedhu).size).toBe(PARTY_CHOICES.yedhu.length)
    const shared = (PARTY_CHOICES.yedhu as string[]).filter((q) => (PARTY_CHOICES.atharv as string[]).includes(q))
    expect(shared).toEqual([])
    for (const sit of Object.keys(PARTY_TALK.yedhu) as (keyof typeof PARTY_TALK.yedhu)[]) {
      const y = new Set(PARTY_TALK.yedhu[sit])
      const same = PARTY_TALK.atharv[sit].filter((line) => y.has(line))
      expect(same).toEqual([])
    }
  })
})

describe('faster building', () => {
  test('the first version needs less than half the original days', () => {
    const c = {
      name: 'Testco',
      thesis: { buildDays: 20, design: 50, engineering: 50 },
      product: { version: 0, progress: 0, needed: Math.max(2, Math.round(20 * 0.45)), launched: false },
    } as unknown as Company
    expect(c.product.needed).toBe(9)
    const line = addProgress(c, 9)
    expect(line).toContain('first version')
    expect(c.product.version).toBe(1)
    expect(c.product.needed).toBe(Math.max(2, Math.round(20 * 0.45 * (0.6 + 0.35))))
  })
})

describe('desktop save pickup', () => {
  test('the desktop app takes in saves from an old key when the new key has none', async () => {
    const store = new Store(':memory:')
    const old: ServerMsg[] = []
    const a = await opened(store, old)
    await a.world.message(a.session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    const id = last(old, 'joined')!.me.id
    a.world.flush()

    // A new device key opens the same database, on the desktop app.
    const world = new World(store, { adoptOrphans: true })
    const inbox: ServerMsg[] = []
    const session = world.open(socket(inbox))
    await world.message(session, JSON.stringify({ t: 'hello', key: 'n'.repeat(40) }))
    expect(last(inbox, 'hello')!.chars.some((c) => c.id === id)).toBe(true)
  })

  test('without the desktop flag, another key does not see the save', async () => {
    const store = new Store(':memory:')
    const old: ServerMsg[] = []
    const a = await opened(store, old)
    await a.world.message(a.session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    a.world.flush()
    const world = new World(store)
    const inbox: ServerMsg[] = []
    const session = world.open(socket(inbox))
    await world.message(session, JSON.stringify({ t: 'hello', key: 'n'.repeat(40) }))
    expect(last(inbox, 'hello')!.chars).toHaveLength(0)
  })
})

