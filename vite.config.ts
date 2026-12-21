// The game is one page (dist/client) and one Bun server (server/main.ts) that serves it,
// keeps the shared world and calls the model. `bun run dev` runs both: Vite on 5281 and the
// server on 5282, with Vite forwarding the socket and the API to the server.
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = { target: 'http://127.0.0.1:5282' }

export default defineConfig({
  plugins: [react()],
  server: { port: 5281, strictPort: true, proxy: { '/api': server, '/ws': { ...server, ws: true } } },
  build: { outDir: 'dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
})
