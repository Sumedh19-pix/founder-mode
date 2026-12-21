// Development: the game server on 5282 (reloads on change) and Vite on 5281 (which forwards
// /ws and /api to it). Open http://localhost:5281.
// The dev server uses the same save folder as the Mac app, so a run moves between both.
import { homedir } from 'node:os'
import { join } from 'node:path'
const shared = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'Founder Mode', 'data') : undefined
const env = { ...process.env, PORT: '5282', FOUNDER_MODE_SHARED_DATA: '1', ...(shared && !process.env.DATA_DIR ? { DATA_DIR: shared } : {}) }
const server = Bun.spawn(['bun', '--watch', 'server/main.ts'], { env, stdout: 'inherit', stderr: 'inherit' })
const vite = Bun.spawn(['bun', 'x', 'vite', '--host', '127.0.0.1'], { stdout: 'inherit', stderr: 'inherit' })
const shutdown = () => {
  server.kill()
  vite.kill()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
await Promise.race([server.exited, vite.exited])
shutdown()
export {}
