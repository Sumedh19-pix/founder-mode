// The page's connection to the world: one WebSocket that reconnects, a key kept in
// localStorage (who you are, without a sign-in), and request/response for actions.
import type { ClientMsg, ServerMsg } from '../shared/protocol'

const KEY = 'pixelworld.key'

export function deviceKey(): string {
  let k = ''
  try {
    k = localStorage.getItem(KEY) ?? ''
  } catch {
    /* storage blocked */
  }
  // The desktop app passes the same key on every launch, so a new port or a cleared
  // localStorage never hides an old save.
  try {
    const fromApp = new URLSearchParams(location.search).get('key') ?? ''
    if (/^[a-zA-Z0-9_-]{32,128}$/.test(fromApp)) {
      k = fromApp
      localStorage.setItem(KEY, k)
      return k
    }
  } catch {
    /* no address bar or storage: use the stored key */
  }
  if (k.length < 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(24))
    k = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    try {
      localStorage.setItem(KEY, k)
    } catch {
      /* the key lives only for this visit */
    }
  }
  return k
}

export interface ActResult {
  ok: boolean
  msg?: string
  data?: unknown
}

export class Net {
  private ws: WebSocket | null = null
  private nextId = 1
  private waiting = new Map<number, (r: ActResult) => void>()
  private listeners = new Set<(m: ServerMsg) => void>()
  private retry = 0
  /** The server's clock minus ours. */
  skew = 0
  connected = false
  onStatus: ((connected: boolean) => void) | null = null
  private wantChar: string | null = null
  /** Create or select sent while the socket was down, replayed once it opens. */
  private queued: ClientMsg[] = []

  connect(): void {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${proto}//${location.host}/ws`)
    this.ws = ws
    ws.onopen = () => {
      this.connected = true
      this.retry = 0
      this.onStatus?.(true)
      this.send({ t: 'hello', key: deviceKey() })
      for (const m of this.queued.splice(0)) ws.send(JSON.stringify(m))
    }
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as ServerMsg
      if (m.t === 'hello' || m.t === 'joined' || m.t === 'time') this.skew = m.now - Date.now()
      if (m.t === 'hello' && this.wantChar) this.send({ t: 'select', id: this.wantChar })
      if (m.t === 'joined') this.wantChar = m.me.id
      if (m.t === 'res') {
        const done = this.waiting.get(m.id)
        this.waiting.delete(m.id)
        done?.({ ok: m.ok, msg: m.msg, data: m.data })
        return
      }
      for (const l of this.listeners) l(m)
    }
    ws.onclose = () => {
      this.connected = false
      this.onStatus?.(false)
      for (const [, done] of this.waiting) done({ ok: false, msg: 'Connection lost.' })
      this.waiting.clear()
      const delay = Math.min(10_000, 500 * 2 ** this.retry++)
      setTimeout(() => this.connect(), delay)
    }
  }

  /** Forget the character to rejoin after a reconnect (back at the title screen). */
  forget(): void {
    this.wantChar = null
  }

  on(fn: (m: ServerMsg) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
    // Starting the game must not vanish while the socket is reconnecting.
    else if (m.t === 'create' || m.t === 'select') this.queued.push(m)
  }

  act(a: string, p: Record<string, unknown> = {}): Promise<ActResult> {
    if (!this.connected) return Promise.resolve({ ok: false, msg: 'Not connected. Reconnecting…' })
    const id = this.nextId++
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      this.send({ t: 'act', id, a, p })
      setTimeout(() => {
        if (this.waiting.delete(id)) resolve({ ok: false, msg: 'The server took too long.' })
      }, 45_000)
    })
  }

  now(): number {
    return Date.now() + this.skew
  }
}

export interface NetLike {
  skew: number
  connected: boolean
  onStatus: ((connected: boolean) => void) | null
  connect(): void
  forget(): void
  on(fn: (m: ServerMsg) => void): () => void
  send(m: ClientMsg): void
  act(a: string, p?: Record<string, unknown>): Promise<ActResult>
  now(): number
}

import { isLocalMode, LocalNet } from './local'

// The Android app runs fully offline with the world inside the page; the web and desktop
// builds use the WebSocket connection to the Bun server.
export const net: NetLike = isLocalMode() ? new LocalNet() : new Net()
