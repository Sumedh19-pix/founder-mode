// The one shared world: every character, company and lease, the people online and where they
// stand, the chat, the news and the leaderboard. Companies run while any founder is online; the
// clock is shared. Nobody signs in: a visitor is known by a random key their page keeps (Community
// frames the game on another site, where cookies don't survive) and owns any number of characters,
// one company each.

import type { ServerWebSocket } from 'bun'
import { randomLook } from '../src/engine/art/people'
import { TILE } from '../src/engine/types'
import { worldTime } from '../src/shared/clock'
import type { Company, LeaderRow, NewsItem, Player } from '../src/shared/model'
import type { CharSummary, ClientMsg, PeerPos, ServerMsg } from '../src/shared/protocol'
import type { UnitState } from '../src/worlds/sf/maps'
import { FOUNDER_META } from '../src/worlds/sf/founders'
import { founder, isFounderId } from '../src/worlds/sf/npcs'
import { drainHour, newPlayer, simulateDay, valuationOf } from '../src/worlds/sf/sim'
import { chapterOf, currentStep, migrateStoryStep, STORY } from '../src/worlds/sf/story'
import { act } from './actions'
import { aiAvailable } from './ai'
import { chatter, type NpcMemory } from './prompts'

/** What the world needs from its storage. The server store is SQLite; the app uses localStorage. */
export interface WorldStore {
  players(): { account: string; player: Player }[]
  companies(): Company[]
  units(): UnitState[]
  news(limit: number): NewsItem[]
  savePlayer(account: string, p: Player): void
  deletePlayer(id: string): void
  saveCompany(c: Company): void
  saveUnit(u: UnitState): void
  memory(owner: string, npc: string): NpcMemory | undefined
  saveMemory(owner: string, npc: string, m: NpcMemory): void
  addNews(item: NewsItem): void
  deleteNews(test: (text: string) => boolean): void
  transaction(fn: () => void): void
}

/** A stable account id from a device key, without node:crypto (so the world also runs in a page). */
function accountKey(key: string): string {
  const s = `pixelworld|${key}`
  let out = ''
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  let h3 = 0x9e3779b9
  let h4 = 0x85ebca6b
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0
    h3 = Math.imul(h3 ^ (c + i), 0xc2b2ae35) >>> 0
    h4 = Math.imul(h4 + (c ^ (i << 3)), 0x27d4eb2f) >>> 0
  }
  for (const h of [h1, h2, h3, h4]) out += h.toString(16).padStart(8, '0')
  return out
}

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined
  if (c?.randomUUID) return c.randomUUID().slice(0, 12)
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6)
}

export interface SocketData {
  ip: string
}

export interface Session {
  ws: ServerWebSocket<SocketData>
  account: string | null
  player: string | null
  map: string
  x: number
  y: number
  dir: number
  pose: string
  ride: string | null
  moving: boolean
  known: Set<string>
  msgs: number[]
  chats: number[]
  ai: number[]
  lastWork: number
  busy: boolean
}

const MAX_CHARACTERS = 12
const VIEW = 30 * TILE

/** How often the overheard lines are rewritten. */
const CHATTER_EVERY_MS = 8 * 60_000

export class World {
  readonly players = new Map<string, Player>()
  readonly accountOf = new Map<string, string>()
  readonly companies = new Map<string, Company>()
  readonly units = new Map<string, UnitState>()
  readonly sessions = new Set<Session>()
  readonly online = new Map<string, Session>()
  readonly news: NewsItem[]
  private readonly mem = new Map<string, NpcMemory>()
  private readonly dirty = { players: new Set<string>(), companies: new Set<string>(), units: new Set<string>(), mem: new Set<string>() }
  private lastHour: number
  private board: LeaderRow[] = []
  /** What strangers say as you pass, rewritten by the model every few minutes while anyone plays. */
  private overheard: string[] = []
  private overheardAt = 0

  /** True on the desktop app: saves from older versions or other accounts belong to this Mac. */
  readonly adoptOrphans: boolean

