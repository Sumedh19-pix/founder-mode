// People: every player and NPC is painted from a Look (skin, hair, clothes, accessories) into a
// 32 x 48 frame, for four directions and a four-step walk, plus sitting and swimming poses.
// Light comes from the upper left; a dark outline is added last so people read on any ground.

import { hashStr, rng } from '../math'
import { type Color, Pix, hex, hueShade, mix, rgb, withAlpha } from './pix'

export const PERSON_W = 32
export const PERSON_H = 48

export const SKIN = ['#ffe3cc', '#f8cfa6', '#e8b083', '#cf9163', '#aa6c44', '#7d4a2c', '#57321e'] as const
export const HAIR_COLORS = ['#1d181c', '#3a2618', '#6b4226', '#8d3e1c', '#d8b35b', '#ece0c0', '#9b9ba2', '#e27cb4', '#5b7fe2', '#5fb072', '#c8402f'] as const
export const HAIR_STYLES = ['short', 'buzz', 'bald', 'long', 'bun', 'ponytail', 'curly', 'afro', 'bob', 'mohawk', 'sidepart', 'wavy', 'braids'] as const
export const TOPS = ['tee', 'hoodie', 'vest', 'blazer', 'shirt', 'sweater', 'dress', 'puffer', 'tank', 'apron', 'suit', 'jersey'] as const
export const BOTTOMS = ['jeans', 'chinos', 'shorts', 'skirt', 'leggings', 'slacks'] as const
export const SHOES = ['sneakers', 'wool', 'boots', 'heels', 'loafers'] as const
export const HATS = ['none', 'cap', 'beanie', 'bucket', 'helmet'] as const
export const GLASSES = ['none', 'round', 'square', 'sun'] as const
export const EXTRAS = ['airpods', 'backpack', 'lanyard', 'tote', 'headphones', 'beard', 'stubble', 'mustache', 'logo', 'watch'] as const

export type HairStyle = (typeof HAIR_STYLES)[number]
export type TopKind = (typeof TOPS)[number]
export type BottomKind = (typeof BOTTOMS)[number]
export type ShoeKind = (typeof SHOES)[number]
export type HatKind = (typeof HATS)[number]
export type GlassesKind = (typeof GLASSES)[number]
export type Extra = (typeof EXTRAS)[number]

export interface Look {
  skin: number
  hair: HairStyle
  hairColor: number
  top: TopKind
  topColor: string
  /** The shirt under a vest or blazer, an apron's colour, a tie. */
  topColor2?: string
  bottom: BottomKind
  bottomColor: string
  shoes: ShoeKind
  shoeColor: string
  hat?: HatKind
  hatColor?: string
  glasses?: GlassesKind
  extras?: Extra[]
  /** 0 slim, 1 average, 2 broad. */
  build?: number
}

export type Pose = 'walk' | 'sit' | 'swim'

const OUTLINE = rgb(28, 22, 38)
const EYE = hex('#231a2a')

const CLOTH = ['#2f3b52', '#46556f', '#6b7a90', '#1f2228', '#f2f0ea', '#c8c2b5', '#8c1f2b', '#b84a3a', '#d9833c', '#e7c34b', '#4f7d4a', '#2f6b5e', '#3e6fb0', '#7aa6d6', '#6b4b8a', '#d47aa0', '#3a2d28', '#7a5a3c', '#a88a62', '#e8e2d0'] as const

/** A random but plausible look, stable for a seed. `tech` leans on the SF uniform: vests, hoodies, wool sneakers. */
export function randomLook(seed: string | number, opts: { tech?: number; formal?: number } = {}): Look {
  const r = rng(typeof seed === 'string' ? hashStr(seed) : seed)
  const tech = opts.tech ?? 0.5
  const formal = opts.formal ?? 0.2
  const top = r.weighted<TopKind>([
    ['tee', 3],
    ['hoodie', 1 + tech * 3],
    ['vest', tech * 3],
    ['blazer', formal * 3],
    ['shirt', 1.5 + formal],
    ['sweater', 1.5],
    ['dress', 1],
    ['puffer', 1],
    ['tank', 0.4],
    ['suit', formal * 2.5],
    ['jersey', 0.3],
  ])
  const hairColor = r.weighted<number>([
    [0, 5],
    [1, 5],
    [2, 3],
    [3, 1],
    [4, 2],
    [5, 0.5],
    [6, 1],
    [7, 0.25],
    [8, 0.2],
    [9, 0.15],
    [10, 0.3],
  ])
  const extras: Extra[] = []
  if (r.chance(0.25 + tech * 0.3)) extras.push('airpods')
  if (r.chance(0.2 + tech * 0.2)) extras.push('backpack')
  if (r.chance(0.08 + tech * 0.12)) extras.push('lanyard')
  if (r.chance(0.12)) extras.push('tote')
  if (r.chance(0.06)) extras.push('headphones')
  const beardy = r.chance(0.3)
  if (beardy) extras.push(r.pick(['beard', 'stubble', 'mustache'] as const))
  if (r.chance(0.2)) extras.push('logo')
  if (r.chance(0.25)) extras.push('watch')
  return {
    skin: r.int(0, SKIN.length - 1),
    hair: r.pick(HAIR_STYLES),
    hairColor,
    top,
    topColor: r.pick(CLOTH),
    topColor2: r.pick(CLOTH),
    bottom: top === 'dress' ? 'skirt' : r.weighted<BottomKind>([['jeans', 4], ['chinos', 2], ['shorts', 1], ['skirt', 1], ['leggings', 1], ['slacks', 1 + formal * 3]]),
    bottomColor: r.pick(['#2b3a55', '#3d4f6e', '#1e1f24', '#7a6a55', '#a89a7a', '#4a4f57', '#5a3d2b', '#2e2e3a']),
    shoes: r.weighted<ShoeKind>([['sneakers', 4], ['wool', 1 + tech * 3], ['boots', 1.5], ['heels', 0.6], ['loafers', 1 + formal * 2]]),
    shoeColor: r.pick(['#f2f0ea', '#1f1f24', '#8a8f99', '#6b4a2e', '#c23b3b', '#3a5a9a']),
    hat: r.weighted<HatKind>([['none', 10], ['cap', 1.5], ['beanie', 1.2], ['bucket', 0.4]]),
    hatColor: r.pick(CLOTH),
    glasses: r.weighted<GlassesKind>([['none', 7], ['round', 1.2], ['square', 1.5], ['sun', 0.6]]),
    extras,
    build: r.int(0, 2),
  }
}

