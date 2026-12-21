// Building exteriors: the generic city (Victorians, Sunset row houses, SoMa lofts, FiDi towers...)
// and the sample sheet the artboard shows. Conventions are in ./ART.md.
//
// A building is painted in one pass from its look: the roof seen from above fills the top of the
// sprite, the south facade the bottom `facadeHeight` pixels. Every random choice comes from the
// look's seed, so a look always paints the same. Painting also records what glows at night (lit
// windows, signs, lamps) as a list of small paint calls, which paintBuildingGlow replays.
import { B, type Color, G, Pix, R, hex, hueShade, mix, rgb, shade, textWidth } from '../../../engine/art/pix'
import { type Rng, rng } from '../../../engine/math'
import { TILE } from '../../../engine/types'
import { LANDMARKS } from './landmarks'

export type BuildingStyle =
  | 'victorian'
  | 'edwardian'
  | 'sunset'
  | 'marina'
  | 'apartment'
  | 'storefront'
  | 'warehouse'
  | 'industrial'
  | 'glass'
  | 'tower'
  | 'stone'
  | 'chinatown'
  | 'modern_house'
  | 'mansion'
  | 'garage'
  /** A low wood-and-glass venture office among oaks (Sand Hill Road). */
  | 'vc_office'

export interface BuildingLook {
  style: BuildingStyle
  /** Footprint in tiles. */
  w: number
  d: number
  /** Storeys (sets the facade's height). */
  floors: number
  /** Main wall colour. */
  color: string
  trim?: string
  roof?: string
  /** The door's column within the footprint, 0..w-1. */
  door: number
  /** Shop sign text (3x5 font), shown on storefronts and above doors. */
  sign?: string
  awning?: string
  /** Ground floor shop windows. */
  shop?: boolean
  mural?: boolean
  garage?: boolean
  seed: number
}

/** Facade height in pixels: a 28 px ground floor and 20 px per storey above, capped at 31 storeys so towers stay drawable. */
export const facadeHeight = (look: BuildingLook) => 28 + (Math.min(Math.max(look.floors, 1), 31) - 1) * 20

/** Sprite size: footprint wide; the roof (seen from above) is the footprint's depth less half a tile, the facade stands below it. */
export function buildingSize(look: BuildingLook): readonly [number, number] {
  return [look.w * TILE, look.d * TILE - TILE / 2 + facadeHeight(look)]
}

export function paintBuilding(p: Pix, look: BuildingLook): void {
  draw(p, look)
}

/** Lit windows and signs only, on clear pixels, the same size as paintBuilding's sprite. */
export function paintBuildingGlow(p: Pix, look: BuildingLook): void {
  for (const op of draw(new Pix(p.w, p.h), look)) op(p)
}

// ---------------------------------------------------------------- shared palette and context

type Glow = (g: Pix) => void

const SHADOW = rgb(0, 0, 0, 56)
const SHADOW_D = rgb(0, 0, 0, 96)
const GLASS = hex('#34445a')
const GLASS_TOP = hex('#27324a')
const GLASS_SKY = hex('#4c6584')
const GLINT = hex('#9fb9d2')
const LIT = ['#ffd77e', '#ffe29a', '#ffca66', '#ffdc8c', '#fff0b8'].map((s) => hex(s))
const LIT_TV = hex('#a8c8ff')
const LIT_DIM = hex('#d79a48')
const OFFICE_LIT = ['#e8f0ff', '#fff4d6', '#dfeaf8'].map((s) => hex(s))
const STONE_STEP = hex('#a9a397')
const IRON = hex('#26262c')
const GOLD = hex('#e3b448')
const BRICK_REDS = ['#9c4a3a', '#a5583f', '#8a4636', '#b0643f', '#7d3f35', '#94503c'] as const
const DOOR_COLORS = ['#7a2430', '#2f4f5f', '#1f2a36', '#6b4a2e', '#3f5f3a', '#b8872a', '#a23a2a', '#3d3a6b'] as const
const ACCENTS = ['#7a3b5a', '#2f5d62', '#b5473a', '#d8a93b', '#3e4f7a', '#5b7a3a', '#8a4a8a', '#2a6a8a'] as const
const CURTAINS = ['#e8dcc0', '#c0504a', '#8fa8c8', '#e6c96a', '#f2f0ea', '#7a9a6a', '#b08ac0'] as const
const LEAF = [hex('#3e6b3a'), hex('#4f8a46'), hex('#6aa556'), hex('#2e5230')]

/** Flat roofs: tar, gravel, white membrane, weathered grey. */
const FLAT = ['#5b585c', '#7e786e', '#b4b0a8', '#66625e', '#8a857c'] as const

/** Default trim, and the roofs a look without one picks from. */
const DEFAULTS: Record<BuildingStyle, readonly [trim: string, roofs: readonly string[]]> = {
  victorian: ['#f3ecdc', ['#4b4656', '#5a4a48', '#3e4a52', '#58565c', '#6a4e44']],
  edwardian: ['#efe8d8', FLAT],
  sunset: ['#f4efe6', FLAT],
  marina: ['#f2ead8', ['#b5553a', '#a8482f', '#c0643e']],
  apartment: ['#e8e0cc', FLAT],
  storefront: ['#ece4d2', FLAT],
  warehouse: ['#d9cfbb', FLAT],
  industrial: ['#d0d4d8', ['#8a8f95', '#9a8a78', '#7a8a8a']],
  glass: ['#c8d0d8', ['#8a8e94', '#a8aaae']],
  tower: ['#c9c3b6', ['#6e6c6a', '#7a7e84', '#5e6a72']],
  stone: ['#f0e8d6', FLAT],
  chinatown: ['#e0b040', FLAT],
  modern_house: ['#2a2a2e', ['#9a968c', '#b4b0a8']],
  mansion: ['#f6f2e8', ['#4e5866', '#5a5e66', '#4a4e56']],
  garage: ['#d6d2c8', ['#8d8b86']],
  vc_office: ['#8a5a36', ['#b0aa9c']],
}

interface Ctx {
  p: Pix
  look: BuildingLook
  r: Rng
  W: number
  H: number
  F: number
  /** y of the facade's top edge; the roof seen from above fills 0..T. */
  T: number
  cols: number
  floors: number
  wall: Color
  wallL: Color
  wallD: Color
  edge: Color
  trim: Color
  trimL: Color
  trimD: Color
  roof: Color
  roofL: Color
  roofD: Color
  accent: Color
  /** Chance a window is lit at night. */
  lit: number
  glow: Glow[]
}

