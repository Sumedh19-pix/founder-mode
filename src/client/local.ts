// The offline world for the Android app (and for testing with ?local=1): the same World and
// actions as the hosted server, but running inside the page with no WebSocket and no network.
// Saves live in localStorage, so every fresh install starts with no characters and no data.
import type { Company, NewsItem, Player } from '../shared/model'
import type { ClientMsg, ServerMsg } from '../shared/protocol'
import type { UnitState } from '../worlds/sf/maps'
import type { NpcMemory } from '../../server/prompts'
import { World, type WorldStore } from '../../server/world'
import type { ActResult, NetLike } from './net'

export function isLocalMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(location.search)
    if (q.get('local') === '1' || q.get('offline') === '1') return true
  } catch {
    /* no address bar */
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  if (cap?.isNativePlatform?.()) return true
  return location.protocol === 'capacitor:' || (location.protocol === 'https:' && location.hostname === 'localhost')
}

interface SavedWorld {
  players: { id: string; account: string; data: Player }[]
  companies: Company[]
  units: UnitState[]
  memories: { owner: string; npc: string; data: NpcMemory }[]
  news: NewsItem[]
}

const STORAGE_KEY = 'founder-mode-mobile-v1'

/** A Store with the same shape as the server's SQLite one, kept in localStorage. */
export class LocalStore implements WorldStore {
  private players_ = new Map<string, { account: string; data: Player }>()
  private companies_ = new Map<string, Company>()
  private units_ = new Map<string, UnitState>()
  private memories_ = new Map<string, { owner: string; npc: string; data: NpcMemory }>()
  private news_: NewsItem[] = []
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    try {
      const raw = storage?.getItem(STORAGE_KEY)
      if (!raw) return
      const s = JSON.parse(raw) as SavedWorld
      for (const p of s.players ?? []) this.players_.set(p.id, { account: p.account, data: p.data })
      for (const c of s.companies ?? []) this.companies_.set(c.id, c)
      for (const u of s.units ?? []) this.units_.set(u.id, u)
      for (const m of s.memories ?? []) this.memories_.set(`${m.owner}|${m.npc}`, m)
      this.news_ = s.news ?? []
    } catch {
      // Bad or full storage: start clean.
      this.players_.clear()
      this.companies_.clear()
      this.units_.clear()
      this.memories_.clear()
      this.news_ = []
    }
  }

  private persist(): void {
    if (!this.storage) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      try {
        const s: SavedWorld = {
          players: [...this.players_.entries()].map(([id, v]) => ({ id, account: v.account, data: v.data })),
          companies: [...this.companies_.values()],
          units: [...this.units_.values()],
          memories: [...this.memories_.values()],
          news: this.news_.slice(-100),
        }
        this.storage!.setItem(STORAGE_KEY, JSON.stringify(s))
      } catch {
        // Storage full or blocked: the run stays in memory for this visit.
      }
    }, 150)
  }

  /** Write now (used when the app goes to the background or closes). */
  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    try {
      const s: SavedWorld = {
        players: [...this.players_.entries()].map(([id, v]) => ({ id, account: v.account, data: v.data })),
        companies: [...this.companies_.values()],
        units: [...this.units_.values()],
        memories: [...this.memories_.values()],
        news: this.news_.slice(-100),
      }
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(s))
    } catch {
      /* ignore */
    }
  }

  players(): { account: string; player: Player }[] {
    return [...this.players_.values()].map((v) => ({ account: v.account, player: v.data }))
  }
  companies(): Company[] {
    return [...this.companies_.values()]
  }
  units(): UnitState[] {
    return [...this.units_.values()]
  }
  news(limit: number): NewsItem[] {
    return this.news_.slice(-limit)
  }
  savePlayer(account: string, p: Player): void {
    this.players_.set(p.id, { account, data: JSON.parse(JSON.stringify(p)) as Player })
    this.persist()
  }
  deletePlayer(id: string): void {
    this.players_.delete(id)
    this.persist()
  }
  saveCompany(c: Company): void {
    this.companies_.set(c.id, JSON.parse(JSON.stringify(c)) as Company)
    this.persist()
  }
  saveUnit(u: UnitState): void {
    if (!u.tenant && !u.furniture.length) this.units_.delete(u.id)
    else this.units_.set(u.id, JSON.parse(JSON.stringify(u)) as UnitState)
    this.persist()
  }
  memory(owner: string, npc: string): NpcMemory | undefined {
    return this.memories_.get(`${owner}|${npc}`)?.data
  }
  saveMemory(owner: string, npc: string, m: NpcMemory): void {
    this.memories_.set(`${owner}|${npc}`, { owner, npc, data: m })
    this.persist()
  }
  addNews(n: NewsItem): void {
    this.news_.push(n)
    if (this.news_.length > 100) this.news_.shift()
    this.persist()
  }
  deleteNews(test: (text: string) => boolean): void {
    this.news_ = this.news_.filter((n) => !test(n.text))
    this.persist()
  }
  transaction(fn: () => void): void {
    fn()
    this.persist()
  }
}