interface Ctx {
  p: Pix
  look: Look
  dir: number
  frame: number
  pose: Pose
  /** Vertical offset for the walk bob and sitting. */
  oy: number
  skin: Color
  skinD: Color
  skinL: Color
  hair: Color
  hairD: Color
  hairL: Color
  top: Color
  topD: Color
  topL: Color
  top2: Color
  bot: Color
  botD: Color
  shoe: Color
  shoeD: Color
  w: number
}

/** Paints one frame. `dir`: 0 down, 1 left, 2 right, 3 up. `frame`: 0..3 of the walk. */
export function paintPerson(p: Pix, look: Look, dir: number, frame: number, pose: Pose = 'walk', dx = 0, dy = 0): void {
  const layer = new Pix(PERSON_W, PERSON_H)
  const faceRight = dir === 2
  const d = dir === 2 ? 1 : dir
  const skin = hex(SKIN[look.skin % SKIN.length]!)
  const hair = hex(HAIR_COLORS[look.hairColor % HAIR_COLORS.length]!)
  const top = hex(look.topColor)
  const bot = hex(look.bottomColor)
  const shoe = hex(look.shoeColor)
  const c: Ctx = {
    p: layer,
    look,
    dir: d,
    frame,
    pose,
    oy: pose === 'walk' && (frame === 1 || frame === 3) ? -1 : pose === 'sit' ? 3 : 0,
    skin,
    skinD: hueShade(skin, 0.82),
    skinL: hueShade(skin, 1.08),
    hair,
    hairD: hueShade(hair, 0.72),
    hairL: hueShade(hair, 1.25),
    top,
    topD: hueShade(top, 0.78),
    topL: hueShade(top, 1.12),
    top2: hex(look.topColor2 ?? '#f2f0ea'),
    bot,
    botD: hueShade(bot, 0.75),
    shoe,
    shoeD: hueShade(shoe, 0.7),
    w: [0, 1, 2][look.build ?? 1]!,
  }
  if (pose === 'swim') {
    paintSwim(c)
  } else {
    if (d === 3) paintBack(c)
    else if (d === 1) paintSide(c)
    else paintFront(c)
  }
  layer.outline(OUTLINE)
  if (pose !== 'swim') {
    // The shadow goes under the outline pass so it stays soft.
    const shadow = new Pix(PERSON_W, PERSON_H)
    shadow.ellipse(16, 45.5, 8 + c.w, 2.6, rgb(0, 0, 0, 70))
    p.blit(shadow, dx, dy)
  }
  p.blit(layer, dx, dy, faceRight)
}

// ---------------------------------------------------------------- front

function paintFront(c: Ctx): void {
  const { p, look } = c
  const oy = c.oy
  const sit = c.pose === 'sit'
  const step = sit ? 0 : c.frame === 1 ? 1 : c.frame === 3 ? -1 : 0
  const bw = c.w
  if (look.extras?.includes('backpack')) {
    p.rect(9 - bw, 23 + oy, 14 + bw * 2, 9, hueShade(c.top2, 0.6))
  }
  // legs and shoes
  legsFront(c, step, sit)
  // torso
  const tx = 10 - bw
  const tw = 12 + bw * 2
  torsoFront(c, tx, 21 + oy, tw)
  // arms
  const armSwing = sit ? 0 : step
  armFront(c, tx - 2, 22 + oy + armSwing, 'l')
  armFront(c, tx + tw, 22 + oy - armSwing, 'r')
  // neck and head
  p.rect(14, 19 + oy, 4, 3, c.skinD)
  headFront(c, oy)
}