function draw(p: Pix, look: BuildingLook): Glow[] {
  const [W, H] = buildingSize(look)
  const F = facadeHeight(look)
  const d = DEFAULTS[look.style] ?? DEFAULTS.victorian
  const r = rng(look.seed)
  const wall = hex(look.color)
  const trim = hex(look.trim ?? d[0])
  const roof = hex(look.roof ?? d[1][look.seed % d[1].length]!)
  const c: Ctx = {
    p,
    look,
    r,
    W,
    H,
    F,
    T: H - F,
    cols: Math.max(1, look.w),
    floors: Math.min(Math.max(look.floors, 1), 31),
    wall,
    wallL: hueShade(wall, 1.12),
    wallD: hueShade(wall, 0.8),
    edge: hueShade(wall, 0.6),
    trim,
    trimL: hueShade(trim, 1.15),
    trimD: hueShade(trim, 0.72),
    roof,
    roofL: hueShade(roof, 1.18),
    roofD: hueShade(roof, 0.76),
    accent: hex(r.pick(ACCENTS)),
    lit: 0.32 + r() * 0.16,
    glow: [],
  }
  ;(PAINTERS[look.style] ?? victorian)(c)
  return c.glow
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** Top y of storey k (0 is the 28 px ground floor). */
const storeyTop = (c: Ctx, k: number) => (k === 0 ? c.H - 28 : c.H - 28 - 20 * k)
const doorX = (c: Ctx) => c.look.door * TILE

/** Clears a rectangle to transparent (Pix.rect blends, so it cannot). */
function clr(p: Pix, x: number, y: number, w: number, h: number): void {
  const x0 = Math.max(0, x | 0)
  const x1 = Math.min(p.w, (x + w) | 0)
  if (x1 <= x0) return
  for (let yy = Math.max(0, y | 0); yy < Math.min(p.h, (y + h) | 0); yy++) p.data.fill(0, yy * p.w + x0, yy * p.w + x1)
}

// ---------------------------------------------------------------- walls

type Texture = 'siding' | 'stucco' | 'brick' | 'shingle' | 'stone' | 'corrugated' | 'concrete' | 'plain'

function wallFill(c: Ctx, tex: Texture, x = 0, y = c.T, w = c.W, h = c.F, base = c.wall): void {
  const { p } = c
  p.rect(x, y, w, h, base)
  if (tex === 'siding') {
    const line = mix(base, hueShade(base, 0.78), 0.7)
    const hi = hueShade(base, 1.06)
    for (let yy = y + 2; yy < y + h; yy += 3) {
      p.rect(x, yy, w, 1, line)
      p.rect(x, yy - 1, w, 1, hi)
    }
  } else if (tex === 'stucco') p.noise(x, y, w, h, 0.07, c.look.seed)
  else if (tex === 'brick') bricks(p, c.r, x, y, w, h, base)
  else if (tex === 'shingle') {
    const line = hueShade(base, 0.8)
    for (let yy = y + 3, row = 0; yy < y + h; yy += 4, row++) {
      p.rect(x, yy, w, 1, line)
      for (let xx = x + (row % 2) * 3; xx < x + w; xx += 6) p.rect(xx, yy - 3, 1, 3, line)
    }
    p.noise(x, y, w, h, 0.06, c.look.seed)
  } else if (tex === 'stone') {
    const joint = hueShade(base, 0.86)
    for (let yy = y + 5, row = 0; yy < y + h; yy += 6, row++) {
      p.rect(x, yy, w, 1, joint)
      for (let xx = x + (row % 2) * 7; xx < x + w; xx += 14) p.rect(xx, yy - 5, 1, 5, joint)
    }
    p.noise(x, y, w, h, 0.05, c.look.seed)
  } else if (tex === 'corrugated') {
    const hi = hueShade(base, 1.14)
    const lo = hueShade(base, 0.8)
    for (let xx = x; xx < x + w; xx += 4) {
      p.rect(xx, y, 1, h, hi)
      p.rect(xx + 2, y, 1, h, lo)
    }
    for (let yy = y + 30; yy < y + h; yy += 32) p.rect(x, yy, w, 1, hueShade(base, 0.7))
  } else if (tex === 'concrete') {
    p.noise(x, y, w, h, 0.05, c.look.seed)
    const joint = hueShade(base, 0.85)
    for (let xx = x + 15; xx < x + w; xx += 16) p.rect(xx, y, 1, h, joint)
    for (let yy = y + 9; yy < y + h; yy += 10) p.rect(x, yy, w, 1, joint)
  }
}

function bricks(p: Pix, r: Rng, x: number, y: number, w: number, h: number, base: Color): void {
  const mortar = mix(base, hex('#cfc6b4'), 0.45)
  p.rect(x, y, w, h, mortar)
  for (let yy = y, row = 0; yy < y + h; yy += 4, row++) {
    const bh = Math.min(3, y + h - yy)
    for (let xx = x - (row % 2) * 4; xx < x + w; xx += 8) {
      const bx = Math.max(x, xx)
      const bw = Math.min(x + w, xx + 7) - bx
      if (bw > 0) p.rect(bx, yy, bw, bh, shade(base, 0.88 + r() * 0.2))
    }
  }
}

/** Darkened edges down both sides of a facade block, a foundation strip and a contact shadow line. */
function edges(c: Ctx, x = 0, w = c.W, y = c.T, base = c.wall): void {
  const { p, H } = c
  const e = hueShade(base, 0.62)
  p.rect(x, y, 1, H - y, e)
  p.rect(x + w - 1, y, 1, H - y, e)
  p.rect(x + 1, H - 3, w - 2, 2, hueShade(base, 0.72))
  p.rect(x, H - 1, w, 1, rgb(30, 26, 36, 200))
}

/** A projecting cornice: lit top seen from above, the band, a row of dentils or brackets, a shadow. */
function cornice(c: Ctx, x: number, y: number, w: number, h = 5, kind: 'dentil' | 'bracket' | 'plain' = 'dentil', col = c.trim): void {
  const { p } = c
  const L = hueShade(col, 1.15)
  const D = hueShade(col, 0.72)
  p.rect(x, y, w, h, col)
  p.rect(x, y, w, 1, L)
  p.rect(x, y + h - 1, w, 1, D)
  if (kind === 'dentil') for (let xx = x + 1; xx < x + w - 1; xx += 2) p.set(xx, y + h - 2, D)
  if (kind === 'bracket') {
    // modillions under the crown moulding
    p.rect(x, y + 2, w, 1, D)
    for (let xx = x + 1; xx < x + w - 2; xx += 5) {
      p.rect(xx, y + 3, 2, h - 4, L)
      p.set(xx + 1, y + h - 2, D)
    }
  }
  p.rect(x, y + h, w, 1, SHADOW)
}

// ---------------------------------------------------------------- windows and doors

interface WinOpts {
  arch?: boolean
  bars?: 'sash' | 'cross' | 'grid' | 'v' | 'none'
  frame?: Color
  sill?: boolean
  hood?: boolean
  /** Chance it is lit at night (default the building's). */
  lit?: number
  /** Curtains, blinds, a plant on the sill. */
  deco?: boolean
  glass?: Color
  shutters?: Color
}

/** A window with frame, glass, sky reflection, maybe curtains, and its night light recorded. */
function win(c: Ctx, x: number, y: number, w: number, h: number, o: WinOpts = {}): void {
  const { p, r } = c
  const fr = o.frame ?? c.trim
  const frL = hueShade(fr, 1.15)
  const ah = o.arch ? Math.max(1, Math.min(Math.floor(w * 0.35), h - 4)) : 0
  if (o.shutters !== undefined) {
    p.rect(x - 4, y, 3, h, o.shutters)
    p.rect(x + w + 1, y, 3, h, hueShade(o.shutters, 0.8))
    for (let yy = y + 1; yy < y + h; yy += 2) {
      p.set(x - 3, yy, hueShade(o.shutters, 0.7))
      p.set(x + w + 2, yy, hueShade(o.shutters, 0.6))
    }
  }
  if (o.arch) p.ellipse(x + w / 2, y + ah, w / 2, ah, fr)
  p.rect(x, y + ah, w, h - ah, fr)
  const gx = x + 1
  const gw = w - 2
  const gy = y + 1
  const gh = h - 2
  const gl = o.glass ?? GLASS
  if (o.arch) p.ellipse(x + w / 2, y + ah, w / 2 - 1, ah - 1, gl)
  p.rect(gx, y + ah, gw, h - ah - 1, gl)
  if (!o.arch) p.rect(gx, gy, gw, 1, GLASS_TOP)
  if (gh >= 8) p.rect(gx, gy + 1 + ah, gw, Math.max(1, Math.floor((gh - ah) / 3)), mix(gl, GLASS_SKY, 0.7))
  // a short diagonal glint, upper right
  if (gw >= 4 && gh >= 5) {
    p.set(gx + gw - 2, gy + ah + 1, GLINT)
    p.set(gx + gw - 3, gy + ah + 2, GLINT)
  }
  let curtain: Color | null = null
  if (o.deco !== false && gw >= 4 && gh >= 6) {
    const roll = r()
    if (roll < 0.32) {
      curtain = hex(r.pick(CURTAINS))
      const cd = hueShade(curtain, 0.8)
      p.rect(gx, gy + ah, 2, gh - ah, curtain)
      p.rect(gx + gw - 2, gy + ah, 2, gh - ah, cd)
      p.set(gx + 2, gy + ah, curtain)
      p.set(gx + gw - 3, gy + ah, cd)
    } else if (roll < 0.5) {
      const bl = hex(r.pick(['#e8e2d2', '#d8cfb8', '#f4f0e6']))
      const bh = r.int(2, Math.max(2, Math.floor(gh / 2)))
      p.rect(gx, gy + ah, gw, bh, bl)
      for (let yy = gy + ah + 1; yy < gy + ah + bh; yy += 2) p.rect(gx, yy, gw, 1, hueShade(bl, 0.85))
    } else if (roll < 0.62 && gw >= 5) {
      const px = gx + r.int(0, gw - 4)
      p.rect(px + 1, gy + gh - 2, 3, 2, hex('#b0603a'))
      p.rect(px, gy + gh - 5, 5, 3, LEAF[1]!)
      p.set(px + 1, gy + gh - 6, LEAF[2]!)
      p.set(px + 3, gy + gh - 6, LEAF[0]!)
    }
  }
  const midY = y + ah + Math.floor((h - ah) / 2)
  const bars = o.bars ?? 'sash'
  if (bars === 'sash' || bars === 'cross') p.rect(gx, midY, gw, 1, fr)
  if (bars === 'cross' || bars === 'v') p.rect(x + Math.floor(w / 2), gy, 1, gh, fr)
  if (bars === 'grid') {
    for (let xx = gx + 3; xx < gx + gw - 1; xx += 4) p.rect(xx, gy, 1, gh, fr)
    for (let yy = gy + 3; yy < gy + gh - 1; yy += 4) p.rect(gx, yy, gw, 1, fr)
  }
  if (o.sill !== false) {
    p.rect(x - 1, y + h, w + 2, 1, frL)
    p.rect(x - 1, y + h + 1, w + 2, 1, SHADOW)
  }
  if (o.hood) {
    p.rect(x - 1, y - 2, w + 2, 2, fr)
    p.rect(x - 1, y - 2, w + 2, 1, frL)
  }
  if (r.chance(o.lit ?? c.lit)) {
    const col = r.chance(0.1) ? LIT_TV : r.pick(LIT)
    const arch = o.arch
    c.glow.push((g) => {
      if (arch) g.ellipse(x + w / 2, y + ah, w / 2 - 1, ah - 1, col)
      g.rect(gx, y + ah, gw, h - ah - 1, col)
      if (curtain !== null) {
        g.rect(gx, gy + ah, 2, gh - ah, LIT_DIM)
        g.rect(gx + gw - 2, gy + ah, 2, gh - ah, LIT_DIM)
      }
      if (bars === 'sash' || bars === 'cross') clr(g, gx, midY, gw, 1)
      if (bars === 'cross' || bars === 'v') clr(g, x + Math.floor(w / 2), gy, 1, gh)
      if (bars === 'grid') {
        for (let xx = gx + 3; xx < gx + gw - 1; xx += 4) clr(g, xx, gy, 1, gh)
        for (let yy = gy + 3; yy < gy + gh - 1; yy += 4) clr(g, gx, yy, gw, 1)
      }
    })
  }
}

interface DoorOpts {
  kind?: 'panel' | 'glass' | 'steel' | 'wood' | 'double'
  color?: Color
  frame?: Color
  w?: number
  /** Leaf height (the transom and casing add about 5 px). */
  h?: number
  step?: boolean
  hood?: 'gable' | 'flat' | 'arch' | 'none'
  lamp?: boolean
  transom?: boolean
}

/** The way in, on the door column, bottom of the facade. Returns the leaf's x and top. */
function door(c: Ctx, o: DoorOpts = {}): [number, number] {
  const { p, r, H } = c
  const kind = o.kind ?? 'panel'
  const dw = o.w ?? (kind === 'double' || kind === 'glass' ? 18 : 16)
  const dh = o.h ?? 21
  const x = doorX(c) + Math.floor((TILE - dw) / 2)
  const bottom = H - (o.step === false ? 1 : 2)
  const y = bottom - dh
  const fr = o.frame ?? c.trim
  const col = o.color ?? hex(r.pick(DOOR_COLORS))
  const L = hueShade(col, 1.18)
  const D = hueShade(col, 0.72)
  const transom = o.transom !== false
  const top = transom ? y - 5 : y - 1
  // casing
  p.rect(x - 2, top - 1, dw + 4, bottom - top + 1, fr)
  p.rect(x - 2, top - 1, 1, bottom - top + 1, hueShade(fr, 1.15))
  p.rect(x + dw + 1, top - 1, 1, bottom - top + 1, hueShade(fr, 0.72))
  if (transom) {
    p.rect(x, y - 4, dw, 3, GLASS)
    p.set(x + dw - 2, y - 4, GLINT)
    c.glow.push((g) => g.rect(x, y - 4, dw, 3, LIT[1]!))
  }
  // recess shadow at the top of the opening
  p.rect(x, y, dw, dh, col)
  if (kind === 'panel' || kind === 'wood') {
    p.rect(x, y, 1, dh, L)
    const pw = Math.floor((dw - 5) / 2)
    for (const px of [x + 2, x + 3 + pw]) {
      for (const [py, ph] of [
        [y + 2, 6],
        [y + 10, dh - 12],
      ] as const) {
        p.rect(px, py, pw, ph, D)
        p.rect(px + 1, py + 1, pw - 1, ph - 1, col)
        p.rect(px + pw - 1, py + 1, 1, ph - 1, L)
        p.rect(px + 1, py + ph - 1, pw - 1, 1, L)
      }
    }
    if (kind === 'panel' && r.chance(0.5)) {
      p.rect(x + 2, y + 2, dw - 4, 6, GLASS)
      p.set(x + dw - 4, y + 3, GLINT)
    }
    p.set(x + dw - 3, y + 12, GOLD)
    p.set(x + dw - 3, y + 13, hueShade(GOLD, 0.7))
  } else if (kind === 'glass' || kind === 'double') {
    const metal = o.color ?? hex('#3a3c42')
    p.rect(x, y, dw, dh, metal)
    const half = Math.floor(dw / 2)
    p.rect(x + 1, y + 1, half - 2, dh - 2, GLASS)
    p.rect(x + half + 1, y + 1, dw - half - 2, dh - 2, GLASS)
    p.rect(x + 1, y + 1, half - 2, 4, GLASS_SKY)
    p.rect(x + half + 1, y + 1, dw - half - 2, 4, GLASS_SKY)
    p.set(x + half - 2, y + 2, GLINT)
    p.set(x + dw - 3, y + 2, GLINT)
    p.rect(x + half - 2, y + 9, 1, 5, hex('#c8ccd2'))
    p.rect(x + half + 1, y + 9, 1, 5, hex('#c8ccd2'))
    c.glow.push((g) => {
      g.rect(x + 1, y + 5, half - 2, dh - 6, LIT[4]!)
      g.rect(x + half + 1, y + 5, dw - half - 2, dh - 6, LIT[4]!)
    })
  } else if (kind === 'steel') {
    p.rect(x, y, 1, dh, L)
    p.rect(x + dw - 1, y, 1, dh, D)
    p.rect(x + 4, y + 3, dw - 8, 6, GLASS)
    p.rect(x + 4, y + 3, dw - 8, 1, IRON)
    p.rect(x + dw - 4, y + 11, 2, 1, hex('#c8ccd2'))
  }
  p.rect(x, y, dw, 1, SHADOW_D)
  if (o.step !== false) {
    p.rect(x - 4, bottom, dw + 8, 2, STONE_STEP)
    p.rect(x - 4, bottom, dw + 8, 1, hueShade(STONE_STEP, 1.15))
  }
  if (o.hood === 'gable') {
    const cx = x + dw / 2
    p.poly([x - 4, top - 1, cx, top - 8, x + dw + 4, top - 1], fr)
    p.poly([x - 1, top - 2, cx, top - 6, x + dw + 1, top - 2], c.accent)
    p.rect(x - 4, top - 2, dw + 8, 2, hueShade(fr, 1.1))
    p.rect(x - 4, top, dw + 8, 1, SHADOW)
  } else if (o.hood === 'flat') {
    p.rect(x - 4, top - 4, dw + 8, 3, fr)
    p.rect(x - 4, top - 4, dw + 8, 1, hueShade(fr, 1.15))
    p.rect(x - 3, top - 1, 2, 2, hueShade(fr, 0.8))
    p.rect(x + dw + 1, top - 1, 2, 2, hueShade(fr, 0.8))
    p.rect(x - 4, top - 1, dw + 8, 1, SHADOW)
  } else if (o.hood === 'arch') {
    p.ellipse(x + dw / 2, top + 2, dw / 2 + 3, 6, fr)
    p.ellipse(x + dw / 2, top + 2, dw / 2, 4, hueShade(c.wall, 0.55))
    p.rect(x - 2, top + 2, dw + 4, 1, fr)
    if (transom) {
      p.ellipse(x + dw / 2, top + 2, dw / 2 - 1, 3, GLASS)
      p.rect(x, top + 2, dw, 2, GLASS)
    }
  }
  if (o.lamp) {
    const lx = x + dw + 4
    const ly = y + 2
    p.rect(lx, ly, 3, 4, IRON)
    p.rect(lx + 1, ly + 1, 1, 2, hex('#f6d77a'))
    p.set(lx + 1, ly - 1, IRON)
    c.glow.push((g) => {
      g.rect(lx, ly, 3, 4, rgb(255, 214, 120, 140))
      g.rect(lx + 1, ly + 1, 1, 2, hex('#fff2c0'))
    })
  }
  return [x, y]
}

/** A roll-up or panelled garage door across most of a column. */
function garageDoor(c: Ctx, x: number, w: number, kind: 'panel' | 'wood' | 'roll' = 'panel', col?: Color): void {
  const { p, H } = c
  const h = 21
  const y = H - 1 - h
  const base = col ?? (kind === 'wood' ? hex('#8a5a36') : kind === 'roll' ? hex('#a8adb3') : hex('#ece6da'))
  p.rect(x - 2, y - 2, w + 4, h + 2, c.trim)
  p.rect(x - 2, y - 2, w + 4, 1, c.trimL)
  p.rect(x, y, w, h, base)
  const line = hueShade(base, 0.78)
  const hi = hueShade(base, 1.1)
  const step = kind === 'roll' ? 2 : 5
  for (let yy = y + step - 1; yy < y + h; yy += step) {
    p.rect(x, yy, w, 1, line)
    if (kind !== 'roll') p.rect(x, yy - step + 1, w, 1, hi)
  }
  if (kind === 'panel') {
    for (let xx = x + Math.floor(w / 4); xx < x + w - 1; xx += Math.floor(w / 4)) p.rect(xx, y, 1, h, line)
    for (let xx = x + 2; xx < x + w - 3; xx += Math.floor(w / 4)) p.rect(xx, y + 2, Math.floor(w / 4) - 3, 2, GLASS)
  }
  if (kind === 'wood') for (let xx = x + 3; xx < x + w; xx += 6) p.rect(xx, y, 1, h, hueShade(base, 0.85))
  p.rect(x, y, w, 1, SHADOW_D)
  p.rect(x + Math.floor(w / 2) - 2, y + h - 3, 4, 1, hueShade(base, 0.6))
}

/** A sign board with text in the 3x5 font; lit text at night when `neon` is given. */
function sign(c: Ctx, text: string, cx: number, y: number, bg: Color, fg: Color, neon?: Color, maxW = c.W - 4): void {
  const { p } = c
  let t = text.toUpperCase()
  while (t.length > 1 && textWidth(t) + 6 > maxW) t = t.slice(0, -1)
  const w = textWidth(t) + 6
  const x = Math.max(1, Math.min(c.W - w - 1, Math.round(cx - w / 2)))
  if (R(bg) + G(bg) + B(bg) > 480 && R(fg) + G(fg) + B(fg) > 480) fg = hex('#2a2430')
  p.rect(x, y, w, 9, bg)
  p.rect(x, y, w, 1, hueShade(bg, 1.2))
  p.rect(x, y + 8, w, 1, hueShade(bg, 0.65))
  p.rect(x, y + 9, w, 1, SHADOW)
  p.text(t, x + 3, y + 2, fg)
  if (neon !== undefined) c.glow.push((g) => g.text(t, x + 3, y + 2, neon))
}

// ---------------------------------------------------------------- roofs

type Box = [number, number, number, number]
type RoofItem = 'hvac' | 'vent' | 'skylight' | 'solar' | 'tank' | 'garden' | 'chimney' | 'bulkhead' | 'dish' | 'deck' | 'lights'

const ITEM_SIZE: Record<RoofItem, readonly [number, number]> = {
  hvac: [12, 10],
  vent: [3, 4],
  skylight: [10, 8],
  solar: [18, 11],
  tank: [11, 15],
  garden: [16, 10],
  chimney: [6, 9],
  bulkhead: [14, 12],
  dish: [7, 6],
  deck: [20, 12],
  lights: [24, 10],
}

function spot(c: Ctx, boxes: Box[], w: number, h: number, x0: number, x1: number, y0: number, y1: number): [number, number] | null {
  if (x1 - x0 < w || y1 - y0 < h) return null
  for (let t = 0; t < 10; t++) {
    const x = c.r.int(x0, x1 - w)
    const y = c.r.int(y0, y1 - h)
    if (boxes.every(([bx, by, bw, bh]) => x + w + 2 <= bx || bx + bw + 2 <= x || y + h + 2 <= by || by + bh + 2 <= y)) {
      boxes.push([x, y, w, h])
      return [x, y]
    }
  }
  return null
}

interface FlatRoof {
  x0?: number
  x1?: number
  y0?: number
  y1?: number
  rim?: Color
  surface?: Color
  items?: readonly (readonly [RoofItem, number])[]
  n?: number
}

/** A flat roof behind a parapet, seen from above, with rooftop clutter. */
function roofFlat(c: Ctx, o: FlatRoof = {}): Box[] {
  const { p, r } = c
  const x0 = o.x0 ?? 0
  const x1 = o.x1 ?? c.W
  const y0 = o.y0 ?? 0
  const y1 = o.y1 ?? c.T
  const w = x1 - x0
  const h = y1 - y0
  const surf = o.surface ?? hueShade(c.roof, 1.0)
  const rim = o.rim ?? c.wallL
  p.rect(x0, y0, w, h, surf)
  p.noise(x0, y0, w, h, 0.1, c.look.seed + 7)
  p.rect(x0, y0, w, 2, rim)
  p.rect(x0, y0, 2, h, rim)
  p.rect(x1 - 2, y0, 2, h, hueShade(rim, 0.86))
  p.rect(x0, y1 - 3, w, 3, rim)
  p.rect(x0, y1 - 3, w, 1, hueShade(rim, 1.1))
  p.rect(x0, y1 - 1, w, 1, hueShade(rim, 0.8))
  // the parapet's shadow on the roof
  p.rect(x0 + 2, y0 + 2, w - 4, 2, SHADOW)
  p.rect(x0 + 2, y0 + 4, 2, h - 7, SHADOW)
  const boxes: Box[] = []
  const items = o.items ?? [
    ['hvac', 3],
    ['vent', 3],
    ['skylight', 2],
    ['solar', 1],
    ['chimney', 0.5],
    ['dish', 0.6],
    ['garden', 0.8],
  ]
  const n = o.n ?? Math.max(1, Math.round((w * h) / 1100))
  for (let i = 0; i < n; i++) {
    const item = r.weighted(items)
    const [iw, ih] = ITEM_SIZE[item]
    const at = spot(c, boxes, iw, ih, x0 + 4, x1 - 4, y0 + 4, y1 - 4)
    if (at) roofItem(c, item, at[0], at[1])
  }
  return boxes
}

function roofItem(c: Ctx, item: RoofItem, x: number, y: number): void {
  const { p, r } = c
  const [w, h] = ITEM_SIZE[item]
  if (item !== 'garden' && item !== 'deck' && item !== 'solar' && item !== 'lights') p.rect(x + 2, y + 2, w, h, SHADOW)
  switch (item) {
    case 'hvac': {
      const top = hex('#b8bcc0')
      p.rect(x, y, w, 7, top)
      p.rect(x, y, w, 1, hex('#d4d8dc'))
      p.rect(x, y + 7, w, 3, hex('#868b92'))
      for (let xx = x + 1; xx < x + w - 1; xx += 2) p.set(xx, y + 8, hex('#6a6f76'))
      p.disc(x + 4, y + 3.5, 2.6, hex('#5d6168'))
      p.set(x + 3, y + 3, hex('#9aa0a8'))
      p.rect(x + 8, y + 2, 3, 1, hex('#8e939a'))
      p.rect(x + 8, y + 4, 3, 1, hex('#8e939a'))
      break
    }
    case 'vent':
      p.rect(x, y + 1, 3, 3, hex('#8a8e94'))
      p.rect(x, y, 3, 1, hex('#3a3c42'))
      break
    case 'skylight': {
      p.rect(x, y, w, h, hex('#c8ccd0'))
      p.rect(x + 1, y + 1, w - 2, h - 3, GLASS)
      p.rect(x + 1, y + 1, w - 2, 2, GLASS_SKY)
      p.set(x + w - 3, y + 2, GLINT)
      p.rect(x, y + h - 2, w, 2, hex('#9a9ea4'))
      p.rect(x + Math.floor(w / 2), y + 1, 1, h - 3, hex('#c8ccd0'))
      c.glow.push((g) => g.rect(x + 1, y + 1, w - 2, h - 3, rgb(255, 220, 150, 120)))
      break
    }
    case 'solar': {
      p.rect(x + 1, y + 1, w, h, SHADOW)
      p.rect(x, y, w, h, hex('#c0c4c8'))
      p.rect(x + 1, y + 1, w - 2, h - 2, hex('#2b3d66'))
      for (let xx = x + 4; xx < x + w - 1; xx += 4) p.rect(xx, y + 1, 1, h - 2, hex('#5a73a8'))
      p.rect(x + 1, y + Math.floor(h / 2), w - 2, 1, hex('#5a73a8'))
      p.set(x + 2, y + 2, hex('#8aa6d8'))
      break
    }
    case 'tank': {
      const wood = hex('#8a6440')
      p.rect(x + 1, y + 10, 1, 5, IRON)
      p.rect(x + w - 2, y + 10, 1, 5, IRON)
      p.rect(x + 5, y + 10, 1, 5, IRON)
      p.rect(x, y + 4, w, 7, wood)
      for (let xx = x + 1; xx < x + w; xx += 2) p.rect(xx, y + 4, 1, 7, hueShade(wood, 0.85))
      p.rect(x, y + 5, w, 1, IRON)
      p.rect(x, y + 9, w, 1, IRON)
      p.rect(x, y + 4, 2, 7, hueShade(wood, 1.15))
      p.poly([x - 1, y + 5, x + w / 2, y, x + w + 1, y + 5], hex('#5a4a3a'))
      p.poly([x - 1, y + 5, x + w / 2, y, x + w / 2, y + 5], hex('#6e5c48'))
      break
    }
    case 'garden': {
      for (let i = 0; i < 3; i++) {
        const px = x + i * 6
        p.rect(px, y + 4, 5, 6, hex('#8a6440'))
        p.rect(px, y + 4, 5, 1, hex('#a07a52'))
        p.ellipse(px + 2.5, y + 4, 3, 3, r.pick(LEAF))
        p.set(px + 1, y + 2, LEAF[2]!)
        if (r.chance(0.4)) p.set(px + 3, y + 3, hex(r.pick(['#e85a6a', '#f2c94c', '#f2f0ea'])))
      }
      break
    }
    case 'chimney': {
      bricks(p, r, x, y + 2, w, h - 2, hex('#9c4a3a'))
      p.rect(x - 1, y, w + 2, 3, hex('#8a8680'))
      p.rect(x + 1, y + 1, w - 2, 1, hex('#2a2626'))
      break
    }
    case 'bulkhead': {
      const top = c.look.style === 'glass' || c.look.style === 'tower' ? hex('#b8bcc0') : hueShade(c.wall, 1.05)
      p.rect(x, y, w, 6, hueShade(c.roof, 1.2))
      p.rect(x, y, w, 1, hueShade(c.roof, 1.35))
      p.rect(x, y + 6, w, h - 6, top)
      p.rect(x + 4, y + 7, 6, h - 7, hex('#4a4440'))
      p.set(x + 8, y + 9, GOLD)
      p.rect(x + w - 1, y + 6, 1, h - 6, hueShade(top, 0.75))
      break
    }
    case 'dish':
      p.ellipse(x + 3.5, y + 2.5, 3.5, 2.5, hex('#e4e6e8'))
      p.ellipse(x + 3, y + 2, 2, 1.4, hex('#c4c8cc'))
      p.rect(x + 3, y + 4, 1, 2, IRON)
      break
    case 'deck': {
      const wood = hex('#a07a52')
      p.rect(x, y, w, h, wood)
      for (let yy = y + 1; yy < y + h; yy += 2) p.rect(x, yy, w, 1, hueShade(wood, 0.86))
      p.rect(x + 2, y + 3, 5, 4, hex('#3e6b8a'))
      p.rect(x + 9, y + 2, 7, 5, hex('#e8e2d2'))
      p.disc(x + 12.5, y + 4.5, 2, hex('#e05a4a'))
      p.rect(x + w - 4, y + 1, 3, 3, LEAF[1]!)
      break
    }
    case 'lights': {
      for (let i = 0; i < 2; i++) {
        const yy = y + 2 + i * 6
        for (let xx = x; xx < x + w; xx++) {
          const sag = Math.round(Math.sin(((xx - x) / w) * Math.PI) * 2)
          p.set(xx, yy + sag, hex('#3a3632'))
          if ((xx - x) % 4 === 2) {
            p.set(xx, yy + sag + 1, hex('#f4e2a8'))
            const lx = xx
            const ly = yy + sag + 1
            c.glow.push((g) => g.set(lx, ly, hex('#fff0b0')))
          }
        }
      }
      break
    }
  }
}

/** A front-facing gable roof seen from above: the ridge runs front to back, the west slope in light. */
function gableRoof(c: Ctx, x0: number, x1: number, y0: number, y1: number, col = c.roof): void {
  const { p } = c
  const mid = Math.round((x0 + x1) / 2)
  const L = hueShade(col, 1.14)
  const D = hueShade(col, 0.86)
  p.rect(x0, y0, mid - x0, y1 - y0, L)
  p.rect(mid, y0, x1 - mid, y1 - y0, D)
  for (let y = y0 + 2, row = 0; y < y1; y += 3, row++) {
    p.rect(x0, y, mid - x0, 1, hueShade(L, 0.88))
    p.rect(mid, y, x1 - mid, 1, hueShade(D, 0.85))
    for (let x = x0 + (row % 2) * 2; x < x1; x += 4) p.set(x, y - 1, x < mid ? hueShade(L, 0.92) : hueShade(D, 0.9))
  }
  p.rect(mid - 1, y0, 2, y1 - y0, hueShade(col, 1.3))
  p.rect(mid + 1, y0, 1, y1 - y0, hueShade(col, 0.6))
  p.rect(x0, y0, 1, y1 - y0, hueShade(col, 0.6))
  p.rect(x1 - 1, y0, 1, y1 - y0, hueShade(col, 0.55))
  p.rect(x0, y0, x1 - x0, 1, hueShade(col, 0.6))
}

/** A hip roof seen from above, its ridge running across; 'tile' gives Spanish barrel tiles. */
function hipRoof(c: Ctx, x0: number, x1: number, y0: number, y1: number, tile: boolean, col = c.roof, peak = false): void {
  const { p } = c
  const h = y1 - y0
  const ry = y0 + Math.round(h * (peak ? 0.42 : 0.38))
  const inset = peak ? Math.floor((x1 - x0) / 2) : Math.min(Math.round(h * 0.45), Math.floor((x1 - x0) / 2) - 2)
  const back = hueShade(col, 1.2)
  const front = col
  const left = hueShade(col, 1.08)
  const right = hueShade(col, 0.72)
  p.rect(x0, y0, x1 - x0, h, front)
  p.poly([x0, y0, x1, y0, x1 - inset, ry, x0 + inset, ry], back)
  p.poly([x0, y0, x0 + inset, ry, x0, y1], left)
  p.poly([x1, y0, x1, y1, x1 - inset, ry], right)
  p.poly([x0, y1, x0 + inset, ry, x1 - inset, ry, x1, y1], front)
  // courses
  for (let y = y0 + 2; y < y1; y += tile ? 3 : 3) {
    for (let x = x0; x < x1; x++) {
      const v = p.get(x, y)
      p.set(x, y, hueShade(v, 0.86))
    }
  }
  if (tile) {
    for (let y = y0; y < y1; y++)
      for (let x = x0 + (Math.floor((y - y0) / 3) % 2); x < x1; x += 3) {
        const v = p.get(x, y)
        p.set(x, y, hueShade(v, 1.12))
      }
  }
  // hips and ridge
  p.line(x0, y0, x0 + inset, ry, hueShade(col, 1.3))
  p.line(x1 - 1, y0, x1 - inset, ry, hueShade(col, 0.9))
  p.line(x0, y1 - 1, x0 + inset, ry, hueShade(col, 1.25))
  p.line(x1 - 1, y1 - 1, x1 - inset, ry, hueShade(col, 0.95))
  if (!peak) p.rect(x0 + inset, ry - 1, x1 - x0 - inset * 2, 2, hueShade(col, 1.35))
  p.rect(x0, y1 - 1, x1 - x0, 1, hueShade(col, 0.6))
}

/** A row of Spanish barrel tiles: an eave or a pent roof over a window. */
function tileStrip(c: Ctx, x: number, y: number, w: number, col = hex('#b5553a')): void {
  const { p } = c
  p.rect(x, y, w, 4, col)
  p.rect(x, y, w, 1, hueShade(col, 1.2))
  for (let xx = x; xx < x + w; xx += 3) {
    p.rect(xx, y + 1, 1, 3, hueShade(col, 0.72))
    p.set(xx + 1, y + 1, hueShade(col, 1.25))
  }
  for (let xx = x + 1; xx < x + w; xx += 3) p.set(xx, y + 4, hueShade(col, 0.8))
  p.rect(x, y + 4, w, 1, SHADOW_D)
  p.rect(x, y + 5, w, 1, SHADOW)
}

// ---------------------------------------------------------------- murals and shops

const MURAL_PALETTES = [
  ['#2a9d8f', '#e9c46a', '#f4a261', '#e76f51', '#264653'],
  ['#5e3c99', '#f2a1d0', '#ffd166', '#06d6a0', '#118ab2'],
  ['#ff7b54', '#ffb26b', '#ffd56b', '#939b62', '#3d5a80'],
  ['#1d3557', '#a8dadc', '#e63946', '#f1faee', '#457b9d'],
  ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#073b4c'],
] as const

/** A Mission-style mural: sky, sun and rays, hills, a face in profile, flowers. */
function mural(c: Ctx, x: number, y: number, w: number, h: number): void {
  const { p, r } = c
  const pal = r.pick(MURAL_PALETTES).map((s) => hex(s))
  const [a, b, sun, hill, deep] = pal as [Color, Color, Color, Color, Color]
  p.gradV(x, y, w, h, a, b, 4)
  const sx = x + r.int(Math.floor(w * 0.25), Math.floor(w * 0.75))
  const sy = y + r.int(4, Math.max(5, Math.floor(h * 0.35)))
  const sr = Math.max(3, Math.min(w, h) * 0.16)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2
    const ex = Math.round(sx + Math.cos(ang) * sr * 2.2)
    const ey = Math.round(sy + Math.sin(ang) * sr * 2.2)
    clipLine(p, sx, sy, ex, ey, hueShade(sun, 1.1), x, y, w, h)
  }
  p.disc(sx, sy, sr + 1, hueShade(sun, 0.7))
  p.disc(sx, sy, sr, sun)
  p.disc(sx - 1, sy - 1, sr * 0.5, hueShade(sun, 1.2))
  const ph = r() * 6
  for (let xx = 0; xx < w; xx++) {
    const h1 = Math.round(h * 0.58 + Math.sin(xx * 0.14 + ph) * 3)
    p.rect(x + xx, y + h1, 1, h - h1, hill)
    p.set(x + xx, y + h1, hueShade(hill, 1.25))
    const h2 = Math.round(h * 0.78 + Math.sin(xx * 0.23 + ph * 2) * 2)
    p.rect(x + xx, y + h2, 1, h - h2, deep)
  }
  if (w >= 26 && h >= 26) {
    // a face in profile, looking right, with flowers in the hair
    const fx = x + r.int(4, Math.max(4, w - 22))
    const fy = y + Math.floor(h * 0.3)
    const skin = hex(r.pick(['#e8b083', '#cf9163', '#aa6c44', '#7d4a2c']))
    const hair = hex(r.pick(['#1d181c', '#3a2618', '#5e3c99']))
    p.ellipse(fx + 7, fy + 8, 7, 9, hair)
    p.ellipse(fx + 10, fy + 9, 6, 8, skin)
    p.rect(fx + 15, fy + 9, 2, 2, skin)
    p.rect(fx + 11, fy + 6, 2, 1, hex('#231a2a'))
    p.rect(fx + 13, fy + 13, 2, 1, hex('#b8303a'))
    p.rect(fx + 7, fy + 16, 5, 4, skin)
    for (let i = 0; i < 4; i++) {
      const fl = hex(r.pick(['#e63946', '#ffd166', '#f2a1d0', '#f4a261']))
      p.disc(fx + 2 + i * 3, fy + 1 + (i % 2), 1.5, fl)
      p.set(fx + 2 + i * 3, fy + 1 + (i % 2), hex('#fff3b0'))
    }
  }
  for (let xx = x + 2; xx < x + w - 2; xx += r.int(4, 7)) {
    const fy = y + h - r.int(3, 6)
    const fl = hex(r.pick(['#e63946', '#ffd166', '#f2a1d0', '#ffffff']))
    p.set(xx, fy - 1, fl)
    p.set(xx - 1, fy, fl)
    p.set(xx + 1, fy, fl)
    p.set(xx, fy + 1, fl)
    p.set(xx, fy, hex('#fff3b0'))
    p.rect(xx, fy + 2, 1, 2, LEAF[1]!)
  }
  p.stroke(x, y, w, h, hueShade(deep, 0.6))
}

