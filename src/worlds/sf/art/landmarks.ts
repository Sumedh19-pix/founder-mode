// San Francisco's landmarks, each a one-off sprite. Conventions are in ./ART.md.
//
// Each landmark is drawn by one function that paints the sprite into `p` and, into `g`, only what
// glows at night; `paint` passes a throwaway 1 x 1 buffer as `g`, `glow` a throwaway sprite as `p`.
// Every random choice comes from a fixed seed per landmark, so both passes agree.
import { type Color, Pix, hex, hueShade, mix, rgb, textWidth } from '../../../engine/art/pix'
import { type Rng, rng } from '../../../engine/math'

export interface Landmark {
  id: string
  name: string
  /** Footprint in tiles (solid, except the door tile). */
  foot: readonly [number, number]
  /** Sprite size in art pixels; bottom-aligned with the footprint and centred across it. */
  size: readonly [number, number]
  /** Door column within the footprint (on its bottom row), or null for no way in. */
  door: number | null
  /** False for things people walk under or through (a gate arch). Default true. */
  solid?: boolean
  frames?: number
  paint(p: Pix, frame: number): void
  glow?(p: Pix, frame: number): void
}

// ---------------------------------------------------------------- toolkit

type Draw = (p: Pix, g: Pix, frame: number) => void

const SINK = new Pix(1, 1)

function lm(id: string, name: string, foot: readonly [number, number], size: readonly [number, number], door: number | null, draw: Draw, more: { solid?: boolean; frames?: number } = {}): Landmark {
  return {
    id,
    name,
    foot,
    size,
    door,
    ...more,
    paint: (p, f) => draw(p, SINK, f),
    glow: (g, f) => draw(new Pix(size[0], size[1]), g, f),
  }
}

const SH = rgb(0, 0, 0, 56)
const SH2 = rgb(0, 0, 0, 96)
const GLASS = hex('#34445a')
const GLASS_SKY = hex('#5a7896')
const GLINT = hex('#a8c4dc')
const WARM = hex('#ffd77e')
const WARM2 = hex('#ffe9a8')
const COOL = hex('#e8f0ff')
const BEACON = hex('#ff3a3a')
const IRON = hex('#26262c')
const GOLD = hex('#e3b448')
const LEAF = [hex('#2e5230'), hex('#3e6b3a'), hex('#4f8a46'), hex('#6aa556')]
const ORANGE = hex('#c0362c')

/** Cylinder shading: vertical bands lit on the left, shadowed on the right. */
function cyl(p: Pix, x: number, y: number, w: number, h: number, base: Color, n = 6): void {
  for (let i = 0; i < n; i++) {
    const a = Math.round(x + (w * i) / n)
    const b = Math.round(x + (w * (i + 1)) / n)
    p.rect(a, y, b - a, h, hueShade(base, 1.24 - (0.56 * i) / (n - 1)))
  }
}

function bricks(p: Pix, r: Rng, x: number, y: number, w: number, h: number, base: Color): void {
  p.rect(x, y, w, h, mix(base, hex('#cfc6b4'), 0.45))
  for (let yy = y, row = 0; yy < y + h; yy += 4, row++) {
    const bh = Math.min(3, y + h - yy)
    for (let xx = x - (row % 2) * 4; xx < x + w; xx += 8) {
      const bx = Math.max(x, xx)
      const bw = Math.min(x + w, xx + 7) - bx
      if (bw > 0) p.rect(bx, yy, bw, bh, hueShade(base, 0.9 + r() * 0.18))
    }
  }
}

interface WinO {
  frame?: Color
  glass?: Color
  lit?: number
  litCol?: Color
  arch?: boolean
  bar?: boolean
}

/** A window: frame, glass with sky and glint; lit in `g` by chance. */
function win(p: Pix, g: Pix, r: Rng, x: number, y: number, w: number, h: number, o: WinO = {}): void {
  const ah = o.arch ? Math.max(1, Math.min(Math.floor(w * 0.45), h - 3)) : 0
  if (o.frame !== undefined) {
    if (o.arch) p.ellipse(x + w / 2, y + ah, w / 2 + 1, ah + 1, o.frame)
    p.rect(x - 1, y + ah, w + 2, h - ah + 1, o.frame)
  }
  const gl = o.glass ?? GLASS
  if (o.arch) p.ellipse(x + w / 2, y + ah, w / 2, ah, gl)
  p.rect(x, y + ah, w, h - ah, gl)
  if (h >= 5) p.rect(x, y + ah, w, Math.max(1, Math.floor((h - ah) / 3)), mix(gl, GLASS_SKY, 0.6))
  if (w >= 3 && h >= 4) p.set(x + w - 2, y + ah + 1, GLINT)
  if (o.bar && h >= 6) p.rect(x, y + Math.floor(h / 2), w, 1, o.frame ?? IRON)
  if (r.chance(o.lit ?? 0.35)) {
    const col = o.litCol ?? (r.chance(0.15) ? WARM2 : WARM)
    if (o.arch) g.ellipse(x + w / 2, y + ah, w / 2, ah, col)
    g.rect(x, y + ah, w, h - ah, col)
  }
}

/** A filled round-topped arch. */
function arch(p: Pix, x: number, y: number, w: number, h: number, col: Color): void {
  const ah = Math.min(Math.floor(w / 2), h)
  p.ellipse(x + w / 2, y + ah, w / 2, ah, col)
  p.rect(x, y + ah, w, h - ah, col)
}

/** A filled Gothic pointed arch. */
function pointed(p: Pix, x: number, y: number, w: number, h: number, col: Color): void {
  const ah = Math.min(Math.round(w * 0.8), h)
  const pts: number[] = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    pts.push(x + (w / 2) * (1 - Math.cos((t * Math.PI) / 2)) * 1, y + ah - Math.sin((t * Math.PI) / 2) * ah)
  }
  for (let i = 8; i >= 0; i--) {
    const t = i / 8
    pts.push(x + w - (w / 2) * (1 - Math.cos((t * Math.PI) / 2)), y + ah - Math.sin((t * Math.PI) / 2) * ah)
  }
  pts.push(x + w, y + h, x, y + h)
  p.poly(pts, col)
}

/** Text centred on cx. */
function textC(p: Pix, s: string, cx: number, y: number, col: Color, scale = 1): void {
  p.text(s, Math.round(cx - textWidth(s, scale) / 2), y, col, scale)
}

/** A door on the footprint's door column: leaf, frame, glint, a lit transom at night. */
function doorway(p: Pix, g: Pix, x: number, bottom: number, w: number, h: number, col: Color, frame: Color, glass = false): void {
  p.rect(x - 2, bottom - h - 2, w + 4, h + 2, frame)
  p.rect(x - 2, bottom - h - 2, w + 4, 1, hueShade(frame, 1.2))
  if (glass) {
    p.rect(x, bottom - h, w, h, col)
    const half = Math.floor(w / 2)
    p.rect(x + 1, bottom - h + 1, half - 2, h - 1, GLASS)
    p.rect(x + half + 1, bottom - h + 1, w - half - 2, h - 1, GLASS)
    p.rect(x + 1, bottom - h + 1, w - 2, 4, GLASS_SKY)
    p.rect(x + half - 2, bottom - h + 9, 1, 5, hex('#c8ccd2'))
    p.rect(x + half + 1, bottom - h + 9, 1, 5, hex('#c8ccd2'))
    g.rect(x + 1, bottom - h + 1, w - 2, h - 1, WARM2)
    g.rect(x + half - 1, bottom - h + 1, 2, h - 1, rgb(0, 0, 0, 0))
  } else {
    p.rect(x, bottom - h, w, h, col)
    p.rect(x, bottom - h, 1, h, hueShade(col, 1.2))
    p.rect(x + Math.floor(w / 2), bottom - h, 1, h, hueShade(col, 0.7))
    for (const px of [x + 2, x + Math.floor(w / 2) + 2]) {
      p.rect(px, bottom - h + 3, Math.floor(w / 2) - 4, 6, hueShade(col, 0.8))
      p.rect(px, bottom - h + 11, Math.floor(w / 2) - 4, h - 14, hueShade(col, 0.8))
    }
    p.set(x + Math.floor(w / 2) - 2, bottom - h / 2, GOLD)
    p.set(x + Math.floor(w / 2) + 2, bottom - h / 2, GOLD)
  }
  p.rect(x, bottom - h, w, 1, SH2)
}

/** A clustered tree canopy (from 3/4 above), with trunk and shadow when `ground` is given. */
function tree(p: Pix, r: Rng, x: number, y: number, s: number, ground?: number, leaves = LEAF): void {
  if (ground !== undefined) {
    p.ellipse(x + 2, ground - 1, s * 0.8, 2.5, SH)
    p.rect(x - 1, y, 3, ground - y - 1, hex('#5a4030'))
    p.rect(x - 1, y, 1, ground - y - 1, hex('#7a5a40'))
  } else p.ellipse(x + 3, y + 3, s, s * 0.8, SH2)
  const blobs: [number, number, number][] = []
  for (let i = 0; i < 6; i++) blobs.push([x + r.range(-s * 0.55, s * 0.55), y + r.range(-s * 0.5, s * 0.35), s * r.range(0.42, 0.62)])
  for (const [bx, by, br] of blobs) p.disc(bx, by, br + 1, hueShade(leaves[0]!, 0.75))
  for (const [bx, by, br] of blobs) p.disc(bx, by, br, leaves[0]!)
  for (const [bx, by, br] of blobs) p.disc(bx - br * 0.25, by - br * 0.25, br * 0.7, leaves[1]!)
  for (const [bx, by, br] of blobs) p.disc(bx - br * 0.4, by - br * 0.45, br * 0.35, leaves[2]!)
  for (let i = 0; i < s; i++) p.set(Math.round(x + r.range(-s * 0.7, s * 0.3)), Math.round(y + r.range(-s * 0.7, 0)), leaves[3]!)
}

/** A flat roof seen from above: parapet rim, gravel, the parapet's shadow. */
function flatRoof(p: Pix, x: number, y: number, w: number, h: number, surf: Color, rim: Color, seed: number): void {
  p.rect(x, y, w, h, surf)
  p.noise(x, y, w, h, 0.1, seed)
  p.rect(x, y, w, 2, rim)
  p.rect(x, y, 2, h, rim)
  p.rect(x + w - 2, y, 2, h, hueShade(rim, 0.85))
  p.rect(x, y + h - 3, w, 3, rim)
  p.rect(x, y + h - 3, w, 1, hueShade(rim, 1.12))
  p.rect(x + 2, y + 2, w - 4, 2, SH)
  p.rect(x + 2, y + 4, 2, h - 7, SH)
}

function hvac(p: Pix, x: number, y: number): void {
  p.rect(x + 2, y + 2, 12, 10, SH)
  p.rect(x, y, 12, 7, hex('#b8bcc0'))
  p.rect(x, y, 12, 1, hex('#d4d8dc'))
  p.rect(x, y + 7, 12, 3, hex('#868b92'))
  p.disc(x + 4, y + 3.5, 2.6, hex('#5d6168'))
  p.rect(x + 8, y + 2, 3, 1, hex('#8e939a'))
  p.rect(x + 8, y + 4, 3, 1, hex('#8e939a'))
}

function skylight(p: Pix, g: Pix, x: number, y: number, w: number, h: number): void {
  p.rect(x + 1, y + 1, w, h, SH)
  p.rect(x, y, w, h, hex('#c8ccd0'))
  p.rect(x + 1, y + 1, w - 2, h - 2, GLASS)
  p.rect(x + 1, y + 1, w - 2, Math.max(1, Math.floor(h / 3)), GLASS_SKY)
  p.set(x + w - 3, y + 2, GLINT)
  g.rect(x + 1, y + 1, w - 2, h - 2, rgb(255, 220, 150, 110))
}

/** Red-tile texture for a slope (rows of barrel tiles). */
function tiles(p: Pix, x: number, y: number, w: number, h: number, col: Color): void {
  p.rect(x, y, w, h, col)
  for (let yy = y + 2; yy < y + h; yy += 3) p.rect(x, yy, w, 1, hueShade(col, 0.78))
  for (let yy = y; yy < y + h; yy++) for (let xx = x + (Math.floor((yy - y) / 3) % 2); xx < x + w; xx += 3) p.set(xx, yy, hueShade(col, 1.12))
}

/** A strip of bay water with ripples (frame shifts them). */
function water(p: Pix, x: number, y: number, w: number, h: number, frame = 0, col = hex('#3e6e86')): void {
  p.gradV(x, y, w, h, hueShade(col, 1.1), hueShade(col, 0.85), 3)
  for (let yy = y + 1; yy < y + h; yy += 3)
    for (let xx = x + ((yy * 7 + frame * 2) % 9); xx < x + w - 3; xx += 9 + (yy % 4)) p.rect(xx, yy, 3, 1, hueShade(col, 1.3))
}

/** A big tapering lattice leg (steel towers): two rails with zig-zag bracing. */
function lattice(p: Pix, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, col: Color, step = 8): void {
  const n = Math.max(1, Math.round(Math.abs(y1 - y0) / step))
  const L = hueShade(col, 1.2)
  const D = hueShade(col, 0.75)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const cx = x0 + (x1 - x0) * t
    const cy = y0 + (y1 - y0) * t
    const w = w0 + (w1 - w0) * t
    p.line(Math.round(cx - w / 2), Math.round(cy), Math.round(cx + w / 2), Math.round(cy), D)
    if (i < n) {
      const t2 = (i + 1) / n
      const cx2 = x0 + (x1 - x0) * t2
      const cy2 = y0 + (y1 - y0) * t2
      const w2 = w0 + (w1 - w0) * t2
      if (i % 2 === 0) p.line(Math.round(cx - w / 2), Math.round(cy), Math.round(cx2 + w2 / 2), Math.round(cy2), col)
      else p.line(Math.round(cx + w / 2), Math.round(cy), Math.round(cx2 - w2 / 2), Math.round(cy2), col)
    }
  }
  p.line(Math.round(x0 - w0 / 2), y0, Math.round(x1 - w1 / 2), y1, L)
  p.line(Math.round(x0 - w0 / 2) + 1, y0, Math.round(x1 - w1 / 2) + 1, y1, L)
  p.line(Math.round(x0 + w0 / 2), y0, Math.round(x1 + w1 / 2), y1, D)
  p.line(Math.round(x0 + w0 / 2) - 1, y0, Math.round(x1 + w1 / 2) - 1, y1, D)
}

// ---------------------------------------------------------------- 1. Sellforce Tower

