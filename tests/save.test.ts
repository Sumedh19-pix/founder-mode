// A saved game comes back whole: story, goals, money, clock, founder, place, friends and the
// answers they remember. The world is reloaded from the same database, as a new launch would.
import { describe, expect, test } from 'bun:test'
import { GAME_HOUR_MS, worldTime } from '../src/shared/clock'
import type { Player } from '../src/shared/model'
import type { CharSummary, ServerMsg } from '../src/shared/protocol'
import { currentStep, chapterOf } from '../src/worlds/sf/story'
import { Store } from '../server/db'
import { World, type Session } from '../server/world'

function socket(inbox: ServerMsg[]) {
  return { send: (raw: string) => inbox.push(JSON.parse(raw) as ServerMsg), data: { ip: '1.2.3.4' } } as never
}

async function opened(store: Store, inbox: ServerMsg[]): Promise<{ world: World; session: Session }> {
  const world = new World(store)
  const session = world.open(socket(inbox))
  await world.message(session, JSON.stringify({ t: 'hello', key: 's'.repeat(40) }))
  return { world, session }
}

const last = <T extends ServerMsg['t']>(inbox: ServerMsg[], t: T) => inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined

describe('saving the game', () => {
  test('save and load keep the story, clock, money, founder, place, friends and answers', async () => {
    const store = new Store(':memory:')
    const first: ServerMsg[] = []
    const a = await opened(store, first)
    await a.world.message(a.session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    const joined = last(first, 'joined')!
    expect(joined.me.founder).toBe('sumedh')

    // Move the character on: chapter three, a finished goal, money, a slept clock, a place.
    const p = a.world.players.get(joined.me.id)!
    p.story.step = 9
    p.story.flags.story_v = 2 // already on the missions list, so no migration runs
    p.story.flags.met_rhea = true
    p.cash = 4321.5
    p.clockShift = 8 * GAME_HOUR_MS
    p.pos = { map: 'sf', x: 1216, y: 704 }

    const answers = { yedhu: { text: 'Build the CRM for movers first.', at: Date.now() } }
    await a.world.message(a.session, JSON.stringify({ t: 'act', id: 1, a: 'save', p: { answers } }))
    const res = first.filter((m): m is Extract<ServerMsg, { t: 'res' }> => m.t === 'res' && m.id === 1)[0]
    expect(res?.ok).toBe(true)
    expect((res?.data as { clock?: string }).clock).toBe(worldTime(p.savedAt! + p.clockShift).label)
    const savedAt = p.savedAt!
    const chapter = chapterOf(p.story.step)
    a.world.flush()

    // A new launch reads the same file and shows the save on the title screen.
    const second: ServerMsg[] = []
    const b = await opened(store, second)
    const summary: CharSummary = last(second, 'hello')!.chars.find((c) => c.founder === 'sumedh')!
    expect(summary).toBeDefined()
    expect(summary.name).toBe('Sumedh')
    expect(summary.chapter).toBe(chapter.n)
    expect(summary.chapterTitle).toBe(chapter.title)
    expect(summary.stepTitle).toBe(currentStep(p, null).step.title)
    expect(summary.savedAt).toBe(savedAt)
    expect(summary.clock).toBe(worldTime(savedAt + 8 * GAME_HOUR_MS).label)

    await b.world.message(b.session, JSON.stringify({ t: 'select', id: summary.id }))
    const back: Player = last(second, 'joined')!.me
    expect(back.id).toBe(joined.me.id)
    expect(back.founder).toBe('sumedh')
    expect(back.story.step).toBe(9)
    expect(back.story.flags.met_rhea).toBe(true)
    expect(back.cash).toBe(4321.5)
    expect(back.clockShift).toBe(8 * GAME_HOUR_MS)
    expect(back.pos).toEqual({ map: 'sf', x: 1216, y: 704 })
    expect(back.partyAnswers?.yedhu?.text).toBe(answers.yedhu.text)
    // No extra founder or friend appears: one Sumedh save, and the other two are untouched.
    expect([...b.world.players.values()].filter((x) => x.founder === 'sumedh')).toHaveLength(1)
    expect([...b.world.players.values()].filter((x) => x.founder)).toHaveLength(1)
  })
})