function clipLine(p: Pix, x0: number, y0: number, x1: number, y1: number, col: Color, cx: number, cy: number, cw: number, ch: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n)
    const y = Math.round(y0 + ((y1 - y0) * i) / n)
    if (x >= cx && y >= cy && x < cx + cw && y < cy + ch) p.set(x, y, col)
  }
}

type ShopKind = 'cafe' | 'books' | 'boutique' | 'produce' | 'tech' | 'bar' | 'bakery'

/** What shows through a shop window. */
function shopInterior(c: Ctx, x: number, y: number, w: number, h: number, kind: ShopKind): void {
  const { p, r } = c
  const back = kind === 'bar' ? hex('#2a2230') : kind === 'tech' ? hex('#e8ecef') : hex('#6a5a4a')
  p.rect(x, y, w, h, back)
  if (kind === 'books') {
    for (let yy = y + 2; yy < y + h - 1; yy += 5) {
      p.rect(x, yy + 3, w, 1, hex('#5a3a22'))
      for (let xx = x; xx < x + w; xx++) p.rect(xx, yy + r.int(0, 1), 1, 3, hex(r.pick(['#b8303a', '#2f5d8a', '#e6c96a', '#3e7d4a', '#e8e2d0', '#7a3b5a'])))
    }
  } else if (kind === 'boutique') {
    p.rect(x, y + 2, w, 1, hex('#c8ccd2'))
    for (let xx = x + 1; xx < x + w - 2; xx += 3) {
      const cl = hex(r.pick(['#d47aa0', '#2f3b52', '#e7c34b', '#f2f0ea', '#4f7d4a', '#b84a3a']))
      p.rect(xx, y + 3, 2, r.int(6, 9), cl)
      p.rect(xx, y + 3, 1, 6, hueShade(cl, 1.15))
    }
  } else if (kind === 'produce') {
    for (let xx = x; xx < x + w - 4; xx += 6) {
      p.rect(xx, y + h - 6, 5, 6, hex('#a07a52'))
      const f = hex(r.pick(['#d83a2a', '#f09a2a', '#7ab83a', '#e8d04a', '#8a2a6a']))
      for (let i = 0; i < 4; i++) p.set(xx + r.int(0, 4), y + h - 7 + r.int(0, 1), f)
      p.rect(xx, y + h - 7, 5, 1, f)
    }
  } else if (kind === 'tech') {
    for (let xx = x + 2; xx < x + w - 6; xx += 9) {
      p.rect(xx, y + h - 5, 7, 2, hex('#c8b89a'))
      p.rect(xx + 1, y + h - 8, 5, 3, hex('#2a2c30'))
      p.rect(xx + 2, y + h - 7, 3, 1, hex('#8ab0e0'))
    }
  } else if (kind === 'bar') {
    p.rect(x, y + h - 5, w, 5, hex('#5a3a22'))
    for (let xx = x + 1; xx < x + w; xx += 2) p.rect(xx, y + 2, 1, 3, hex(r.pick(['#3a7a4a', '#8a5a2a', '#c8a040', '#6a2a2a'])))
  } else {
    p.rect(x, y + h - 5, w, 5, hex('#8a6440'))
    p.rect(x, y + h - 5, w, 1, hex('#b08a5a'))
    for (let xx = x + 2; xx < x + w - 2; xx += 4) {
      if (kind === 'bakery') p.ellipse(xx + 1, y + h - 6, 1.6, 1, hex('#d8a050'))
      else p.rect(xx, y + h - 7, 2, 2, hex('#f2f0ea'))
    }
    for (let xx = x + 3; xx < x + w; xx += 10) {
      p.rect(xx, y, 1, 3, IRON)
      p.rect(xx - 1, y + 3, 3, 1, hex('#f4d27a'))
    }
  }
  // the window glass over it: a slight sky sheen and a glint
  p.rect(x, y, w, 2, rgb(160, 190, 220, 90))
  for (let i = 0; i < 3; i++) p.set(x + w - 3 - i, y + 2 + i, rgb(220, 235, 250, 160))
  c.glow.push((g) => {
    g.rect(x, y, w, h, rgb(255, 214, 140, kind === 'bar' ? 110 : 150))
    if (kind !== 'bar' && kind !== 'tech') for (let xx = x + 3; xx < x + w; xx += 10) g.rect(xx - 1, y + 3, 3, 1, hex('#fff2c0'))
  })
}

