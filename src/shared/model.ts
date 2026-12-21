// The game's state as the server keeps it and the page shows it: players (characters),
// companies, employees, deals, lawsuits. Plain JSON, so it goes straight into SQLite and over
// the socket.

import type { Look } from '../engine/art/people'

export const SKILLS = ['engineering', 'product', 'design', 'sales', 'marketing', 'fundraising', 'leadership', 'finance', 'charisma'] as const
export type Skill = (typeof SKILLS)[number]
export type Skills = Record<Skill, number>

/** XP to reach a level: level n needs 100 * n^1.6 in total. */
export const levelOf = (xp: number) => Math.floor(Math.pow(Math.max(0, xp) / 100, 1 / 1.6)) + 1

export interface Item {
  id: string
  qty: number
}

export interface Membership {
  /** Game day it runs out. */
  until: number
}

export interface Player {
  id: string
  name: string
  look: Look
  created: number
  companyId: string | null
  /** Personal savings, USD. */
  cash: number
  /** Salary the company pays them, USD a year. */
  salary: number
  energy: number
  fullness: number
  mood: number
  health: number
  /** Experience per skill. */
  xp: Skills
  items: Item[]
  /** Worn: vest, hoodie, sneakers... (item ids). */
  wearing: string[]
  /** Best laptop owned (speeds up work). */
  laptop: number
  vehicle: string | null
  home: string | null
  memberships: Record<string, Membership>
  story: { step: number; flags: Record<string, number | boolean | string> }
  pos: { map: string; x: number; y: number }
  /** Game day of the last daily bill (rent, food). */
  billedDay: number
  stats: Record<string, number>
  jail: { until: number; bail: number; charge: string; court: boolean } | null
  /** Deals waiting for the player's answer. */
  offers: Deal[]
  /** NPCs they know: key -> short note. */
  contacts: { key: string; name: string; role: string; where: string; met: number }[]
  /** "Who are you looking for?" requests the city is answering. */
  scouting: { key: string; desc: string; map: string; x: number; y: number; until: number }[]
  dead: boolean
  deathReason?: string
  lastSeen: number
  /** The Yap founder this character is ('yedhu', 'sumedh', 'atharv'), if any. */
  founder?: string
  /** Milliseconds the game clock moved for this character alone (a night's sleep). */
  clockShift?: number
  /** Wall time of the last save (manual or automatic). */
  savedAt?: number
  /** What the two friends remember the player saying, kept across saves. */
  partyAnswers?: Record<string, { text: string; at: number }>
  /** The five story numbers choices move: runway, reputation, team, quality, friends. */
  storyStats?: { runway: number; reputation: number; team: number; quality: number; friends: number }
  /** Boss fights this run has met, and the one in progress. */
  boss?: { id: string; bossHp: number; stake: number; turn: number; friendUsed: boolean; log: string[]; over: 'win' | 'lose' | 'draw' | null } | null
  /** Endings this character has reached, newest last. */
  endingsSeen?: string[]
}

export interface Thesis {
  category: string
  customer: 'consumer' | 'smb' | 'enterprise' | 'developer' | 'government'
  motion: 'marketing' | 'sales' | 'community' | 'partnerships'
  industries: string[]
  /** 1 (easy) .. 10 (moonshot). */
  difficulty: number
  /** Total addressable market, USD a year. */
  market: number
  /** Engineering days to a first version. */
  buildDays: number
  /** Monthly price per paying user (consumer) or contract value per month (business). */
  price: number
  grossMargin: number
  /** 0..1: how much users bring users. */
  viral: number
  /** 0..1: legal and regulatory drag. */
  regulatory: number
  /** 0..100: how good the idea is. */
  score: number
  critique: string
  strengths: string[]
  risks: string[]
  skills: Skill[]
  /** Who to look for: "procurement leads at logistics companies". */
  idealCustomer: string
  pitchHook: string
}

