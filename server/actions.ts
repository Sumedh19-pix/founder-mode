// Everything a player can do that touches money or the shared world, checked and applied here:
// buying, renting, furnishing, working, sleeping, talking to people, closing deals, hiring,
// launching, marketing, suing, going to court, going public. The page asks; the server decides.

import { hashStr, money, rng } from '../src/engine/math'
import { Cell, TILE } from '../src/engine/types'
import { GAME_HOUR_MS, worldTime } from '../src/shared/clock'
import type { Company, Deal, Employee, Player, Skill } from '../src/shared/model'
import { SKILLS } from '../src/shared/model'
import { objectKind } from '../src/worlds/sf/objects'
import { buildCity, type Building } from '../src/worlds/sf/city'
import { buildingById, districtIdByName, regionFor } from '../src/worlds/sf/regions'
import { AMAZIN_CATALOG, DELIVERY_FEE, DELIVERY_MENU, itemDef, TRANSIT } from '../src/worlds/sf/items'
import { getMap, type MapContext, type UnitState } from '../src/worlds/sf/maps'
import { evaluateHire, evaluateInvest, pitchQuality, PITCH_MIN_QUALITY, firstInvestAmount, fairInvestValuation, improvedInvestOffer } from '../src/worlds/sf/spots'
import { generateNpc, type NpcProfile } from '../src/worlds/sf/npcs'
import { chapterOf, companions, currentStep } from '../src/worlds/sf/story'
import { answerBoss, applyStats, bossById, choose, decisionById, decisionOpen, endingFor, fillFriend, friendAssist, newStats, startBoss } from '../src/worlds/sf/storymode'
import { QUICK_LOAN, gigById } from '../src/worlds/sf/gigs'
import { crowdDistrict, crowdIn, npcFromKey, roomEmployer, type Scouted } from '../src/worlds/sf/people'
import { addProgress, applyDeal, dealId, founderWorkHour, ipoGaps, newCompany, valuationOf, type WorkPlace } from '../src/worlds/sf/sim'
import { unitDirectory } from '../src/worlds/sf/units'
import { aiAvailable } from './ai'
import { findPerson, judge, judgeIdea, type NpcMemory, talk } from './prompts'
import type { Session, World } from './world'

export interface Result {
  ok: boolean
  msg?: string
  data?: unknown
}

type Args = Record<string, unknown>
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0)
const fail = (msg: string): Result => ({ ok: false, msg })
const ok = (msg?: string, data?: unknown): Result => ({ ok: true, msg, data })

/** Model calls a player may start: a burst and a daily cap. */
const AI_PER_MINUTE = 20
const AI_PER_DAY = 600

function aiAllowed(s: Session, p: Player): boolean {
  const now = Date.now()
  s.ai.push(now)
  while (s.ai.length && s.ai[0]! < now - 60_000) s.ai.shift()
  const day = new Date().toISOString().slice(0, 10)
  if (p.stats[`ai_${day}`] === undefined) for (const k of Object.keys(p.stats)) if (k.startsWith('ai_')) delete p.stats[k]
  p.stats[`ai_${day}`] = (p.stats[`ai_${day}`] ?? 0) + 1
  return s.ai.length <= AI_PER_MINUTE && p.stats[`ai_${day}`]! <= AI_PER_DAY
}

const ctxFor = (w: World, day: number): MapContext => ({ unit: (id) => w.units.get(id), day })

function pay(w: World, p: Player, c: Company | null, amount: number, company: boolean): string | null {
  if (company) {
    if (!c) return 'You need a company for that.'
    if (c.cash < amount) return `${c.name} only has ${money(c.cash)}.`
    c.cash -= amount
    w.saveCompany(c)
    return null
  }
  if (p.cash < amount) return `You only have ${money(p.cash)}.`
  p.cash -= amount
  return null
}