interface ShopOpts {
  awning?: Color | null
  sign?: string
  signOnFascia?: boolean
}

/** A ground-floor shop across x0..x1: pilasters, display windows, a glass door on the door column, an awning. */
function shopFront(c: Ctx, x0: number, x1: number, o: ShopOpts = {}): void {
  const { p, r, H, look } = c
  const top = H - 28
  const kind = r.pick<ShopKind>(['cafe', 'books', 'boutique', 'produce', 'tech', 'bar', 'bakery'])
  const frame = hex(r.pick(['#2a2c30', '#3a4a3a', '#5a2a2a', '#e8e2d2', '#2a3a5a']))
  p.rect(x0, top, x1 - x0, 28, frame)
  p.rect(x0, top, x1 - x0, 1, hueShade(frame, 1.3))
  // pilasters at the ends
  for (const px of [x0, x1 - 3]) {
    p.rect(px, top, 3, 28, c.trim)
    p.rect(px, top, 1, 28, c.trimL)
    p.rect(px + 2, top, 1, 28, c.trimD)
  }
  const dx = doorX(c)
  const hasDoor = dx >= x0 && dx < x1
  const winY = top + 6
  const winH = 17
  // kick plate
  p.rect(x0 + 3, H - 5, x1 - x0 - 6, 4, hueShade(frame, 0.8))
  p.rect(x0 + 3, H - 5, x1 - x0 - 6, 1, hueShade(frame, 1.2))
  const spans: [number, number][] = []
  if (hasDoor) {
    if (dx + 4 > x0 + 4) spans.push([x0 + 4, dx + 6])
    if (dx + 26 < x1 - 4) spans.push([dx + 26, x1 - 4])
  } else spans.push([x0 + 4, x1 - 4])
  for (const [a, b] of spans) if (b - a >= 4) shopInterior(c, a, winY, b - a, winH, kind)
  for (const [a, b] of spans) for (let xx = a + 14; xx < b - 4; xx += 14) p.rect(xx, winY, 1, winH, frame)
  if (hasDoor) door(c, { kind: 'glass', color: frame, frame, step: false, transom: false, h: 22 })
  // OPEN sign in a window
  if (spans.length && r.chance(0.6)) {
    const [a, b] = spans[0]!
    if (b - a >= 19) {
      const ox = a + 2
      const oy = winY + 3
      p.rect(ox - 1, oy - 1, 17, 7, rgb(20, 16, 24, 200))
      p.text('OPEN', ox, oy, hex('#e0406a'))
      c.glow.push((g) => g.text('OPEN', ox, oy, hex('#ff5a8a')))
    }
  }
  const awning = o.awning === undefined ? (look.awning ? hex(look.awning) : null) : o.awning
  if (awning !== null) {
    // the awning slopes out over the sidewalk: its top seen from above, then the valance
    const ay = top + 1
    const stripe = hueShade(awning, 1.35)
    for (let xx = x0 + 1; xx < x1 - 1; xx++) {
      const s = Math.floor((xx - x0) / 3) % 2 === 0
      p.rect(xx, ay, 1, 5, s ? awning : stripe)
      p.set(xx, ay, s ? hueShade(awning, 1.15) : hueShade(stripe, 1.1))
      p.rect(xx, ay + 5, 1, 1, s ? hueShade(awning, 0.75) : hueShade(stripe, 0.8))
      if ((xx - x0) % 4 === 1) p.set(xx, ay + 6, s ? hueShade(awning, 0.75) : hueShade(stripe, 0.8))
    }
    p.rect(x0 + 1, ay + 7, x1 - x0 - 2, 2, SHADOW)
  } else {
    p.rect(x0 + 3, top + 2, x1 - x0 - 6, 3, hueShade(frame, 1.15))
  }
  if (o.sign && !o.signOnFascia) sign(c, o.sign, (x0 + x1) / 2, top - 10, hex('#2a2430'), hex('#f4e8c8'), hex(r.pick(['#ffd36a', '#ff7aa8', '#7ae0ff', '#a8ff8a'])), x1 - x0 - 4)
}

// ---------------------------------------------------------------- styles

function victorian(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  const bays = cols >= 2 ? range(cols).filter((i) => i !== look.door) : []
  // a Queen Anne corner turret on the end column away from the door
  const tcol = look.door < cols / 2 ? cols - 1 : 0
  const turret = bays.length > 0 && W <= 96 && r.chance(0.45)
  const arched = r.chance(0.5)
  const scale = hex(r.pick(['#e8c860', '#7a9ac8', '#c8786a', '#8ab08a', '#e8e0d0']))
  gableRoof(c, 0, W, 0, T)
  if (r.chance(0.6) && T > 18) {
    const chx = r.chance(0.5) ? r.int(3, 8) : W - r.int(10, 14)
    roofItem(c, 'chimney', chx, 2)
  }
  wallFill(c, 'siding')
  if (look.mural) mural(c, 2, H - 28 - Math.min(20, (floors - 1) * 20), W - 4, Math.min(20, (floors - 1) * 20) + 26)
  // floor bands with dentils
  for (let k = 1; k < floors; k++) {
    const y = storeyTop(c, k - 1) - 3
    p.rect(0, y, W, 3, c.trim)
    p.rect(0, y, W, 1, c.trimL)
    for (let x = 1; x < W; x += 2) p.set(x, y + 2, c.accent)
  }
  // corner boards
  p.rect(0, T, 2, c.F, c.trim)
  p.rect(W - 2, T, 2, c.F, c.trimD)
  const bayCols = bays.length ? bays : floors > 1 ? [0] : []
  for (const b of bayCols) {
    const round = turret && b === tcol
    const bx = b * TILE + 3
    const bw = TILE - 6
    for (let k = 1; k < floors; k++) bay(c, bx, bw, storeyTop(c, k), 20, round, arched)
    if (bays.length && !(look.garage && b === bays[0]) && !look.shop) bay(c, bx, bw, H - 28, 25, round, arched)
  }
  // the door column above the door: a tall window with a hood
  if (bays.length)
    for (let k = 1; k < floors; k++) {
      const x = doorX(c) + 10
      win(c, x, storeyTop(c, k) + 4, 12, 13, { arch: arched, hood: !arched, frame: c.trim, bars: 'sash' })
      if (arched) p.rect(x + 5, storeyTop(c, k) + 2, 2, 2, c.accent)
    }
  // ground floor
  if (bays.length && look.garage) garageDoor(c, bays[0]! * TILE + 3, TILE - 6, 'panel', c.trimL)
  if (look.shop) shopFront(c, 0, W, { sign: look.sign })
  else door(c, { kind: 'panel', hood: 'gable', lamp: true, color: c.accent })
  if (turret) {
    const g0 = tcol === 0 ? TILE : 0
    const g1 = tcol === 0 ? W : W - TILE
    frontGable(c, g0, g1, scale)
    turretCone(c, tcol * TILE + 2, TILE - 4)
  } else frontGable(c, 0, W, scale)
  edges(c)
}

/** The street gable of a Victorian: fish-scale shingles, a sunburst, bargeboards and a finial. */
function frontGable(c: Ctx, x0: number, x1: number, scale: Color): void {
  const { p, T } = c
  const gw = x1 - x0
  const gh = Math.max(6, Math.min(T - 3, Math.round(Math.min(gw * 0.55, 26))))
  const cx = (x0 + x1) / 2
  const gy = T + 1
  p.poly([x0, gy, cx, gy - gh, x1, gy], c.wall)
  for (let y = gy - gh + 3, row = 0; y < gy; y += 3, row++) {
    const half = ((y - (gy - gh)) / gh) * (gw / 2) - 3
    for (let x = Math.ceil(cx - half) + (row % 2) * 2; x < cx + half - 2; x += 4) {
      p.set(x, y + 1, hueShade(scale, 0.75))
      p.set(x + 1, y + 2, hueShade(scale, 0.75))
      p.set(x + 2, y + 2, hueShade(scale, 0.75))
      p.set(x + 3, y + 1, hueShade(scale, 0.75))
      p.rect(x + 1, y, 2, 2, scale)
    }
  }
  if (gh >= 14) {
    const sr = Math.min(7, gh * 0.3, gw * 0.2)
    p.ellipse(cx, gy - 2, sr + 1, sr, c.trim)
    p.ellipse(cx, gy - 2, sr - 1, sr - 2, c.accent)
    for (let i = 1; i < 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI
      p.line(cx, gy - 2, Math.round(cx + Math.cos(a) * (sr - 1)), Math.round(gy - 2 + Math.sin(a) * (sr - 2)), c.trim)
    }
    if (gh >= 20) win(c, Math.round(cx - 3), gy - Math.round(gh * 0.62), 6, 7, { arch: true, bars: 'none', deco: false, sill: false })
  }
  for (const o of [0, 1, 2]) {
    p.line(x0, gy - o, cx, gy - gh - o, o === 2 ? c.trimL : c.trim)
    p.line(x1 - 1, gy - o, cx, gy - gh - o, o === 2 ? c.trimL : c.trimD)
  }
  p.line(x0 + 2, gy + 1, cx, gy - gh + 3, SHADOW)
  p.line(x1 - 3, gy + 1, cx, gy - gh + 3, SHADOW)
  p.rect(x0, gy, gw, 2, c.trim)
  p.rect(x0, gy + 2, gw, 1, SHADOW)
  p.rect(cx - 1, gy - gh - 6, 2, 5, c.trim)
  p.disc(cx, gy - gh - 6, 1.5, c.accent)
}

/** The witch's-hat roof of a corner turret, rising above the cornice. */
function turretCone(c: Ctx, bx: number, bw: number): void {
  const { p, T } = c
  const gy = T + 1
  const th = Math.min(T - 2, 34)
  const tc = bx + bw / 2
  const L = hueShade(c.roof, 1.4)
  const M = hueShade(c.roof, 1.05)
  p.poly([bx - 2, gy + 1, tc, gy - th, bx + bw + 2, gy + 1], hueShade(c.roof, 0.6))
  p.poly([bx - 1, gy, tc, gy - th + 1, bx + bw + 1, gy], M)
  p.poly([bx - 1, gy, tc, gy - th + 1, tc, gy], L)
  for (let y = gy - th + 5, row = 0; y < gy; y += 3, row++) {
    const half = ((y - (gy - th)) / (th + 1)) * (bw / 2 + 1)
    for (let x = Math.round(tc - half) + (row % 2) * 2; x < tc + half - 1; x += 3) p.set(x, y, hueShade(x < tc ? L : M, 0.78))
  }
  p.rect(bx - 2, gy, bw + 4, 3, c.trim)
  p.rect(bx - 2, gy, bw + 4, 1, c.trimL)
  p.rect(bx - 2, gy + 3, bw + 4, 1, SHADOW)
  p.rect(Math.round(tc), gy - th - 5, 1, 6, GOLD)
  p.disc(Math.round(tc) + 0.5, gy - th - 5, 1.2, GOLD)
}

/** A bay window storey: three faces (or a round turret), windows, a cornice cap. */
function bay(c: Ctx, bx: number, bw: number, top: number, h: number, round: boolean, arched: boolean): void {
  const { p } = c
  const side = 6
  if (round) {
    const bands = [c.wallL, hueShade(c.wall, 1.05), c.wall, hueShade(c.wall, 0.9), c.wallD]
    const bwid = bw / bands.length
    bands.forEach((b, i) => p.rect(Math.round(bx + i * bwid), top, Math.ceil(bwid), h, b))
  } else {
    p.rect(bx, top, side, h, c.wallL)
    p.rect(bx + side, top, bw - side * 2, h, c.wall)
    p.rect(bx + bw - side, top, side, h, c.wallD)
  }
  for (let y = top + 2; y < top + h; y += 3) p.rect(bx, y, bw, 1, rgb(0, 0, 0, 22))
  p.rect(bx + bw, top, 2, h, SHADOW)
  // cap
  p.rect(bx - 1, top, bw + 2, 3, c.trim)
  p.rect(bx - 1, top, bw + 2, 1, c.trimL)
  for (let x = bx; x < bx + bw; x += 3) p.set(x, top + 3, c.trimD)
  const wy = top + 5
  const wh = h - 9
  win(c, bx + side + 1, wy, bw - side * 2 - 2, wh, { arch: arched, frame: c.trim, bars: 'sash' })
  win(c, bx + 1, wy, side - 2, wh, { frame: c.trim, bars: 'sash', deco: false, sill: false, glass: hueShade(GLASS, 1.15), arch: arched && !round })
  win(c, bx + bw - side + 1, wy, side - 2, wh, { frame: c.trimD, bars: 'sash', deco: false, sill: false, glass: hueShade(GLASS, 0.8), arch: arched && !round })
  p.rect(bx, top + h - 3, bw, 2, c.accent)
  p.rect(bx, top + h - 1, bw, 1, c.trimD)
}

function edwardian(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  roofFlat(c, { rim: c.wallL, items: [['hvac', 1], ['vent', 3], ['skylight', 3], ['chimney', 2], ['solar', 1.5], ['garden', 0.6]] })
  const tex: Texture = r.chance(0.6) ? 'siding' : 'stucco'
  wallFill(c, tex)
  if (look.mural) mural(c, 2, H - 30, W - 4, 28)
  const bays = cols >= 2 ? range(cols).filter((i) => i !== look.door) : [0]
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of bays) {
      const bx = b * TILE + 2
      const bw = TILE - 4
      p.rect(bx, top, 5, 20, c.wallL)
      p.rect(bx + 5, top, bw - 10, 20, c.wall)
      p.rect(bx + bw - 5, top, 5, 20, hueShade(c.wall, 0.72))
      p.rect(bx + bw, top, 2, 20, SHADOW_D)
      p.rect(bx - 1, top, bw + 2, 2, c.trim)
      p.rect(bx - 1, top, bw + 2, 1, c.trimL)
      win(c, bx + 6, top + 6, bw - 12, 11, { bars: 'sash', hood: true })
      win(c, bx + 1, top + 6, 3, 11, { bars: 'sash', deco: false, sill: false, glass: hueShade(GLASS, 1.15) })
      win(c, bx + bw - 4, top + 6, 3, 11, { bars: 'sash', deco: false, sill: false, glass: hueShade(GLASS, 0.8) })
      p.rect(bx, top + 18, bw, 2, c.trim)
    }
    if (cols >= 2) win(c, doorX(c) + 9, top + 6, 14, 11, { bars: 'cross', hood: true })
    p.rect(0, top + 19, W, 1, c.trimD)
  }
  // pilasters between columns
  for (let i = 0; i <= cols; i++) {
    const x = Math.min(W - 3, Math.max(0, i * TILE - 1))
    p.rect(x, T + 6, 2, c.F - 8, c.trim)
    p.rect(x, T + 6, 1, c.F - 8, c.trimL)
  }
  if (look.shop) shopFront(c, 0, W, { sign: look.sign })
  else {
    for (const b of bays) {
      if (look.garage && b === bays[0] && cols >= 2) garageDoor(c, b * TILE + 3, TILE - 6, r.chance(0.5) ? 'wood' : 'panel')
      else win(c, b * TILE + 8, H - 23, 16, 14, { bars: 'cross', hood: true })
    }
    door(c, { kind: 'panel', hood: 'flat', lamp: r.chance(0.6) })
  }
  cornice(c, 0, T, W, 5, 'bracket')
  edges(c)
}