export interface Employee {
  key: string
  name: string
  role: string
  title: string
  look: Look
  skills: Partial<Skills>
  /** Annual, USD. */
  salary: number
  /** Percent of the company. */
  equity: number
  morale: number
  /** 0..2: output multiplier from the last week. */
  performance: number
  hired: number
  contribution: { eng: number; sales: number; marketing: number; other: number }
}

export interface Round {
  day: number
  name: string
  amount: number
  postMoney: number
  investors: string[]
}

export interface Deal {
  id: string
  kind: 'invest' | 'buy' | 'hire' | 'loan' | 'acquire' | 'settle' | 'partner' | 'intro'
  from: { key: string; name: string; role: string }
  /** USD: investment, contract value per month, salary per year, loan principal. */
  amount: number
  /** invest: post-money valuation; hire: equity %; loan: interest %. */
  terms: number
  note: string
  expires: number
  data?: Record<string, unknown>
}

export interface Competitor {
  name: string
  blurb: string
  strength: number
  cash: number
  aggression: number
  /** Share of the market they hold, 0..1. */
  share: number
  sued?: boolean
}

export interface Lawsuit {
  id: string
  /** Who is suing whom. */
  plaintiff: string
  defendant: string
  claim: string
  damages: number
  /** Game day of the hearing. */
  hearing: number
  status: 'filed' | 'won' | 'lost' | 'settled' | 'dismissed'
  ours: 'plaintiff' | 'defendant'
  /** The other side, when it's another player's company: its id. Both companies hold a copy. */
  vs?: string
  /** What each side told the judge, for a case between two players' companies. */
  statements?: { plaintiff?: string; defendant?: string }
}

export interface CompanyDay {
  day: number
  cash: number
  mrr: number
  users: number
  burn: number
  valuation: number
}

export interface Company {
  id: string
  name: string
  oneLiner: string
  idea: string
  thesis: Thesis
  founders: string[]
  founderNames: string[]
  created: number
  inviteCode: string
  stage: 'building' | 'launched' | 'scaling' | 'public' | 'dead'
  cash: number
  raised: number
  /** Last round's post-money valuation. */
  postMoney: number
  /** Founders' combined ownership, percent. */
  founderPct: number
  rounds: Round[]
  product: { version: number; progress: number; needed: number; quality: number; launched: boolean; launchDay: number | null; features: string[] }
  users: number
  paying: number
  customers: number
  mrr: number
  pipeline: number
  marketing: { budget: number; reach: number; until: number }
  employees: Employee[]
  office: string | null
  /** More suites leased as the team grows (their rent and desks are in rent and seats). */
  extraOffices?: string[]
  seats: number
  rent: number
  morale: number
  hype: number
  reputation: number
  /** 0..100: how much the company has lied to people who wrote it cheques. */
  fraud: number
  lawsuits: Lawsuit[]
  competitors: Competitor[]
  focus: { area: string; until: number; boost: number } | null
  history: CompanyDay[]
  log: { day: number; text: string }[]
  /** Game day of the last simulated day and how many company days have passed. */
  simDay: number
  age: number
  /** Days the bank balance has been negative. */
  underwater: number
  valuation: number
  ipo: { day: number; price: number; raised: number } | null
}

/** What everyone sees of a player in the world. */
export interface PeerView {
  id: string
  name: string
  look: Look
  company?: string
  map: string
  x: number
  y: number
  dir: number
  pose: string
  ride: string | null
  moving: boolean
}

export interface LeaderRow {
  id: string
  name: string
  founders: string[]
  valuation: number
  mrr: number
  stage: Company['stage']
  office: string | null
  employees: number
}

export interface NewsItem {
  day: number
  at: number
  text: string
  kind: 'raise' | 'launch' | 'ipo' | 'dead' | 'lawsuit' | 'hire' | 'world' | 'jail' | 'rival'
}

export const blankSkills = (): Skills => ({ engineering: 0, product: 0, design: 0, sales: 0, marketing: 0, fundraising: 0, leadership: 0, finance: 0, charisma: 0 })