function legsFront(c: Ctx, step: number, sit: boolean): void {
  const { p, look } = c
  const oy = c.oy
  const legTop = 33 + oy
  if (sit) {
    // Knees toward the viewer: short thighs, shins down, shoes at the front.
    p.rect(11, legTop, 10, 4, c.bot)
    p.rect(11, legTop + 3, 10, 1, c.botD)
    p.rect(11, legTop + 4, 4, 3, look.bottom === 'shorts' || look.bottom === 'skirt' ? c.skin : c.bot)
    p.rect(17, legTop + 4, 4, 3, look.bottom === 'shorts' || look.bottom === 'skirt' ? c.skinD : c.botD)
    p.rect(10, legTop + 7, 6, 2, c.shoe)
    p.rect(16, legTop + 7, 6, 2, c.shoeD)
    return
  }
  const lLen = 8 - Math.max(0, step)
  const rLen = 8 - Math.max(0, -step)
  const bare = look.bottom === 'shorts' || look.bottom === 'skirt'
  const legColorL = look.bottom === 'leggings' ? hueShade(c.bot, 0.9) : c.bot
  // upper part (pants or skirt), then shins
  if (look.bottom === 'skirt') {
    p.rect(10, legTop, 12, 4, c.bot)
    p.rect(10, legTop + 3, 12, 1, c.botD)
  }
  for (const [x, len, light] of [
    [11, lLen, true],
    [16, rLen, false],
  ] as const) {
    for (let y = 0; y < len; y++) {
      const ly = legTop + y
      const covered = !bare || (look.bottom === 'shorts' && y < 4) || (look.bottom === 'skirt' && y < 4)
      const col = covered ? (light ? legColorL : c.botD) : light ? c.skin : c.skinD
      p.rect(x, ly, 5, 1, col)
    }
    if (look.bottom === 'jeans' && !bare) p.vline(x + 2, legTop + 1, legTop + len - 2, hueShade(c.bot, 1.08))
    shoeFront(c, x - 1, legTop + len, light)
  }
  p.vline(16, legTop, legTop + Math.min(lLen, rLen) - 1, c.botD)
}

function shoeFront(c: Ctx, x: number, y: number, light: boolean): void {
  const { p, look } = c
  const col = light ? c.shoe : c.shoeD
  if (look.shoes === 'heels') {
    p.rect(x + 1, y, 4, 2, col)
    p.set(x + 2, y + 2, c.shoeD)
    return
  }
  if (look.shoes === 'boots') p.rect(x, y - 2, 6, 2, col)
  p.rect(x, y, 6, 2, col)
  p.rect(x, y + 1, 6, 1, mix(col, rgb(255, 255, 255), look.shoes === 'sneakers' ? 0.7 : 0.1))
  if (look.shoes === 'wool') p.noise(x, y, 6, 2, 0.25, 7)
}

function torsoFront(c: Ctx, x: number, y: number, w: number): void {
  const { p, look } = c
  const h = 13
  const kind = look.top
  const base = kind === 'apron' ? c.top2 : c.top
  // shirt body with rounded shoulders
  p.rect(x + 1, y, w - 2, 1, base)
  p.rect(x, y + 1, w, h - 1, base)
  p.rect(x, y + 1, 2, h - 1, hueShade(base, 1.1))
  p.rect(x + w - 2, y + 1, 2, h - 1, hueShade(base, 0.8))
  p.rect(x, y + h - 1, w, 1, hueShade(base, 0.75))
  const mid = x + Math.floor(w / 2)
  switch (kind) {
    case 'tee':
    case 'jersey':
    case 'tank':
      p.rect(mid - 2, y, 4, 2, c.skin)
      p.set(mid - 2, y + 2, c.skinD)
      if (kind === 'jersey') p.text(String((look.topColor.charCodeAt(2) % 9) + 1), mid - 1, y + 4, c.top2)
      break
    case 'hoodie':
      p.rect(mid - 3, y, 6, 2, c.topD)
      p.vline(mid - 1, y + 2, y + 6, c.topL)
      p.vline(mid + 1, y + 2, y + 5, c.topL)
      p.rect(x + 2, y + 8, w - 4, 4, c.topD)
      p.rect(x + 3, y + 8, w - 6, 1, hueShade(base, 0.7))
      break
    case 'vest':
      // the shirt underneath, then the fleece vest panels
      p.rect(mid - 3, y, 6, h, c.top2)
      p.rect(mid - 1, y, 2, 2, hueShade(c.top2, 0.85))
      p.rect(x, y + 1, mid - 2 - x, h - 1, c.top)
      p.rect(mid + 2, y + 1, x + w - mid - 2, h - 1, c.topD)
      p.vline(mid - 2, y + 1, y + h - 1, hueShade(c.top, 0.6))
      p.vline(mid + 1, y + 1, y + h - 1, hueShade(c.top, 0.6))
      p.set(x + 2, y + 4, hueShade(c.top, 1.35))
      break
    case 'blazer':
    case 'suit':
      p.rect(mid - 2, y, 4, h - 3, c.top2 === c.top ? hex('#f2f0ea') : kind === 'suit' ? hex('#f2f0ea') : c.top2)
      if (kind === 'suit') p.rect(mid - 1, y + 1, 2, 7, c.top2)
      p.line(mid - 2, y, mid - 1, y + 7, c.topD)
      p.line(mid + 1, y, mid + 2, y + 7, c.topD)
      p.set(mid, y + 9, hueShade(c.top, 1.4))
      break
    case 'shirt':
      p.rect(mid - 2, y, 1, 2, c.topL)
      p.rect(mid + 1, y, 1, 2, c.topL)
      p.vline(mid, y + 2, y + h - 2, c.topD)
      for (let i = y + 3; i < y + h - 1; i += 3) p.set(mid, i, c.topL)
      break
    case 'sweater':
      for (let i = y + 2; i < y + h - 1; i += 2) p.hline(x + 1, x + w - 2, i, hueShade(base, 0.94))
      p.rect(mid - 2, y, 4, 1, c.topD)
      break
    case 'dress':
      p.rect(mid - 2, y, 4, 2, c.skin)
      p.rect(x - 1, y + h - 3, w + 2, 3, base)
      p.rect(x - 1, y + h - 1, w + 2, 1, c.topD)
      break
    case 'puffer':
      for (let i = y + 3; i < y + h; i += 3) p.hline(x, x + w - 1, i, c.topD)
      p.vline(mid, y, y + h - 1, c.topD)
      p.rect(mid - 2, y, 4, 2, c.topL)
      break
    case 'apron':
      p.rect(x + 2, y + 3, w - 4, h - 3, c.top)
      p.rect(x + 2, y + 3, w - 4, 1, c.topD)
      p.line(x + 2, y + 3, mid - 2, y, c.topD)
      p.line(x + w - 3, y + 3, mid + 1, y, c.topD)
      break
  }
  if (look.extras?.includes('logo') && kind !== 'vest' && kind !== 'apron' && kind !== 'suit') {
    p.rect(x + w - 5, y + 3, 2, 2, c.top2)
  }
  if (look.extras?.includes('lanyard')) {
    p.line(mid - 3, y, mid, y + 6, hex('#d23c3c'))
    p.line(mid + 3, y, mid, y + 6, hex('#d23c3c'))
    p.rect(mid - 1, y + 6, 3, 4, hex('#f6f3e6'))
    p.set(mid, y + 8, hex('#3e6fb0'))
  }
  if (look.extras?.includes('backpack')) {
    p.vline(x + 1, y, y + 7, hueShade(c.top2, 0.5))
    p.vline(x + w - 2, y, y + 7, hueShade(c.top2, 0.5))
  }
  if (look.extras?.includes('tote')) {
    p.line(x + w - 1, y, x + w + 1, y + 8, hex('#d9cfb4'))
    p.rect(x + w, y + 8, 5, 6, hex('#e8dfc6'))
    p.set(x + w + 2, y + 10, hex('#3a3a3a'))
  }
}