function sunset(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  roofFlat(c, { rim: c.wallL, items: [['vent', 3], ['skylight', 2], ['solar', 2], ['dish', 1], ['chimney', 0.5]] })
  // false-front parapet: flat, Mission curve or stepped
  const prof = r.int(0, 2)
  const ph = Math.min(T - 2, 8)
  if (prof === 1) {
    p.ellipse(W / 2, T, W * 0.28, ph, c.wall)
    p.ellipse(W / 2, T - 1, W * 0.28 - 1, ph - 1, c.wallL)
  } else if (prof === 2) {
    p.rect(Math.round(W * 0.25), T - ph + 3, Math.round(W * 0.5), ph - 2, c.wall)
    p.rect(Math.round(W * 0.35), T - ph, Math.round(W * 0.3), ph, c.wall)
    p.rect(Math.round(W * 0.35), T - ph, Math.round(W * 0.3), 1, c.wallL)
    p.rect(Math.round(W * 0.25), T - ph + 3, Math.round(W * 0.5), 1, c.wallL)
  }
  wallFill(c, 'stucco')
  if (look.mural) mural(c, 2, T + 6, W - 4, c.F - 34)
  const tileTop = r.chance(0.6)
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    // the big picture window of the living room
    const x0 = 5
    const x1 = W - 5
    const pw = x1 - x0
    const side = Math.max(4, Math.floor(pw / 5))
    p.rect(x0 - 2, top + 2, pw + 4, 16, c.trim)
    p.rect(x0 - 2, top + 2, pw + 4, 1, c.trimL)
    win(c, x0, top + 4, side, 12, { bars: 'cross', sill: false, frame: c.trim, deco: false })
    win(c, x0 + side, top + 4, pw - side * 2, 12, { bars: 'none', sill: false, frame: c.trim })
    win(c, x1 - side, top + 4, side, 12, { bars: 'cross', sill: false, frame: c.trim, deco: false })
    p.rect(x0 - 3, top + 17, pw + 6, 2, c.trimL)
    p.rect(x0 - 3, top + 19, pw + 6, 1, SHADOW)
    if (k === floors - 1 && tileTop) tileStrip(c, x0 - 4, top - 2, pw + 8)
  }
  // ornament: a stucco medallion or a little iron grille
  if (floors > 1 && cols >= 2 && r.chance(0.5)) {
    const mx = W - 9
    p.disc(mx, T + 4, 3, c.wallL)
    p.disc(mx, T + 4, 1.5, c.accent)
  }
  // ground: garage and an arched entry
  if (look.garage && cols >= 2) {
    const gc = look.door === 0 ? 1 : 0
    garageDoor(c, gc * TILE + 2, TILE - 4, r.pick(['panel', 'wood', 'panel'] as const))
  } else if (cols >= 2) {
    for (const b of range(cols)) if (b !== look.door) win(c, b * TILE + 7, H - 22, 18, 12, { bars: 'grid' })
  }
  if (look.shop) shopFront(c, 0, W, { sign: look.sign })
  // the arched entry recess, tiled, with the door set back
  const dx = doorX(c)
  p.ellipse(dx + 16, H - 22, 12, 7, c.trim)
  p.rect(dx + 4, H - 22, 24, 21, c.trim)
  p.ellipse(dx + 16, H - 22, 10, 6, hueShade(c.wall, 0.5))
  p.rect(dx + 6, H - 22, 20, 21, hueShade(c.wall, 0.5))
  door(c, { kind: 'panel', hood: 'none', step: true, transom: false, lamp: true, h: 20 })
  if (!tileTop || floors === 1) tileStrip(c, dx + 2, H - 33, 28)
  edges(c)
}

function marina(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  hipRoof(c, 0, W, 0, T, true)
  if (T > 24 && r.chance(0.6)) roofItem(c, 'chimney', r.int(4, W - 12), 3)
  wallFill(c, 'stucco')
  if (look.mural) mural(c, 2, T + 6, W - 4, c.F - 34)
  const frame = hex(r.pick(['#5a3a22', '#f2ead8', '#2a3a3a']))
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of range(cols)) {
      const wide = b !== look.door || cols === 1
      const w = wide ? 18 : 12
      win(c, b * TILE + (TILE - w) / 2, top + 2, w, 15, { arch: true, bars: wide ? 'cross' : 'v', frame })
      if (b !== look.door && k === 1 && r.chance(0.6)) {
        // wrought-iron balconette
        const bx = b * TILE + (TILE - w) / 2 - 2
        const by = top + 14
        p.rect(bx, by, w + 4, 1, IRON)
        p.rect(bx, by + 4, w + 4, 1, IRON)
        for (let x = bx; x < bx + w + 4; x += 2) p.rect(x, by + 1, 1, 3, IRON)
        p.rect(bx, by + 5, w + 4, 1, SHADOW)
      }
    }
  }
  // the tile eave across the top
  tileStrip(c, 0, T, W, c.roof)
  if (look.shop) shopFront(c, 0, W, { sign: look.sign })
  else {
    for (const b of range(cols)) {
      if (b === look.door) continue
      if (look.garage) garageDoor(c, b * TILE + 3, TILE - 6, 'wood')
      else win(c, b * TILE + 7, H - 24, 18, 15, { arch: true, bars: 'grid', frame })
    }
    const dx = doorX(c)
    p.ellipse(dx + 16, H - 21, 11, 8, hueShade(c.wall, 0.82))
    p.rect(dx + 5, H - 21, 22, 20, hueShade(c.wall, 0.82))
    p.ellipse(dx + 16, H - 21, 9, 6, hex('#a8553a'))
    door(c, { kind: 'wood', color: hex('#6b4a2e'), frame: hueShade(c.wall, 0.82), hood: 'none', transom: false, lamp: true })
  }
  edges(c)
}

const APT_NAMES = ['THE ALDEN', 'EL CAPITAN', 'THE GRANADA', 'BAYVIEW ARMS', 'LE MONTREUX', 'THE ASTRID', 'CASA BELLA', 'THE MERIDIAN']

function apartment(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  const brick = r.chance(0.55)
  roofFlat(c, { rim: brick ? hex('#c8bca8') : c.wallL, items: [['hvac', 2], ['vent', 3], ['bulkhead', 2], ['tank', 0.8], ['dish', 1.5], ['garden', 0.8], ['solar', 1]] })
  const base = brick ? mix(hex(r.pick(BRICK_REDS)), c.wall, 0.2) : c.wall
  wallFill(c, brick ? 'brick' : 'stucco', 0, T, W, c.F, base)
  if (look.mural) mural(c, 3, T + 8, Math.min(W - 6, 40), c.F - 40)
  const lintel = brick ? hex('#d8cfbb') : c.trim
  const bayed = !brick && r.chance(0.5)
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of range(cols)) {
      const bx = b * TILE
      if (bayed && b !== look.door) {
        p.rect(bx + 2, top, 4, 20, hueShade(base, 1.1))
        p.rect(bx + 26, top, 4, 20, hueShade(base, 0.82))
        p.rect(bx + 30, top, 1, 20, SHADOW)
        win(c, bx + 7, top + 4, 18, 13, { bars: 'cross', frame: c.trim })
        p.rect(bx + 2, top, 28, 2, c.trim)
      } else {
        for (const wx of [bx + 4, bx + 18]) {
          p.rect(wx - 1, top + 2, 12, 2, lintel)
          win(c, wx, top + 4, 10, 13, { bars: 'sash', frame: brick ? hex('#e8e2d2') : c.trim })
        }
      }
    }
  }
  // fire escape zig-zag on one or two columns
  if (floors >= 3) {
    const fc = cols === 1 ? 0 : look.door === 0 ? 1 : 0
    const span = cols >= 4 ? 2 : 1
    const fx = fc * TILE + 1
    const fw = span * TILE - 2
    for (let k = 1; k < floors; k++) {
      const y = storeyTop(c, k) + 18
      p.rect(fx, y, fw, 2, IRON)
      p.rect(fx, y + 2, fw, 1, SHADOW)
      p.rect(fx, y - 7, fw, 1, IRON)
      for (let x = fx; x < fx + fw; x += 3) p.rect(x, y - 6, 1, 6, IRON)
      p.rect(fx, y - 7, 1, 8, IRON)
      p.rect(fx + fw - 1, y - 7, 1, 8, IRON)
      if (k < floors - 1) {
        const up = storeyTop(c, k + 1) + 18
        const left = k % 2 === 1
        const ax = left ? fx + 3 : fx + fw - 12
        p.line(ax, y, ax + 9 * (left ? 1 : -1) + (left ? 0 : 9), up, IRON)
        p.line(ax + 2, y, ax + 2 + 9 * (left ? 1 : -1) + (left ? 0 : 9), up, IRON)
      }
    }
    // the drop ladder stops short of the sidewalk
    p.rect(fx + fw - 6, storeyTop(c, 1) + 20, 1, 6, IRON)
    p.rect(fx + fw - 3, storeyTop(c, 1) + 20, 1, 6, IRON)
    for (let y = storeyTop(c, 1) + 21; y < storeyTop(c, 1) + 26; y += 2) p.rect(fx + fw - 6, y, 4, 1, IRON)
  }
  // ground floor
  const name = look.sign ?? r.pick(APT_NAMES)
  if (look.shop) {
    const dc = look.door
    if (dc > 0) shopFront(c, 0, dc * TILE, { sign: undefined })
    if (dc < cols - 1) shopFront(c, (dc + 1) * TILE, W, { sign: undefined })
    p.rect(doorX(c), H - 28, TILE, 28, base)
  } else
    for (const b of range(cols)) {
      if (b === look.door) continue
      for (const wx of [b * TILE + 4, b * TILE + 18]) {
        win(c, wx, H - 23, 10, 14, { bars: 'sash', frame: brick ? hex('#e8e2d2') : c.trim })
        for (let x = wx + 1; x < wx + 10; x += 2) p.rect(x, H - 22, 1, 12, IRON)
      }
    }
  // entry with a canopy and the building's name
  const dx = doorX(c)
  p.rect(dx + 3, H - 28, 26, 27, hueShade(lintel, 0.9))
  door(c, { kind: 'glass', color: hex('#3a2c22'), frame: lintel, transom: true, step: true, lamp: false, h: 20 })
  const canopy = hex(look.awning ?? r.pick(['#2a3a5a', '#6a2a2a', '#2a4a3a', '#1f1f24']))
  p.rect(dx + 1, H - 30, 30, 4, canopy)
  p.rect(dx + 1, H - 30, 30, 1, hueShade(canopy, 1.3))
  p.rect(dx + 1, H - 26, 30, 1, SHADOW_D)
  sign(c, name, dx + 16, H - 41, hueShade(lintel, 0.95), hex('#3a2c22'), undefined, Math.max(30, W - 8))
  cornice(c, 0, T, W, 6, brick ? 'dentil' : 'bracket', brick ? hex('#d8cfbb') : c.trim)
  for (const lx of [dx - 1, dx + 30]) {
    p.rect(lx, H - 22, 2, 4, GOLD)
    c.glow.push((g) => g.rect(lx, H - 22, 2, 4, hex('#fff0b0')))
  }
  edges(c, 0, W, T, base)
}

const SHOP_SIGNS = ['BLUE BEAKER', 'PHILS', 'TAQUERIA', 'BURRITO', 'BOBA', 'PHO', 'DIM SUM', 'BAGELS', 'VINYL', 'BOOKS', 'WINE BAR', 'TACOS', 'NOODLES', 'PIZZA', 'LAUNDRY', 'CORNER STORE', 'TOAST $9']

function storefront(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  roofFlat(c, { rim: c.wallL, items: [['hvac', 2], ['vent', 3], ['skylight', 1.5], ['solar', 1], ['garden', 0.8]] })
  const text = look.sign ?? r.pick(SHOP_SIGNS)
  const tex: Texture = r.chance(0.5) ? 'stucco' : r.chance(0.5) ? 'siding' : 'brick'
  wallFill(c, tex)
  if (look.mural) mural(c, 2, T + 6, W - 4, Math.max(10, c.F - 40))
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of range(cols)) {
      if (r.chance(0.5) || k > 1) {
        for (const wx of [b * TILE + 4, b * TILE + 18]) win(c, wx, top + 2, 10, 12, { bars: 'sash', hood: true })
      } else {
        const bx = b * TILE + 3
        p.rect(bx, top, 4, 17, c.wallL)
        p.rect(bx + 22, top, 4, 17, c.wallD)
        win(c, bx + 5, top + 2, 16, 12, { bars: 'cross' })
        p.rect(bx, top, 26, 2, c.trim)
        p.rect(bx + 26, top, 2, 17, SHADOW)
      }
    }
  }
  if (floors === 1) {
    // a false front rises above the roof line and carries the sign
    const fh = Math.min(T - 2, 12)
    p.rect(0, T - fh, W, fh + 1, c.wall)
    p.rect(0, T - fh, W, 2, c.trim)
    p.rect(0, T - fh, W, 1, c.trimL)
    sign(c, text, W / 2, T - fh + 3, hex('#2a2430'), hex('#f4e8c8'), hex(r.pick(['#ffd36a', '#ff7aa8', '#7ae0ff'])), W - 4)
    shopFront(c, 0, W, {})
  } else {
    shopFront(c, 0, W, {})
    sign(c, text, W / 2, H - 37, hex(r.pick(['#2a2430', '#1f3a2f', '#5a1f24', '#e8e2d2'])), hex('#f4e8c8'), hex(r.pick(['#ffd36a', '#ff7aa8', '#7ae0ff'])), W - 6)
    cornice(c, 0, T, W, 5, 'dentil')
  }
  edges(c)
}

const GHOST_SIGNS = ['STEAM BEER', 'DRY GOODS', 'IRONWORKS', 'COFFEE & SPICE', 'PRINTING CO', 'MILLS & SONS', 'CANNERY', 'HARDWARE']
const STARTUPS = ['SYNERGIZE', 'DISRUPTLY', 'NEXTPIVOT', 'UBERFOR X', 'BLOCKBUDDY', 'LLAMAOPS', 'VIBECODE', 'HYPERSCALE', 'PIVOTAL.AI', 'ZEROTOONE']