function localDeviceKey(): string {
  const KEY = 'pixelworld.key'
  let k = ''
  try {
    k = localStorage.getItem(KEY) ?? ''
  } catch {
    /* storage blocked */
  }
  if (k.length < 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(24))
    k = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    try {
      localStorage.setItem(KEY, k)
    } catch {
      /* key lives for this visit only */
    }
  }
  return k
}

/** The same API as `Net`, backed by an in-page World instead of a WebSocket. */
export class LocalNet implements NetLike {
  skew = 0
  connected = false
  onStatus: ((connected: boolean) => void) | null = null
  private store = new LocalStore()
  private world = new World(this.store)
  private listeners = new Set<(m: ServerMsg) => void>()
  private waiting = new Map<number, (r: ActResult) => void>()
  private nextId = 1
  private session = this.world.open({
    data: { ip: 'local' },
    send: (raw: string) => {
      queueMicrotask(() => this.receive(JSON.parse(raw) as ServerMsg))
    },
  } as never)
  private timers: ReturnType<typeof setInterval>[] = []

  private receive(m: ServerMsg): void {
    if (m.t === 'hello' || m.t === 'joined' || m.t === 'time') this.skew = m.now - Date.now()
    if (m.t === 'res') {
      const done = this.waiting.get(m.id)
      this.waiting.delete(m.id)
      done?.({ ok: m.ok, msg: m.msg, data: m.data })
      return
    }
    for (const l of this.listeners) l(m)
  }

  connect(): void {
    this.connected = true
    this.onStatus?.(true)
    void this.world.message(this.session, JSON.stringify({ t: 'hello', key: localDeviceKey() }))
    if (!this.timers.length) {
      this.timers = [
        setInterval(() => this.world.tick(), 1000),
        setInterval(() => this.world.peers(), 300),
        setInterval(() => this.world.flush(), 5000),
      ]
    }
    window.addEventListener('pagehide', () => this.store.flush())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.store.flush()
    })
  }

  forget(): void {
    /* the local session stays open until the page reloads */
  }

  on(fn: (m: ServerMsg) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  send(m: ClientMsg): void {
    void this.world.message(this.session, JSON.stringify(m))
  }

  act(a: string, p: Record<string, unknown> = {}): Promise<ActResult> {
    if (!this.connected) return Promise.resolve({ ok: false, msg: 'Not connected.' })
    const id = this.nextId++
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      void this.world.message(this.session, JSON.stringify({ t: 'act', id, a, p }))
      setTimeout(() => {
        if (this.waiting.delete(id)) resolve({ ok: false, msg: 'The game took too long.' })
      }, 45_000)
    })
  }

  now(): number {
    return Date.now() + this.skew
  }
}
