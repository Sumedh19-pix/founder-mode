// Draws a map: ground painted in 16-tile chunks (cached, a few new ones per frame), then
// objects, buildings and people sorted by where they touch the ground, then the time of day
// (darkness with pools of light, glowing windows), the fog, and name tags and speech bubbles.

import type { Actor } from './actors'
import { walkFrame } from './actors'
import { type Canvas, makeCanvas, pixToCanvas } from './art/canvas'
import { PERSON_H, PERSON_W, type Look, paintPerson } from './art/people'
import { Pix } from './art/pix'
import { hashStr, noise2 } from './math'
import { type GameMap, TILE } from './types'

const CHUNK = 16
const CHUNK_PX = CHUNK * TILE

export interface Drawable {
  key: string
  /** Sprite top-left, map pixels. */
  x: number
  y: number
  w: number
  h: number
  /** Map y where it meets the ground (sort key). */
  base: number
  frames: number
  fps: number
  floor?: boolean
  paint(p: Pix, frame: number): void
  glow?(p: Pix, frame: number): void
  light?: { x: number; y: number; radius: number; color: string }
  /** Drawn see-through when the player is behind it (tall buildings). */
  fade?: boolean
}

export interface Lighting {
  /** 0 = full day, 1 = deepest night. */
  dark: number
  /** Colour wash for dawn and dusk. */
  tint?: string
  tintAlpha?: number
  /** 0..1 fog. */
  fog: number
  time: number
}

export interface VehicleSprite {
  key: string
  w: number
  h: number
  paint(p: Pix): void
  lift: number
}

export class Renderer {
  readonly canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  zoom = 3
  cam = { x: 0, y: 0 }
  private map: GameMap | null = null
  private chunks = new Map<string, Canvas>()
  private sprites = new Map<string, Canvas>()
  private index = new Map<number, Drawable[]>()
  private floors: Drawable[] = []
  private dark: Canvas = makeCanvas(1, 1)
  private fogTex: Canvas | null = null
  private chunkBudget = 0
  /** Painted per new map, so we can show a loading veil until the first screen is ready. */
  pendingChunks = 0
  /** A short black fade over a map change, so doors do not snap. */
  private fadeStart = 0
  /** Name tag layout is reused until someone moves: measuring text every frame is not free. */
  private tagKey = 0
  private tagLayout: { a: Actor; x: number; y: number; w: number; h: number }[] = []
  private tagWidths = new Map<string, number>()
  private tagTaken: { x: number; y: number; w: number; h: number }[] = []
  vehicleSprite: ((a: Actor) => VehicleSprite | null) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  /**
   * Fits the canvas to its box at device resolution. The art is scaled by a whole number of
   * screen pixels, and the canvas keeps a 16:10 shape inside the window, letterboxed, so a
   * resized window never stretches or blurs it.
   */
  resize(tilesAcross = 26): void {
    const parent = this.canvas.parentElement
    const boxW = parent?.clientWidth || window.innerWidth
    const boxH = parent?.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    let cw = boxW
    let ch = Math.round(boxW / 1.6)
    if (ch > boxH) {
      ch = boxH
      cw = Math.round(boxH * 1.6)
    }
    const zoomCss = Math.max(1, Math.round(cw / (tilesAcross * TILE)))
    // Snap the content to whole art pixels: any leftover is the letterbox.
    cw = Math.max(8, Math.floor(cw / zoomCss)) * zoomCss
    ch = Math.max(6, Math.floor(ch / zoomCss)) * zoomCss
    const w = Math.floor(cw * dpr)
    const h = Math.floor(ch * dpr)
    this.canvas.style.width = `${cw}px`
    this.canvas.style.height = `${ch}px`
    this.canvas.style.left = `${Math.floor((boxW - cw) / 2)}px`
    this.canvas.style.top = `${Math.floor((boxH - ch) / 2)}px`
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.zoom = zoomCss * dpr
  }

