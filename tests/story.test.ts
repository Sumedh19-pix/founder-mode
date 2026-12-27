// Story mode rules, played without a browser: choices set flags and stats, the four endings come
// from a whole run, one boss fight can be won or lost, and a save keeps flags and stats.
import { describe, expect, test } from 'bun:test'
import type { Player } from '../src/shared/model'
import type { ServerMsg } from '../src/shared/protocol'
import { Store } from '../server/db'
import { World, type Session } from '../server/world'
import { answerBoss, bossById, BOSS_TURNS, choose, decisionById, decisionOpen, endingFor, friendAssist, newStats, openDecisions, startBoss, type Flags, type StoryStats } from '../src/worlds/sf/storymode'
import { STORY, chapterOf, currentStep } from '../src/worlds/sf/story'

function socket(inbox: ServerMsg[]) {
  return { send: (raw: string) => inbox.push(JSON.parse(raw) as ServerMsg), data: { ip: '1.2.3.4' } } as never
}

async function opened(store: Store, inbox: ServerMsg[]): Promise<{ world: World; session: Session }> {
  const world = new World(store)
  const session = world.open(socket(inbox))
  await world.message(session, JSON.stringify({ t: 'hello', key: 'q'.repeat(40) }))
  return { world, session }
}

const last = <T extends ServerMsg['t']>(inbox: ServerMsg[], t: T) => inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined

const strong = (): StoryStats => ({ runway: 12, reputation: 90, team: 6, quality: 90, friends: 90 })
const weak = (): StoryStats => ({ runway: 1, reputation: 10, team: 1, quality: 5, friends: 20 })

describe('story choices', () => {
  test('a choice sets flags, moves stats and closes a path', () => {
    const d = decisionById('buyout')!
    const before = newStats()
    expect(decisionOpen(d, 6, {})).toBe(true)
    const r = choose(d, 'sell', {}, before)
    expect(r.ok).toBe(true)
    expect(r.flags.decided_buyout).toBe(true)
    expect(r.flags.choice_buyout).toBe('sell')
    expect(r.flags.sold).toBe(true)
    // Selling locks the listing path for the rest of the run.
    expect(r.flags.ipo).toBe(false)
    expect(r.flags.locked_ipo).toBe('buyout')
    // It is read back: the choice is no longer open.
    expect(decisionOpen(d, 6, r.flags)).toBe(false)
    expect(r.stats.reputation).toBeGreaterThan(before.reputation)
    expect(r.feedEnding).toBe(true)
  })

  test('choices only open in their chapter and only once', () => {
    const d = decisionById('first_hire_who')!
    expect(decisionOpen(d, 2, {})).toBe(false)
    expect(decisionOpen(d, 3, {})).toBe(true)
    const r = choose(d, 'self', {}, newStats())
    expect(r.flags.hired_first).toBe('friends')
    expect(r.stats.friends).toBeGreaterThan(newStats().friends)
    expect(openDecisions(3, r.flags).some((x) => x.id === d.id)).toBe(false)
  })

  test('every choice mission can be answered when it is the current mission', () => {
    STORY.forEach((s, i) => {
      if (!s.decision) return
      const d = decisionById(s.decision)!
      expect(decisionOpen(d, chapterOf(i).n, {}), `${s.id} (step ${i}, chapter ${chapterOf(i).n}, choice chapter ${d.chapter})`).toBe(true)
    })
  })
})

