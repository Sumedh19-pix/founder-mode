// The world on disk: one SQLite file (./data/world.db; mount a persistent disk at /app/data on
// Render). Players, companies, rented units and what NPCs remember are JSON rows; the server
// holds the live copies in memory and writes the changed ones back every few seconds.

import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Company, NewsItem, Player } from '../src/shared/model'
import type { UnitState } from '../src/worlds/sf/maps'
import type { NpcMemory } from './prompts'

export class Store {
  readonly db: Database

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new Database(path, { create: true })
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, account TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS players_account ON players(account);
      CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS units (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS memories (owner TEXT NOT NULL, npc TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (owner, npc));
      CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
    `)
  }

  players(): { account: string; player: Player }[] {
    return (this.db.query('SELECT account, data FROM players').all() as { account: string; data: string }[]).map((r) => ({ account: r.account, player: JSON.parse(r.data) as Player }))
  }
  companies(): Company[] {
    return (this.db.query('SELECT data FROM companies').all() as { data: string }[]).map((r) => JSON.parse(r.data) as Company)
  }
  units(): UnitState[] {
    return (this.db.query('SELECT data FROM units').all() as { data: string }[]).map((r) => JSON.parse(r.data) as UnitState)
  }
  news(limit: number): NewsItem[] {
    return (this.db.query('SELECT data FROM news ORDER BY id DESC LIMIT ?').all(limit) as { data: string }[]).map((r) => JSON.parse(r.data) as NewsItem).reverse()
  }

  savePlayer(account: string, p: Player): void {
    this.db.query('INSERT INTO players (id, account, data, updated) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET data = ?3, updated = ?4').run(p.id, account, JSON.stringify(p), Date.now())
  }
  deletePlayer(id: string): void {
    this.db.query('DELETE FROM players WHERE id = ?').run(id)
  }
  saveCompany(c: Company): void {
    this.db.query('INSERT INTO companies (id, data, updated) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET data = ?2, updated = ?3').run(c.id, JSON.stringify(c), Date.now())
  }
  saveUnit(u: UnitState): void {
    if (!u.tenant && !u.furniture.length) this.db.query('DELETE FROM units WHERE id = ?').run(u.id)
    else this.db.query('INSERT INTO units (id, data) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET data = ?2').run(u.id, JSON.stringify(u))
  }
  memory(owner: string, npc: string): NpcMemory | undefined {
    const row = this.db.query('SELECT data FROM memories WHERE owner = ? AND npc = ?').get(owner, npc) as { data: string } | null
    return row ? (JSON.parse(row.data) as NpcMemory) : undefined
  }
  saveMemory(owner: string, npc: string, m: NpcMemory): void {
    this.db.query('INSERT INTO memories (owner, npc, data) VALUES (?1, ?2, ?3) ON CONFLICT(owner, npc) DO UPDATE SET data = ?3').run(owner, npc, JSON.stringify(m))
  }
  addNews(n: NewsItem): void {
    this.db.query('INSERT INTO news (data) VALUES (?)').run(JSON.stringify(n))
    // Keep the latest 500.
    this.db.query('DELETE FROM news WHERE id <= (SELECT MAX(id) - 500 FROM news)').run()
  }
  /** Deletes the news items whose text the test matches. */
  deleteNews(test: (text: string) => boolean): void {
    const rows = this.db.query('SELECT id, data FROM news').all() as { id: number; data: string }[]
    for (const r of rows) if (test((JSON.parse(r.data) as NewsItem).text)) this.db.query('DELETE FROM news WHERE id = ?').run(r.id)
  }
  transaction(fn: () => void): void {
    this.db.transaction(fn)()
  }
}