  constructor(readonly store: WorldStore, opts: { adoptOrphans?: boolean } = {}) {
    this.adoptOrphans = !!opts.adoptOrphans
    for (const { account, player } of store.players()) {
      // Old saves stored a step in the old 24-step list. Move it to the missions list once.
      if (migrateStoryStep(player)) this.savePlayer(player)
      this.players.set(player.id, player)
      this.accountOf.set(player.id, account)
    }
    for (const c of store.companies()) this.companies.set(c.id, c)
    for (const u of store.units()) this.units.set(u.id, u)
    this.news = store.news(60)
    this.lastHour = Math.floor(worldTime(Date.now()).hour)
    this.resetFounders()
    this.rebuildBoard()
  }

  /**
   * A restart clears live sessions only. Saves are never deleted here: a run goes only when the
   * player starts a New Game or deletes the character on the title screen.
   */
  private resetFounders(): void {
    this.sessions.clear()
    this.online.clear()
  }

  /**
   * On the single-player desktop app, a new device key takes over saves that no other device is
   * using. This brings back runs written under an old browser key or an old random port.
   */
  private adoptSaves(account: string): void {
    if (!this.adoptOrphans) return
    let changed = false
    for (const [id, acc] of this.accountOf) {
      if (acc === account) continue
      if (this.online.has(id)) continue
      this.accountOf.set(id, account)
      this.savePlayer(this.players.get(id)!)
      changed = true
    }
    if (changed) this.flush()
  }

  // ---------------------------------------------------------------- state helpers

  savePlayer(p: Player): void {
    this.dirty.players.add(p.id)
  }
  saveCompany(c: Company): void {
    this.dirty.companies.add(c.id)
  }
  saveUnit(u: UnitState): void {
    this.units.set(u.id, u)
    this.dirty.units.add(u.id)
  }
  company(p: Player): Company | null {
    return p.companyId ? (this.companies.get(p.companyId) ?? null) : null
  }
  /** Whose crowd a player sees: their company's, or their own before they have one. */
  owner(p: Player): string {
    return p.companyId ?? p.id
  }

  memory(owner: string, npc: string): NpcMemory | undefined {
    const k = `${owner}|${npc}`
    let m = this.mem.get(k)
    if (!m) {
      m = this.store.memory(owner, npc)
      if (m) this.mem.set(k, m)
    }
    if (this.mem.size > 5000) this.mem.delete(this.mem.keys().next().value!)
    return m
  }
  saveMemory(owner: string, npc: string, m: NpcMemory): void {
    this.mem.set(`${owner}|${npc}`, m)
    this.dirty.mem.add(`${owner}|${npc}`)
  }

  flush(): void {
    const d = this.dirty
    if (!d.players.size && !d.companies.size && !d.units.size && !d.mem.size) return
    this.store.transaction(() => {
      for (const id of d.players) {
        const p = this.players.get(id)
        const acc = this.accountOf.get(id)
        if (p && acc) {
          // Every autosave stamps the save, so the title screen shows when it was written.
          p.savedAt = Date.now()
          this.store.savePlayer(acc, p)
        }
      }
      for (const id of d.companies) {
        const c = this.companies.get(id)
        if (c) this.store.saveCompany(c)
      }
      for (const id of d.units) {
        const u = this.units.get(id)
        if (u) this.store.saveUnit(u)
      }
      for (const k of d.mem) {
        const m = this.mem.get(k)
        const [owner, ...rest] = k.split('|')
        if (m) this.store.saveMemory(owner!, rest.join('|'), m)
      }
    })
    d.players.clear()
    d.companies.clear()
    d.units.clear()
    d.mem.clear()
  }

  // ---------------------------------------------------------------- messages out

