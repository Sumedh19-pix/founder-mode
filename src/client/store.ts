// What the HUD shows, in one small store the game writes and React reads.
import { useSyncExternalStore } from 'react'
import type { Company, LeaderRow, NewsItem, Player } from '../shared/model'
import type { CharSummary } from '../shared/protocol'
import type { NpcProfile } from '../worlds/sf/npcs'
import type { Poi } from '../worlds/sf/minimap'

export interface ChatLine {
  from: string
  name: string
  ch: string
  text: string
  at: number
}

export interface Toast {
  id: number
  text: string
  kind: 'good' | 'bad' | 'info'
}

export interface DialogTurn {
  who: 'player' | 'npc' | 'system'
  text: string
  /** Who said it, shown on the line in their colour. */
  name?: string
  color?: string
}

export interface DialogState {
  key: string
  partner?: string
  npc: NpcProfile
  place: string
  situation: string
  turns: DialogTurn[]
  choices: string[]
  busy: boolean
  mood?: string
  interest?: number
  trust?: number
  known?: boolean
  /** The follower who asked the last question, so the answer can be remembered. */
  askedBy?: string
}

export type Panel =
  | null
  | { kind: 'shop'; title: string; items: string[] }
  | { kind: 'plan' }
  | { kind: 'transit'; line: 'bart' | 'caltrain' | 'ferry'; from: string }
  | { kind: 'elevator'; building: string; floors: number; current: number }
  | { kind: 'sit'; options: { label: string; action: string }[]; title: string }
  | { kind: 'rideshare' }
  | { kind: 'meeting' }
  | { kind: 'court' }
  | { kind: 'unit'; unit: string }
  | { kind: 'decorate'; unit: string }
  | { kind: 'thesis' }
  | { kind: 'gameover'; reason: string }
  | { kind: 'intro' }
  | { kind: 'pause' }
  | { kind: 'story'; focus?: string }
  | { kind: 'boss' }
  | { kind: 'ending' }

export interface UiState {
  screen: 'loading' | 'title' | 'game'
  connected: boolean
  ai: boolean
  /** Overheard lines the model wrote for this moment in the world (empty without a model). */
  chatter: string[]
  online: number
  chars: CharSummary[]
  error: string | null
  me: Player | null
  company: Company | null
  board: LeaderRow[]
  news: NewsItem[]
  chat: ChatLine[]
  toasts: Toast[]
  prompt: string | null
  area: string
  clock: string
  dialog: DialogState | null
  phone: string | null
  panel: Panel
  work: { active: boolean; progress: number; needed: number; version: number } | null
  /** A short timelapse on screen: a night's sleep, or a stretch of building. */
  timelapse: { kind: 'work' | 'sleep'; t: number; hours: number; note: string } | null
  /** The coding mini-game open now, if any. */
  minigame: { version: number; kind: number; progress: number; needed: number } | null
  /** The side map: where the player is and faces, and the one current mission target. */
  minimap: {
    /** Player tile and facing (0 down, 1 left, 2 right, 3 up). */
    px: number
    py: number
    dir: number
    /** The mission target in map pixels, with the distance in metres and a direction hint. */
    target: { x: number; y: number; label: string; meters: number; dir: string } | null
    area: string
    /** Places marked on the map: home, coworking, hire spots, marketing, food, jobs, banks, investors. */
    pois: Poi[]
    /** The outdoor region the player is in, for the full-screen map. */
    region: string
  } | null
  minimapOpen: boolean
  /** The full-screen interactive city map. */
  mapOpen: boolean
  /** The two friends, in key order: 1 is the first, 2 the second. */
  party: { n: number; name: string }[]
  /** A full-screen curtain. An empty string is a plain fade with no words. */
  fade: string | null
  ride: string | null
  chatOpen: boolean
  touch: boolean
}

let state: UiState = {
  screen: 'loading',
  connected: false,
  ai: false,
  chatter: [],
  online: 0,
  chars: [],
  error: null,
  me: null,
  company: null,
  board: [],
  news: [],
  chat: [],
  toasts: [],
  prompt: null,
  area: '',
  clock: '',
  dialog: null,
  phone: null,
  panel: null,
  work: null,
  timelapse: null,
  minigame: null,
  minimap: null,
  minimapOpen: true,
  mapOpen: false,
  party: [],
  fade: null,
  ride: null,
  chatOpen: false,
  touch: typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0),
}

const subs = new Set<() => void>()

export const getUi = () => state

export function setUi(patch: Partial<UiState> | ((s: UiState) => Partial<UiState>)): void {
  const p = typeof patch === 'function' ? patch(state) : patch
  let changed = false
  for (const k of Object.keys(p) as (keyof UiState)[]) if (state[k] !== p[k]) changed = true
  if (!changed) return
  state = { ...state, ...p }
  for (const s of subs) s()
}

export function useUi<T>(pick: (s: UiState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => pick(state),
  )
}

let toastId = 1
export function toast(text: string, kind: Toast['kind'] = 'info'): void {
  const id = toastId++
  setUi((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }))
  setTimeout(() => setUi((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'bad' ? 6500 : 4500)
}

/** True while a menu, dialog or text box should own the keyboard. */
export const uiBusy = () => !!(state.dialog || state.phone || state.panel || state.chatOpen || state.fade || state.minigame || state.mapOpen)