describe('the four endings', () => {
  const baseline = newStats()
  test('the good ending needs the listing and the friends', () => {
    const flags: Flags = { ipo: true, friends_stay: true, sold: false, small: false }
    expect(endingFor(flags, baseline).id).toBe('good')
  })
  test('the rich ending comes from selling out', () => {
    const flags: Flags = { sold: true, ipo: false, friends_stay: false }
    expect(endingFor(flags, baseline).id).toBe('rich')
  })
  test('the burnt ending comes from a dead company', () => {
    expect(endingFor({ burned: true }, baseline).id).toBe('burnt')
    expect(endingFor({}, { ...baseline, runway: 0 }).id).toBe('burnt')
  })
  test('the quiet ending comes from refusing the big path', () => {
    expect(endingFor({ small: true, ipo: false, sold: false }, baseline).id).toBe('quiet')
    expect(endingFor({}, baseline).id).toBe('quiet')
  })
  test('all four endings are reachable from scripted choices', () => {
    // Good: a run that lists with the friends still in.
    let flags: Flags = {}
    let stats = newStats()
    for (const [id, key] of [['ipo_terms', 'team'], ['friends_last_word', 'stay']] as const) {
      const r = choose(decisionById(id)!, key, flags, stats)
      flags = r.flags
      stats = r.stats
    }
    expect(endingFor({ ...flags, ipo: true }, stats).id).toBe('good')
    // Rich: sell the company.
    expect(endingFor(choose(decisionById('buyout')!, 'sell', {}, newStats()).flags, stats).id).toBe('rich')
    // Burnt: a lost fight.
    const fight = bossById('patent_suit')!
    let boss = startBoss(fight)
    for (let i = 0; i < BOSS_TURNS && !boss.over; i++) boss = answerBoss(fight, boss, 0, weak(), {}).state
    expect(boss.over).toBe('lose')
    expect(endingFor({ ...(fight.lose.flags ?? {}) }, weak()).id).toBe('burnt')
    // Quiet: stay small on purpose.
    expect(endingFor(choose(decisionById('small_path')!, 'small', {}, newStats()).flags, stats).id).toBe('quiet')
  })
})

describe('boss fights', () => {
  test('good replies take the boss down and never hang', () => {
    const fight = bossById('demo_day')!
    let s = startBoss(fight)
    for (let i = 0; i < BOSS_TURNS && !s.over; i++) {
      const step = answerBoss(fight, s, 0, strong(), { honest_sales: true })
      expect(step.good).toBe(true)
      s = step.state
    }
    expect(s.over).toBe('win')
    expect(s.bossHp).toBe(0)
    expect(s.stake).toBeGreaterThan(0)
  })

  test('a bad run loses the fight, and a friend can still help once', () => {
    const fight = bossById('patent_suit')!
    let s = startBoss(fight)
    for (let i = 0; i < BOSS_TURNS && !s.over; i++) s = answerBoss(fight, s, 0, weak(), {}).state
    expect(s.over).toBe('lose')
    expect(s.stake).toBe(0)

    let t = startBoss(fight)
    const helped = friendAssist(fight, t, 'Yedhu')
    expect(helped.state.friendUsed).toBe(true)
    expect(helped.state.bossHp).toBe(t.bossHp - 1)
    expect(helped.state.stake).toBeGreaterThanOrEqual(t.stake)
    t = helped.state
    expect(friendAssist(fight, t, 'Yedhu').state.friendUsed).toBe(true)
  })

  test('the last moment of a long fight is a draw, not a stuck screen', () => {
    const fight = bossById('mnc_poach')!
    let s = startBoss(fight)
    for (let i = 0; i < BOSS_TURNS; i++) {
      // A reply with no requirement neither wins nor loses.
      s = answerBoss(fight, s, 1, weak(), {}).state
      if (s.over) break
    }
    expect(s.over).not.toBeNull()
  })
})

