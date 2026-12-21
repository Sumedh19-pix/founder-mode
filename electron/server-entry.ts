// Entry for the desktop app: the same server as `bun run serve`, but on a free port and with the
// page and the database taken from the app bundle (see electron/main.cjs).
// `bun build --compile` turns this into one binary that has the Bun runtime inside it.
import { startServer } from '../server/main.ts'

const port = Number(process.env.PORT ?? 0)
const { server, stop } = startServer(port, {
  dataDir: process.env.DATA_DIR,
  clientDir: process.env.CLIENT_DIR,
})

// The window waits for this line to know the port.
console.log(`FOUNDER_MODE_READY ${server.port}`)

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => {
    stop()
    process.exit(0)
  })
