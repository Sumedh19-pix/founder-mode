// NPCs are rebuilt from their keys on the page and on the server, so both must agree exactly; and
// a company's crowd must lean toward the industries it sells to.
import { describe, expect, test } from 'bun:test'
import { buildCity } from '../src/worlds/sf/city'
import { generateNpc } from '../src/worlds/sf/npcs'
import { crowdIn, npcFromKey } from '../src/worlds/sf/people'

describe('npcs', () => {
  test('the same key and context give the same person', () => {
    const a = generateNpc('b:x:0#3@12', { role: 'investor', district: 'jacksonsq', tier: 5 })
    const b = generateNpc('b:x:0#3@12', { role: 'investor', district: 'jacksonsq', tier: 5 })
    expect(a).toEqual(b)
    expect(a.investor).not.toBeNull()
    expect(a.investor!.check[0]).toBeLessThanOrEqual(a.investor!.check[1])
  })

  test('crowds are per company and per day, and stable', () => {
    const city = buildCity()
    const one = crowdIn(city, { owner: 'c1', industries: [] }, 5, 12, 16, 10)
    expect(crowdIn(city, { owner: 'c1', industries: [] }, 5, 12, 16, 10)).toEqual(one)
    const other = crowdIn(city, { owner: 'c2', industries: [] }, 5, 12, 16, 10)
    expect(other.map((n) => n.key)).not.toEqual(one.map((n) => n.key))
  })

  test('the crowd leans toward the company’s market', () => {
    let hits = 0
    let base = 0
    for (let i = 0; i < 400; i++) {
      if (npcFromKey(`c|c1|5|16|10|${i}`, { owner: 'c1', industries: ['fishing'] }, { role: 'customer', district: 'mission' }).industry === 'fishing') hits++
      if (npcFromKey(`c|c1|5|16|10|${i}`, null, { role: 'customer', district: 'mission' }).industry === 'fishing') base++
    }
    expect(hits).toBeGreaterThan(base + 60)
  })
})

describe('who works where', () => {
  test('customers in a cafe are not its employees; its barista is', async () => {
    const { roomEmployer } = await import('../src/worlds/sf/people')
    const cafe = buildCity().buildings.find((b) => b.kind === 'cafe')!
    expect(roomEmployer('customer', cafe, undefined).employer).toBeUndefined()
    expect(roomEmployer('founder', cafe, undefined).employer).toBeUndefined()
    expect(roomEmployer('barista', cafe, undefined).employer).toBe(cafe.name)
    const hq = buildCity().byId.get('hq_stripr')!
    expect(roomEmployer('employee', hq, undefined).employer).toBe('Stripr')
    expect(roomEmployer('engineer', hq, undefined).employer).toBeUndefined()
  })
})
