// Founder Mode desktop shell.
// It starts the game server (the compiled server/main.ts) on a free local port, then shows the
// game in one window. Closing the window stops the server. A second launch only focuses this one.
const { app, BrowserWindow, Menu, dialog, screen } = require('electron')
const { spawn } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')

const WIDTH = 1280
const HEIGHT = 800
const MIN_WIDTH = 960
const MIN_HEIGHT = 600
const APP_NAME = 'Founder Mode'

let win = null
let child = null
let quitting = false

app.setName(APP_NAME)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

function binary() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'bin', 'founder-mode-server')
  return path.join(__dirname, '..', 'build', 'founder-mode-server')
}

function clientDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'client')
  return path.join(__dirname, '..', 'dist', 'client')
}

function dataDir() {
  const dir = path.join(app.getPath('userData'), 'data')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

// Keep the last window size and place between launches, if a screen can still show it.
function boundsFile() {
  return path.join(app.getPath('userData'), 'window.json')
}

function savedBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'))
    if (![b.x, b.y, b.width, b.height].every(Number.isFinite)) return null
    if (b.width < MIN_WIDTH || b.height < MIN_HEIGHT) return null
    const visible = screen.getAllDisplays().some((d) => {
      const a = d.workArea
      return b.x < a.x + a.width - 100 && b.x + b.width > a.x + 100 && b.y < a.y + a.height - 80 && b.y + b.height > a.y + 40
    })
    return visible ? b : null
  } catch {
    return null
  }
}

let boundsTimer = null
function rememberBounds() {
  if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return
  clearTimeout(boundsTimer)
  boundsTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return
    try {
      fs.writeFileSync(boundsFile(), JSON.stringify(win.getNormalBounds()))
    } catch {
      // A missing or locked file only costs the next launch its window place.
    }
  }, 350)
}

// A fixed local port keeps the page origin (and its localStorage key) the same on every launch.
const APP_PORT = '47821'

// The save key lives in a file next to the save data, so a run is found on every launch even if
// the port changes or the browser storage is cleared.
function deviceKey() {
  const file = path.join(app.getPath('userData'), 'device-key.txt')
  try {
    const k = fs.readFileSync(file, 'utf8').trim()
    if (/^[a-zA-Z0-9_-]{32,128}$/.test(k)) return k
  } catch {
    // First launch: make one below.
  }
  const k = require('node:crypto').randomBytes(24).toString('hex')
  try {
    fs.writeFileSync(file, k, { mode: 0o600 })
  } catch {
    // A read-only home still works: the key is only stable for this launch then.
  }
  return k
}

// Start the server and resolve with its port. Try the fixed port first, then any free port.
function startServer(port = APP_PORT) {
  return new Promise((resolve, reject) => {
    const file = binary()
    if (!fs.existsSync(file)) return reject(new Error(`The game server is missing: ${file}`))
    child = spawn(file, [], {
      env: { ...process.env, PORT: port, DATA_DIR: dataDir(), CLIENT_DIR: clientDir(), FOUNDER_MODE_DESKTOP: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let ready = false
    let out = ''
    let err = ''
    const timer = setTimeout(() => {
      if (!ready) reject(new Error(`The game server did not start.\n${err || out}`))
    }, 30_000)
    child.stdout.on('data', (chunk) => {
      out += String(chunk)
      const found = out.match(/FOUNDER_MODE_READY (\d+)/)
      if (found && !ready) {
        ready = true
        clearTimeout(timer)
        resolve(Number(found[1]))
      }
    })
    child.stderr.on('data', (chunk) => {
      err += String(chunk)
    })
    child.on('error', (e) => {
      clearTimeout(timer)
      if (!ready) reject(e)
    })
    child.on('exit', (code) => {
      child = null
      if (!ready) {
        clearTimeout(timer)
        // The fixed port may be busy: retry once on a free port.
        if (port !== '0') startServer('0').then(resolve, reject)
        else reject(new Error(`The game server stopped with code ${code}.\n${err || out}`))
      } else if (!quitting) {
        dialog.showErrorBox(APP_NAME, 'The game server stopped. The game window will close.')
        stop()
      }
    })
  })
}

function menu() {
  return Menu.buildFromTemplate([
    {
      label: APP_NAME,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'Game',
      submenu: [
        {
          label: 'Save',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            if (win && !win.isDestroyed()) win.webContents.executeJavaScript('window.pixelworld && window.pixelworld.game ? window.pixelworld.game.saveGame() : null')
          },
        },
      ],
    },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }],
    },
  ])
}

function stop() {
  if (quitting) return Promise.resolve()
  quitting = true
  const running = child
  child = null
  if (!running) return Promise.resolve()
  return new Promise((resolve) => {
    if (running.exitCode !== null) return resolve()
    const hard = setTimeout(() => running.kill('SIGKILL'), 3000)
    running.once('exit', () => {
      clearTimeout(hard)
      resolve()
    })
    running.kill('SIGTERM')
  })
}

async function open() {
  let port
  try {
    port = await startServer()
  } catch (e) {
    dialog.showErrorBox(APP_NAME, String(e && e.message ? e.message : e))
    app.quit()
    return
  }

  const bounds = savedBounds()
  win = new BrowserWindow({
    width: bounds?.width ?? WIDTH,
    height: bounds?.height ?? HEIGHT,
    x: bounds?.x,
    y: bounds?.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    show: false,
    backgroundColor: '#1c1a2b',
    title: 'Founder Mode: San Francisco',
    webPreferences: { backgroundThrottling: false, spellcheck: false },
  })
  win.on('resize', rememberBounds)
  win.on('move', rememberBounds)
  win.on('close', () => {
    if (!win || win.isDestroyed()) return
    try {
      fs.writeFileSync(boundsFile(), JSON.stringify(win.getNormalBounds()))
    } catch {
      // Ignore: the size is a convenience, not a save.
    }
  })
  win.setMenu(menu())
  win.once('ready-to-show', () => win.show())
  const key = deviceKey()
  const gameUrl = `http://127.0.0.1:${port}/?key=${key}`
  win.webContents.on('did-finish-load', () => {
    const url = win.webContents.getURL()
    // Only the local game is allowed to load inside the app.
    if (url && !url.startsWith(`http://127.0.0.1:${port}/`) && !url.startsWith(`http://localhost:${port}/`)) win.loadURL(gameUrl)
  })
  // Never open a browser from the game; there are no outside links in it.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.on('closed', () => {
    win = null
  })
  win.loadURL(gameUrl)

  // Optional check for packaging work: FOUNDER_MODE_SHOT=/path/to.png writes a picture of the
  // game in the window, a few facts about the page next to it, then closes the window.
  const shot = process.env.FOUNDER_MODE_SHOT
  if (shot) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await win.capturePage()
        fs.writeFileSync(shot, image.toPNG())
        const facts = await win.webContents.executeJavaScript(`(async () => {
          const c = document.querySelector('canvas')
          const ctx = new AudioContext()
          await ctx.resume()
          return { title: document.title, host: location.host, canvas: c ? [c.width, c.height, Math.round(c.clientWidth), Math.round(c.clientHeight)] : null, audio: ctx.state, game: typeof window.pixelworld }
        })()`)
        fs.writeFileSync(`${shot}.json`, JSON.stringify(facts, null, 2))
        win.close()
      }, Number(process.env.FOUNDER_MODE_SHOT_MS || 12000))
    })
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
  })
  app.on('before-quit', (event) => {
    if (quitting) return
    event.preventDefault()
    stop().then(() => app.quit())
  })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(open)
}