function gainXp(p: Player, xp: Partial<Record<Skill, number>>): void {
  for (const [k, v] of Object.entries(xp)) if (SKILLS.includes(k as Skill)) p.xp[k as Skill] += v ?? 0
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const incorporated = (c: Company | null) => !!c?.log.some((l) => l.text.includes('incorporated'))

/** The building a map belongs to. */
function buildingOf(map: string): Building | undefined {
  if (map.startsWith('b:') || map.startsWith('u:') || map.startsWith('s:')) return buildingById(map.split(':')[1]!)
  return undefined
}

function sells(map: string, item: string): boolean {
  const b = buildingOf(map)
  if (map === 'sfo') return ['latte', 'drip', 'croissant', 'sandwich', 'energy_drink', 'snacks'].includes(item)
  if (!b) return false
  if (b.sells.includes(item)) return true
  if (b.kind === 'furniture' && item === 'furniture') return true
  return false
}

// ---------------------------------------------------------------- NPC lookup

const npcCache = new Map<string, NpcProfile>()

/** Rebuilds the NPC a key names, as the page sees it, or null if it isn't near this player. */
function resolveNpc(w: World, s: Session, p: Player, key: string): NpcProfile | null {
  const c = w.company(p)
  const bias = { owner: w.owner(p), industries: c?.thesis.industries ?? [] }
  const cacheKey = `${bias.owner}|${key}`
  const hit = npcCache.get(cacheKey)
  if (hit) return hit
  let npc: NpcProfile | null = null
  if (key.startsWith('c|')) {
    const [, owner, day, cx, cy] = key.split('|')
    const region = regionFor(s.map)
    if (owner !== bias.owner || !region) return null
    const t = worldTime(Date.now())
    if (Math.abs(Number(day) - t.day) > 1) return null
    const spawn = crowdIn(region, bias, Number(day), t.hour, Number(cx), Number(cy)).find((n) => n.key === key)
    const role = spawn?.role ?? 'customer'
    npc = npcFromKey(key, bias, { role, district: crowdDistrict(region, key) })
  } else if (key.startsWith('x|')) {
    const sc = p.scouting.find((x) => x.key === key)
    if (!sc) return null
    const scouted: Scouted = { key, title: sc.desc.split('|')[0] ?? 'Professional', industry: sc.desc.split('|')[1] ?? 'saas', map: sc.map, x: sc.x, y: sc.y }
    npc = npcFromKey(key, bias, { role: 'executive', scouted })
  } else if (key.startsWith('n|')) {
    // A hand-written founder: only where they stand, on the map the player is on, and never yourself.
    if (p.founder && key === `n|${p.founder}`) return null
    const map = getMap(s.map, ctxFor(w, worldTime(Date.now()).day))
    if (!map?.npcs?.some((n) => n.key === key)) return null
    npc = npcFromKey(key, bias, { role: 'founder' })
  } else {
    const mapId = key.split('#')[0]!
    if (mapId !== s.map) return null
    const salt = key.split('@')[1]
    const day = salt && /^\d+$/.test(salt) ? Number(salt) : worldTime(Date.now()).day
    const map = getMap(mapId, ctxFor(w, day))
    let spawn = map?.npcs?.find((n) => n.key === key)
    // Someone answering their apartment door after a knock in the hallway.
    const knock = /#k(\d+)$/.exec(key)
    if (!spawn && knock && map?.doors.some((d) => d.x === Number(knock[1]) && unitDirectory().get(d.to)?.npc)) spawn = { key, x: Number(knock[1]), y: 2, role: 'resident' }
    if (!spawn) return null
    const b = buildingOf(mapId)
    const unit = mapId.startsWith('s:') ? unitDirectory().get(mapId) : undefined
    const work = roomEmployer(spawn.role ?? 'customer', b, unit)
    const district = b ? districtIdOf(b) : undefined
    npc = npcFromKey(key, bias, { role: spawn.role ?? 'customer', district, ...work })
    if (b?.kind === 'vc_firm' && npc.investor) npc.investor.firm = b.name
  }
  if (npc) {
    npcCache.set(cacheKey, npc)
    if (npcCache.size > 4000) npcCache.delete(npcCache.keys().next().value!)
  }
  return npc
}

const districtIdOf = (b: Building) => districtIdByName(b.district)

function employeeFrom(npc: NpcProfile, salary: number, equity: number, day: number): Employee {
  const as = npc.hire?.as ?? 'engineer'
  const sk = { ...npc.skills }
  const main: Record<string, Skill> = { engineer: 'engineering', designer: 'design', sales: 'sales', marketing: 'marketing', ops: 'finance', product: 'product' }
  const m = main[as] ?? 'engineering'
  sk[m] = Math.max(sk[m] ?? 0, 45 + npc.seniority * 10 + npc.smarts * 2)
  if (as === 'product') sk.engineering = Math.max(sk.engineering ?? 0, 35)
  const titles: Record<string, string> = { engineer: 'Founding Engineer', designer: 'Founding Designer', sales: 'Account Executive', marketing: 'Head of Growth', ops: 'Operations Lead', product: 'Product Manager' }
  return { key: npc.key, name: npc.name, role: as, title: titles[as] ?? 'Employee', look: npc.look, skills: sk, salary, equity, morale: 80, performance: 1, hired: day, contribution: { eng: 0, sales: 0, marketing: 0, other: 0 } }
}

// ---------------------------------------------------------------- the actions

export async function act(w: World, s: Session, p: Player, a: string, args: Args): Promise<Result> {
  const now = Date.now()
  // A slept night or a work montage moves this character's clock: shops, light and the day follow.
  const t = worldTime(now + (p.clockShift ?? 0))
  const day = t.day
  const c = w.company(p)
  const done = (r: Result): Result => {
    w.savePlayer(p)
    w.sendMe(p)
    if (c) {
      w.saveCompany(c)
      w.sendCompany(c)
    }
    return r
  }
  if (p.jail && !['bail', 'court', 'talk', 'chat'].includes(a)) return fail('You’re in jail. Pay bail or win your hearing first.')

  switch (a) {
    case 'save': {
      // Write everything now, on disk, and keep what the friends remember.
      const raw = args.answers
      if (raw && typeof raw === 'object') {
        const clean: Record<string, { text: string; at: number }> = {}
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          if (!/^[a-z]{3,12}$/.test(k)) continue
          const o = v as { text?: unknown; at?: unknown }
          if (typeof o?.text !== 'string' || !o.text.trim()) continue
          clean[k] = { text: o.text.trim().slice(0, 200), at: typeof o.at === 'number' && isFinite(o.at) ? o.at : now }
        }
        p.partyAnswers = clean
      }
      p.savedAt = now
      w.savePlayer(p)
      if (c) w.saveCompany(c)
      w.flush()
      return done({ ...ok('Saved.'), data: { savedAt: now, clock: worldTime(now + (p.clockShift ?? 0)).label } })
    }
    case 'decide': {
      // A story choice made in the world. The decision must be open in this chapter.
      const d = decisionById(str(args.id, 60))
      if (!d) return fail('No such decision.')
      const chapter = chapterOf(currentStep(p, c).index).n
      if (!decisionOpen(d, chapter, p.story.flags)) return fail('That choice is not open now.')
      const r = choose(d, str(args.option, 40), p.story.flags, p.storyStats ?? newStats())
      if (!r.ok) return fail(r.msg ?? 'That choice did not work.')
      p.story.flags = r.flags
      p.storyStats = r.stats
      p.cash = Math.round((p.cash + r.cash) * 100) / 100
      if (c && r.companyCash) c.cash = Math.round((c.cash + r.companyCash) * 100) / 100
      // A friend reacts, by name, to what was just chosen. A solo custom character hears it as narration.
      const friendId = companions(p)[0]
      const friendName = friendId ? friendId.charAt(0).toUpperCase() + friendId.slice(1) : ''
      const reaction = r.reaction ? (friendId ? fillFriend(r.reaction, friendName, p.name) : fillFriend(r.reaction, '', p.name).replace(/^:\s*/, '')) : ''
      p.story.flags.lastReaction = reaction
      w.flush()
      return done(ok(r.reaction ? `You chose: ${d.title}` : undefined, { reaction, flags: r.flags, stats: r.stats, feedEnding: r.feedEnding, chapter }))
    }
    case 'boss': {
      // One shared boss system for every big moment in the story.
      const what = str(args.action, 10)
      if (what === 'close') {
        p.boss = null
        return done(ok())
      }
      const fight = p.boss ? bossById(p.boss.id) : bossById(str(args.id, 40))
      if (!fight) return fail('No such moment.')
      const chapter = chapterOf(currentStep(p, c).index).n
      const stats = p.storyStats ?? newStats()
      if (!p.boss) {
        if (what !== 'start') return fail('Start the fight first.')
        if (fight.chapter > chapter) return fail('That moment has not come yet.')
        p.boss = startBoss(fight)
        return done(ok(fight.intro, { boss: p.boss, fight }))
      }
      if (p.boss.id !== fight.id) return fail('Another moment is already open.')
      if (what === 'start') return done(ok(undefined, { boss: p.boss, fight }))
      if (p.boss.over) {
        p.boss = null
        return done(ok())
      }
      const friendId = companions(p)[0]
      const friendName = friendId ? friendId.charAt(0).toUpperCase() + friendId.slice(1) : p.name
      const step = what === 'friend' ? friendAssist(fight, p.boss, friendName) : answerBoss(fight, p.boss, Math.round(num(args.option)), stats, p.story.flags)
      p.boss = step.state
      w.flush()
      if (step.outcome) {
        const o = step.outcome
        const flags = { ...p.story.flags, ...(o.flags ?? {}), [`boss_${fight.id}`]: step.state.over ?? 'draw' }
        p.story.flags = flags
        p.storyStats = { ...stats }
        for (const k of ['runway', 'reputation', 'team', 'quality', 'friends'] as const) {
          const dv = o.stats?.[k]
          if (dv) p.storyStats[k] = Math.max(0, Math.round((p.storyStats[k] + dv) * 10) / 10)
        }
        if (c && (step.state.over === 'lose' || fight.id === 'patent_suit')) {
          // A lost fight hurts the company, not just the player's pride.
          if (step.state.over === 'lose') c.reputation = Math.max(0, c.reputation - 10)
        }
      }
      return done(ok(undefined, { boss: p.boss, line: step.line, good: step.good, over: step.state.over, outcome: step.outcome ?? null }))
    }
    case 'ending': {
      // The run ends on its flags and stats, never on one last button.
      const e = endingFor(p.story.flags, p.storyStats ?? newStats())
      p.story.flags = { ...p.story.flags, ending: e.id }
      p.endingsSeen = [...(p.endingsSeen ?? []).filter((x) => x !== e.id), e.id]
      p.boss = null
      w.savePlayer(p)
      w.flush()
      return done(ok(e.title, { ending: e }))
    }
    case 'gig': {
      // A small personal job: pays a little, takes game hours and costs energy.
      const g = gigById(str(args.job, 30))
      if (!g) return fail('No such job. Open Phone → Gigs.')
      if (g.oncePerDay && p.stats.sellGearDay === day) return fail('You already sold old gear today. Come back tomorrow.')
      if (p.energy < -g.energy) return fail(`You’re too tired for ${g.name.toLowerCase()}. Sleep or eat something first.`)
      p.cash = Math.round((p.cash + g.pay) * 100) / 100
      p.energy = clamp(p.energy + g.energy, 0, 100)
      p.mood = clamp(p.mood + g.mood, 0, 100)
      p.fullness = clamp(p.fullness - 4, 0, 100)
      p.clockShift = (p.clockShift ?? 0) + g.hours * GAME_HOUR_MS
      gainXp(p, g.xp)
      p.stats.gigs = (p.stats.gigs ?? 0) + 1
      if (g.oncePerDay) p.stats.sellGearDay = day
      w.flush()
      return done(ok(`${g.name}: +${money(g.pay)}. ${g.hours}h of game time gone.`, { pay: g.pay, hours: g.hours }))
    }
    case 'quick_loan': {
      // Cash now, paid for with reputation and a favour. One per game day.
      if (p.stats.loanDay === day) return fail('The bank already gave you a quick loan today. Try again tomorrow.')
      p.cash = Math.round((p.cash + QUICK_LOAN.amount) * 100) / 100
      p.storyStats = applyStats(p.storyStats ?? newStats(), { reputation: QUICK_LOAN.reputation })
      p.story.flags.favour_owed = true
      p.stats.loanDay = day
      p.stats.quickLoans = (p.stats.quickLoans ?? 0) + 1
      w.flush()
      return done(ok(`Quick loan: +${money(QUICK_LOAN.amount)}. You owe a favour and ${-QUICK_LOAN.reputation} reputation.`, { amount: QUICK_LOAN.amount }))
    }
    case 'buy': {
      const id = str(args.item, 40)
      const def = itemDef(id)
      if (!def) return fail('Not for sale.')
      const where = str(args.via, 20)
      if (where !== 'phone' && !sells(s.map, id)) return fail('They don’t sell that here.')
      if (where === 'phone' && ![...DELIVERY_MENU, ...AMAZIN_CATALOG].includes(id as never) && !['incorporate', 'campaign_social'].includes(id)) return fail('Not available on the phone.')
      let price = def.price + (where === 'phone' && def.kind === 'food' ? DELIVERY_FEE : 0)
      if (id === 'incorporate' && !c) return fail('Plan your company first.')
      if (id === 'incorporate' && incorporated(c)) return fail(`${c!.name} is already incorporated.`)
      if (def.kind === 'campaign') return fail('Use the campaign planner for that.')
      if (id === 'bail' || id === 'loan_small' || id === 'venture_debt') return fail('Talk to the banker about that.')
      if (id === 'lawsuit_file') return fail('Choose who to sue from your phone (Legal).')
      const err = pay(w, p, c, price, !!def.company)
      if (err) return fail(err)
      // Chapter one: buying anything at the airport counts as learning what things cost here.
      if (s.map === 'sfo') p.story.flags.coffee = 1
      const tier = def.kind === 'laptop' ? Math.max(p.laptop, def.speed ?? 1) : 0
      switch (def.kind) {
        case 'membership':
          p.memberships[id] = { until: day + (def.days ?? 30) }
          break
        case 'wear':
          if (!p.items.some((i) => i.id === id)) p.items.push({ id, qty: 1 })
          p.wearing = p.wearing.filter((x) => itemDef(x)?.wear?.slot !== def.wear!.slot).concat(id)
          w.forgetPeer(p.id)
          break
        case 'laptop':
          p.laptop = id === 'monitor' ? Math.round((p.laptop + 0.15) * 100) / 100 : tier
          break
        case 'vehicle':
          p.vehicle = id
          break
        case 'book':
          gainXp(p, def.xp ?? {})
          break
        case 'stay':
          p.stats.hotelDay = day
          break
        default:
          if (def.keep) {
            const it = p.items.find((i) => i.id === id)
            if (it) it.qty++
            else p.items.push({ id, qty: 1 })
          } else {
            p.energy = clamp(p.energy + (def.energy ?? 0), 0, 100)
            p.fullness = clamp(p.fullness + (def.fullness ?? 0), 0, 100)
            p.mood = clamp(p.mood + (def.mood ?? 0), 0, 100)
            p.health = clamp(p.health + (def.health ?? 0), 0, 100)
            if (def.xp) gainXp(p, def.xp)
          }
      }
      if (id === 'incorporate') {
        c!.log.push({ day, text: `${c!.name} incorporated in Delaware.` })
        gainXp(p, { finance: 40 })
      }
      if (id === 'groceries_week') p.memberships.groceries = { until: day + 7 }
      if (id === 'gym_day' || id === 'climb_day' || id === 'desk_day') p.memberships[id] = { until: day }
      p.stats.spent = (p.stats.spent ?? 0) + price
      price = Math.round(price)
      return done(ok(`${def.name}: ${money(price)}.`))
    }
    case 'use': {
      const id = str(args.item, 40)
      const it = p.items.find((i) => i.id === id)
      const def = itemDef(id)
      if (!it || !def) return fail('You don’t have that.')
      if (def.kind === 'wear') {
        const on = p.wearing.includes(id)
        p.wearing = on ? p.wearing.filter((x) => x !== id) : p.wearing.filter((x) => itemDef(x)?.wear?.slot !== def.wear!.slot).concat(id)
        w.forgetPeer(p.id)
        return done(ok(on ? `Took off ${def.name}.` : `Wearing ${def.name}.`))
      }
      it.qty--
      if (it.qty <= 0) p.items = p.items.filter((i) => i !== it)
      p.energy = clamp(p.energy + (def.energy ?? 0), 0, 100)
      p.fullness = clamp(p.fullness + (def.fullness ?? 0), 0, 100)
      p.mood = clamp(p.mood + (def.mood ?? 0), 0, 100)
      p.health = clamp(p.health + (def.health ?? 0), 0, 100)
      if (id === 'melatonin') p.stats.melatonin = 1
      return done(ok(`${def.name}.`))
    }
    case 'eat_home': {
      if (!p.memberships.groceries) return fail('Your fridge is empty. A week of groceries from Hole Foods or Trader Moe’s fills it.')
      if ((p.stats.lastMeal ?? -99) > now - 4 * 15_000) return fail('You just ate.')
      p.stats.lastMeal = now
      p.fullness = clamp(p.fullness + 45, 0, 100)
      p.mood = clamp(p.mood + 3, 0, 100)
      gainXp(p, { product: 2 })
      return done(ok('You cook something simple. Full again.'))
    }
    case 'sleep': {
      const where = str(args.where, 20)
      const home = !!p.home && (s.map === p.home || (c?.office === s.map && where === 'pod'))
      const shared = (() => {
        const u = w.units.get(s.map)
        return !!u?.tenant?.companyId && u.tenant.companyId === p.companyId
      })()
      const hotel = p.stats.hotelDay === day && buildingOf(s.map)?.kind === 'hotel'
      const bench = where === 'bench'
      if (!home && !shared && !hotel && !bench && !s.map.startsWith('b:hall_of_justice') && where !== 'hospital') return fail('You can only sleep at home (or a hotel you paid for, or a park bench, if you must).')
      const gain = bench ? 35 : p.stats.melatonin ? 100 : 85
      p.stats.melatonin = 0
      p.energy = clamp(Math.max(p.energy, gain), 0, 100)
      p.health = clamp(p.health + (bench ? -3 : 6), 0, 100)
      p.mood = clamp(p.mood + (bench ? -8 : 8), 0, 100)
      p.fullness = clamp(p.fullness - 15, 0, 100)
      p.stats.sleeps = (p.stats.sleeps ?? 0) + 1
      if (home) p.story.flags.slept_home = 1
      // A night in a bed moves the clock seven or eight hours: light, opening hours, the whole city.
      const hours = bench ? 1.5 : 7 + Math.round(Math.random() * 4) / 4
      p.clockShift = (p.clockShift ?? 0) + hours * GAME_HOUR_MS
      return done({ ...ok(bench ? 'You nap on the bench. A seagull watches. Not great sleep.' : 'You sleep well. A new morning.'), data: { hours } })
    }
    case 'work': {
      if (!c) return fail('Plan your company first: sit at a cafe table and choose "Plan my company".')
      if (c.stage === 'dead') return fail(`${c.name} has shut down.`)
      if (now - s.lastWork < 3_000) return fail('Keep going…')
      if (p.energy < 5) return fail('You’re exhausted. Sleep, or get a coffee.')
      s.lastWork = now
      const b = buildingOf(s.map)
      const where: WorkPlace = s.map === c.office || c.extraOffices?.includes(s.map) ? 'office' : s.map === p.home ? 'home' : b?.kind === 'coworking' ? 'coworking' : b?.kind === 'hacker_house' || s.map.startsWith('u:') ? 'hacker_house' : b?.kind === 'cafe' ? 'cafe' : s.map === 'sf' ? 'park' : 'other'
      if (where === 'coworking' && !p.memberships.desk_day && !p.memberships.desk_month) return fail('This is a members-only desk. Buy a day pass at the front desk.')
      const h = founderWorkHour(c, p, where)
      // A coding mini-game: the player sends a score from 0 (sloppy) to 1 (clean). A clean round
      // is a six-hour work stretch; a sloppy one still gives partial progress.
      const rawScore = args.score === undefined ? 1 : Math.max(0, Math.min(1, num(args.score)))
      const scored = args.score !== undefined
      const hours = scored ? 6 : 1
      const qualityMult = scored ? 0.4 + 0.6 * rawScore : 1
      const days = h.days * hours * qualityMult
      if (scored) p.clockShift = (p.clockShift ?? 0) + hours * GAME_HOUR_MS
      const shipped = addProgress(c, days)
      gainXp(p, { engineering: Math.max(4, Math.round((h.xp.engineering ?? 14) * (scored ? 3 : 1) * (0.6 + 0.4 * rawScore))), product: Math.max(2, Math.round((h.xp.product ?? 6) * (scored ? 3 : 1))) })
      p.energy = clamp(p.energy + h.energy * hours, 0, 100)
      p.stats.workHours = (p.stats.workHours ?? 0) + hours
      if (shipped) {
        c.log.push({ day, text: shipped })
        w.toast(p, shipped, 'good')
      }
      w.flush()
      return done(ok(undefined, { progress: c.product.progress, needed: c.product.needed, version: c.product.version, days, hours, score: rawScore }))
    }
    case 'exercise': {
      const kind = str(args.kind, 12)
      const b = buildingOf(s.map)
      if (kind === 'gym' && !(p.memberships.gym_month || p.memberships.gym_day) && b?.kind !== 'hotel') return fail('Members only. Buy a day pass or a membership at the front desk.')
      if (kind === 'climb' && !(p.memberships.climb_month || p.memberships.climb_day)) return fail('Get a day pass at the front desk first.')
      if (p.energy < 15) return fail('Too tired to work out.')
      if ((p.stats.lastWorkout ?? 0) > now - 30_000) return fail('Give your muscles a minute.')
      p.stats.lastWorkout = now
      const fx: Record<string, [number, number, number]> = { gym: [-12, 8, 4], climb: [-14, 12, 3], yoga: [-5, 10, 3], run: [-15, 9, 5], swim: [-18, 14, 4], cold_plunge: [8, 6, 2] }
      const [e, m, hlt] = fx[kind] ?? fx.gym!
      p.energy = clamp(p.energy + e, 0, 100)
      p.mood = clamp(p.mood + m, 0, 100)
      p.health = clamp(p.health + hlt, 0, 100)
      gainXp(p, { charisma: 6, leadership: 3 })
      p.stats.workouts = (p.stats.workouts ?? 0) + 1
      return done(ok(kind === 'swim' ? 'The bay is freezing. You feel incredible.' : kind === 'cold_plunge' ? 'Two minutes at 39°F. Your thoughts are very clear now.' : 'Good workout.'))
    }
    case 'fare': {
      const mode = str(args.mode, 12)
      const tiles = clamp(num(args.tiles), 0, 1200)
      const stops = clamp(num(args.stops), 0, 30)
      const fares: Record<string, number> = {
        bart: str(args.to, 40) === 'sfo' || str(args.from, 40) === 'sfo' ? TRANSIT.bart.sfo : TRANSIT.bart.base + stops * TRANSIT.bart.perStop,
        caltrain: TRANSIT.caltrain.fare,
        ferry: str(args.to, 40).includes('alcatraz') ? TRANSIT.ferry.alcatraz : TRANSIT.ferry.fare,
        cable: TRANSIT.cable.fare,
        waymore: TRANSIT.waymore.base + tiles * TRANSIT.waymore.perTile,
        bike: TRANSIT.bike.perRide,
        scooter: TRANSIT.scooter.unlock + clamp(num(args.minutes), 0, 120) * TRANSIT.scooter.perMinute,
        rideshare: 68,
        intercity: 95,
      }
      const fare = Math.round((fares[mode] ?? 0) * 100) / 100
      if (!fare) return fail('Unknown ride.')
      if (p.cash < fare) return fail(`The fare is ${money(fare)}. You have ${money(p.cash)}.`)
      p.cash = Math.round((p.cash - fare) * 100) / 100
      p.stats.rides = (p.stats.rides ?? 0) + 1
      return done(ok(`${money(fare)}`, { fare }))
    }
    case 'units': {
      const b = buildingById(str(args.building, 60))
      if (!b) return fail('No such building.')
      const out: UnitState[] = []
      for (const u of unitDirectory().values()) if (u.building === b.id) out.push(w.units.get(u.id) ?? { id: u.id, furniture: [] })
      return ok(undefined, out)
    }
    case 'listings': {
      const kind = str(args.kind, 10) === 'office' ? 'office' : 'home'
      const here = s.map === 'sf' ? { x: s.x / TILE, y: s.y / TILE } : (getMap(s.map, ctxFor(w, day))?.world ?? { x: 268, y: 168 })
      const [px, py] = [Math.floor(here.x), Math.floor(here.y)]
      const rows = []
      for (const u of unitDirectory().values()) {
        if (u.npc || w.units.get(u.id)?.tenant) continue
        if ((kind === 'home') !== (u.kind === 'home' || u.kind === 'room')) continue
        const b = buildingById(u.building)!
        if (b.map !== 'sf') continue
        rows.push({ id: u.id, label: u.label, building: b.name, buildingId: b.id, district: b.district, rent: u.rent, size: u.size, capacity: u.capacity, dist: Math.round(Math.hypot((b.door?.x ?? b.x) - px, (b.door?.y ?? b.y) - py)), x: b.door?.x ?? b.x, y: b.door?.y ?? b.y })
      }
      rows.sort((a, b) => a.dist - b.dist)
      return ok(undefined, rows.slice(0, 40))
    }
    case 'lease': {
      const id = str(args.unit, 80)
      const u = unitDirectory().get(id)
      if (!u) return fail('No such unit.')
      if (u.npc) return fail('Someone already lives there.')
      const st = w.units.get(id)
      if (st?.tenant) return fail(`${st.tenant.company ?? st.tenant.name} already rents it.`)
      const office = u.kind === 'office'
      if (office && !c) return fail('Offices are leased by companies. Plan your company first.')
      if (office && c!.office && (c!.extraOffices?.length ?? 0) >= 5) return fail(`${c!.name} already leases six suites.`)
      if (!office && p.home) return fail('You already have a home. Move out first (phone → Home).')
      const deposit = u.rent * 2
      const err = pay(w, p, c, deposit, office)
      if (err) return fail(`Move-in costs ${money(deposit)} (first month and deposit). ${err}`)
      const state: UnitState = { id, tenant: { id: p.id, name: p.name, company: c?.name, companyId: c?.id }, furniture: st?.furniture ?? [], rent: u.rent }
      // A home comes with its beds built in (see maps.unit): no air mattress to count twice.
      if (office && !state.furniture.length) state.furniture = [{ kind: 'desk', x: 2, y: 4, variant: 1 }, { kind: 'desk', x: 5, y: 4, variant: 1 }, { kind: 'whiteboard', x: 3, y: 1 }]
      w.saveUnit(state)
      if (office && c!.office) {
        c!.extraOffices = [...(c!.extraOffices ?? []), id]
        c!.rent += u.rent
        c!.seats += u.capacity
        c!.log.push({ day, text: `${c!.name} expanded into ${u.label}, ${buildingById(u.building)?.name}.` })
      } else if (office) {
        c!.office = id
        c!.rent = u.rent
        c!.seats = u.capacity
        c!.log.push({ day, text: `${c!.name} moved into ${u.label}, ${buildingById(u.building)?.name}.` })
        w.addNews(`${c!.name} opens an office at ${buildingById(u.building)?.name}`, 'world')
      } else p.home = id
      w.broadcast({ t: 'unit', unit: state })
      return done(ok(`Welcome home${office ? ' to the office' : ''}! ${money(u.rent)} a month.`))
    }
    case 'unlease': {
      const id = str(args.unit, 80)
      const st = w.units.get(id)
      if (!st?.tenant) return fail('Nobody rents that.')
      const office = id.startsWith('s:')
      if (office ? st.tenant.companyId !== p.companyId : st.tenant.id !== p.id) return fail('That isn’t yours.')
      const state: UnitState = { id, furniture: [] }
      w.saveUnit(state)
      if (office && c) {
        const info = unitDirectory().get(id)
        c.rent = Math.max(0, c.rent - (st.rent ?? info?.rent ?? 0))
        c.seats = Math.max(0, c.seats - (info?.capacity ?? 0))
        if (c.office === id) c.office = c.extraOffices?.shift() ?? null
        else c.extraOffices = (c.extraOffices ?? []).filter((x) => x !== id)
      } else p.home = null
      w.broadcast({ t: 'unit', unit: state })
      return done(ok('Moved out. The furniture went to a stoop on Valencia St.'))
    }
    case 'furnish': {
      const id = str(args.unit, 80)
      const st = w.units.get(id)
      if (!st?.tenant) return fail('Rent it first.')
      const office = id.startsWith('s:')
      if (st.tenant.id !== p.id && !(st.tenant.companyId && st.tenant.companyId === p.companyId)) return fail('You can only decorate your own place.')
      const k = objectKind(str(args.kind, 40))
      if (!k || k.price === undefined) return fail('That isn’t for sale.')
      if (st.furniture.length >= 120) return fail('There’s no more room.')
      const x = Math.round(num(args.x))
      const y = Math.round(num(args.y))
      const map = getMap(id, ctxFor(w, day))
      if (!map) return fail('No such place.')
      const wall = !!k.tags?.includes('wall')
      if (wall) {
        if (x < 1 || x + k.foot[0] > map.w - 1) return fail('It doesn’t fit there.')
      } else
        for (let yy = y; yy < y + k.foot[1]; yy++)
          for (let xx = x; xx < x + k.foot[0]; xx++) if (map.cells[yy * map.w + xx] !== Cell.Open || yy >= map.h - 1) return fail('Something’s in the way.')
      const err = pay(w, p, c, k.price, office)
      if (err) return fail(err)
      st.furniture.push({ kind: k.id, x, y: wall ? 1 : y, variant: Math.max(0, Math.min(9, Math.round(num(args.variant)))) })
      w.saveUnit(st)
      w.broadcast({ t: 'unit', unit: st })
      p.mood = clamp(p.mood + (k.comfort ?? 1), 0, 100)
      if (office && c) c.morale = clamp(c.morale + (k.comfort ?? 1) * 0.5, 0, 100)
      return done(ok(`${k.name} delivered from Fjord.`))
    }
    case 'unfurnish': {
      const id = str(args.unit, 80)
      const st = w.units.get(id)
      if (!st?.tenant || (st.tenant.id !== p.id && st.tenant.companyId !== p.companyId)) return fail('Not yours.')
      const i = Math.round(num(args.index))
      const f = st.furniture[i]
      if (!f) return fail('Nothing there.')
      st.furniture.splice(i, 1)
      const k = objectKind(f.kind)
      const refund = Math.round((k?.price ?? 0) * 0.4)
      if (id.startsWith('s:') && c) c.cash += refund
      else p.cash += refund
      w.saveUnit(st)
      w.broadcast({ t: 'unit', unit: st })
      return done(ok(`Sold it on Craigsmist for ${money(refund)}.`))
    }
    case 'company_create': {
      if (c) return fail(`You already run ${c.name}. One company per character: make a new character to start another.`)
      const name = str(args.name, 40)
      const oneLiner = str(args.oneLiner, 140)
      const idea = str(args.idea, 2000)
      if (name.length < 2 || oneLiner.length < 8 || idea.length < 20) return fail('Give it a name, a one-liner and a few sentences about the idea.')
      if ([...w.companies.values()].some((x) => x.name.toLowerCase() === name.toLowerCase() && x.stage !== 'dead')) return fail('A company with that name already exists in this world.')
      if (!aiAllowed(s, p)) return fail('The judge needs a minute.')
      s.busy = true
      const thesis = await judgeIdea(name, oneLiner, idea).finally(() => (s.busy = false))
      const co = newCompany(`c_${crypto.randomUUID().slice(0, 10)}`, p, name, oneLiner, idea, thesis, day)
      w.companies.set(co.id, co)
      p.companyId = co.id
      p.stats.founded = day
      gainXp(p, { product: 40, leadership: 20 })
      w.saveCompany(co)
      w.addNews(`${p.name} founds ${co.name}: ${co.oneLiner}`, 'world')
      w.savePlayer(p)
      w.sendMe(p)
      w.sendCompany(co)
      return ok('Founded.', { thesis })
    }
    case 'company_join': {
      if (c) return fail('You already have a company.')
      const code = str(args.code, 10).toUpperCase()
      const co = [...w.companies.values()].find((x) => x.inviteCode === code && x.stage !== 'dead')
      if (!co) return fail('No company with that invite code.')
      if (co.founders.length >= 4) return fail(`${co.name} already has four founders.`)
      co.founders.push(p.id)
      co.founderNames.push(p.name)
      co.log.push({ day, text: `${p.name} joined as a cofounder.` })
      p.companyId = co.id
      w.addNews(`${p.name} joins ${co.name} as a cofounder`, 'hire')
      w.saveCompany(co)
      w.savePlayer(p)
      w.sendMe(p)
      w.sendCompany(co)
      return ok(`Welcome to ${co.name}!`)
    }
    case 'fund': {
      if (!c) return fail('No company.')
      const amount = Math.round(clamp(num(args.amount), 0, 10_000_000))
      if (amount < 100) return fail('Put in at least $100.')
      if (p.cash < amount) return fail(`You only have ${money(p.cash)}.`)
      p.cash -= amount
      c.cash += amount
      c.log.push({ day, text: `${p.name} put ${money(amount)} of savings into ${c.name}.` })
      return done(ok(`${money(amount)} moved into ${c.name}.`))
    }
    case 'salary': {
      if (!c) return fail('No company.')
      p.salary = clamp(Math.round(num(args.amount) / 1000) * 1000, 0, 400_000)
      return done(ok(`Your salary is now ${money(p.salary)} a year.`))
    }
    case 'plan': {
      if (!c) return fail('No company yet.')
      const focus = ['product', 'sales', 'marketing', 'fundraising', 'hiring'].includes(str(args.focus, 20)) ? str(args.focus, 20) : 'product'
      const text = str(args.text, 1500)
      if (text.length < 15) return fail('Write down the plan: priorities, owners, what success looks like.')
      if (c.focus && c.focus.until > day && (p.stats.lastPlan ?? 0) > now - 60_000) return fail('You just had a planning meeting.')
      if (!aiAllowed(s, p)) return fail('Take a breath first.')
      p.stats.lastPlan = now
      const j = await judge('plan', `Focus chosen: ${focus}. Team: ${c.employees.map((e) => e.title).join(', ') || 'just founders'}.`, text, c)
      c.focus = { area: focus, until: day + 5, boost: 1 + j.score / 200 }
      c.morale = clamp(c.morale + (j.score - 40) / 8, 0, 100)
      gainXp(p, { leadership: 20 + j.score / 4, product: 10 })
      c.log.push({ day, text: `Planning meeting (${focus}): ${j.headline}` })
      return done(ok(j.headline, j))
    }
    case 'launch': {
      if (!c) return fail('No company yet.')
      if (c.product.launched) return fail('Already launched. Ship v2 and announce it with a campaign.')
      if (c.product.version < 1) return fail(`The first version isn’t ready: ${Math.round((c.product.progress / c.product.needed) * 100)}% built.`)
      const text = str(args.text, 1500)
      if (text.length < 20) return fail('Write a real launch post.')
      if (!aiAllowed(s, p)) return fail('One moment.')
      const j = await judge('launch', `Launching on Product Hunted and Hacker Gnus. Quality ${Math.round(c.product.quality)}/100.`, text, c)
      c.product.launched = true
      c.product.launchDay = day
      c.stage = 'launched'
      const burst = Math.round((j.score / 100) ** 2 * (c.thesis.customer === 'consumer' ? 900 : c.thesis.customer === 'developer' ? 500 : 60) * (0.5 + c.thesis.score / 100))
      c.users += burst
      c.hype = clamp(c.hype + j.score / 2.5, 0, 100)
      c.reputation = clamp(c.reputation + j.score / 10, 0, 100)
      gainXp(p, { marketing: 30 + j.score / 3, product: 20 })
      c.log.push({ day, text: `Launched! ${j.headline} (+${burst} users)` })
      w.addNews(`${c.name} launches: ${j.headline}`, 'launch')
      return done(ok(j.headline, { ...j, burst }))
    }
    case 'campaign': {
      if (!c) return fail('No company yet.')
      const id = str(args.channel, 30)
      const def = itemDef(id)
      if (!def || def.kind !== 'campaign') return fail('Pick a channel.')
      if (!c.product.launched) return fail('Launch first: ads for a product nobody can use burn money.')
      const text = str(args.text, 600)
      if (text.length < 8) return fail('What does the ad say?')
      const err = pay(w, p, c, def.price, true)
      if (err) return fail(err)
      if (!aiAllowed(s, p)) return fail('One moment.')
      const j = await judge('campaign', `Channel: ${def.name}. Budget ${money(def.price)}.`, text, c)
      const consumer = c.thesis.customer === 'consumer' || c.thesis.customer === 'developer'
      const reach = Math.round((def.price / (id === 'campaign_billboard' ? 25 : 12)) * (j.score / 60) * (consumer ? 1 : 0.35))
      c.marketing = { budget: 0, reach: Math.max(c.marketing.until >= day ? c.marketing.reach : 0, reach), until: day + (id === 'campaign_billboard' ? 14 : 7) }
      c.hype = clamp(c.hype + j.score / (id === 'campaign_pr' ? 3 : 8), 0, 100)
      if (!consumer) c.pipeline += Math.round(j.score / 20)
      gainXp(p, { marketing: 25 + j.score / 4 })
      c.log.push({ day, text: `${def.name}: ${j.headline}` })
      if (id === 'campaign_billboard') w.addNews(`${c.name} puts up a billboard on the 101: "${text.slice(0, 60)}"`, 'world')
      return done(ok(j.headline, j))
    }
    case 'post': {
      const text = str(args.text, 280)
      if (text.length < 3) return fail('Say something.')
      if ((p.stats.lastPost ?? 0) > now - 20_000) return fail('Don’t be that person who posts every minute.')
      if (!aiAllowed(s, p)) return fail('One moment.')
      p.stats.lastPost = now
      const j = await judge('post', `Rivals: ${c?.competitors.map((r) => r.name).join(', ') || 'none'}.`, text, c)
      if (c) {
        c.hype = clamp(c.hype + (j.score - 45) / 6, 0, 100)
        for (const r of c.competitors) if (text.toLowerCase().includes(r.name.toLowerCase())) r.share = Math.max(0.01, r.share - j.score / 2000)
      }
      // Naming another player's company: a good dunk costs them hype, and they hear about it.
      for (const other of w.companies.values()) {
        if (other.id === c?.id || other.stage === 'dead' || other.name.length < 3) continue
        if (!new RegExp(`\\b${other.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) continue
        if (j.score > 50) other.hype = clamp(other.hype - (j.score - 50) / 4, 0, 100)
        w.saveCompany(other)
        w.sendCompany(other)
        for (const f of other.founders) {
          const fp = w.players.get(f)
          if (fp) w.toast(fp, `${p.name} posted about ${other.name} on Y: “${text.slice(0, 90)}”`, j.score > 50 ? 'bad' : 'info')
        }
        if (j.score > 75) w.addNews(`${p.name}${c ? ` of ${c.name}` : ''} dunks on ${other.name}: “${text.slice(0, 70)}”`, 'rival')
      }
      gainXp(p, { marketing: 8, charisma: 5 })
      return done(ok(j.headline, j))
    }
    case 'talk': {
      const key = str(args.npc, 120)
      const opening = args.open === true
      const said = opening ? '' : str(args.text, 600)
      if (!said && !opening) return fail('Say something.')
      const npc = resolveNpc(w, s, p, key)
      if (!npc) return fail('They’re not here anymore.')
      const partnerKey = str(args.partner, 120)
      const partner = partnerKey ? resolveNpc(w, s, p, partnerKey) ?? undefined : undefined
      const owner = w.owner(p)
      const memory: NpcMemory = w.memory(owner, key) ?? { met: 0, trust: 35 + npc.personality.warmth * 2, notes: [], deals: [], history: [] }
      if (!aiAllowed(s, p) && aiAvailable()) return fail(`${npc.name.split(' ')[0]} is waiting for you to slow down.`)
      const place = str(args.place, 120) || 'San Francisco'
      const situation = str(args.situation, 200)
      const news = w.news.slice(-6).map((n) => n.text)
      const res = await talk({ npc, memory, player: p, company: c, place, situation, said, partner, opening, news })
      if (opening) {
        // They spoke first: remember what they said, nothing else changes yet.
        memory.met++
        memory.history.push({ who: 'npc', text: res.reply })
        if (memory.history.length > 16) memory.history.splice(0, memory.history.length - 16)
        w.saveMemory(owner, key, memory)
        return done(ok(undefined, { reply: res.reply, mood: res.mood, choices: res.choices, interest: res.interest, trust: memory.trust, byModel: !!res.byModel }))
      }
      if (memory.met === 0) memory.met = 1
      memory.trust = clamp(memory.trust + res.trustDelta, 0, 100)
      memory.history.push({ who: 'player', text: said }, { who: 'npc', text: res.reply })
      if (memory.history.length > 16) memory.history.splice(0, memory.history.length - 16)
      if (res.note) memory.notes.push(res.note)
      if (memory.notes.length > 8) memory.notes.shift()
      gainXp(p, { [res.skill]: Math.round(4 + res.quality / 8), charisma: 2 })
      if (!p.contacts.some((x) => x.key === key)) {
        p.contacts.push({ key, name: npc.name, role: npc.title, where: place, met: day })
        if (p.contacts.length > 200) p.contacts.shift()
        p.stats.met = (p.stats.met ?? 0) + 1
      }
      // Turn the character's decision into something the player can accept.
      let deal: Deal | null = null
      let note: string | undefined
      const act = res.action ?? { type: 'none' }
      const saidLower = said.toLowerCase()
      const strongInvest = /\b(invest|investor|raise|funding|fund|check|round|term sheet|valuation)\b/.test(saidLower)
      const strongHire = /\b(join|hiring|hire|job|work for|work with|come work|position|role|open to work)\b/.test(saidLower)
      const investIntent = act.type === 'offer_invest' || (npc.investor !== null && (strongInvest || /\bpitch\b/.test(saidLower))) || (npc.investor === null && strongInvest)
      const hireIntent = act.type === 'offer_join' || (npc.hire !== null && (strongHire || /\bjoin\b/.test(saidLower))) || (npc.hire === null && strongHire)
      let handleInvest = npc.investor !== null ? investIntent : investIntent
      let handleHire = npc.hire !== null ? hireIntent : hireIntent
      if (npc.investor && npc.hire) {
        if (strongInvest) { handleInvest = true; handleHire = false }
        else if (strongHire) { handleHire = true; handleInvest = false }
      }
      // A low first offer can be negotiated up to a better second offer.
      const existingInvest = p.offers.find((o) => o.kind === 'invest' && o.from.key === key && o.expires >= day)
      const wantsMore = /\b(too low|lowball|counter|more|higher|bump|up the|raise the)\b/.test(saidLower)
      if (handleInvest && existingInvest && wantsMore && c) {
        const improved = improvedInvestOffer(existingInvest, npc, c!)
        if (improved.improved) {
          deal = { id: dealId(), kind: 'invest', from: { key, name: npc.name, role: npc.title }, amount: improved.amount, terms: improved.terms, note: 'Improved offer after your counter', expires: day + 3, data: res.liedAbout ? { fraud: res.liedAbout } : undefined }
          note = `${npc.name.split(' ')[0]} came back with a better offer: ${money(improved.amount)} at ${money(improved.terms)} post-money.`
        } else {
          note = `${npc.name.split(' ')[0]} says that is already their top cheque of ${money(existingInvest.amount)}.`
        }
        handleInvest = false
      }
      if (handleInvest) {
        if (!npc.investor) note = 'They are not an investor. Try a cyan INVESTOR spot on the map.'
        else if (!c) note = 'You need a company before anyone can invest.'
        else {
          const check = evaluateInvest(npc, p, c)
          if (!check.ok) note = check.reasons.join(' ')
          else {
            const quality = pitchQuality(said, npc)
            if (quality < PITCH_MIN_QUALITY && act.type !== 'offer_invest') {
              note = `Pitch a little more: mention your real traction and what you need. (Pitch score ${quality}/100, need ${PITCH_MIN_QUALITY}.)`
            } else {
              const [lo, hi] = npc.investor.check
              const amount = Math.round(clamp(num(act.amount) || firstInvestAmount(npc, c), lo, hi) / 1000) * 1000
              const valuation = fairInvestValuation(npc, c, amount)
              const terms = Math.max(valuation, amount * 4)
              deal = { id: dealId(), kind: 'invest', from: { key, name: npc.name, role: npc.title }, amount, terms, note: act.reason ?? 'Investment', expires: day + 3, data: res.liedAbout ? { fraud: res.liedAbout } : undefined }
            }
          }
        }
      } else if (handleHire) {
        if (!npc.hire) note = 'They are not looking for work. Try a pink HIRE spot on the map.'
        else if (!c) note = 'You need a company before anyone can hire.'
        else {
          const check = evaluateHire(npc, p, c)
          if (!check.ok) note = check.reasons.join(' ')
          else {
            const ask = npc.hire.salary
            const salary = Math.round(clamp(num(act.salary) || ask, ask * 0.75, ask * 1.3) / 1000) * 1000
            const equity = Math.round(clamp(num(act.equity) || 0.5, 0, 6) * 100) / 100
            deal = { id: dealId(), kind: 'hire', from: { key, name: npc.name, role: npc.title }, amount: salary, terms: equity, note: `Wants to join as ${npc.hire.as}`, expires: day + 3 }
          }
        }
      } else if (act.type === 'offer_buy') {
        if (!c?.product.launched) note = 'They’d buy, but your product isn’t live yet.'
        else if (npc.buyer) {
          const consumer = c.thesis.customer === 'consumer' || c.thesis.customer === 'developer'
          const cap = consumer ? c.thesis.price * 4 : Math.max(c.thesis.price * 0.3, npc.buyer.decider ? npc.buyer.budget : 0)
          if (!npc.buyer.decider && !consumer) note = 'They like it, but their boss decides. Ask for an intro.'
          else {
            const amount = Math.round(clamp(num(act.amount) || c.thesis.price, Math.min(c.thesis.price, cap) * 0.3, Math.max(c.thesis.price * 0.3, Math.min(cap, c.thesis.price * 2.5))))
            deal = { id: dealId(), kind: 'buy', from: { key, name: npc.name, role: npc.title }, amount, terms: 0, note: act.reason ?? 'Customer', expires: day + 3, data: res.liedAbout ? { fraud: res.liedAbout } : undefined }
          }
        }
      } else if (act.type === 'intro') {
        const desc = str(act.introTo, 120)
        if (desc && p.scouting.length < 12) {
          const person = await findPerson(desc, c)
          const spot = placeFor(person.place, p, s)
          if (spot) {
            const n = (p.stats.scouted ?? 0) + 1
            p.stats.scouted = n
            const sk = `x|${p.id}|${n}`
            p.scouting.push({ key: sk, desc: `${person.title}|${person.industry}`, map: spot.map, x: spot.x, y: spot.y, until: day + 3 })
            note = `${npc.name.split(' ')[0]} introduced you to ${person.title}. They’re at ${spot.label}: check your phone's contacts.`
          }
        }
      } else if (act.type === 'call_security' && s.map !== 'sf') {
        note = 'Security walks you out.'
      }
      if (deal) {
        p.offers = p.offers.filter((o) => o.expires >= day && !(o.from.key === key && o.kind === deal.kind)).concat(deal)
        memory.deals.push(`${deal.kind} offered`)
      }
      w.saveMemory(owner, key, memory)
      return done(ok(undefined, { reply: res.reply, mood: res.mood, choices: res.choices, interest: res.interest, trust: memory.trust, byModel: !!res.byModel, deal, note, liedAbout: res.liedAbout, kicked: act.type === 'call_security', profile: { name: npc.name, title: npc.title, age: npc.age, netWorth: npc.netWorth, income: npc.income, smarts: npc.smarts, investor: npc.investor, buyer: npc.buyer, hire: npc.hire, quirk: npc.quirk, interests: npc.interests } }))
    }
    case 'dinner': {
      const key = str(args.npc, 120)
      const npc = resolveNpc(w, s, p, key)
      if (!npc) return fail('They’re not here anymore.')
      const owner = w.owner(p)
      const memory: NpcMemory = w.memory(owner, key) ?? { met: 1, trust: 40, notes: [], deals: [], history: [] }
      if (memory.notes.some((n) => n === `dinner day ${day}`)) return fail('You already had dinner today. Twice would be weird.')
      const price = 760
      if (p.cash < price) return fail(`Dinner for two at Menu is ${money(price)}. You have ${money(p.cash)}.`)
      p.cash -= price
      memory.trust = clamp(memory.trust + 22, 0, 100)
      memory.notes.push(`dinner day ${day}`)
      memory.history.push({ who: 'player', text: '(We had a long dinner together at Menu, a tasting menu, wine, real talk about the company.)' }, { who: 'npc', text: 'That was a great dinner. I feel like I get what you are building now.' })
      w.saveMemory(owner, key, memory)
      gainXp(p, { fundraising: 35, charisma: 15 })
      p.fullness = clamp(p.fullness + 70, 0, 100)
      p.mood = clamp(p.mood + 12, 0, 100)
      return done(ok(`Dinner with ${npc.name.split(' ')[0]} at Menu: ${money(price)}. Trust is up.`, { trust: memory.trust }))
    }
    case 'offer': {
      const id = str(args.id, 20)
      const answer = str(args.answer, 10)
      const d = p.offers.find((o) => o.id === id)
      if (!d) return fail('That offer is gone.')
      p.offers = p.offers.filter((o) => o !== d)
      if (answer !== 'accept') return done(ok('Declined.'))
      if (!c) return fail('No company.')
      if (d.expires < day) return done(fail('That offer expired.'))
      let employee: Employee | undefined
      if (d.kind === 'hire') {
        const bias = { owner: w.owner(p), industries: c.thesis.industries }
        const npc = npcCache.get(`${bias.owner}|${d.from.key}`) ?? generateNpc(d.from.key, { role: 'engineer' })
        if (c.employees.some((e) => e.key === d.from.key)) return done(fail(`${d.from.name} already works for you.`))
        employee = employeeFrom(npc, d.amount, d.terms, day)
      }
      const line = applyDeal(c, d, day, employee)
      if (d.data?.fraud) {
        c.fraud = clamp(c.fraud + 18 + d.amount / 200_000, 0, 100)
        c.log.push({ day, text: `You told ${d.from.name} something that wasn’t true (${String(d.data.fraud).slice(0, 80)}).` })
      }
      c.log.push({ day, text: line })
      if (d.kind === 'invest') {
        gainXp(p, { fundraising: 60 + d.amount / 20_000 })
        w.addNews(`${c.name} raises ${money(d.amount)} from ${d.from.name}`, 'raise')
      } else if (d.kind === 'buy') gainXp(p, { sales: 40 })
      else if (d.kind === 'hire') {
        gainXp(p, { leadership: 40 })
        w.addNews(`${d.from.name} joins ${c.name} as ${employee?.title}`, 'hire')
      }
      return done(ok(line))
    }
    case 'fire': {
      if (!c) return fail('No company.')
      const e = c.employees.find((x) => x.key === str(args.key, 120))
      if (!e) return fail('They don’t work here.')
      const severance = Math.round(e.salary / 12)
      c.cash -= severance
      c.employees = c.employees.filter((x) => x !== e)
      c.morale = clamp(c.morale - 8, 0, 100)
      c.log.push({ day, text: `${e.name} was let go (${money(severance)} severance).` })
      return done(ok(`${e.name} has left the building.`))
    }
    case 'raise_pay': {
      if (!c) return fail('No company.')
      const e = c.employees.find((x) => x.key === str(args.key, 120))
      if (!e) return fail('They don’t work here.')
      const pct = clamp(num(args.pct), 0, 30)
      e.salary = Math.round((e.salary * (1 + pct / 100)) / 1000) * 1000
      e.morale = clamp(e.morale + pct * 1.5, 0, 100)
      return done(ok(`${e.name} now makes ${money(e.salary)}.`))
    }
    case 'sue': {
      if (!c) return fail('No company.')
      const target = str(args.company, 60)
      if (target) {
        // Another player's company: both sides get the case and both may argue.
        const other = w.companies.get(target)
        if (!other || other.stage === 'dead' || other.id === c.id) return fail('Sue whom?')
        const claim = str(args.claim, 200) || 'unfair competition'
        if (c.lawsuits.some((l) => l.vs === other.id && l.status === 'filed')) return fail(`You’re already in court with ${other.name}.`)
        const err = pay(w, p, c, 15_000, true)
        if (err) return fail(err)
        const id = Math.random().toString(36).slice(2, 9)
        const damages = Math.round(Math.max(0, other.cash) * 0.1)
        c.lawsuits.push({ id, plaintiff: c.name, defendant: other.name, claim, damages, hearing: day + 2, status: 'filed', ours: 'plaintiff', vs: other.id, statements: {} })
        other.lawsuits.push({ id, plaintiff: c.name, defendant: other.name, claim, damages, hearing: day + 2, status: 'filed', ours: 'defendant', vs: c.id, statements: {} })
        other.log.push({ day, text: `${c.name} sued ${other.name} for ${claim}. Hearing in 2 days at the Hall of Justice: show up and argue.` })
        w.saveCompany(other)
        w.sendCompany(other)
        for (const f of other.founders) {
          const fp = w.players.get(f)
          if (fp) w.toast(fp, `${c.name} is suing you for ${claim}. Hearing in 2 days at the Hall of Justice.`, 'bad')
        }
        w.addNews(`${c.name} sues ${other.name} for ${claim}`, 'lawsuit')
        return done(ok(`Filed against ${other.name}. Hearing in 2 days at the Hall of Justice. They can argue too.`))
      }
      const rival = c.competitors.find((r) => r.name === str(args.rival, 60))
      if (!rival) return fail('Sue whom?')
      const claim = str(args.claim, 200) || 'unfair competition'
      if (c.lawsuits.some((l) => l.defendant === rival.name && l.status === 'filed')) return fail('You’re already suing them.')
      const err = pay(w, p, c, 15_000, true)
      if (err) return fail(err)
      c.lawsuits.push({ id: Math.random().toString(36).slice(2, 9), plaintiff: c.name, defendant: rival.name, claim, damages: Math.round(rival.cash * 0.2), hearing: day + 2, status: 'filed', ours: 'plaintiff' })
      w.addNews(`${c.name} sues ${rival.name} for ${claim}`, 'lawsuit')
      return done(ok(`Filed. The hearing is in 2 days at the Hall of Justice. Bring your best argument.`))
    }
    case 'court': {
      if (!s.map.startsWith('b:hall_of_justice')) return fail('Court is at the Hall of Justice, 850 Bryant.')
      const text = str(args.text, 1500)
      if (text.length < 20) return fail('Make your argument.')
      if (!aiAllowed(s, p)) return fail('The court is in recess. One minute.')
      if (p.jail?.court) {
        const j = await judge('court', `Criminal hearing: ${p.jail.charge}. The player is the defendant. Company fraud risk ${c?.fraud ?? 0}/100 (higher means they really did lie).`, text, c)
        const guilty = j.score < 45 + (c?.fraud ?? 0) / 3
        if (guilty) {
          p.jail = { ...p.jail, court: false, until: day + 3 }
          if (c) c.cash -= Math.round(Math.max(50_000, c.raised * 0.1))
          w.addNews(`${p.name} found guilty of ${p.jail.charge}`, 'jail')
          return done(ok(`Guilty. ${j.summary} Three more days inside, and a fine for the company.`, j))
        }
        p.jail = null
        if (c) c.fraud = Math.round(c.fraud * 0.6)
        return done(ok(`Not guilty. ${j.summary} You walk out into the fog, free.`, j))
      }
      const suit = c?.lawsuits.find((l) => l.status === 'filed' && l.hearing <= day)
      if (!suit || !c) return fail('No hearing for you today.')
      if (suit.vs) {
        const other = w.companies.get(suit.vs)
        const theirs = other?.lawsuits.find((l) => l.id === suit.id)
        suit.statements = { ...suit.statements, [suit.ours]: text }
        if (theirs) theirs.statements = { ...theirs.statements, [suit.ours]: text }
        const otherSide = suit.ours === 'plaintiff' ? 'defendant' : 'plaintiff'
        const theyArgued = !!suit.statements?.[otherSide]
        if (!theyArgued && day <= suit.hearing && other) {
          if (other) w.saveCompany(other)
          return done(ok(`Your argument is on the record. The judge rules when ${other.name} argues, or tomorrow if they don't show.`))
        }
        const record = `Plaintiff ${suit.plaintiff} argued: ${suit.statements?.plaintiff ?? '(did not appear)'}\n\nDefendant ${suit.defendant} argued: ${suit.statements?.defendant ?? '(did not appear)'}`
        const j = await judge('court', `Civil case between two companies: ${suit.plaintiff} v. ${suit.defendant}, claim: ${suit.claim}, damages sought ${money(suit.damages)}. Score 50+ means the PLAINTIFF wins. Weigh both arguments.`, record, c)
        const plaintiffWins = j.score >= 50
        const pCo = suit.ours === 'plaintiff' ? c : other
        const dCo = suit.ours === 'plaintiff' ? other : c
        const owed = plaintiffWins && dCo ? Math.min(suit.damages, Math.max(0, Math.round(dCo.cash * 0.25))) : 0
        if (pCo && dCo && owed) {
          pCo.cash += owed
          dCo.cash -= owed
        }
        for (const co of [pCo, dCo]) {
          if (!co) continue
          const l = co.lawsuits.find((x) => x.id === suit.id)
          if (l) l.status = plaintiffWins ? (l.ours === 'plaintiff' ? 'won' : 'lost') : l.ours === 'plaintiff' ? 'lost' : 'dismissed'
          co.log.push({ day, text: `Judgment in ${suit.plaintiff} v. ${suit.defendant}: ${plaintiffWins ? `${suit.plaintiff} wins ${money(owed)}` : 'case dismissed'}. ${j.summary}` })
          w.saveCompany(co)
          w.sendCompany(co)
        }
        w.addNews(`${suit.plaintiff} v. ${suit.defendant}: ${plaintiffWins ? suit.plaintiff : suit.defendant} wins${owed ? ` ${money(owed)}` : ''}`, 'lawsuit')
        const won = plaintiffWins === (suit.ours === 'plaintiff')
        return done(ok(`${won ? 'You won.' : 'You lost.'} ${j.summary}`, j))
      }
      const j = await judge('court', `Civil case: ${suit.plaintiff} v. ${suit.defendant}, claim: ${suit.claim}, damages sought ${money(suit.damages)}. The player is the ${suit.ours}.`, text, c)
      const win = j.score >= 50
      suit.status = win ? (suit.ours === 'plaintiff' ? 'won' : 'dismissed') : suit.ours === 'plaintiff' ? 'lost' : 'lost'
      if (suit.ours === 'plaintiff' && win) {
        c.cash += suit.damages
        const rv = c.competitors.find((r) => r.name === suit.defendant)
        if (rv) rv.share = Math.max(0.01, rv.share / 2)
      }
      if (suit.ours === 'defendant' && !win) c.cash -= suit.damages
      w.addNews(`${suit.plaintiff} v. ${suit.defendant}: ${win === (suit.ours === 'plaintiff') ? suit.plaintiff : suit.defendant} wins`, 'lawsuit')
      return done(ok(`${win ? 'You won.' : 'You lost.'} ${j.summary}`, j))
    }
    case 'bail': {
      if (!p.jail) return fail('You’re not in jail.')
      if (p.cash < p.jail.bail) return fail(`Bail is ${money(p.jail.bail)}. You have ${money(p.cash)}.`)
      p.cash -= p.jail.bail
      p.jail = null
      return done(ok('Bail paid. Your hearing will be scheduled... eventually. Try not to lie to investors again.'))
    }
    case 'find_person': {
      const desc = str(args.desc, 300)
      if (desc.length < 6) return fail('Describe who you’re looking for.')
      if (p.cash < 30) return fail('LinkedOut Premium costs $30.')
      if (p.scouting.filter((x) => x.until >= day).length >= 6) return fail('Go meet the people you already found first.')
      if (!aiAllowed(s, p)) return fail('One moment.')
      p.cash -= 30
      const person = await findPerson(desc, c)
      const spot = placeFor(person.place, p, s)
      if (!spot) return done(fail('Nobody like that is around right now.'))
      const n = (p.stats.scouted ?? 0) + 1
      p.stats.scouted = n
      const key = `x|${p.id}|${n}`
      p.scouting = p.scouting.filter((x) => x.until >= day).concat({ key, desc: `${person.title}|${person.industry}`, map: spot.map, x: spot.x, y: spot.y, until: day + 3 })
      return done(ok(`Found: ${person.title}. ${person.why} They’re at ${spot.label}.`, { key, ...spot }))
    }
    case 'loan': {
      if (!c) return fail('Banks lend to companies.')
      if (!buildingOf(s.map) || buildingOf(s.map)!.kind !== 'bank') return fail('Visit a bank.')
      const venture = str(args.kind, 10) === 'venture'
      const amount = venture ? Math.round(c.raised / 3 / 10_000) * 10_000 : 50_000
      if (venture && c.raised < 1_000_000) return fail('Venture debt needs a priced round first.')
      if (c.log.some((l) => l.text.startsWith('DEBT:'))) return fail('Pay off your current loan first.')
      const d: Deal = { id: dealId(), kind: 'loan', from: { key: 'bank', name: buildingOf(s.map)!.name, role: 'Bank' }, amount, terms: venture ? 14 : 12, note: venture ? 'Venture debt' : 'Small business loan', expires: day + 2 }
      p.offers.push(d)
      return done(ok(`${d.from.name} offers ${money(amount)} at ${d.terms}%. Check your offers.`))
    }
    case 'acquire': {
      if (!c) return fail('No company.')
      const rival = c.competitors.find((r) => r.name === str(args.rival, 60))
      if (!rival) return fail('Acquire whom?')
      const price = Math.round(rival.cash * 1.5 + rival.share * valuationOf(c))
      if (c.cash < price) return fail(`${rival.name} wants ${money(price)}. You have ${money(c.cash)}.`)
      c.cash -= price
      c.competitors = c.competitors.filter((r) => r !== rival)
      c.users += Math.round(c.users * rival.share)
      c.mrr = Math.round(c.mrr * (1 + rival.share))
      w.addNews(`${c.name} acquires ${rival.name} for ${money(price)}`, 'rival')
      return done(ok(`You bought ${rival.name}. Their customers are yours.`))
    }
    case 'ipo': {
      if (!c) return fail('No company.')
      if (buildingOf(s.map)?.id !== 'ltse') return fail('IPOs happen at the Longterm Exchange in the Financial District.')
      if (c.ipo) return fail('Already public.')
      const gaps = ipoGaps(c)
      if (gaps.length) return fail(`The bankers say you still need: ${gaps.join(', ')}.`)
      const v = valuationOf(c)
      const raised = Math.round(v * 0.15)
      c.ipo = { day, price: Math.round((v / 100_000_000) * 100) / 100, raised }
      c.cash += raised
      c.stage = 'public'
      c.hype = 100
      w.addNews(`${c.name} rings the bell! IPO raises ${money(raised)} at a ${money(v)} valuation`, 'ipo')
      return done(ok(`You rang the bell. ${c.name} is public, raising ${money(raised)}.`))
    }
    case 'event': {
      const id = str(args.id, 60)
      const key = `event_${id}_${day}`
      if (p.stats[key]) return ok()
      p.stats[key] = 1
      gainXp(p, { charisma: 15, fundraising: 10 })
      p.mood = clamp(p.mood + 6, 0, 100)
      if (c) c.hype = clamp(c.hype + 2, 0, 100)
      return done(ok('You worked the room.'))
    }
    case 'read': {
      if ((p.stats.lastRead ?? 0) > now - 20_000) return fail('Your eyes need a break.')
      p.stats.lastRead = now
      gainXp(p, { [rng(hashStr(`${p.id}|${now}`)).pick(['leadership', 'product', 'finance', 'sales', 'design'] as const)]: 18 })
      p.mood = clamp(p.mood + 2, 0, 100)
      return done(ok('You read for a while. A little wiser.'))
    }
    case 'play': {
      if ((p.stats.lastPlay ?? 0) > now - 8_000) return ok()
      p.stats.lastPlay = now
      p.mood = clamp(p.mood + 5, 0, 100)
      const gong = str(args.kind, 20) === 'gong'
      if (gong && c && s.map === c.office) c.morale = clamp(c.morale + 2, 0, 100)
      return done(ok(gong ? 'BWONNNG. The team cheers.' : 'That was fun.'))
    }
    case 'story':
      return done(ok())
    case 'chapter': {
      // Small arrival beats the page marks for the player: bags, hellos, coffee, the person who matters.
      const flag = str(args.flag, 24)
      const allowed = new Set(['bags', 'coffee', 'met_rhea', 'met_sumedh', 'met_yedhu', 'met_atharv'])
      if (!allowed.has(flag)) return fail('Unknown step.')
      if (p.story.flags[flag]) return ok()
      p.story.flags[flag] = 1
      w.flush()
      return done(ok())
    }
    default:
      return fail(`Unknown action ${a}.`)
  }
}