function armFront(c: Ctx, x: number, y: number, side: 'l' | 'r'): void {
  const { p, look } = c
  const sleeveLong = !['tee', 'tank', 'jersey', 'dress', 'apron', 'vest'].includes(look.top)
  const shirtUnder = look.top === 'vest' || look.top === 'apron'
  const sleeve = shirtUnder ? c.top2 : c.top
  const col = side === 'l' ? hueShade(sleeve, 1.05) : hueShade(sleeve, 0.82)
  const skinCol = side === 'l' ? c.skin : c.skinD
  const len = 10
  for (let i = 0; i < len; i++) {
    const covered = look.top === 'tank' ? false : sleeveLong || (shirtUnder && i < 4) || i < 3
    p.rect(x, y + i, 2, 1, covered ? col : skinCol)
  }
  p.rect(x, y + len, 2, 2, skinCol)
  if (look.extras?.includes('watch') && side === 'l') p.rect(x, y + len - 1, 2, 1, hex('#2a2a30'))
}

function headFront(c: Ctx, oy: number): void {
  const { p, look } = c
  const cy = 13 + oy
  // head shape
  p.ellipse(16, cy + 0.5, 7, 7.3, c.skin)
  p.rect(9, cy - 1, 1, 5, c.skinL)
  p.rect(22, cy - 1, 1, 5, c.skinD)
  p.rect(12, cy + 6, 8, 1, c.skinD)
  // ears
  p.rect(8, cy + 1, 1, 2, c.skinD)
  p.rect(23, cy + 1, 1, 2, c.skinD)
  // face
  p.rect(12, cy + 1, 1, 2, EYE)
  p.rect(19, cy + 1, 1, 2, EYE)
  p.set(12, cy + 1, mix(EYE, rgb(255, 255, 255), 0.35))
  p.set(19, cy + 1, mix(EYE, rgb(255, 255, 255), 0.35))
  p.set(16, cy + 3, c.skinD)
  p.rect(15, cy + 5, 2, 1, hueShade(c.skin, 0.68))
  p.set(11, cy + 3, withAlpha(hex('#ff8a8a'), 90))
  p.set(20, cy + 3, withAlpha(hex('#ff8a8a'), 90))
  const extras = look.extras ?? []
  if (extras.includes('beard')) {
    p.rect(10, cy + 3, 12, 4, c.hairD)
    p.rect(12, cy + 7, 8, 1, c.hairD)
    p.rect(15, cy + 5, 2, 1, hueShade(c.skin, 0.6))
  } else if (extras.includes('stubble')) {
    for (let x = 11; x <= 20; x += 2) p.set(x, cy + 5, withAlpha(c.hairD, 140))
    for (let x = 12; x <= 19; x += 2) p.set(x, cy + 6, withAlpha(c.hairD, 140))
  } else if (extras.includes('mustache')) {
    p.rect(13, cy + 4, 6, 1, c.hairD)
  }
  // brows
  if (look.hair !== 'bald') {
    p.rect(11, cy - 1, 2, 1, c.hairD)
    p.rect(19, cy - 1, 2, 1, c.hairD)
  }
  glassesFront(c, cy)
  hairFront(c, cy)
  if (extras.includes('airpods')) {
    p.set(8, cy + 3, hex('#ffffff'))
    p.set(23, cy + 3, hex('#ffffff'))
  }
  hatFront(c, cy)
  if (extras.includes('headphones')) {
    p.rect(7, cy, 2, 4, hex('#2b2b33'))
    p.rect(23, cy, 2, 4, hex('#2b2b33'))
    p.hline(9, 22, cy - 7, hex('#2b2b33'))
    p.vline(8, cy - 6, cy - 1, hex('#2b2b33'))
    p.vline(23, cy - 6, cy - 1, hex('#2b2b33'))
  }
}