  send(s: Session, m: ServerMsg): void {
    try {
      s.ws.send(JSON.stringify(m))
    } catch {
      /* closed */
    }
  }
  sendMe(p: Player): void {
    const s = this.online.get(p.id)
    if (s) this.send(s, { t: 'me', me: p })
  }
  sendCompany(c: Company): void {
    for (const f of c.founders) {
      const s = this.online.get(f)
      if (s) this.send(s, { t: 'co', company: c })
    }
  }
  toast(p: Player, text: string, kind: 'good' | 'bad' | 'info' = 'info'): void {
    const s = this.online.get(p.id)
    if (s) this.send(s, { t: 'toast', text, kind })
  }
  broadcast(m: ServerMsg, filter?: (s: Session) => boolean): void {
    const raw = JSON.stringify(m)
    for (const s of this.sessions) if (s.player && (!filter || filter(s))) s.ws.send(raw)
  }
  addNews(text: string, kind: NewsItem['kind']): void {
    const now = Date.now()
    const item: NewsItem = { day: worldTime(now).day, at: now, text, kind }
    this.news.push(item)
    if (this.news.length > 60) this.news.shift()
    this.store.addNews(item)
    this.broadcast({ t: 'news', item })
  }

  rebuildBoard(): void {
    this.board = [...this.companies.values()]
      .filter((c) => c.stage !== 'dead' || c.valuation > 0)
      .map((c) => ({ id: c.id, name: c.name, founders: c.founderNames, valuation: c.stage === 'dead' ? 0 : valuationOf(c), mrr: c.mrr, stage: c.stage, office: c.office, employees: c.employees.length }))
      .sort((a, b) => b.valuation - a.valuation)
      .slice(0, 50)
  }
  leaderboard(): LeaderRow[] {
    return this.board
  }

  // ---------------------------------------------------------------- connections

  open(ws: ServerWebSocket<SocketData>): Session {
    const s: Session = { ws, account: null, player: null, map: '', x: 0, y: 0, dir: 0, pose: 'walk', ride: null, moving: false, known: new Set(), msgs: [], chats: [], ai: [], lastWork: 0, busy: false }
    this.sessions.add(s)
    return s
  }

  close(s: Session): void {
    this.sessions.delete(s)
    if (s.player) this.depart(s)
  }

  private depart(s: Session): void {
    const p = s.player ? this.players.get(s.player) : undefined
    if (p) {
      p.lastSeen = Date.now()
      if (s.map) p.pos = { map: s.map, x: s.x, y: s.y }
      this.savePlayer(p)
      if (this.online.get(p.id) === s) this.online.delete(p.id)
      this.broadcast({ t: 'time', now: Date.now(), online: this.online.size })
    }
    s.player = null
    s.known.clear()
  }

  private chars(account: string): CharSummary[] {
    const out: CharSummary[] = []
    for (const [id, acc] of this.accountOf) {
      if (acc !== account) continue
      const p = this.players.get(id)!
      const c = this.company(p)
      const { index, step } = currentStep(p, c)
      const chapter = chapterOf(index)
      const savedAt = p.savedAt ?? p.lastSeen ?? Date.now()
      out.push({
        id,
        name: p.name,
        look: p.look,
        company: c?.name ?? null,
        dead: p.dead,
        lastSeen: p.lastSeen,
        founder: p.founder ?? null,
        chapter: chapter.n,
        chapterTitle: chapter.title,
        stepTitle: step.title,
        savedAt,
        clock: worldTime(savedAt + (p.clockShift ?? 0)).label,
        endingsSeen: p.endingsSeen ?? [],
      })
    }
    return out.sort((a, b) => b.savedAt - a.savedAt)
  }