function warehouse(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  const deck = r.chance(0.5)
  const boxes = roofFlat(c, { rim: hex('#b8a890'), items: [['hvac', 3], ['vent', 2], ['skylight', 3], ['tank', 0.6]], n: Math.max(1, Math.round((W * T) / 900)) })
  if (deck && T >= 30) {
    const at = spot(c, boxes, 24, 12, 4, W - 4, 4, T - 4)
    if (at) {
      roofItem(c, 'deck', at[0], at[1])
      roofItem(c, 'lights', at[0], at[1] - 1)
    }
  }
  const brick = mix(hex(r.pick(BRICK_REDS)), c.wall, 0.25)
  wallFill(c, 'brick', 0, T, W, c.F, brick)
  if (look.mural) mural(c, 3, H - 28 - 20 * Math.min(2, floors - 1) + 2, W - 6, 20 * Math.min(2, floors - 1) + 22)
  const steel = hex(r.pick(['#2a3a3a', '#3a2a2a', '#2a2c30', '#4a5a4a']))
  // piers between bays
  for (let i = 0; i <= cols; i++) {
    const x = Math.min(W - 4, Math.max(0, i * TILE - 2))
    p.rect(x, T, 4, c.F, hueShade(brick, 1.08))
    p.rect(x, T, 1, c.F, hueShade(brick, 1.2))
    p.rect(x + 3, T, 1, c.F, hueShade(brick, 0.8))
  }
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of range(cols)) {
      const wx = b * TILE + 5
      // segmental arch of headers
      p.ellipse(wx + 11, top + 4, 13, 4, hueShade(brick, 1.18))
      for (let x = wx - 1; x < wx + 23; x += 2) p.set(x, top + 1, hueShade(brick, 0.75))
      win(c, wx, top + 3, 22, 14, { bars: 'grid', frame: steel, arch: false, deco: r.chance(0.3) })
    }
  }
  // the faded painted sign on the top storey, or on the parapet
  if (floors >= 2) {
    const words = look.sign && !look.mural ? r.pick(GHOST_SIGNS) : r.pick(GHOST_SIGNS)
    const tw = Math.min(W - 8, textWidth(words))
    const sy = T + 2
    p.rect(Math.round((W - tw) / 2) - 3, sy, tw + 6, 9, rgb(230, 220, 190, 70))
    p.text(words.slice(0, Math.floor((W - 8 + 1) / 4)), Math.round((W - tw) / 2), sy + 2, rgb(240, 232, 210, 150))
  }
  // ground: loading door, dock, and a glass startup entrance
  const load = cols >= 2 ? range(cols).filter((b) => b !== look.door) : []
  for (const b of load) {
    if (b === load[0] && (look.garage || r.chance(0.7))) {
      garageDoor(c, b * TILE + 4, TILE - 8, r.chance(0.5) ? 'roll' : 'wood', r.chance(0.5) ? hex('#6a7a6a') : undefined)
      p.rect(b * TILE + 2, H - 4, TILE - 4, 3, hex('#9a968e'))
      p.rect(b * TILE + 2, H - 4, TILE - 4, 1, hex('#b8b4ac'))
      p.rect(b * TILE + 3, H - 12, 2, 4, IRON)
      p.rect(b * TILE + TILE - 5, H - 12, 2, 4, IRON)
    } else {
      p.ellipse(b * TILE + 16, H - 22, 12, 4, hueShade(brick, 1.18))
      win(c, b * TILE + 5, H - 22, 22, 15, { bars: 'grid', frame: steel })
    }
  }
  if (look.shop) shopFront(c, doorX(c), doorX(c) + TILE, { sign: look.sign, awning: null })
  else {
    door(c, { kind: 'glass', color: steel, frame: steel, transom: true, step: true, h: 21 })
    const name = look.sign ?? r.pick(STARTUPS)
    sign(c, name, doorX(c) + 16, H - 37, hex('#f4f2ee'), hex('#26262c'), hex('#ffffff'), Math.max(W - 8, 28))
  }
  cornice(c, 0, T, W, 4, 'dentil', hex('#b8a890'))
  edges(c, 0, W, T, brick)
}

function industrial(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  // a ribbed metal roof, ribs running front to back
  const roof = c.roof
  p.rect(0, 0, W, T, roof)
  for (let x = 1; x < W; x += 4) {
    p.rect(x, 0, 1, T, hueShade(roof, 1.2))
    p.rect(x + 2, 0, 1, T, hueShade(roof, 0.82))
  }
  for (let i = 0; i < Math.max(1, Math.floor(W / 40)); i++) {
    const x = r.int(4, W - 14)
    const y = r.int(3, Math.max(3, T - 12))
    if (T > 16) roofItem(c, r.pick(['vent', 'skylight', 'hvac'] as const), x, y)
  }
  p.rect(0, T - 2, W, 2, hueShade(roof, 0.65))
  wallFill(c, 'corrugated')
  // rust streaks
  for (let i = 0; i < Math.round(W / 20); i++) {
    const x = r.int(2, W - 4)
    const y = T + r.int(0, Math.max(1, c.F - 20))
    p.rect(x, y, r.int(1, 3), r.int(4, 14), rgb(140, 70, 40, 70))
  }
  // clerestory windows high up
  for (let x = 4; x < W - 10; x += 12) win(c, x, T + 4, 9, 5, { bars: 'v', frame: hex('#4a4e54'), deco: false, sill: false, lit: 0.2 })
  if (floors >= 2)
    for (let k = 1; k < floors - 1; k++) for (let x = 4; x < W - 10; x += 12) win(c, x, storeyTop(c, k) + 6, 9, 6, { bars: 'v', frame: hex('#4a4e54'), deco: false, lit: 0.2 })
  for (const b of range(cols)) {
    if (b === look.door) continue
    garageDoor(c, b * TILE + 3, TILE - 6, 'roll', hex(r.pick(['#a8adb3', '#c8a040', '#6a8a9a', '#b84a3a'])))
  }
  door(c, { kind: 'steel', color: hex('#5a6470'), frame: hex('#4a4e54'), transom: false, step: false, h: 22 })
  const name = look.sign ?? r.pick(['BAY METALS', 'PIER 70 SUPPLY', 'DOGPATCH AUTO', 'MISSION BAY ICE', 'GIGA PALLETS', 'SOMA SALVAGE'])
  sign(c, name, W / 2, H - 39, hex('#e8e2d2'), hex('#2a3a5a'), undefined, W - 8)
  p.rect(0, T, W, 2, hueShade(c.wall, 0.6))
  p.rect(0, T + 2, W, 1, SHADOW)
  edges(c)
}

/** A curtain wall: sky reflection, drifting cloud, glare, mullions and spandrels; whole floors lit at night. */
function curtainWall(c: Ctx, x0: number, x1: number, y0: number, y1: number, tint: Color, frame: Color, step = 8, floorH = 20): void {
  const { p, r } = c
  const w = x1 - x0
  const h = y1 - y0
  p.gradV(x0, y0, w, h, hueShade(tint, 1.3), hueShade(tint, 0.78), 5)
  // a cloud or two in the reflection
  for (let i = 0; i < Math.max(1, Math.round(h / 120)); i++) {
    const cx = x0 + r.int(0, w)
    const cy = y0 + r.int(4, Math.max(5, Math.floor(h * 0.6)))
    for (let k = 0; k < 3; k++) {
      const ex = cx + (k - 1) * 6
      const rx = 7 - Math.abs(k - 1) * 2
      for (let yy = Math.max(y0, cy - 3); yy < Math.min(y1, cy + 3); yy++) {
        const dy = (yy - cy) / 3
        const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx
        const a = Math.max(x0, Math.round(ex - half))
        const b = Math.min(x1, Math.round(ex + half))
        if (b > a) p.rect(a, yy, b - a, 1, rgb(255, 255, 255, 70))
      }
    }
  }
  // diagonal glare
  for (let i = 0; i < 2; i++) {
    const bx = x0 + r.int(0, w)
    const bw = r.int(3, 8)
    for (let yy = y0; yy < y1; yy++) {
      const xs = Math.round(bx + (yy - y0) * 0.5) % (w + 40)
      const a = Math.max(x0, x0 + xs - 20)
      const b = Math.min(x1, x0 + xs - 20 + bw)
      if (b > a) p.rect(a, yy, b - a, 1, rgb(255, 255, 255, 36))
    }
  }
  // the neighbours reflected at the bottom
  for (let x = x0; x < x1; ) {
    const bw = r.int(6, 16)
    const bh = r.int(6, Math.max(7, Math.floor(h * 0.25)))
    p.rect(x, y1 - bh, Math.min(bw, x1 - x), bh, rgb(20, 30, 50, 40))
    x += bw + r.int(0, 6)
  }
  const spandrel = hueShade(tint, 0.6)
  for (let yy = y1 - floorH; yy >= y0; yy -= floorH) {
    p.rect(x0, yy, w, 3, spandrel)
    p.rect(x0, yy, w, 1, frame)
  }
  for (let x = x0 + step - 1; x < x1; x += step) p.rect(x, y0, 1, h, frame)
  // night: floors lit, with a few dark panes
  for (let yy = y1 - floorH; yy >= y0 - floorH + 4; yy -= floorH) {
    if (!r.chance(c.lit + 0.15)) continue
    const col = r.pick(OFFICE_LIT)
    const panes: number[] = []
    for (let x = x0; x < x1; x += step) if (r.chance(0.82)) panes.push(x)
    const top = Math.max(y0, yy + 3)
    const bot = yy + floorH
    c.glow.push((g) => {
      for (const x of panes) g.rect(x, top, Math.min(step - 1, x1 - x), bot - top, col)
    })
  }
}

const OFFICE_NAMES = ['SYNERGIZE', 'GROWTHLY', 'NEXUS AI', 'CLOUDSTACK', 'DATAMINE', 'OPENBRAIN', 'METAVERSA', 'HYPERLOOP', 'SELLFORCE', 'FINTECHLY']

function glass(c: Ctx): void {
  const { p, r, W, H, T, look } = c
  const items: [RoofItem, number][] = [['hvac', 3], ['vent', 1], ['solar', 2], ['garden', 1.5], ['bulkhead', 1.5]]
  roofFlat(c, { rim: hex('#c8ccd2'), surface: hex('#8a8e94'), items })
  const tint = c.wall
  const frame = hueShade(c.trim, 0.9)
  curtainWall(c, 0, W, T, H - 28, tint, frame, r.pick([6, 8, 8, 10]))
  // lobby: tall glass, a canopy with the logo
  const lobby = hex('#2a3a4a')
  p.rect(0, H - 28, W, 28, lobby)
  for (let x = 4; x < W; x += 10) {
    p.rect(x, H - 26, 8, 24, hex('#5a7a90'))
    p.rect(x, H - 26, 8, 6, hex('#7a9ab0'))
    p.set(x + 6, H - 25, GLINT)
  }
  c.glow.push((g) => {
    for (let x = 4; x < W; x += 10) g.rect(x, H - 20, 8, 18, rgb(255, 236, 190, 170))
  })
  door(c, { kind: 'glass', color: hex('#c8ccd2'), frame: hex('#c8ccd2'), transom: false, step: false, h: 22 })
  p.rect(0, H - 29, W, 3, hex('#d8dce0'))
  p.rect(0, H - 29, W, 1, hex('#f0f2f4'))
  p.rect(0, H - 26, W, 1, SHADOW_D)
  const name = look.sign ?? r.pick(OFFICE_NAMES)
  sign(c, name, doorX(c) + 16, H - 39, hex('#1f2228'), hex('#e8f0ff'), hex('#9fd0ff'), Math.max(30, W - 6))
  p.rect(0, T, W, 2, frame)
  p.rect(0, T, 1, c.F, hueShade(frame, 0.7))
  p.rect(W - 1, T, 1, c.F, hueShade(frame, 0.6))
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 200))
}

function tower(c: Ctx): void {
  const { p, r, W, H, T, look, floors } = c
  const stone = r.chance(0.5)
  const crown = r.pick(['flat', 'pyramid', 'deco'] as const)
  const inset = Math.max(4, Math.round(W * 0.1))
  const setK = Math.max(2, floors - r.int(3, 6))
  const setY = storeyTop(c, setK) + 20
  // the setback terraces: the lower roof seen from above on both sides of the upper shaft
  const terraceH = Math.min(14, Math.max(4, T))
  const items: [RoofItem, number][] = [['hvac', 3], ['bulkhead', 2], ['dish', 1], ['vent', 1]]
  const body = c.wall
  // roof of the upper shaft: a flat roof with a helipad, a copper pyramid, or Art Deco steps
  if (crown === 'flat') {
    roofFlat(c, { x0: inset, x1: W - inset, rim: stone ? c.wallL : hex('#c8ccd2'), surface: hex('#7a7e84'), items, n: Math.max(1, Math.round(((W - inset * 2) * T) / 1200)) })
    const hx = Math.round(W / 2)
    const hy = Math.round(T / 2)
    const rr = Math.min(10, (W - inset * 2) / 4, T / 3)
    if (rr >= 6) {
      p.disc(hx, hy, rr, hex('#5a5e64'))
      p.disc(hx, hy, rr - 1, hex('#3a3e44'))
      p.rect(hx - 3, hy - 4, 1, 9, hex('#f4f2ee'))
      p.rect(hx + 3, hy - 4, 1, 9, hex('#f4f2ee'))
      p.rect(hx - 3, hy, 7, 1, hex('#f4f2ee'))
    }
    p.rect(Math.round(W / 2) + 6, 2, 1, Math.max(2, T - 8), hex('#c8ccd2'))
    c.glow.push((g) => g.set(Math.round(W / 2) + 6, 2, hex('#ff3a3a')))
  } else if (crown === 'pyramid') {
    const cop = hex(r.pick(['#5a8a7a', '#6e6c6a', '#8a6a4a']))
    hipRoof(c, inset, W - inset, 0, T, false, cop, true)
    const ax = Math.round(W / 2)
    const ay = Math.round(T * 0.42)
    p.rect(ax, Math.max(0, ay - 10), 1, 10, hex('#c8ccd2'))
    c.glow.push((g) => g.set(ax, Math.max(0, ay - 10), hex('#ff3a3a')))
  } else {
    let x0 = inset
    let x1 = W - inset
    let y0 = 0
    let tone = 1.0
    for (let i = 0; i < 4 && x1 - x0 > 8; i++) {
      const y1 = i === 0 ? T : y0 + Math.round((T - 4) * 0.55)
      p.rect(x0, y0, x1 - x0, y1 - y0, hueShade(body, 1.12 * tone))
      p.rect(x0, y0, x1 - x0, 1, hueShade(body, 1.3 * tone))
      p.rect(x0, y0, 1, y1 - y0, hueShade(body, 1.25 * tone))
      p.rect(x1 - 1, y0, 1, y1 - y0, hueShade(body, 0.8))
      // the next tier's front face
      const nx0 = x0 + 5
      const nx1 = x1 - 5
      const fy = y0 + Math.round((y1 - y0) * 0.55)
      if (i < 3 && nx1 - nx0 > 8) {
        p.rect(nx0, fy - 1, nx1 - nx0, 5, hueShade(body, 0.92))
        for (let x = nx0 + 1; x < nx1 - 1; x += 3) p.rect(x, fy, 1, 4, hueShade(body, 0.7))
        p.rect(nx0, fy + 4, nx1 - nx0, 1, SHADOW)
        const lx = nx0
        const lw = nx1 - nx0
        const ly = fy - 1
        c.glow.push((g) => g.rect(lx, ly, lw, 1, rgb(255, 228, 170, 210)))
      }
      x0 = nx0
      x1 = nx1
      y0 = Math.max(0, fy - Math.round((y1 - y0) * 0.5))
      tone *= 1.02
    }
    const ax = Math.round(W / 2)
    p.rect(ax, 0, 1, Math.max(2, y0 + 4), GOLD)
  }
  const frame = stone ? hueShade(body, 1.1) : hueShade(c.trim, 0.9)
  // lower shaft (full width) and upper shaft (inset)
  const paintShaft = (x0: number, x1: number, y0: number, y1: number) => {
    if (stone) {
      p.rect(x0, y0, x1 - x0, y1 - y0, body)
      p.noise(x0, y0, x1 - x0, y1 - y0, 0.05, look.seed)
      for (let yy = y1 - 20; yy >= y0 - 19; yy -= 20)
        for (let x = x0 + 3; x < x1 - 5; x += 7) {
          const wy = Math.max(y0, yy + 4)
          const wh = Math.min(12, yy + 16 - wy)
          if (wh > 2) win(c, x, wy, 4, wh, { bars: 'none', frame: hueShade(body, 0.75), deco: false, sill: false, lit: c.lit * 0.9 })
        }
      for (let x = x0 + 2; x < x1 - 2; x += 7) p.rect(x, y0, 1, y1 - y0, hueShade(body, 1.15))
    } else curtainWall(c, x0, x1, y0, y1, body, frame, 6)
    p.rect(x0, y0, 1, y1 - y0, hueShade(body, 1.2))
    p.rect(x1 - 1, y0, 1, y1 - y0, hueShade(body, 0.6))
    p.rect(x1 - 3, y0, 2, y1 - y0, rgb(0, 0, 0, 40))
  }
  paintShaft(0, W, setY, H - 32)
  paintShaft(inset, W - inset, T, setY - 3)
  // side terraces
  for (const [x0, x1] of [
    [0, inset],
    [W - inset, W],
  ] as const) {
    clr(p, x0, 0, x1 - x0, setY - 3)
    p.rect(x0, setY - 3 - terraceH, x1 - x0, terraceH, hex('#7a7e84'))
    p.rect(x0, setY - 3 - terraceH, x1 - x0, 2, frame)
    if (x1 - x0 >= 6 && terraceH >= 6) {
      p.ellipse((x0 + x1) / 2, setY - 3 - terraceH / 2, (x1 - x0) / 2 - 1, terraceH / 3, LEAF[1]!)
      p.set(Math.round((x0 + x1) / 2) - 1, Math.round(setY - 3 - terraceH / 2) - 1, LEAF[2]!)
    }
  }
  p.rect(0, setY - 3, W, 3, frame)
  p.rect(0, setY - 3, W, 1, hueShade(frame, 1.2))
  p.rect(inset, setY, W - inset * 2, 1, SHADOW)
  const cw = W - inset * 2
  p.rect(inset, T, cw, 2, frame)
  // the granite base and the lobby
  const granite = hex(r.pick(['#4a4448', '#6a5e58', '#3a3e44']))
  p.rect(0, H - 32, W, 32, granite)
  p.rect(0, H - 32, W, 2, hueShade(granite, 1.3))
  for (let x = 3; x < W - 8; x += 12) {
    p.rect(x, H - 27, 9, 25, hex('#3a4a5a'))
    p.rect(x, H - 27, 9, 7, hex('#5a7088'))
    p.set(x + 7, H - 26, GLINT)
    const gx = x
    c.glow.push((g) => g.rect(gx, H - 20, 9, 18, rgb(255, 232, 180, 180)))
  }
  door(c, { kind: 'double', color: hex('#c8a860'), frame: hueShade(granite, 1.4), transom: false, step: false, h: 23 })
  const name = look.sign ?? r.pick(['ONE MARKET ST', '555 CALIFORNIA', '101 SPEAR', 'BAY TOWER', 'EMBARCADERO 4', 'MONEY PLAZA'])
  sign(c, name, W / 2, H - 42, granite, hex('#e8d8a8'), hex('#ffe8a8'), W - 6)
  p.rect(0, H - 1, W, 1, rgb(30, 26, 36, 200))
}