  setMap(map: GameMap, drawables: Drawable[]): void {
    if (this.map && this.map.id !== map.id) this.fadeStart = performance.now()
    if (this.map?.id !== map.id) {
      // Keep a few chunks of the outdoors when stepping inside and back.
      for (const k of [...this.chunks.keys()]) if (!k.startsWith(`${map.id}|`) && this.chunks.size > 48) this.chunks.delete(k)
    }
    this.map = map
    this.index.clear()
    this.floors = []
    for (const d of drawables) {
      if (d.floor) this.floors.push(d)
      const cx0 = Math.floor(d.x / CHUNK_PX)
      const cx1 = Math.floor((d.x + d.w) / CHUNK_PX)
      const cy = Math.floor(d.base / CHUNK_PX)
      for (let cx = cx0; cx <= cx1; cx++) {
        const k = cy * 4096 + cx
        const list = this.index.get(k)
        if (list) list.push(d)
        else this.index.set(k, [d])
      }
    }
  }

  get viewW(): number {
    return this.canvas.width / this.zoom
  }
  get viewH(): number {
    return this.canvas.height / this.zoom
  }

  /** Centres the camera on a point, keeping small maps centred and big ones inside their edges. */
  follow(x: number, y: number, dt: number): void {
    if (!this.map) return
    const mw = this.map.w * TILE
    const mh = this.map.h * TILE
    let tx = x - this.viewW / 2
    let ty = y - this.viewH / 2 - 16
    tx = mw <= this.viewW ? (mw - this.viewW) / 2 : Math.max(0, Math.min(mw - this.viewW, tx))
    ty = mh <= this.viewH ? (mh - this.viewH) / 2 : Math.max(0, Math.min(mh - this.viewH, ty))
    const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 10)
    this.cam.x += (tx - this.cam.x) * k
    this.cam.y += (ty - this.cam.y) * k
  }

  screenToMap(sx: number, sy: number): [number, number] {
    const dpr = this.canvas.width / this.canvas.clientWidth
    return [this.cam.x + (sx * dpr) / this.zoom, this.cam.y + (sy * dpr) / this.zoom]
  }

  mapToScreen(x: number, y: number): [number, number] {
    const dpr = this.canvas.width / this.canvas.clientWidth
    return [((x - this.cam.x) * this.zoom) / dpr, ((y - this.cam.y) * this.zoom) / dpr]
  }

  private sprite(key: string, w: number, h: number, paint: (p: Pix) => void): Canvas {
    let c = this.sprites.get(key)
    if (!c) {
      const p = new Pix(w, h)
      paint(p)
      c = pixToCanvas(p)
      this.sprites.set(key, c)
      if (this.sprites.size > 6000) {
        // Drop the oldest quarter.
        let n = 1500
        for (const k of this.sprites.keys()) {
          this.sprites.delete(k)
          if (--n <= 0) break
        }
      }
    }
    return c
  }

  private chunk(cx: number, cy: number, frame: number): Canvas | null {
    const map = this.map!
    const key = `${map.id}|${cx}|${cy}|${frame}`
    let c = this.chunks.get(key)
    if (c) {
      this.chunks.delete(key)
      this.chunks.set(key, c)
      return c
    }
    if (this.chunkBudget <= 0) return null
    this.chunkBudget--
    const p = new Pix(CHUNK_PX, CHUNK_PX)
    map.ground.paint(p, cx * CHUNK_PX, cy * CHUNK_PX, frame)
    c = pixToCanvas(p)
    this.chunks.set(key, c)
    if (this.chunks.size > 160) this.chunks.delete(this.chunks.keys().next().value!)
    return c
  }

  private personKey(look: Look): string {
    return String(hashStr(JSON.stringify(look)))
  }

  draw(actors: Actor[], now: number, light: Lighting, focus?: Actor): void {
    const map = this.map
    const ctx = this.ctx
    ctx.imageSmoothingEnabled = false
    const voidColor = map?.void ? `#${(map.void & 0xffffff).toString(16).padStart(6, '0').replace(/(..)(..)(..)/, '$3$2$1')}` : '#16141c'
    ctx.fillStyle = voidColor
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    if (!map) return
    const z = this.zoom
    const camX = Math.round(this.cam.x * z) / z
    const camY = Math.round(this.cam.y * z) / z
    const vw = this.viewW
    const vh = this.viewH
    const sx = (x: number) => Math.round((x - camX) * z)
    const sy = (y: number) => Math.round((y - camY) * z)

    // Ground.
    this.chunkBudget = 3
    const frameAnim = Math.floor(now / 380) % 4
    const cx0 = Math.floor(camX / CHUNK_PX)
    const cy0 = Math.floor(camY / CHUNK_PX)
    const cx1 = Math.floor((camX + vw) / CHUNK_PX)
    const cy1 = Math.floor((camY + vh) / CHUNK_PX)
    let pending = 0
    const order: [number, number][] = []
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) order.push([cx, cy])
    const mid = [(cx0 + cx1) / 2, (cy0 + cy1) / 2]
    order.sort((a, b) => Math.hypot(a[0] - mid[0]!, a[1] - mid[1]!) - Math.hypot(b[0] - mid[0]!, b[1] - mid[1]!))
    for (const [cx, cy] of order) {
      if (cx < 0 || cy < 0 || cx * CHUNK > map.w || cy * CHUNK > map.h) continue
      const animated = map.ground.animated(cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX, CHUNK_PX)
      const c = this.chunk(cx, cy, animated ? frameAnim : 0) ?? (animated ? this.chunks.get(`${map.id}|${cx}|${cy}|0`) ?? null : null)
      if (!c) {
        pending++
        continue
      }
      ctx.drawImage(c as CanvasImageSource, sx(cx * CHUNK_PX), sy(cy * CHUNK_PX), CHUNK_PX * z, CHUNK_PX * z)
    }
    // Warm the ring just outside the view.
    if (this.chunkBudget > 0)
      for (let cy = cy0 - 1; cy <= cy1 + 1 && this.chunkBudget > 0; cy++)
        for (let cx = cx0 - 1; cx <= cx1 + 1 && this.chunkBudget > 0; cx++) {
          if (cx < 0 || cy < 0 || cx * CHUNK > map.w || cy * CHUNK > map.h) continue
          this.chunk(cx, cy, 0)
        }
    this.pendingChunks = pending

    // Floor things, then everything that stands, by base.
    const items: { base: number; draw: () => void }[] = []
    const lights: { x: number; y: number; radius: number; color: string }[] = []
    const glows: (() => void)[] = []
    const drawD = (d: Drawable) => {
      const frame = d.frames > 1 ? Math.floor((now / 1000) * d.fps) % d.frames : 0
      const c = this.sprite(`${d.key}|${frame}`, d.w, d.h, (p) => d.paint(p, frame))
      let alpha = 1
      if (d.fade && focus && focus.y < d.base && focus.y > d.y + 8 && focus.x > d.x && focus.x < d.x + d.w) alpha = 0.45
      if (alpha < 1) ctx.globalAlpha = alpha
      ctx.drawImage(c as CanvasImageSource, sx(d.x), sy(d.y), d.w * z, d.h * z)
      if (alpha < 1) ctx.globalAlpha = 1
      if (d.glow && light.dark > 0.15) {
        const g = this.sprite(`${d.key}|${frame}|glow`, d.w, d.h, (p) => d.glow!(p, frame))
        glows.push(() => ctx.drawImage(g as CanvasImageSource, sx(d.x), sy(d.y), d.w * z, d.h * z))
      }
    }
    for (const d of this.floors) if (d.x < camX + vw && d.x + d.w > camX && d.y < camY + vh && d.y + d.h > camY) drawD(d)
    const seen = new Set<Drawable>()
    for (let cy = cy0 - 1; cy <= cy1 + 40; cy++)
      for (let cx = cx0 - 2; cx <= cx1 + 1; cx++) {
        const list = this.index.get(cy * 4096 + cx)
        if (!list) continue
        for (const d of list) {
          if (d.floor || seen.has(d)) continue
          if (d.x > camX + vw || d.x + d.w < camX || d.y > camY + vh || d.y + d.h < camY) continue
          seen.add(d)
          items.push({ base: d.base, draw: () => drawD(d) })
          if (d.light) lights.push(d.light)
        }
      }
    for (const a of actors) {
      if (a.x < camX - 64 || a.x > camX + vw + 64 || a.y < camY - 64 || a.y > camY + vh + 96) continue
      // Someone sitting is drawn over their chair (whose base is a little lower than their feet).
      items.push({ base: a.pose === 'sit' ? a.y + 14 : a.y, draw: () => this.drawActor(a, sx, sy, z) })
    }
    items.sort((a, b) => a.base - b.base)
    for (const it of items) it.draw()

    // Time of day.
    if (light.dark > 0.02) {
      const dw = Math.ceil(vw / 4)
      const dh = Math.ceil(vh / 4)
      if (this.dark.width !== dw || this.dark.height !== dh) this.dark = makeCanvas(dw, dh)
      const d = this.dark.getContext('2d') as CanvasRenderingContext2D
      d.globalCompositeOperation = 'source-over'
      d.clearRect(0, 0, dw, dh)
      d.fillStyle = `rgba(14, 18, 48, ${0.68 * light.dark})`
      d.fillRect(0, 0, dw, dh)
      d.globalCompositeOperation = 'destination-out'
      for (const l of lights) {
        const x = (l.x - camX) / 4
        const y = (l.y - camY) / 4
        const r = (l.radius * TILE) / 4
        const g = d.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgba(0,0,0,0.85)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        d.fillStyle = g
        d.fillRect(x - r, y - r, r * 2, r * 2)
      }
      for (const a of actors)
        if (a.data?.lamp) {
          const x = (a.x - camX) / 4
          const y = (a.y - camY - 16) / 4
          const g = d.createRadialGradient(x, y, 0, x, y, 20)
          g.addColorStop(0, 'rgba(0,0,0,0.5)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          d.fillStyle = g
          d.fillRect(x - 20, y - 20, 40, 40)
        }
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(this.dark as CanvasImageSource, 0, 0, dw * 4 * z, dh * 4 * z)
      ctx.globalCompositeOperation = 'lighter'
      for (const l of lights) {
        const x = sx(l.x)
        const y = sy(l.y)
        const r = l.radius * TILE * z * 0.6
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, l.color)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.globalAlpha = 0.25 * light.dark
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.imageSmoothingEnabled = false
      ctx.globalAlpha = Math.min(1, light.dark * 1.4)
      for (const g of glows) g()
      ctx.globalAlpha = 1
    }
    if (light.tint && light.tintAlpha) {
      ctx.globalCompositeOperation = 'soft-light'
      ctx.fillStyle = light.tint
      ctx.globalAlpha = light.tintAlpha
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
    if (light.fog > 0.02 && map.outdoor) this.drawFog(light.fog, light.time, camX, camY, z)
    this.drawTags(actors, now, sx, sy)
    if (this.fadeStart) {
      const left = 1 - (now - this.fadeStart) / 180
      if (left > 0) {
        ctx.globalAlpha = Math.min(1, left)
        ctx.fillStyle = '#0b0a12'
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
        ctx.globalAlpha = 1
      } else this.fadeStart = 0
    }
  }

  private drawActor(a: Actor, sx: (x: number) => number, sy: (y: number) => number, z: number): void {
    const ctx = this.ctx
    const lk = this.personKey(a.look)
    const frame = a.pose === 'swim' ? Math.floor(a.walk * 3) % 4 : a.ride ? 0 : walkFrame(a)
    const pose = a.pose
    let lift = 0
    const veh = a.ride && this.vehicleSprite ? this.vehicleSprite(a) : null
    if (veh && (a.ride === 'scooter' || a.ride === 'bike')) {
      const vc = this.sprite(veh.key, veh.w, veh.h, veh.paint)
      ctx.drawImage(vc as CanvasImageSource, sx(a.x - veh.w / 2), sy(a.y - veh.h + 4), veh.w * z, veh.h * z)
      lift = veh.lift
    }
    if (veh && (a.ride === 'car' || a.ride === 'waymore')) {
      const vc = this.sprite(veh.key, veh.w, veh.h, veh.paint)
      if (a.alpha !== undefined && a.alpha < 1) ctx.globalAlpha = Math.max(0, a.alpha)
      ctx.drawImage(vc as CanvasImageSource, sx(a.x - veh.w / 2), sy(a.y - veh.h + 6), veh.w * z, veh.h * z)
      ctx.globalAlpha = 1
      return
    }
    const c = this.sprite(`p|${lk}|${pose}|${a.dir}|${frame}`, PERSON_W, PERSON_H, (p) => paintPerson(p, a.look, a.dir, frame, pose))
    ctx.drawImage(c as CanvasImageSource, sx(a.x - PERSON_W / 2), sy(a.y - PERSON_H + 4 - lift), PERSON_W * z, PERSON_H * z)
    // Hands on keys: a small blink of pixels so sitting and typing reads as work.
    if (a.typing) {
      const on = Math.floor(performance.now() / 130) % 2 === 0
      ctx.fillStyle = '#f4efd8'
      const kx = Math.round(sx(a.x) + (a.dir === 1 ? -4 : 2) * z)
      const ky = Math.round(sy(a.y) - 7 * z)
      ctx.fillRect(kx, ky, z * 2, z)
      if (on) ctx.fillRect(kx + (a.dir === 1 ? -z : 2 * z), ky + z, z, z)
    }
  }

  private drawTags(actors: Actor[], now: number, sx: (x: number) => number, sy: (y: number) => number): void {
    const ctx = this.ctx
    const dpr = this.canvas.width / this.canvas.clientWidth
    const fs = Math.round(9 * dpr)
    ctx.font = `${fs}px "Pixelify Sans", monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    // A cheap key of where everyone stands: the layout only changes when someone moved.
    let key = actors.length
    for (const a of actors) key = (key * 31 + ((a.x | 0) ^ ((a.y | 0) << 10) ^ ((a.tag?.length ?? 0) << 20))) | 0
    const reuse = key === this.tagKey && this.tagLayout.length === actors.length && this.tagLayout.every((t, i) => t.a === actors[i])
    if (!reuse) {
      this.tagKey = key
      const taken = (this.tagTaken.length = 0, this.tagTaken)
      let n = 0
      for (const a of actors) {
        const x = sx(a.x)
        let y = sy(a.y - PERSON_H + 2)
        let layout = this.tagLayout[n]
        if (!layout) this.tagLayout[n] = layout = { a, x, y, w: 0, h: 0 }
        layout.a = a
        layout.x = x
        layout.y = y
        layout.w = 0
        layout.h = 0
        n++
        if (!a.tag) continue
        if (y < -40 || y > this.canvas.height + 40 || x < -200 || x > this.canvas.width + 200) continue
        let w = this.tagWidths.get(a.tag)
        if (w === undefined) {
          w = ctx.measureText(a.tag).width + 6 * dpr
          if (this.tagWidths.size > 400) this.tagWidths.clear()
          this.tagWidths.set(a.tag, w)
        }
        const h = fs + 2 * dpr
        const rect = { x: x - w / 2, y: y - fs - 4 * dpr, w, h }
        const clear = (r: { x: number; y: number; w: number; h: number }) =>
          !taken.some((t) => r.x < t.x + t.w + 2 && r.x + r.w + 2 > t.x && r.y < t.y + t.h + 2 && r.y + r.h + 2 > t.y)
        // Friends walk shoulder to shoulder: slide a tag sideways before stacking it upward.
        if (!clear(rect)) {
          let placed = false
          for (const step of [1, -1, 2, -2]) {
            const tryRect = { x: rect.x + step * (w * 0.55), y: rect.y, w, h }
            if (clear(tryRect)) {
              rect.x = tryRect.x
              placed = true
              break
            }
          }
          if (!placed) for (let guard = 0; guard < 3; guard++) {
            rect.y -= h + 1
            if (clear(rect)) break
          }
        }
        taken.push(rect)
        layout.w = w
        layout.h = h
        layout.x = rect.x
        layout.y = rect.y
      }
      this.tagLayout.length = n
    }
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i]!
      const layout = this.tagLayout[i]
      if (!layout) continue
      const x = sx(a.x)
      let y = sy(a.y - PERSON_H + 2)
      if (a.tag && layout.w > 0) {
        ctx.fillStyle = 'rgba(16, 14, 24, 0.62)'
        ctx.fillRect(Math.round(layout.x), Math.round(layout.y), Math.round(layout.w), Math.round(layout.h))
        ctx.fillStyle = a.tagColor ?? '#ffffff'
        ctx.fillText(a.tag, Math.round(layout.x + layout.w / 2), Math.round(layout.y + layout.h - 3 * dpr))
      }
      if (a.bubble && a.bubble.until > now) {
        const name = a.bubble.name
        const text = a.bubble.text.length > 90 ? `${a.bubble.text.slice(0, 88)}…` : a.bubble.text
        const lines = wrap(ctx, text, 180 * dpr)
        const lh = fs + 2 * dpr
        const nw = name ? ctx.measureText(`${name}:`).width : 0
        const bw = Math.max(nw, ...lines.map((l) => ctx.measureText(l).width)) + 12 * dpr
        const bh = lines.length * lh + 8 * dpr + (name ? lh : 0)
        // Pop in over a tenth of a second, so a new line does not snap on.
        const pop = Math.min(1, Math.max(0, (now - (a.bubble.since ?? now)) / 140))
        const by = y - (a.tag ? fs + 6 * dpr : 0) - bh - 6 * dpr + (1 - pop) * 8 * dpr
        ctx.fillStyle = '#fffdf6'
        ctx.strokeStyle = '#1c1626'
        ctx.lineWidth = Math.max(1, dpr)
        ctx.beginPath()
        ctx.rect(Math.round(x - bw / 2), Math.round(by), Math.round(bw), Math.round(bh))
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(x - 4 * dpr, by + bh)
        ctx.lineTo(x, by + bh + 5 * dpr)
        ctx.lineTo(x + 4 * dpr, by + bh)
        ctx.fill()
        let ty = by + 4 * dpr
        if (name) {
          ctx.fillStyle = a.bubble.color ?? '#1c1626'
          ctx.fillText(`${name}:`, x, ty + lh)
          ty += lh
        }
        ctx.fillStyle = '#1c1626'
        lines.forEach((l, i) => ctx.fillText(l, x, ty + (i + 1) * lh))
      }
    }
  }

  private drawFog(fog: number, time: number, camX: number, camY: number, z: number): void {
    if (!this.fogTex) {
      const p = new Pix(128, 128)
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
          // Tileable by wrapping the noise lattice.
          const n = (noise2((x / 128) * 6, (y / 128) * 6, 11) + noise2((x / 128) * 12, (y / 128) * 12, 12) * 0.5) / 1.5
          const a = Math.max(0, Math.min(1, (n - 0.35) * 2.2))
          p.data[y * 128 + x] = ((Math.round(a * 200) << 24) | 0x00f0ecea) >>> 0
        }
      this.fogTex = pixToCanvas(p)
    }
    const ctx = this.ctx
    const scale = 10 * z
    const size = 128 * scale
    const ox = -((((camX + time * 6) * z) % size) + size) % size
    const oy = -((((camY + time * 2) * z) % size) + size) % size
    ctx.globalAlpha = Math.min(0.85, fog)
    ctx.imageSmoothingEnabled = true
    for (let y = oy; y < this.canvas.height; y += size) for (let x = ox; x < this.canvas.width; x += size) ctx.drawImage(this.fogTex as CanvasImageSource, x, y, size, size)
    ctx.fillStyle = 'rgba(230, 232, 236, 1)'
    ctx.globalAlpha = fog * 0.25
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.globalAlpha = 1
    ctx.imageSmoothingEnabled = false
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const t = line ? `${line} ${w}` : w
    if (ctx.measureText(t).width > max && line) {
      lines.push(line)
      line = w
    } else line = t
  }
  if (line) lines.push(line)
  return lines.slice(0, 4)
}
