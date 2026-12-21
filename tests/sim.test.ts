// The company and money rules: what work builds, what a day costs and earns, what a round does to
// ownership, and when a company dies.
import { describe, expect, test } from 'bun:test'
import type { Deal, Thesis } from '../src/shared/model'
import { addProgress, applyDeal, burnOf, fairPostMoney, founderWorkHour, newCompany, newPlayer, simulateDay, START_CASH, valuationOf } from '../src/worlds/sf/sim'
import { randomLook } from '../src/engine/art/people'

const thesis: Thesis = {
  category: 'B2B SaaS',
  customer: 'enterprise',
  motion: 'sales',
  industries: ['logistics'],
  difficulty: 4,
  market: 8e9,
  buildDays: 10,
  price: 2000,
  grossMargin: 0.8,
  viral: 0.1,
  regulatory: 0.1,
  score: 65,
  critique: '',
  strengths: [],
  risks: [],
  skills: ['sales'],
  idealCustomer: '',
  pitchHook: '',
}

const setup = () => {
  const p = newPlayer('p1', 'Ada', randomLook('ada'), 0, 100)
  const c = newCompany('c1', p, 'DockLoop', 'Dispatch for ports', 'idea', thesis, 100)
  return { p, c }
}

describe('a founder', () => {
  test('starts with savings and no company money', () => {
    const { p, c } = setup()
    expect(p.cash).toBe(START_CASH)
    expect(c.cash).toBe(0)
    expect(c.founderPct).toBe(100)
  })

  test('ships the first version after enough work, and quality rises', () => {
    const { p, c } = setup()
    let shipped: string | null = null
    let hours = 0
    while (!shipped && hours < 500) {
      shipped = addProgress(c, founderWorkHour(c, p, 'office').days)
      hours++
    }
    expect(c.product.version).toBe(1)
    expect(c.product.quality).toBeGreaterThan(30)
    expect(hours).toBeGreaterThan(5)
    expect(hours).toBeLessThan(80)
  })
})

describe('a company day', () => {
  test('cash moves by revenue minus burn over 30', () => {
    const { c } = setup()
    c.cash = 100_000
    c.rent = 3000
    c.product.launched = true
    c.customers = 2
    const burn = burnOf(c).total
    simulateDay(c, 101, 0)
    expect(c.mrr).toBe(4000)
    expect(c.cash).toBe(Math.round(100_000 + (4000 - burn) / 30))
  })

  test('a company underwater for more than three days dies', () => {
    const { c } = setup()
    c.cash = -1
    c.rent = 50_000
    for (let d = 101; d <= 105; d++) simulateDay(c, d, 0)
    expect(c.stage).toBe('dead')
    expect(valuationOf(c)).toBe(0)
  })
})

describe('deals', () => {
  const deal = (amount: number, terms: number): Deal => ({ id: 'd', kind: 'invest', from: { key: 'k', name: 'Angel', role: 'Angel' }, amount, terms, note: '', expires: 200 })

  test('an investment adds cash, sets the valuation and dilutes the founders', () => {
    const { c } = setup()
    applyDeal(c, deal(500_000, 5_000_000), 101)
    expect(c.cash).toBe(500_000)
    expect(c.postMoney).toBe(5_000_000)
    expect(c.founderPct).toBeCloseTo(90, 5)
    expect(c.rounds[0]!.name).toBe('Pre-seed')
    applyDeal(c, deal(250_000, 5_000_000), 102)
    expect(c.rounds.length).toBe(1)
    expect(c.rounds[0]!.amount).toBe(750_000)
  })

  test('the next fair price never falls below the last round', () => {
    const { c } = setup()
    applyDeal(c, deal(2_000_000, 20_000_000), 101)
    expect(fairPostMoney(c)).toBeGreaterThanOrEqual(20_000_000)
  })
})
