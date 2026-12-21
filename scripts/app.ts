// Build the standalone macOS app: the page, the server (one Bun binary), then the .app itself.
//   bun run app:build
// The result is build/app/mac-arm64/Founder Mode.app and a copy at ./Founder Mode.app.
import { cpSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const built = join(root, 'build', 'app', 'mac-arm64', 'Founder Mode.app')
const copy = join(root, 'Founder Mode.app')

async function run(cmd: string[]) {
  const p = Bun.spawn(cmd, { cwd: root, stdout: 'inherit', stderr: 'inherit' })
  const code = await p.exited
  if (code !== 0) {
    console.error(`Failed: ${cmd.join(' ')}`)
    process.exit(code)
  }
}

console.log('1/3 page')
await run([process.execPath, 'x', 'vite', 'build'])

console.log('2/3 server binary')
await run([
  process.execPath,
  'build',
  '--compile',
  '--minify',
  'electron/server-entry.ts',
  '--outfile',
  'build/founder-mode-server',
])

console.log('3/3 app bundle')
await run([process.execPath, 'x', 'electron-builder', '--mac', '--arm64', '--config', 'electron-builder.yml'])

if (!existsSync(built)) {
  console.error(`No app at ${built}`)
  process.exit(1)
}
rmSync(copy, { recursive: true, force: true })
cpSync(built, copy, { recursive: true, verbatimSymlinks: true })
console.log(`Done: ${copy}`)