function stoneStyle(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  // balustrade parapet and a skylight
  roofFlat(c, { rim: c.wallL, items: [['skylight', 3], ['hvac', 2], ['vent', 1], ['garden', 0.5]] })
  wallFill(c, 'stone')
  // rusticated ground floor
  const rus = hueShade(c.wall, 0.95)
  p.rect(0, H - 28, W, 28, rus)
  for (let y = H - 25; y < H - 2; y += 4) {
    p.rect(0, y, W, 1, hueShade(c.wall, 0.7))
    p.rect(0, y + 1, W, 1, hueShade(c.wall, 1.12))
  }
  // giant order columns over the upper floors
  const upper = floors - 1
  if (upper > 0) {
    const y0 = T + 9
    const y1 = H - 28
    for (let i = 0; i <= cols * 2; i++) {
      const x = Math.min(W - 6, Math.max(0, i * 16 - 3))
      p.rect(x + 1, y0, 5, y1 - y0, c.wallL)
      p.rect(x + 1, y0, 1, y1 - y0, hueShade(c.wall, 1.25))
      p.rect(x + 3, y0, 1, y1 - y0, hueShade(c.wall, 0.88))
      p.rect(x + 5, y0, 1, y1 - y0, hueShade(c.wall, 0.75))
      p.rect(x + 6, y0, 1, y1 - y0, SHADOW)
      p.rect(x, y0, 7, 3, c.trimL)
      p.set(x, y0 + 3, c.trimD)
      p.set(x + 6, y0 + 3, c.trimD)
      p.rect(x, y1 - 3, 7, 3, c.trim)
    }
    for (let k = 1; k < floors; k++) {
      const top = storeyTop(c, k)
      for (let i = 0; i < cols * 2; i++) {
        const x = i * 16 + 5
        if (x + 7 > W - 3) continue
        win(c, x, top + 3, 6, 14, { arch: k === floors - 1, bars: 'sash', frame: hueShade(c.wall, 0.8), lit: c.lit * 0.8 })
      }
    }
  }
  // entablature with the name, and the cornice
  const name = look.sign ?? r.pick(['BANK OF THE BAY', 'HOTEL FRANCISCAN', 'PACIFIC TRUST', 'EXCHANGE', 'MERCHANTS BANK', 'THE PALACE'])
  p.rect(0, T + 3, W, 7, c.trim)
  p.text(name.slice(0, Math.floor((W - 6) / 4)), Math.round((W - Math.min(W - 6, textWidth(name))) / 2), T + 4, hueShade(c.trim, 0.55))
  cornice(c, 0, T, W, 4, 'dentil')
  // balusters along the front parapet top
  for (let x = 3; x < W - 3; x += 3) {
    p.rect(x, T - 3, 2, 3, c.wallL)
    p.set(x, T - 2, hueShade(c.wall, 0.85))
  }
  p.rect(0, T - 4, W, 1, c.trimL)
  // arched windows and the bronze door
  for (const b of range(cols)) {
    if (b === look.door) continue
    win(c, b * TILE + 9, H - 25, 14, 20, { arch: true, bars: 'grid', frame: hueShade(c.wall, 0.7) })
  }
  const dx = doorX(c)
  p.ellipse(dx + 16, H - 20, 12, 9, hueShade(c.wall, 0.65))
  p.rect(dx + 4, H - 20, 24, 19, hueShade(c.wall, 0.65))
  door(c, { kind: 'double', color: hex('#8a6a3a'), frame: hueShade(c.wall, 0.65), transom: false, h: 21 })
  for (const lx of [dx + 1, dx + 28]) {
    p.rect(lx, H - 20, 3, 5, IRON)
    p.rect(lx + 1, H - 19, 1, 3, hex('#f6d77a'))
    c.glow.push((g) => g.rect(lx, H - 20, 3, 5, hex('#fff0b0')))
  }
  // a flag on the roof
  if (T > 20) {
    const fx = Math.round(W / 2)
    p.rect(fx, 4, 1, 14, hex('#c8ccd2'))
    p.rect(fx + 1, 4, 8, 5, hex('#f4f2ee'))
    p.rect(fx + 1, 8, 8, 1, hex('#b8303a'))
    p.rect(fx + 3, 5, 3, 2, hex('#6a4a2a'))
  }
  edges(c)
}

function chinatown(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  const red = hex('#b3282d')
  const green = hex('#2e7d5b')
  const gold = hex('#e0b040')
  roofFlat(c, { rim: c.wallL, items: [['tank', 1.5], ['garden', 2], ['vent', 2], ['hvac', 1], ['dish', 1]] })
  // clothesline on the roof
  if (T > 24) {
    const y = r.int(6, T - 10)
    p.hline(6, W - 6, y, hex('#d8d0c0'))
    for (let x = 8; x < W - 8; x += r.int(4, 7)) p.rect(x, y + 1, 3, 4, hex(r.pick(['#e85a6a', '#f2f0ea', '#5a8ad8', '#e8c860'])))
  }
  wallFill(c, r.chance(0.5) ? 'stucco' : 'brick', 0, T, W, c.F, c.wall)
  if (look.mural) mural(c, 3, T + 10, W - 6, Math.max(10, c.F - 44))
  for (let k = 1; k < floors; k++) {
    const top = storeyTop(c, k)
    const recessed = k % 2 === 1 && r.chance(0.7)
    if (recessed) {
      // a recessed balcony with a red railing and lanterns
      p.rect(2, top + 2, W - 4, 17, hueShade(c.wall, 0.6))
      for (const b of range(cols)) win(c, b * TILE + 6, top + 3, 20, 13, { bars: 'grid', frame: red, sill: false })
      p.rect(2, top + 12, W - 4, 1, red)
      p.rect(2, top + 17, W - 4, 2, red)
      for (let x = 3; x < W - 3; x += 4) {
        p.rect(x, top + 13, 1, 4, red)
        p.set(x + 2, top + 15, gold)
      }
    } else for (const b of range(cols)) for (const wx of [b * TILE + 4, b * TILE + 18]) win(c, wx, top + 4, 10, 12, { bars: 'cross', frame: r.chance(0.5) ? green : c.trim })
    // pagoda eave strip over each storey
    eave(c, 0, top - 1, W, green, gold)
    if (recessed)
      for (let x = 8; x < W - 4; x += 16) {
        const lx = x
        const ly = top + 4
        p.rect(lx, ly - 2, 1, 2, IRON)
        p.ellipse(lx + 0.5, ly + 2, 2.5, 3, red)
        p.rect(lx - 1, ly - 1, 3, 1, gold)
        p.rect(lx - 1, ly + 5, 3, 1, gold)
        c.glow.push((g) => {
          g.ellipse(lx + 0.5, ly + 2, 2.5, 3, hex('#ff6a4a'))
          g.set(lx, ly + 1, hex('#ffd080'))
        })
      }
  }
  // the top: a big green tile roof with upturned corners
  eave(c, -1, T, W + 2, green, gold, 6)
  if (T > 10) {
    p.rect(Math.round(W / 2) - 3, T - 3, 6, 3, gold)
    p.rect(Math.round(W / 2) - 1, T - 5, 2, 2, red)
  }
  // shop on the ground floor with a red sign
  shopFront(c, 0, W, { awning: hex(look.awning ?? (r.chance(0.5) ? '#b3282d' : '#2e7d5b')) })
  const name = look.sign ?? r.pick(['DIM SUM', 'GOLDEN DRAGON', 'TEA HOUSE', 'JADE MARKET', 'LUCKY BAKERY', 'HERBS', 'NOODLE HOUSE'])
  sign(c, name, W / 2, H - 38, red, gold, hex('#ffd060'), W - 6)
  edges(c)
}

/** A green glazed-tile eave with upturned ends (Chinatown). */
function eave(c: Ctx, x: number, y: number, w: number, green: Color, gold: Color, h = 4): void {
  const { p } = c
  p.rect(x + 2, y, w - 4, h, green)
  p.rect(x + 2, y, w - 4, 1, hueShade(green, 1.3))
  for (let xx = x + 2; xx < x + w - 2; xx += 2) p.rect(xx, y + 1, 1, h - 1, hueShade(green, 0.75))
  p.rect(x + 2, y + h - 1, w - 4, 1, gold)
  // upturned corners
  p.rect(x, y - 2, 3, 2, green)
  p.set(x, y - 3, gold)
  p.rect(x + w - 3, y - 2, 3, 2, green)
  p.set(x + w - 1, y - 3, gold)
  p.rect(x + 2, y + h, w - 4, 1, SHADOW_D)
}

function modernHouse(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  roofFlat(c, { rim: hex('#e8e6e0'), items: [['solar', 3], ['skylight', 2], ['garden', 2]] })
  const concrete = hex('#b8b4ac')
  const wood = c.wall
  // upper floors clad in cedar slats, cantilevered over a concrete ground floor
  wallFill(c, 'concrete', 0, H - 28, W, 28, concrete)
  if (floors > 1) {
    const y0 = T
    const h = c.F - 28
    p.rect(0, y0, W, h, wood)
    for (let y = y0 + 1; y < y0 + h; y += 2) p.rect(0, y, W, 1, hueShade(wood, 0.86))
    p.noise(0, y0, W, h, 0.08, look.seed)
    for (let k = 1; k < floors; k++) {
      const top = storeyTop(c, k)
      const gx = r.chance(0.5) ? 4 : Math.max(4, W - 4 - Math.round(W * 0.6))
      const gw = Math.max(16, Math.round(W * 0.6))
      win(c, gx, top + 3, Math.min(gw, W - 8), 14, { bars: 'v', frame: hex('#1f1f24'), deco: r.chance(0.4), sill: false })
    }
    p.rect(0, H - 28, W, 2, SHADOW_D)
  }
  // ground: big glass, a wood garage, a pivot door
  if (look.garage && cols >= 2) {
    const gc = look.door === 0 ? 1 : 0
    garageDoor(c, gc * TILE + 2, TILE - 4, 'wood', hueShade(wood, 1.05))
  }
  for (const b of range(cols)) {
    if (b === look.door || (look.garage && cols >= 2 && b === (look.door === 0 ? 1 : 0))) continue
    win(c, b * TILE + 4, H - 25, 24, 21, { bars: 'v', frame: hex('#1f1f24'), sill: false })
  }
  door(c, { kind: 'wood', color: hueShade(wood, 0.9), frame: hex('#1f1f24'), transom: false, step: false, h: 23 })
  // the thin roof slab
  p.rect(0, T, W, 3, c.trim)
  p.rect(0, T + 3, W, 1, SHADOW_D)
  // planter of grasses along the front
  for (let x = 1; x < W - 1; x += 3) {
    if (x >= doorX(c) && x < doorX(c) + TILE) continue
    p.set(x, H - 3, LEAF[r.int(0, 3)]!)
    p.set(x + 1, H - 4, LEAF[2]!)
  }
  edges(c, 0, W, T, concrete)
}

function mansion(c: Ctx): void {
  const { p, r, W, H, T, look, cols, floors } = c
  hipRoof(c, 0, W, 0, T, false)
  // dormers on the front slope and chimneys at the ends
  if (T >= 24) {
    for (const x of [4, W - 10]) roofItem(c, 'chimney', x, 2)
    for (let x = 18; x < W - 24; x += 26) {
      const y = T - 14
      p.poly([x - 1, y + 3, x + 5, y - 3, x + 11, y + 3], hueShade(c.roof, 1.2))
      p.rect(x, y + 3, 10, 9, c.wall)
      win(c, x + 2, y + 4, 6, 7, { bars: 'cross', deco: false, sill: false })
    }
  }
  const brick = r.chance(0.3)
  wallFill(c, brick ? 'brick' : 'stucco', 0, T, W, c.F, brick ? hex(r.pick(BRICK_REDS)) : c.wall)
  const shutter = hex(r.pick(['#2f4a3a', '#1f2a36', '#3a3a3a', '#5a2a2a']))
  for (let k = 0; k < floors; k++) {
    const top = storeyTop(c, k)
    for (const b of range(cols)) {
      if (b === look.door) continue
      const h = k === 0 ? 20 : 14
      win(c, b * TILE + 10, top + (k === 0 ? 4 : 3), 12, h, { bars: 'grid', shutters: shutter, hood: true, arch: k === 0 && r.chance(0.3) })
    }
    if (k > 0) {
      p.rect(0, top + 19, W, 1, c.trim)
    }
  }
  // the portico: columns, a pediment, a balustrade on top
  const dx = doorX(c)
  const px0 = Math.max(0, dx - 10)
  const px1 = Math.min(W, dx + TILE + 10)
  const ptop = H - 28 - (floors > 1 ? 18 : 0)
  door(c, { kind: 'double', color: hex('#2a2a2e'), frame: c.trim, transom: true, h: 21, lamp: false })
  p.rect(px0, H - 3, px1 - px0, 3, hueShade(c.trim, 0.9))
  p.rect(px0, H - 3, px1 - px0, 1, c.trimL)
  for (const x of [px0 + 1, px0 + 7, px1 - 12, px1 - 6]) {
    p.rect(x, ptop + 4, 5, H - 3 - ptop - 4, c.trim)
    p.rect(x, ptop + 4, 1, H - 3 - ptop - 4, c.trimL)
    p.rect(x + 3, ptop + 4, 2, H - 3 - ptop - 4, c.trimD)
    p.rect(x - 1, ptop + 4, 7, 2, c.trimL)
    p.rect(x + 5, ptop + 6, 1, H - 9 - ptop, SHADOW)
  }
  p.rect(px0 - 1, ptop, px1 - px0 + 2, 4, c.trim)
  p.rect(px0 - 1, ptop, px1 - px0 + 2, 1, c.trimL)
  const pc = (px0 + px1) / 2
  const pedH = Math.min(12, ptop - T + 4)
  if (pedH > 4) {
    p.poly([px0 - 2, ptop, pc, ptop - pedH, px1 + 2, ptop], c.trim)
    p.poly([px0 + 3, ptop - 1, pc, ptop - pedH + 3, px1 - 3, ptop - 1], hueShade(c.trim, 0.9))
    p.line(px0 - 2, ptop, pc, ptop - pedH, c.trimL)
    p.disc(pc, ptop - pedH / 2 + 1, 2, c.trimL)
  }
  p.rect(px0, ptop + 4, px1 - px0, 1, SHADOW)
  // hedges and urns at the corners
  for (const hx of [5, W - 6]) {
    p.ellipse(hx, H - 5, 5, 4, LEAF[0]!)
    p.ellipse(hx - 1, H - 6, 4, 3, LEAF[1]!)
    p.set(hx - 2, H - 8, LEAF[2]!)
  }
  for (const lx of [px0 - 3, px1 + 1]) {
    p.rect(lx, H - 20, 3, 5, IRON)
    p.rect(lx + 1, H - 19, 1, 3, hex('#f6d77a'))
    c.glow.push((g) => g.rect(lx, H - 20, 3, 5, hex('#fff0b0')))
  }
  cornice(c, 0, T, W, 5, 'bracket')
  edges(c)
}

