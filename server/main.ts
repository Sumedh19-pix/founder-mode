// The hosted game (Render web service, Dockerfile): the built page, the shared world over a
// WebSocket at /ws, a public leaderboard at /api/leaderboard, and /healthz. The world is saved to
// ./data/world.db every few seconds and on shutdown.
//   bun run build && bun run serve
// Never send X-Frame-Options or a frame-ancestors CSP: Community plays the game in a frame.

import { stat } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'
import { buildCity } from '../src/worlds/sf/city'
import { aiAvailable, aiStats } from './ai'
import { Store } from './db'
import { type Session, type SocketData, World } from './world'

const MAX_SOCKETS = 800
const SOCKETS_PER_IP = 12
const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }

export function startServer(port: number, opts: { dataDir?: string; clientDir?: string } = {}) {
  const store = new Store(opts.dataDir === ':memory:' ? ':memory:' : join(opts.dataDir ?? join(process.cwd(), 'data'), 'world.db'))
  buildCity()
  const desk = process.env.FOUNDER_MODE_DESKTOP === '1' || process.env.FOUNDER_MODE_SHARED_DATA === '1'
  const world = new World(store, { adoptOrphans: desk })
  const root = normalize(opts.clientDir ?? join(process.cwd(), 'dist', 'client'))
  const gzipped = new Map<string, Uint8Array<ArrayBuffer>>()
  const perIp = new Map<string, number>()
  const sessions = new WeakMap<object, Session>()

  async function page(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers })
    let path: string
    try {
      path = decodeURIComponent(new URL(request.url).pathname)
    } catch {
      return new Response(null, { status: 400, headers })
    }
    let file = normalize(join(root, path === '/' ? 'index.html' : path))
    let isFile = file.startsWith(root + sep) && (await stat(file).then((s) => s.isFile(), () => false))
    if (!isFile && !path.includes('.')) {
      file = join(root, 'index.html')
      isFile = await stat(file).then((s) => s.isFile(), () => false)
    }
    if (!isFile) return new Response('Not found', { status: 404, headers })
    const found = Bun.file(file)
    const out: Record<string, string> = { ...headers, 'Content-Type': found.type, 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', Vary: 'Accept-Encoding' }
    if (!/\bgzip\b/.test(request.headers.get('accept-encoding') ?? '')) return new Response(request.method === 'HEAD' ? null : found, { headers: out })
    let body = gzipped.get(file)
    if (!body) gzipped.set(file, (body = Bun.gzipSync(new Uint8Array(await found.arrayBuffer()))))
    return new Response(request.method === 'HEAD' ? null : body, { headers: { ...out, 'Content-Encoding': 'gzip' } })
  }

  const server = Bun.serve<SocketData>({
    port,
    async fetch(request, srv) {
      const url = new URL(request.url)
      if (url.pathname === '/healthz') return Response.json({ ok: true, online: world.online.size, ai: aiAvailable() }, { headers: { 'Cache-Control': 'no-store' } })
      if (url.pathname === '/api/leaderboard') return Response.json({ rows: world.leaderboard(), news: world.news.slice(-20) }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } })
      if (url.pathname === '/api/stats') return Response.json({ ai: aiStats(), players: world.players.size, companies: world.companies.size, online: world.online.size }, { headers: { 'Cache-Control': 'no-store' } })
      if (url.pathname === '/ws') {
        const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || srv.requestIP(request)?.address || 'unknown'
        if (world.sessions.size >= MAX_SOCKETS || (perIp.get(ip) ?? 0) >= SOCKETS_PER_IP) return new Response('Busy', { status: 503, headers })
        if (srv.upgrade(request, { data: { ip } })) return undefined
        return new Response('Expected a WebSocket', { status: 400, headers })
      }
      return page(request)
    },
    websocket: {
      maxPayloadLength: 16 * 1024,
      idleTimeout: 120,
      open(ws) {
        perIp.set(ws.data.ip, (perIp.get(ws.data.ip) ?? 0) + 1)
        sessions.set(ws, world.open(ws))
      },
      message(ws, raw) {
        const s = sessions.get(ws)
        if (s) void world.message(s, raw)
      },
      close(ws) {
        const n = (perIp.get(ws.data.ip) ?? 1) - 1
        if (n <= 0) perIp.delete(ws.data.ip)
        else perIp.set(ws.data.ip, n)
        const s = sessions.get(ws)
        if (s) world.close(s)
      },
    },
  })

  const timers = [
    setInterval(() => world.tick(), 1000),
    setInterval(() => world.peers(), 200),
    setInterval(() => world.flush(), 5000),
    setInterval(() => world.broadcast({ t: 'time', now: Date.now(), online: world.online.size }), 15_000),
  ]
  const stop = () => {
    for (const t of timers) clearInterval(t)
    world.flush()
    server.stop(true)
  }
  return { server, world, stop }
}

if (import.meta.main) {
  const port = Number(process.env.PORT) || 3000
  const { stop } = startServer(port)
  console.log(`Founder Mode on port ${port} (model: ${aiAvailable() ? 'connected' : 'none, rule-based characters'})`)
  for (const sig of ['SIGINT', 'SIGTERM'] as const)
    process.on(sig, () => {
      stop()
      process.exit(0)
    })
}