function sellforce(p: Pix, g: Pix): void {
  const W = 192
  const H = 700
  const cx = 96
  const r = rng(101)
  const top = 14
  const crownBot = 136
  const base = H - 40
  const hwAt = (y: number) => {
    const t = (base - y) / (base - top)
    let hw = 68 - t * 14
    const rr = 46
    if (y < top + rr) {
      const k = (top + rr - y) / rr
      hw *= Math.sqrt(Math.max(0, 1 - k * k))
    }
    return hw
  }
  // podium roof beside the shaft, then the shaft
  p.rect(10, H - 74, W - 20, 36, hex('#8a9a7e'))
  p.rect(10, H - 74, W - 20, 2, hex('#d8dcd8'))
  for (let x = 16; x < W - 16; x += 22) tree(p, r, x, H - 60, 6)
  const glassC = hex('#a2b6c6')
  const fin = hex('#f2f2ee')
  const BANDS = [1.2, 1.14, 1.08, 1.02, 0.97, 0.92, 0.85, 0.74]
  for (let y = top; y < base; y++) {
    const hw = hwAt(y)
    if (hw < 1) continue
    const x0 = Math.round(cx - hw)
    const x1 = Math.round(cx + hw)
    const crown = y < crownBot
    const row = (base - y) % 8
    for (let i = 0; i < 8; i++) {
      const a = Math.round(x0 + ((x1 - x0) * i) / 8)
      const b = Math.round(x0 + ((x1 - x0) * (i + 1)) / 8)
      let col: Color
      if (crown) col = (y - top) % 6 === 0 ? fin : hex('#d6dadd')
      else col = row === 0 ? fin : row === 7 ? hex('#c8ccd0') : row === 6 ? hueShade(glassC, 0.85) : glassC
      p.rect(a, y, b - a, 1, hueShade(col, BANDS[i]!))
    }
    if (crown) {
      if ((y - top) % 6 !== 0) for (let x = x0 + 2; x < x1 - 1; x += 4) if ((y - top) % 6 >= 2 && (y - top) % 6 <= 4) p.set(x, y, hex('#4a5260'))
    } else if (row > 0 && row < 6) for (let x = x0 + 3; x < x1 - 1; x += 6) p.set(x, y, hueShade(glassC, 0.8))
    p.set(x0, y, hueShade(glassC, 0.7))
    p.set(x1 - 1, y, hueShade(glassC, 0.55))
  }
  // the ring between offices and crown
  const ringHw = hwAt(crownBot)
  p.rect(Math.round(cx - ringHw), crownBot, Math.round(ringHw * 2), 3, hex('#8a9098'))
  // sky reflection streaks and a cloud
  for (let y = crownBot + 10; y < base; y++) {
    const hw = hwAt(y)
    const s = Math.round(cx - hw * 0.6 + ((y * 0.4) % 30))
    if ((y >> 5) % 3 === 0) p.rect(s, y, 4, 1, rgb(255, 255, 255, 40))
  }
  // night: offices lit floor by floor, the crown's LED screen
  for (let y = base - 8; y > crownBot + 4; y -= 8) {
    const hw = hwAt(y)
    for (let x = Math.round(cx - hw) + 2; x < cx + hw - 6; x += 6) if (r.chance(0.32)) g.rect(x + 1, y + 2, 5, 4, r.chance(0.6) ? COOL : WARM)
  }
  for (let y = top + 2; y < crownBot; y++) {
    const hw = hwAt(y)
    if (hw < 2) continue
    const t = (y - top) / (crownBot - top)
    const col = mix(hex('#8ad0ff'), hex('#f0a0ff'), 0.5 + 0.5 * Math.sin(t * 6))
    for (let x = Math.round(cx - hw) + 1; x < cx + hw - 1; x++) if ((x + y) % 3 !== 0) g.set(x, y, mix(col, rgb(255, 255, 255), (y - top) % 6 === 0 ? 0.6 : 0.1))
  }
  g.rect(cx - 1, top - 2, 2, 2, BEACON)
  // lobby: tall glass with a white canopy, a sign and the door
  p.rect(12, base, W - 24, 40, hex('#2a3a4a'))
  for (let x = 14; x < W - 14; x += 12) {
    p.rect(x, base + 6, 10, 32, hex('#5a7a92'))
    p.rect(x, base + 6, 10, 8, hex('#7c9cb2'))
    p.set(x + 8, base + 7, GLINT)
    g.rect(x, base + 14, 10, 24, rgb(255, 236, 190, 180))
  }
  p.rect(8, base, W - 16, 5, hex('#eceeee'))
  p.rect(8, base, W - 16, 1, hex('#ffffff'))
  p.rect(8, base + 5, W - 16, 1, SH2)
  // the parody cloud logo
  const lx = 36
  const ly = base + 10
  for (const [ox, oy, rr] of [
    [0, 4, 5],
    [7, 1, 7],
    [15, 4, 5],
  ] as const)
    p.disc(lx + ox, ly + oy, rr, hex('#1f8fd6'))
  p.rect(lx - 4, ly + 4, 24, 5, hex('#1f8fd6'))
  p.text('SELLFORCE', lx - 10, ly + 13, hex('#f2f2ee'))
  g.text('SELLFORCE', lx - 10, ly + 13, hex('#bfe6ff'))
  doorway(p, g, 104, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 2. Transamerica Pyramid

function transamerica(p: Pix, g: Pix): void {
  const W = 160
  const H = 640
  const cx = 80
  const r = rng(202)
  const apex = 72
  const baseY = H - 46
  const hw0 = 66
  const hw = (y: number) => ((y - apex) / (baseY - apex)) * hw0
  const white = hex('#ece8de')
  const whiteD = hex('#d2cdc2')
  // spire
  p.poly([cx - 4, apex + 8, cx, 0, cx + 1, apex + 8], hex('#dcdcd8'))
  p.poly([cx, 0, cx + 1, apex + 8, cx + 4, apex + 8], hex('#a8aaa8'))
  for (let y = 14; y < apex; y += 10) p.rect(cx - 2, y, 4, 1, hex('#8a8c8a'))
  // the four-sided pyramid: the lit west half and the shaded east half
  p.poly([cx, apex, cx - hw0, baseY, cx, baseY], white)
  p.poly([cx, apex, cx, baseY, cx + hw0, baseY], whiteD)
  for (let y = apex + 6; y < baseY; y += 6) {
    const h = hw(y)
    for (let x = Math.ceil(cx - h) + 3; x < cx + h - 3; x += 4) {
      p.rect(x, y, 2, 3, x < cx ? hex('#5a6470') : hex('#4a525c'))
      if (r.chance(0.28)) g.rect(x, y, 2, 3, r.chance(0.5) ? WARM : COOL)
    }
  }
  p.line(cx - hw0, baseY, cx, apex, hex('#f8f6f0'))
  p.line(cx + hw0, baseY, cx, apex, hex('#b0aca2'))
  // the two wings: elevator shaft (east) and stair tower (west)
  const yAt = (h: number) => apex + (h / hw0) * (baseY - apex)
  const wb = Math.round(yAt(36))
  const wt = Math.round(yAt(15))
  for (const side of [-1, 1]) {
    const outer = cx + side * 36
    const inner = cx + side * 24
    const x0 = Math.min(outer, inner)
    const col = side < 0 ? hex('#f4f2ea') : hex('#c4c0b6')
    p.rect(x0, wt, 12, wb - wt, col)
    p.poly(side < 0 ? [x0, wt, x0 + 12, wt - 9, x0 + 12, wt] : [x0, wt, x0, wt - 9, x0 + 12, wt], col)
    p.rect(side < 0 ? x0 : x0 + 11, wt, 1, wb - wt, side < 0 ? hex('#ffffff') : hex('#9a968e'))
    for (let y = wt + 4; y < wb - 4; y += 6) p.rect(x0 + 5, y, 2, 3, hex('#5a6470'))
    p.rect(side < 0 ? x0 + 12 : x0 - 1, wt, 1, wb - wt, SH)
  }
  // the white trussed arcade at the base
  p.rect(4, baseY, W - 8, H - baseY, hex('#e4e0d6'))
  p.rect(4, baseY, W - 8, 3, hex('#f8f6f0'))
  for (let x = 6; x < W - 20; x += 25) {
    p.poly([x + 4, baseY + 6, x + 20, baseY + 6, x + 16, H - 1, x + 8, H - 1], hex('#2e3640'))
    p.poly([x + 6, baseY + 8, x + 18, baseY + 8, x + 15, baseY + 18, x + 9, baseY + 18], hex('#4a5a6a'))
    g.poly([x + 6, baseY + 10, x + 18, baseY + 10, x + 15, H - 2, x + 9, H - 2], rgb(255, 228, 170, 160))
  }
  doorway(p, g, 72, H - 1, 16, 24, hex('#c8ccd2'), hex('#e4e0d6'), true)
  // the spire's lit top and red beacon at night
  g.poly([cx - 2, 40, cx, 2, cx + 2, 40], rgb(255, 250, 220, 200))
  g.rect(cx - 1, 0, 2, 3, BEACON)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 3. Ferry Building

function ferry(p: Pix, g: Pix): void {
  const W = 320
  const H = 300
  const r = rng(303)
  const stone = hex('#ddd6c6')
  const stoneD = hex('#b8b0a0')
  const fTop = H - 62
  const roofTop = fTop - 112
  // the long roof with the nave skylight
  p.rect(0, roofTop, W, 112, hex('#5e6466'))
  for (let y = roofTop + 3; y < fTop; y += 4) p.rect(0, y, W, 1, hex('#545a5c'))
  p.rect(0, roofTop + 30, W, 40, hex('#6e7476'))
  p.rect(0, roofTop + 36, W, 28, hex('#8fa6b4'))
  for (let x = 4; x < W; x += 8) p.rect(x, roofTop + 36, 1, 28, hex('#5e6e78'))
  p.rect(0, roofTop + 36, W, 2, hex('#c8d4dc'))
  for (let x = 5; x < W; x += 16) g.rect(x, roofTop + 40, 7, 22, rgb(255, 226, 160, 90))
  p.rect(0, roofTop, W, 2, stone)
  p.rect(0, fTop - 4, W, 4, stone)
  p.rect(0, fTop - 4, W, 1, hex('#f4eee2'))
  // facade: upper windows, cornice, ground arcade
  p.rect(0, fTop, W, H - fTop, stone)
  p.noise(0, fTop, W, H - fTop, 0.04, 33)
  for (let x = 6; x < W - 6; x += 12) win(p, g, r, x, fTop + 8, 6, 11, { arch: true, frame: stoneD, lit: 0.4 })
  p.rect(0, fTop + 24, W, 3, stoneD)
  p.rect(0, fTop + 24, W, 1, hex('#f4eee2'))
  for (let x = 2; x < W - 14; x += 16) {
    arch(p, x + 2, fTop + 30, 12, 31, hex('#3a3430'))
    arch(p, x + 3, fTop + 31, 10, 20, hex('#4a5a68'))
    p.rect(x + 3, fTop + 36, 10, 1, stoneD)
    g.rect(x + 3, fTop + 42, 10, 18, rgb(255, 214, 140, 170))
    p.rect(x, fTop + 28, 2, 33, hueShade(stone, 1.08))
  }
  p.rect(0, fTop, W, 3, hex('#f4eee2'))
  p.rect(0, fTop + 3, W, 1, SH)
  // the clock tower
  const tx0 = 132
  const tx1 = 188
  const tc = 160
  p.rect(tx0, 70, tx1 - tx0, H - 70, stone)
  p.rect(tx0, 70, 3, H - 70, hex('#f4eee2'))
  p.rect(tx1 - 4, 70, 4, H - 70, stoneD)
  for (let y = 94; y < fTop - 6; y += 14) for (const x of [tx0 + 10, tx0 + 22, tx0 + 34]) win(p, g, r, x, y, 6, 9, { arch: true, frame: stoneD, lit: 0.3 })
  // two great arches at its foot: the right one is the door
  for (const ax of [136, 166]) {
    arch(p, ax - 2, H - 40, 22, 39, stoneD)
    arch(p, ax, H - 38, 18, 37, hex('#3a3430'))
  }
  doorway(p, g, 168, H - 1, 16, 24, hex('#6a4a2a'), hex('#3a3430'), true)
  textC(p, 'FERRY BUILDING', tc, H - 50, hex('#6a6254'))
  // the clock stage
  p.rect(tx0 - 4, 70, tx1 - tx0 + 8, 6, stone)
  p.rect(tx0 - 4, 70, tx1 - tx0 + 8, 1, hex('#f8f4ea'))
  p.rect(tx0 - 2, 44, tx1 - tx0 + 4, 26, stone)
  p.rect(tx1 - 2, 44, 2, 26, stoneD)
  p.disc(tc, 57, 10, hex('#3a3430'))
  p.disc(tc, 57, 9, hex('#f4f0e4'))
  for (let i = 0; i < 12; i++) p.set(Math.round(tc + Math.cos((i / 12) * Math.PI * 2) * 7.5), Math.round(57 + Math.sin((i / 12) * Math.PI * 2) * 7.5), hex('#3a3430'))
  p.line(tc, 57, tc, 51, hex('#1a1a1a'))
  p.line(tc, 57, tc + 4, 59, hex('#1a1a1a'))
  g.disc(tc, 57, 9, hex('#fff4c8'))
  g.line(tc, 57, tc, 51, rgb(0, 0, 0, 0))
  // the belfry, the cupola and the flag
  p.rect(tx0 + 6, 26, tx1 - tx0 - 12, 18, stone)
  for (let x = tx0 + 9; x < tx1 - 10; x += 10) arch(p, x, 29, 6, 13, hex('#3a3430'))
  for (let x = tx0 + 9; x < tx1 - 10; x += 10) g.rect(x + 1, 34, 4, 8, rgb(255, 220, 150, 170))
  p.rect(tx0 + 4, 24, tx1 - tx0 - 8, 3, hex('#f8f4ea'))
  p.poly([tx0 + 6, 24, tc, 6, tx1 - 6, 24], hex('#7a8a84'))
  p.poly([tc, 6, tx1 - 6, 24, tc, 24], hex('#5e6c66'))
  p.rect(tc, 0, 1, 8, IRON)
  p.rect(tc + 1, 0, 6, 4, hex('#f2f2ee'))
  p.rect(tc + 1, 2, 6, 1, hex('#b8303a'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 4. City Hall

function cityHall(p: Pix, g: Pix): void {
  const W = 320
  const H = 360
  const r = rng(404)
  const cx = 160
  const stone = hex('#e2dccd')
  const stoneL = hex('#f6f2e8')
  const stoneD = hex('#bcb4a2')
  const fTop = H - 84
  const roofTop = fTop - 176
  flatRoof(p, 0, roofTop + 40, W, 136, hex('#8a8a86'), stone, 44)
  for (const x of [24, 60, 240, 276]) skylight(p, g, x, roofTop + 70, 18, 30)
  // the dome: drum, colonnade, dome with gold ribs, lantern
  const dBase = 190
  cyl(p, cx - 50, dBase, 100, 42, stone, 8)
  for (let x = cx - 46; x < cx + 46; x += 8) {
    p.rect(x, dBase + 4, 3, 34, stoneL)
    p.rect(x + 2, dBase + 4, 1, 34, stoneD)
    win(p, g, r, x + 4, dBase + 10, 3, 18, { arch: true, lit: 0.5 })
  }
  p.rect(cx - 52, dBase, 104, 5, stoneL)
  p.rect(cx - 52, dBase + 38, 104, 4, stoneD)
  const dome = hex('#8a9c98')
  for (let y = 70; y < dBase; y++) {
    const k = (dBase - y) / (dBase - 70)
    const hw = 48 * Math.sqrt(Math.max(0, 1 - k * k))
    for (let i = 0; i < 8; i++) {
      const a = Math.round(cx - hw + (hw * 2 * i) / 8)
      const b = Math.round(cx - hw + (hw * 2 * (i + 1)) / 8)
      p.rect(a, y, b - a, 1, hueShade(dome, 1.26 - i * 0.07))
    }
    for (const t of [-0.75, -0.4, 0, 0.4, 0.75]) p.set(Math.round(cx + hw * t), y, GOLD)
    g.rect(Math.round(cx - hw), y, Math.round(hw * 2), 1, rgb(255, 196, 140, 64))
  }
  p.rect(cx - 49, dBase - 3, 98, 3, GOLD)
  // lantern
  cyl(p, cx - 9, 44, 18, 28, stone, 4)
  for (let x = cx - 7; x < cx + 6; x += 4) arch(p, x, 48, 2, 14, hex('#3a3430'))
  for (let x = cx - 7; x < cx + 6; x += 4) g.rect(x, 52, 2, 10, WARM2)
  p.ellipse(cx, 44, 10, 10, GOLD)
  p.ellipse(cx - 2, 41, 5, 6, hex('#f4d878'))
  p.rect(cx - 1, 18, 2, 20, GOLD)
  p.disc(cx, 18, 2.5, GOLD)
  p.rect(cx - 6, 70, 12, 3, GOLD)
  // the front: rusticated base, giant colonnade, the central pavilion with its pediment
  p.rect(0, fTop, W, H - fTop, stone)
  p.noise(0, fTop, W, H - fTop, 0.04, 4)
  for (let y = H - 30; y < H - 2; y += 4) {
    p.rect(0, y, W, 1, stoneD)
    p.rect(0, y + 1, W, 1, stoneL)
  }
  for (let x = 6; x < W - 6; x += 14) {
    if (x > 118 && x < 196) continue
    arch(p, x + 2, H - 24, 8, 18, hex('#3a4450'))
    g.rect(x + 2, H - 18, 8, 12, rgb(255, 222, 160, 150))
  }
  for (let x = 4; x < W - 4; x += 12) {
    if (x > 118 && x < 196) continue
    p.rect(x, fTop + 14, 5, 40, stoneL)
    p.rect(x + 3, fTop + 14, 2, 40, stoneD)
    p.rect(x - 1, fTop + 12, 7, 3, stoneL)
    p.rect(x + 5, fTop + 15, 1, 39, SH)
    win(p, g, r, x + 6, fTop + 20, 5, 26, { lit: 0.3, bar: true, frame: stoneD })
  }
  p.rect(0, fTop + 54, W, 3, stoneD)
  // pavilion
  p.rect(118, fTop - 14, 84, H - fTop + 14, stoneL)
  p.rect(198, fTop - 14, 4, H - fTop + 14, stoneD)
  for (let x = 122; x < 198; x += 12) {
    p.rect(x, fTop + 2, 6, 52, hex('#fbf8f0'))
    p.rect(x + 4, fTop + 2, 2, 52, stoneD)
    p.rect(x + 6, fTop + 4, 1, 50, SH)
  }
  p.rect(116, fTop - 6, 88, 7, stone)
  p.rect(116, fTop - 6, 88, 1, stoneL)
  p.poly([114, fTop - 6, cx, fTop - 30, 206, fTop - 6], stoneL)
  p.poly([124, fTop - 8, cx, fTop - 25, 196, fTop - 8], stone)
  p.line(114, fTop - 6, cx, fTop - 30, hex('#ffffff'))
  p.disc(cx, fTop - 15, 4, GOLD)
  for (const ax of [136, 166]) {
    arch(p, ax - 2, H - 34, 20, 33, stoneD)
    arch(p, ax, H - 32, 16, 31, hex('#2a2a2e'))
  }
  arch(p, 154, H - 30, 12, 26, hex('#3a4450'))
  g.rect(154, H - 22, 12, 18, rgb(255, 222, 160, 150))
  doorway(p, g, 168, H - 1, 16, 24, hex('#6a5030'), hex('#2a2a2e'), true)
  for (let x = 2; x < W - 2; x += 3) p.rect(x, fTop - 3, 2, 3, stoneL)
  p.rect(0, fTop, W, 2, stoneL)
  for (const lx of [126, 192]) {
    p.rect(lx, H - 30, 3, 6, IRON)
    p.rect(lx + 1, H - 29, 1, 4, GOLD)
    g.rect(lx, H - 30, 3, 6, WARM2)
  }
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 5. Golden Gate tower

function goldenGate(p: Pix, g: Pix): void {
  const W = 96
  const H = 400
  const L = hueShade(ORANGE, 1.2)
  const D = hueShade(ORANGE, 0.72)
  const DD = hueShade(ORANGE, 0.55)
  const portals = [H - 70, H - 150, H - 230, H - 310]
  // the legs, stepping in at each portal
  for (const side of [0, 1]) {
    for (let s = 0; s < 5; s++) {
      const y1 = s === 0 ? H : portals[s - 1]!
      const y0 = s < 4 ? portals[s]! : 14
      const w = 22 - s * 2
      const x0 = side === 0 ? 10 + s : W - 10 - s - w
      p.rect(x0, y0, w, y1 - y0, ORANGE)
      p.rect(x0, y0, 2, y1 - y0, L)
      p.rect(x0 + w - 3, y0, 3, y1 - y0, D)
      // art deco recesses
      for (const gx of [x0 + 5, x0 + w - 8]) p.rect(gx, y0 + 4, 2, y1 - y0 - 8, DD)
      p.rect(x0 + Math.floor(w / 2) - 1, y0 + 4, 2, y1 - y0 - 8, hueShade(ORANGE, 0.85))
      p.rect(x0 - 1, y0, w + 2, 3, L)
      p.rect(x0 - 1, y0 + 3, w + 2, 1, DD)
    }
  }
  // portal struts with stepped openings
  for (const [i, y] of portals.entries()) {
    const h = 16 - i * 2
    p.rect(30, y - h + 4, W - 60, h, ORANGE)
    p.rect(30, y - h + 4, W - 60, 2, L)
    p.rect(30, y + 2, W - 60, 2, D)
    for (let k = 0; k < 3; k++) p.rect(36 + k * 9, y - h + 8, 6, h - 8, DD)
    p.rect(30, y + 4, W - 60, 1, SH2)
  }
  // the tops: cable saddles and the main cables leaving them
  for (const x of [14, W - 30]) {
    p.rect(x - 2, 4, 20, 12, ORANGE)
    p.ellipse(x + 8, 6, 10, 5, L)
    p.rect(x - 2, 12, 20, 2, D)
    g.rect(x + 7, 2, 2, 2, BEACON)
  }
  for (const x of [22, W - 22]) {
    p.rect(x - 2, 0, 4, 6, hex('#8a2a22'))
    p.rect(x - 2, 0, 1, 6, L)
  }
  // floodlights: a warm wash on the legs
  g.rect(10, 16, 22, H - 16, rgb(255, 120, 70, 60))
  g.rect(W - 32, 16, 22, H - 16, rgb(255, 120, 70, 60))
  for (const y of [H - 120, H - 240]) {
    g.rect(14, y, 2, 2, BEACON)
    g.rect(W - 16, y, 2, 2, BEACON)
  }
  p.rect(8, H - 2, 26, 2, SH2)
  p.rect(W - 34, H - 2, 26, 2, SH2)
}

// ---------------------------------------------------------------- 6. Coit Tower

function coit(p: Pix, g: Pix): void {
  const W = 96
  const H = 260
  const r = rng(606)
  const conc = hex('#e8e0cc')
  const concD = hex('#bdb39e')
  const cx = 48
  // the base building's roof, then the column rising from its middle
  flatRoof(p, 0, H - 108, W, 82, hex('#a8a08e'), conc, 6)
  for (let i = 0; i < 4; i++) tree(p, r, [10, 86, 12, 84][i]!, [H - 96, H - 98, H - 44, H - 46][i]!, 7)
  const top = 30
  const bot = H - 60
  cyl(p, cx - 17, top, 34, bot - top, conc, 8)
  for (let x = cx - 15; x < cx + 15; x += 3) p.rect(x, top + 30, 1, bot - top - 30, hueShade(conc, x < cx ? 0.92 : 0.8))
  // observation level: arched openings, a flared lip, the roof
  p.rect(cx - 19, top + 26, 38, 4, hueShade(conc, 1.15))
  p.rect(cx - 19, top + 29, 38, 1, SH)
  for (let x = cx - 14; x < cx + 13; x += 6) {
    arch(p, x, top + 6, 4, 16, hex('#3a3e44'))
    g.rect(x, top + 10, 4, 12, WARM2)
  }
  p.ellipse(cx, top, 20, 5, hueShade(conc, 1.18))
  p.ellipse(cx, top, 17, 3.5, hex('#a8a08e'))
  p.rect(cx - 20, top, 40, 3, hueShade(conc, 1.1))
  p.rect(cx - 20, top + 3, 40, 1, SH)
  g.rect(cx - 17, top + 4, 34, bot - top - 4, rgb(255, 236, 200, 50))
  // the base building
  p.rect(0, H - 28, W, 28, conc)
  p.rect(0, H - 28, W, 2, hueShade(conc, 1.15))
  for (let x = 4; x < W - 4; x += 12) {
    if (x > 32 && x < 60) continue
    win(p, g, r, x + 2, H - 22, 7, 14, { arch: true, frame: concD, lit: 0.4 })
  }
  arch(p, 36, H - 27, 24, 26, concD)
  doorway(p, g, 40, H - 1, 16, 23, hex('#5a4430'), concD)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 8. Ballpark

function ballpark(p: Pix, g: Pix): void {
  const W = 448
  const H = 420
  const r = rng(808)
  const fTop = H - 60
  const roofTop = fTop - 304
  const hx = 224
  const hy = fTop - 40
  const B = 62
  const fence = (a: number) => 236 - Math.abs(a) * 40
  const grass = hex('#4f8f3e')
  const dirt = hex('#b9825a')
  const seat = hex('#2f5a4a')
  const conc = hex('#b8b2a6')
  // the bowl, pixel by pixel: field, warning track, foul ground, seats, concourse
  for (let y = roofTop; y < fTop; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - hx
      const dy = (hy - y) * 1.3
      const dist = Math.sqrt(dx * dx + dy * dy)
      const ang = Math.atan2(dx, dy)
      const edgeX = Math.min(x, W - 1 - x)
      const edgeY = y - roofTop
      const rim = Math.min(edgeX, edgeY + 30, fTop - y + 8)
      let c: Color
      if (rim < 6 || (edgeX < 70 && edgeY < 70 && (70 - edgeX) ** 2 + (70 - edgeY) ** 2 > 70 * 70)) {
        if ((edgeX < 70 && edgeY < 70 && (70 - edgeX) ** 2 + (70 - edgeY) ** 2 > 76 * 76)) continue
        c = conc
      } else if (Math.abs(ang) <= Math.PI / 4 + 0.02 && dist < fence(ang)) {
        const u = (dy + dx) / Math.SQRT2
        const v = (dy - dx) / Math.SQRT2
        const inGrass = u > 5 && v > 5 && u < B - 5 && v < B - 5
        if (dist > fence(ang) - 8) c = dirt
        else if (dist < B * 1.42 && !inGrass) c = dirt
        else c = Math.floor((dx + dy * 0.8) / 14) % 2 === 0 ? grass : hueShade(grass, 1.12)
      } else if (dist < 34 || (Math.abs(ang) < Math.PI * 0.75 && dist * Math.sin(Math.abs(ang) - Math.PI / 4) < 14 && dist < fence(Math.PI / 4) + 6)) {
        c = hueShade(grass, 0.95)
      } else {
        const row = Math.floor(dist / 3)
        const aisle = Math.abs(Math.round(ang * 14) - ang * 14) < 0.06
        c = aisle ? conc : row % 2 ? seat : hueShade(seat, 1.15)
        if (dist > 300) c = hueShade(c, 0.9)
      }
      p.data[y * W + x] = c
    }
  }
  // chalk, bases, the mound, home plate
  for (const s of [-1, 1]) for (let t = 0; t < 190; t++) p.set(Math.round(hx + s * t * 0.707), Math.round(hy - (t * 0.707) / 1.3), hex('#f4f2ee'))
  const base = (u: number, v: number) => [hx + (u - v) / Math.SQRT2, hy - (u + v) / Math.SQRT2 / 1.3] as const
  p.ellipse(...base(B * 0.48, B * 0.48), 6, 4, dirt)
  p.rect(...base(B * 0.48, B * 0.48), 2, 1, hex('#f4f2ee'))
  for (const [u, v] of [
    [B, 0],
    [B, B],
    [0, B],
  ] as const) {
    const [bx, by] = base(u, v)
    p.rect(bx - 1, by - 1, 3, 2, hex('#f4f2ee'))
  }
  p.ellipse(hx, hy, 9, 6, dirt)
  p.rect(hx - 1, hy, 3, 2, hex('#f4f2ee'))
  // the scoreboard, a giant glove and a soda bottle out in left
  const sbx = hx - 40
  const sby = roofTop + 14
  p.rect(sbx + 4, sby + 30, 3, 10, IRON)
  p.rect(sbx + 73, sby + 30, 3, 10, IRON)
  p.rect(sbx, sby, 80, 30, hex('#1f2228'))
  p.rect(sbx, sby, 80, 2, hex('#3a3e44'))
  p.rect(sbx + 4, sby + 5, 44, 20, hex('#2e3a4a'))
  p.text('HOME 3', sbx + 52, sby + 6, hex('#f4d27a'))
  p.text('AWAY 2', sbx + 52, sby + 14, hex('#f4d27a'))
  g.rect(sbx + 4, sby + 5, 44, 20, hex('#9fd0ff'))
  g.text('HOME 3', sbx + 52, sby + 6, hex('#ffe08a'))
  g.text('AWAY 2', sbx + 52, sby + 14, hex('#ffe08a'))
  const glx = 86
  const gly = roofTop + 86
  p.ellipse(glx, gly, 14, 11, hex('#8a5a32'))
  p.ellipse(glx - 3, gly - 3, 8, 6, hex('#a8703e'))
  for (let i = 0; i < 4; i++) p.rect(glx - 10 + i * 6, gly - 16, 4, 9, hex('#8a5a32'))
  p.rect(glx + 26, gly - 22, 8, 28, hex('#5a2a1e'))
  p.rect(glx + 28, gly - 30, 4, 8, hex('#5a2a1e'))
  p.rect(glx + 26, gly - 10, 8, 6, hex('#e8e4dc'))
  // light towers along the back and sides
  for (const [lx, ly] of [
    [40, roofTop + 70],
    [120, roofTop + 12],
    [328, roofTop + 12],
    [408, roofTop + 70],
    [14, fTop - 60],
    [434, fTop - 60],
  ] as const) {
    p.rect(lx, ly - 52, 2, 52, hex('#8a8e94'))
    p.rect(lx + 2, ly - 52, 1, 52, hex('#5a5e64'))
    p.rect(lx - 10, ly - 64, 22, 12, hex('#3a3e44'))
    for (let yy = ly - 62; yy < ly - 53; yy += 3) for (let xx = lx - 8; xx < lx + 11; xx += 3) {
      p.rect(xx, yy, 2, 2, hex('#e8eaec'))
      g.rect(xx, yy, 2, 2, hex('#ffffff'))
    }
    g.rect(lx - 12, ly - 66, 26, 16, rgb(255, 255, 240, 60))
  }
  g.ellipse(hx, hy - 110, 150, 120, rgb(230, 255, 230, 26))
  // the brick facade: two tiers of arches and green steel
  const brick = hex('#9a4a36')
  bricks(p, r, 0, fTop, W, H - fTop, brick)
  p.rect(0, fTop, W, 4, hex('#2f5a4a'))
  p.rect(0, fTop, W, 1, hex('#4a8a6a'))
  for (let x = 4; x < W - 12; x += 20) {
    if (x > 200 && x < 270) continue
    arch(p, x + 2, fTop + 8, 12, 16, hex('#2a2a30'))
    arch(p, x + 2, H - 30, 12, 28, hex('#2a2a30'))
    p.rect(x + 2, H - 22, 12, 1, hex('#2f5a4a'))
    for (let xx = x + 3; xx < x + 14; xx += 2) p.rect(xx, H - 21, 1, 19, hex('#2f5a4a'))
    g.rect(x + 3, fTop + 13, 10, 10, rgb(255, 214, 140, 150))
    g.rect(x + 3, H - 24, 10, 6, rgb(255, 214, 140, 120))
  }
  // the clock tower beside the main gate
  const tx = 132
  bricks(p, r, tx, fTop - 76, 40, H - fTop + 76, hueShade(brick, 1.05))
  p.rect(tx, fTop - 76, 2, H - fTop + 76, hueShade(brick, 1.25))
  p.rect(tx + 38, fTop - 76, 2, H - fTop + 76, hueShade(brick, 0.75))
  p.disc(tx + 20, fTop - 56, 10, hex('#2f5a4a'))
  p.disc(tx + 20, fTop - 56, 8, hex('#f4f0e4'))
  p.line(tx + 20, fTop - 56, tx + 20, fTop - 62, IRON)
  p.line(tx + 20, fTop - 56, tx + 24, fTop - 54, IRON)
  g.disc(tx + 20, fTop - 56, 8, hex('#fff4c8'))
  p.rect(tx - 3, fTop - 80, 46, 5, hex('#2f5a4a'))
  p.poly([tx - 3, fTop - 80, tx + 20, fTop - 104, tx + 43, fTop - 80], hex('#3e7a5e'))
  p.poly([tx + 20, fTop - 104, tx + 43, fTop - 80, tx + 20, fTop - 80], hex('#2f5a4a'))
  for (const fx of [tx + 6, tx + 34]) {
    p.rect(fx, fTop - 116, 1, 20, IRON)
    p.rect(fx + 1, fTop - 116, 7, 4, hex(fx < tx + 20 ? '#f4f2ee' : '#e8763a'))
  }
  // the main gate and the big sign
  p.rect(204, fTop + 4, 72, H - fTop - 4, hex('#2a2a30'))
  for (let x = 206; x < 274; x += 6) p.rect(x, fTop + 22, 2, H - fTop - 24, hex('#2f5a4a'))
  g.rect(206, fTop + 22, 68, H - fTop - 24, rgb(255, 220, 150, 110))
  doorway(p, g, 232, H - 1, 16, 24, hex('#2f5a4a'), hex('#2f5a4a'), true)
  p.rect(184, fTop - 22, 112, 22, hex('#1f3a30'))
  p.rect(184, fTop - 22, 112, 2, hex('#4a8a6a'))
  p.rect(190, fTop, 3, 6, IRON)
  p.rect(287, fTop, 3, 6, IRON)
  textC(p, 'BAY BALLPARK', 240, fTop - 17, hex('#f4f0e4'), 2)
  for (let x = 186; x < 294; x += 4) p.set(x, fTop - 3, hex('#e8c860'))
  textC(g, 'BAY BALLPARK', 240, fTop - 17, hex('#fff6d0'), 2)
  for (let x = 186; x < 294; x += 4) g.set(x, fTop - 3, hex('#ffe08a'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 9. Sutro Tower

function sutro(p: Pix, g: Pix): void {
  const W = 128
  const H = 480
  const white = hex('#eeeae4')
  const red = hex('#c8402e')
  const t = new Pix(W, H)
  const legs: [number, number, number, number, number, number][] = [
    [64, H - 34, 64, 200, 64, 26],
    [14, H - 4, 54, 200, 30, 26],
    [114, H - 4, 74, 200, 98, 26],
  ]
  for (const [i, [bx, by, wx, wy, tx, ty]] of legs.entries()) {
    const c = i === 0 ? hueShade(white, 0.8) : white
    lattice(t, bx, by, wx, wy, 8, 5, c, 10)
    lattice(t, wx, wy, tx, ty, 5, 4, c, 10)
  }
  // platforms between the legs
  for (const y of [H - 120, 200, 112, 26]) {
    const k = y > 200 ? (y - 200) / (H - 4 - 200) : (200 - y) / (200 - 26)
    const spread = y > 200 ? 10 + k * 50 : 10 + k * 34
    t.rect(64 - spread, y - 2, spread * 2, 4, white)
    t.rect(64 - spread, y - 2, spread * 2, 1, hex('#ffffff'))
    t.rect(64 - spread, y + 2, spread * 2, 1, hueShade(white, 0.7))
    for (let x = Math.round(64 - spread); x < 64 + spread; x += 4) t.set(x, y, hueShade(white, 0.75))
  }
  // antenna masts on top
  for (const x of [30, 64, 98]) {
    t.rect(x - 1, 0, 3, 26, white)
    t.rect(x + 1, 0, 1, 26, hueShade(white, 0.75))
    for (let y = 4; y < 24; y += 5) t.rect(x - 2, y, 5, 1, white)
  }
  // red bands every other stretch
  for (let y = 0; y < H; y++) {
    if (Math.floor(y / 26) % 2 === 1) continue
    for (let x = 0; x < W; x++) {
      const c = t.data[y * W + x]!
      if (c >>> 24 === 0) continue
      const lum = ((c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255)) / (3 * 236)
      t.data[y * W + x] = hueShade(red, Math.min(1.3, lum))
    }
  }
  for (const [bx, by] of [
    [14, H - 4],
    [114, H - 4],
    [64, H - 34],
  ] as const) {
    p.ellipse(bx + 2, by + 1, 9, 3, SH)
    p.rect(bx - 5, by - 3, 10, 4, hex('#a8a49c'))
  }
  p.blit(t, 0, 0)
  for (const [x, y] of [
    [30, 0],
    [64, 0],
    [98, 0],
    [56, 112],
    [72, 112],
    [55, 200],
    [73, 200],
    [30, H - 120],
    [98, H - 120],
  ] as const)
    g.rect(x - 1, y, 3, 2, BEACON)
}

// ---------------------------------------------------------------- 10. Palace of Fine Arts

function palace(p: Pix, g: Pix, f: number): void {
  const W = 256
  const H = 270
  const r = rng(1010)
  const cx = 128
  const stone = hex('#d9c29c')
  const stoneL = hueShade(stone, 1.15)
  const stoneD = hueShade(stone, 0.78)
  const ground = H - 44
  // eucalyptus behind
  for (const x of [14, 40, 216, 244]) tree(p, r, x, ground - 96, 16, undefined, [hex('#3e5a4a'), hex('#5a7a62'), hex('#7a9a7e'), hex('#a8c0a0')])
  // colonnades curving away on both sides, planter boxes on top
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : 184
    const x1 = side < 0 ? 72 : W
    p.rect(x0, ground - 58, x1 - x0, 58, hueShade(stone, 0.6))
    for (let x = x0 + 3; x < x1 - 3; x += 9) {
      p.rect(x, ground - 52, 4, 52, stoneL)
      p.rect(x + 3, ground - 52, 1, 52, stoneD)
      p.rect(x - 1, ground - 54, 6, 2, stone)
      p.rect(x + 4, ground - 50, 1, 50, SH)
    }
    p.rect(x0, ground - 62, x1 - x0, 8, stone)
    p.rect(x0, ground - 62, x1 - x0, 1, stoneL)
    p.rect(x0, ground - 55, x1 - x0, 1, stoneD)
    for (let x = x0 + 6; x < x1 - 12; x += 22) {
      p.rect(x, ground - 76, 12, 14, stone)
      p.rect(x, ground - 76, 12, 2, stoneL)
      p.rect(x + 10, ground - 74, 2, 12, stoneD)
      for (const fx of [x, x + 10]) {
        p.rect(fx, ground - 80, 2, 4, stoneL)
        p.set(fx, ground - 81, stoneL)
      }
    }
  }
  // the rotunda: octagonal drum with great arches, then the dome
  const d0 = cx - 54
  const d1 = cx + 54
  const top = ground - 108
  p.rect(d0, top, 22, ground - top, stoneL)
  p.rect(d0 + 22, top, 64, ground - top, stone)
  p.rect(d1 - 22, top, 22, ground - top, stoneD)
  for (const [ax, aw, col] of [
    [d0 + 4, 14, hueShade(stone, 0.5)],
    [d0 + 32, 44, hueShade(stone, 0.45)],
    [d1 - 18, 14, hueShade(stone, 0.4)],
  ] as const) {
    arch(p, ax, top + 22, aw, ground - top - 22, col)
    g.rect(ax + 2, top + 22 + aw / 2, aw - 4, ground - top - 22 - aw / 2, rgb(255, 200, 140, 110))
  }
  for (const x of [d0 - 2, d0 + 20, d1 - 24, d1 - 2]) {
    p.rect(x, top + 10, 5, ground - top - 10, stoneL)
    p.rect(x + 3, top + 10, 2, ground - top - 10, stoneD)
    p.rect(x - 1, top + 8, 7, 3, stoneL)
  }
  p.rect(d0 - 4, top, d1 - d0 + 8, 10, stone)
  p.rect(d0 - 4, top, d1 - d0 + 8, 2, stoneL)
  p.rect(d0 - 4, top + 9, d1 - d0 + 8, 1, stoneD)
  for (let x = d0; x < d1; x += 4) p.set(x, top + 6, stoneD)
  const dome = hex('#c98a58')
  const dTop = top - 74
  for (let y = dTop; y < top; y++) {
    const k = (top - y) / (top - dTop)
    const hw = 50 * Math.sqrt(Math.max(0, 1 - k * k))
    for (let i = 0; i < 8; i++) {
      const a = Math.round(cx - hw + (hw * 2 * i) / 8)
      const b = Math.round(cx - hw + (hw * 2 * (i + 1)) / 8)
      p.rect(a, y, b - a, 1, hueShade(dome, 1.24 - i * 0.07))
    }
    for (const tt of [-0.7, -0.35, 0, 0.35, 0.7]) p.set(Math.round(cx + hw * tt), y, hueShade(dome, 0.7))
    if ((top - y) % 10 === 4) p.rect(Math.round(cx - hw), y, Math.round(hw * 2), 1, hueShade(dome, 0.85))
    g.rect(Math.round(cx - hw), y, Math.round(hw * 2), 1, rgb(255, 190, 130, 60))
  }
  p.ellipse(cx, dTop + 2, 8, 3, stoneL)
  // lawn and lagoon, with the rotunda reflected
  p.rect(0, ground, W, 10, hex('#5a8a46'))
  p.rect(0, ground, W, 1, hex('#7aa65a'))
  water(p, 0, ground + 10, W, H - ground - 10, f, hex('#4a7a7a'))
  for (let y = 0; y < H - ground - 12; y++) {
    const sy = ground - 2 - y * 3
    if (sy < 0 || y % 4 === 3) continue
    for (let x = d0 - 20; x < d1 + 20; x++) {
      const c = p.get(x, sy)
      if (c >>> 24) p.set(x + (y % 3 === 0 ? 1 : 0), ground + 11 + y, mix(c, hex('#2a4a5a'), 0.55))
    }
  }
  for (const x of [4, 10, 236, 246]) for (let i = 0; i < 4; i++) p.rect(x + i * 2, ground + 6 - (i % 2) * 2, 1, 7, LEAF[i % 4]!)
  for (const [sx, sy] of [
    [60, ground + 20],
    [180, ground + 26],
  ] as const) {
    p.ellipse(sx, sy, 4, 2, hex('#f4f2ee'))
    p.rect(sx + 2, sy - 5, 1, 4, hex('#f4f2ee'))
    p.set(sx + 3, sy - 5, hex('#e8a030'))
  }
}

// ---------------------------------------------------------------- 11. Transit Center

function transit(p: Pix, g: Pix): void {
  const W = 384
  const H = 230
  const r = rng(1111)
  const fTop = H - 80
  const roofTop = fTop - 144
  // the rooftop park: lawns, a winding path, trees, the fountain, the amphitheatre
  p.rect(0, roofTop, W, fTop - roofTop, hex('#5f9a48'))
  p.noise(0, roofTop, W, fTop - roofTop, 0.08, 11)
  for (let x = 0; x < W; x++) {
    const y = Math.round(roofTop + 70 + Math.sin(x * 0.03) * 34)
    p.rect(x, y, 1, 7, hex('#d8ccb0'))
    p.set(x, y, hex('#e8dcc0'))
    if (x % 40 === 10) {
      p.rect(x, y - 6, 1, 6, IRON)
      p.set(x, y - 7, hex('#f4e8b0'))
      g.rect(x - 1, y - 8, 3, 3, WARM2)
    }
  }
  p.ellipse(96, roofTop + 40, 22, 9, hex('#d8ccb0'))
  p.ellipse(96, roofTop + 40, 18, 7, hex('#5a9ac0'))
  for (let i = 0; i < 6; i++) p.rect(82 + i * 5, roofTop + 37 - (i % 2) * 2, 1, 3, hex('#e8f4ff'))
  for (let i = 0; i < 4; i++) p.ellipse(300, roofTop + 110 - i * 4, 34 - i * 6, 12 - i * 2, i % 2 ? hex('#c8bca0') : hex('#b0a488'))
  for (let i = 0; i < 18; i++) {
    const x = 12 + ((i * 97) % (W - 24))
    const y = roofTop + 14 + ((i * 53) % (fTop - roofTop - 34))
    tree(p, r, x, y, r.int(7, 10))
  }
  p.rect(0, roofTop, W, 3, hex('#f2f0ea'))
  p.rect(0, fTop - 4, W, 4, hex('#f2f0ea'))
  p.rect(0, fTop - 4, W, 1, hex('#ffffff'))
  // the white undulating mesh
  const mesh = hex('#eceae4')
  p.rect(0, fTop, W, H - fTop - 22, mesh)
  for (let y = fTop; y < H - 22; y++) {
    for (let x = 0; x < W; x++) {
      const v = Math.sin(x * 0.045) * 9 + Math.sin(x * 0.011 + 1) * 6 + (y - fTop)
      const band = Math.floor(v / 6)
      if (band % 2 === 0) p.data[y * W + x] = hex('#dedbd2')
      if ((x + band * 2) % 4 === 0 && y % 3 === 0) p.data[y * W + x] = hex('#a8a49a')
    }
  }
  g.rect(0, fTop, W, H - fTop - 22, rgb(230, 236, 255, 40))
  // the glass ground floor and the entrance
  p.rect(0, H - 22, W, 22, hex('#2a3a48'))
  for (let x = 2; x < W - 8; x += 12) {
    p.rect(x, H - 20, 10, 19, hex('#5a7a90'))
    p.rect(x, H - 20, 10, 5, hex('#7c9cb2'))
    g.rect(x, H - 15, 10, 14, rgb(255, 236, 200, 170))
  }
  p.rect(0, H - 23, W, 2, hex('#f8f6f0'))
  p.rect(186, H - 34, 44, 4, hex('#f2f0ea'))
  p.rect(186, H - 30, 44, 1, SH2)
  doorway(p, g, 200, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  p.rect(120, fTop + 10, 98, 9, hex('#26262c'))
  p.text('SELLFORCE TRANSIT CENTER', 122, fTop + 12, hex('#f2f0ea'))
  g.text('SELLFORCE TRANSIT CENTER', 122, fTop + 12, hex('#d8ecff'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 12. Moscone Center

function moscone(p: Pix, g: Pix): void {
  const W = 448
  const H = 240
  const r = rng(1212)
  const fTop = H - 60
  const roofTop = fTop - 176
  flatRoof(p, 0, roofTop, W, fTop - roofTop, hex('#d8d6d0'), hex('#eeece6'), 12)
  for (let x = 30; x < W - 20; x += 48) {
    p.rect(x, roofTop + 4, 2, fTop - roofTop - 8, hex('#a8a6a0'))
    p.rect(x + 4, roofTop + 4, 2, fTop - roofTop - 8, hex('#a8a6a0'))
    for (let y = roofTop + 8; y < fTop - 6; y += 8) p.line(x, y, x + 5, y + 4, hex('#bcbab4'))
  }
  for (const y of [roofTop + 30, roofTop + 90]) skylight(p, g, 10, y, W - 20, 12)
  p.rect(260, roofTop + 112, 150, 44, hex('#6a9a4e'))
  p.noise(260, roofTop + 112, 150, 44, 0.12, 5)
  for (let x = 40; x < 220; x += 22) {
    p.rect(x + 1, roofTop + 120, 18, 30, SH)
    p.rect(x, roofTop + 118, 18, 30, hex('#2b3d66'))
    for (let y = roofTop + 121; y < roofTop + 148; y += 4) p.rect(x, y, 18, 1, hex('#5a73a8'))
  }
  // the glass hall under a white fascia
  p.rect(0, fTop, W, H - fTop, hex('#4a6a80'))
  p.gradV(0, fTop + 8, W, H - fTop - 10, hex('#8aaac0'), hex('#3a5468'), 4)
  for (let x = 0; x < W; x += 16) p.rect(x, fTop + 8, 2, H - fTop - 8, hex('#e8eaea'))
  for (let y = fTop + 26; y < H - 4; y += 18) p.rect(0, y, W, 1, hex('#d0d4d6'))
  for (let x = 8; x < W; x += 32) p.line(x, H - 4, x + 16, fTop + 10, rgb(240, 244, 248, 120))
  for (let x = 2; x < W; x += 16) if (r.chance(0.7)) g.rect(x, fTop + 10, 14, H - fTop - 12, rgb(255, 240, 210, 130))
  p.rect(0, fTop, W, 9, hex('#f4f2ee'))
  p.rect(0, fTop + 8, W, 1, SH2)
  textC(p, 'MOSCONE CENTER', 120, fTop + 2, hex('#6a6c70'))
  // banners for this week's conference
  for (const bx of [270, 330, 390]) {
    p.rect(bx, fTop + 12, 14, 30, hex('#5e3c99'))
    p.rect(bx, fTop + 12, 14, 2, hex('#8a6ac8'))
    p.text('AI', bx + 4, fTop + 18, hex('#ffd166'))
    p.rect(bx + 3, fTop + 28, 8, 1, hex('#06d6a0'))
    p.rect(bx + 3, fTop + 31, 8, 1, hex('#06d6a0'))
  }
  p.rect(194, fTop + 14, 104, 9, hex('#1f2228'))
  textC(p, 'AI SUMMIT 2027', 246, fTop + 16, hex('#ffd166'))
  textC(g, 'AI SUMMIT 2027', 246, fTop + 16, hex('#ffe08a'))
  p.rect(220, H - 32, 40, 3, hex('#f4f2ee'))
  p.rect(220, H - 29, 40, 1, SH2)
  doorway(p, g, 232, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 13. Arena

function arena(p: Pix, g: Pix): void {
  const W = 384
  const H = 352
  const fTop = H - 72
  const roofTop = 8
  const cx = W / 2
  const cy = (roofTop + fTop) / 2
  const rx = W / 2 - 6
  const ry = (fTop - roofTop) / 2
  const silver = hex('#d8dcdf')
  // the roof: a rounded rectangle of panels radiating from the middle
  for (let y = roofTop; y < fTop; y++) {
    for (let x = 6; x < W - 6; x++) {
      const nx = (x - cx) / rx
      const ny = (y - cy) / ry
      const d = Math.pow(Math.abs(nx), 4) + Math.pow(Math.abs(ny), 4)
      if (d > 1) continue
      const a = Math.atan2(ny, nx)
      const seam = Math.abs(Math.round(a * 8) - a * 8) < 0.05
      let c = d > 0.9 ? hex('#b8bcc0') : d < 0.12 ? hex('#eef0f2') : silver
      if (seam && d > 0.12) c = hex('#a8acb2')
      if (d <= 0.9 && d > 0.12) c = hueShade(c, 1.08 - 0.16 * ((nx + ny + 2) / 4))
      p.data[y * W + x] = c
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const x = Math.round(cx + Math.cos(a) * rx * 0.55)
    const y = Math.round(cy + Math.sin(a) * ry * 0.55)
    p.rect(x - 4, y - 3, 8, 6, hex('#8a8e94'))
    p.rect(x - 4, y - 3, 8, 1, hex('#c8ccd0'))
  }
  // the facade wraps round: shading bands toward both ends
  for (let x = 6; x < W - 6; x++) {
    const nx = Math.abs((x - cx) / rx)
    const f = 1.06 - Math.pow(nx, 6) * 0.3 - (x > cx ? 0.06 : 0)
    p.rect(x, fTop, 1, H - fTop - 26, hueShade(silver, f))
    if ((x - 6) % 6 === 0) p.rect(x, fTop + 2, 1, H - fTop - 28, hueShade(silver, f * 0.8))
  }
  p.rect(6, fTop, W - 12, 2, hex('#f4f6f8'))
  p.rect(10, fTop + 6, W - 20, 18, hex('#2a3440'))
  for (let x = 12; x < W - 12; x += 8) p.rect(x, fTop + 7, 6, 16, hex('#4a6478'))
  for (let x = 12; x < W - 12; x += 8) g.rect(x, fTop + 7, 6, 16, rgb(160, 200, 255, 120))
  p.rect(cx - 66, fTop + 27, 132, 16, hex('#1a2a4a'))
  textC(p, 'CHAISE CENTER', cx, fTop + 30, hex('#f2f4f8'), 2)
  textC(g, 'CHAISE CENTER', cx, fTop + 30, hex('#cfe2ff'), 2)
  p.rect(10, H - 26, W - 20, 25, hex('#2a3a48'))
  for (let x = 12; x < W - 20; x += 12) {
    p.rect(x, H - 24, 10, 22, hex('#5a7a90'))
    p.rect(x, H - 24, 10, 6, hex('#7c9cb2'))
    g.rect(x, H - 18, 10, 16, rgb(255, 236, 200, 170))
  }
  p.rect(6, H - 27, W - 12, 2, hex('#f4f6f8'))
  doorway(p, g, 200, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  p.rect(6, H - 1, W - 12, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 14. Hall of Justice

function hallOfJustice(p: Pix, g: Pix): void {
  const W = 320
  const H = 296
  const r = rng(1414)
  const conc = hex('#a4a29c')
  const fTop = H - 148
  flatRoof(p, 0, 4, W, fTop - 4, hex('#8a8884'), hueShade(conc, 1.1), 14)
  for (let i = 0; i < 6; i++) hvac(p, 20 + i * 44, 30 + (i % 2) * 40)
  p.rect(210, 90, 60, 30, hueShade(conc, 1.05))
  p.rect(210, 90, 60, 2, hueShade(conc, 1.25))
  // the court block: ribbon windows; the jail wing: slits
  p.rect(0, fTop, W, H - fTop, conc)
  p.noise(0, fTop, W, H - fTop, 0.05, 14)
  for (let k = 0; k < 6; k++) {
    const y = fTop + 8 + k * 20
    p.rect(4, y, 214, 10, hex('#2e3640'))
    p.rect(4, y, 214, 3, hex('#4a5a6a'))
    for (let x = 4; x < 218; x += 7) {
      p.rect(x, y, 2, 10, hueShade(conc, 0.95))
      if (r.chance(0.3)) g.rect(x + 2, y, 5, 10, r.chance(0.7) ? COOL : WARM)
    }
    p.rect(4, y + 10, 214, 1, hueShade(conc, 1.2))
    for (let x = 228; x < W - 6; x += 8) {
      p.rect(x, y - 2, 2, 12, hex('#2e3640'))
      if (r.chance(0.25)) g.rect(x, y - 2, 2, 12, WARM)
    }
  }
  p.rect(222, fTop, 2, H - fTop, hueShade(conc, 0.7))
  for (let y = fTop + 2; y < H; y += 6) p.rect(224, y, W - 224, 1, hueShade(conc, 0.92))
  // the entrance: a deep concrete canopy, steps, the name
  p.rect(120, H - 30, 120, 30, hex('#3a4450'))
  for (let x = 122; x < 238; x += 10) {
    p.rect(x, H - 28, 8, 22, hex('#5a7086'))
    g.rect(x, H - 24, 8, 18, rgb(255, 236, 200, 160))
  }
  p.rect(116, H - 36, 128, 6, hueShade(conc, 1.1))
  p.rect(116, H - 30, 128, 1, SH2)
  doorway(p, g, 168, H - 6, 16, 22, hex('#c8ccd2'), hex('#c8ccd2'), true)
  for (let i = 0; i < 3; i++) p.rect(110 - i * 3, H - 6 + i * 2, 140 + i * 6, 2, hueShade(conc, 1.15 - i * 0.05))
  p.rect(116, fTop - 2, 124, 10, hueShade(conc, 0.85))
  textC(p, 'HALL OF JUSTICE', 178, fTop - 1, hex('#e8e6e0'), 2)
  for (const fx of [100, 254]) {
    p.rect(fx, H - 60, 1, 54, hex('#c8ccd2'))
    p.rect(fx + 1, H - 60, 10, 6, hex('#e8e6e0'))
    for (let y = H - 59; y < H - 54; y += 2) p.rect(fx + 1, y, 10, 1, hex('#b8303a'))
    p.rect(fx + 1, H - 60, 4, 3, hex('#2a3a6a'))
  }
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 15. Why Combinator

function whyCombinator(p: Pix, g: Pix): void {
  const W = 256
  const H = 200
  const r = rng(1515)
  const fTop = H - 48
  const orange = hex('#f26522')
  flatRoof(p, 0, 8, W, fTop - 8, hex('#7e786e'), hex('#d8d2c4'), 15)
  // the founders' roof: picnic tables, string lights, a ping-pong table, solar
  for (const [x, y] of [
    [30, 40],
    [70, 40],
    [30, 80],
  ] as const) {
    p.rect(x + 1, y + 1, 26, 12, SH)
    p.rect(x, y + 3, 26, 6, hex('#a07a52'))
    p.rect(x, y, 26, 2, hex('#8a6440'))
    p.rect(x, y + 10, 26, 2, hex('#8a6440'))
  }
  p.rect(120, 40, 30, 18, hex('#2a6a4a'))
  p.rect(134, 40, 2, 18, hex('#f4f2ee'))
  p.rect(120, 49, 30, 1, hex('#f4f2ee'))
  for (let x = 170; x < 240; x += 22) {
    p.rect(x, 30, 18, 40, hex('#2b3d66'))
    for (let y = 33; y < 70; y += 4) p.rect(x, y, 18, 1, hex('#5a73a8'))
  }
  for (let x = 20; x < 230; x++) {
    const sag = Math.round(Math.sin(((x - 20) / 210) * Math.PI * 3) * 3)
    p.set(x, 104 + Math.abs(sag), hex('#3a3632'))
    if (x % 6 === 0) {
      p.set(x, 105 + Math.abs(sag), hex('#f4e2a8'))
      g.set(x, 105 + Math.abs(sag), hex('#fff0b0'))
    }
  }
  // the converted warehouse: painted brick, big steel windows
  bricks(p, r, 0, fTop, W, H - fTop, hex('#e4dfd4'))
  for (let x = 6; x < W - 24; x += 32) {
    if (x > 120 && x < 160) continue
    win(p, g, r, x + 2, fTop + 6, 24, 14, { frame: hex('#2a2c30'), lit: 0.8, litCol: COOL })
    for (let xx = x + 6; xx < x + 26; xx += 6) p.rect(xx, fTop + 6, 1, 14, hex('#2a2c30'))
    win(p, g, r, x + 2, H - 22, 24, 17, { frame: hex('#2a2c30'), lit: 0.8, litCol: COOL })
    for (let xx = x + 6; xx < x + 26; xx += 6) p.rect(xx, H - 22, 1, 17, hex('#2a2c30'))
  }
  doorway(p, g, 136, H - 1, 16, 24, hex('#2a2c30'), hex('#2a2c30'), true)
  // the big orange sign
  p.rect(78, fTop - 22, 122, 22, orange)
  p.rect(78, fTop - 22, 122, 2, hueShade(orange, 1.25))
  p.rect(78, fTop - 2, 122, 2, hueShade(orange, 0.7))
  textC(p, 'WHY COMBINATOR', 139, fTop - 16, hex('#ffffff'), 2)
  g.rect(78, fTop - 22, 122, 22, hex('#ff7a2a'))
  textC(g, 'WHY COMBINATOR', 139, fTop - 16, hex('#ffffff'), 2)
  p.rect(84, fTop, 3, 4, IRON)
  p.rect(190, fTop, 3, 4, IRON)
  p.rect(10, fTop - 18, 16, 16, orange)
  p.text('Y', 14, fTop - 15, hex('#ffffff'), 2)
  g.rect(10, fTop - 18, 16, 16, hex('#ff7a2a'))
  g.text('Y', 14, fTop - 15, hex('#ffffff'), 2)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 16. Caltrain station (4th & King)

function caltrain(p: Pix, g: Pix): void {
  const W = 256
  const H = 164
  const r = rng(1616)
  const fTop = H - 48
  const roofTop = fTop - 112
  // tracks and platform canopies behind the station
  p.rect(0, roofTop, W, 50, hex('#7a746a'))
  p.noise(0, roofTop, W, 50, 0.14, 16)
  for (const ty of [roofTop + 8, roofTop + 30]) {
    for (let x = 0; x < W; x += 4) p.rect(x, ty - 1, 2, 9, hex('#5a4a3a'))
    p.rect(0, ty, W, 1, hex('#b8bcc0'))
    p.rect(0, ty + 6, W, 1, hex('#b8bcc0'))
  }
  p.rect(40, roofTop + 4, 120, 14, hex('#c8ccd0'))
  p.rect(40, roofTop + 4, 120, 2, hex('#e8eaec'))
  p.rect(40, roofTop + 15, 120, 2, hex('#b8303a'))
  for (let x = 46; x < 156; x += 8) p.rect(x, roofTop + 8, 5, 3, GLASS)
  p.rect(0, roofTop + 20, W, 6, hex('#5e6e62'))
  p.rect(0, roofTop + 20, W, 1, hex('#7e8e82'))
  p.rect(0, roofTop + 42, W, 6, hex('#5e6e62'))
  p.rect(0, roofTop + 42, W, 1, hex('#7e8e82'))
  // the station's own roof
  flatRoof(p, 0, roofTop + 50, W, fTop - roofTop - 50, hex('#8a857c'), hex('#e8e0cc'), 16)
  hvac(p, 30, roofTop + 60)
  hvac(p, 200, roofTop + 64)
  // facade: cream stucco, arched windows, a clock, the long canopy
  const cream = hex('#ece2cc')
  p.rect(0, fTop, W, H - fTop, cream)
  p.noise(0, fTop, W, H - fTop, 0.05, 16)
  for (let x = 8; x < W - 12; x += 18) {
    if (x > 110 && x < 168) continue
    win(p, g, r, x, fTop + 6, 10, 14, { arch: true, frame: hex('#c8b898'), lit: 0.5 })
    win(p, g, r, x, H - 24, 10, 16, { arch: true, frame: hex('#c8b898'), lit: 0.6 })
  }
  p.rect(112, fTop - 12, 56, H - fTop + 12, hueShade(cream, 1.05))
  p.rect(112, fTop - 12, 56, 2, hueShade(cream, 1.15))
  p.rect(166, fTop - 12, 2, H - fTop + 12, hueShade(cream, 0.8))
  p.disc(140, fTop - 2, 8, hex('#3a3430'))
  p.disc(140, fTop - 2, 7, hex('#f8f4ea'))
  p.line(140, fTop - 2, 140, fTop - 7, IRON)
  p.line(140, fTop - 2, 143, fTop, IRON)
  g.disc(140, fTop - 2, 7, hex('#fff4c8'))
  textC(p, '4TH & KING', 140, fTop + 9, hex('#7a2a2a'), 1)
  p.rect(108, H - 34, 64, 4, hex('#3a3e44'))
  p.rect(108, H - 30, 64, 1, SH2)
  p.rect(116, H - 30, 48, 29, hex('#3a4450'))
  for (let x = 118; x < 162; x += 8) {
    p.rect(x, H - 28, 6, 26, hex('#5a7086'))
    g.rect(x, H - 28, 6, 26, rgb(255, 236, 200, 160))
  }
  doorway(p, g, 136, H - 1, 16, 23, hex('#c8ccd2'), hex('#c8ccd2'), true)
  p.rect(0, fTop, W, 3, hueShade(cream, 1.12))
  p.rect(0, fTop + 3, W, 1, SH)
  for (let i = 0; i < 2; i++) {
    const x = 84 + i * 96
    p.rect(x, H - 16, 6, 14, hex('#b8303a'))
    p.rect(x + 1, H - 14, 4, 4, hex('#9fd0ff'))
    g.rect(x + 1, H - 14, 4, 4, hex('#bfe6ff'))
  }
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 17. de Young museum

function deYoung(p: Pix, g: Pix): void {
  const W = 224
  const H = 330
  const r = rng(1717)
  const copper = hex('#a8683e')
  const fTop = H - 56
  const roofTop = fTop - 176
  const dimple = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0 + 1; y < y0 + h; y += 3) for (let x = x0 + ((y >> 1) % 2) * 2; x < x0 + w; x += 4) p.set(x, y, hueShade(p.get(x, y), 0.82))
  }
  // copper roof with fern courtyards
  p.rect(0, roofTop, W, fTop - roofTop, hueShade(copper, 1.06))
  dimple(0, roofTop, W, fTop - roofTop)
  for (let i = 0; i < 6; i++) p.rect(r.int(0, W - 20), r.int(roofTop, fTop - 30), r.int(2, 4), r.int(10, 30), rgb(90, 160, 130, 60))
  // the roof folds in long planes
  p.poly([0, roofTop, 120, roofTop, 70, fTop - 40, 0, fTop - 20], hueShade(copper, 1.16))
  p.poly([120, roofTop, W, roofTop, W, fTop - 60, 150, fTop - 30], hueShade(copper, 0.92))
  dimple(0, roofTop, W, fTop - roofTop)
  p.line(120, roofTop, 70, fTop - 40, hueShade(copper, 1.35))
  p.line(120, roofTop, 150, fTop - 30, hueShade(copper, 0.7))
  p.line(0, fTop - 20, 70, fTop - 40, hueShade(copper, 0.75))
  p.line(70, fTop - 40, 150, fTop - 30, hueShade(copper, 0.8))
  p.rect(0, fTop - 4, W, 4, hueShade(copper, 1.2))
  // the sculpture garden: lawn and a giant safety pin
  p.rect(150, fTop - 52, 66, 40, hex('#5f9a48'))
  p.rect(150, fTop - 52, 66, 2, SH2)
  p.line(160, fTop - 20, 200, fTop - 44, hex('#c8ccd2'))
  p.line(161, fTop - 19, 201, fTop - 43, hex('#8a8e94'))
  p.disc(158, fTop - 19, 2.5, hex('#c8ccd2'))
  for (const [x, y, w, h] of [
    [20, roofTop + 30, 50, 40],
    [30, roofTop + 110, 70, 40],
  ] as const) {
    p.rect(x, y, w, h, hex('#3e5a3e'))
    p.rect(x, y, w, 3, SH2)
    for (let i = 0; i < 4; i++) tree(p, r, x + 8 + i * ((w - 16) / 3), y + h / 2, 7)
  }
  // the twisting tower rising from the roof
  const tb = fTop - 60
  const tt = 10
  for (let y = tt; y < tb; y++) {
    const t = (tb - y) / (tb - tt)
    const off = Math.sin(t * 1.5) * 12
    const w = 50 - t * 8
    const xl = Math.round(138 + off)
    const xs = Math.round(xl + w * (0.3 + 0.45 * t))
    p.rect(xl, y, xs - xl, 1, hueShade(copper, 1.14))
    p.rect(xs, y, Math.round(xl + w) - xs, 1, hueShade(copper, 0.78))
    p.set(xl, y, hueShade(copper, 1.3))
    if (y < tt + 14) {
      p.rect(xl + 1, y, Math.round(w) - 2, 1, y % 4 === 0 ? hex('#8a9aa4') : GLASS)
      g.rect(xl + 1, y, Math.round(w) - 2, 1, y % 4 === 0 ? rgb(0, 0, 0, 0) : WARM2)
    }
  }
  dimple(120, tt + 14, 104, tb - tt - 14)
  const topOff = Math.round(138 + Math.sin(1.5) * 12)
  p.rect(topOff, tt - 4, 42, 4, hueShade(copper, 1.2))
  p.rect(topOff, tt - 4, 42, 1, hueShade(copper, 1.35))
  // the long low front under a deep overhang
  p.rect(0, fTop, W, H - fTop, copper)
  dimple(0, fTop, W, H - fTop)
  p.rect(0, fTop, W, 6, hueShade(copper, 0.6))
  p.rect(0, fTop + 6, W, 2, SH2)
  // perforations that draw the light through tree canopies
  for (let y = fTop + 10; y < H - 28; y += 2)
    for (let x = (y % 4) * 1; x < W; x += 3) {
      const v = Math.sin(x * 0.11) * Math.sin(y * 0.3 + x * 0.05)
      if (v > 0.35) p.set(x, y, hueShade(copper, 0.55))
      else if (v < -0.55) p.set(x, y, hueShade(copper, 1.25))
    }
  p.rect(70, H - 26, 90, 25, hex('#2a3440'))
  for (let x = 72; x < 158; x += 10) {
    p.rect(x, H - 24, 8, 23, hex('#5a7086'))
    p.rect(x, H - 24, 8, 6, hex('#7c94a8'))
    g.rect(x, H - 18, 8, 17, rgb(255, 236, 200, 170))
  }
  p.rect(68, H - 28, 94, 2, hueShade(copper, 0.6))
  doorway(p, g, 104, H - 1, 16, 23, hex('#c8ccd2'), hex('#c8ccd2'), true)
  textC(p, 'DE YOUNG', 38, H - 20, hex('#f0e0c8'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 18. Conservatory of Flowers

function conservatory(p: Pix, g: Pix): void {
  const W = 256
  const H = 190
  const r = rng(1818)
  const glassC = hex('#d4e4e0')
  const frame = hex('#fbfbf6')
  const plants = hex('#5a8a6a')
  const cx = 144
  const fTop = H - 44
  const glassPanel = (x0: number, y0: number, w: number, h: number, sx = 6, sy = 8) => {
    p.rect(x0, y0, w, h, glassC)
    for (let i = 0; i < Math.round((w * h) / 90); i++) p.disc(x0 + r.int(0, w), y0 + h - r.int(0, Math.floor(h * 0.7)), r.int(2, 4), r.chance(0.5) ? plants : hueShade(plants, 1.2))
    p.rect(x0, y0, w, Math.floor(h / 3), rgb(255, 255, 255, 70))
    for (let x = x0; x < x0 + w; x += sx) p.rect(x, y0, 1, h, frame)
    for (let y = y0; y < y0 + h; y += sy) p.rect(x0, y, w, 1, frame)
    g.rect(x0, y0, w, h, rgb(210, 255, 200, 70))
  }
  // the wings: barrel-vaulted glass, then their fronts
  for (const [x0, x1] of [
    [0, 108],
    [180, W],
  ] as const) {
    for (let y = fTop - 70; y < fTop; y++) {
      const t = (y - (fTop - 70)) / 70
      p.rect(x0, y, x1 - x0, 1, mix(hex('#eef6f4'), hex('#a8c0bc'), t))
    }
    for (let y = fTop - 66; y < fTop; y += 7) p.rect(x0, y, x1 - x0, 1, frame)
    for (let x = x0 + 4; x < x1; x += 10) p.rect(x, fTop - 70, 1, 70, frame)
    p.rect(x0, fTop - 72, x1 - x0, 3, frame)
    glassPanel(x0, fTop, x1 - x0, H - fTop - 7)
    p.rect(x0, H - 7, x1 - x0, 6, frame)
    p.rect(x0, H - 7, x1 - x0, 1, hex('#e0e0da'))
    // end pavilions
    const ex = x0 === 0 ? 0 : x1 - 26
    p.rect(ex, fTop - 14, 26, 14, frame)
    p.poly([ex - 2, fTop - 14, ex + 13, fTop - 28, ex + 28, fTop - 14], frame)
    p.poly([ex + 3, fTop - 15, ex + 13, fTop - 24, ex + 23, fTop - 15], glassC)
  }
  // the central pavilion and its dome and cupola
  p.rect(cx - 40, fTop - 20, 80, H - fTop + 13, frame)
  glassPanel(cx - 37, fTop - 18, 74, H - fTop + 11, 6, 9)
  for (let y = 24; y < fTop - 18; y++) {
    const k = (fTop - 18 - y) / (fTop - 18 - 24)
    const hw = 42 * Math.sqrt(Math.max(0, 1 - k * k))
    const a = Math.round(cx - hw)
    const w = Math.round(hw * 2)
    p.rect(a, y, w, 1, mix(hex('#f4faf8'), hex('#b0c8c4'), Math.min(1, (y - 24) / 110 + (0.4 * (1 - k)) / 2)))
    for (const tt of [-0.8, -0.5, -0.2, 0.15, 0.45, 0.75]) p.set(Math.round(cx + hw * tt), y, frame)
    if ((y - 24) % 9 === 0) p.rect(a, y, w, 1, frame)
    g.rect(a, y, w, 1, rgb(210, 255, 200, 60))
  }
  p.rect(cx - 44, fTop - 20, 88, 3, frame)
  p.rect(cx - 9, 8, 18, 16, frame)
  for (let x = cx - 7; x < cx + 7; x += 4) p.rect(x, 11, 2, 10, glassC)
  p.ellipse(cx, 8, 10, 5, frame)
  p.rect(cx, 0, 1, 4, frame)
  // the entrance porch
  p.rect(cx - 12, H - 30, 24, 29, frame)
  p.poly([cx - 14, H - 30, cx, H - 40, cx + 14, H - 30], frame)
  doorway(p, g, cx - 8, H - 1, 16, 24, hex('#8a9a98'), frame, true)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 140))
}

// ---------------------------------------------------------------- 19. Alcatraz

function alcatraz(p: Pix, g: Pix): void {
  const W = 320
  const H = 300
  const r = rng(1919)
  const rock = hex('#8a7a66')
  // the island: a plateau of scrub and rock, cliffs to the front
  p.poly([10, H - 40, 0, 150, 30, 70, 120, 50, 260, 56, 310, 100, W, 170, 312, H - 40], hueShade(rock, 1.05))
  p.noise(0, 50, W, H - 90, 0.12, 19)
  for (let i = 0; i < 160; i++) {
    const x = r.int(10, W - 10)
    const y = r.int(70, H - 50)
    if (p.get(x, y) >>> 24) p.disc(x, y, r.range(1.5, 3.5), r.pick(LEAF))
  }
  p.poly([10, H - 44, 312, H - 44, W, H - 4, 0, H - 4], rock)
  for (let y = H - 40; y < H - 4; y += 5) {
    p.rect(2, y, W - 4, 1, hueShade(rock, 0.75))
    for (let x = r.int(0, 10); x < W - 4; x += r.int(8, 22)) p.rect(x, y - 4, 1, 4, hueShade(rock, 0.7))
  }
  p.rect(0, H - 4, W, 4, hex('#d8d4cc'))
  for (let x = 0; x < W; x += 6) p.rect(x + (x % 12 ? 0 : 3), H - 3, 3, 1, hex('#ffffff'))
  // the water tower and the lighthouse
  for (const lx of [46, 60]) p.rect(lx, 70, 2, 40, IRON)
  p.line(46, 110, 60, 80, IRON)
  p.line(60, 110, 46, 80, IRON)
  p.rect(38, 52, 30, 20, hex('#c8c2b6'))
  p.rect(38, 52, 8, 20, hex('#e0dace'))
  p.rect(38, 50, 30, 3, hex('#8a8680'))
  // the cellhouse
  const cy0 = 110
  const cy1 = 160
  flatRoof(p, 70, cy0 - 40, 190, 42, hex('#9a968e'), hex('#d8d4c8'), 19)
  for (let x = 82; x < 250; x += 16) p.rect(x, cy0 - 30, 10, 22, hex('#5e6e7a'))
  p.rect(70, cy0, 190, cy1 - cy0, hex('#d8d2c4'))
  p.noise(70, cy0, 190, cy1 - cy0, 0.06, 191)
  for (let x = 76; x < 254; x += 9) {
    p.rect(x, cy0 + 8, 5, 30, hex('#2e3640'))
    for (let y = cy0 + 10; y < cy0 + 38; y += 3) p.rect(x, y, 5, 1, hex('#6a6e74'))
    if (r.chance(0.25)) g.rect(x, cy0 + 8, 5, 30, rgb(255, 230, 170, 120))
  }
  p.rect(70, cy0, 190, 3, hex('#eeeae0'))
  p.rect(70, cy1, 190, 2, SH2)
  const lx = 276
  p.poly([lx - 5, 150, lx - 3, 44, lx + 3, 44, lx + 5, 150], hex('#f2efe8'))
  p.poly([lx, 44, lx + 3, 44, lx + 5, 150, lx, 150], hex('#d4d0c8'))
  p.rect(lx - 6, 30, 12, 14, hex('#3a3e44'))
  p.rect(lx - 5, 33, 10, 8, hex('#e8e0b0'))
  p.ellipse(lx, 30, 7, 3, hex('#2a2a2e'))
  p.rect(lx - 7, 43, 14, 2, IRON)
  g.rect(lx - 5, 33, 10, 8, hex('#fff6c0'))
  g.poly([lx - 5, 34, lx - 70, 14, lx - 70, 60, lx - 5, 40], rgb(255, 246, 200, 50))
  // the dock building and the way in
  p.rect(140, H - 62, 80, 58, hex('#d8d2c4'))
  p.rect(140, H - 62, 80, 3, hex('#eeeae0'))
  p.rect(218, H - 62, 2, 58, hex('#a8a296'))
  for (let x = 146; x < 214; x += 12) if (x < 160 || x > 186) win(p, g, r, x, H - 52, 6, 10, { frame: hex('#8a8680'), lit: 0.3 })
  p.rect(146, H - 36, 68, 9, hex('#2a2a2e'))
  textC(p, 'ALCATRAZ', 180, H - 34, hex('#f2efe8'))
  doorway(p, g, 168, H - 4, 16, 22, hex('#4a4a50'), hex('#8a8680'))
}

// ---------------------------------------------------------------- 20. Chinatown's Dragon Gate

function pagodaRoof(p: Pix, x0: number, x1: number, y0: number, y1: number, green: Color, gold: Color): void {
  const w = x1 - x0
  p.poly([x0 - 4, y1 - 5, x0 + 2, y1, x1 - 2, y1, x1 + 4, y1 - 5, x1 - 6, y0 + 3, x0 + 6, y0 + 3], green)
  for (let x = x0; x < x1; x += 2) p.line(x, y0 + 4, x + Math.round((x - (x0 + w / 2)) * 0.15), y1 - 1, hueShade(green, 0.72))
  p.rect(x0 + 6, y0 + 3, w - 12, 1, hueShade(green, 1.3))
  p.rect(x0 + 2, y1 - 1, w - 4, 2, gold)
  p.rect(x0 + 4, y0, w - 8, 4, hueShade(green, 0.85))
  p.rect(x0 + 4, y0, w - 8, 1, gold)
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x0 + 4 : x1 - 5
    p.rect(ex, y0 - 3, 2, 4, gold)
    p.set(ex + s, y0 - 4, gold)
  }
  p.rect(x0 + 2, y1 + 1, w - 4, 1, SH2)
}

function chinatownGate(p: Pix, g: Pix): void {
  const H = 112
  const stone = hex('#d8d4cc')
  const green = hex('#2e7d5b')
  const gold = hex('#e0b040')
  const red = hex('#b3282d')
  for (const x of [6, 34, 88, 116]) {
    p.rect(x, 50, 7, H - 52, stone)
    p.rect(x, 50, 2, H - 52, hueShade(stone, 1.12))
    p.rect(x + 5, 50, 2, H - 52, hueShade(stone, 0.78))
    p.rect(x - 1, H - 8, 9, 7, hueShade(stone, 0.9))
    p.rect(x - 1, H - 8, 9, 1, hueShade(stone, 1.1))
    p.rect(x + 7, 52, 1, H - 54, SH)
  }
  // beams, painted
  for (const [x0, x1, y] of [
    [6, 41, 56],
    [88, 123, 56],
    [34, 95, 44],
  ] as const) {
    p.rect(x0, y, x1 - x0, 6, red)
    p.rect(x0, y, x1 - x0, 1, hueShade(red, 1.3))
    for (let x = x0 + 2; x < x1 - 2; x += 5) p.rect(x, y + 2, 3, 2, x % 2 ? green : hex('#3a5a9a'))
    p.rect(x0, y + 6, x1 - x0, 1, gold)
  }
  // the name board with gilded characters
  p.rect(50, 30, 28, 14, hex('#1f3a6a'))
  p.stroke(50, 30, 28, 14, gold)
  for (const [gx, gy] of [
    [53, 33],
    [60, 33],
    [67, 33],
    [53, 38],
    [60, 38],
    [67, 38],
  ] as const) {
    p.rect(gx, gy, 5, 1, gold)
    p.rect(gx + 2, gy, 1, 4, gold)
    p.set(gx + 1, gy + 2, gold)
    p.set(gx + 4, gy + 3, gold)
  }
  g.rect(51, 31, 26, 12, rgb(255, 210, 120, 80))
  pagodaRoof(p, 0, 46, 38, 52, green, gold)
  pagodaRoof(p, 82, 128, 38, 52, green, gold)
  pagodaRoof(p, 26, 102, 12, 30, green, gold)
  // dragons facing a pearl on the ridge
  for (const s of [-1, 1]) {
    const dx = 64 + s * 18
    p.rect(dx - 5, 7, 10, 2, gold)
    p.rect(dx - 3 * s, 4, 3, 3, gold)
    p.set(dx - 5 * s, 3, gold)
    p.set(dx + 4 * s, 6, gold)
  }
  p.disc(64, 6, 2.5, hex('#e85a3a'))
  g.disc(64, 6, 2.5, hex('#ff8a5a'))
  // guardian lions
  for (const x of [1, 124]) {
    p.ellipse(x + 1.5, H - 10, 3, 4, hex('#c8c4bc'))
    p.ellipse(x + 1.5, H - 14, 2.5, 2.5, hex('#d8d4cc'))
  }
}

// ---------------------------------------------------------------- 21. Grace Cathedral

function grace(p: Pix, g: Pix): void {
  const H = 300
  const st = hex('#cdc6b6')
  const stL = hueShade(st, 1.14)
  const stD = hueShade(st, 0.78)
  const cx = 104
  const fTop = 150
  // the nave roof seen from above, a flèche at the crossing
  const roof = hex('#6a7a78')
  p.rect(62, 8, 42, fTop - 8, hueShade(roof, 1.12))
  p.rect(104, 8, 42, fTop - 8, hueShade(roof, 0.86))
  for (let y = 10; y < fTop; y += 4) p.rect(62, y, 84, 1, hueShade(roof, 0.75))
  p.rect(103, 8, 2, fTop - 8, hueShade(roof, 1.35))
  p.poly([cx - 4, 50, cx, 14, cx + 4, 50], hex('#8a9a98'))
  p.poly([cx, 14, cx + 4, 50, cx, 50], hex('#5a6a68'))
  // the nave front with its gable, rose window and portal
  p.rect(62, 118, 84, H - 118, st)
  p.poly([60, 128, cx, 96, 148, 128], st)
  p.line(60, 128, cx, 96, stL)
  p.line(148, 128, cx, 96, stD)
  p.rect(cx - 1, 88, 2, 9, stL)
  p.rect(cx - 3, 90, 6, 2, stL)
  const ry = H - 104
  p.disc(cx, ry, 25, stD)
  p.disc(cx, ry, 23, hex('#2a2a4a'))
  const glassCols = ['#d83a3a', '#3a5ad8', '#e8c040', '#3aa86a', '#a84ad8', '#e8783a'].map((s) => hex(s))
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2
    const col = glassCols[i % glassCols.length]!
    for (let k = 4; k < 22; k += 2) {
      const x = Math.round(cx + Math.cos(a0 + 0.2) * k)
      const y = Math.round(ry + Math.sin(a0 + 0.2) * k)
      p.rect(x - 1, y - 1, 2, 2, hueShade(col, 0.7))
      g.rect(x - 1, y - 1, 2, 2, col)
    }
    p.line(cx, ry, Math.round(cx + Math.cos(a0) * 22), Math.round(ry + Math.sin(a0) * 22), stL)
  }
  p.disc(cx, ry, 4, stL)
  for (const rr of [12, 22]) for (let i = 0; i < 64; i++) p.set(Math.round(cx + Math.cos((i / 64) * Math.PI * 2) * rr), Math.round(ry + Math.sin((i / 64) * Math.PI * 2) * rr), stL)
  for (let i = 0; i < 4; i++) {
    pointed(p, 70 + i * 18, H - 72, 10, 22, hex('#2a2a4a'))
    g.rect(71 + i * 18, H - 62, 8, 12, glassCols[(i + 2) % 6]!)
  }
  pointed(p, cx - 22, H - 48, 44, 47, stD)
  pointed(p, cx - 18, H - 44, 36, 43, hex('#3a3430'))
  doorway(p, g, 96, H - 1, 16, 26, hex('#c8a040'), hex('#3a3430'))
  for (let y = H - 24; y < H - 2; y += 5) for (const x of [97, 105]) p.rect(x, y, 6, 4, hex('#e8c860'))
  // the twin towers
  for (const [x0, x1] of [
    [16, 62],
    [146, 192],
  ] as const) {
    p.rect(x0, 34, x1 - x0, H - 34, st)
    p.rect(x0, 34, 5, H - 34, stL)
    p.rect(x1 - 5, 34, 5, H - 34, stD)
    p.rect(x0 + 21, 34, 4, H - 34, hueShade(st, 1.06))
    for (let y = 50; y < 100; y += 1) if ((y - 50) % 4 === 0) p.rect(x0 + 8, y, 10, 1, stD)
    for (const lx of [x0 + 8, x0 + 28]) {
      pointed(p, lx, 46, 10, 52, hex('#3a3a44'))
      for (let y = 62; y < 98; y += 4) p.rect(lx, y, 10, 2, stD)
      g.rect(lx + 1, 52, 8, 10, rgb(255, 220, 160, 130))
    }
    for (const lx of [x0 + 10, x0 + 30]) {
      pointed(p, lx, 140, 6, 30, hex('#2a2a4a'))
      g.rect(lx + 1, 150, 4, 18, glassCols[lx % 6]!)
      pointed(p, lx, 200, 6, 30, hex('#2a2a4a'))
    }
    for (let x = x0; x < x1; x += 6) {
      p.rect(x, 28, 4, 6, stL)
      p.rect(x + 3, 28, 1, 6, stD)
    }
    for (const px of [x0, x1 - 6]) p.poly([px, 28, px + 3, 14, px + 6, 28], stL)
    p.rect(x0, 34, x1 - x0, 2, stD)
  }
  p.rect(14, H - 3, 180, 3, stD)
}

// ---------------------------------------------------------------- 22. Mission Dolores

function missionDolores(p: Pix, g: Pix): void {
  const W = 128
  const H = 190
  const white = hex('#f2ede2')
  const wD = hueShade(white, 0.8)
  const fTop = H - 72
  // the red tile roof running back
  const tile = hex('#b5553a')
  tiles(p, 6, fTop - 112, 43, 112, hueShade(tile, 1.12))
  tiles(p, 49, fTop - 112, 43, 112, hueShade(tile, 0.86))
  p.rect(48, fTop - 112, 2, 112, hueShade(tile, 1.3))
  // the adobe front: columns, the bell niches, the low pediment
  p.rect(6, fTop, 86, H - fTop, white)
  p.noise(6, fTop, 86, H - fTop, 0.05, 22)
  p.poly([4, fTop + 2, 49, fTop - 10, 94, fTop + 2], white)
  p.line(4, fTop + 2, 49, fTop - 10, hex('#ffffff'))
  p.line(94, fTop + 2, 49, fTop - 10, wD)
  p.rect(48, fTop - 18, 2, 8, hex('#8a6a4a'))
  p.rect(45, fTop - 15, 8, 2, hex('#8a6a4a'))
  for (const x of [12, 30, 64, 82]) {
    p.rect(x, fTop + 4, 5, H - fTop - 6, hueShade(white, 1.08))
    p.rect(x + 4, fTop + 4, 1, H - fTop - 6, wD)
    p.rect(x + 5, fTop + 4, 1, H - fTop - 6, SH)
    p.rect(x - 1, fTop + 2, 7, 3, white)
  }
  p.rect(6, fTop + 26, 86, 3, wD)
  p.rect(6, fTop + 26, 86, 1, hex('#ffffff'))
  for (const bx of [20, 44, 68]) {
    arch(p, bx, fTop + 6, 10, 16, hex('#4a3a30'))
    p.ellipse(bx + 5, fTop + 14, 3, 4, hex('#a8783a'))
    p.rect(bx + 2, fTop + 17, 6, 1, hex('#8a6028'))
    g.rect(bx + 1, fTop + 9, 8, 12, rgb(255, 210, 140, 110))
  }
  p.rect(18, fTop + 22, 62, 2, hex('#6a4a30'))
  for (let x = 18; x < 80; x += 3) p.rect(x, fTop + 20, 1, 2, hex('#6a4a30'))
  arch(p, 37, H - 34, 24, 33, wD)
  doorway(p, g, 40, H - 1, 16, 26, hex('#6a4a2e'), wD)
  // the basilica's ornate white tower beside it
  const bx0 = 96
  p.rect(bx0, 40, 30, H - 40, white)
  p.rect(bx0, 40, 3, H - 40, hex('#ffffff'))
  p.rect(bx0 + 27, 40, 3, H - 40, wD)
  for (const [y, h] of [
    [56, 22],
    [96, 20],
    [134, 18],
  ] as const) {
    arch(p, bx0 + 9, y, 12, h, hex('#4a4a54'))
    p.rect(bx0 - 2, y - 6, 34, 3, wD)
    p.rect(bx0 - 2, y - 6, 34, 1, hex('#ffffff'))
    g.rect(bx0 + 10, y + 6, 10, h - 6, rgb(255, 220, 160, 120))
  }
  for (const x of [bx0 + 2, bx0 + 24]) {
    p.rect(x, 26, 4, 14, white)
    p.rect(x + 1, 22, 2, 4, GOLD)
  }
  p.rect(bx0 + 6, 28, 18, 12, white)
  p.ellipse(bx0 + 15, 28, 10, 9, hex('#5a7a9a'))
  p.ellipse(bx0 + 12, 25, 4, 4, hex('#7a9aba'))
  p.rect(bx0 + 14, 8, 2, 12, GOLD)
  p.rect(bx0 + 11, 11, 8, 2, GOLD)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 140))
}

// ---------------------------------------------------------------- 23. Dutch Windmill (four frames of turning sails)

function windmill(p: Pix, g: Pix, frame: number): void {
  const W = 128
  const H = 210
  const r = rng(2323)
  const shingle = hex('#7a6a58')
  // tulip beds
  for (let y = H - 16; y < H - 2; y += 3)
    for (let x = 4; x < W - 4; x += 3) {
      if (x > 34 && x < 94) continue
      p.rect(x, y + 1, 1, 2, LEAF[2]!)
      p.set(x, y, hex(r.pick(['#e83a4a', '#f2c94c', '#f28ab0', '#e8762a', '#f4f2ee'])))
    }
  // the tapering octagonal tower
  const yb = H - 4
  const yt = 70
  for (let y = yt; y < yb; y++) {
    const t = (yb - y) / (yb - yt)
    const hw = 24 - t * 10
    const x0 = Math.round(64 - hw)
    const x1 = Math.round(64 + hw)
    const w = x1 - x0
    const a = x0 + Math.round(w * 0.25)
    const b = x0 + Math.round(w * 0.75)
    const row = (yb - y) % 4 === 0
    p.rect(x0, y, a - x0, 1, hueShade(shingle, row ? 1.05 : 1.2))
    p.rect(a, y, b - a, 1, hueShade(shingle, row ? 0.88 : 1.0))
    p.rect(b, y, x1 - b, 1, hueShade(shingle, row ? 0.66 : 0.78))
  }
  p.rect(40, yb - 4, 48, 5, hex('#8a8680'))
  p.rect(40, yb - 4, 48, 1, hex('#b8b4ac'))
  // the reefing gallery
  p.rect(36, 134, 56, 3, hex('#6a4a30'))
  p.rect(36, 134, 56, 1, hex('#8a6a48'))
  for (let x = 36; x < 92; x += 4) p.rect(x, 128, 1, 6, hex('#4a3a2a'))
  p.rect(36, 128, 56, 1, hex('#4a3a2a'))
  p.rect(36, 137, 56, 2, SH)
  win(p, g, r, 60, 110, 7, 10, { frame: hex('#e8e2d2'), lit: 1 })
  win(p, g, r, 58, 160, 9, 14, { frame: hex('#e8e2d2'), lit: 0 })
  p.rect(58, yb - 22, 12, 18, hex('#5a3a24'))
  p.rect(57, yb - 23, 14, 1, hex('#e8e2d2'))
  // the cap
  p.ellipse(64, 66, 17, 9, hex('#4a3a30'))
  p.ellipse(61, 63, 10, 5, hex('#6a5444'))
  p.rect(47, 66, 34, 6, hex('#3a2c24'))
  // the sails: four lattice arms on stocks, turning an eighth of a quarter turn per frame
  const hx = 64
  const hy = 64
  const base = (frame % 4) * (Math.PI / 8) + Math.PI / 4
  const cloth = hex('#e8e0cc')
  const wood = hex('#5a4030')
  for (let i = 0; i < 4; i++) {
    const a = base + (i * Math.PI) / 2
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const nx = -dy
    const ny = dx
    const at = (k: number, s: number): [number, number] => [hx + dx * k + nx * s, hy + dy * k + ny * s]
    p.poly([...at(12, 1), ...at(58, 1), ...at(58, 11), ...at(12, 11)], withA(cloth, 220))
    for (let k = 12; k <= 58; k += 5) {
      const [ax, ay] = at(k, 1)
      const [bx, by] = at(k, 11)
      p.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), hex('#a8957a'))
    }
    for (const s of [6, 11]) {
      const [ax, ay] = at(12, s)
      const [bx, by] = at(58, s)
      p.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), hex('#a8957a'))
    }
    const [ex, ey] = at(60, 0)
    p.line(hx, hy, Math.round(ex), Math.round(ey), wood)
    p.line(hx + 1, hy, Math.round(ex) + 1, Math.round(ey), wood)
  }
  p.disc(hx, hy, 3, hex('#3a2c24'))
  p.set(hx - 1, hy - 1, hex('#8a6a48'))
}

const withA = (c: Color, a: number): Color => ((c & 0xffffff) | ((a & 255) << 24)) >>> 0

// ---------------------------------------------------------------- 24. Fort Point

function fortPoint(p: Pix, g: Pix): void {
  const W = 192
  const H = 212
  const r = rng(2424)
  const brick = hex('#9a5a44')
  const granite = hex('#b8b2a6')
  const fTop = H - 100
  // the barbette tier on top: grass, gun platforms, a small lighthouse
  flatRoof(p, 0, 0, W, fTop, hex('#7a8a5a'), granite, 24)
  for (const x of [30, 80, 130]) {
    p.ellipse(x, 40, 14, 8, hex('#a8a296'))
    p.ellipse(x, 40, 11, 6, hex('#7a8a5a'))
    p.rect(x - 1, 30, 2, 10, IRON)
  }
  p.rect(20, 70, 150, 12, hex('#a8a296'))
  for (let x = 20; x < 170; x += 8) p.rect(x, 70, 4, 3, hueShade(granite, 1.1))
  p.rect(160, 10, 10, 34, hex('#3a3e44'))
  p.rect(160, 10, 3, 34, hex('#5a5e64'))
  p.rect(158, 2, 14, 9, hex('#2a2a2e'))
  p.rect(160, 4, 10, 5, hex('#e8e0b0'))
  g.rect(160, 4, 10, 5, hex('#fff6c0'))
  // three tiers of arched casemates in brick, granite trim
  bricks(p, r, 0, fTop, W, H - fTop, brick)
  for (let k = 0; k < 3; k++) {
    const y = fTop + 8 + k * 28
    for (let x = 6; x < W - 10; x += 16) {
      if (k === 2 && x > 92 && x < 126) continue
      arch(p, x - 1, y - 1, 12, 21, granite)
      arch(p, x + 1, y + 1, 8, 19, hex('#2a2224'))
      if (r.chance(0.3)) g.rect(x + 2, y + 8, 6, 10, rgb(255, 214, 140, 130))
    }
    p.rect(0, y + 22, W, 2, granite)
  }
  p.rect(0, fTop, W, 4, granite)
  p.rect(0, fTop, W, 1, hueShade(granite, 1.2))
  p.rect(0, H - 8, W, 8, granite)
  p.rect(0, H - 8, W, 1, hueShade(granite, 1.15))
  arch(p, 98, H - 38, 28, 37, granite)
  arch(p, 101, H - 35, 22, 34, hex('#2a2224'))
  doorway(p, g, 104, H - 1, 16, 24, hex('#6a4a2e'), hex('#2a2224'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 25. Cliff House

function cliffHouse(p: Pix, g: Pix): void {
  const W = 160
  const H = 150
  const r = rng(2525)
  const white = hex('#f0ede6')
  const fTop = H - 64
  flatRoof(p, 0, 6, W, fTop - 6, hex('#a8a49c'), white, 25)
  hvac(p, 20, 20)
  hvac(p, 120, 30)
  for (const [x, y] of [
    [60, 30],
    [74, 26],
  ] as const) {
    p.ellipse(x, y, 3, 2, hex('#f4f2ee'))
    p.rect(x - 4, y - 1, 3, 1, hex('#c8ccd0'))
    p.set(x + 3, y - 1, hex('#e8a030'))
  }
  // the big sign on the roof's front edge
  p.rect(30, fTop - 22, 3, 22, IRON)
  p.rect(126, fTop - 22, 3, 22, IRON)
  p.rect(28, fTop - 26, 104, 18, hex('#1f2a3a'))
  p.rect(28, fTop - 26, 104, 1, hex('#3a4a5a'))
  textC(p, 'CLIFF HOUSE', 80, fTop - 21, hex('#f4f0e4'), 2)
  textC(g, 'CLIFF HOUSE', 80, fTop - 21, hex('#fff2c8'), 2)
  // the white front, big windows to the sea
  p.rect(0, fTop, W, H - fTop, white)
  p.noise(0, fTop, W, H - fTop, 0.03, 25)
  for (let x = 6; x < W - 10; x += 22) {
    win(p, g, r, x, fTop + 8, 16, 18, { frame: hex('#3a3e44'), lit: 0.7 })
    if (x < 60 || x > 90) win(p, g, r, x, H - 30, 16, 22, { frame: hex('#3a3e44'), lit: 0.7 })
  }
  for (let x = 2; x < W; x += 22) {
    p.rect(x, fTop, 3, H - fTop, hueShade(white, 1.05))
    p.rect(x + 2, fTop, 1, H - fTop, hueShade(white, 0.82))
  }
  p.rect(0, fTop, W, 4, hueShade(white, 1.06))
  p.rect(0, fTop + 4, W, 1, SH)
  p.rect(0, fTop + 31, W, 2, hueShade(white, 0.85))
  doorway(p, g, 72, H - 1, 16, 24, hex('#3a3e44'), hex('#3a3e44'), true)
  for (const x of [0, W - 10]) {
    p.ellipse(x + 5, H - 3, 7, 4, hex('#6a6460'))
    p.ellipse(x + 3, H - 5, 4, 2, hex('#8a847e'))
  }
}

// ---------------------------------------------------------------- 26. SFMOMA

function sfmoma(p: Pix, g: Pix): void {
  const W = 192
  const H = 320
  const r = rng(2626)
  const cx = 104
  // the rippling white expansion behind
  for (let y = 8; y < 230; y++) {
    for (let x = 24; x < 180; x++) {
      const t = (x - 24) / 156
      const ripple = Math.sin(x * 0.09 + y * 0.02) * 1.6
      const band = (y + ripple) % 5 < 1.2
      p.data[y * W + x] = hueShade(hex('#eeece6'), (band ? 0.88 : 1.06) - t * 0.16)
    }
  }
  p.rect(24, 8, 156, 2, hex('#ffffff'))
  for (let i = 0; i < 14; i++) {
    const y = 20 + i * 14
    const x = 40 + ((i * 37) % 100)
    p.rect(x, y, 22, 2, GLASS)
    if (r.chance(0.6)) g.rect(x, y, 22, 2, WARM2)
  }
  // Botta's stepped brick: three tiers, each with its roof seen from above
  const red = hex('#a04838')
  const tier = (x0: number, x1: number, y0: number, y1: number, roofH: number) => {
    p.rect(x0, y0 - roofH, x1 - x0, roofH, hueShade(red, 1.08))
    p.rect(x0, y0 - roofH, x1 - x0, 1, hueShade(red, 1.25))
    p.rect(x0, y0, x1 - x0, y1 - y0, red)
    for (let y = y0 + 3; y < y1; y += 6) p.rect(x0, y, x1 - x0, 2, hueShade(red, 0.82))
    for (let y = y0 + 9; y < y1; y += 18) p.rect(x0, y, x1 - x0, 2, hex('#2a2628'))
    p.rect(x0, y0, 2, y1 - y0, hueShade(red, 1.15))
    p.rect(x1 - 2, y0, 2, y1 - y0, hueShade(red, 0.7))
  }
  tier(54, 154, H - 150, H - 112, 20)
  tier(34, 174, H - 112, H - 70, 16)
  tier(16, 192, H - 70, H, 14)
  // the striped oculus
  const top = H - 176
  const bot = H - 96
  for (let y = top; y < bot; y++) {
    const band = Math.floor((y - top) / 4) % 2 === 0
    const base = band ? hex('#f0ede6') : hex('#3a3a3e')
    for (let i = 0; i < 6; i++) {
      const a = Math.round(cx - 22 + (44 * i) / 6)
      const b = Math.round(cx - 22 + (44 * (i + 1)) / 6)
      p.rect(a, y, b - a, 1, hueShade(base, 1.22 - i * 0.1))
    }
  }
  p.poly([cx - 22, top + 6, cx + 22, top - 6, cx + 22, top + 2, cx - 22, top + 14], hex('#f0ede6'))
  p.poly([cx - 20, top + 6, cx + 20, top - 5, cx + 20, top + 1, cx - 20, top + 12], GLASS)
  p.line(cx - 20, top + 7, cx + 20, top - 4, GLASS_SKY)
  g.poly([cx - 20, top + 6, cx + 20, top - 5, cx + 20, top + 1, cx - 20, top + 12], WARM2)
  // entrance
  p.rect(70, H - 30, 68, 30, hex('#2a2628'))
  for (let x = 72; x < 136; x += 8) {
    p.rect(x, H - 26, 6, 25, hex('#5a7086'))
    g.rect(x, H - 26, 6, 25, rgb(255, 236, 200, 170))
  }
  doorway(p, g, 104, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  textC(p, 'SFMOMA', cx, H - 40, hex('#f0ede6'))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 27. Ghirardolce Square

function ghirardolce(p: Pix, g: Pix): void {
  const W = 256
  const H = 240
  const r = rng(2727)
  const brick = hex('#9c4a3a')
  const fTop = H - 68
  flatRoof(p, 60, 28, W - 60, fTop - 28, hex('#7e786e'), hex('#c8b8a0'), 27)
  // the big lit letters on their steel frame
  const sx = 70
  const sy = 64
  for (let x = sx + 6; x < W - 10; x += 24) {
    p.rect(x, sy + 16, 2, 30, IRON)
    p.line(x, sy + 46, x + 12, sy + 16, IRON)
  }
  p.rect(sx, sy + 15, W - sx - 6, 2, IRON)
  const letters = 'GHIRARDOLCE'
  const lw = textWidth(letters, 3)
  const lx = Math.round(sx + (W - sx - 6 - lw) / 2)
  p.text(letters, lx + 1, sy + 1, hex('#3a3632'), 3)
  p.text(letters, lx, sy, hex('#f4f0e4'), 3)
  g.text(letters, lx, sy, hex('#fff8e0'), 3)
  // the factory: brick, arched windows
  bricks(p, r, 56, fTop, W - 56, H - fTop, brick)
  for (let k = 0; k < 3; k++) {
    const y = fTop + 6 + k * 21
    for (let x = 64; x < W - 10; x += 16) {
      if (k === 2 && x > 124 && x < 156) continue
      p.ellipse(x + 5, y + 3, 7, 3, hueShade(brick, 1.2))
      win(p, g, r, x, y, 10, 14, { arch: true, frame: hex('#e8e0cc'), lit: 0.5 })
    }
  }
  p.rect(56, fTop, W - 56, 4, hex('#c8b8a0'))
  p.rect(56, fTop + 4, W - 56, 1, SH)
  doorway(p, g, 136, H - 1, 16, 24, hex('#5a3a24'), hex('#e8e0cc'))
  p.rect(124, H - 34, 40, 5, hex('#6a2a2a'))
  p.text('CHOCOLATE', 126, H - 34, hex('#f4e0c0'))
  // the clock tower
  const tx = 12
  bricks(p, r, tx, 38, 46, H - 38, hueShade(brick, 1.04))
  p.rect(tx, 38, 3, H - 38, hueShade(brick, 1.25))
  p.rect(tx + 43, 38, 3, H - 38, hueShade(brick, 0.75))
  for (let y = 90; y < H - 20; y += 26) win(p, g, r, tx + 18, y, 10, 14, { arch: true, frame: hex('#e8e0cc'), lit: 0.4 })
  p.disc(tx + 23, 58, 11, hex('#e8e0cc'))
  p.disc(tx + 23, 58, 9, hex('#f8f4ea'))
  p.line(tx + 23, 58, tx + 23, 51, IRON)
  p.line(tx + 23, 58, tx + 28, 60, IRON)
  g.disc(tx + 23, 58, 9, hex('#fff4c8'))
  p.rect(tx - 3, 34, 52, 5, hex('#c8b8a0'))
  p.poly([tx - 3, 34, tx + 23, 4, tx + 49, 34], hex('#5a6a6a'))
  p.poly([tx + 23, 4, tx + 49, 34, tx + 23, 34], hex('#44524f'))
  p.rect(tx + 22, 0, 2, 6, GOLD)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 28. Pier 39 gate

function pier39(p: Pix, g: Pix, f: number): void {
  const H = 140
  const r = rng(2828)
  const wood = hex('#8a7a64')
  const fTop = H - 60
  // the shingled gable roof, ridge toward the street
  for (let y = fTop - 48; y < fTop; y++) {
    p.rect(40, y, 40, 1, hueShade(hex('#6a5a4a'), 1.15))
    p.rect(80, y, 40, 1, hueShade(hex('#6a5a4a'), 0.85))
  }
  for (let y = fTop - 46; y < fTop; y += 3) p.rect(40, y, 80, 1, hex('#4a3e34'))
  // the gatehouse: weathered boards, the open passage
  p.rect(40, fTop, 80, H - fTop, wood)
  for (let x = 41; x < 120; x += 4) p.rect(x, fTop, 1, H - fTop, hueShade(wood, 0.82))
  p.noise(40, fTop, 80, H - fTop, 0.1, 28)
  p.poly([38, fTop + 2, 80, fTop - 24, 122, fTop + 2], wood)
  p.line(38, fTop + 2, 80, fTop - 24, hueShade(wood, 1.25))
  p.line(122, fTop + 2, 80, fTop - 24, hueShade(wood, 0.7))
  for (const x of [46, 102]) win(p, g, r, x, fTop + 4, 12, 12, { frame: hex('#e8e2d2'), lit: 0.7 })
  p.rect(64, fTop + 22, 32, H - fTop - 22, hex('#3a3028'))
  doorway(p, g, 72, H - 1, 16, 24, hex('#5a4a3a'), hex('#3a3028'), true)
  p.rect(52, fTop + 2, 56, 18, hex('#1f4a7a'))
  p.stroke(52, fTop + 2, 56, 18, hex('#f4f0e4'))
  textC(p, 'PIER 39', 80, fTop + 6, hex('#ffffff'), 2)
  textC(g, 'PIER 39', 80, fTop + 6, hex('#e8f4ff'), 2)
  // a pole of flags and a sea lion on a rock
  p.rect(14, 10, 3, H - 12, hex('#6a5a48'))
  for (let i = 0; i < 4; i++) {
    const y = 14 + i * 16
    const wave = (f + i) % 2
    p.poly([17, y, 34, y + 3 + wave, 17, y + 8], hex(['#e83a3a', '#f2c94c', '#3a7ad8', '#3aa86a'][i]!))
  }
  p.ellipse(108, H - 5, 14, 5, hex('#6a6460'))
  p.ellipse(108, H - 12, 7, 4, hex('#5a4030'))
  p.ellipse(112, H - 17, 3, 3, hex('#6a4a36'))
  p.set(113, H - 18, IRON)
  p.rect(100, H - 10, 3, 2, hex('#4a3020'))
}

// ---------------------------------------------------------------- 29. Bay Bridge tower

function bayBridge(p: Pix, g: Pix): void {
  const H = 360
  const steel = hex('#9aa4ac')
  const L = hueShade(steel, 1.18)
  const D = hueShade(steel, 0.72)
  for (let y = 36; y < H - 10; y += 54) {
    const y1 = Math.min(H - 10, y + 54)
    p.line(26, y, 70, y1, D)
    p.line(27, y, 71, y1, steel)
    p.line(70, y, 26, y1, D)
    p.line(69, y, 25, y1, steel)
    p.rect(26, y - 2, 44, 4, steel)
    p.rect(26, y - 2, 44, 1, L)
  }
  for (const x0 of [8, 70]) {
    p.rect(x0, 14, 18, H - 14, steel)
    p.rect(x0, 14, 3, H - 14, L)
    p.rect(x0 + 14, 14, 4, H - 14, D)
    p.rect(x0 + 8, 14, 1, H - 14, D)
    for (let y = 24; y < H; y += 10) p.rect(x0 + 3, y, 11, 1, D)
    p.rect(x0 - 2, 8, 22, 8, steel)
    p.rect(x0 - 2, 8, 22, 2, L)
    p.ellipse(x0 + 9, 8, 9, 4, L)
    g.rect(x0 + 8, 2, 2, 2, BEACON)
    for (let y = 40; y < H - 20; y += 40) g.set(x0 + 9, y, hex('#e8f0ff'))
  }
  p.rect(26, 14, 44, 16, steel)
  p.rect(26, 14, 44, 2, L)
  for (let x = 30; x < 66; x += 8) p.rect(x, 19, 5, 9, D)
  p.rect(6, H - 2, 22, 2, SH2)
  p.rect(68, H - 2, 22, 2, SH2)
}

// ---------------------------------------------------------------- 30. Hospital

function hospital(p: Pix, g: Pix): void {
  const W = 320
  const H = 304
  const r = rng(3030)
  const white = hex('#eceae4')
  const fTop = H - 128
  flatRoof(p, 0, 0, W, fTop, hex('#c8c6c0'), white, 30)
  p.disc(80, 80, 34, hex('#5a5e64'))
  p.disc(80, 80, 31, hex('#3a3e44'))
  p.disc(80, 80, 28, hex('#f2c94c'))
  p.disc(80, 80, 27, hex('#3a3e44'))
  p.rect(70, 66, 4, 28, hex('#f4f2ee'))
  p.rect(86, 66, 4, 28, hex('#f4f2ee'))
  p.rect(70, 78, 20, 4, hex('#f4f2ee'))
  for (let i = 0; i < 8; i++) g.disc(80 + Math.cos((i / 8) * Math.PI * 2) * 30, 80 + Math.sin((i / 8) * Math.PI * 2) * 30, 1.2, hex('#ffe08a'))
  p.rect(170, 30, 70, 40, hex('#d8d6d0'))
  p.rect(170, 30, 70, 2, hex('#f4f2ee'))
  p.rect(170, 66, 70, 4, hex('#a8a6a0'))
  for (let x = 174; x < 236; x += 4) p.rect(x, 36, 2, 28, hex('#b8b6b0'))
  p.rect(150, 100, 140, 56, hex('#6a9a4e'))
  p.noise(150, 100, 140, 56, 0.12, 3)
  for (let i = 0; i < 6; i++) tree(p, r, 160 + i * 24, 120 + (i % 2) * 16, 8)
  hvac(p, 20, 140)
  hvac(p, 40, 140)
  // the white front: glass bands, fins, an atrium
  p.rect(0, fTop, W, H - fTop, white)
  for (let k = 0; k < 5; k++) {
    const y = fTop + 22 + k * 20
    p.rect(4, y, W - 8, 11, hex('#5a8a96'))
    p.rect(4, y, W - 8, 3, hex('#8ab0bc'))
    for (let x = 4; x < W - 8; x += 8) if (r.chance(0.5)) g.rect(x, y, 7, 11, r.chance(0.8) ? COOL : WARM)
  }
  for (let x = 0; x < W; x += 16) {
    p.rect(x, fTop + 18, 3, H - fTop - 46, hex('#f8f6f2'))
    p.rect(x + 3, fTop + 18, 1, H - fTop - 46, SH)
  }
  p.rect(136, fTop + 18, 72, H - fTop - 18, hex('#3a5a6a'))
  for (let x = 138; x < 206; x += 10) {
    p.rect(x, fTop + 20, 8, H - fTop - 22, hex('#6a9aaa'))
    p.rect(x, fTop + 20, 8, 10, hex('#9ac0cc'))
    g.rect(x, fTop + 30, 8, H - fTop - 32, rgb(255, 244, 220, 150))
  }
  p.rect(0, fTop, W, 16, hex('#f6f4f0'))
  p.rect(0, fTop + 15, W, 1, SH)
  textC(p, 'MISSION BAY HOSPITAL', 160, fTop + 3, hex('#2a5a8a'), 2)
  textC(g, 'MISSION BAY HOSPITAL', 160, fTop + 3, hex('#cfe6ff'), 2)
  p.rect(150, H - 32, 52, 4, hex('#f6f4f0'))
  p.rect(150, H - 28, 52, 1, SH2)
  doorway(p, g, 168, H - 1, 16, 24, hex('#c8ccd2'), hex('#c8ccd2'), true)
  // the emergency entrance
  p.rect(14, H - 28, 64, 27, hex('#3a3e44'))
  p.rect(10, H - 34, 72, 6, hex('#b8303a'))
  textC(p, 'EMERGENCY', 46, H - 33, hex('#ffffff'))
  textC(g, 'EMERGENCY', 46, H - 33, hex('#ff8a8a'))
  g.rect(14, H - 26, 64, 24, rgb(255, 250, 240, 120))
  p.rect(260, H - 50, 20, 20, hex('#2a5ab8'))
  p.text('H', 266, H - 46, hex('#ffffff'), 2)
  g.rect(260, H - 50, 20, 20, hex('#3a7aff'))
  g.text('H', 266, H - 46, hex('#ffffff'), 2)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

// ---------------------------------------------------------------- 31. Stanfurd Tower

function stanfurd(p: Pix, g: Pix): void {
  const W = 128
  const H = 300
  const r = rng(3131)
  const sand = hex('#d8b888')
  const sandL = hueShade(sand, 1.14)
  const sandD = hueShade(sand, 0.78)
  const tile = hex('#b5553a')
  // the low arcaded wing with a red tile roof
  tiles(p, 0, H - 152, 54, 112, tile)
  p.rect(0, H - 152, 54, 2, hueShade(tile, 1.3))
  p.rect(0, H - 40, 54, 40, sand)
  p.noise(0, H - 40, 54, 40, 0.05, 31)
  for (let x = 2; x < 50; x += 12) {
    arch(p, x, H - 30, 10, 29, hueShade(sand, 0.5))
    g.rect(x + 1, H - 22, 8, 21, rgb(255, 214, 150, 100))
  }
  p.rect(0, H - 40, 54, 3, sandL)
  p.rect(0, H - 37, 54, 1, SH)
  // the tower
  const x0 = 54
  const x1 = 106
  const top = 96
  p.rect(x0, top, x1 - x0, H - top, sand)
  p.rect(x0, top, 4, H - top, sandL)
  p.rect(x1 - 5, top, 5, H - top, sandD)
  for (const x of [x0 + 12, x0 + 30]) {
    p.rect(x, top + 50, 8, H - top - 90, hueShade(sand, 0.88))
    for (let y = top + 56; y < H - 46; y += 18) win(p, g, r, x + 2, y, 4, 10, { lit: 0.4 })
  }
  p.noise(x0, top, x1 - x0, H - top, 0.04, 131)
  // the belfry, its tile dome and lantern
  p.rect(x0 - 3, top, x1 - x0 + 6, 5, sandL)
  p.rect(x0 - 3, top + 5, x1 - x0 + 6, 1, SH)
  for (let x = x0 + 4; x < x1 - 6; x += 11) {
    arch(p, x, top + 12, 7, 26, hex('#4a3a30'))
    g.rect(x + 1, top + 18, 5, 20, WARM2)
  }
  p.rect(x0 - 4, top + 40, x1 - x0 + 8, 4, sandL)
  for (let x = x0 - 4; x < x1 + 4; x += 3) p.rect(x, top + 44, 2, 4, sand)
  const cx = (x0 + x1) / 2
  for (let y = 44; y < top; y++) {
    const k = (top - y) / (top - 44)
    const hw = 30 * Math.sqrt(Math.max(0, 1 - k * k * k))
    p.rect(Math.round(cx - hw), y, Math.round(hw), 1, hueShade(tile, 1.15))
    p.rect(Math.round(cx), y, Math.round(hw), 1, hueShade(tile, 0.85))
    if ((top - y) % 4 === 0) p.rect(Math.round(cx - hw), y, Math.round(hw * 2), 1, hueShade(tile, 0.7))
  }
  p.rect(cx - 6, 28, 12, 18, sand)
  p.rect(cx - 6, 28, 3, 18, sandL)
  for (let x = cx - 4; x < cx + 5; x += 4) arch(p, x, 31, 2, 10, hex('#4a3a30'))
  p.ellipse(cx, 28, 8, 5, tile)
  p.rect(cx - 1, 10, 2, 16, GOLD)
  p.disc(cx, 10, 2, GOLD)
  arch(p, 68, H - 36, 24, 35, sandD)
  doorway(p, g, 72, H - 1, 16, 26, hex('#5a3a24'), sandD)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 180))
}

export const LANDMARKS: Landmark[] = [
  lm('sellforce_tower', 'Sellforce Tower', [6, 6], [192, 700], 3, sellforce),
  lm('transamerica_pyramid', 'Transamerica Pyramid', [5, 5], [160, 640], 2, transamerica),
  lm('ferry_building', 'Ferry Building', [10, 4], [320, 300], 5, ferry),
  lm('city_hall', 'City Hall', [10, 6], [320, 360], 5, cityHall),
  lm('golden_gate_tower', 'Golden Gate Bridge tower', [3, 2], [96, 400], null, goldenGate),
  lm('coit_tower', 'Coit Tower', [3, 3], [96, 260], 1, coit),
  lm('ballpark', 'Bay Ballpark', [14, 10], [448, 420], 7, ballpark),
  lm('sutro_tower', 'Sutro Tower', [4, 4], [128, 480], null, sutro),
  lm('palace_fine_arts', 'Palace of Fine Arts', [8, 6], [256, 270], null, palace),
  lm('transit_center', 'Sellforce Transit Center', [12, 5], [384, 230], 6, transit),
  lm('moscone_center', 'Moscone Center', [14, 6], [448, 240], 7, moscone),
  lm('arena', 'Chaise Center', [12, 9], [384, 352], 6, arena),
  lm('hall_of_justice', 'Hall of Justice', [10, 5], [320, 296], 5, hallOfJustice),
  lm('why_combinator', 'Why Combinator', [8, 5], [256, 200], 4, whyCombinator),
  lm('caltrain_station', 'Caltrain station, 4th & King', [8, 4], [256, 164], 4, caltrain),
  lm('de_young', 'de Young Museum', [7, 6], [224, 330], 3, deYoung),
  lm('conservatory', 'Conservatory of Flowers', [8, 4], [256, 190], 4, conservatory),
  lm('alcatraz', 'Alcatraz', [10, 6], [320, 300], 5, alcatraz),
  lm('chinatown_gate', 'Dragon Gate', [4, 1], [128, 112], null, chinatownGate, { solid: false }),
  lm('grace_cathedral', 'Grace Cathedral', [6, 5], [192, 300], 3, grace),
  lm('mission_dolores', 'Mission Dolores', [4, 4], [128, 190], 1, missionDolores),
  lm('dutch_windmill', 'Dutch Windmill', [3, 3], [128, 210], null, windmill, { frames: 4 }),
  lm('fort_point', 'Fort Point', [6, 4], [192, 212], 3, fortPoint),
  lm('cliff_house', 'Cliff House', [5, 3], [160, 150], 2, cliffHouse),
  lm('sfmoma', 'SFMOMA', [6, 6], [192, 320], 3, sfmoma),
  lm('ghirardolce', 'Ghirardolce Square', [8, 5], [256, 240], 4, ghirardolce),
  lm('pier39_gate', 'Pier 39', [4, 2], [128, 140], 2, pier39, { frames: 2 }),
  lm('bay_bridge_tower', 'Bay Bridge tower', [3, 2], [96, 360], null, bayBridge),
  lm('hospital', 'Mission Bay Hospital', [10, 6], [320, 304], 5, hospital),
  lm('stanfurd_tower', 'Stanfurd Tower', [4, 4], [128, 300], 2, stanfurd),
]
export const landmark = (id: string) => LANDMARKS.find((l) => l.id === id)