function glassesFront(c: Ctx, cy: number): void {
  const { p, look } = c
  const g = look.glasses ?? 'none'
  if (g === 'none') return
  const frame = g === 'sun' ? hex('#15151a') : hex('#2b2430')
  if (g === 'sun') {
    p.rect(10, cy, 5, 3, frame)
    p.rect(17, cy, 5, 3, frame)
    p.set(11, cy, hex('#5a5a70'))
    p.set(18, cy, hex('#5a5a70'))
  } else if (g === 'round') {
    p.stroke(10, cy, 5, 4, frame)
    p.stroke(17, cy, 5, 4, frame)
    p.set(10, cy, c.skin)
    p.set(14, cy, c.skin)
    p.set(17, cy, c.skin)
    p.set(21, cy, c.skin)
  } else {
    p.stroke(10, cy, 5, 3, frame)
    p.stroke(17, cy, 5, 3, frame)
  }
  p.hline(15, 16, cy + 1, frame)
}

function hairFront(c: Ctx, cy: number): void {
  const { p, look } = c
  const H = c.hair
  const HD = c.hairD
  const HL = c.hairL
  const top = cy - 7
  switch (look.hair) {
    case 'bald':
      p.set(13, top + 2, c.skinL)
      p.set(14, top + 2, c.skinL)
      return
    case 'buzz':
      p.ellipse(16, cy - 3, 7, 4.2, withAlpha(H, 200))
      p.rect(9, cy - 3, 14, 1, withAlpha(H, 160))
      return
    case 'mohawk':
      p.rect(14, top - 3, 4, 7, H)
      p.rect(14, top - 3, 1, 7, HL)
      p.rect(9, cy - 3, 2, 3, withAlpha(H, 120))
      p.rect(21, cy - 3, 2, 3, withAlpha(H, 120))
      return
    case 'afro':
      p.ellipse(16, cy - 3, 10.5, 8, H)
      p.ellipse(13, cy - 6, 3, 2, HL)
      p.rect(10, cy - 2, 12, 2, H)
      break
    case 'curly':
      p.ellipse(16, cy - 3, 8.5, 5.5, H)
      for (let x = 8; x <= 24; x += 3) p.disc(x, cy - 1 + ((x * 7) % 3), 1.6, H)
      for (let x = 10; x <= 22; x += 4) p.set(x, cy - 6, HL)
      break
    case 'long':
    case 'wavy':
    case 'braids':
      p.ellipse(16, cy - 3, 8, 5.5, H)
      p.rect(8, cy - 3, 3, 13, H)
      p.rect(21, cy - 3, 3, 13, HD)
      if (look.hair === 'wavy') for (let y = cy; y < cy + 10; y += 3) (p.set(8, y, HL), p.set(23, y + 1, H))
      if (look.hair === 'braids') for (let y = cy; y < cy + 12; y += 2) (p.set(9, y, HD), p.set(22, y, HL))
      p.rect(10, cy - 4, 12, 3, H)
      p.rect(12, cy - 2, 3, 1, H)
      p.rect(19, cy - 2, 2, 1, H)
      break
    case 'bob':
      p.ellipse(16, cy - 3, 8.5, 5.5, H)
      p.rect(8, cy - 3, 3, 8, H)
      p.rect(21, cy - 3, 3, 8, HD)
      p.rect(10, cy - 4, 12, 3, H)
      break
    case 'bun':
    case 'ponytail':
      p.ellipse(16, cy - 3, 7.8, 5, H)
      p.rect(9, cy - 3, 2, 4, H)
      p.rect(21, cy - 3, 2, 4, HD)
      if (look.hair === 'bun') p.disc(16, top - 2, 3, H)
      p.rect(10, cy - 4, 12, 2, H)
      break
    case 'sidepart':
      p.ellipse(16, cy - 3, 7.8, 5, H)
      p.rect(9, cy - 3, 2, 3, H)
      p.rect(21, cy - 3, 2, 3, HD)
      p.rect(10, cy - 4, 8, 2, H)
      p.rect(18, cy - 4, 4, 1, H)
      p.vline(18, cy - 8, cy - 5, HD)
      break
    default: // short
      p.ellipse(16, cy - 3, 7.8, 5, H)
      p.rect(9, cy - 3, 2, 3, H)
      p.rect(21, cy - 3, 2, 3, HD)
      p.rect(10, cy - 4, 12, 2, H)
      p.set(12, cy - 2, H)
      p.set(15, cy - 2, H)
      break
  }
  // highlight
  p.hline(12, 15, cy - 7, HL)
  p.set(11, cy - 6, HL)
}