const CAR_COLORS = ['#c83a3a', '#e8e6e0', '#2a2c30', '#3a5a9a', '#8a8e94', '#4a6a4a', '#d8a83a', '#f4f2ee']

function garageStyle(c: Ctx): void {
  const { p, r, W, H, T, look, floors } = c
  const conc = c.wall
  // the top deck: parking stalls and a few cars from above
  p.rect(0, 0, W, T, hueShade(conc, 0.92))
  p.noise(0, 0, W, T, 0.06, look.seed)
  p.rect(0, 0, W, 2, c.wallL)
  p.rect(0, T - 3, W, 3, c.wallL)
  for (let x = 4; x < W - 4; x += 12) {
    p.rect(x, 3, 1, Math.max(0, T / 2 - 4), hex('#f4f2ee'))
    p.rect(x, T / 2 + 1, 1, Math.max(0, T / 2 - 4), hex('#f4f2ee'))
    if (r.chance(0.45) && x + 11 < W) {
      const col = hex(r.pick(CAR_COLORS))
      const cy = r.chance(0.5) ? 4 : Math.round(T / 2 + 1)
      const ch = Math.min(16, Math.round(T / 2 - 5))
      if (ch >= 8) {
        p.rect(x + 3, cy + 1, 8, ch, SHADOW)
        p.rect(x + 2, cy, 8, ch, col)
        p.rect(x + 3, cy + 3, 6, Math.max(2, ch - 7), hueShade(col, 0.7))
        p.rect(x + 3, cy + 3, 6, 2, GLASS)
        p.rect(x + 2, cy, 1, ch, hueShade(col, 1.2))
      }
    }
  }
  // stair tower with a light
  if (T > 20) roofItem(c, 'bulkhead', W - 18, 4)
  // levels: slab, parapet, open dark interior with parked cars
  for (let k = 1; k < floors; k++) level(c, storeyTop(c, k), conc)
  // the ramp seen through one bay
  p.rect(0, H - 28, W, 28, conc)
  p.noise(0, H - 28, W, 28, 0.05, look.seed)
  const dx = doorX(c)
  // the vehicle entrance with a barrier arm
  p.rect(dx + 2, H - 26, 28, 25, hex('#1e2024'))
  p.rect(dx + 2, H - 26, 28, 2, hex('#34373c'))
  for (let x = dx + 4; x < dx + 28; x += 4) p.rect(x, H - 13, 2, 2, (x / 4) % 2 ? hex('#e83a3a') : hex('#f4f2ee'))
  p.rect(dx + 3, H - 16, 3, 15, hex('#e8c83a'))
  c.glow.push((g) => {
    for (let x = dx + 6; x < dx + 28; x += 8) g.rect(x, H - 25, 4, 1, hex('#e8f4ff'))
  })
  for (const b of range(c.cols)) {
    if (b === look.door) continue
    p.rect(b * TILE + 4, H - 24, 24, 12, hex('#1e2024'))
    for (let x = b * TILE + 5; x < b * TILE + 27; x += 2) p.rect(x, H - 24, 1, 12, hex('#5a5e64'))
  }
  // the P sign
  const sx = dx > 40 ? 4 : W - 18
  p.rect(sx, H - 44, 14, 14, hex('#f4f2ee'))
  p.rect(sx + 1, H - 43, 12, 12, hex('#2a5ab8'))
  p.text('P', sx + 4, H - 41, hex('#ffffff'), 2)
  c.glow.push((g) => {
    g.rect(sx + 1, H - 43, 12, 12, hex('#3a7aff'))
    g.text('P', sx + 4, H - 41, hex('#ffffff'), 2)
  })
  sign(c, look.sign ?? 'PARK', dx + 16, H - 37, hex('#2a5ab8'), hex('#ffffff'), undefined, 40)
  edges(c, 0, W, T, conc)
}

function level(c: Ctx, top: number, conc: Color): void {
  const { p, r, W } = c
  p.rect(0, top, W, 20, hex('#1e2024'))
  p.rect(0, top, W, 2, hex('#2a2c30'))
  for (let x = 2; x < W - 10; x += r.int(11, 14)) {
    if (!r.chance(0.6)) continue
    const col = hex(r.pick(CAR_COLORS))
    p.rect(x, top + 6, 10, 7, col)
    p.rect(x + 1, top + 4, 8, 3, hueShade(col, 0.85))
    p.rect(x + 2, top + 5, 6, 2, GLASS)
    p.rect(x, top + 6, 10, 1, hueShade(col, 1.2))
    p.set(x + 1, top + 9, hex('#e83a3a'))
    p.set(x + 8, top + 9, hex('#e83a3a'))
  }
  // fluorescent tubes
  for (let x = 6; x < W - 6; x += 16) p.rect(x, top + 2, 5, 1, hex('#c8d8e0'))
  const tubes = top + 2
  c.glow.push((g) => {
    for (let x = 6; x < W - 6; x += 16) g.rect(x, tubes, 5, 1, hex('#f0f8ff'))
  })
  // the parapet and the slab
  p.rect(0, top + 12, W, 8, conc)
  p.rect(0, top + 12, W, 1, hueShade(conc, 1.15))
  p.rect(0, top + 17, W, 1, hueShade(conc, 0.8))
  for (let x = 0; x < W; x += TILE) {
    p.rect(x + 14, top, 4, 12, conc)
    p.rect(x + 14, top, 1, 12, hueShade(conc, 1.15))
  }
}

function vcOffice(c: Ctx): void {
  const { p, r, W, H, T, look, floors } = c
  const inset = Math.min(10, Math.round(W * 0.08))
  // gravel roof with skylights; oaks overlap the corners
  roofFlat(c, { x0: inset, x1: W - inset, rim: hueShade(c.trim, 1.1), surface: hex('#b0aa9c'), items: [['skylight', 3], ['solar', 2], ['garden', 1]], n: Math.max(1, Math.round(((W - inset * 2) * T) / 1600)) })
  clr(p, 0, 0, inset, H)
  clr(p, W - inset, 0, inset, H)
  // deep roof overhang
  const wood = c.trim
  p.rect(inset - 3, T - 2, W - inset * 2 + 6, 4, wood)
  p.rect(inset - 3, T - 2, W - inset * 2 + 6, 1, hueShade(wood, 1.25))
  p.rect(inset - 3, T + 1, W - inset * 2 + 6, 1, hueShade(wood, 0.7))
  // the facade: floor-to-ceiling glass between wood fins, a stone plinth
  const x0 = inset
  const x1 = W - inset
  const gy = T + 2
  p.rect(x0, gy, x1 - x0, H - gy, hex('#3a4a52'))
  p.gradV(x0, gy, x1 - x0, H - gy - 3, hex('#6a8a98'), hex('#34444e'), 4)
  for (let x = x0; x < x1; x += 10) {
    p.rect(x, gy, 2, H - gy, wood)
    p.rect(x, gy, 1, H - gy, hueShade(wood, 1.2))
  }
  for (let k = 1; k < floors; k++) {
    const y = storeyTop(c, k - 1) - 2
    p.rect(x0, y, x1 - x0, 3, wood)
    p.rect(x0, y, x1 - x0, 1, hueShade(wood, 1.2))
  }
  // warm interiors: a long table, pendant lamps, a plant
  for (let x = x0 + 4; x < x1 - 4; x += 20) {
    p.rect(x, H - 12, 12, 2, hex('#c8a878'))
    p.rect(x + 2, H - 22, 1, 4, IRON)
    p.rect(x + 1, H - 18, 3, 1, hex('#f4d27a'))
    const lx = x
    c.glow.push((g) => {
      g.rect(lx + 1, H - 18, 3, 1, hex('#fff2c0'))
      g.rect(lx - 2, H - 17, 16, 6, rgb(255, 210, 140, 90))
    })
  }
  p.rect(x0, gy, x1 - x0, 3, SHADOW_D)
  p.rect(x0 - 1, H - 3, x1 - x0 + 2, 3, hex('#a8a090'))
  p.rect(x0 - 1, H - 3, x1 - x0 + 2, 1, hex('#c8c0b0'))
  door(c, { kind: 'glass', color: wood, frame: wood, transom: false, step: false, h: 23 })
  const plaque = look.sign ?? r.pick(['SAND HILL PARTNERS', 'ANDREESSEN NOWITZ', 'KLEINER PERKY', 'SEQUOIA-ISH', 'FOUNDERS FUN', 'BENCHMARKET'])
  const px = doorX(c) + (doorX(c) > W / 2 ? -40 : 36)
  const words = plaque.split(' ')[0]!.slice(0, 9)
  p.rect(px, H - 14, textWidth(words) + 4, 9, hex('#c8a860'))
  p.text(words, px + 2, H - 12, hex('#3a2c1a'))
  // oaks around it: canopies over the roof's back corners and the facade's ends
  if (T > 30) {
    oak(c, inset + 6, 14, 15)
    if (W >= 128) oak(c, W - inset - 8, 18, 13)
  }
  oak(c, inset, T + 2, 15, H - 2)
  oak(c, W - inset, T + 6, 14, H - 2)
}

/** A coast live oak: clustered canopy lit from the upper left; a trunk to `ground` when given. */
function oak(c: Ctx, x: number, y: number, s: number, ground?: number): void {
  const { p, r } = c
  if (ground !== undefined) {
    p.ellipse(x + 2, ground, s * 0.8, 2.5, SHADOW)
    p.rect(x - 1, y + 4, 3, ground - y - 4, hex('#5a4030'))
    p.rect(x - 1, y + 4, 1, ground - y - 4, hex('#7a5a40'))
    p.line(x, y + 8, x + 4, y + 4, hex('#5a4030'))
  } else p.ellipse(x + 3, y + 3, s, s * 0.8, SHADOW_D)
  const blobs: [number, number, number][] = []
  for (let i = 0; i < 7; i++) blobs.push([x + r.range(-s * 0.6, s * 0.6), y + r.range(-s * 0.5, s * 0.4), s * r.range(0.4, 0.6)])
  for (const [bx, by, br] of blobs) p.disc(bx, by, br + 1, hex('#24402a'))
  for (const [bx, by, br] of blobs) p.disc(bx, by, br, LEAF[3]!)
  for (const [bx, by, br] of blobs) p.disc(bx - br * 0.25, by - br * 0.25, br * 0.7, LEAF[0]!)
  for (const [bx, by, br] of blobs) p.disc(bx - br * 0.4, by - br * 0.45, br * 0.35, LEAF[1]!)
  for (let i = 0; i < s; i++) p.set(Math.round(x + r.range(-s * 0.7, s * 0.3)), Math.round(y + r.range(-s * 0.7, 0)), LEAF[2]!)
}

const PAINTERS: Record<BuildingStyle, (c: Ctx) => void> = {
  victorian,
  edwardian,
  sunset,
  marina,
  apartment,
  storefront,
  warehouse,
  industrial,
  glass,
  tower,
  stone: stoneStyle,
  chinatown,
  modern_house: modernHouse,
  mansion,
  garage: garageStyle,
  vc_office: vcOffice,
}

// ---------------------------------------------------------------- samples

const SAMPLES: BuildingLook[] = [
  { style: 'victorian', w: 2, d: 2, floors: 3, color: '#c9a6c9', door: 1, seed: 11 },
  { style: 'victorian', w: 2, d: 2, floors: 3, color: '#8fbfb0', trim: '#f6efe0', door: 0, seed: 12 },
  { style: 'victorian', w: 2, d: 3, floors: 3, color: '#f0c96a', trim: '#fdfaf0', door: 1, garage: true, seed: 13 },
  { style: 'victorian', w: 3, d: 2, floors: 2, color: '#e88a7a', door: 1, seed: 14 },
  { style: 'victorian', w: 1, d: 2, floors: 3, color: '#a8c4e0', door: 0, seed: 15 },
  { style: 'edwardian', w: 2, d: 2, floors: 3, color: '#d8d0bc', door: 1, garage: true, seed: 21 },
  { style: 'edwardian', w: 3, d: 2, floors: 3, color: '#9ab0a0', door: 1, seed: 22 },
  { style: 'sunset', w: 2, d: 2, floors: 2, color: '#f2d2c0', door: 1, garage: true, seed: 31 },
  { style: 'sunset', w: 2, d: 2, floors: 2, color: '#c8e0d8', door: 0, garage: true, seed: 32 },
  { style: 'sunset', w: 2, d: 2, floors: 2, color: '#f4e6a8', door: 1, garage: true, seed: 33 },
  { style: 'marina', w: 3, d: 3, floors: 3, color: '#f2e6d0', door: 1, garage: true, seed: 41 },
  { style: 'apartment', w: 3, d: 3, floors: 6, color: '#e0d4b8', door: 1, seed: 51 },
  { style: 'apartment', w: 4, d: 3, floors: 8, color: '#d8c8b0', door: 2, shop: true, awning: '#2f6b5e', seed: 52 },
  { style: 'apartment', w: 2, d: 2, floors: 4, color: '#c8d8e0', door: 0, mural: true, seed: 53 },
  { style: 'storefront', w: 2, d: 2, floors: 2, color: '#e8d8b8', door: 1, sign: 'BLUE BEAKER', awning: '#3a6ab0', seed: 61 },
  { style: 'storefront', w: 3, d: 2, floors: 3, color: '#c87a5a', door: 0, sign: 'TAQUERIA', awning: '#d83a2a', mural: true, seed: 62 },
  { style: 'storefront', w: 2, d: 2, floors: 1, color: '#f0e8d8', door: 0, sign: 'PHILS', awning: '#2a6a3a', seed: 63 },
  { style: 'warehouse', w: 4, d: 3, floors: 3, color: '#a0503a', door: 2, sign: 'WHY NOT AI', seed: 71 },
  { style: 'industrial', w: 4, d: 3, floors: 2, color: '#8a9aa4', door: 0, seed: 81 },
  { style: 'glass', w: 4, d: 3, floors: 8, color: '#5f8fb0', door: 1, seed: 91 },
  { style: 'glass', w: 3, d: 3, floors: 5, color: '#4a8a8a', door: 1, sign: 'GROWTHLY', seed: 92 },
  { style: 'tower', w: 4, d: 4, floors: 24, color: '#c8c0b0', door: 2, seed: 101 },
  { style: 'tower', w: 5, d: 4, floors: 30, color: '#4f7fa8', door: 2, seed: 104 },
  { style: 'tower', w: 3, d: 3, floors: 18, color: '#8a8680', door: 1, seed: 103 },
  { style: 'stone', w: 4, d: 3, floors: 4, color: '#d8cfbd', door: 2, seed: 111 },
  { style: 'chinatown', w: 2, d: 2, floors: 4, color: '#e8d8b8', door: 1, seed: 121 },
  { style: 'modern_house', w: 2, d: 2, floors: 2, color: '#b07a4a', door: 0, garage: true, seed: 131 },
  { style: 'mansion', w: 5, d: 3, floors: 3, color: '#f0ebe0', door: 2, seed: 141 },
  { style: 'garage', w: 4, d: 3, floors: 4, color: '#bcb8b0', door: 1, seed: 151 },
  { style: 'vc_office', w: 6, d: 3, floors: 2, color: '#6a8a98', door: 2, sign: 'SAND HILL PARTNERS', seed: 161 },
]

/** One of each style (several of the common ones), then every landmark, for the artboard. */
export function buildingSamples(): Pix[] {
  const out: Pix[] = []
  for (const look of SAMPLES) {
    const [w, h] = buildingSize(look)
    const p = new Pix(w, h)
    paintBuilding(p, look)
    out.push(p)
  }
  for (const l of LANDMARKS) {
    const p = new Pix(l.size[0], l.size[1])
    l.paint(p, 0)
    out.push(p)
  }
  return out
}