describe('story saves', () => {
  test('save and load keep flags, stats, endings and the clock', async () => {
    const store = new Store(':memory:')
    const inbox: ServerMsg[] = []
    const a = await opened(store, inbox)
    await a.world.message(a.session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    const p = a.world.players.get(last(inbox, 'joined')!.me.id)!
    p.story.step = 16
    p.story.flags = { sold: true, choice_buyout: 'sell', lastChoice: 'The offer to buy you' }
    p.storyStats = { runway: 9, reputation: 61, team: 4, quality: 55, friends: 44 }
    p.endingsSeen = ['rich']
    expect((await a.world.message(a.session, JSON.stringify({ t: 'act', id: 7, a: 'save', p: {} })), last(inbox, 'res')!.ok).valueOf()).toBe(true)
    a.world.flush()

    const second: ServerMsg[] = []
    const b = await opened(store, second)
    const summary = last(second, 'hello')!.chars.find((c) => c.founder === 'sumedh')!
    expect(summary.endingsSeen).toEqual(['rich'])
    await b.world.message(b.session, JSON.stringify({ t: 'select', id: summary.id }))
    const back: Player = last(second, 'joined')!.me
    expect(back.story.flags.sold).toBe(true)
    expect(back.story.flags.choice_buyout).toBe('sell')
    expect(back.storyStats).toEqual({ runway: 9, reputation: 61, team: 4, quality: 55, friends: 44 })
    expect(back.endingsSeen).toEqual(['rich'])
  })

  test('a decision goes through the server and moves money and stats', async () => {
    const inbox: ServerMsg[] = []
    const w = await opened(new Store(':memory:'), inbox)
    await w.world.message(w.session, JSON.stringify({ t: 'create', name: 'Atharv', look: {}, founder: 'atharv' }))
    const p = w.world.players.get(last(inbox, 'joined')!.me.id)!
    p.story.step = 6 // chapter 1; first_hire_who is not open yet
    await w.world.message(w.session, JSON.stringify({ t: 'act', id: 1, a: 'decide', p: { id: 'first_hire_who', option: 'self' } }))
    expect(last(inbox, 'res')!.ok).toBe(false)
    p.story.step = 14 // chapter 3
    await w.world.message(w.session, JSON.stringify({ t: 'act', id: 2, a: 'decide', p: { id: 'first_hire_who', option: 'self' } }))
    const res = last(inbox, 'res')!
    expect(res.ok).toBe(true)
    expect(p.story.flags.decided_first_hire_who).toBe(true)
    expect(p.storyStats!.friends).toBe(78)
    expect((res.data as { reaction: string }).reaction).toContain('Two weeks')
  })

  test('the name on the door is accepted at the end of chapter 2 and the mission moves on', async () => {
    const inbox: ServerMsg[] = []
    const w = await opened(new Store(':memory:'), inbox)
    await w.world.message(w.session, JSON.stringify({ t: 'create', name: 'Sumedh', look: {}, founder: 'sumedh' }))
    const p = w.world.players.get(last(inbox, 'joined')!.me.id)!
    p.story.step = 13 // the name on the door, last mission of chapter 2
    expect(currentStep(p, null).step.id).toBe('choice_name_the_company')
    await w.world.message(w.session, JSON.stringify({ t: 'act', id: 1, a: 'decide', p: { id: 'name_the_company', option: 'honest' } }))
    const res = last(inbox, 'res')!
    expect(res.ok).toBe(true)
    expect(p.story.flags.decided_name_the_company).toBe(true)
    expect(p.story.flags.brand).toBe('honest')
    const next = currentStep(p, null)
    expect(next.step.id).toBe('choice_first_hire_who')
    expect(chapterOf(next.index).n).toBe(3)
    // The other option is accepted too on a fresh run.
    await w.world.message(w.session, JSON.stringify({ t: 'create', name: 'Atharv', look: {}, founder: 'atharv' }))
    const p2 = w.world.players.get(last(inbox, 'joined')!.me.id)!
    p2.story.step = 13
    await w.world.message(w.session, JSON.stringify({ t: 'act', id: 2, a: 'decide', p: { id: 'name_the_company', option: 'loud' } }))
    expect(last(inbox, 'res')!.ok).toBe(true)
    expect(p2.story.flags.brand).toBe('loud')
    expect(currentStep(p2, null).step.id).toBe('choice_first_hire_who')
  })

  test('New Game writes the new save before the old one goes', async () => {
    const store = new Store(':memory:')
    const inbox: ServerMsg[] = []
    const w = await opened(store, inbox)
    await w.world.message(w.session, JSON.stringify({ t: 'create', name: 'Yedhu', look: {}, founder: 'yedhu' }))
    const oldId = last(inbox, 'joined')!.me.id
    await w.world.message(w.session, JSON.stringify({ t: 'newgame', name: 'Yedhu', look: {}, founder: 'yedhu' }))
    const fresh = last(inbox, 'joined')!.me
    expect(fresh.id).not.toBe(oldId)
    const founders = [...w.world.players.values()].filter((p) => p.founder === 'yedhu')
    expect(founders).toHaveLength(1)
    expect(founders[0]!.id).toBe(fresh.id)
    expect(w.world.players.has(oldId)).toBe(false)
  })
})