function hatFront(c: Ctx, cy: number): void {
  const { p, look } = c
  const hat = look.hat ?? 'none'
  if (hat === 'none') return
  const col = hex(look.hatColor ?? '#2f3b52')
  const dark = hueShade(col, 0.75)
  if (hat === 'cap') {
    p.ellipse(16, cy - 4, 8, 4.5, col)
    p.rect(8, cy - 3, 16, 2, col)
    p.rect(9, cy - 1, 14, 1, dark)
    p.set(16, cy - 8, hueShade(col, 1.3))
  } else if (hat === 'beanie') {
    p.ellipse(16, cy - 4, 8, 5, col)
    p.rect(8, cy - 3, 16, 3, dark)
    for (let x = 9; x < 24; x += 2) p.set(x, cy - 2, col)
    p.disc(16, cy - 10, 1.6, hueShade(col, 1.2))
  } else if (hat === 'bucket') {
    p.ellipse(16, cy - 4, 7, 4, col)
    p.rect(6, cy - 2, 20, 2, dark)
  } else if (hat === 'helmet') {
    p.ellipse(16, cy - 4, 8.5, 5.5, col)
    p.rect(8, cy - 2, 16, 1, dark)
    p.hline(12, 20, cy - 8, hueShade(col, 1.3))
  }
}

// ---------------------------------------------------------------- side (facing left; right is mirrored)

function paintSide(c: Ctx): void {
  const { p, look } = c
  const oy = c.oy
  const sit = c.pose === 'sit'
  const f = sit ? 0 : c.frame
  const legTop = 33 + oy
  const bare = look.bottom === 'shorts' || look.bottom === 'skirt'
  // back leg, then front leg
  const back = f === 1 ? 3 : f === 3 ? -3 : 0
  if (sit) {
    p.rect(9, legTop, 9, 4, c.bot)
    p.rect(9, legTop + 3, 4, 5, bare ? c.skinD : c.botD)
    p.rect(7, legTop + 7, 6, 2, c.shoe)
  } else {
    sideLeg(c, 14 + back, legTop, false, bare)
    sideLeg(c, 14 - back, legTop, true, bare)
  }
  if (look.extras?.includes('backpack')) p.rect(19, 22 + oy, 5, 10, hueShade(c.top2, 0.6))
  // torso
  const kind = look.top
  const base = kind === 'apron' ? c.top2 : c.top
  p.rect(12, 21 + oy, 8 + Math.min(1, c.w), 13, base)
  p.rect(12, 21 + oy, 2, 13, hueShade(base, 1.08))
  p.rect(12, 33 + oy, 9, 1, hueShade(base, 0.75))
  if (kind === 'vest') {
    p.rect(11, 22 + oy, 3, 11, c.top2)
    p.rect(14, 21 + oy, 6, 12, c.top)
  }
  if (kind === 'apron') p.rect(11, 24 + oy, 4, 9, c.top)
  if (kind === 'blazer' || kind === 'suit') p.rect(11, 22 + oy, 2, 7, hex('#f2f0ea'))
  if (kind === 'dress') p.rect(10, 30 + oy, 12, 4, base)
  if (kind === 'hoodie') p.rect(16, 20 + oy, 4, 3, c.topD)
  // arm swings opposite to the front leg
  const armX = sit ? 13 : 15 + (f === 1 ? -2 : f === 3 ? 2 : 0)
  const sleeveLong = !['tee', 'tank', 'jersey', 'dress', 'apron', 'vest'].includes(kind)
  const sleeve = kind === 'vest' || kind === 'apron' ? c.top2 : c.top
  for (let i = 0; i < 10; i++) {
    const covered = kind !== 'tank' && (sleeveLong || i < 3)
    p.rect(armX, 22 + oy + i, 3, 1, covered ? hueShade(sleeve, 0.9) : c.skinD)
  }
  p.rect(armX, 32 + oy, 3, 2, c.skin)
  // head
  const cy = 13 + oy
  p.rect(14, 19 + oy, 4, 3, c.skinD)
  p.ellipse(15.5, cy + 0.5, 6.6, 7.3, c.skin)
  p.rect(9, cy - 1, 1, 5, c.skinL)
  p.set(8, cy + 3, c.skin) // nose
  p.rect(11, cy + 1, 1, 2, EYE)
  p.set(11, cy + 1, mix(EYE, rgb(255, 255, 255), 0.35))
  p.rect(10, cy + 5, 2, 1, hueShade(c.skin, 0.68))
  p.set(13, cy + 3, withAlpha(hex('#ff8a8a'), 90))
  p.rect(17, cy + 1, 2, 2, c.skinD) // ear
  const extras = look.extras ?? []
  if (extras.includes('beard')) {
    p.rect(9, cy + 3, 9, 4, c.hairD)
    p.rect(10, cy + 5, 2, 1, hueShade(c.skin, 0.6))
  } else if (extras.includes('mustache')) p.rect(9, cy + 4, 3, 1, c.hairD)
  if (look.glasses && look.glasses !== 'none') {
    const fr = look.glasses === 'sun' ? hex('#15151a') : hex('#2b2430')
    if (look.glasses === 'sun') p.rect(9, cy, 4, 3, fr)
    else p.stroke(9, cy, 4, 3, fr)
    p.hline(13, 17, cy + 1, fr)
  }
  if (extras.includes('airpods')) p.set(18, cy + 3, hex('#ffffff'))
  if (look.hair !== 'bald') p.rect(10, cy - 1, 2, 1, c.hairD)
  hairSide(c, cy)
  hatSide(c, cy)
  if (extras.includes('headphones')) {
    p.rect(16, cy, 3, 4, hex('#2b2b33'))
    p.vline(17, cy - 7, cy - 1, hex('#2b2b33'))
  }
}