/** Somewhere a found person could plausibly be, near the player. */
function placeFor(place: string, p: Player, s: Session): { map: string; x: number; y: number; label: string } | null {
  const city = buildCity()
  const kinds: Record<string, string[]> = {
    cafe: ['cafe'],
    office: ['office', 'startup_loft'],
    bar: ['bar'],
    park: [],
    port: ['shipping', 'factory', 'fish_market'],
    factory: ['factory'],
    law_firm: ['law_firm'],
    vc_firm: ['vc_firm'],
    gym: ['gym', 'climbing'],
    coworking: ['coworking'],
    hacker_house: ['hacker_house'],
  }
  const want = kinds[place] ?? ['cafe']
  const px = s.map === 'sf' ? s.x / TILE : 270
  const py = s.map === 'sf' ? s.y / TILE : 168
  const r = rng(hashStr(`${p.id}|${place}|${p.stats.scouted ?? 0}`))
  if (!want.length) {
    // A park bench: Dolores, the Panhandle, Crissy Field or Washington Square.
    const parks: [number, number, string][] = [[219, 255, 'Dolores Park'], [172, 210, 'the Panhandle'], [140, 92, 'Crissy Field'], [262, 113, 'Washington Square']]
    const [x, y, label] = r.pick(parks)
    return { map: 'sf', x: x * TILE + 16, y: y * TILE + 16, label }
  }
  const options = city.buildings.filter((b) => want.includes(b.kind) && b.door).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))
  const b = options[r.int(0, Math.min(4, options.length - 1))]
  if (!b) return null
  return { map: `b:${b.id}:0`, x: 5 * TILE + 16, y: 5 * TILE + 16, label: `${b.name} (${b.district})` }
}