  async message(s: Session, raw: string | Buffer): Promise<void> {
    const now = Date.now()
    s.msgs.push(now)
    while (s.msgs.length && s.msgs[0]! < now - 1000) s.msgs.shift()
    if (s.msgs.length > 40) return
    if (raw.length > 8000) return
    let m: ClientMsg
    try {
      m = JSON.parse(String(raw)) as ClientMsg
    } catch {
      return
    }
    switch (m.t) {
      case 'hello': {
        if (typeof m.key !== 'string' || m.key.length < 16 || m.key.length > 128) return this.send(s, { t: 'err', msg: 'bad key' })
        s.account = accountKey(m.key)
        if (this.chars(s.account).length === 0) this.adoptSaves(s.account)
        this.send(s, { t: 'hello', chars: this.chars(s.account), now, ai: aiAvailable(), online: this.online.size })
        return
      }
      case 'newgame': {
        // A new run: make the new save first, then take the old one away. If anything fails
        // before the new character exists, the old save is still on disk.
        if (!s.account) return
        const which = isFounderId(m.founder) ? m.founder : null
        const profile = which ? founder(which) : null
        const name = profile ? profile.name : cleanName(m.name)
        if (!name) return this.send(s, { t: 'err', msg: 'Pick a gamertag: 2-18 letters, numbers, spaces, - or _.' })
        const id = `p_${newId()}`
        const look = profile ? profile.look : sanitizeLook(m.look, id)
        const fresh = newPlayer(id, name, look, now, worldTime(now).day, which ? { founder: which } : undefined)
        this.players.set(id, fresh)
        this.accountOf.set(id, s.account)
        this.savePlayer(fresh)
        this.flush()
        // Endings belong to the player, not to one run: a new game keeps what was seen.
        const seen = new Set<string>()
        for (const p of this.players.values()) if (this.accountOf.get(p.id) === s.account) for (const e of p.endingsSeen ?? []) seen.add(e)
        fresh.endingsSeen = [...seen]
        this.savePlayer(fresh)
        // Now the old run can go: the same founder, or a character with the same name.
        for (const p of [...this.players.values()]) {
          if (p.id === id || this.accountOf.get(p.id) !== s.account) continue
          if (which ? p.founder === which : p.name.toLowerCase() === name.toLowerCase()) this.removePlayer(p)
        }
        this.join(s, fresh)
        return
      }
      case 'create': {
        if (!s.account) return
        if (this.chars(s.account).length >= MAX_CHARACTERS) return this.send(s, { t: 'err', msg: `You can have ${MAX_CHARACTERS} characters.` })
        // Playing as one of the Yap founders: the name and look are the founder's, not the player's.
        const which = isFounderId(m.founder) ? m.founder : null
        const founderProfile = which ? founder(which) : null
        const name = founderProfile ? founderProfile.name : cleanName(m.name)
        if (!name) return this.send(s, { t: 'err', msg: 'Pick a gamertag: 2-18 letters, numbers, spaces, - or _.' })
        if (which) {
          // Only the same founder being played at this moment is refused.
          const playing = [...this.online.values()].find((o) => o.player && this.players.get(o.player)?.founder === which)
          if (playing) return this.send(s, { t: 'err', msg: `${name} is being played right now. Pick another founder.` })
          // A saved founder is the same person on this machine or another: take the save over
          // rather than lose the story. Only a dead founder is replaced.
          const saved = [...this.players.values()].filter((p) => p.founder === which && !p.dead).sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0))[0]
          if (saved) {
            this.accountOf.set(saved.id, s.account)
            saved.name = name
            saved.look = founderProfile!.look
            this.savePlayer(saved)
            return this.join(s, saved)
          }
          for (const p of [...this.players.values()]) if (p.founder === which) this.removePlayer(p)
        } else {
          // Nobody but a founder may carry a founder's name: there is exactly one of each.
          const founderNames = new Set(FOUNDER_META.map((f) => f.name.toLowerCase()))
          if (founderNames.has(name.toLowerCase())) return this.send(s, { t: 'err', msg: `${name} is a founder. Pick that founder above, or another name.` })
          if ([...this.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase() && !p.founder)) return this.send(s, { t: 'err', msg: 'That gamertag is taken.' })
        }
        const id = `p_${newId()}`
        const look = founderProfile ? founderProfile.look : sanitizeLook(m.look, id)
        // Everyone, founder or not, starts in the arrivals hall at SFO. The office comes later.
        const p = newPlayer(id, name, look, now, worldTime(now).day, which ? { founder: which } : undefined)
        this.players.set(id, p)
        this.accountOf.set(id, s.account)
        this.savePlayer(p)
        this.join(s, p)
        return
      }
      case 'select': {
        if (!s.account) return
        const p = this.players.get(m.id)
        if (!p || this.accountOf.get(p.id) !== s.account) return this.send(s, { t: 'err', msg: 'No such character.' })
        if (p.dead) return this.send(s, { t: 'err', msg: `${p.name}'s story is over: ${p.deathReason ?? 'out of money'}. Start a new character.` })
        this.join(s, p)
        return
      }
      case 'delete': {
        if (!s.account) return
        const p = this.players.get(m.id)
        if (!p || this.accountOf.get(p.id) !== s.account) return this.send(s, { t: 'err', msg: 'No such character.' })
        if (this.online.has(p.id) && this.online.get(p.id) !== s) return this.send(s, { t: 'err', msg: 'That character is playing somewhere else.' })
        if (s.player === p.id) this.depart(s)
        this.removePlayer(p)
        this.send(s, { t: 'hello', chars: this.chars(s.account), now, ai: aiAvailable(), online: this.online.size })
        return
      }
      case 'leave': {
        if (s.player) this.depart(s)
        if (s.account) this.send(s, { t: 'hello', chars: this.chars(s.account), now, ai: aiAvailable(), online: this.online.size })
        return
      }
      case 'pos': {
        if (!s.player) return
        if (typeof m.map !== 'string' || m.map.length > 80 || !isFinite(m.x) || !isFinite(m.y)) return
        const p = this.players.get(s.player)!
        if (p.jail && m.map !== 'b:hall_of_justice:1' && m.map !== 'b:hall_of_justice:0') return
        s.map = m.map
        s.x = Math.round(m.x)
        s.y = Math.round(m.y)
        s.dir = m.dir & 3
        s.pose = m.pose === 'sit' || m.pose === 'swim' ? m.pose : 'walk'
        s.ride = typeof m.ride === 'string' ? m.ride.slice(0, 10) : null
        s.moving = !!m.moving
        p.pos = { map: s.map, x: s.x, y: s.y }
        return
      }
      case 'chat': {
        if (!s.player || typeof m.text !== 'string') return
        s.chats.push(now)
        while (s.chats.length && s.chats[0]! < now - 10_000) s.chats.shift()
        if (s.chats.length > 6) return this.send(s, { t: 'toast', text: 'Slow down a little.', kind: 'bad' })
        const text = m.text.replace(/\s+/g, ' ').trim().slice(0, 240)
        if (!text) return
        const p = this.players.get(s.player)!
        const ch = m.ch === 'global' || m.ch === 'team' ? m.ch : 'local'
        const msg: ServerMsg = { t: 'chat', from: p.id, name: p.name, ch, text, at: now }
        if (ch === 'global') this.broadcast(msg)
        else if (ch === 'team') this.broadcast(msg, (o) => !!o.player && this.players.get(o.player)?.companyId === p.companyId && !!p.companyId)
        else this.broadcast(msg, (o) => o.map === s.map && Math.hypot(o.x - s.x, o.y - s.y) < VIEW)
        return
      }
      case 'act': {
        if (!s.player || typeof m.a !== 'string' || typeof m.id !== 'number') return
        const p = this.players.get(s.player)!
        if (p.dead) return this.send(s, { t: 'res', id: m.id, ok: false, msg: 'Game over for this character.' })
        try {
          const res = await act(this, s, p, m.a, (m.p ?? {}) as Record<string, unknown>)
          this.send(s, { t: 'res', id: m.id, ...res })
        } catch (e) {
          console.error(`[act ${m.a}]`, e)
          this.send(s, { t: 'res', id: m.id, ok: false, msg: 'Something went wrong.' })
        }
        this.advanceStory(p)
        return
      }
    }
  }

  private join(s: Session, p: Player): void {
    const prev = this.online.get(p.id)
    if (prev && prev !== s) {
      this.send(prev, { t: 'err', msg: 'This character was opened somewhere else.' })
      this.depart(prev)
    }
    if (s.player) this.depart(s)
    s.player = p.id
    s.map = p.pos.map
    s.x = p.pos.x
    s.y = p.pos.y
    s.known.clear()
    this.online.set(p.id, s)
    const c = this.company(p)
    // A company that sat idle catches up one day, not the weeks it was away.
    if (c) c.simDay = Math.max(c.simDay, worldTime(Date.now()).day - 1)
    p.billedDay = Math.max(p.billedDay, worldTime(Date.now()).day - 1)
    this.send(s, { t: 'joined', me: p, company: c, now: Date.now(), board: this.board, news: this.news.slice(-20), chatter: this.overheard })
    this.broadcast({ t: 'time', now: Date.now(), online: this.online.size })
  }

  /** Deletes a character: their leases end, and a company with no founder left closes. */
  removePlayer(p: Player): void {
    const c = this.company(p)
    if (c) {
      const i = c.founders.indexOf(p.id)
      if (i >= 0) {
        c.founders.splice(i, 1)
        c.founderNames.splice(i, 1)
      }
      if (!c.founders.length) {
        c.stage = 'dead'
        c.valuation = 0
        c.postMoney = 0
        for (const id of [c.office, ...(c.extraOffices ?? [])]) if (id) this.saveUnit({ id, furniture: [] })
        c.office = null
        c.extraOffices = []
      }
      this.saveCompany(c)
    }
    for (const u of this.units.values())
      if (u.tenant?.id === p.id && !u.id.startsWith('s:')) {
        this.saveUnit({ id: u.id, furniture: [] })
        this.broadcast({ t: 'unit', unit: { id: u.id, furniture: [] } })
      }
    // Their name leaves the news too.
    const named = new RegExp(`(^|[^\\p{L}\\p{N}])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u')
    const kept = this.news.filter((n) => !named.test(n.text))
    this.news.splice(0, this.news.length, ...kept)
    this.store.deleteNews((t) => named.test(t))
    this.players.delete(p.id)
    this.accountOf.delete(p.id)
    this.dirty.players.delete(p.id)
    this.store.deletePlayer(p.id)
    this.flush()
    this.rebuildBoard()
    this.broadcast({ t: 'board', rows: this.board })
  }

  /** Moves the story on when its step is done, with the step's reward. */
  advanceStory(p: Player): void {
    const c = this.company(p)
    const { index } = currentStep(p, c)
    if (index > p.story.step) {
      for (let i = p.story.step; i < index; i++) {
        const r = STORY[i]!.reward
        if (r?.cash) p.cash += r.cash
        if (r?.xp) p.xp.charisma += r.xp
      }
      p.story.step = index
      this.toast(p, `New goal: ${STORY[index]!.title}`, 'good')
      this.savePlayer(p)
      this.sendMe(p)
    }
  }

  // ---------------------------------------------------------------- the clock

  /** Called every second: positions out, needs every game hour, companies every game day. */
  tick(): void {
    const now = Date.now()
    const t = worldTime(now)
    const hour = Math.floor(t.hour)
    if (hour !== this.lastHour) {
      this.lastHour = hour
      for (const [id, s] of this.online) {
        const p = this.players.get(id)
        if (!p || s.busy) continue
        drainHour(p)
        this.savePlayer(p)
        this.sendMe(p)
      }
      this.daily(t.day)
    }
    if (this.online.size && aiAvailable() && now - this.overheardAt > CHATTER_EVERY_MS) {
      this.overheardAt = now
      void this.refreshChatter(t.label)
    }
  }

  private async refreshChatter(when: string): Promise<void> {
    const names = [...this.companies.values()].filter((c) => c.stage !== 'dead').sort((a, b) => b.users + b.mrr * 10 - (a.users + a.mrr * 10)).map((c) => `${c.name} (${c.oneLiner.slice(0, 60)})`)
    const lines = await chatter(when, this.news.slice(-12).map((n) => n.text), names)
    if (!lines) {
      this.overheardAt = Date.now() - CHATTER_EVERY_MS + 60_000
      return
    }
    this.overheard = lines
    this.broadcast({ t: 'chatter', lines })
  }

  private daily(day: number): void {
    const running = new Set<string>()
    for (const id of this.online.keys()) {
      const p = this.players.get(id)
      if (p?.companyId) running.add(p.companyId)
    }
    for (const cid of running) {
      const c = this.companies.get(cid)
      if (!c || c.simDay >= day) continue
      const comfort = this.comfortOf(c)
      const res = simulateDay(c, day, comfort)
      for (const n of res.news) this.addNews(n, 'rival')
      if (res.died) {
        this.addNews(res.died, 'dead')
        for (const f of c.founders) {
          const p = this.players.get(f)
          if (p) this.toast(p, `${c.name} is out of money and has shut down.`, 'bad')
        }
      }
      if (res.sued) {
        c.lawsuits.push({ id: Math.random().toString(36).slice(2, 9), plaintiff: res.sued.by, defendant: c.name, claim: res.sued.claim, damages: res.sued.damages, hearing: day + 3, status: 'filed', ours: 'defendant' })
        c.log.push({ day, text: `${res.sued.by} sued ${c.name} for ${res.sued.claim}. Hearing in 3 days at the Hall of Justice.` })
        this.addNews(`${res.sued.by} sues ${c.name} for ${res.sued.claim}`, 'lawsuit')
      }
      if (res.investigate) this.arrest(c, day)
      for (const l of res.log) for (const f of c.founders) {
        const p = this.players.get(f)
        if (p) this.toast(p, l, 'info')
      }
      this.saveCompany(c)
      this.sendCompany(c)
    }
    for (const id of this.online.keys()) {
      const p = this.players.get(id)
      if (p && p.billedDay < day) this.billPlayer(p, day)
    }
    this.rebuildBoard()
    this.broadcast({ t: 'board', rows: this.board })
  }

  /** Rent, salary, memberships: once a game day. */
  private billPlayer(p: Player, day: number): void {
    p.billedDay = day
    const c = this.company(p)
    if (p.home) {
      const u = this.units.get(p.home)
      const rent = u?.tenant?.id === p.id ? (u.rent ?? 0) : 0
      if (rent) p.cash -= Math.round(rent / 30)
    }
    if (c && p.salary > 0 && c.cash > 0 && c.stage !== 'dead') {
      const pay = Math.round(p.salary / 365)
      c.cash -= pay
      p.cash += Math.round(pay * 0.72)
      this.saveCompany(c)
    }
    for (const [k, m] of Object.entries(p.memberships)) if (m.until < day) delete p.memberships[k]
    p.stats.broke = p.cash < 0 ? (p.stats.broke ?? 0) + 1 : 0
    if (p.stats.broke === 1) this.toast(p, 'You’re out of personal savings. Pay yourself a salary, sell something, or cut costs within 3 days.', 'bad')
    const companyBroke = !c || c.stage === 'dead' || c.cash <= 0
    if ((p.stats.broke ?? 0) > 3 && companyBroke) {
      p.dead = true
      p.deathReason = 'Ran out of money and moved back home to Ohio.'
      this.addNews(`${p.name} ran out of money and left San Francisco`, 'dead')
    }
    this.savePlayer(p)
    this.sendMe(p)
  }

  comfortOf(c: Company): number {
    let pieces = 0
    for (const id of [c.office, ...(c.extraOffices ?? [])]) if (id) pieces += this.units.get(id)?.furniture.length ?? 0
    return Math.min(40, pieces * 2)
  }

  arrest(c: Company, day: number): void {
    for (const f of c.founders) {
      const p = this.players.get(f)
      if (!p || p.jail) continue
      p.jail = { until: day + 2, bail: Math.max(25_000, Math.round(c.raised * 0.05)), charge: 'securities fraud: lying to investors', court: true }
      this.addNews(`${p.name} of ${c.name} arrested for securities fraud`, 'jail')
      const s = this.online.get(p.id)
      if (s) this.send(s, { t: 'warp', map: 'b:hall_of_justice:1', x: 6 * TILE + 16, y: 7 * TILE + 20, why: 'The SEC caught up with you. You’ve been arrested for lying to investors. Pay bail or wait for your hearing.' })
      this.savePlayer(p)
      this.sendMe(p)
    }
    c.fraud = Math.round(c.fraud * 0.5)
    c.hype = Math.max(0, c.hype - 40)
  }

  /** Positions of everyone near each player, five times a second. */
  peers(): void {
    const byMap = new Map<string, Session[]>()
    for (const s of this.online.values()) {
      if (!s.map) continue
      const list = byMap.get(s.map) ?? []
      list.push(s)
      byMap.set(s.map, list)
    }
    for (const [map, list] of byMap) {
      for (const s of list) {
        const out: PeerPos[] = []
        for (const o of list) {
          if (o === s || !o.player) continue
          if (Math.abs(o.x - s.x) > VIEW * 1.5 || Math.abs(o.y - s.y) > VIEW) continue
          if (!s.known.has(o.player)) {
            const op = this.players.get(o.player)!
            s.known.add(o.player)
            this.send(s, { t: 'peer', id: op.id, name: op.name, look: op.look, company: this.company(op)?.name ?? null })
          }
          out.push([o.player, o.x, o.y, o.dir, o.pose, o.ride, o.moving])
        }
        this.send(s, { t: 'peers', map, list: out })
      }
    }
  }

  /** Tells a player's peers to refetch their look (they changed clothes). */
  forgetPeer(id: string): void {
    for (const s of this.sessions) s.known.delete(id)
  }
}

function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const n = raw.replace(/\s+/g, ' ').trim()
  if (n.length < 2 || n.length > 18 || !/^[\p{L}\p{N} _-]+$/u.test(n)) return null
  return n
}

function sanitizeLook(raw: unknown, seed: string): Player['look'] {
  const base = randomLook(seed)
  if (!raw || typeof raw !== 'object') return base
  const l = raw as Record<string, unknown>
  const str = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d)
  const pick = <T extends string>(v: unknown, list: readonly T[], d: T) => (list.includes(v as T) ? (v as T) : d)
  return {
    skin: Math.max(0, Math.min(6, Number(l.skin) | 0)),
    hair: pick(l.hair, ['short', 'buzz', 'bald', 'long', 'bun', 'ponytail', 'curly', 'afro', 'bob', 'mohawk', 'sidepart', 'wavy', 'braids'] as const, base.hair),
    hairColor: Math.max(0, Math.min(10, Number(l.hairColor) | 0)),
    top: pick(l.top, ['tee', 'hoodie', 'vest', 'blazer', 'shirt', 'sweater', 'dress', 'puffer', 'tank', 'apron', 'suit', 'jersey'] as const, base.top),
    topColor: str(l.topColor, base.topColor),
    topColor2: str(l.topColor2, base.topColor2 ?? '#f2f0ea'),
    bottom: pick(l.bottom, ['jeans', 'chinos', 'shorts', 'skirt', 'leggings', 'slacks'] as const, base.bottom),
    bottomColor: str(l.bottomColor, base.bottomColor),
    shoes: pick(l.shoes, ['sneakers', 'wool', 'boots', 'heels', 'loafers'] as const, base.shoes),
    shoeColor: str(l.shoeColor, base.shoeColor),
    hat: pick(l.hat, ['none', 'cap', 'beanie', 'bucket', 'helmet'] as const, 'none'),
    hatColor: str(l.hatColor, '#2f3b52'),
    glasses: pick(l.glasses, ['none', 'round', 'square', 'sun'] as const, 'none'),
    extras: Array.isArray(l.extras) ? (l.extras.filter((e) => ['airpods', 'backpack', 'lanyard', 'tote', 'headphones', 'beard', 'stubble', 'mustache', 'logo', 'watch'].includes(e as string)) as Player['look']['extras']) : [],
    build: Math.max(0, Math.min(2, Number(l.build) | 0)),
  }
}