function sideLeg(c: Ctx, x: number, top: number, front: boolean, bare: boolean): void {
  const { p, look } = c
  for (let y = 0; y < 8; y++) {
    const covered = !bare || y < 4
    p.rect(x, top + y, 4, 1, covered ? (front ? c.bot : c.botD) : front ? c.skin : c.skinD)
  }
  const s = front ? c.shoe : c.shoeD
  if (look.shoes === 'heels') {
    p.rect(x - 1, top + 8, 4, 1, s)
    p.set(x + 3, top + 9, s)
  } else {
    p.rect(x - 2, top + 8, 6, 2, s)
    p.rect(x - 2, top + 9, 6, 1, mix(s, rgb(255, 255, 255), look.shoes === 'sneakers' ? 0.7 : 0.1))
  }
}

function hairSide(c: Ctx, cy: number): void {
  const { p, look } = c
  const H = c.hair
  const HD = c.hairD
  switch (look.hair) {
    case 'bald':
      return
    case 'buzz':
      p.ellipse(16, cy - 3, 6.5, 4.2, withAlpha(H, 200))
      return
    case 'mohawk':
      p.rect(11, cy - 10, 8, 4, H)
      return
    case 'afro':
      p.ellipse(17, cy - 2, 9, 8, H)
      return
    case 'long':
    case 'wavy':
    case 'braids':
      p.ellipse(16.5, cy - 3, 7, 5.5, H)
      p.rect(16, cy - 2, 6, 13, H)
      p.rect(20, cy, 2, 11, HD)
      break
    case 'bob':
      p.ellipse(16.5, cy - 3, 7, 5.5, H)
      p.rect(16, cy - 2, 6, 8, H)
      break
    case 'ponytail':
      p.ellipse(16.5, cy - 3, 7, 5, H)
      p.rect(16, cy - 2, 5, 4, H)
      p.rect(21, cy - 2, 3, 9, HD)
      break
    case 'bun':
      p.ellipse(16.5, cy - 3, 7, 5, H)
      p.rect(16, cy - 2, 5, 4, H)
      p.disc(21, cy - 6, 3, H)
      break
    case 'curly':
      p.ellipse(16.5, cy - 3, 8, 5.5, H)
      for (let y = cy - 2; y < cy + 4; y += 2) p.disc(21, y, 1.6, H)
      break
    default:
      p.ellipse(16.5, cy - 3, 7, 5, H)
      p.rect(16, cy - 2, 6, 4, H)
      p.rect(9, cy - 5, 5, 2, H)
  }
  p.hline(12, 16, cy - 7, c.hairL)
}

function hatSide(c: Ctx, cy: number): void {
  const { p, look } = c
  const hat = look.hat ?? 'none'
  if (hat === 'none') return
  const col = hex(look.hatColor ?? '#2f3b52')
  const dark = hueShade(col, 0.75)
  if (hat === 'cap') {
    p.ellipse(16.5, cy - 4, 7, 4.5, col)
    p.rect(5, cy - 2, 7, 2, dark)
  } else if (hat === 'beanie') {
    p.ellipse(16.5, cy - 4, 7.5, 5, col)
    p.rect(9, cy - 3, 15, 3, dark)
  } else if (hat === 'bucket') {
    p.ellipse(16.5, cy - 4, 6.5, 4, col)
    p.rect(7, cy - 2, 19, 2, dark)
  } else {
    p.ellipse(16.5, cy - 4, 8, 5.5, col)
    p.rect(8, cy - 2, 17, 1, dark)
  }
}

// ---------------------------------------------------------------- back

