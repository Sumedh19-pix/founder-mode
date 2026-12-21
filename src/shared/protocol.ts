// Messages between the page and the server, as JSON over one WebSocket (/ws).
import type { Look } from '../engine/art/people'
import type { UnitState } from '../worlds/sf/maps'
import type { Company, LeaderRow, NewsItem, Player } from './model'

export interface CharSummary {
  id: string
  name: string
  look: Look
  company: string | null
  dead: boolean
  lastSeen: number
  /** The founder this save plays, if any. */
  founder?: string | null
  /** Where the story stands in this save. */
  chapter: number
  chapterTitle: string
  stepTitle: string
  /** Wall time of the last save, and the game day and clock at that moment. */
  savedAt: number
  clock: string
  /** Endings this save has reached, for the title screen. */
  endingsSeen?: string[]
}

/** A peer's position: id, x, y, dir, pose, ride, moving. */
export type PeerPos = [string, number, number, number, string, string | null, boolean]

export type ClientMsg =
  | { t: 'hello'; key: string }
  | { t: 'create'; name: string; look: Look; founder?: string }
  /** A fresh run on this machine: the new save is written before the old one goes. */
  | { t: 'newgame'; name: string; look: Look; founder?: string }
  | { t: 'select'; id: string }
  | { t: 'delete'; id: string }
  | { t: 'leave' }
  | { t: 'pos'; map: string; x: number; y: number; dir: number; pose: string; ride: string | null; moving: boolean }
  | { t: 'chat'; ch: 'local' | 'global' | 'team'; text: string }
  | { t: 'act'; id: number; a: string; p: Record<string, unknown> }

export type ServerMsg =
  | { t: 'hello'; chars: CharSummary[]; now: number; ai: boolean; online: number }
  | { t: 'joined'; me: Player; company: Company | null; now: number; board: LeaderRow[]; news: NewsItem[]; chatter: string[] }
  /** Lines strangers say out loud, written by the model from what is happening in the world. */
  | { t: 'chatter'; lines: string[] }
  | { t: 'me'; me: Player }
  | { t: 'co'; company: Company | null }
  | { t: 'peers'; map: string; list: PeerPos[] }
  | { t: 'peer'; id: string; name: string; look: Look; company: string | null }
  | { t: 'chat'; from: string; name: string; ch: string; text: string; at: number }
  | { t: 'res'; id: number; ok: boolean; msg?: string; data?: unknown }
  | { t: 'toast'; text: string; kind?: 'good' | 'bad' | 'info' }
  | { t: 'news'; item: NewsItem }
  | { t: 'board'; rows: LeaderRow[] }
  | { t: 'unit'; unit: UnitState }
  | { t: 'warp'; map: string; x: number; y: number; why: string }
  | { t: 'time'; now: number; online: number }
  | { t: 'err'; msg: string }