function paintBack(c: Ctx): void {
  const { p, look } = c
  const oy = c.oy
  const sit = c.pose === 'sit'
  const step = sit ? 0 : c.frame === 1 ? 1 : c.frame === 3 ? -1 : 0
  legsFront(c, -step, sit)
  const bw = c.w
  const tx = 10 - bw
  const tw = 12 + bw * 2
  const base = look.top === 'apron' ? c.top2 : look.top === 'vest' ? c.top : c.top
  p.rect(tx + 1, 21 + oy, tw - 2, 1, base)
  p.rect(tx, 22 + oy, tw, 12, base)
  p.rect(tx, 22 + oy, 2, 12, hueShade(base, 1.08))
  p.rect(tx + tw - 2, 22 + oy, 2, 12, hueShade(base, 0.8))
  p.rect(tx, 33 + oy, tw, 1, hueShade(base, 0.75))
  if (look.top === 'hoodie') {
    p.rect(12, 20 + oy, 8, 4, c.topD)
    p.rect(13, 21 + oy, 6, 2, hueShade(c.top, 0.65))
  }
  if (look.top === 'apron') {
    p.line(tx + 2, 28 + oy, tx + tw - 3, 28 + oy, c.top)
  }
  const armSwing = sit ? 0 : step
  armFront(c, tx - 2, 22 + oy - armSwing, 'l')
  armFront(c, tx + tw, 22 + oy + armSwing, 'r')
  if (look.extras?.includes('backpack')) {
    const bp = hueShade(c.top2, 0.7)
    p.rect(tx + 1, 23 + oy, tw - 2, 10, bp)
    p.rect(tx + 1, 23 + oy, tw - 2, 1, hueShade(bp, 1.25))
    p.rect(tx + 3, 28 + oy, tw - 6, 4, hueShade(bp, 0.8))
    p.set(16, 27 + oy, hex('#d8d8d8'))
  }
  // head from behind: all hair
  const cy = 13 + oy
  p.rect(14, 19 + oy, 4, 3, c.skinD)
  p.ellipse(16, cy + 0.5, 7, 7.3, c.skin)
  p.rect(8, cy + 1, 1, 2, c.skinD)
  p.rect(23, cy + 1, 1, 2, c.skinD)
  const H = c.hair
  switch (look.hair) {
    case 'bald':
      p.set(14, cy - 4, c.skinL)
      break
    case 'buzz':
      p.ellipse(16, cy - 1, 7, 6.5, withAlpha(H, 200))
      break
    case 'mohawk':
      p.rect(14, cy - 10, 4, 18, H)
      break
    case 'afro':
      p.ellipse(16, cy - 2, 10.5, 9, H)
      break
    case 'long':
    case 'wavy':
    case 'braids':
      p.ellipse(16, cy - 1, 8, 7.5, H)
      p.rect(9, cy, 14, 11, H)
      p.rect(16, cy + 1, 1, 10, c.hairD)
      break
    case 'bob':
      p.ellipse(16, cy - 1, 8.5, 7.5, H)
      p.rect(8, cy, 16, 6, H)
      break
    case 'ponytail':
      p.ellipse(16, cy - 1, 7.5, 7, H)
      p.rect(15, cy + 3, 3, 9, c.hairD)
      p.rect(14, cy + 2, 5, 1, hex('#d84a6a'))
      break
    case 'bun':
      p.ellipse(16, cy - 1, 7.5, 7, H)
      p.disc(16, cy - 8, 3.2, c.hairD)
      break
    case 'curly':
      p.ellipse(16, cy - 1, 8.5, 7.5, H)
      for (let x = 9; x <= 23; x += 3) p.disc(x, cy + 5, 1.6, H)
      break
    default:
      p.ellipse(16, cy - 1, 7.6, 7, H)
      p.rect(10, cy + 3, 12, 2, H)
  }
  if (look.hair !== 'bald') p.hline(12, 18, cy - 7, c.hairL)
  const hat = look.hat ?? 'none'
  if (hat !== 'none') {
    const col = hex(look.hatColor ?? '#2f3b52')
    p.ellipse(16, cy - 4, 8, 5, col)
    p.rect(8, cy - 2, 16, 2, hueShade(col, 0.75))
    if (hat === 'cap') p.rect(14, cy - 1, 4, 1, hueShade(col, 0.6))
  }
  if (look.extras?.includes('headphones')) p.hline(9, 22, cy - 7, hex('#2b2b33'))
}

// ---------------------------------------------------------------- swimming

function paintSwim(c: Ctx): void {
  const { p, look } = c
  const bob = c.frame % 2
  const cy = 22 + bob
  // shoulders breaking the surface, arm mid-stroke
  p.rect(10, cy + 7, 12, 3, c.skinD)
  const arm = c.frame === 1 ? -1 : c.frame === 3 ? 1 : 0
  if (arm) p.rect(arm < 0 ? 6 : 22, cy + 3, 4, 3, c.skin)
  p.ellipse(16, cy + 0.5, 7, 7, c.skin)
  if (c.dir !== 3) {
    p.rect(12, cy + 1, 1, 2, EYE)
    p.rect(19, cy + 1, 1, 2, EYE)
  }
  if (look.hair !== 'bald') {
    const H = c.hair
    p.ellipse(16, cy - 3, 7.5, 4.6, H)
    if (c.dir === 3) p.ellipse(16, cy, 7, 6, H)
  }
  // water around them
  const water = rgb(220, 240, 255, 200)
  p.hline(5, 27, cy + 9, water)
  p.hline(8, 24, cy + 10, rgb(160, 210, 240, 160))
  p.set(4 + bob, cy + 8, water)
  p.set(27 - bob, cy + 8, water)
}

/** A head-and-shoulders crop for dialogs: 24 x 26 art pixels from the front frame. */
export function paintPortrait(look: Look): Pix {
  const full = new Pix(PERSON_W, PERSON_H)
  paintPerson(full, look, 0, 0)
  const out = new Pix(26, 26)
  for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) out.data[y * 26 + x] = full.get(x + 3, y + 2)
  return out
}
