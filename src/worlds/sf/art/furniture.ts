// Indoor furniture and fittings: homes, offices, cafes, gyms, stores, the court. Conventions are in ./ART.md.
// Seats and screens face south (toward the viewer); wall things are painted flat and front-on.
import { rng } from '../../../engine/math'
import { type Color, Pix, hex, hueShade, mix, rgb, textWidth, withAlpha } from '../../../engine/art/pix'
import type { ObjectKind } from '../../../engine/types'

// ---------------------------------------------------------------- palette and helpers

const OUT = rgb(28, 22, 38)
const lit = (c: Color, f = 1.15) => hueShade(c, f)
const dim = (c: Color, f = 0.8) => hueShade(c, f)
/** Big furniture is edged with a darkened version of its own colour, not the character outline. */
const edge = (c: Color) => mix(hueShade(c, 0.45), OUT, 0.45)

const OAK = hex('#ad7d4f')
const WALNUT = hex('#7b4f34')
const BIRCH = hex('#d6b688')
const STEEL = hex('#9ba2ac')
const INK = hex('#2b2a33')
const WHITE = hex('#ebe7dd')
const BRASS = hex('#caa046')
const PAPER = hex('#f4f1e8')
const LEAF = hex('#4f8a46')
const POT = hex('#b8643f')
const SCREEN_BG = hex('#1d2a3e')

const sh = (a = 64) => rgb(0, 0, 0, a)

/** Soft round contact shadow. */
function shadow(p: Pix, cx: number, cy: number, rx: number, ry: number, a = 64): void {
  p.ellipse(cx, cy, rx, ry, sh(a))
}

const CORNER: readonly (readonly number[])[] = [[], [1], [2, 1], [3, 1, 1], [4, 2, 1, 1], [5, 3, 2, 1, 1]]

/** Rectangle with pixel-rounded corners (radius 0-5). */
function rr(p: Pix, x: number, y: number, w: number, h: number, c: Color, r = 1): void {
  const ins = CORNER[Math.max(0, Math.min(r, 5))]!
  for (let i = 0; i < h; i++) {
    const d = Math.min(i, h - 1 - i)
    const k = d < ins.length ? ins[d]! : 0
    if (w - 2 * k > 0) p.rect(x + k, y + i, w - 2 * k, 1, c)
  }
}

/** Soft boxy contact shadow under furniture. */
function shadowBox(p: Pix, x: number, y: number, w: number, h: number, a = 60): void {
  rr(p, x, y, w, h, sh(a), 2)
}

/** Paints into a fresh layer, outlines everything opaque in `ink`, then lays it over `p`. */
function inked(p: Pix, draw: (q: Pix) => void, ink: Color = OUT): void {
  const q = new Pix(p.w, p.h)
  draw(q)
  q.outline(ink)
  p.blit(q, 0, 0)
}

/** Wood with streaks of grain along x. */
function wood(p: Pix, x: number, y: number, w: number, h: number, c: Color, seed = 1, density = 0.45): void {
  p.rect(x, y, w, h, c)
  const r = rng(seed * 7919 + 13)
  const dk = hueShade(c, 0.86)
  const lt = hueShade(c, 1.07)
  for (let yy = y; yy < y + h; yy++) {
    let xx = x + r.int(-4, 6)
    while (xx < x + w) {
      const len = r.int(3, 10)
      if (r.chance(density)) {
        const a = Math.max(x, xx)
        const b = Math.min(x + w - 1, xx + len)
        if (b >= a) p.hline(a, b, yy, r.chance(0.75) ? dk : lt)
      }
      xx += len + r.int(2, 9)
    }
  }
}

/** Wood with streaks of grain running down (posts, doors, panels). */
function woodV(p: Pix, x: number, y: number, w: number, h: number, c: Color, seed = 1, step = 2): void {
  p.rect(x, y, w, h, c)
  const r = rng(seed * 104729 + 7)
  const dk = hueShade(c, 0.87)
  for (let xx = x + 1; xx < x + w; xx += step) {
    let yy = y + r.int(-3, 4)
    while (yy < y + h) {
      const len = r.int(3, 9)
      if (r.chance(0.5)) {
        const a = Math.max(y, yy)
        const b = Math.min(y + h - 1, yy + len)
        if (b >= a) p.vline(xx, a, b, dk)
      }
      yy += len + r.int(2, 8)
    }
  }
}

/** Centred text in the 3x5 font. */
function textC(p: Pix, s: string, cx: number, y: number, c: Color, scale = 1): void {
  p.text(s, Math.round(cx - textWidth(s, scale) / 2), y, c, scale)
}

/** Tapered furniture legs, lit on the left. */
function leg(p: Pix, x: number, y: number, h: number, c: Color, w = 2): void {
  p.rect(x, y, w, h, dim(c, 0.75))
  p.vline(x, y, y + h - 1, c)
}

/** A screen's lit content (also its glow): 0 code, 1 chart going up, 2 a video, 3 dashboard, 4 chat. */
function screenArt(p: Pix, x: number, y: number, w: number, h: number, kind: number, seed = 1): void {
  const r = rng(seed * 31 + kind)
  const bg = kind === 2 ? hex('#3a6ea8') : kind === 4 ? hex('#eef2f6') : SCREEN_BG
  p.rect(x, y, w, h, bg)
  if (kind === 0) {
    const cols = [hex('#e07bd0'), hex('#7ad6a0'), hex('#f2c46b'), hex('#8ab8ff'), hex('#d8dde6')]
    for (let yy = y + 1; yy < y + h - 1; yy += 2) {
      let xx = x + 1 + (r.chance(0.4) ? 2 : 0) + (r.chance(0.2) ? 2 : 0)
      while (xx < x + w - 2 && r.chance(0.85)) {
        const len = Math.min(r.int(1, 5), x + w - 2 - xx)
        p.hline(xx, xx + len - 1, yy, r.pick(cols))
        xx += len + 1
      }
    }
  } else if (kind === 1 || kind === 3) {
    // gridlines, then a line that goes up and to the right
    for (let yy = y + h - 3; yy > y; yy -= 3) p.hline(x + 1, x + w - 2, yy, mix(bg, hex('#8ab8ff'), 0.18))
    let py = y + h - 2
    for (let xx = x + 1; xx < x + w - 1; xx++) {
      const t = (xx - x) / w
      const ny = Math.round(y + h - 2 - (h - 4) * t * t - r.int(-1, 1))
      p.line(xx - 1, py, xx, Math.max(y + 1, ny), hex('#5fe39a'))
      py = Math.max(y + 1, ny)
    }
    if (kind === 3 && w > 12) for (let i = 0; i < 4; i++) p.rect(x + 2 + i * 3, y + h - 2 - (i + 1) * 2, 2, (i + 1) * 2, hex('#f2c46b'))
  } else if (kind === 2) {
    p.rect(x, y + Math.floor(h * 0.6), w, h - Math.floor(h * 0.6), hex('#4f9a54'))
    p.disc(x + w - 4, y + 3, 1.6, hex('#ffe58a'))
    p.ellipse(x + w * 0.35, y + h * 0.62, w * 0.2, 2, hex('#2f6e3a'))
  } else {
    for (let yy = y + 2; yy < y + h - 2; yy += 4) {
      const mine = r.chance(0.5)
      p.rect(mine ? x + w - 2 - r.int(4, w / 2) : x + 2, yy, r.int(4, Math.max(5, w / 2)), 2, mine ? hex('#4f8df0') : hex('#c9d0da'))
    }
  }
}

/** A monitor on a stand, facing south; `glow` paints only its lit screen. */
function monitor(p: Pix, x: number, y: number, w: number, h: number, kind: number, seed: number, glowOnly = false): void {
  if (!glowOnly) {
    p.rect(x + (w >> 1) - 1, y + h, 3, 3, INK)
    p.rect(x + (w >> 1) - 3, y + h + 2, 7, 1, dim(INK, 0.8))
    rr(p, x, y, w, h, INK, 1)
    p.hline(x + 1, x + w - 2, y, hex('#4a4a56'))
  }
  screenArt(p, x + 1, y + 1, w - 2, h - 2, kind, seed)
  if (!glowOnly) p.set(x + 1, y + 1, withAlpha(WHITE, 160))
}

/** A Pear laptop open toward the viewer. */
function laptop(p: Pix, x: number, y: number, kind: number, glowOnly = false): void {
  if (!glowOnly) {
    rr(p, x, y, 14, 9, hex('#c9ccd2'), 1)
    p.rect(x - 1, y + 9, 16, 4, hex('#b4b8c0'))
    p.hline(x, x + 13, y + 9, hex('#dfe2e6'))
    for (let i = 0; i < 6; i++) p.set(x + 2 + i * 2, y + 10, hex('#8d929b'))
    for (let i = 0; i < 6; i++) p.set(x + 1 + i * 2, y + 11, hex('#8d929b'))
    p.rect(x + 5, y + 12, 4, 1, hex('#9aa0a8'))
    p.hline(x - 1, x + 14, y + 13, hex('#6f747c'))
  }
  screenArt(p, x + 1, y + 1, 12, 7, kind, x + y)
}

/** A potted leafy plant (small, for tables and counters). */
function sprig(p: Pix, x: number, y: number, c = LEAF): void {
  p.rect(x, y + 4, 5, 4, POT)
  p.hline(x, x + 4, y + 4, lit(POT, 1.15))
  p.set(x + 2, y, c)
  p.rect(x + 1, y + 1, 3, 2, c)
  p.set(x, y + 2, lit(c, 1.2))
  p.set(x + 4, y + 2, dim(c, 0.8))
  p.set(x + 2, y + 3, dim(c, 0.75))
}

/** A coffee mug, 4 x 4. */
function mug(p: Pix, x: number, y: number, c = WHITE): void {
  p.rect(x, y, 3, 4, c)
  p.hline(x, x + 2, y, dim(hex('#5a3a28'), 1))
  p.set(x + 3, y + 1, dim(c, 0.8))
  p.set(x + 3, y + 2, dim(c, 0.8))
  p.vline(x + 2, y + 1, y + 3, dim(c, 0.82))
}

const buy = (price: number, category: string, comfort: number) => ({ price, category, comfort })

export const FURNITURE: ObjectKind[] = []
const add = (k: ObjectKind) => void FURNITURE.push(k)

/** The wall band is two tiles (64 px) tall. A wall thing's sprite fills it, bottom on the floor line,
 * with its art hung `top` px below the band's top, so posters and clocks sit above head height. */
const BAND = 64
function hang(top: number, k: ObjectKind): ObjectKind {
  const [w, h] = k.size
  const shift = (fn: (p: Pix, f: number, v: number) => void) => (p: Pix, f: number, v: number) => {
    const q = new Pix(w, h)
    fn(q, f, v)
    p.blit(q, 0, top)
  }
  return {
    ...k,
    size: [w, BAND],
    paint: shift(k.paint),
    ...(k.glow ? { glow: shift(k.glow) } : {}),
    ...(k.light ? { light: { ...k.light, at: [k.light.at?.[0] ?? w / 2, (k.light.at?.[1] ?? h / 2) + top] as const } } : {}),
  }
}

// ---------------------------------------------------------------- beds

/**
 * A bed facing south: headboard at the top, then pillows, a turned-down sheet, the duvet
 * draping over the foot, the frame's front and its legs. `top` is where the mattress starts.
 */
function bed(
  p: Pix,
  o: { w: number; h: number; top: number; duvet: Color; frame: Color; pillows: number; head?: (p: Pix) => void; throwC?: Color; seed?: number },
): void {
  const { w, h, top, duvet, frame } = o
  shadowBox(p, 1, top + 4, w - 1, h - top - 4, 64)
  o.head?.(p)
  inked(
    p,
    (q) => {
      const x0 = 2
      const mw = w - 4
      const foot = h - 12 // where the duvet turns down over the foot
      // mattress and sheet
      q.rect(x0, top, mw, foot - top, PAPER)
      q.hline(x0, x0 + mw - 1, top, lit(PAPER, 1.1))
      // pillows
      const pw = Math.floor((mw - 4 - (o.pillows - 1) * 2) / o.pillows)
      for (let i = 0; i < o.pillows; i++) {
        const px = x0 + 2 + i * (pw + 2)
        rr(q, px, top + 2, pw, 10, hex('#bdb6a6'), 3)
        rr(q, px + 1, top + 2, pw - 2, 8, hex('#f7f5ef'), 3)
        q.hline(px + 3, px + pw - 4, top + 3, hex('#ffffff'))
        q.hline(px + 2, px + pw - 3, top + 8, hex('#e2ddd1'))
        q.set(px + 3, top + 5, hex('#dcd7cb'))
        q.set(px + pw - 4, top + 6, hex('#dcd7cb'))
        q.vline(px + (pw >> 1), top + 4, top + 6, hex('#e6e1d6'))
      }
      // duvet: the turned-down sheet, then the cover and its drape over the sides and foot
      const dy = top + 14
      q.rect(x0 - 1, dy, mw + 2, foot - dy, duvet)
      q.noise(x0, dy + 3, mw, foot - dy - 3, 0.05, o.seed ?? 3)
      q.rect(x0, dy, mw, 3, PAPER)
      q.hline(x0, x0 + mw - 1, dy + 3, dim(duvet, 0.75))
      q.hline(x0, x0 + mw - 1, dy + 4, lit(duvet, 1.1))
      q.vline(x0 - 1, dy, foot + 3, lit(duvet, 1.05))
      q.vline(x0 + mw, dy, foot + 3, dim(duvet, 0.7))
      // quilting stitches and a few soft folds
      for (let yy = dy + 9; yy < foot - 2; yy += 6) for (let xx = x0 + 3; xx < x0 + mw - 2; xx += 2) q.set(xx, yy, dim(duvet, 0.9))
      for (let xx = x0 + 8; xx < x0 + mw - 4; xx += 10) for (let yy = dy + 6; yy < foot - 2; yy += 2) q.set(xx, yy, dim(duvet, 0.9))
      q.line(x0 + 4, dy + 8, x0 + 9, dy + 12, dim(duvet, 0.88))
      q.line(x0 + mw - 6, dy + 10, x0 + mw - 10, dy + 16, dim(duvet, 0.88))
      if (o.throwC) {
        const ty = foot - 9
        q.rect(x0 - 1, ty, mw + 2, 7, o.throwC)
        q.hline(x0 - 1, x0 + mw, ty, lit(o.throwC, 1.15))
        for (let xx = x0 + 1; xx < x0 + mw; xx += 3) q.vline(xx, ty + 1, ty + 5, dim(o.throwC, 0.88))
        q.rect(x0 - 1, foot, mw + 2, 4, dim(o.throwC, 0.8))
      }
      // the drape over the foot
      q.rect(x0 - 1, foot, mw + 2, 4, o.throwC ? dim(o.throwC, 0.8) : dim(duvet, 0.8))
      q.hline(x0 - 1, x0 + mw, foot, o.throwC ? lit(o.throwC, 1.05) : lit(duvet, 1.0))
      // frame front and legs
      wood(q, 1, foot + 4, w - 2, 4, frame, o.seed ?? 3)
      q.hline(1, w - 2, foot + 4, lit(frame, 1.15))
      q.hline(1, w - 2, foot + 7, dim(frame, 0.7))
      leg(q, 2, foot + 8, 2, frame)
      leg(q, w - 4, foot + 8, 2, frame)
    },
    edge(duvet),
  )
}

/** A plain wooden headboard. */
function woodHead(w: number, hh: number, c: Color, seed: number) {
  return (p: Pix) =>
    inked(
      p,
      (q) => {
        woodV(q, 1, 3, w - 2, hh - 2, c, seed, 3)
        // a top cap that catches the light, panels, a shadow where it meets the mattress
        q.rect(0, 1, w, 3, lit(c, 1.12))
        q.hline(0, w - 1, 1, lit(c, 1.3))
        q.hline(0, w - 1, 3, dim(c, 0.85))
        for (let x = 4; x < w - 4; x += w > 40 ? 15 : 12) {
          q.vline(x, 5, hh - 2, dim(c, 0.72))
          q.vline(x + 1, 5, hh - 2, lit(c, 1.08))
        }
        q.rect(1, hh - 1, w - 2, 2, dim(c, 0.7))
        q.vline(1, 4, hh, lit(c, 1.12))
      },
      edge(c),
    )
}

add({
  id: 'air_mattress',
  name: 'Air mattress',
  foot: [1, 2],
  size: [32, 64],
  use: 'sleep',
  ...buy(40, 'bed', 0),
  paint(p) {
    shadowBox(p, 2, 8, 30, 56, 56)
    const c = hex('#4f6f9e')
    inked(
      p,
      (q) => {
        rr(q, 3, 6, 26, 55, dim(c, 0.7), 4)
        rr(q, 3, 4, 26, 52, c, 4)
        for (let y = 10; y < 53; y += 6) {
          q.hline(5, 26, y, dim(c, 0.84))
          q.hline(5, 26, y + 1, lit(c, 1.08))
        }
        q.vline(4, 8, 51, lit(c, 1.15))
        q.vline(27, 8, 51, dim(c, 0.88))
        // a flat pillow with no case
        rr(q, 7, 7, 18, 9, hex('#dfe3e6'), 3)
        q.hline(9, 22, 14, hex('#b6bdc6'))
        q.hline(9, 21, 8, hex('#f6f7f7'))
        q.line(12, 10, 15, 12, hex('#c4cad2'))
        // a grey blanket kicked down to the foot
        const b = hex('#8a8577')
        q.poly([3, 33, 16, 30, 29, 32, 29, 54, 26, 57, 6, 57, 3, 52], b)
        q.line(5, 36, 14, 40, dim(b, 0.8))
        q.line(17, 33, 25, 41, dim(b, 0.8))
        q.line(8, 46, 20, 49, dim(b, 0.8))
        q.line(5, 35, 13, 39, lit(b, 1.15))
        q.hline(5, 27, 56, dim(b, 0.75))
        // a phone left on the pillow, and its cable
        q.rect(21, 18, 3, 5, INK)
        q.set(22, 19, hex('#3c4a64'))
        q.line(22, 23, 26, 28, WHITE)
        q.line(26, 28, 29, 28, WHITE)
        // the valve
        q.rect(27, 58, 2, 2, hex('#2d3e5c'))
      },
      edge(c),
    )
  },
})

add({
  id: 'bed_single',
  name: 'Single bed',
  foot: [1, 2],
  size: [32, 72],
  use: 'sleep',
  ...buy(300, 'bed', 2),
  paint(p) {
    bed(p, { w: 32, h: 72, top: 12, duvet: hex('#5d7fa6'), frame: BIRCH, pillows: 1, head: woodHead(32, 13, BIRCH, 2), seed: 5 })
  },
})

const DUVETS = [hex('#3e5878'), hex('#7d9a76'), hex('#b5664b')]
add({
  id: 'bed_double',
  name: 'Double bed',
  foot: [2, 2],
  size: [64, 78],
  variants: 3,
  use: 'sleep',
  ...buy(900, 'bed', 4),
  paint(p, _f, v) {
    const duvet = DUVETS[v % 3]!
    bed(p, { w: 64, h: 78, top: 15, duvet, frame: WALNUT, pillows: 2, head: woodHead(64, 16, WALNUT, 4 + v), seed: 7 + v })
  },
})

add({
  id: 'bed_luxury',
  name: 'Luxury bed',
  foot: [2, 2],
  size: [64, 84],
  use: 'sleep',
  ...buy(4000, 'bed', 7),
  paint(p) {
    const velvet = hex('#5f6878')
    bed(p, {
      w: 64,
      h: 84,
      top: 22,
      duvet: hex('#ece6d8'),
      frame: dim(velvet, 0.8),
      pillows: 3,
      throwC: hex('#c59a4c'),
      seed: 11,
      head: (hp) =>
        inked(
          hp,
          (q) => {
            // a tall upholstered headboard, buttoned in diamonds
            rr(q, 0, 1, 64, 23, velvet, 4)
            q.rect(1, 20, 62, 3, dim(velvet, 0.7))
            q.hline(3, 60, 1, lit(velvet, 1.25))
            q.hline(1, 62, 2, lit(velvet, 1.12))
            for (let row = 0; row < 3; row++)
              for (let i = 0; i < 9; i++) {
                const bx = 5 + i * 7 + (row % 2 ? 3 : 0)
                const by = 5 + row * 5
                if (bx > 60) continue
                q.set(bx, by, dim(velvet, 0.62))
                q.set(bx - 1, by - 1, lit(velvet, 1.12))
                q.line(bx + 1, by + 1, bx + 3, by + 3, dim(velvet, 0.86))
                q.line(bx - 1, by + 1, bx - 3, by + 3, dim(velvet, 0.86))
              }
            q.vline(0, 4, 20, lit(velvet, 1.15))
          },
          edge(velvet),
        ),
    })
    // two velvet accent cushions in front of the pillows
    const gold = hex('#c59a4c')
    for (const [x, c] of [[13, gold], [39, gold], [26, hex('#5f6878')]] as const) {
      const w = c === gold ? 12 : 12
      rr(p, x, 31, w, 8, dim(c, 0.62), 2)
      rr(p, x, 30, w, 7, c, 2)
      p.hline(x + 2, x + w - 3, 31, lit(c, 1.25))
      p.hline(x + 2, x + w - 3, 35, dim(c, 0.85))
    }
  },
})

add({
  id: 'futon',
  name: 'Futon',
  foot: [2, 1],
  size: [64, 44],
  use: 'sleep',
  ...buy(150, 'bed', 1),
  paint(p) {
    shadowBox(p, 2, 34, 62, 10, 64)
    const m = hex('#37445a')
    inked(
      p,
      (q) => {
        // pine frame: back rail and arms
        wood(q, 3, 2, 58, 4, BIRCH, 21)
        q.hline(3, 60, 2, lit(BIRCH, 1.2))
        for (const x of [2, 58]) {
          woodV(q, x, 2, 4, 38, BIRCH, x)
          q.vline(x, 2, 39, lit(BIRCH, 1.15))
          q.vline(x + 3, 2, 39, dim(BIRCH, 0.75))
        }
        // the mattress folded into a sofa
        rr(q, 6, 5, 52, 17, m, 2)
        q.hline(7, 56, 5, lit(m, 1.2))
        rr(q, 6, 20, 52, 12, lit(m, 1.08), 2)
        q.hline(7, 56, 20, lit(m, 1.25))
        q.rect(6, 31, 52, 5, dim(m, 0.72))
        for (let x = 12; x < 56; x += 9)
          for (const y of [10, 16, 25]) {
            q.set(x, y, dim(m, 0.6))
            q.set(x, y - 1, lit(m, 1.2))
          }
        q.noise(6, 5, 52, 31, 0.05, 4)
        // front rail
        wood(q, 3, 36, 58, 3, BIRCH, 22)
        q.hline(3, 60, 36, lit(BIRCH, 1.1))
        leg(q, 3, 39, 3, BIRCH)
        leg(q, 59, 39, 3, BIRCH)
      },
      edge(BIRCH),
    )
  },
})

add({
  id: 'bunk_bed',
  name: 'Bunk bed',
  foot: [1, 2],
  size: [32, 94],
  use: 'sleep',
  ...buy(400, 'bed', 1),
  paint(p) {
    const f = hex('#6d7f93')
    shadowBox(p, 1, 32, 31, 62, 60)
    inked(
      p,
      (q) => {
        // the lower bunk, mostly in the upper one's shadow
        q.rect(3, 62, 26, 18, dim(hex('#b5664b'), 0.7))
        q.rect(3, 62, 26, 3, mix(dim(PAPER, 0.7), OUT, 0.2))
        q.rect(3, 65, 26, 13, hex('#a65c44'))
        q.hline(3, 28, 65, lit(hex('#a65c44'), 1.1))
        // posts
        for (const x of [1, 28]) {
          q.rect(x, 2, 3, 90, f)
          q.vline(x, 2, 91, lit(f, 1.2))
          q.vline(x + 2, 2, 91, dim(f, 0.7))
        }
        // lower front rail
        q.rect(3, 80, 26, 3, dim(hex('#a65c44'), 0.78))
        q.rect(1, 83, 30, 4, f)
        q.hline(1, 30, 83, lit(f, 1.2))
        q.hline(1, 30, 86, dim(f, 0.7))
        // upper bunk: mattress, pillow, blanket, guard rail
        q.rect(3, 6, 26, 46, PAPER)
        rr(q, 6, 8, 20, 9, hex('#f7f5ef'), 3)
        q.hline(8, 23, 15, hex('#cfcabd'))
        const d = hex('#4d7b8c')
        q.rect(3, 22, 26, 30, d)
        q.rect(3, 22, 26, 3, PAPER)
        q.hline(3, 28, 25, dim(d, 0.75))
        q.line(6, 30, 11, 35, dim(d, 0.85))
        q.line(24, 34, 19, 42, dim(d, 0.85))
        q.rect(3, 52, 26, 3, dim(d, 0.78))
        q.rect(1, 55, 30, 5, f)
        q.hline(1, 30, 55, lit(f, 1.2))
        q.hline(1, 30, 59, dim(f, 0.7))
        // head rail, and the guard rail along the top bunk's open side
        q.rect(1, 4, 30, 2, f)
        q.hline(1, 30, 4, lit(f, 1.25))
        q.rect(26, 6, 2, 30, lit(f, 1.05))
        q.vline(27, 6, 35, dim(f, 0.75))
        q.rect(24, 34, 4, 2, f)
        // the ladder down the right side
        for (let y = 62; y < 90; y += 6) q.rect(22, y, 7, 2, lit(f, 1.1))
        q.vline(21, 58, 91, dim(f, 0.8))
        q.rect(1, 4, 3, 2, lit(f, 1.25))
      },
      edge(f),
    )
  },
})

// ---------------------------------------------------------------- seating

/**
 * A sofa facing south across `w` pixels from `x`: backrest, arms, seat cushions, plinth and legs.
 * `seats` sets the cushion seams. The seat's front edge sits 19 px above the sprite bottom `H`.
 */
function sofa(p: Pix, x: number, w: number, H: number, c: Color, seats: number, o: { arm?: number; legs?: Color; pillows?: Color[]; tuft?: boolean } = {}): void {
  const arm = o.arm ?? 9
  const seatY = H - 29
  const front = H - 19
  const base = H - 10
  shadowBox(p, x + 1, H - 9, w - 1, 8, 66)
  inked(
    p,
    (q) => {
      // backrest: lit top, then the back cushions
      rr(q, x + 1, 3, w - 2, seatY - 1, c, 3)
      rr(q, x + 1, 3, w - 2, 5, lit(c, 1.16), 2)
      q.hline(x + 3, x + w - 4, 3, lit(c, 1.3))
      const inner = w - arm * 2
      const cw = inner / seats
      for (let i = 0; i < seats; i++) {
        const cx = Math.round(x + arm + i * cw)
        rr(q, cx, 7, Math.round(cw) - 1, seatY - 6, lit(c, 1.04), 2)
        q.hline(cx + 2, cx + Math.round(cw) - 4, 8, lit(c, 1.14))
        q.rect(cx, seatY - 2, Math.round(cw) - 1, 2, dim(c, 0.82))
        if (o.tuft) for (let ty = 11; ty < seatY - 3; ty += 5) q.set(cx + Math.round(cw / 2), ty, dim(c, 0.7))
      }
      // seat cushions: top faces, then their fronts
      for (let i = 0; i < seats; i++) {
        const cx = Math.round(x + arm + i * cw)
        const ww = Math.round(cw) - 1
        rr(q, cx, seatY, ww, front - seatY + 1, lit(c, 1.1), 2)
        q.hline(cx + 2, cx + ww - 3, seatY, lit(c, 1.24))
        q.rect(cx, front, ww, base - front, dim(c, 0.84))
        q.hline(cx + 1, cx + ww - 2, front, lit(c, 1.02))
        q.hline(cx + 1, cx + ww - 2, base - 1, dim(c, 0.72))
      }
      // arms
      for (const ax of [x, x + w - arm]) {
        const left = ax === x
        rr(q, ax, seatY - 10, arm, base - seatY + 10, left ? lit(c, 1.04) : dim(c, 0.9), 3)
        rr(q, ax, seatY - 10, arm, 6, lit(c, left ? 1.22 : 1.12), 3)
        q.hline(ax + 2, ax + arm - 3, seatY - 10, lit(c, 1.32))
        q.vline(left ? ax + arm - 1 : ax, seatY - 4, base - 1, dim(c, 0.72))
      }
      // plinth and legs
      q.rect(x + 1, base, w - 2, 3, dim(c, 0.62))
      const lc = o.legs ?? WALNUT
      for (const lx of [x + 3, x + w - 5]) leg(q, lx, base + 3, H - base - 6, lc)
      if (w > 64) leg(q, x + (w >> 1) - 1, base + 3, H - base - 7, lc)
      q.noise(x, 3, w, base, 0.045, w + seats)
      // throw pillows in the corners
      o.pillows?.forEach((pc, i) => {
        const px = i === 0 ? x + arm + 1 : x + w - arm - 12
        rr(q, px, seatY - 9, 11, 10, pc, 3)
        q.hline(px + 2, px + 8, seatY - 9, lit(pc, 1.25))
        q.hline(px + 2, px + 8, seatY, dim(pc, 0.75))
        q.line(px + 3, seatY - 6, px + 6, seatY - 3, dim(pc, 0.88))
      })
    },
    edge(c),
  )
}

const COUCHES = [hex('#556f93'), hex('#c49a3e'), hex('#7d9474'), hex('#b4654a')]
add({
  id: 'couch',
  name: 'Couch',
  foot: [3, 1],
  size: [96, 52],
  variants: 4,
  use: 'sit',
  ...buy(1200, 'seating', 4),
  paint(p, _f, v) {
    const c = COUCHES[v % 4]!
    const pc = [hex('#e8dcc2'), hex('#3c4a63'), hex('#e3b86a'), hex('#e8dcc2')][v % 4]!
    sofa(p, 2, 92, 52, c, 3, { pillows: [pc, v % 2 ? hex('#d77d5b') : hex('#e8dcc2')] })
  },
})

add({
  id: 'sectional',
  name: 'Sectional sofa',
  foot: [3, 2],
  size: [96, 84],
  use: 'sit',
  ...buy(2800, 'seating', 6),
  paint(p) {
    const c = hex('#8d8f95')
    const seat = lit(c, 1.1)
    shadowBox(p, 2, 40, 62, 9, 66)
    shadowBox(p, 60, 74, 35, 9, 66)
    inked(
      p,
      (q) => {
        // the back runs the whole width; the chaise reaches south on the right
        rr(q, 1, 3, 94, 22, c, 3)
        rr(q, 1, 3, 94, 5, lit(c, 1.16), 2)
        q.hline(3, 92, 3, lit(c, 1.3))
        for (let i = 0; i < 3; i++) {
          const cx = 10 + i * 25
          rr(q, cx, 7, 24, 17, lit(c, 1.04), 2)
          q.hline(cx + 2, cx + 21, 8, lit(c, 1.14))
          q.rect(cx, 22, 24, 2, dim(c, 0.82))
        }
        // seat cushions: two on the main run, one long one on the chaise
        for (const cx of [10, 36]) {
          rr(q, cx, 24, 25, 11, seat, 2)
          q.hline(cx + 2, cx + 22, 24, lit(c, 1.24))
          q.rect(cx, 34, 25, 8, dim(c, 0.84))
          q.hline(cx + 1, cx + 23, 34, lit(c, 1.02))
        }
        rr(q, 61, 24, 25, 48, seat, 2)
        q.hline(63, 83, 24, lit(c, 1.24))
        q.vline(61, 35, 70, lit(c, 1.18))
        q.rect(61, 71, 25, 8, dim(c, 0.84))
        q.hline(62, 84, 71, lit(c, 1.02))
        // arms: a short one on the left, a long one down the chaise
        rr(q, 1, 13, 9, 30, lit(c, 1.04), 3)
        rr(q, 1, 13, 9, 6, lit(c, 1.22), 3)
        q.vline(9, 19, 41, dim(c, 0.72))
        rr(q, 86, 13, 9, 67, dim(c, 0.95), 3)
        rr(q, 86, 13, 9, 59, lit(c, 1.12), 3)
        q.vline(86, 19, 71, lit(c, 1.25))
        q.rect(86, 72, 9, 7, dim(c, 0.8))
        // plinths and legs
        q.rect(2, 42, 59, 3, dim(c, 0.62))
        q.rect(61, 79, 34, 3, dim(c, 0.62))
        for (const lx of [3, 30, 57]) leg(q, lx, 45, 3, WALNUT)
        for (const lx of [63, 91]) leg(q, lx, 82, 2, WALNUT)
        q.noise(1, 3, 94, 79, 0.045, 9)
        // a folded throw on the chaise and two pillows
        const t = hex('#d8cdb6')
        q.rect(64, 52, 19, 11, t)
        q.hline(64, 82, 52, lit(t, 1.15))
        for (let yy = 55; yy < 63; yy += 2) q.hline(65, 81, yy, dim(t, 0.9))
        q.rect(64, 63, 19, 2, dim(t, 0.8))
        for (const [px, pc] of [[11, hex('#c9633f')], [73, hex('#e3b86a')]] as const) {
          rr(q, px, 15, 12, 10, pc, 3)
          q.hline(px + 2, px + 9, 15, lit(pc, 1.25))
          q.hline(px + 2, px + 9, 24, dim(pc, 0.75))
          q.line(px + 3, 18, px + 7, 22, dim(pc, 0.88))
        }
      },
      edge(c),
    )
  },
})

add({
  id: 'armchair',
  name: 'Armchair',
  foot: [1, 1],
  size: [32, 46],
  use: 'sit',
  ...buy(500, 'seating', 3),
  paint(p) {
    sofa(p, 1, 30, 46, hex('#b4823c'), 1, { arm: 7, tuft: true })
  },
})

const BEANBAGS = [hex('#c2453b'), hex('#3f8f8a'), hex('#7a5aa0'), hex('#8b8f98')]
add({
  id: 'beanbag',
  name: 'Beanbag',
  foot: [1, 1],
  size: [32, 34],
  variants: 4,
  use: 'sit',
  ...buy(120, 'seating', 2),
  paint(p, _f, v) {
    const c = BEANBAGS[v % 4]!
    shadow(p, 16, 30, 14, 3.5, 70)
    inked(p, (q) => {
      q.ellipse(16, 22, 14, 9.5, dim(c, 0.86))
      q.ellipse(16, 12.5, 10.5, 9, c)
      q.ellipse(14, 10, 7, 5.5, lit(c, 1.1))
      q.ellipse(12.5, 8.5, 3, 2, lit(c, 1.25))
      // where you sink in
      q.ellipse(16.5, 21, 9, 4.5, dim(c, 0.72))
      q.ellipse(16, 20, 8, 3.5, dim(c, 0.8))
      q.hline(9, 23, 18, lit(c, 1.05))
      // creases and the seam
      q.line(5, 22, 9, 26, dim(c, 0.7))
      q.line(27, 21, 24, 27, dim(c, 0.7))
      q.line(9, 5, 11, 15, dim(c, 0.86))
      q.ellipse(16, 28.5, 12, 1.5, dim(c, 0.66))
      q.noise(2, 3, 28, 29, 0.05, v + 1)
    })
  },
})

/** A five-star office chair base with casters, centred on `cx`. */
function chairBase(p: Pix, cx: number, y: number, c = INK): void {
  p.rect(cx - 1, y - 8, 3, 8, STEEL)
  p.vline(cx - 1, y - 8, y - 1, lit(STEEL, 1.2))
  p.line(cx, y, cx - 11, y + 2, c)
  p.line(cx, y, cx + 11, y + 2, c)
  p.line(cx, y, cx - 6, y + 4, c)
  p.line(cx, y, cx + 6, y + 4, c)
  p.line(cx, y + 1, cx - 10, y + 3, c)
  p.line(cx, y + 1, cx + 10, y + 3, c)
  for (const [dx, dy] of [[-11, 3], [11, 3], [-6, 5], [6, 5]] as const) p.rect(cx + dx - 1, y + dy, 2, 2, hex('#111116'))
}

add({
  id: 'office_chair',
  name: 'Office chair',
  foot: [1, 1],
  size: [32, 46],
  use: 'sit',
  ...buy(300, 'seating', 1),
  paint(p) {
    shadow(p, 16, 42, 12, 3, 70)
    const mesh = hex('#3a3d47')
    inked(p, (q) => {
      chairBase(q, 16, 37)
      // seat
      rr(q, 6, 24, 20, 8, hex('#2f323b'), 3)
      q.hline(8, 23, 24, hex('#4c505c'))
      q.rect(7, 30, 18, 2, hex('#1f2128'))
      // mesh back on its frame
      rr(q, 7, 2, 18, 22, hex('#1f2128'), 3)
      rr(q, 8, 3, 16, 19, mesh, 3)
      for (let y = 4; y < 21; y += 2) for (let x = 9 + (y % 4 ? 1 : 0); x < 23; x += 2) q.set(x, y, lit(mesh, 1.12))
      q.rect(10, 14, 12, 3, hex('#2a2d35'))
      q.hline(10, 21, 14, hex('#4c505c'))
      q.rect(15, 22, 2, 3, hex('#1f2128'))
      // arms
      for (const ax of [4, 25]) {
        q.rect(ax, 18, 3, 3, hex('#2a2d35'))
        q.hline(ax, ax + 2, 18, hex('#555a66'))
        q.rect(ax + 1, 21, 1, 8, hex('#1f2128'))
      }
    })
  },
})

add({
  id: 'gaming_chair',
  name: 'Gaming chair',
  foot: [1, 1],
  size: [32, 52],
  use: 'sit',
  ...buy(450, 'seating', 2),
  paint(p) {
    shadow(p, 16, 48, 12, 3, 70)
    const red = hex('#c8333a')
    const blk = hex('#26262d')
    inked(p, (q) => {
      chairBase(q, 16, 43)
      // racing-seat back with wings
      q.poly([6, 4, 26, 4, 27, 18, 25, 22, 26, 30, 6, 30, 7, 22, 5, 18], blk)
      q.poly([6, 4, 10, 4, 10, 30, 6, 30, 7, 22, 5, 18], red)
      q.poly([22, 4, 26, 4, 27, 18, 25, 22, 26, 30, 22, 30], dim(red, 0.78))
      q.hline(7, 25, 4, lit(blk, 1.6))
      q.hline(7, 9, 4, lit(red, 1.25))
      // shoulder cut-outs and the belt slots
      q.rect(10, 9, 2, 3, hex('#111116'))
      q.rect(20, 9, 2, 3, hex('#111116'))
      for (let y = 14; y < 29; y += 3) q.hline(11, 20, y, lit(blk, 1.3))
      // neck pillow
      rr(q, 11, 5, 10, 4, red, 1)
      q.hline(12, 19, 5, lit(red, 1.25))
      // seat with bolsters
      rr(q, 6, 29, 20, 8, blk, 2)
      q.rect(6, 29, 4, 7, red)
      q.rect(22, 29, 4, 7, dim(red, 0.8))
      q.hline(10, 21, 29, lit(blk, 1.6))
      q.rect(7, 36, 18, 2, hex('#15151a'))
      // armrests
      for (const ax of [2, 27]) {
        q.rect(ax, 24, 3, 3, blk)
        q.hline(ax, ax + 2, 24, lit(blk, 1.6))
        q.rect(ax + 1, 27, 1, 8, hex('#15151a'))
      }
    })
  },
})

add({
  id: 'dining_chair',
  name: 'Dining chair',
  foot: [1, 1],
  size: [32, 42],
  variants: 2,
  use: 'sit',
  ...buy(90, 'seating', 1),
  paint(p, _f, v) {
    shadow(p, 16, 38, 11, 3, 66)
    if (v % 2 === 0) {
      const c = OAK
      inked(
        p,
        (q) => {
          // back legs, spindle back, seat, front legs
          leg(q, 8, 24, 13, dim(c, 0.85))
          leg(q, 22, 24, 13, dim(c, 0.85))
          q.rect(7, 3, 18, 4, c)
          q.hline(7, 24, 3, lit(c, 1.25))
          q.hline(7, 24, 6, dim(c, 0.7))
          for (const x of [8, 12, 16, 20, 24]) q.rect(x - 1, 7, 2, 15, x === 8 || x === 24 ? c : dim(c, 0.9))
          wood(q, 6, 20, 20, 8, lit(c, 1.06), 3)
          q.hline(6, 25, 20, lit(c, 1.25))
          q.rect(6, 28, 20, 2, dim(c, 0.72))
          leg(q, 6, 30, 8, c)
          leg(q, 24, 30, 8, c)
        },
        edge(c),
      )
    } else {
      // a moulded white shell on dowel legs with wire bracing
      const s = hex('#eeebe4')
      inked(p, (q) => {
        q.line(9, 28, 21, 37, INK)
        q.line(22, 28, 10, 37, INK)
        leg(q, 7, 28, 10, BIRCH)
        leg(q, 23, 28, 10, BIRCH)
        leg(q, 11, 28, 7, dim(BIRCH, 0.85))
        leg(q, 20, 28, 7, dim(BIRCH, 0.85))
        q.poly([7, 6, 25, 6, 24, 17, 26, 25, 6, 25, 8, 17], s)
        rr(q, 8, 3, 16, 7, s, 3)
        q.hline(10, 21, 3, hex('#ffffff'))
        q.vline(7, 8, 24, lit(s, 1.1))
        q.vline(24, 8, 24, dim(s, 0.8))
        q.ellipse(16, 21, 9, 4, dim(s, 0.92))
        q.hline(8, 23, 25, dim(s, 0.75))
        q.rect(7, 26, 18, 2, dim(s, 0.7))
      })
    }
  },
})

add({
  id: 'stool',
  name: 'Stool',
  foot: [1, 1],
  size: [32, 38],
  use: 'sit',
  ...buy(60, 'seating', 0),
  paint(p) {
    shadow(p, 16, 34, 10, 2.5, 66)
    const m = hex('#2f3038')
    inked(p, (q) => {
      // splayed legs and a foot ring
      q.line(10, 14, 7, 35, m)
      q.line(22, 14, 25, 35, m)
      q.line(13, 15, 12, 33, dim(m, 0.8))
      q.line(19, 15, 20, 33, dim(m, 0.8))
      q.hline(8, 24, 26, STEEL)
      q.hline(9, 23, 27, dim(STEEL, 0.7))
      // round wooden seat
      q.ellipse(16, 13, 10, 3.5, dim(OAK, 0.72))
      q.ellipse(16, 11, 10, 3.5, lit(OAK, 1.08))
      q.ellipse(14, 10, 5, 1.5, lit(OAK, 1.2))
      q.hline(9, 22, 13, dim(OAK, 0.85))
    })
  },
})

// ---------------------------------------------------------------- tables and desks

/** A tabletop on four legs: top face `depth` rows from `y`, an edge 3 rows thick, legs to `bottom`. */
function table(p: Pix, x: number, y: number, w: number, depth: number, bottom: number, c: Color, o: { seed?: number; legC?: Color; inset?: number; top?: Color; noGrain?: boolean } = {}): void {
  const legC = o.legC ?? c
  const ins = o.inset ?? 2
  shadowBox(p, x + 1, bottom - 5, w, 7, 62)
  inked(
    p,
    (q) => {
      // back legs peek out between the front ones
      leg(q, x + ins + 4, y + depth + 3, bottom - y - depth - 5, dim(legC, 0.75))
      leg(q, x + w - ins - 6, y + depth + 3, bottom - y - depth - 5, dim(legC, 0.75))
      leg(q, x + ins, y + depth + 3, bottom - y - depth - 3, legC)
      leg(q, x + w - ins - 2, y + depth + 3, bottom - y - depth - 3, legC)
      const t = o.top ?? lit(c, 1.04)
      if (o.noGrain) q.rect(x, y, w, depth, t)
      else wood(q, x, y, w, depth, t, o.seed ?? 1, 0.35)
      q.hline(x, x + w - 1, y, lit(t, 1.18))
      q.vline(x, y, y + depth - 1, lit(t, 1.1))
      q.rect(x, y + depth, w, 3, dim(c, 0.8))
      q.hline(x, x + w - 1, y + depth, lit(c, 1.05))
      q.hline(x, x + w - 1, y + depth + 2, dim(c, 0.65))
    },
    edge(c),
  )
}

/** A few stacked books, seen from above-front. */
function books(p: Pix, x: number, y: number, cols: readonly Color[]): void {
  cols.forEach((c, i) => {
    const yy = y - i * 2
    const xx = x + (i % 2)
    p.rect(xx, yy, 9, 2, c)
    p.hline(xx, xx + 8, yy, lit(c, 1.2))
    p.vline(xx + 8, yy, yy + 1, PAPER)
  })
}

add({
  id: 'coffee_table',
  name: 'Coffee table',
  foot: [2, 1],
  size: [64, 40],
  ...buy(250, 'table', 1),
  paint(p) {
    table(p, 4, 14, 56, 15, 38, WALNUT, { seed: 4, inset: 3 })
    books(p, 10, 22, [hex('#c0533e'), hex('#2f4f6f'), hex('#e3c56b')])
    mug(p, 26, 18)
    // a remote and a little succulent
    p.rect(36, 23, 7, 2, INK)
    p.set(37, 23, hex('#c8333a'))
    sprig(p, 48, 14, hex('#6fa86a'))
  },
})

add({
  id: 'dining_table',
  name: 'Dining table',
  foot: [2, 1],
  size: [64, 48],
  use: 'eat',
  ...buy(600, 'table', 2),
  paint(p) {
    table(p, 3, 12, 58, 17, 46, OAK, { seed: 9 })
    // a linen runner, a bowl of lemons and two place mats
    p.rect(22, 12, 20, 17, hex('#e7e0cf'))
    p.hline(22, 41, 12, hex('#f6f1e4'))
    for (let y = 14; y < 29; y += 3) p.hline(23, 40, y, hex('#dbd3c0'))
    p.ellipse(32, 20, 6, 3, hex('#5b6f86'))
    p.ellipse(32, 19, 5, 2, dim(hex('#5b6f86'), 0.7))
    for (const [x, y] of [[29, 18], [32, 17], [34, 19], [31, 20]] as const) {
      p.rect(x, y, 2, 2, hex('#f0cf43'))
      p.set(x, y, hex('#fff08a'))
    }
    for (const x of [7, 47]) {
      rr(p, x, 17, 10, 8, hex('#b9a27c'), 1)
      p.disc(x + 5, 21, 2.6, WHITE)
      p.set(x + 4, 20, hex('#ffffff'))
    }
  },
})

/** The alarm clock's red digits on the nightstand. */
function clockDigits(p: Pix): void {
  const red = hex('#ff5a4a')
  for (const x of [9, 11, 13, 15]) p.vline(x, 12, 14, red)
  p.set(10, 12, red)
  p.set(14, 14, red)
}

add({
  id: 'nightstand',
  name: 'Nightstand',
  foot: [1, 1],
  size: [32, 42],
  ...buy(120, 'table', 1),
  paint(p) {
    shadowBox(p, 4, 34, 26, 7, 62)
    const c = WALNUT
    inked(
      p,
      (q) => {
        wood(q, 4, 14, 24, 8, lit(c, 1.05), 7)
        q.hline(4, 27, 14, lit(c, 1.25))
        woodV(q, 4, 22, 24, 14, dim(c, 0.86), 3, 3)
        q.hline(4, 27, 22, lit(c, 1.05))
        // drawer with a brass pull, then an open shelf with a book
        q.hline(5, 26, 28, dim(c, 0.6))
        q.rect(14, 24, 4, 1, BRASS)
        q.rect(6, 29, 20, 6, dim(c, 0.5))
        q.rect(8, 31, 2, 4, hex('#3f6f8f'))
        q.rect(10, 30, 2, 5, hex('#c9633f'))
        q.rect(12, 32, 7, 3, hex('#e3c56b'))
        leg(q, 5, 36, 3, c)
        leg(q, 25, 36, 3, c)
      },
      edge(c),
    )
    // an alarm clock and a book on top
    rr(p, 7, 11, 10, 6, INK, 1)
    p.rect(8, 12, 8, 3, hex('#16121a'))
    clockDigits(p)
    books(p, 18, 16, [hex('#6a8f5a')])
  },
  glow: (p) => clockDigits(p),
})

/** Paints a desk's top items for its variant (0 bare, 1 laptop, 2 dual monitors); `glowOnly` for the glow pass. */
function deskTop(p: Pix, v: number, glowOnly: boolean): void {
  if (v === 1) laptop(p, 25, 14, 0, glowOnly)
  if (v === 2) {
    monitor(p, 9, 3, 22, 14, 0, 4, glowOnly)
    monitor(p, 33, 3, 22, 14, 3, 5, glowOnly)
  }
  if (glowOnly) return
  if (v === 0) {
    // a notebook, a pen, sticky notes
    p.rect(22, 20, 12, 8, PAPER)
    p.vline(28, 20, 27, hex('#d6d0c2'))
    for (let y = 22; y < 27; y += 2) p.hline(23, 27, y, hex('#b8c6d8'))
    p.line(36, 21, 40, 25, hex('#2f4f9f'))
    p.rect(12, 21, 5, 5, hex('#f5d76a'))
    p.rect(14, 18, 5, 5, hex('#f29ab0'))
  }
  if (v === 2) {
    p.rect(18, 24, 22, 5, hex('#d2d5db'))
    for (let y = 25; y < 28; y++) for (let x = 19; x < 39; x += 2) p.set(x + (y % 2), y, hex('#a6abb4'))
    rr(p, 43, 24, 4, 5, hex('#d2d5db'), 1)
  }
  mug(p, v === 2 ? 50 : 48, 21)
  sprig(p, 5, 13)
}

add({
  id: 'desk',
  name: 'Desk',
  foot: [2, 1],
  size: [64, 52],
  variants: 3,
  use: 'work',
  ...buy(350, 'desk', 1),
  paint(p, _f, v) {
    const c = BIRCH
    shadowBox(p, 3, 44, 60, 8, 62)
    inked(
      p,
      (q) => {
        // a drawer pedestal on the right, a modesty panel, birch top
        q.rect(8, 33, 30, 8, dim(c, 0.62))
        woodV(q, 42, 33, 18, 16, dim(c, 0.9), 2, 3)
        q.hline(43, 58, 38, dim(c, 0.6))
        q.hline(43, 58, 43, dim(c, 0.6))
        q.rect(49, 35, 4, 1, STEEL)
        q.rect(49, 40, 4, 1, STEEL)
        q.rect(49, 45, 4, 1, STEEL)
        leg(q, 4, 33, 16, c)
        wood(q, 2, 16, 60, 15, lit(c, 1.04), 6, 0.3)
        q.hline(2, 61, 16, lit(c, 1.2))
        q.rect(2, 31, 60, 3, dim(c, 0.82))
        q.hline(2, 61, 31, lit(c, 1.08))
      },
      edge(c),
    )
    deskTop(p, v % 3, false)
  },
  glow(p, _f, v) {
    deskTop(p, v % 3, true)
  },
})

add({
  id: 'standing_desk',
  name: 'Standing desk',
  foot: [2, 1],
  size: [64, 62],
  use: 'work',
  ...buy(800, 'desk', 1),
  paint(p) {
    shadowBox(p, 3, 54, 60, 7, 62)
    inked(p, (q) => {
      // T-frame legs and feet, telescoping columns
      for (const x of [9, 51]) {
        q.rect(x, 33, 5, 24, INK)
        q.vline(x, 33, 56, hex('#4a4b55'))
        q.rect(x + 1, 45, 3, 1, hex('#4a4b55'))
        q.rect(x - 4, 57, 13, 3, INK)
        q.hline(x - 4, x + 8, 57, hex('#4a4b55'))
      }
      q.rect(14, 36, 37, 3, hex('#1f1f26'))
      // white top with a cable tray under it
      q.rect(2, 18, 60, 12, hex('#f1eee8'))
      q.hline(2, 61, 18, hex('#ffffff'))
      q.rect(2, 30, 60, 2, hex('#c9c6be'))
      // the height controller
      q.rect(50, 32, 9, 3, INK)
      q.rect(51, 33, 4, 1, hex('#7de3a0'))
    })
    monitor(p, 20, 4, 24, 15, 1, 8)
    p.rect(22, 23, 20, 4, hex('#d2d5db'))
    for (let x = 23; x < 41; x += 2) p.set(x, 24, hex('#a6abb4'))
    mug(p, 48, 21, hex('#2f6b5e'))
    // a phone on a stand
    p.rect(8, 20, 4, 6, INK)
    p.rect(9, 21, 2, 4, hex('#3c4a64'))
  },
  glow(p) {
    monitor(p, 20, 4, 24, 15, 1, 8, true)
    p.rect(51, 33, 4, 1, hex('#7de3a0'))
  },
})

add({
  id: 'desk_pod',
  name: 'Desk pod',
  foot: [2, 2],
  size: [64, 82],
  use: 'work',
  ...buy(1800, 'office', 1),
  paint(p) {
    const c = hex('#e9e5dc')
    shadowBox(p, 2, 70, 61, 10, 62)
    inked(
      p,
      (q) => {
        // shared white top over steel legs
        for (const x of [3, 31, 59]) {
          q.rect(x, 64, 3, 14, STEEL)
          q.vline(x, 64, 77, lit(STEEL, 1.2))
        }
        q.rect(2, 22, 60, 40, c)
        q.hline(2, 61, 22, hex('#ffffff'))
        q.rect(2, 62, 60, 3, dim(c, 0.8))
        q.hline(2, 61, 62, lit(c, 1.05))
        // the far desk's monitors, from behind
        for (const x of [8, 36]) {
          rr(q, x, 10, 20, 13, hex('#3a3c45'), 1)
          q.hline(x + 1, x + 18, 10, hex('#5a5d68'))
          q.rect(x + 8, 14, 4, 4, hex('#4a4c56'))
          q.rect(x + 9, 23, 2, 6, hex('#3a3c45'))
        }
        // felt privacy divider down the middle
        q.rect(2, 30, 60, 10, hex('#6f8a7a'))
        q.hline(2, 61, 30, STEEL)
        q.hline(2, 61, 31, lit(STEEL, 1.2))
        q.noise(2, 32, 60, 8, 0.12, 5)
        q.hline(2, 61, 39, dim(hex('#6f8a7a'), 0.7))
        // a sticky note on the divider
        q.rect(44, 33, 4, 4, hex('#f5d76a'))
      },
      edge(c),
    )
    // the near desk's monitors, keyboards, a mug and a plant
    monitor(p, 7, 34, 22, 14, 0, 11)
    monitor(p, 35, 34, 22, 14, 1, 12)
    for (const x of [9, 37]) {
      p.rect(x, 53, 17, 4, hex('#d2d5db'))
      for (let xx = x + 1; xx < x + 16; xx += 2) p.set(xx, 54, hex('#a6abb4'))
    }
    mug(p, 28, 54)
    sprig(p, 56, 22)
    p.rect(14, 24, 9, 5, PAPER)
  },
  glow(p) {
    monitor(p, 7, 34, 22, 14, 0, 11, true)
    monitor(p, 35, 34, 22, 14, 1, 12, true)
  },
})

/** A meeting chair seen from the front (`back` false) or from behind. */
function meetChair(p: Pix, x: number, y: number, back: boolean, c = hex('#3b4252')): void {
  inked(p, (q) => {
    if (!back) {
      rr(q, x + 1, y, 12, 10, c, 2)
      q.hline(x + 3, x + 10, y, lit(c, 1.3))
      q.rect(x, y + 10, 14, 4, lit(c, 1.08))
      q.hline(x, x + 13, y + 13, dim(c, 0.7))
    } else {
      q.rect(x + 6, y + 12, 2, 5, STEEL)
      q.rect(x + 1, y + 17, 12, 2, INK)
      rr(q, x + 1, y, 12, 13, dim(c, 0.88), 2)
      q.hline(x + 3, x + 10, y, lit(c, 1.2))
      q.rect(x + 3, y + 3, 8, 7, dim(c, 0.75))
    }
  })
}

add({
  id: 'meeting_table',
  name: 'Meeting table',
  foot: [4, 2],
  size: [128, 78],
  use: 'plan',
  ...buy(3000, 'office', 2),
  paint(p) {
    // chairs along the far side face us; the table covers their seats
    for (let i = 0; i < 4; i++) meetChair(p, 20 + i * 24, 6, false)
    // end chairs, in profile
    for (const [x, flip] of [[2, false], [112, true]] as const) {
      inked(p, (q) => {
        const bx = flip ? x + 10 : x
        q.rect(bx, 22, 4, 16, hex('#353b4a'))
        q.hline(bx, bx + 3, 22, lit(hex('#3b4252'), 1.3))
        q.rect(x + (flip ? 0 : 3), 36, 11, 4, lit(hex('#3b4252'), 1.08))
        q.rect(x + 6, 40, 2, 6, STEEL)
        q.rect(x + 2, 46, 10, 2, INK)
      })
    }
    const c = hex('#6e4a33')
    shadowBox(p, 16, 56, 98, 10, 64)
    inked(
      p,
      (q) => {
        // two pedestal bases
        for (const x of [36, 84]) {
          q.rect(x, 54, 8, 10, INK)
          q.vline(x, 54, 63, hex('#4a4b55'))
          q.rect(x - 6, 63, 20, 3, INK)
        }
        wood(q, 14, 18, 100, 34, lit(c, 1.06), 12, 0.4)
        q.hline(14, 113, 18, lit(c, 1.25))
        q.vline(14, 18, 51, lit(c, 1.15))
        q.rect(14, 52, 100, 4, dim(c, 0.8))
        q.hline(14, 113, 52, lit(c, 1.1))
        q.hline(14, 113, 55, dim(c, 0.6))
      },
      edge(c),
    )
    // the speakerphone nobody can work, laptops, notepads, water
    p.poly([60, 32, 68, 32, 64, 38], INK)
    p.poly([61, 33, 67, 33, 64, 37], hex('#3a3c45'))
    p.set(64, 34, hex('#7de3a0'))
    for (const [x, y] of [[24, 22], [74, 40], [94, 24]] as const) {
      p.rect(x, y, 12, 8, hex('#c9ccd2'))
      p.hline(x, x + 11, y, hex('#e2e4e8'))
      p.set(x + 6, y + 4, hex('#ffffff'))
      p.hline(x, x + 11, y + 7, hex('#9aa0a8'))
    }
    for (const [x, y] of [[44, 42], [46, 24], [90, 42]] as const) {
      p.rect(x, y, 7, 9, PAPER)
      for (let yy = y + 2; yy < y + 8; yy += 2) p.hline(x + 1, x + 5, yy, hex('#b8c6d8'))
    }
    for (const [x, y] of [[40, 22], [58, 44], [84, 26], [30, 40]] as const) {
      p.rect(x, y, 2, 5, withAlpha(hex('#cfe6f5'), 220))
      p.set(x, y, hex('#3e6fb0'))
    }
    // chairs along the near side, from behind
    for (let i = 0; i < 4; i++) meetChair(p, 20 + i * 24, 52, true)
  },
})

// ---------------------------------------------------------------- storage

/** A front-on cabinet: a lit top face `top` rows deep, then the front, lit down the left. */
function cabinet(q: Pix, x: number, y: number, w: number, h: number, top: number, c: Color): void {
  q.rect(x, y, w, top, lit(c, 1.1))
  q.hline(x, x + w - 1, y, lit(c, 1.25))
  q.rect(x, y + top, w, h - top, c)
  q.hline(x, x + w - 1, y + top, lit(c, 1.04))
  q.vline(x, y + top, y + h - 1, lit(c, 1.06))
  q.vline(x + w - 1, y + top, y + h - 1, dim(c, 0.8))
  q.hline(x, x + w - 1, y + h - 1, dim(c, 0.68))
}

/** A recessed door or drawer panel: shadow along its top and left, light along its bottom and right. */
function panel(q: Pix, x: number, y: number, w: number, h: number, c: Color): void {
  q.hline(x, x + w - 1, y, dim(c, 0.72))
  q.vline(x, y, y + h - 1, dim(c, 0.72))
  q.hline(x + 1, x + w - 1, y + h - 1, lit(c, 1.1))
  q.vline(x + w - 1, y + 1, y + h - 1, lit(c, 1.1))
}

const BOOK_COLORS = ['#b8473a', '#2f4f6f', '#e3c56b', '#5f8a5a', '#e8e0cc', '#7a4f8a', '#d9833c', '#3e6fb0', '#2a2a31', '#c96f8a', '#8f9aa6'].map((c) => hex(c))

/** Fills a shelf with book spines (some leaning) from x0 to x1 standing on `base`. */
function shelfBooks(q: Pix, x0: number, x1: number, base: number, maxH: number, seed: number): void {
  const r = rng(seed)
  let x = x0
  while (x < x1 - 1) {
    if (r.chance(0.12)) {
      x += r.int(2, 4)
      continue
    }
    const w = r.int(2, 3)
    if (x + w > x1) break
    const h = r.int(maxH - 4, maxH)
    const c = r.pick(BOOK_COLORS)
    if (r.chance(0.1) && x + 5 < x1) {
      // one leaning on its neighbour
      for (let i = 0; i < h; i++) q.rect(x + Math.floor((i * 3) / h), base - i, w, 1, i === h - 1 ? lit(c, 1.2) : c)
      x += w + 3
      continue
    }
    q.rect(x, base - h + 1, w, h, c)
    q.vline(x, base - h + 1, base, lit(c, 1.15))
    q.hline(x, x + w - 1, base - h + 3, lit(c, 1.35))
    if (h > 7) q.hline(x, x + w - 1, base - 2, dim(c, 0.75))
    x += w
  }
}

add({
  id: 'bookshelf',
  name: 'Bookshelf',
  foot: [2, 1],
  size: [64, 74],
  use: 'read',
  ...buy(400, 'storage', 2),
  paint(p) {
    const c = WALNUT
    shadowBox(p, 2, 64, 61, 9, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 2, 2, 60, 68, 4, c)
        woodV(q, 3, 6, 3, 62, lit(c, 1.04), 1, 2)
        woodV(q, 58, 6, 3, 62, dim(c, 0.9), 2, 2)
        const shelves = [6, 21, 36, 51]
        shelves.forEach((y, i) => {
          q.rect(6, y, 52, 13, dim(c, 0.5))
          q.rect(6, y, 52, 2, dim(c, 0.38))
          q.rect(6, y + 13, 52, 2, lit(c, 1.08))
          q.hline(6, 57, y + 14, dim(c, 0.75))
          if (i === 1) {
            shelfBooks(q, 6, 36, y + 12, 11, 40 + i)
            // a framed photo and a little cactus
            q.rect(40, y + 4, 8, 9, BRASS)
            q.rect(41, y + 5, 6, 7, hex('#8fb8d8'))
            q.rect(41, y + 9, 6, 3, hex('#6f9a5a'))
            q.rect(51, y + 9, 5, 4, POT)
            q.rect(52, y + 4, 3, 5, hex('#5f9a5a'))
            q.set(53, y + 3, hex('#f29ab0'))
          } else if (i === 3) {
            shelfBooks(q, 24, 57, y + 12, 10, 40 + i)
            // a stack lying flat and a storage box
            for (let k = 0; k < 4; k++) q.rect(8 + (k % 2), y + 10 - k * 2, 12, 2, BOOK_COLORS[(k * 3) % BOOK_COLORS.length]!)
          } else shelfBooks(q, 6, 57, y + 12, 11, 40 + i)
        })
        q.rect(3, 66, 58, 3, dim(c, 0.7))
      },
      edge(c),
    )
  },
})

add({
  id: 'wardrobe',
  name: 'Wardrobe',
  foot: [2, 1],
  size: [64, 80],
  ...buy(700, 'storage', 1),
  paint(p) {
    const c = BIRCH
    shadowBox(p, 2, 70, 61, 9, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 2, 2, 60, 74, 5, c)
        woodV(q, 4, 9, 27, 50, c, 3, 3)
        woodV(q, 33, 9, 27, 50, dim(c, 0.95), 4, 3)
        panel(q, 4, 9, 27, 50, c)
        panel(q, 33, 9, 27, 50, c)
        // a mirror on the right door
        q.rect(37, 13, 19, 42, hex('#a9c3d3'))
        q.line(39, 30, 47, 14, hex('#d8e8f0'))
        q.line(40, 36, 52, 14, hex('#c4d8e4'))
        q.rect(37, 50, 19, 5, hex('#8fa9ba'))
        q.stroke(37, 13, 19, 42, dim(c, 0.7))
        // handles and two drawers
        q.rect(28, 30, 1, 8, STEEL)
        q.rect(35, 30, 1, 8, STEEL)
        for (const y of [61, 68]) {
          panel(q, 4, y, 56, 6, c)
          q.rect(28, y + 2, 8, 1, STEEL)
        }
        // crown moulding
        q.rect(1, 6, 62, 2, lit(c, 1.12))
        q.hline(1, 62, 7, dim(c, 0.75))
      },
      edge(c),
    )
  },
})

add({
  id: 'dresser',
  name: 'Dresser',
  foot: [2, 1],
  size: [64, 50],
  ...buy(500, 'storage', 1),
  paint(p) {
    const c = WALNUT
    shadowBox(p, 2, 42, 61, 8, 62)
    inked(
      p,
      (q) => {
        wood(q, 2, 14, 60, 7, lit(c, 1.08), 5)
        q.hline(2, 61, 14, lit(c, 1.25))
        woodV(q, 2, 21, 60, 22, c, 5, 3)
        q.hline(2, 61, 21, lit(c, 1.04))
        for (let row = 0; row < 3; row++)
          for (let col = 0; col < 2; col++) {
            const x = 4 + col * 29
            const y = 22 + row * 7
            panel(q, x, y, 27, 6, c)
            q.rect(x + 11, y + 2, 5, 1, BRASS)
            q.set(x + 11, y + 2, lit(BRASS, 1.3))
          }
        q.hline(2, 61, 43, dim(c, 0.65))
        leg(q, 4, 44, 3, c)
        leg(q, 58, 44, 3, c)
      },
      edge(c),
    )
    // perfume, a framed photo, a trinket dish and a plant on top
    p.rect(8, 9, 3, 6, withAlpha(hex('#f2c9d8'), 230))
    p.rect(9, 7, 1, 2, BRASS)
    p.rect(14, 5, 9, 11, INK)
    p.rect(15, 6, 7, 8, hex('#e8c9a0'))
    p.disc(18.5, 9, 2, hex('#7a4a2c'))
    p.rect(15, 11, 7, 3, hex('#3e6fb0'))
    p.ellipse(32, 16, 4, 1.5, hex('#d7c8a8'))
    p.set(31, 15, BRASS)
    p.set(33, 16, hex('#c8d0d8'))
    sprig(p, 50, 8, hex('#5f9a5a'))
  },
})

add({
  id: 'filing_cabinet',
  name: 'Filing cabinet',
  foot: [1, 1],
  size: [32, 52],
  ...buy(200, 'office', 0),
  paint(p) {
    const c = hex('#8e959e')
    shadowBox(p, 4, 44, 26, 8, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 5, 8, 22, 40, 4, c)
        for (let i = 0; i < 3; i++) {
          const y = 13 + i * 11
          panel(q, 6, y, 20, 10, c)
          q.rect(13, y + 2, 6, 3, PAPER)
          q.stroke(13, y + 2, 6, 3, dim(c, 0.6))
          q.rect(12, y + 6, 8, 2, dim(c, 0.55))
          q.hline(12, 19, y + 6, dim(c, 0.4))
        }
      },
      edge(c),
    )
    // a lopsided stack of paper on top
    p.rect(9, 6, 13, 5, PAPER)
    p.rect(10, 4, 12, 3, hex('#e8e4d8'))
    p.hline(9, 21, 10, hex('#cfcabd'))
    p.hline(10, 21, 7, hex('#cfcabd'))
  },
})

// ---------------------------------------------------------------- kitchen

const QUARTZ = hex('#e4e0d8')
const CAB = hex('#3f5068')

/** A kitchen base unit, full tile width so runs of them join: quartz top, navy doors, brass pulls. */
function counterBase(q: Pix, h: number, o: { top?: Color; cab?: Color; drawers?: boolean; sink?: boolean } = {}): void {
  const top = o.top ?? QUARTZ
  const cab = o.cab ?? CAB
  const ty = h - 36
  q.rect(0, ty, 32, 14, top)
  q.hline(0, 31, ty, lit(top, 1.15))
  // a couple of grey veins
  q.line(3, ty + 4, 11, ty + 9, dim(top, 0.9))
  q.line(18, ty + 2, 27, ty + 6, dim(top, 0.92))
  q.rect(0, ty + 14, 32, 2, dim(top, 0.82))
  q.rect(0, ty + 16, 32, h - ty - 19, cab)
  q.hline(0, 31, ty + 16, dim(cab, 0.7))
  if (o.drawers) {
    for (let i = 0; i < 3; i++) {
      panel(q, 1, ty + 17 + i * 5, 30, 5, cab)
      q.rect(13, ty + 19 + i * 5, 6, 1, BRASS)
    }
  } else {
    panel(q, 1, ty + 17, 15, 15, cab)
    panel(q, 16, ty + 17, 15, 15, cab)
    q.rect(13, ty + 20, 1, 5, BRASS)
    q.rect(18, ty + 20, 1, 5, BRASS)
  }
  // toe kick
  q.rect(0, h - 3, 32, 3, dim(cab, 0.45))
}

/** A microwave sitting on a counter. */
function microwave(p: Pix, glowOnly: boolean): void {
  if (!glowOnly) {
    rr(p, 3, 0, 26, 14, hex('#2c2d34'), 1)
    p.hline(4, 27, 0, hex('#55575f'))
    p.rect(5, 2, 15, 9, hex('#15161b'))
    p.line(6, 9, 10, 3, hex('#3a3c48'))
    p.rect(22, 2, 5, 3, hex('#101014'))
    for (let y = 6; y < 11; y += 2) for (let x = 22; x < 27; x += 2) p.set(x, y, hex('#6a6c76'))
    p.rect(3, 13, 26, 1, hex('#1a1b20'))
  }
  p.hline(23, 26, 3, hex('#7de3a0'))
}

add({
  id: 'counter',
  name: 'Kitchen counter',
  foot: [1, 1],
  size: [32, 48],
  variants: 4,
  ...buy(400, 'kitchen', 0),
  paint(p, _f, v) {
    const k = v % 4
    counterBase(p, 48, { drawers: k === 2 })
    if (k === 0) {
      // a cutting board with a tomato and a knife
      rr(p, 6, 15, 16, 9, hex('#c9a06a'), 1)
      p.hline(7, 20, 15, hex('#ddb983'))
      p.hline(6, 21, 23, hex('#9c7646'))
      p.disc(11, 19, 2.4, hex('#d8483a'))
      p.set(10, 18, hex('#ff8a7a'))
      p.set(11, 16, hex('#4f8a46'))
      p.hline(15, 20, 20, STEEL)
      p.hline(21, 23, 20, INK)
    } else if (k === 1) {
      // an undermount basin and a gooseneck tap
      rr(p, 5, 15, 22, 9, hex('#8e959e'), 2)
      rr(p, 6, 16, 20, 7, hex('#b9c0c8'), 2)
      p.hline(7, 24, 22, hex('#d8dde2'))
      p.set(16, 20, hex('#5a5f68'))
      p.rect(15, 13, 2, 3, STEEL)
      p.line(16, 12, 16, 8, STEEL)
      p.line(16, 8, 20, 8, STEEL)
      p.set(20, 9, STEEL)
      p.set(15, 9, lit(STEEL, 1.3))
      p.rect(24, 13, 3, 3, hex('#5fa86a'))
    } else if (k === 2) {
      p.rect(6, 15, 4, 5, hex('#e8e0cc'))
      p.rect(11, 14, 4, 6, hex('#c9a06a'))
      p.rect(16, 15, 4, 5, hex('#e8e0cc'))
      for (const x of [6, 11, 16]) p.hline(x, x + 3, x === 11 ? 14 : 15, hex('#8a6a4a'))
    } else microwave(p, false)
  },
  glow(p, _f, v) {
    if (v % 4 === 3) microwave(p, true)
  },
})

add({
  id: 'fridge',
  name: 'Fridge',
  foot: [1, 1],
  size: [32, 66],
  ...buy(1500, 'kitchen', 1),
  paint(p) {
    const c = hex('#c4c9d0')
    shadowBox(p, 2, 58, 29, 8, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 2, 2, 28, 61, 4, c)
        q.gradV(3, 7, 26, 54, lit(c, 1.08), dim(c, 0.9), 4)
        // freezer and fridge doors, long handles
        q.hline(3, 28, 24, dim(c, 0.6))
        q.hline(3, 28, 25, lit(c, 1.15))
        q.rect(25, 10, 2, 11, hex('#e6e9ec'))
        q.vline(26, 10, 20, dim(c, 0.7))
        q.rect(25, 28, 2, 20, hex('#e6e9ec'))
        q.vline(26, 28, 47, dim(c, 0.7))
        q.vline(3, 7, 60, lit(c, 1.2))
        q.rect(3, 60, 26, 2, hex('#3a3d44'))
        // magnets: a polaroid, a takeout menu, a sticker, a save-the-date
        q.rect(6, 9, 7, 8, PAPER)
        q.rect(7, 10, 5, 5, hex('#8fb8d8'))
        q.rect(7, 13, 5, 2, hex('#6f9a5a'))
        q.rect(8, 30, 9, 12, hex('#f2efe4'))
        for (let y = 32; y < 41; y += 2) q.hline(9, 15, y, hex('#c55a4a'))
        q.disc(20, 33, 2, hex('#f29ab0'))
        q.set(19, 32, hex('#ffd0dc'))
        q.rect(14, 46, 7, 5, hex('#f5d76a'))
        q.set(12, 29, hex('#d8483a'))
        q.set(18, 45, hex('#3e6fb0'))
      },
      edge(c),
    )
  },
})

add({
  id: 'stove',
  name: 'Stove',
  foot: [1, 1],
  size: [32, 50],
  use: 'cook',
  ...buy(900, 'kitchen', 1),
  paint(p) {
    const c = hex('#c4c9d0')
    shadowBox(p, 1, 43, 31, 7, 62)
    inked(
      p,
      (q) => {
        // the backguard with its knobs
        q.rect(1, 2, 30, 9, c)
        q.hline(1, 30, 2, lit(c, 1.2))
        q.rect(1, 9, 30, 2, dim(c, 0.7))
        for (const x of [4, 9, 20, 25]) {
          q.disc(x + 1, 6, 1.6, INK)
          q.set(x + 1, 5, STEEL)
        }
        q.rect(13, 4, 6, 4, hex('#15161b'))
        // the black cooktop and its four burners
        q.rect(0, 11, 32, 15, hex('#24252c'))
        q.hline(0, 31, 11, hex('#3a3c45'))
        for (const [x, y, r] of [[8, 15, 4], [23, 15, 3.5], [8, 22, 3.5], [23, 22, 4]] as const) {
          q.ellipse(x, y, r, r * 0.7, hex('#3a3c45'))
          q.ellipse(x, y, r - 1.5, (r - 1.5) * 0.7, hex('#24252c'))
          q.set(x, y, hex('#3a3c45'))
        }
        // a cast iron pan with an egg in it
        q.ellipse(23, 21, 5, 3.5, hex('#18181c'))
        q.ellipse(23, 20.5, 4, 2.6, hex('#2c2c33'))
        q.ellipse(23, 20.5, 2, 1.4, hex('#fbf8ee'))
        q.set(23, 20, hex('#f5b82e'))
        q.line(28, 20, 31, 19, hex('#18181c'))
        // the oven door with its window and bar handle
        q.rect(0, 26, 32, 20, c)
        q.hline(0, 31, 26, lit(c, 1.12))
        q.rect(2, 28, 28, 2, hex('#e6e9ec'))
        q.hline(2, 29, 29, dim(c, 0.7))
        q.rect(5, 32, 22, 9, hex('#1b1c22'))
        q.hline(6, 25, 37, hex('#2f313a'))
        q.line(7, 39, 12, 33, hex('#3a3c48'))
        q.rect(0, 44, 32, 3, hex('#2c2d34'))
      },
      edge(c),
    )
  },
})

/** A chrome espresso machine on a counter; `steam` 0..3 animates the wand. */
function espresso(p: Pix, x: number, y: number, steam = -1): void {
  const c = hex('#c9ced6')
  inked(p, (q) => {
    // cups warming on top
    for (const cx of [x + 4, x + 9, x + 14]) {
      q.rect(cx, y, 4, 3, WHITE)
      q.hline(cx, cx + 3, y, hex('#ffffff'))
    }
    q.rect(x, y + 3, 22, 3, hex('#9aa0a8'))
    q.rect(x, y + 6, 22, 13, c)
    q.hline(x, x + 21, y + 6, lit(c, 1.25))
    q.vline(x, y + 6, y + 18, lit(c, 1.18))
    q.vline(x + 21, y + 6, y + 18, dim(c, 0.75))
    // the pressure gauge and two group heads with portafilters
    q.disc(x + 11, y + 9, 2, WHITE)
    q.set(x + 12, y + 8, hex('#d8483a'))
    for (const gx of [x + 4, x + 14]) {
      q.rect(gx, y + 12, 4, 3, hex('#5a5f68'))
      q.rect(gx - 1, y + 15, 6, 2, INK)
      q.hline(gx + 5, gx + 7, y + 16, INK)
    }
    // the steam wand
    q.line(x + 21, y + 12, x + 23, y + 18, STEEL)
    q.rect(x, y + 19, 22, 2, hex('#3a3d44'))
  })
  if (steam >= 0) {
    const s = withAlpha(hex('#ffffff'), 150)
    for (let i = 0; i < 3; i++) {
      const sy = y + 16 - ((steam * 3 + i * 5) % 14)
      const sx = x + 24 + (((steam + i) % 2) ? 1 : 0)
      p.set(sx, sy, s)
      p.set(sx + 1, sy - 1, s)
      p.set(sx, sy - 2, withAlpha(hex('#ffffff'), 90))
    }
  }
}

add({
  id: 'espresso_machine',
  name: 'Espresso machine',
  foot: [1, 1],
  size: [32, 54],
  use: 'cook',
  ...buy(1200, 'kitchen', 2),
  paint(p) {
    counterBase(p, 54, { top: hex('#c9a06a') })
    espresso(p, 4, 0)
    // a knock box and a bag of beans
    p.rect(26, 20, 4, 4, INK)
    p.rect(1, 17, 3, 6, hex('#8a6a4a'))
    p.hline(1, 3, 17, hex('#a8885f'))
  },
})

add({
  id: 'kombucha_tap',
  name: 'Kombucha tap',
  foot: [1, 1],
  size: [32, 62],
  ...buy(2500, 'office', 3),
  paint(p) {
    const c = OAK
    shadowBox(p, 2, 54, 29, 8, 62)
    inked(
      p,
      (q) => {
        // a chalkboard sign above the tap tower
        q.rect(3, 1, 26, 17, WALNUT)
        q.rect(4, 2, 24, 15, hex('#2e3a33'))
        textC(q, 'BOOCH', 16, 3, WHITE)
        textC(q, 'GINGER', 16, 10, hex('#f2c46b'))
        // tap tower with two handles
        q.rect(8, 21, 16, 5, STEEL)
        q.hline(8, 23, 21, lit(STEEL, 1.25))
        for (const [x, hc] of [[10, hex('#e07a3a')], [19, hex('#c8457a')]] as const) {
          q.rect(x, 15, 3, 6, hc)
          q.hline(x, x + 2, 15, lit(hc, 1.3))
          q.rect(x + 1, 26, 1, 3, STEEL)
        }
        // keg cabinet with a drip tray
        cabinet(q, 2, 27, 28, 31, 4, c)
        woodV(q, 3, 32, 26, 25, c, 8, 3)
        q.rect(7, 29, 18, 2, hex('#3a3d44'))
        panel(q, 4, 34, 24, 20, c)
        q.rect(24, 40, 1, 6, BRASS)
      },
      edge(c),
    )
  },
})

add(hang(4, {
  id: 'snack_wall',
  name: 'Snack wall',
  foot: [2, 1],
  size: [64, 60],
  tags: ['wall'],
  ...buy(3000, 'office', 3),
  paint(p) {
    p.rect(3, 3, 60, 56, sh(40))
    inked(p, (q) => {
      q.rect(2, 2, 60, 56, hex('#e9e5dc'))
      q.hline(2, 61, 2, hex('#ffffff'))
      const snacks = ['#d9833c', '#c8333a', '#f0cf43', '#7a4f2a', '#5fa86a', '#e07bd0', '#3e6fb0', '#f2efe4', '#9a6a3a', '#ff8a5a', '#6a3a8a', '#e3c56b'].map((c) => hex(c))
      // three rows of four gravity bins
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) {
          const x = 5 + col * 14
          const y = 5 + row * 15
          const s = snacks[(row * 4 + col) % snacks.length]!
          q.rect(x, y, 12, 13, withAlpha(hex('#dfeaf0'), 255))
          q.rect(x + 1, y + 3, 10, 9, s)
          const r = rng(row * 4 + col + 77)
          for (let i = 0; i < 14; i++) q.set(x + 1 + r.int(0, 9), y + 3 + r.int(0, 8), r.chance(0.5) ? lit(s, 1.3) : dim(s, 0.7))
          q.rect(x + 1, y + 1, 10, 2, lit(hex('#dfeaf0'), 1.1))
          q.vline(x + 1, y + 3, y + 11, withAlpha(hex('#ffffff'), 150))
          q.rect(x + 4, y + 12, 4, 1, STEEL)
        }
      // a shelf of chip bags along the bottom
      q.rect(4, 50, 56, 2, STEEL)
      for (let i = 0; i < 7; i++) {
        const c = snacks[(i * 5) % snacks.length]!
        q.rect(5 + i * 8, 43, 7, 7, c)
        q.hline(5 + i * 8, 11 + i * 8, 43, lit(c, 1.3))
        q.rect(7 + i * 8, 45, 3, 2, lit(c, 1.5))
      }
      textC(q, 'FREE', 32, 53, hex('#6a6f78'))
    })
  },
}))

add({
  id: 'mini_fridge',
  name: 'Mini fridge',
  foot: [1, 1],
  size: [32, 44],
  ...buy(300, 'kitchen', 1),
  paint(p) {
    const c = hex('#2c2d34')
    shadowBox(p, 3, 37, 27, 7, 62)
    inked(p, (q) => {
      cabinet(q, 3, 6, 26, 34, 4, c)
      // the glass door: two shelves of meal-replacement bottles
      q.rect(5, 11, 20, 26, hex('#1a2430'))
      for (const sy of [23, 35]) {
        q.hline(5, 24, sy, STEEL)
        for (let x = 6; x < 24; x += 3) {
          q.rect(x, sy - 8, 2, 8, hex('#f2efe4'))
          q.set(x, sy - 9, hex('#c8cdd4'))
          q.hline(x, x + 1, sy - 5, hex('#8a6ad0'))
        }
      }
      q.line(6, 30, 13, 12, withAlpha(hex('#ffffff'), 60))
      q.rect(26, 14, 1, 10, STEEL)
      // a sticker on top of the door
      q.rect(6, 8, 18, 1, hex('#3a3c45'))
    })
    // a case of meal-replacement shakes on top
    inked(p, (q) => {
      q.rect(5, 0, 22, 2, hex('#d8c49a'))
      q.rect(5, 2, 22, 7, hex('#c8b080'))
      q.hline(5, 26, 2, hex('#e6d6b0'))
      textC(q, 'GRUEL', 16, 3, hex('#6a4ab0'))
    })
    p.rect(5, 11, 20, 1, hex('#bfe6ff'))
  },
  glow(p) {
    p.rect(5, 11, 20, 1, hex('#bfe6ff'))
  },
})

add({
  id: 'water_cooler',
  name: 'Water cooler',
  foot: [1, 1],
  size: [32, 60],
  ...buy(150, 'office', 0),
  paint(p) {
    shadowBox(p, 6, 53, 21, 7, 62)
    inked(p, (q) => {
      // the upturned bottle
      const w = hex('#7fb8e0')
      rr(q, 9, 1, 14, 20, withAlpha(w, 235), 4)
      q.rect(14, 21, 4, 3, withAlpha(w, 235))
      q.vline(11, 4, 17, hex('#d8f0ff'))
      q.hline(10, 21, 8, dim(w, 0.85))
      q.hline(10, 21, 14, dim(w, 0.85))
      q.rect(10, 15, 12, 5, hex('#5a9ccc'))
      // the white dispenser with hot and cold taps
      cabinet(q, 8, 23, 16, 34, 3, WHITE)
      q.rect(10, 30, 12, 6, hex('#d6d2c8'))
      q.rect(11, 31, 3, 2, hex('#3e6fb0'))
      q.rect(18, 31, 3, 2, hex('#c8333a'))
      q.rect(11, 35, 10, 1, hex('#8e959e'))
      panel(q, 10, 40, 12, 14, WHITE)
      // a paper cup dispenser on the side
      q.rect(24, 28, 3, 12, hex('#d6d2c8'))
      q.rect(24, 40, 3, 2, PAPER)
    })
  },
})

add({
  id: 'vending_machine',
  name: 'Vending machine',
  foot: [1, 1],
  size: [32, 66],
  use: 'shop',
  paint(p) {
    const c = hex('#b8343a')
    shadowBox(p, 1, 58, 31, 8, 64)
    inked(
      p,
      (q) => {
        cabinet(q, 1, 2, 30, 61, 3, c)
        vendFront(q, false)
        // keypad, coin slot and the pickup flap
        q.rect(23, 18, 6, 18, dim(c, 0.6))
        for (let y = 21; y < 30; y += 2) for (let x = 24; x < 28; x += 2) q.set(x, y, hex('#d6d2c8'))
        q.rect(24, 31, 4, 2, INK)
        q.rect(4, 50, 18, 6, hex('#1a1b20'))
        q.hline(4, 21, 50, hex('#3a3c45'))
        q.rect(1, 59, 30, 3, dim(c, 0.5))
      },
      edge(c),
    )
  },
  glow: (p) => vendFront(p, true),
})

/** The vending machine's lit window of snacks and its header. */
function vendFront(q: Pix, glowOnly: boolean): void {
  q.rect(3, 6, 26, 6, hex('#fff2d8'))
  textC(q, 'SNAX', 16, 7, hex('#b8343a'))
  q.rect(3, 13, 19, 34, hex('#cfe6f0'))
  const cols = ['#d9833c', '#3e6fb0', '#f0cf43', '#5fa86a', '#c8333a', '#7a4f8a', '#2a2a31', '#e07bd0'].map((c) => hex(c))
  for (let row = 0; row < 5; row++) {
    const y = 14 + row * 7
    for (let i = 0; i < 4; i++) {
      const c = cols[(row * 3 + i) % cols.length]!
      q.rect(4 + i * 5, y, 3, 5, c)
      q.set(4 + i * 5, y, lit(c, 1.4))
    }
    if (!glowOnly) q.hline(3, 21, y + 5, STEEL)
  }
  if (!glowOnly) q.line(4, 40, 14, 14, withAlpha(hex('#ffffff'), 90))
}

// ---------------------------------------------------------------- bath

const PORCELAIN = hex('#f1efe9')

add({
  id: 'toilet',
  name: 'Toilet',
  foot: [1, 1],
  size: [32, 42],
  ...buy(300, 'bath', 0),
  paint(p) {
    shadow(p, 16, 37, 9, 3, 64)
    inked(p, (q) => {
      // the tank against the wall
      q.rect(7, 4, 18, 4, lit(PORCELAIN, 1.05))
      q.rect(7, 8, 18, 9, dim(PORCELAIN, 0.92))
      q.hline(7, 24, 8, PORCELAIN)
      q.rect(14, 5, 4, 2, hex('#c9ced6'))
      // the bowl, lid down, and its pedestal
      q.rect(12, 28, 8, 8, dim(PORCELAIN, 0.85))
      q.vline(12, 28, 35, PORCELAIN)
      q.ellipse(16, 23, 9, 7.5, dim(PORCELAIN, 0.8))
      q.ellipse(16, 22, 9, 7, PORCELAIN)
      q.ellipse(15, 21, 6, 4.5, lit(PORCELAIN, 1.06))
      q.hline(9, 23, 17, dim(PORCELAIN, 0.8))
      q.rect(14, 16, 4, 2, hex('#c9ced6'))
    })
  },
})

add({
  id: 'bathtub',
  name: 'Bathtub',
  foot: [2, 1],
  size: [64, 44],
  ...buy(1200, 'bath', 2),
  paint(p) {
    shadowBox(p, 2, 36, 61, 8, 62)
    inked(
      p,
      (q) => {
        rr(q, 2, 6, 60, 28, PORCELAIN, 3)
        q.hline(4, 59, 6, hex('#ffffff'))
        rr(q, 6, 9, 52, 20, dim(PORCELAIN, 0.84), 4)
        // bath water with bubbles
        rr(q, 7, 11, 50, 17, hex('#a8d4e6'), 4)
        q.hline(9, 54, 11, hex('#c8e8f4'))
        for (const [x, y, r] of [[40, 15, 3], [45, 18, 4], [50, 14, 2.5], [36, 20, 2.5], [48, 23, 3]] as const) {
          q.disc(x, y, r, hex('#ffffff'))
          q.set(x - 1, y - 1, hex('#e6f4fa'))
        }
        // the rubber duck
        q.ellipse(22, 20, 3, 2, hex('#f5d23a'))
        q.disc(20, 17.5, 1.6, hex('#f5d23a'))
        q.set(18, 18, hex('#e8782a'))
        q.set(20, 17, INK)
        // the tap at the end
        q.rect(3, 15, 4, 3, STEEL)
        q.rect(6, 16, 3, 1, lit(STEEL, 1.2))
        // the front panel
        q.rect(2, 30, 60, 6, dim(PORCELAIN, 0.86))
        q.hline(2, 61, 30, PORCELAIN)
        q.hline(2, 61, 35, dim(PORCELAIN, 0.7))
        // a towel over the rim
        const t = hex('#e07a5a')
        q.rect(52, 4, 7, 30, t)
        q.vline(52, 4, 33, lit(t, 1.15))
        q.vline(58, 4, 33, dim(t, 0.8))
        for (const y of [8, 26]) q.hline(52, 58, y, lit(t, 1.25))
      },
      edge(PORCELAIN),
    )
  },
})

add({
  id: 'shower',
  name: 'Shower',
  foot: [1, 1],
  size: [32, 72],
  ...buy(800, 'bath', 1),
  paint(p) {
    shadowBox(p, 1, 64, 31, 8, 60)
    inked(p, (q) => {
      // white subway tiles on the back wall
      q.rect(2, 8, 28, 36, hex('#e8eef0'))
      for (let y = 8; y < 44; y += 4) {
        q.hline(2, 29, y, hex('#c2ccd2'))
        for (let x = 2 + ((y / 4) % 2 ? 4 : 0); x < 30; x += 8) q.vline(x, y, y + 3, hex('#c2ccd2'))
      }
      // a niche with bottles, the shower head and its arm
      q.rect(20, 24, 7, 6, hex('#b7c3ca'))
      q.rect(21, 25, 2, 5, hex('#5fa86a'))
      q.rect(24, 26, 2, 4, hex('#e07bd0'))
      q.rect(15, 10, 2, 5, STEEL)
      q.rect(11, 14, 10, 2, lit(STEEL, 1.15))
      for (let x = 12; x < 20; x += 2) q.set(x, 16, hex('#9fd0ff'))
      // the tray seen from above, with a drain
      q.rect(2, 44, 28, 20, hex('#d8e0e4'))
      q.hline(2, 29, 44, hex('#aab6bd'))
      q.rect(14, 54, 4, 2, hex('#8e959e'))
      q.rect(2, 64, 28, 4, hex('#c2ccd2'))
      q.hline(2, 29, 67, hex('#9aa6ad'))
      // the glass front and its frame
      q.rect(2, 10, 28, 56, withAlpha(hex('#cfe9f2'), 70))
      q.line(5, 40, 20, 14, withAlpha(hex('#ffffff'), 150))
      q.line(8, 44, 24, 17, withAlpha(hex('#ffffff'), 110))
      q.line(9, 62, 18, 48, withAlpha(hex('#ffffff'), 110))
      q.rect(1, 6, 30, 2, STEEL)
      q.hline(1, 30, 6, lit(STEEL, 1.3))
      q.vline(1, 8, 67, STEEL)
      q.vline(30, 8, 67, dim(STEEL, 0.8))
      q.rect(24, 34, 1, 10, lit(STEEL, 1.2))
    })
  },
})

add({
  id: 'sink_bath',
  name: 'Bathroom sink',
  foot: [1, 1],
  size: [32, 50],
  ...buy(250, 'bath', 0),
  paint(p) {
    const c = OAK
    shadowBox(p, 2, 43, 29, 7, 62)
    inked(
      p,
      (q) => {
        q.rect(2, 14, 28, 14, PORCELAIN)
        q.hline(2, 29, 14, hex('#ffffff'))
        q.ellipse(16, 21, 9, 4.5, dim(PORCELAIN, 0.78))
        q.ellipse(16, 21.5, 8, 3.5, hex('#d6dce0'))
        q.set(16, 22, hex('#8e959e'))
        q.rect(15, 12, 2, 4, STEEL)
        q.rect(15, 15, 2, 2, lit(STEEL, 1.2))
        q.rect(12, 12, 2, 2, STEEL)
        q.rect(18, 12, 2, 2, STEEL)
        q.rect(2, 28, 28, 2, dim(PORCELAIN, 0.8))
        // a vanity cabinet under it
        woodV(q, 2, 30, 28, 15, c, 4, 3)
        panel(q, 3, 31, 13, 13, c)
        panel(q, 16, 31, 13, 13, c)
        q.rect(14, 35, 1, 4, BRASS)
        q.rect(17, 35, 1, 4, BRASS)
        q.hline(2, 29, 45, dim(c, 0.6))
      },
      edge(c),
    )
    // soap and a cup of toothbrushes
    p.rect(4, 13, 3, 5, hex('#5fa86a'))
    p.set(5, 12, INK)
    p.rect(25, 14, 3, 4, hex('#9fd0ff'))
    p.set(25, 12, hex('#e07bd0'))
    p.set(27, 11, hex('#3e6fb0'))
    p.vline(25, 12, 13, hex('#e07bd0'))
    p.vline(27, 11, 13, hex('#3e6fb0'))
  },
})

// ---------------------------------------------------------------- rugs and plants

add({
  id: 'rug',
  name: 'Rug',
  foot: [3, 2],
  size: [96, 64],
  solid: false,
  layer: 'floor',
  variants: 4,
  ...buy(300, 'decor', 2),
  paint(p, _f, v) {
    const k = v % 4
    const x0 = 3
    const y0 = 4
    const w = 90
    const h = 56
    p.rect(x0 + 1, y0 + 1, w, h, sh(40))
    if (k === 0) {
      // a red wool rug with a border and a medallion
      const red = hex('#9a3a34')
      const navy = hex('#2f3a5a')
      const cream = hex('#e8dcc0')
      p.rect(x0, y0, w, h, navy)
      p.rect(x0 + 3, y0 + 3, w - 6, h - 6, cream)
      p.rect(x0 + 5, y0 + 5, w - 10, h - 10, red)
      for (let x = x0 + 4; x < x0 + w - 4; x += 4) {
        p.set(x, y0 + 1, cream)
        p.set(x + 2, y0 + h - 2, cream)
      }
      for (let y = y0 + 4; y < y0 + h - 4; y += 4) {
        p.set(x0 + 1, y, cream)
        p.set(x0 + w - 2, y + 2, cream)
      }
      const cx = x0 + w / 2
      const cy = y0 + h / 2
      p.poly([cx, cy - 16, cx + 24, cy, cx, cy + 16, cx - 24, cy], navy)
      p.poly([cx, cy - 12, cx + 18, cy, cx, cy + 12, cx - 18, cy], cream)
      p.poly([cx, cy - 8, cx + 12, cy, cx, cy + 8, cx - 12, cy], hex('#c8873a'))
      p.poly([cx, cy - 4, cx + 6, cy, cx, cy + 4, cx - 6, cy], red)
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        p.poly([cx + dx * 38, cy + dy * 20, cx + dx * 30, cy + dy * 20, cx + dx * 38, cy + dy * 14], navy)
      }
      p.noise(x0, y0, w, h, 0.08, 3)
      // fringe on the short ends
      for (let y = y0 + 1; y < y0 + h - 1; y += 2) {
        p.set(x0 - 1, y, cream)
        p.set(x0 + w, y, cream)
      }
    } else if (k === 1) {
      // mid-century geometric: arcs and blocks in terracotta, mustard and teal on oatmeal
      const base = hex('#e3d6bd')
      p.rect(x0, y0, w, h, base)
      p.rect(x0 + 6, y0 + 8, 26, 20, hex('#c4683f'))
      p.disc(x0 + 32, y0 + 28, 12, hex('#d8a83c'))
      p.rect(x0 + 32, y0 + 16, 20, 12, base)
      p.rect(x0 + 52, y0 + 6, 30, 16, hex('#3f7f7a'))
      p.disc(x0 + 66, y0 + 40, 11, hex('#3f7f7a'))
      p.disc(x0 + 66, y0 + 40, 6, base)
      p.rect(x0 + 10, y0 + 38, 30, 10, hex('#2f3a5a'))
      p.rect(x0 + 44, y0 + 44, 10, 8, hex('#c4683f'))
      for (let x = x0 + 4; x < x0 + w - 3; x += 6) p.set(x, y0 + h - 3, dim(base, 0.8))
      p.noise(x0, y0, w, h, 0.07, 9)
      p.stroke(x0, y0, w, h, dim(base, 0.78))
    } else if (k === 2) {
      // a shaggy grey rug
      const g = hex('#a7a8ad')
      rr(p, x0, y0, w, h, g, 4)
      const r = rng(77)
      for (let i = 0; i < 700; i++) {
        const x = x0 + 1 + r.int(0, w - 3)
        const y = y0 + 1 + r.int(0, h - 3)
        p.set(x, y, r.chance(0.5) ? lit(g, 1.15) : dim(g, 0.85))
        if (r.chance(0.4)) p.set(x, y + 1, dim(g, 0.75))
      }
      p.hline(x0 + 4, x0 + w - 5, y0 + h - 1, dim(g, 0.7))
    } else {
      // a striped flatweave in bay blues
      const stripes = ['#2f4f6f', '#e8e0cc', '#7aa6c8', '#e8e0cc', '#c0362c', '#e8e0cc', '#7aa6c8', '#e8e0cc'].map((c) => hex(c))
      for (let y = 0; y < h; y++) p.rect(x0, y0 + y, w, 1, stripes[Math.floor(y / 4) % stripes.length]!)
      for (let y = y0; y < y0 + h; y += 2) for (let x = x0 + (y % 4 ? 0 : 1); x < x0 + w; x += 2) p.set(x, y, withAlpha(rgb(0, 0, 0), 18))
      for (let y = y0 + 1; y < y0 + h - 1; y += 2) {
        p.set(x0 - 1, y, hex('#e8e0cc'))
        p.set(x0 + w, y, hex('#e8e0cc'))
      }
    }
  },
})

/** A pot: a rim seen from above (with soil) over its front. */
function pot(q: Pix, cx: number, top: number, w: number, h: number, c: Color, taper = 2): void {
  q.poly([cx - w / 2, top + 2, cx + w / 2, top + 2, cx + w / 2 - taper, top + h, cx - w / 2 + taper, top + h], c)
  q.vline(Math.round(cx - w / 2 + 1), top + 3, top + h - 2, lit(c, 1.15))
  q.poly([cx + w / 2 - 3, top + 2, cx + w / 2, top + 2, cx + w / 2 - taper, top + h, cx + w / 2 - taper - 3, top + h], dim(c, 0.8))
  q.rect(Math.round(cx - w / 2), top, w, 3, lit(c, 1.1))
  q.rect(Math.round(cx - w / 2) + 1, top, w - 2, 1, hex('#4a3426'))
}

/** Clears a line of pixels (an outline pass later turns the cut into a dark slit). */
function cut(q: Pix, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n)
    const y = Math.round(y0 + ((y1 - y0) * i) / n)
    if (x >= 0 && y >= 0 && x < q.w && y < q.h) q.data[y * q.w + x] = 0
  }
}

/** A monstera leaf centred at (x, y), `s` its half-size, split from the edge toward the midrib. */
function monsteraLeaf(q: Pix, x: number, y: number, s: number, c: Color, dir: number): void {
  q.ellipse(x, y, s, s * 0.82, c)
  q.ellipse(x - dir, y - 1, s * 0.55, s * 0.4, lit(c, 1.12))
  q.line(Math.round(x - dir * s * 0.8), y + 1, Math.round(x + dir * s * 0.8), y - 1, dim(c, 0.68))
  for (const t of [-0.45, 0.15]) {
    cut(q, Math.round(x + t * s), Math.round(y - s * 0.82), Math.round(x + t * s * 0.6 + dir), Math.round(y - s * 0.3))
    cut(q, Math.round(x + t * s + dir), Math.round(y + s * 0.82), Math.round(x + t * s * 0.6), Math.round(y + s * 0.35))
  }
}

add({
  id: 'plant_monstera',
  name: 'Monstera',
  foot: [1, 1],
  size: [32, 58],
  ...buy(80, 'plant', 2),
  paint(p) {
    shadow(p, 16, 54, 9, 2.5, 66)
    inked(p, (q) => {
      pot(q, 16, 40, 14, 15, hex('#e8e3d8'), 2)
      const g = hex('#3f7f3a')
      // stems, then leaves front to back
      for (const [x, y] of [[6, 18], [25, 14], [12, 8], [22, 28], [9, 31]] as const) q.line(16, 41, x, y, dim(g, 0.75))
      const leaves: [number, number, number, number][] = [
        [12, 8, 7, -1],
        [23, 13, 7, 1],
        [7, 19, 6.5, -1],
        [24, 27, 6, 1],
        [16, 20, 6, 1],
        [9, 31, 5.5, -1],
        [18, 33, 5, 1],
      ]
      leaves.forEach(([x, y, s, d], i) => monsteraLeaf(q, x, y, s, i % 2 ? g : lit(g, 1.06), d))
    })
  },
})

add({
  id: 'plant_fiddle',
  name: 'Fiddle leaf fig',
  foot: [1, 1],
  size: [32, 66],
  ...buy(120, 'plant', 2),
  paint(p) {
    shadow(p, 16, 62, 10, 2.5, 66)
    inked(p, (q) => {
      // a woven basket
      const b = hex('#c8a46e')
      pot(q, 16, 46, 18, 17, b, 1)
      for (let y = 50; y < 62; y += 2) for (let x = 9 + (y % 4 ? 1 : 0); x < 24; x += 3) q.set(x, y, dim(b, 0.78))
      // the trunk
      q.line(16, 47, 15, 20, hex('#6a4a30'))
      q.line(17, 47, 16, 20, hex('#8a6a48'))
      q.line(15, 30, 10, 24, hex('#6a4a30'))
      const g = hex('#3d6e35')
      const r = rng(5)
      const spots: [number, number][] = [[16, 6], [10, 10], [22, 9], [7, 18], [25, 17], [13, 15], [19, 15], [9, 25], [23, 25], [16, 23], [12, 33], [21, 34], [17, 40]]
      for (const [x, y] of spots) {
        const s = r.range(3.6, 4.6)
        const c = r.chance(0.5) ? g : lit(g, 1.1)
        q.ellipse(x, y, s * 0.85, s, c)
        q.line(x, y - s + 1, x, y + s - 1, dim(c, 0.72))
        q.set(x - 1, y - 2, lit(c, 1.25))
      }
    })
  },
})

add({
  id: 'plant_snake',
  name: 'Snake plant',
  foot: [1, 1],
  size: [32, 50],
  ...buy(60, 'plant', 1),
  paint(p) {
    shadow(p, 16, 46, 8, 2.5, 66)
    inked(p, (q) => {
      const g = hex('#3f6e44')
      const blades: [number, number, number][] = [[10, 10, -2], [14, 2, -1], [18, 5, 1], [22, 12, 2], [16, 14, 0], [12, 18, -1]]
      for (const [x, top, lean] of blades) {
        for (let y = top; y < 37; y++) {
          const t = (y - top) / (37 - top)
          const xx = Math.round(x + lean * (1 - t) * 2)
          const w = y - top < 2 ? 1 : 3
          q.rect(xx - 1, y, w, 1, g)
          q.set(xx - 1, y, hex('#c8c25a'))
          if (w > 1) q.set(xx + 1, y, hex('#c8c25a'))
          if ((y + x) % 5 === 0) q.set(xx, y, lit(g, 1.3))
        }
      }
      pot(q, 16, 34, 14, 12, hex('#5a5f68'), 1)
    })
  },
})

add({
  id: 'plant_succulent',
  name: 'Succulent',
  foot: [1, 1],
  size: [32, 32],
  solid: false,
  ...buy(25, 'plant', 1),
  paint(p) {
    shadow(p, 16, 28, 6, 1.8, 60)
    inked(p, (q) => {
      pot(q, 16, 20, 11, 8, hex('#d97a5a'), 1)
      const g = hex('#7fae8a')
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        q.ellipse(16 + Math.cos(a) * 4, 18 + Math.sin(a) * 2.2, 2.2, 1.6, i < 4 ? dim(g, 0.85) : g)
      }
      q.ellipse(16, 17, 2.6, 2, lit(g, 1.12))
      q.set(16, 16, hex('#e7a0a8'))
      q.set(13, 19, hex('#e7a0a8'))
      q.set(19, 19, hex('#e7a0a8'))
    })
  },
})

// ---------------------------------------------------------------- wall decor

/** A flat wall thing's shadow, cast down and right. */
function wallShadow(p: Pix, x: number, y: number, w: number, h: number): void {
  p.rect(x + 1, y + 1, w, h, sh(50))
}

const POSTERS: { text: string[]; bg: string; fg: string; art: number }[] = [
  { text: ['SHIP', 'IT'], bg: '#1f2a44', fg: '#f2c46b', art: 0 },
  { text: ['MOVE', 'FAST'], bg: '#c0362c', fg: '#f4f1e8', art: 1 },
  { text: ['HUSTLE'], bg: '#f0cf43', fg: '#1f1f26', art: 2 },
  { text: ['DEMO', 'DAY'], bg: '#3f7f7a', fg: '#f4f1e8', art: 3 },
  { text: ['DEFAULT', 'ALIVE'], bg: '#f4f1e8', fg: '#1f1f26', art: 4 },
  { text: ['MAKE', 'SOME-', 'THING', 'PEOPLE', 'WANT'], bg: '#e2764a', fg: '#fff6e6', art: 5 },
]

add(hang(4, {
  id: 'poster',
  name: 'Poster',
  foot: [1, 1],
  size: [32, 44],
  variants: 6,
  tags: ['wall'],
  ...buy(40, 'decor', 1),
  paint(p, _f, v) {
    const d = POSTERS[v % POSTERS.length]!
    const bg = hex(d.bg)
    const fg = hex(d.fg)
    wallShadow(p, 1, 2, 30, 40)
    p.rect(1, 2, 30, 40, bg)
    p.hline(1, 30, 2, lit(bg, 1.1))
    const lines = d.text.length
    const ty = lines > 2 ? 12 : 28
    d.text.forEach((t, i) => textC(p, t, 16, ty + i * 6, fg))
    // the picture
    const a = mix(fg, bg, 0.0)
    if (d.art === 0) {
      // a rocket
      p.rect(14, 8, 4, 12, PAPER)
      p.poly([14, 8, 18, 8, 16, 4], hex('#c0362c'))
      p.rect(15, 11, 2, 2, hex('#3e6fb0'))
      p.poly([14, 16, 14, 21, 11, 21], hex('#c0362c'))
      p.poly([18, 16, 18, 21, 21, 21], hex('#c0362c'))
      p.rect(15, 21, 2, 3, hex('#f29a3a'))
      p.set(16, 24, hex('#f5d23a'))
      for (const [x, y] of [[7, 7], [24, 10], [9, 18], [25, 20]] as const) p.set(x, y, fg)
    } else if (d.art === 1) {
      // a lightning bolt
      p.poly([18, 4, 10, 16, 15, 16, 12, 25, 22, 11, 17, 11, 20, 4], a)
    } else if (d.art === 2) {
      // a coffee cup, steaming
      p.rect(11, 12, 9, 10, fg)
      p.rect(20, 14, 2, 5, fg)
      p.rect(12, 13, 7, 2, hex('#7a4a2c'))
      for (const x of [13, 16]) {
        p.set(x, 9, fg)
        p.set(x + 1, 8, fg)
        p.set(x, 7, fg)
      }
    } else if (d.art === 3) {
      // a microphone on a stand under a spotlight
      p.poly([10, 4, 22, 4, 26, 24, 6, 24], withAlpha(fg, 50))
      p.rect(15, 10, 3, 5, fg)
      p.rect(16, 15, 1, 8, fg)
      p.rect(13, 23, 7, 1, fg)
    } else if (d.art === 4) {
      // a revenue line that clears the costs line
      p.hline(6, 25, 23, fg)
      p.vline(6, 6, 23, fg)
      p.line(7, 12, 25, 16, hex('#c0362c'))
      p.line(7, 21, 13, 19, hex('#3f9a54'))
      p.line(13, 19, 19, 13, hex('#3f9a54'))
      p.line(19, 13, 25, 6, hex('#3f9a54'))
    } else {
      // a light bulb
      p.disc(16, 7, 3.5, hex('#fff6a8'))
      p.rect(15, 10, 3, 2, STEEL)
      for (const [x, y] of [[10, 5], [22, 5], [16, 1]] as const) p.set(x, y, fg)
    }
    // tape at the top corners
    p.stroke(1, 2, 30, 40, dim(bg, 0.7))
    p.rect(1, 1, 4, 2, withAlpha(PAPER, 200))
    p.rect(27, 1, 4, 2, withAlpha(PAPER, 200))
  },
}))

add(hang(6, {
  id: 'framed_art',
  name: 'Framed art',
  foot: [1, 1],
  size: [32, 40],
  variants: 4,
  tags: ['wall'],
  ...buy(600, 'decor', 2),
  paint(p, _f, v) {
    const k = v % 4
    const frame = [INK, BRASS, OAK, WHITE][k]!
    wallShadow(p, 2, 3, 28, 34)
    p.rect(2, 3, 28, 34, frame)
    p.hline(2, 29, 3, lit(frame, 1.25))
    p.vline(2, 3, 36, lit(frame, 1.12))
    p.hline(2, 29, 36, dim(frame, 0.7))
    p.vline(29, 4, 36, dim(frame, 0.78))
    p.rect(4, 5, 24, 30, hex('#f2efe6'))
    const x = 6
    const y = 7
    const w = 20
    const h = 26
    if (k === 0) {
      // the bridge in the fog
      p.gradV(x, y, w, h, hex('#c9d3dc'), hex('#eef0f0'), 4)
      p.rect(x, y + 19, w, 7, hex('#5a7f9a'))
      p.rect(x + 4, y + 4, 2, 17, hex('#c0362c'))
      p.rect(x + 14, y + 4, 2, 17, hex('#c0362c'))
      p.hline(x, x + w - 1, y + 17, hex('#a02a22'))
      p.line(x, y + 15, x + 5, y + 5, hex('#c0362c'))
      p.line(x + 5, y + 5, x + 10, y + 13, hex('#c0362c'))
      p.line(x + 10, y + 13, x + 15, y + 5, hex('#c0362c'))
      p.line(x + 15, y + 5, x + 19, y + 14, hex('#c0362c'))
      p.rect(x, y + 9, w, 3, withAlpha(hex('#ffffff'), 140))
    } else if (k === 1) {
      // colour fields
      p.rect(x, y, w, h, hex('#7a2a2a'))
      p.rect(x + 2, y + 2, w - 4, 10, hex('#d8832a'))
      p.rect(x + 2, y + 14, w - 4, 10, hex('#4a1a24'))
      p.noise(x, y, w, h, 0.12, 4)
    } else if (k === 2) {
      // the painted ladies against the skyline
      p.rect(x, y, w, h, hex('#bcd6e6'))
      p.rect(x, y + 6, w, 3, hex('#8fa6b8'))
      p.rect(x + 9, y + 2, 1, 4, hex('#8fa6b8'))
      const houses = ['#e8a0a8', '#9cc8b8', '#f0d890', '#b8a8d8']
      houses.forEach((c, i) => {
        const hx = x + i * 5
        p.rect(hx, y + 12, 5, 11, hex(c))
        p.poly([hx, y + 12, hx + 5, y + 12, hx + 2.5, y + 8], dim(hex(c), 0.8))
        p.rect(hx + 1, y + 14, 3, 2, PAPER)
        p.rect(hx + 1, y + 18, 3, 3, PAPER)
      })
      p.rect(x, y + 23, w, 3, hex('#6fa25a'))
    } else {
      // a sea lion on a dock, minimal
      p.rect(x, y, w, h, hex('#e6ecee'))
      p.rect(x, y + 17, w, 9, hex('#7aa6c8'))
      p.rect(x + 2, y + 16, 16, 2, hex('#8a6a48'))
      p.ellipse(x + 10, y + 13, 6, 3, hex('#5a4a40'))
      p.disc(x + 15, y + 10, 2.2, hex('#5a4a40'))
      p.set(x + 16, y + 9, INK)
      p.disc(x + 4, y + 4, 2, hex('#f0c060'))
    }
  },
}))

const NEON: { text: string; color: string }[] = [
  { text: 'SHIP IT', color: '#ff4fa3' },
  { text: 'BUILD', color: '#4fe3ff' },
  { text: 'HYPE', color: '#ffd23f' },
  { text: 'LFG', color: '#5dff8a' },
  { text: 'AGI SOON', color: '#b06bff' },
  { text: 'DEMO DAY', color: '#ff8a3d' },
]

/** Neon tubes: the text at 2x, one or two lines. By day the tubes are saturated glass with a dark
 * mount line; `on` (the glow pass) paints them near white at the core with a soft halo. */
function neon(p: Pix, v: number, on: boolean): void {
  const n = NEON[v % NEON.length]!
  const c = hex(n.color)
  const lines = textWidth(n.text, 2) > 56 ? n.text.split(' ') : [n.text]
  const layer = new Pix(p.w, p.h)
  const y0 = lines.length === 1 ? 11 : 3
  lines.forEach((t, i) => textC(layer, t, 32, y0 + i * 13, on ? lit(c, 1.3) : c, 2))
  const halo = new Pix(p.w, p.h)
  halo.blit(layer, 0, 0)
  if (on) {
    halo.outline(withAlpha(c, 160))
    halo.outline(withAlpha(c, 70))
  } else {
    halo.outline(withAlpha(dim(c, 0.45), 200))
    halo.outline(withAlpha(c, 40))
  }
  p.blit(halo, 0, 0)
  // each tube's highlight along its upper-left
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) if (layer.get(x, y) && !layer.get(x - 1, y) && !layer.get(x, y - 1)) p.set(x, y, on ? hex('#ffffff') : lit(c, 1.5))
}

add(hang(2, {
  id: 'neon_sign',
  name: 'Neon sign',
  foot: [2, 1],
  size: [64, 32],
  variants: 6,
  tags: ['wall'],
  ...buy(350, 'decor', 3),
  light: { radius: 2, color: hex('#ff4fa3') },
  paint(p, _f, v) {
    // a clear acrylic backer on standoffs
    p.rect(2, 1, 60, 30, withAlpha(hex('#ffffff'), 40))
    p.stroke(2, 1, 60, 30, withAlpha(hex('#ffffff'), 90))
    for (const [x, y] of [[4, 3], [59, 3], [4, 28], [59, 28]] as const) p.set(x, y, STEEL)
    neon(p, v, false)
  },
  glow: (p, _f, v) => neon(p, v, true),
}))

/** An arched shape: a half-disc top on a rectangle. */
function arch(p: Pix, x: number, y: number, w: number, h: number, c: Color): void {
  const r = w / 2
  p.ellipse(x + r, y + r, r, r, c)
  p.rect(x, y + Math.round(r), w, h - Math.round(r), c)
}

add(hang(4, {
  id: 'mirror',
  name: 'Mirror',
  foot: [1, 1],
  size: [32, 48],
  tags: ['wall'],
  ...buy(150, 'decor', 1),
  paint(p) {
    arch(p, 6, 3, 22, 44, sh(50))
    arch(p, 5, 2, 22, 44, BRASS)
    const glass = new Pix(32, 48)
    arch(glass, 6, 3, 20, 42, hex('#a4c0d2'))
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 32; x++) {
        if (!glass.get(x, y)) continue
        const t = (y - 3) / 42
        glass.set(x, y, t < 0.3 ? hex('#bcd4e2') : t < 0.65 ? hex('#a4c0d2') : hex('#8eaabd'))
      }
    glass.line(9, 24, 18, 8, hex('#e6f2f8'))
    glass.line(10, 29, 21, 10, hex('#d0e4ee'))
    glass.line(12, 42, 23, 27, hex('#c4dae6'))
    p.blit(glass, 0, 0)
    p.hline(6, 25, 45, lit(BRASS, 1.2))
    p.set(9, 8, lit(BRASS, 1.4))
  },
}))

/** A round wall clock face, hands at ten past ten. */
add(hang(0, {
  id: 'clock',
  name: 'Wall clock',
  foot: [1, 1],
  size: [32, 32],
  tags: ['wall'],
  ...buy(60, 'decor', 0),
  paint(p) {
    p.disc(17, 17, 10, sh(50))
    p.disc(16, 16, 10, INK)
    p.disc(16, 16, 8.6, PAPER)
    p.ellipse(14, 13, 5, 4, hex('#ffffff'))
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const r = i % 3 === 0 ? 6.5 : 7
      p.set(Math.round(16 + Math.sin(a) * r - 0.5), Math.round(16 - Math.cos(a) * r - 0.5), i % 3 === 0 ? INK : hex('#8a8a92'))
    }
    p.line(15, 15, 11, 12, INK)
    p.line(16, 15, 20, 11, INK)
    p.line(16, 16, 15, 21, hex('#c0362c'))
    p.set(15, 15, hex('#c0362c'))
    p.hline(10, 21, 6, lit(INK, 1.6))
  },
}))

add(hang(4, {
  id: 'whiteboard',
  name: 'Whiteboard',
  foot: [2, 1],
  size: [64, 44],
  tags: ['wall'],
  use: 'plan',
  ...buy(250, 'office', 1),
  paint(p) {
    wallShadow(p, 2, 2, 60, 38)
    p.rect(2, 2, 60, 36, STEEL)
    p.hline(2, 61, 2, lit(STEEL, 1.3))
    p.rect(3, 3, 58, 34, hex('#f6f7f5'))
    p.line(6, 34, 26, 30, hex('#e4e8ea'))
    const blue = hex('#2f5fb0')
    const red = hex('#c8333a')
    const green = hex('#2f8a4a')
    // the hockey stick
    p.vline(6, 6, 24, INK)
    p.hline(6, 26, 24, INK)
    p.line(7, 23, 14, 22, green)
    p.line(14, 22, 19, 18, green)
    p.line(19, 18, 23, 9, green)
    p.line(23, 9, 25, 6, green)
    p.text('TAM', 8, 28, INK)
    // boxes and arrows
    p.stroke(31, 6, 12, 7, blue)
    p.text('AI', 33, 7, blue)
    p.line(43, 9, 49, 9, blue)
    p.set(48, 8, blue)
    p.set(48, 10, blue)
    p.stroke(50, 6, 9, 7, blue)
    p.text('$', 53, 7, blue)
    p.line(36, 13, 36, 18, blue)
    p.stroke(31, 19, 12, 7, red)
    p.text('???', 31, 20, red)
    p.text('$1B', 47, 21, green)
    p.line(46, 27, 58, 27, green)
    p.text('Q3!', 32, 29, red)
    // the marker tray
    p.rect(8, 38, 48, 2, STEEL)
    p.hline(8, 55, 38, lit(STEEL, 1.25))
    for (const [x, c] of [[14, blue], [20, red], [26, INK]] as const) p.rect(x, 37, 5, 1, c)
    p.rect(40, 37, 7, 1, hex('#d6d2c8'))
  },
}))

add({
  id: 'floor_lamp',
  name: 'Floor lamp',
  foot: [1, 1],
  size: [24, 66],
  ...buy(180, 'light', 1),
  light: { radius: 3, color: hex('#ffd9a0'), at: [12, 12] },
  paint(p) {
    shadow(p, 12, 62, 7, 2, 66)
    inked(p, (q) => {
      // tripod legs and a pole
      q.line(12, 27, 5, 63, WALNUT)
      q.line(12, 27, 19, 63, WALNUT)
      q.line(12, 27, 12, 60, dim(WALNUT, 0.8))
      q.line(13, 28, 20, 62, lit(WALNUT, 1.1))
      // a linen drum shade
      lampShade(q, false)
    })
  },
  glow: (p) => lampShade(p, true),
})

/** The floor lamp's drum shade; lit (the glow pass), the whole shade glows warm, brightest at the rim. */
function lampShade(q: Pix, on: boolean): void {
  const c = on ? hex('#ffe2a8') : hex('#efe2c4')
  q.rect(4, 10, 16, 15, c)
  q.vline(4, 10, 24, on ? hex('#fff0c8') : lit(c, 1.06))
  q.vline(19, 10, 24, on ? hex('#f5cf88') : dim(c, 0.82))
  q.ellipse(12, 10, 8, 1.6, on ? hex('#f5cf88') : dim(c, 0.7))
  q.hline(4, 19, 24, hex('#fff1c0'))
  if (!on) q.rect(5, 19, 14, 5, withAlpha(hex('#ffe7a8'), 110))
  q.rect(9, 25, 6, 2, withAlpha(hex('#fff1c0'), on ? 230 : 140))
}

// ---------------------------------------------------------------- tech and fun

add({
  id: 'tv_stand',
  name: 'TV and console',
  foot: [2, 1],
  size: [64, 58],
  use: 'look',
  ...buy(1100, 'tech', 3),
  paint(p) {
    const c = WALNUT
    shadowBox(p, 2, 50, 61, 8, 62)
    inked(
      p,
      (q) => {
        // a low media console with slatted doors and a game console
        wood(q, 2, 30, 60, 6, lit(c, 1.08), 14)
        q.hline(2, 61, 30, lit(c, 1.25))
        q.rect(2, 36, 60, 14, c)
        q.hline(2, 61, 36, lit(c, 1.04))
        for (let x = 4; x < 22; x += 2) q.vline(x, 38, 48, dim(c, 0.75))
        for (let x = 44; x < 60; x += 2) q.vline(x, 38, 48, dim(c, 0.75))
        q.rect(24, 38, 18, 10, dim(c, 0.5))
        q.rect(26, 43, 13, 4, hex('#f1eee8'))
        q.hline(26, 38, 43, hex('#ffffff'))
        q.set(37, 45, hex('#5fb0ff'))
        q.hline(2, 61, 49, dim(c, 0.65))
        leg(q, 4, 50, 4, c)
        leg(q, 58, 50, 4, c)
      },
      edge(c),
    )
    inked(p, (q) => {
      // the TV on its stand, and a soundbar
      q.rect(30, 26, 4, 5, INK)
      q.rect(24, 30, 16, 1, INK)
      q.rect(6, 1, 52, 26, hex('#18181d'))
      q.hline(6, 57, 1, hex('#3a3a44'))
      q.rect(18, 31, 28, 3, hex('#26262d'))
      q.hline(18, 45, 31, hex('#3a3a44'))
    })
    tvPicture(p)
  },
  glow: (p) => tvPicture(p),
})

/** What's on: a nature documentary, sun over hills. */
function tvPicture(p: Pix): void {
  p.gradV(8, 3, 48, 22, hex('#5ea0e0'), hex('#bfe0f5'), 4)
  p.disc(46, 9, 3.5, hex('#fff1a8'))
  p.ellipse(18, 22, 16, 7, hex('#4f9a54'))
  p.ellipse(40, 24, 20, 6, hex('#3f8a48'))
  p.rect(8, 22, 48, 3, hex('#3f8a48'))
  p.rect(30, 18, 2, 5, hex('#6a4a30'))
  p.disc(31, 16, 3, hex('#2f7a3a'))
  p.hline(10, 18, 7, hex('#ffffff'))
  p.hline(12, 20, 8, hex('#ffffff'))
}

add({
  id: 'gaming_pc',
  name: 'Gaming PC',
  foot: [1, 1],
  size: [32, 52],
  use: 'computer',
  ...buy(2500, 'tech', 2),
  paint(p) {
    shadowBox(p, 4, 45, 25, 7, 64)
    inked(p, (q) => {
      // a tall black tower with a glass front
      q.rect(5, 6, 22, 4, hex('#3a3a44'))
      q.hline(5, 26, 6, hex('#55555f'))
      q.rect(5, 10, 22, 38, hex('#1c1c22'))
      q.vline(5, 10, 47, hex('#33333c'))
      q.rect(7, 12, 18, 34, hex('#0e0e14'))
      q.rect(6, 47, 3, 2, INK)
      q.rect(23, 47, 3, 2, INK)
      // vents on top and a power button
      for (let x = 8; x < 24; x += 2) q.set(x, 8, hex('#111116'))
      q.set(24, 8, hex('#5fb0ff'))
    })
    rgbFans(p)
  },
  glow: (p) => rgbFans(p),
})

/** Three RGB fan rings and a light strip behind the tower's glass. */
function rgbFans(p: Pix): void {
  const cols = [hex('#ff4fa3'), hex('#b06bff'), hex('#4fe3ff')]
  cols.forEach((c, i) => {
    const cy = 18 + i * 10
    p.ellipse(16, cy, 6, 4.5, c)
    p.ellipse(16, cy, 4.2, 3, hex('#14141a'))
    p.line(14, cy - 2, 18, cy + 2, dim(c, 0.6))
    p.line(18, cy - 2, 14, cy + 2, dim(c, 0.6))
    p.set(16, cy, lit(c, 1.3))
  })
  p.vline(24, 13, 44, hex('#5dff8a'))
}

add({
  id: 'server_rack',
  name: 'Server rack',
  foot: [1, 1],
  size: [32, 74],
  frames: 4,
  fps: 3,
  ...buy(8000, 'tech', 0),
  paint(p, f) {
    shadowBox(p, 2, 66, 29, 8, 66)
    inked(p, (q) => {
      q.rect(2, 2, 28, 4, hex('#3a3a44'))
      q.hline(2, 29, 2, hex('#5a5a66'))
      q.rect(2, 6, 28, 64, hex('#1c1c22'))
      q.vline(2, 6, 69, hex('#3a3a44'))
      q.vline(29, 6, 69, hex('#111116'))
      // rack units
      for (let i = 0; i < 9; i++) {
        const y = 8 + i * 7
        const tall = i === 2 || i === 6
        q.rect(4, y, 24, tall ? 6 : 5, i % 3 === 0 ? hex('#2c2d36') : hex('#30313b'))
        q.hline(4, 27, y, hex('#4a4b56'))
        for (let x = 6; x < 18; x += 2) q.set(x, y + 3, hex('#16161c'))
        q.rect(24, y + 2, 2, 2, hex('#16161c'))
      }
      // cable bundle down the side
      q.vline(28, 10, 66, hex('#3e6fb0'))
      q.vline(27, 30, 60, hex('#e3c56b'))
    })
    rackLeds(p, f)
  },
  glow: (p, f) => rackLeds(p, f),
})

/** Blinking status LEDs on the rack, a pattern per frame. */
function rackLeds(p: Pix, f: number): void {
  for (let i = 0; i < 9; i++) {
    const y = 8 + i * 7 + 2
    for (let k = 0; k < 3; k++) {
      const on = (i * 7 + k * 3 + f * 5) % 4 !== 0
      if (!on) continue
      const c = k === 2 && (i + f) % 3 === 0 ? hex('#ffb03a') : hex('#5dff8a')
      p.set(19 + k * 2, y, c)
    }
  }
}

add({
  id: 'arcade_cabinet',
  name: 'Arcade cabinet',
  foot: [1, 1],
  size: [32, 66],
  use: 'play',
  ...buy(2500, 'fun', 3),
  paint(p) {
    const c = hex('#2a2a5a')
    shadowBox(p, 2, 58, 29, 8, 66)
    inked(
      p,
      (q) => {
        // side art, the marquee hood, the screen bezel, the control deck, the coin door
        q.rect(2, 2, 28, 60, c)
        q.rect(3, 4, 26, 11, hex('#111118'))
        q.rect(4, 17, 24, 20, hex('#111118'))
        q.poly([1, 37, 31, 37, 31, 44, 1, 44], hex('#3a3a6a'))
        q.hline(1, 30, 37, hex('#5a5a8a'))
        q.disc(9, 40, 2, hex('#c8333a'))
        q.rect(8, 37, 2, 3, INK)
        for (const [x, cc] of [[16, '#f0cf43'], [20, '#4fe3ff'], [24, '#5dff8a']] as const) {
          q.disc(x, 41, 1.4, hex(cc))
          q.set(x - 1, 40, lit(hex(cc), 1.4))
        }
        q.rect(2, 44, 28, 18, dim(c, 0.85))
        q.rect(11, 48, 10, 8, hex('#18182a'))
        q.rect(14, 50, 4, 2, hex('#e04a3a'))
        q.rect(14, 53, 4, 1, hex('#f0cf43'))
        q.vline(2, 2, 61, lit(c, 1.3))
        q.vline(29, 2, 61, dim(c, 0.7))
        // lightning stripes on the side
        q.line(2, 20, 4, 30, hex('#ff4fa3'))
      },
      edge(c),
    )
    arcadeLit(p)
  },
  glow: (p) => arcadeLit(p),
})

/** The arcade's marquee and its game: a little ship among invaders. */
function arcadeLit(p: Pix): void {
  p.rect(4, 5, 24, 9, hex('#ff4fa3'))
  textC(p, 'PIXEL', 16, 7, hex('#fff6e6'))
  p.rect(5, 18, 22, 18, hex('#0a0a20'))
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 4
      const y = 20 + row * 4
      const c = [hex('#5dff8a'), hex('#4fe3ff'), hex('#ff4fa3')][row]!
      p.rect(x, y, 3, 2, c)
      p.set(x, y + 2, c)
      p.set(x + 2, y + 2, c)
    }
  p.rect(15, 33, 3, 2, hex('#f0cf43'))
  p.set(16, 32, hex('#f0cf43'))
  p.set(16, 29, hex('#ffffff'))
  p.set(9, 31, hex('#ffffff'))
}

add({
  id: 'ping_pong_table',
  name: 'Ping pong table',
  foot: [3, 2],
  size: [96, 72],
  use: 'play',
  ...buy(900, 'fun', 3),
  paint(p) {
    const c = hex('#2f5f8a')
    shadowBox(p, 6, 56, 86, 12, 64)
    inked(
      p,
      (q) => {
        for (const x of [10, 82]) {
          q.rect(x, 52, 4, 16, INK)
          q.rect(x - 3, 66, 10, 2, INK)
        }
        q.rect(24, 52, 3, 12, dim(INK, 0.9))
        q.rect(69, 52, 3, 12, dim(INK, 0.9))
        q.rect(4, 12, 88, 38, c)
        q.hline(4, 91, 12, lit(c, 1.2))
        q.stroke(4, 12, 88, 38, WHITE)
        q.hline(5, 90, 31, WHITE)
        q.rect(4, 50, 88, 3, dim(c, 0.6))
        // the net across the middle
        q.rect(47, 8, 2, 46, hex('#f4f1e8'))
        for (let y = 10; y < 52; y += 2) q.set(46, y, hex('#d6d2c8'))
        q.rect(46, 6, 4, 3, INK)
        q.rect(46, 51, 4, 3, INK)
      },
      edge(c),
    )
    // two paddles and a ball
    for (const [x, y, pc] of [[18, 22, hex('#c8333a')], [72, 36, hex('#2a2a31')]] as const) {
      p.disc(x, y, 3.5, pc)
      p.set(x - 1, y - 1, lit(pc, 1.4))
      p.line(x + 2, y + 2, x + 5, y + 5, OAK)
    }
    p.disc(58, 20, 1.2, hex('#f29a3a'))
  },
})

add({
  id: 'foosball',
  name: 'Foosball table',
  foot: [2, 1],
  size: [64, 50],
  use: 'play',
  ...buy(700, 'fun', 2),
  paint(p) {
    const c = WALNUT
    shadowBox(p, 4, 42, 57, 8, 64)
    inked(
      p,
      (q) => {
        for (const x of [8, 53]) {
          leg(q, x, 32, 15, c, 3)
          q.rect(x - 1, 46, 5, 2, INK)
        }
        // the cabinet and the pitch
        q.rect(5, 10, 54, 24, c)
        q.hline(5, 58, 10, lit(c, 1.2))
        q.rect(8, 12, 48, 18, hex('#3f8a48'))
        for (let x = 8; x < 56; x += 8) q.rect(x, 12, 4, 18, hex('#47944f'))
        q.stroke(8, 12, 48, 18, WHITE)
        q.vline(32, 12, 29, WHITE)
        q.rect(6, 17, 2, 8, INK)
        q.rect(56, 17, 2, 8, INK)
        q.rect(5, 30, 54, 4, dim(c, 0.8))
      },
      edge(c),
    )
    // rods with little players, handles out the sides
    for (let i = 0; i < 6; i++) {
      const x = 12 + i * 8
      const red = i % 2 === 0
      p.vline(x, 6, 34, STEEL)
      p.rect(x - 1, 4, 3, 3, INK)
      p.rect(x - 1, 34, 3, 3, INK)
      const n = [1, 2, 3, 3, 2, 1][i]!
      for (let k = 0; k < n; k++) {
        const y = 14 + Math.round(((k + 1) * 16) / (n + 1)) - 2
        p.rect(x - 1, y, 3, 3, red ? hex('#c8333a') : hex('#3e6fb0'))
        p.set(x - 1, y, lit(red ? hex('#c8333a') : hex('#3e6fb0'), 1.4))
      }
    }
    p.disc(36, 21, 1.2, hex('#f4f1e8'))
  },
})

// ---------------------------------------------------------------- fitness

add({
  id: 'pelotron_bike',
  name: 'Pelotron bike',
  foot: [1, 2],
  size: [32, 74],
  use: 'exercise',
  ...buy(1500, 'fitness', 1),
  paint(p) {
    shadow(p, 16, 66, 12, 4, 66)
    inked(p, (q) => {
      // stabiliser feet
      q.rect(5, 66, 22, 3, INK)
      q.rect(7, 18, 18, 3, INK)
      // the flywheel housing up front, the frame, the saddle at the back
      q.rect(12, 20, 8, 26, hex('#2a2a31'))
      q.rect(13, 21, 6, 24, hex('#3a3a44'))
      q.vline(13, 21, 44, hex('#55555f'))
      q.text('P', 14, 34, hex('#c8333a'))
      q.line(16, 44, 16, 64, hex('#2a2a31'))
      q.rect(15, 44, 3, 20, hex('#2a2a31'))
      q.rect(14, 48, 5, 2, hex('#c8333a'))
      q.rect(11, 54, 10, 7, hex('#1f1f26'))
      q.hline(12, 19, 54, hex('#3a3a44'))
      // pedals
      q.rect(8, 40, 4, 2, STEEL)
      q.rect(20, 36, 4, 2, STEEL)
      // the handlebars and the big screen facing the rider
      q.rect(7, 16, 18, 2, hex('#2a2a31'))
      q.rect(5, 14, 3, 4, hex('#2a2a31'))
      q.rect(24, 14, 3, 4, hex('#2a2a31'))
      q.rect(14, 10, 4, 6, hex('#2a2a31'))
      rr(q, 6, 1, 20, 13, hex('#18181d'), 1)
    })
    bikeScreen(p)
  },
  glow: (p) => bikeScreen(p),
})

/** The bike's screen: an instructor yelling encouragement, and your output. */
function bikeScreen(p: Pix): void {
  p.rect(7, 2, 18, 11, hex('#1a1030'))
  p.rect(7, 9, 18, 4, hex('#3a1a5a'))
  p.disc(13, 5, 1.6, hex('#e8b083'))
  p.rect(12, 7, 3, 3, hex('#ff4fa3'))
  p.text('99', 17, 3, hex('#5dff8a'))
  p.hline(8, 23, 11, hex('#ff4fa3'))
}

add({
  id: 'treadmill',
  name: 'Treadmill',
  foot: [1, 2],
  size: [32, 72],
  use: 'exercise',
  ...buy(2000, 'fitness', 1),
  paint(p) {
    shadowBox(p, 3, 18, 28, 54, 60)
    inked(p, (q) => {
      // the deck and belt, running away from us
      q.rect(4, 18, 24, 50, hex('#3a3a44'))
      q.rect(7, 18, 18, 48, hex('#1f1f26'))
      for (let y = 22; y < 64; y += 6) q.hline(8, 23, y, hex('#2a2a32'))
      q.vline(7, 18, 65, hex('#2c2c34'))
      q.rect(4, 66, 24, 3, hex('#2a2a31'))
      q.hline(4, 27, 66, hex('#55555f'))
      // uprights, rails and the console
      q.rect(4, 10, 3, 12, STEEL)
      q.rect(25, 10, 3, 12, STEEL)
      q.vline(4, 22, 40, STEEL)
      q.vline(27, 22, 40, dim(STEEL, 0.8))
      rr(q, 5, 2, 22, 11, hex('#2a2a31'), 1)
      q.rect(7, 4, 18, 6, hex('#101016'))
      q.rect(5, 12, 22, 2, hex('#3a3a44'))
    })
    p.text('3.1', 9, 4, hex('#ffb03a'))
  },
  glow: (p) => void p.text('3.1', 9, 4, hex('#ffb03a')),
})

add({
  id: 'weight_rack',
  name: 'Dumbbell rack',
  foot: [2, 1],
  size: [64, 46],
  use: 'exercise',
  ...buy(900, 'fitness', 1),
  paint(p) {
    shadowBox(p, 3, 38, 59, 8, 64)
    inked(p, (q) => {
      // a two-tier black frame: sloped trays, the front one lower
      for (const x of [3, 58]) {
        q.rect(x, 10, 3, 32, INK)
        q.vline(x, 10, 41, hex('#4a4a56'))
        q.rect(x - 1, 40, 5, 3, INK)
      }
      for (const [ty, big] of [[12, 0], [26, 1]] as const) {
        q.rect(5, ty + 6, 54, 6, hex('#3a3a44'))
        q.hline(5, 58, ty + 6, hex('#5a5a66'))
        q.rect(5, ty + 11, 54, 2, hex('#1c1c22'))
        // hex dumbbells pointing at us: the far head, the handle, the near head
        for (let i = 0; i < 5; i++) {
          const x = 11 + i * 10
          const r = 2.4 + big + i * 0.35
          q.disc(x, ty + 3, r - 0.6, hex('#1c1c22'))
          q.rect(x - 1, ty + 3, 2, 4, STEEL)
          q.disc(x, ty + 7, r, hex('#2a2a31'))
          q.disc(x - 0.5, ty + 6.5, r - 1.4, hex('#3a3a44'))
          q.set(Math.round(x - r + 1), ty + 6, hex('#6a6a76'))
          q.set(x, ty + 7, hex('#9aa0a8'))
        }
      }
    })
  },
})

const MATS = [hex('#7a5aa0'), hex('#3f8f8a')]
add({
  id: 'yoga_mat',
  name: 'Yoga mat',
  foot: [1, 2],
  size: [32, 64],
  solid: false,
  layer: 'floor',
  variants: 2,
  use: 'exercise',
  ...buy(60, 'fitness', 1),
  paint(p, _f, v) {
    const c = MATS[v % 2]!
    p.rect(8, 5, 18, 56, sh(40))
    p.rect(7, 4, 18, 54, c)
    for (let y = 6; y < 56; y += 3) for (let x = 8 + (y % 2); x < 24; x += 3) p.set(x, y, lit(c, 1.08))
    p.vline(7, 4, 57, lit(c, 1.12))
    p.vline(24, 4, 57, dim(c, 0.82))
    // the end still curling from the roll
    p.rect(7, 56, 18, 5, dim(c, 0.78))
    p.hline(7, 24, 56, lit(c, 1.15))
    p.hline(7, 24, 60, dim(c, 0.6))
    // a block and a towel
    p.rect(19, 8, 4, 7, hex('#c8b8e0'))
    p.hline(19, 22, 8, hex('#e0d6f0'))
  },
})

// ---------------------------------------------------------------- office perks

add({
  id: 'gong',
  name: 'Sales gong',
  foot: [1, 1],
  size: [32, 54],
  use: 'play',
  ...buy(800, 'office', 2),
  paint(p) {
    shadowBox(p, 2, 47, 29, 6, 64)
    const c = hex('#7a2a22')
    inked(
      p,
      (q) => {
        // a lacquered frame
        q.rect(3, 4, 3, 44, c)
        q.rect(26, 4, 3, 44, c)
        q.vline(3, 4, 47, lit(c, 1.25))
        q.rect(1, 3, 30, 4, c)
        q.hline(1, 30, 3, lit(c, 1.3))
        q.rect(0, 2, 2, 3, c)
        q.rect(30, 2, 2, 3, c)
        q.rect(1, 46, 9, 3, dim(c, 0.8))
        q.rect(22, 46, 9, 3, dim(c, 0.8))
        // cords and the brass disc
        q.line(10, 7, 12, 12, hex('#d6c08a'))
        q.line(22, 7, 20, 12, hex('#d6c08a'))
        q.disc(16, 24, 11, dim(BRASS, 0.75))
        q.disc(16, 24, 10, BRASS)
        q.disc(16, 24, 7, lit(BRASS, 1.08))
        q.disc(16, 24, 3, dim(BRASS, 0.85))
        q.ellipse(12, 19, 3, 2, lit(BRASS, 1.4))
        // the mallet leaning on the frame
        q.line(24, 44, 29, 30, WALNUT)
        q.disc(29, 29, 2, hex('#e8dcc0'))
      },
      edge(c),
    )
  },
})

add({
  id: 'nap_pod',
  name: 'Nap pod',
  foot: [1, 2],
  size: [32, 78],
  use: 'sleep',
  ...buy(6000, 'office', 3),
  paint(p) {
    shadow(p, 16, 70, 14, 6, 64)
    const w = hex('#eeece6')
    inked(p, (q) => {
      // a curved white shell on a pedestal, reclined
      q.rect(13, 64, 6, 8, STEEL)
      q.rect(8, 71, 16, 3, dim(STEEL, 0.8))
      rr(q, 3, 18, 26, 48, w, 5)
      q.vline(3, 22, 62, lit(w, 1.06))
      q.vline(28, 22, 62, dim(w, 0.8))
      // the padded cushion, grey
      const cu = hex('#6d7480')
      rr(q, 6, 20, 20, 44, cu, 4)
      for (let y = 30; y < 62; y += 8) q.hline(7, 24, y, dim(cu, 0.8))
      q.vline(7, 22, 60, lit(cu, 1.15))
      // the dome visor over the head end
      q.ellipse(16, 18, 14, 16, dim(w, 0.92))
      q.ellipse(16, 18, 12, 14, w)
      q.ellipse(16, 22, 9, 8, hex('#2a3040'))
      q.ellipse(14, 20, 4, 3, hex('#4a5a7a'))
      q.ellipse(12, 10, 5, 3, hex('#ffffff'))
      q.rect(2, 30, 28, 2, dim(w, 0.75))
    })
  },
})

add({
  id: 'phone_booth_office',
  name: 'Focus booth',
  foot: [1, 1],
  size: [32, 74],
  use: 'call',
  ...buy(4500, 'office', 1),
  paint(p) {
    const c = hex('#4a5060')
    shadowBox(p, 1, 66, 31, 8, 64)
    inked(
      p,
      (q) => {
        // the felt shell: roof and side walls
        q.rect(1, 2, 30, 5, lit(c, 1.1))
        q.hline(1, 30, 2, lit(c, 1.3))
        q.rect(1, 7, 30, 63, c)
        q.noise(1, 7, 30, 63, 0.1, 6)
        // inside: a little shelf desk and a stool, seen through the glass door
        q.rect(4, 9, 24, 58, hex('#c9b89a'))
        q.noise(4, 9, 24, 58, 0.08, 3)
        q.rect(4, 32, 24, 4, OAK)
        q.hline(4, 27, 32, lit(OAK, 1.2))
        q.rect(11, 52, 10, 3, hex('#c8333a'))
        q.rect(15, 55, 2, 10, STEEL)
        q.rect(4, 64, 24, 3, hex('#8a8070'))
        // the glass door with a steel handle and frame
        q.rect(4, 9, 24, 58, withAlpha(hex('#cfe9f2'), 70))
        q.line(7, 40, 20, 12, withAlpha(hex('#ffffff'), 140))
        q.line(9, 60, 24, 30, withAlpha(hex('#ffffff'), 100))
        q.stroke(3, 8, 26, 60, STEEL)
        q.rect(24, 34, 2, 10, lit(STEEL, 1.2))
        q.rect(1, 69, 30, 2, dim(c, 0.6))
      },
      edge(c),
    )
    p.rect(6, 10, 20, 1, hex('#fff1c0'))
  },
  glow: (p) => void p.rect(6, 10, 20, 1, hex('#fff1c0')),
  light: { radius: 1, color: hex('#ffe7b0') },
})

add(hang(4, {
  id: 'monitor_wall',
  name: 'Metrics TV',
  foot: [2, 1],
  size: [64, 40],
  tags: ['wall'],
  use: 'look',
  ...buy(2200, 'office', 1),
  paint(p) {
    wallShadow(p, 2, 2, 60, 35)
    p.rect(2, 2, 60, 35, hex('#18181d'))
    p.hline(2, 61, 2, hex('#3a3a44'))
    dashboard(p)
  },
  glow: (p) => dashboard(p),
}))

/** The metrics TV: MRR in big green numbers and every chart going up and to the right. */
function dashboard(p: Pix): void {
  p.rect(4, 4, 56, 31, hex('#121a2a'))
  p.text('MRR', 6, 6, hex('#8a9ab8'))
  p.text('$1.2M', 6, 13, hex('#5dff8a'), 1)
  p.text('+40%', 6, 20, hex('#5dff8a'))
  screenArt(p, 30, 5, 28, 15, 1, 3)
  for (let i = 0; i < 8; i++) {
    const h = 2 + Math.round(i * 1.4)
    p.rect(31 + i * 3, 33 - h, 2, h, i === 7 ? hex('#f2c46b') : hex('#4f8df0'))
  }
  p.hline(6, 26, 27, hex('#2a3a5a'))
  p.text('DAU', 6, 29, hex('#8a9ab8'))
  p.line(19, 33, 27, 28, hex('#ff8a3d'))
}

add({
  id: 'kegerator',
  name: 'Kegerator',
  foot: [1, 1],
  size: [32, 54],
  ...buy(1200, 'office', 2),
  paint(p) {
    const c = hex('#b8bec6')
    shadowBox(p, 3, 47, 27, 7, 64)
    inked(
      p,
      (q) => {
        // the tap tower with two handles
        q.rect(10, 8, 12, 6, lit(c, 1.1))
        q.hline(10, 21, 8, lit(c, 1.3))
        for (const [x, hc] of [[12, hex('#2f8a4a')], [18, hex('#c8833a')]] as const) {
          q.rect(x, 1, 3, 7, hc)
          q.hline(x, x + 2, 1, lit(hc, 1.3))
          q.rect(x + 1, 14, 1, 3, STEEL)
        }
        // the steel fridge body and drip tray
        cabinet(q, 3, 14, 26, 36, 4, c)
        q.rect(7, 16, 18, 2, hex('#3a3d44'))
        q.gradV(4, 19, 24, 30, lit(c, 1.06), dim(c, 0.9), 3)
        q.rect(24, 24, 2, 12, hex('#e6e9ec'))
        q.vline(25, 24, 35, dim(c, 0.7))
        q.rect(8, 26, 12, 8, hex('#f2efe4'))
        textC(q, 'IPA', 14, 28, hex('#c8833a'))
        q.rect(3, 48, 26, 2, hex('#3a3d44'))
      },
      edge(c),
    )
  },
})

add(hang(3, {
  id: 'plant_wall',
  name: 'Living wall',
  foot: [2, 1],
  size: [64, 58],
  tags: ['wall'],
  ...buy(2000, 'plant', 4),
  paint(p) {
    wallShadow(p, 2, 2, 60, 54)
    p.rect(2, 2, 60, 54, WALNUT)
    p.rect(4, 4, 56, 50, hex('#2a3a26'))
    const r = rng(42)
    const greens = ['#3f7f3a', '#4f8a46', '#5f9a4a', '#2f6a3a', '#7aa65a', '#3a6e50'].map((c) => hex(c))
    for (let i = 0; i < 120; i++) {
      const x = 5 + r.int(0, 54)
      const y = 5 + r.int(0, 48)
      const c = r.pick(greens)
      const s = r.range(1.6, 3.4)
      p.ellipse(x, y, s, s * 0.8, c)
      p.set(x - 1, y - 1, lit(c, 1.25))
      p.set(x + 1, y + 1, dim(c, 0.7))
    }
    // trailing vines over the bottom edge and a few flowers
    for (const x of [10, 23, 41, 52]) {
      for (let y = 50; y < 57 + (x % 3); y++) p.set(x + ((y >> 1) % 2), y, greens[(x + y) % greens.length]!)
    }
    for (let i = 0; i < 7; i++) p.set(7 + r.int(0, 50), 6 + r.int(0, 44), r.pick([hex('#f29ab0'), hex('#f5d76a'), hex('#ffffff')]))
    p.hline(2, 61, 2, lit(WALNUT, 1.25))
  },
}))

add({
  id: 'printer',
  name: 'Printer',
  foot: [1, 1],
  size: [32, 46],
  ...buy(400, 'office', 0),
  paint(p) {
    const c = hex('#d9d6cf')
    shadowBox(p, 2, 39, 29, 7, 64)
    inked(
      p,
      (q) => {
        // a big office multifunction on its cabinet
        q.rect(3, 8, 26, 6, lit(c, 1.08))
        q.hline(3, 28, 8, lit(c, 1.25))
        q.rect(3, 14, 26, 28, c)
        q.vline(3, 14, 41, lit(c, 1.08))
        q.hline(3, 28, 14, dim(c, 0.7))
        // the control panel and its tiny screen
        q.rect(20, 9, 8, 4, hex('#3a3d44'))
        q.rect(21, 10, 5, 2, hex('#9fd8a8'))
        // output tray with a page, paper drawers
        q.rect(5, 16, 18, 4, hex('#3a3d44'))
        q.rect(7, 15, 13, 3, PAPER)
        for (const y of [23, 31]) {
          panel(q, 4, y, 24, 7, c)
          q.rect(13, y + 2, 6, 1, dim(c, 0.6))
        }
        q.rect(3, 39, 26, 3, hex('#3a3d44'))
      },
      edge(c),
    )
    // the eternal paper jam light
    p.set(26, 10, hex('#ff5a4a'))
  },
  glow: (p) => void p.set(26, 10, hex('#ff5a4a')),
})

// ---------------------------------------------------------------- cafes, bars, restaurants

/** A shop counter unit, full tile width so runs join: a top, a panelled front, a kick. */
function shopCounter(q: Pix, h: number, top: Color, front: Color, o: { rail?: boolean; slats?: boolean } = {}): void {
  const ty = h - 34
  q.rect(0, ty, 32, 12, top)
  q.hline(0, 31, ty, lit(top, 1.18))
  q.hline(0, 31, ty + 1, lit(top, 1.06))
  q.rect(0, ty + 12, 32, 2, dim(top, 0.75))
  q.rect(0, ty + 14, 32, h - ty - 17, front)
  q.hline(0, 31, ty + 14, dim(front, 0.6))
  if (o.slats) for (let x = 1; x < 32; x += 3) q.vline(x, ty + 15, h - 4, dim(front, 0.82))
  else {
    panel(q, 2, ty + 16, 28, h - ty - 22, front)
    q.noise(0, ty + 14, 32, h - ty - 17, 0.06, 5)
  }
  q.rect(0, h - 3, 32, 3, dim(front, 0.45))
  if (o.rail) {
    q.hline(0, 31, h - 6, BRASS)
    q.hline(0, 31, h - 5, dim(BRASS, 0.7))
  }
}

/** A till: a tablet on a swivel stand with a card reader. */
function till(p: Pix, x: number, y: number, glowOnly = false): void {
  if (!glowOnly) {
    p.rect(x + 4, y + 7, 2, 4, STEEL)
    p.rect(x + 1, y + 10, 8, 2, hex('#d6d2c8'))
    rr(p, x, y, 11, 8, INK, 1)
    p.rect(x + 12, y + 6, 3, 5, INK)
  }
  p.rect(x + 1, y + 1, 9, 6, hex('#eef2f6'))
  p.rect(x + 2, y + 2, 4, 1, hex('#4f8df0'))
  p.rect(x + 2, y + 4, 6, 1, hex('#c9d0da'))
  p.set(x + 13, y + 7, hex('#5dff8a'))
}

/** A glass pastry case with croissants, muffins and a cake. */
function pastryCase(p: Pix, h: number): void {
  const ty = h - 34
  inked(p, (q) => {
    q.rect(1, ty - 12, 30, 14, withAlpha(hex('#dff0f6'), 140))
    q.rect(1, ty - 1, 30, 1, STEEL)
    q.hline(1, 30, ty - 12, hex('#ffffff'))
    q.rect(2, ty - 6, 28, 1, withAlpha(hex('#ffffff'), 160))
    for (let i = 0; i < 4; i++) {
      q.ellipse(5 + i * 7, ty - 8, 2.6, 1.6, hex('#d8963a'))
      q.set(4 + i * 7, ty - 9, hex('#f0c070'))
    }
    for (let i = 0; i < 3; i++) {
      q.rect(4 + i * 8, ty - 4, 5, 3, hex('#7a4a2c'))
      q.rect(4 + i * 8, ty - 5, 5, 2, i === 1 ? hex('#f29ab0') : hex('#e8d0a8'))
    }
    q.line(3, ty - 2, 12, ty - 11, withAlpha(hex('#ffffff'), 150))
  }, STEEL)
}

add({
  id: 'coffee_counter',
  name: 'Cafe counter',
  foot: [1, 1],
  size: [32, 50],
  variants: 4,
  frames: 4,
  fps: 4,
  paint(p, f, v) {
    const k = v % 4
    shopCounter(p, 50, hex('#e8e4dc'), hex('#8a5a3a'), { slats: true })
    if (k === 1) {
      till(p, 8, 4)
      p.rect(22, 12, 6, 4, hex('#c9a06a'))
      p.text('$', 23, 11, hex('#3f8a48'))
    } else if (k === 2) espresso(p, 3, 0, f)
    else if (k === 3) pastryCase(p, 50)
    else {
      // a stack of cups, lids and a tip jar
      for (let i = 0; i < 3; i++) p.rect(6, 10 - i * 2, 5, 3, i === 2 ? WHITE : hex('#f2efe4'))
      p.rect(6, 6, 5, 1, INK)
      p.rect(20, 7, 6, 8, withAlpha(hex('#dff0f6'), 200))
      p.rect(21, 11, 4, 3, hex('#7fae5a'))
      p.text('TIP', 18, 2, hex('#5a4a3a'))
    }
  },
  glow(p, _f, v) {
    if (v % 4 === 1) till(p, 8, 4, true)
  },
})

add({
  id: 'bar_counter',
  name: 'Bar counter',
  foot: [1, 1],
  size: [32, 52],
  variants: 3,
  paint(p, _f, v) {
    const k = v % 3
    shopCounter(p, 52, hex('#4a2a1e'), hex('#5a3424'), { rail: true })
    if (k === 1) {
      // a tap tower with three handles and a drip tray
      inked(p, (q) => {
        q.rect(4, 8, 24, 4, STEEL)
        q.hline(4, 27, 8, lit(STEEL, 1.3))
        for (const [x, c] of [[7, '#2f8a4a'], [14, '#e8c040'], [21, '#c8333a']] as const) {
          q.rect(x, 1, 3, 7, hex(c))
          q.hline(x, x + 2, 1, lit(hex(c), 1.35))
          q.rect(x + 1, 12, 1, 3, STEEL)
        }
        q.rect(5, 17, 22, 2, hex('#2a2a31'))
      })
    } else if (k === 2) till(p, 8, 6)
    else {
      // a pint and a cocktail on coasters
      p.rect(7, 13, 4, 6, withAlpha(hex('#e8a83a'), 230))
      p.rect(7, 12, 4, 2, hex('#fff6e6'))
      p.vline(7, 13, 18, lit(hex('#e8a83a'), 1.3))
      p.poly([18, 11, 26, 11, 22, 15], withAlpha(hex('#ff7a9a'), 220))
      p.vline(22, 15, 18, withAlpha(hex('#ffffff'), 200))
      p.hline(20, 24, 19, withAlpha(hex('#ffffff'), 200))
      p.set(25, 10, hex('#5fa86a'))
    }
  },
  glow(p, _f, v) {
    if (v % 3 === 2) till(p, 8, 6, true)
  },
})

const BOTTLES = ['#3f8a48', '#c8833a', '#8a2a2a', '#e8e0cc', '#2a4a7a', '#d8b040', '#5a3a2a', '#9ad0c8'].map((c) => hex(c))

add(hang(0, {
  id: 'liquor_shelf',
  name: 'Back bar',
  foot: [2, 1],
  size: [64, 56],
  tags: ['wall'],
  paint(p) {
    wallShadow(p, 2, 2, 60, 52)
    const c = hex('#4a2a1e')
    p.rect(2, 2, 60, 52, c)
    p.hline(2, 61, 2, lit(c, 1.25))
    // a mirrored back, three glass shelves of bottles
    p.rect(4, 4, 56, 48, hex('#3a4450'))
    p.line(8, 50, 30, 6, hex('#4a5664'))
    p.line(30, 50, 52, 6, hex('#4a5664'))
    const r = rng(9)
    for (let row = 0; row < 3; row++) {
      const base = 18 + row * 16
      let x = 6
      while (x < 57) {
        const w = r.int(3, 4)
        const h = r.int(8, 12)
        const bc = r.pick(BOTTLES)
        p.rect(x, base - h + 3, w, h - 3, bc)
        p.rect(x + (w >> 1) - (w > 3 ? 1 : 0), base - h, w > 3 ? 2 : 1, 3, dim(bc, 0.8))
        p.vline(x, base - h + 3, base - 1, lit(bc, 1.3))
        if (h > 9) p.rect(x, base - 6, w, 3, PAPER)
        x += w + r.int(1, 2)
      }
      p.rect(4, base, 56, 2, hex('#c8dce6'))
    }
    barStrip(p)
  },
  glow: (p) => barStrip(p),
}))

/** The warm LED strips under each shelf of the back bar. */
function barStrip(p: Pix): void {
  for (let row = 0; row < 3; row++) p.hline(4, 59, 18 + row * 16 + 2, hex('#ffcf7a'))
}

const MENUS: { title: string; items: string[] }[] = [
  { title: 'COFFEE', items: ['DRIP      $6', 'LATTE     $9', 'POUR OVER $14', 'OAT MILK  +$2'] },
  { title: 'TACOS', items: ['AL PASTOR $5', 'CARNITAS  $5', 'BURRITO  $16', 'CHIPS     $4'] },
  { title: 'BOBA', items: ['MILK TEA  $8', 'TARO      $9', 'MATCHA    $9', '+BOBA     $1'] },
]

add(hang(2, {
  id: 'menu_board',
  name: 'Menu board',
  foot: [2, 1],
  size: [64, 40],
  variants: 3,
  tags: ['wall'],
  paint(p, _f, v) {
    const m = MENUS[v % MENUS.length]!
    wallShadow(p, 1, 1, 62, 38)
    p.rect(1, 1, 62, 38, WALNUT)
    p.hline(1, 62, 1, lit(WALNUT, 1.25))
    p.rect(3, 3, 58, 34, hex('#273029'))
    p.noise(3, 3, 58, 34, 0.08, 4)
    const accent = [hex('#f2c46b'), hex('#ff8a6a'), hex('#e0a8ff')][v % 3]!
    textC(p, m.title, 32, 5, accent)
    p.hline(16, 47, 11, withAlpha(PAPER, 120))
    m.items.forEach((t, i) => p.text(t, 6, 14 + i * 6, hex('#ecebe4')))
  },
}))

add({
  id: 'cafe_table',
  name: 'Cafe table',
  foot: [1, 1],
  size: [32, 40],
  use: 'eat',
  paint(p) {
    shadow(p, 16, 36, 9, 2.5, 66)
    inked(p, (q) => {
      // cast iron base and pedestal
      q.rect(15, 18, 3, 16, INK)
      q.vline(15, 18, 33, hex('#4a4a56'))
      q.ellipse(16, 35, 7, 2, INK)
      // round marble top
      q.ellipse(16, 15, 13, 6, dim(PORCELAIN, 0.75))
      q.ellipse(16, 13.5, 13, 6, PORCELAIN)
      q.line(8, 12, 14, 16, hex('#d6d4ce'))
      q.line(19, 10, 24, 14, hex('#dcdad4'))
    })
    // a cappuccino on a saucer
    p.ellipse(19, 14, 3.5, 1.6, WHITE)
    p.ellipse(19, 13, 2, 1.2, hex('#c89a6a'))
    p.set(19, 13, hex('#f2e6d0'))
    p.set(22, 13, WHITE)
  },
})

add({
  id: 'restaurant_table',
  name: 'Restaurant table',
  foot: [2, 1],
  size: [64, 44],
  use: 'eat',
  paint(p) {
    shadowBox(p, 4, 36, 57, 8, 64)
    const cloth = hex('#f2efe8')
    inked(p, (q) => {
      leg(q, 8, 30, 12, WALNUT)
      leg(q, 54, 30, 12, WALNUT)
      // a white tablecloth hanging over the edge
      q.rect(3, 10, 58, 18, cloth)
      q.hline(3, 60, 10, hex('#ffffff'))
      q.rect(3, 28, 58, 6, dim(cloth, 0.86))
      for (const x of [10, 24, 40, 54]) q.vline(x, 29, 33, dim(cloth, 0.76))
      q.hline(3, 60, 28, lit(cloth, 1.0))
    })
    // two place settings, a candle and a wine bottle
    for (const x of [14, 50]) {
      p.disc(x, 19, 4.5, hex('#d6d4ce'))
      p.disc(x, 19, 3.5, WHITE)
      p.vline(x - 7, 15, 23, STEEL)
      p.vline(x + 7, 15, 23, STEEL)
      p.set(x - 7, 15, lit(STEEL, 1.3))
      p.rect(x + 4, 12, 2, 3, withAlpha(hex('#e8f2f8'), 220))
      p.set(x + 4, 13, hex('#a8343a'))
    }
    p.rect(30, 14, 2, 5, PAPER)
    p.rect(34, 11, 3, 8, hex('#2a4a2a'))
    p.rect(35, 9, 1, 2, hex('#2a4a2a'))
    p.rect(34, 14, 3, 2, PAPER)
    candle(p)
  },
  glow: (p) => candle(p),
})

/** The candle flame on the restaurant table. */
function candle(p: Pix): void {
  p.set(31, 12, hex('#ffd25a'))
  p.set(31, 13, hex('#fff1b0'))
}

add({
  id: 'booth',
  name: 'Diner booth',
  foot: [2, 1],
  size: [64, 50],
  use: 'eat',
  paint(p) {
    const red = hex('#b8343a')
    shadowBox(p, 2, 40, 61, 9, 64)
    inked(p, (q) => {
      // the formica table between two benches
      q.rect(21, 30, 3, 12, STEEL)
      q.rect(40, 30, 3, 12, STEEL)
      q.rect(18, 12, 28, 16, hex('#e8dfc8'))
      for (let i = 0; i < 14; i++) q.set(20 + ((i * 7) % 24), 14 + ((i * 5) % 12), hex('#c9b8a0'))
      q.hline(18, 45, 12, hex('#f6f0e0'))
      q.rect(18, 28, 28, 3, STEEL)
      q.hline(18, 45, 28, lit(STEEL, 1.3))
      // the benches: tall tufted backs seen side-on, seats facing the table
      for (const [x, flip] of [[2, false], [48, true]] as const) {
        const bx = flip ? x + 10 : x
        q.rect(bx, 4, 4, 38, red)
        q.vline(bx, 4, 41, lit(red, 1.25))
        q.hline(bx, bx + 3, 4, lit(red, 1.35))
        q.rect(x + (flip ? 0 : 4), 14, 10, 20, lit(red, 1.06))
        for (let y = 18; y < 33; y += 5) q.hline(x + (flip ? 1 : 5), x + (flip ? 8 : 12), y, dim(red, 0.8))
        q.rect(x, 34, 14, 7, dim(red, 0.75))
        q.hline(x, x + 13, 34, red)
        q.hline(x, x + 13, 40, STEEL)
      }
    })
    // ketchup, mustard, a napkin dispenser, two milkshakes
    p.rect(28, 13, 2, 4, hex('#c8333a'))
    p.rect(31, 13, 2, 4, hex('#e8c040'))
    p.rect(34, 13, 4, 4, STEEL)
    p.rect(35, 13, 2, 1, WHITE)
    for (const x of [22, 41]) {
      p.rect(x, 20, 3, 5, withAlpha(hex('#f8d8e0'), 230))
      p.rect(x, 19, 3, 1, WHITE)
      p.set(x + 2, 17, hex('#c8333a'))
      p.vline(x + 1, 17, 19, hex('#e05a7a'))
    }
  },
})

// ---------------------------------------------------------------- lobbies and circulation

add({
  id: 'reception_desk',
  name: 'Reception desk',
  foot: [3, 1],
  size: [96, 50],
  paint(p) {
    const c = hex('#ebe8e1')
    shadowBox(p, 2, 42, 93, 8, 64)
    inked(
      p,
      (q) => {
        // the raised transaction ledge, the work surface behind it, the logo panel in front
        q.rect(2, 8, 92, 8, hex('#7b4f34'))
        q.hline(2, 93, 8, lit(hex('#7b4f34'), 1.25))
        q.rect(2, 16, 92, 6, lit(c, 1.08))
        q.hline(2, 93, 16, hex('#ffffff'))
        q.rect(2, 22, 92, 22, c)
        q.vline(2, 22, 43, lit(c, 1.06))
        q.hline(2, 93, 43, dim(c, 0.7))
        q.rect(26, 24, 44, 16, hex('#1f2a44'))
        q.hline(26, 69, 24, hex('#2f3a5a'))
        q.rect(4, 41, 88, 2, hex('#8a8680'))
      },
      edge(c),
    )
    // the stealth-mode logo
    p.poly([30, 32, 34, 27, 38, 32, 34, 37], hex('#5dff8a'))
    p.poly([32, 32, 34, 29, 36, 32, 34, 35], hex('#1f2a44'))
    p.text('STEALTH', 40, 30, hex('#f4f1e8'))
    // a monitor, a bell, a visitor tablet and an orchid
    monitor(p, 8, 0, 16, 9, 4, 3)
    p.rect(74, 9, 9, 5, INK)
    p.rect(75, 10, 7, 3, hex('#eef2f6'))
    p.ellipse(60, 12, 3, 2, BRASS)
    p.set(59, 11, lit(BRASS, 1.4))
    p.set(60, 9, BRASS)
    p.rect(87, 10, 4, 4, WHITE)
    p.line(89, 10, 89, 3, hex('#4f8a46'))
    p.disc(87, 4, 1.4, hex('#e8a0d0'))
    p.disc(90, 2, 1.4, hex('#e8a0d0'))
  },
  glow(p) {
    monitor(p, 8, 0, 16, 9, 4, 3, true)
    p.rect(75, 10, 7, 3, hex('#eef2f6'))
  },
})

add({
  id: 'turnstile',
  name: 'Turnstile',
  foot: [1, 1],
  size: [32, 42],
  paint(p) {
    shadowBox(p, 2, 34, 29, 7, 64)
    inked(p, (q) => {
      // a steel pedestal with a glass wing across the lane
      q.rect(3, 12, 10, 26, STEEL)
      q.rect(3, 10, 10, 3, lit(STEEL, 1.3))
      q.vline(3, 12, 37, lit(STEEL, 1.2))
      q.vline(12, 12, 37, dim(STEEL, 0.75))
      q.rect(5, 11, 6, 2, hex('#2a2a31'))
      q.rect(13, 14, 17, 14, withAlpha(hex('#cfe9f2'), 110))
      q.stroke(13, 14, 17, 14, withAlpha(hex('#e6f4fa'), 220))
      q.line(15, 25, 22, 16, withAlpha(hex('#ffffff'), 160))
      q.rect(3, 37, 10, 2, hex('#55595f'))
    })
    p.rect(6, 11, 4, 1, hex('#5dff8a'))
  },
  glow: (p) => void p.rect(6, 11, 4, 1, hex('#5dff8a')),
})

add({
  id: 'elevator',
  name: 'Elevator',
  foot: [2, 1],
  size: [64, 64],
  tags: ['wall'],
  use: 'transit',
  paint(p) {
    // the frame, the floor indicator, brushed steel doors
    p.rect(6, 2, 52, 62, hex('#8a8f96'))
    p.hline(6, 57, 2, lit(hex('#8a8f96'), 1.3))
    p.rect(9, 10, 46, 54, hex('#c4c9d0'))
    p.vline(31, 10, 63, hex('#6a6f76'))
    p.vline(32, 10, 63, hex('#e2e6ea'))
    for (let x = 11; x < 54; x += 3) if (x !== 31 && x !== 32) p.vline(x, 11, 62, hex('#bcc1c8'))
    p.vline(9, 10, 63, hex('#e2e6ea'))
    p.vline(54, 10, 63, hex('#8a8f96'))
    p.rect(22, 3, 20, 6, hex('#1a1a20'))
    // the call buttons
    p.rect(59, 30, 4, 10, hex('#8a8f96'))
    elevatorLit(p)
  },
  glow: (p) => elevatorLit(p),
})

/** The floor number and the call buttons. */
function elevatorLit(p: Pix): void {
  p.text('41', 25, 4, hex('#ffb03a'))
  p.poly([36, 8, 38, 4, 40, 8], hex('#ffb03a'))
  p.set(61, 32, hex('#ffffff'))
  p.set(61, 37, hex('#ffb03a'))
}

add({
  id: 'stairs_up',
  name: 'Stairs up',
  foot: [2, 2],
  size: [64, 72],
  use: 'transit',
  paint(p) {
    const c = hex('#9a7a5a')
    shadowBox(p, 1, 60, 63, 10, 50)
    inked(
      p,
      (q) => {
        // eight steps climbing toward the top: lit treads, shadowed risers, lighter as they rise
        const steps = 8
        for (let i = 0; i < steps; i++) {
          const y = 66 - (i + 1) * 8
          const t = i / steps
          const tread = mix(c, lit(c, 1.25), t)
          q.rect(8, y, 48, 4, tread)
          q.hline(8, 55, y, lit(tread, 1.15))
          q.rect(8, y + 4, 48, 4, dim(tread, 0.72))
          q.hline(8, 55, y + 7, dim(tread, 0.6))
        }
        // walls either side with a handrail
        for (const x of [2, 56]) {
          q.rect(x, 2, 6, 66, hex('#d8d2c6'))
          q.vline(x, 2, 67, lit(hex('#d8d2c6'), 1.1))
          q.vline(x + 5, 2, 67, dim(hex('#d8d2c6'), 0.8))
        }
        q.line(5, 64, 5, 4, WALNUT)
        q.line(59, 64, 59, 4, WALNUT)
        q.rect(8, 2, 48, 2, dim(c, 0.6))
      },
      edge(c),
    )
  },
})

add({
  id: 'stairs_down',
  name: 'Stairs down',
  foot: [2, 2],
  size: [64, 64],
  use: 'transit',
  paint(p) {
    const c = hex('#9a7a5a')
    inked(
      p,
      (q) => {
        // the opening: steps stepping down and away, darker with depth
        q.rect(8, 6, 48, 54, hex('#14121a'))
        for (let i = 0; i < 7; i++) {
          const y = 52 - i * 7
          const t = i / 7
          const tread = mix(c, hex('#1a1622'), t * 0.9)
          q.rect(8, y, 48, 5, tread)
          q.hline(8, 55, y, lit(tread, 1.1))
          q.rect(8, y + 5, 48, 2, dim(tread, 0.55))
        }
        // the floor's cut edge, and railings round three sides
        q.rect(8, 58, 48, 2, lit(c, 1.15))
        for (const x of [4, 57]) {
          q.rect(x, 4, 3, 56, STEEL)
          q.vline(x, 4, 59, lit(STEEL, 1.25))
          for (let y = 10; y < 58; y += 12) q.rect(x - 1, y, 5, 2, dim(STEEL, 0.8))
        }
        q.rect(4, 3, 56, 3, STEEL)
        q.hline(4, 59, 3, lit(STEEL, 1.3))
      },
      hex('#14121a'),
    )
  },
})

// ---------------------------------------------------------------- shops

/** Goods on a store shelf: 0 produce, 1 cans, 2 snacks, 3 drinks; each item `w` wide on a shelf at `base`. */
function goods(q: Pix, k: number, x0: number, x1: number, base: number, seed: number): void {
  const r = rng(seed)
  let x = x0
  if (k === 0) {
    const fruit = [hex('#d8483a'), hex('#f0cf43'), hex('#5fa84a'), hex('#e8873a'), hex('#4a7a3a'), hex('#8a3a6a')]
    while (x < x1 - 2) {
      const c = r.pick(fruit)
      for (let i = 0; i < 3; i++) {
        q.disc(x + 1.5 + i * 3, base - 1.5, 1.7, c)
        q.set(x + 1 + i * 3, base - 2, lit(c, 1.35))
      }
      for (let i = 0; i < 2; i++) q.disc(x + 3 + i * 3, base - 4, 1.7, dim(c, 0.9))
      x += 10
    }
    return
  }
  while (x < x1 - 2) {
    const c = r.pick(BOOK_COLORS.slice(0, 8))
    if (k === 1) {
      q.rect(x, base - 5, 3, 5, STEEL)
      q.rect(x, base - 4, 3, 3, c)
      q.vline(x, base - 5, base - 1, lit(STEEL, 1.2))
      x += 3
    } else if (k === 2) {
      q.rect(x, base - 7, 5, 7, c)
      q.hline(x, x + 4, base - 7, lit(c, 1.35))
      q.rect(x + 1, base - 5, 3, 2, lit(c, 1.6))
      x += 6
    } else {
      q.rect(x, base - 7, 2, 7, withAlpha(c, 230))
      q.set(x, base - 8, dim(c, 0.7))
      q.rect(x, base - 4, 2, 2, PAPER)
      x += 3
    }
  }
}

add({
  id: 'grocery_shelf',
  name: 'Grocery shelf',
  foot: [2, 1],
  size: [64, 62],
  variants: 4,
  use: 'shop',
  paint(p, _f, v) {
    const k = v % 4
    const c = hex('#dcdad4')
    shadowBox(p, 2, 54, 61, 8, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 2, 2, 60, 56, 3, c)
        q.rect(4, 5, 56, 49, hex('#b8b6b0'))
        for (let y = 6; y < 54; y += 3) q.hline(4, 59, y, hex('#aeaca6'))
        for (let i = 0; i < 4; i++) {
          const base = 15 + i * 12
          goods(q, k, 5, 59, base, v * 10 + i)
          q.rect(3, base + 1, 58, 2, hex('#eceae4'))
          q.hline(3, 60, base + 2, dim(c, 0.7))
          // price tags
          for (let x = 8; x < 58; x += 12) q.rect(x, base + 1, 4, 2, hex('#f5d76a'))
        }
        q.rect(3, 53, 58, 4, hex('#2f6b5e'))
      },
      edge(c),
    )
  },
})

add({
  id: 'produce_bin',
  name: 'Produce bins',
  foot: [2, 1],
  size: [64, 46],
  use: 'shop',
  paint(p) {
    const c = OAK
    shadowBox(p, 2, 38, 61, 8, 62)
    inked(
      p,
      (q) => {
        // three tilted crates heaped with fruit
        const fills = [hex('#d8483a'), hex('#4a7a3a'), hex('#f0cf43')]
        for (let i = 0; i < 3; i++) {
          const x = 2 + i * 20
          q.rect(x, 8, 20, 18, dim(c, 0.62))
          const f = fills[i]!
          for (let y = 10; y < 25; y += 3)
            for (let xx = x + 2 + ((y / 3) % 2 ? 1 : 0); xx < x + 18; xx += 3) {
              q.disc(xx + 0.5, y + 0.5, 1.7, f)
              q.set(xx, y, lit(f, 1.35))
            }
          wood(q, x, 26, 20, 12, c, i + 3)
          q.hline(x, x + 19, 26, lit(c, 1.2))
          q.hline(x, x + 19, 31, dim(c, 0.7))
          q.vline(x + 19, 8, 37, dim(c, 0.6))
          q.rect(x + 6, 28, 8, 3, hex('#2a3a2a'))
        }
        q.rect(2, 38, 60, 3, dim(c, 0.6))
        leg(q, 4, 41, 3, c)
        leg(q, 58, 41, 3, c)
      },
      edge(c),
    )
    // chalk price cards
    for (const [x, t] of [[8, '$3'], [28, '$4'], [48, '$1']] as const) p.text(t, x + 1, 28, PAPER)
  },
})

const GARMENTS = [
  ['#2f3a5a', '#4a4f57', '#3a5a4a', '#2f3a5a', '#6b7a90'],
  ['#8a8f99', '#3e6fb0', '#1f2228', '#c8333a', '#4f7d4a'],
]

add({
  id: 'clothing_rack',
  name: 'Clothing rack',
  foot: [2, 1],
  size: [64, 58],
  variants: 3,
  use: 'shop',
  paint(p, _f, v) {
    const k = v % 3
    shadowBox(p, 3, 50, 59, 8, 62)
    inked(p, (q) => {
      if (k === 2) {
        // a tiered shoe display of wool sneakers
        for (let t = 0; t < 3; t++) {
          const y = 14 + t * 12
          q.rect(4, y + 6, 56, 3, BIRCH)
          q.hline(4, 59, y + 6, lit(BIRCH, 1.2))
          q.rect(4, y + 9, 56, 2, dim(BIRCH, 0.7))
          for (let i = 0; i < 5; i++) {
            const c = hex(['#8a8f99', '#2a2a31', '#e8e2d0', '#c4a0a0', '#5a6a7a'][(i + t) % 5]!)
            q.rect(7 + i * 11, y + 2, 8, 4, c)
            q.rect(7 + i * 11, y + 5, 8, 1, WHITE)
            q.noise(7 + i * 11, y + 2, 8, 3, 0.25, i + t)
            q.set(9 + i * 11, y + 2, dim(c, 0.6))
          }
        }
        q.rect(4, 48, 56, 4, BIRCH)
        return
      }
      // a steel rail on two uprights
      q.rect(4, 6, 2, 46, STEEL)
      q.rect(58, 6, 2, 46, STEEL)
      q.rect(2, 50, 6, 2, INK)
      q.rect(56, 50, 6, 2, INK)
      q.rect(4, 6, 56, 2, lit(STEEL, 1.2))
      const cols = GARMENTS[k]!.map((c) => hex(c))
      for (let i = 0; i < 9; i++) {
        const x = 8 + i * 5.6
        const c = cols[i % cols.length]!
        const xi = Math.round(x)
        q.set(xi + 4, 8, STEEL)
        if (k === 0) {
          // fleece vests: no sleeves, a zip
          q.rect(xi, 10, 9, 26, c)
          q.vline(xi + 4, 10, 35, dim(c, 0.6))
          q.rect(xi + 3, 10, 3, 2, lit(c, 1.25))
          q.vline(xi, 11, 35, lit(c, 1.15))
          q.set(xi + 6, 15, lit(c, 1.5))
        } else {
          // hoodies with sleeves hanging down
          q.rect(xi, 10, 9, 30, c)
          q.vline(xi, 11, 39, lit(c, 1.15))
          q.rect(xi + 3, 10, 3, 3, dim(c, 0.65))
          q.rect(xi + 2, 30, 5, 4, dim(c, 0.82))
          q.hline(xi, xi + 8, 39, dim(c, 0.7))
        }
      }
    })
    if (k !== 2) p.rect(51, 40, 7, 5, hex('#f5d76a'))
    if (k !== 2) p.text('$', 53, 40, INK)
  },
})

add({
  id: 'display_table',
  name: 'Pear display table',
  foot: [2, 1],
  size: [64, 44],
  use: 'shop',
  paint(p) {
    const c = hex('#d8bf94')
    shadowBox(p, 2, 36, 61, 8, 62)
    inked(
      p,
      (q) => {
        q.rect(4, 26, 4, 14, c)
        q.rect(56, 26, 4, 14, c)
        q.vline(4, 26, 39, lit(c, 1.15))
        q.rect(2, 8, 60, 18, lit(c, 1.06))
        q.hline(2, 61, 8, lit(c, 1.25))
        for (let y = 11; y < 26; y += 4) q.hline(3, 60, y, dim(c, 0.95))
        q.rect(2, 26, 60, 3, dim(c, 0.8))
      },
      edge(c),
    )
    pearTable(p, false)
  },
  glow: (p) => pearTable(p, true),
})

/** Laptops and phones in a perfect row on the Pear table. */
function pearTable(p: Pix, glowOnly: boolean): void {
  for (const x of [5, 25, 45]) laptop(p, x, 4, 2, glowOnly)
  for (const x of [8, 18, 30, 40, 52]) {
    if (!glowOnly) p.rect(x, 20, 4, 6, hex('#c9ccd2'))
    p.rect(x + 1, 21, 2, 4, hex('#7fb8f0'))
  }
}

add({
  id: 'cash_register',
  name: 'Checkout',
  foot: [1, 1],
  size: [32, 48],
  paint(p) {
    shopCounter(p, 48, hex('#3a3d44'), hex('#dcdad4'))
    // a black belt, the register and a receipt
    p.rect(0, 15, 32, 9, hex('#2a2a31'))
    for (let x = 1; x < 32; x += 4) p.vline(x, 16, 22, hex('#34343c'))
    till(p, 14, 3)
    p.rect(4, 9, 6, 6, hex('#e8e4dc'))
    p.rect(5, 6, 4, 3, PAPER)
    p.set(6, 7, INK)
    p.rect(3, 16, 5, 4, hex('#d8483a'))
    p.rect(9, 17, 4, 3, hex('#f0cf43'))
  },
  glow: (p) => till(p, 14, 3, true),
})

// ---------------------------------------------------------------- conferences

const EXPO: { text: string[]; c: string }[] = [
  { text: ['AI FOR', 'DOGS'], c: '#e2764a' },
  { text: ['WEB3', 'IS BACK'], c: '#7a5aa0' },
  { text: ['B2B', 'SAAS'], c: '#2f6b9a' },
  { text: ['ROBOTS'], c: '#3f7f7a' },
]

add({
  id: 'expo_booth',
  name: 'Expo booth',
  foot: [3, 2],
  size: [96, 90],
  variants: 4,
  use: 'look',
  paint(p, _f, v) {
    const e = EXPO[v % EXPO.length]!
    const c = hex(e.c)
    shadowBox(p, 2, 72, 93, 16, 56)
    inked(
      p,
      (q) => {
        // the back wall banner on a pop-up frame
        q.rect(4, 2, 88, 46, c)
        q.hline(4, 91, 2, lit(c, 1.25))
        q.rect(4, 44, 88, 4, dim(c, 0.7))
        q.rect(4, 2, 2, 46, lit(c, 1.15))
        e.text.forEach((t, i) => textC(q, t, 48, (e.text.length === 1 ? 16 : 8) + i * 13, PAPER, 2))
        // a mascot glyph per booth
        if (v % 4 === 0) {
          q.disc(82, 12, 4, PAPER)
          q.rect(78, 6, 3, 4, PAPER)
          q.rect(84, 6, 3, 4, PAPER)
          q.set(81, 12, INK)
          q.set(83, 12, INK)
        } else if (v % 4 === 3) {
          q.rect(78, 8, 9, 8, STEEL)
          q.set(80, 11, hex('#5dff8a'))
          q.set(84, 11, hex('#5dff8a'))
          q.vline(82, 4, 7, STEEL)
        }
        // a monitor on a pole showing a demo
        q.rect(80, 46, 2, 20, INK)
        q.rect(70, 34, 22, 14, INK)
        // the draped table with swag
        q.rect(10, 50, 60, 6, PAPER)
        q.hline(10, 69, 50, hex('#ffffff'))
        q.rect(10, 56, 60, 18, c)
        q.vline(10, 56, 73, lit(c, 1.12))
        for (const x of [24, 40, 56]) q.vline(x, 57, 73, dim(c, 0.85))
        q.rect(10, 73, 60, 1, dim(c, 0.6))
        // a pull-up banner on the right
        q.rect(76, 50, 14, 24, PAPER)
        q.rect(77, 52, 12, 5, c)
        for (let y = 60; y < 72; y += 3) q.hline(78, 87, y, hex('#c9d0da'))
        q.rect(75, 74, 16, 2, STEEL)
      },
      edge(c),
    )
    screenArt(p, 71, 35, 20, 12, 3, v)
    // stickers, a bowl of candy, tote bags
    for (let i = 0; i < 6; i++) p.rect(14 + i * 4, 52, 3, 2, BOOK_COLORS[i]!)
    p.ellipse(46, 52, 4, 1.6, STEEL)
    for (let i = 0; i < 4; i++) p.set(44 + i * 1.5, 51, BOOK_COLORS[i + 3]!)
    p.rect(56, 50, 7, 5, hex('#e8e0cc'))
    p.line(57, 50, 59, 47, hex('#c8b890'))
    p.line(62, 50, 60, 47, hex('#c8b890'))
  },
  glow: (p, _f, v) => screenArt(p, 71, 35, 20, 12, 3, v),
})

add({
  id: 'podium',
  name: 'Podium',
  foot: [1, 1],
  size: [32, 50],
  use: 'plan',
  paint(p) {
    const c = WALNUT
    shadowBox(p, 4, 43, 25, 7, 64)
    inked(
      p,
      (q) => {
        // a slanted reading top, a panelled front with a logo plate, a gooseneck mic
        q.poly([5, 14, 27, 14, 28, 19, 4, 19], lit(c, 1.12))
        q.hline(5, 26, 14, lit(c, 1.3))
        woodV(q, 6, 19, 20, 26, c, 2, 3)
        q.vline(6, 19, 44, lit(c, 1.1))
        q.vline(25, 19, 44, dim(c, 0.75))
        q.rect(4, 44, 24, 3, dim(c, 0.6))
        q.rect(10, 24, 12, 9, BRASS)
        q.rect(11, 25, 10, 7, dim(BRASS, 0.8))
        q.poly([13, 31, 16, 26, 19, 31], lit(BRASS, 1.3))
        q.line(20, 14, 22, 6, INK)
        q.rect(21, 3, 3, 4, hex('#3a3a44'))
        q.rect(10, 13, 9, 3, PAPER)
      },
      edge(c),
    )
  },
})

add({
  id: 'stage',
  name: 'Stage',
  foot: [3, 2],
  size: [96, 64],
  solid: false,
  layer: 'floor',
  paint(p) {
    const c = hex('#2a2830')
    p.rect(1, 2, 95, 62, sh(50))
    wood(p, 0, 0, 96, 56, c, 31, 0.35)
    for (let y = 7; y < 56; y += 8) p.hline(0, 95, y, dim(c, 0.7))
    p.hline(0, 95, 0, lit(c, 1.4))
    // the front edge with its glow tape, and the lip down to the floor
    p.rect(0, 55, 96, 2, hex('#f0cf43'))
    p.rect(0, 57, 96, 7, dim(c, 0.75))
    p.hline(0, 95, 63, dim(c, 0.5))
    // tape marks for where to stand
    p.rect(46, 30, 4, 1, hex('#ff4fa3'))
    p.rect(47, 29, 1, 3, hex('#ff4fa3'))
    // a floor monitor wedge
    p.poly([12, 46, 26, 46, 28, 54, 10, 54], INK)
    p.rect(13, 48, 12, 4, hex('#3a3a44'))
  },
})

// ---------------------------------------------------------------- transit

add({
  id: 'ticket_machine',
  name: 'Fare machine',
  foot: [1, 1],
  size: [32, 60],
  use: 'transit',
  paint(p) {
    const c = hex('#2f5f8a')
    shadowBox(p, 2, 52, 29, 8, 64)
    inked(
      p,
      (q) => {
        cabinet(q, 3, 4, 26, 52, 3, c)
        q.rect(5, 8, 22, 7, hex('#eef2f6'))
        textC(q, 'FARES', 16, 9, c)
        q.rect(6, 17, 20, 14, hex('#111118'))
        // a card reader, coin slot, keypad and the card dispenser
        q.rect(6, 34, 8, 6, hex('#d6d2c8'))
        q.rect(7, 35, 6, 4, hex('#3a3d44'))
        for (let y = 34; y < 41; y += 2) for (let x = 17; x < 26; x += 3) q.rect(x, y, 2, 1, hex('#d6d2c8'))
        q.rect(8, 44, 16, 3, hex('#111118'))
        q.rect(8, 49, 16, 4, dim(c, 0.6))
        q.vline(3, 7, 55, lit(c, 1.2))
      },
      edge(c),
    )
    fareScreen(p)
  },
  glow: (p) => fareScreen(p),
})

/** The fare machine's screen and the green ring on its card reader. */
function fareScreen(p: Pix): void {
  p.rect(7, 18, 18, 12, hex('#1e5a9a'))
  p.text('TAP', 10, 19, hex('#ffffff'))
  p.rect(9, 25, 14, 3, hex('#f0cf43'))
  p.stroke(7, 35, 6, 4, hex('#5dff8a'))
}

const DEPARTURES = ['SFO        3 MIN', 'ANTIOCH    7 MIN', 'RICHMOND  12 MIN', 'DUBLIN   DELAYED']

add(hang(2, {
  id: 'departure_board',
  name: 'Departure board',
  foot: [3, 1],
  size: [96, 40],
  tags: ['wall'],
  use: 'look',
  paint(p) {
    wallShadow(p, 2, 2, 92, 36)
    p.rect(2, 2, 92, 36, hex('#2a2a31'))
    p.hline(2, 93, 2, hex('#4a4a56'))
    p.rect(4, 4, 88, 32, hex('#0c0c10'))
    departures(p)
  },
  glow: (p) => departures(p),
}))

/** Amber split-flap style rows on the departure board. */
function departures(p: Pix): void {
  p.rect(4, 4, 88, 7, hex('#1e3a6a'))
  p.text('DEPARTURES', 6, 5, hex('#ffffff'))
  p.text('10:42', 70, 5, hex('#ffffff'))
  DEPARTURES.forEach((t, i) => p.text(t, 8, 13 + i * 6, t.includes('DELAYED') ? hex('#ff5a4a') : hex('#ffb03a')))
}

add({
  id: 'luggage_carousel',
  name: 'Baggage carousel',
  foot: [4, 2],
  size: [128, 66],
  frames: 4,
  fps: 4,
  paint(p, f) {
    shadowBox(p, 2, 54, 125, 11, 56)
    const steel = hex('#b8bec6')
    inked(
      p,
      (q) => {
        // the steel housing, the rubber slat belt loop, the island in the middle
        rr(q, 2, 6, 124, 52, steel, 5)
        q.hline(6, 121, 6, lit(steel, 1.25))
        rr(q, 6, 9, 116, 44, hex('#26262d'), 5)
        for (let i = 0; i < 40; i++) {
          const t = (i / 40 + f / 160) % 1
          const [x, y] = loopAt(t)
          q.set(x, y, hex('#3a3a44'))
        }
        rr(q, 20, 20, 88, 22, lit(steel, 1.05), 3)
        q.hline(22, 105, 20, lit(steel, 1.3))
        q.rect(20, 40, 88, 3, dim(steel, 0.75))
        q.rect(2, 56, 124, 3, dim(steel, 0.6))
        q.text('CLAIM 3', 50, 27, hex('#6a6f76'))
      },
      edge(steel),
    )
    // suitcases riding round the loop
    const bags = [hex('#c8333a'), hex('#2f4f6f'), hex('#2a2a31'), hex('#d8b040'), hex('#5f8a5a'), hex('#8a8f99')]
    bags.forEach((c, i) => {
      const [x, y] = loopAt((i / bags.length + f / 24) % 1)
      inked(p, (q) => {
        q.rect(x - 4, y - 3, 9, 6, c)
        q.hline(x - 4, x + 4, y - 3, lit(c, 1.3))
        q.hline(x - 4, x + 4, y + 2, dim(c, 0.7))
        q.rect(x - 1, y - 1, 3, 1, dim(c, 0.6))
      })
    })
  },
})

/** A point at fraction `t` round the carousel's belt (a rounded rectangle loop). */
function loopAt(t: number): [number, number] {
  const x0 = 12
  const x1 = 116
  const y0 = 14
  const y1 = 48
  const w = x1 - x0
  const h = y1 - y0
  const per = 2 * (w + h)
  let d = t * per
  if (d < w) return [Math.round(x0 + d), y0]
  d -= w
  if (d < h) return [x1, Math.round(y0 + d)]
  d -= h
  if (d < w) return [Math.round(x1 - d), y1]
  d -= w
  return [x0, Math.round(y1 - d)]
}

add({
  id: 'airport_seating',
  name: 'Airport seating',
  foot: [3, 1],
  size: [96, 46],
  use: 'sit',
  paint(p) {
    shadowBox(p, 3, 38, 91, 8, 64)
    const seat = hex('#2f3440')
    inked(p, (q) => {
      // a steel beam on two feet carrying four seats with armrests
      q.rect(4, 32, 88, 3, STEEL)
      q.hline(4, 91, 32, lit(STEEL, 1.3))
      for (const x of [14, 80]) {
        q.rect(x, 35, 3, 7, STEEL)
        q.rect(x - 4, 41, 11, 2, dim(STEEL, 0.7))
      }
      for (let i = 0; i < 4; i++) {
        const x = 6 + i * 22
        rr(q, x + 1, 4, 18, 16, seat, 2)
        q.hline(x + 3, x + 16, 4, lit(seat, 1.4))
        for (let y = 8; y < 19; y += 3) q.hline(x + 3, x + 16, y, lit(seat, 1.15))
        q.rect(x, 20, 20, 9, lit(seat, 1.12))
        q.hline(x, x + 19, 20, lit(seat, 1.4))
        q.rect(x, 29, 20, 3, dim(seat, 0.7))
      }
      for (let i = 0; i < 5; i++) {
        const x = 4 + i * 22
        q.rect(x, 16, 3, 16, hex('#8a9098'))
        q.hline(x, x + 2, 16, lit(STEEL, 1.4))
      }
    })
    // a phone charger port, the one everyone fights over
    p.rect(49, 26, 2, 2, hex('#5dff8a'))
  },
})

// ---------------------------------------------------------------- hospital, court and jail

add({
  id: 'hospital_bed',
  name: 'Hospital bed',
  foot: [1, 2],
  size: [32, 74],
  use: 'sleep',
  paint(p) {
    shadowBox(p, 1, 16, 31, 56, 60)
    const f = hex('#c9ced6')
    inked(p, (q) => {
      // head and foot boards, raised back, rails, wheels
      rr(q, 3, 2, 26, 12, hex('#e8ecf0'), 2)
      q.hline(5, 26, 2, hex('#ffffff'))
      q.rect(4, 12, 24, 54, PAPER)
      rr(q, 6, 14, 20, 8, hex('#ffffff'), 3)
      q.hline(8, 23, 21, hex('#d6dde4'))
      const b = hex('#8ab4d8')
      q.rect(4, 30, 24, 34, b)
      q.rect(4, 30, 24, 3, PAPER)
      q.hline(4, 27, 33, dim(b, 0.75))
      q.line(8, 40, 13, 46, dim(b, 0.85))
      q.rect(4, 64, 24, 3, dim(b, 0.78))
      for (const x of [1, 28]) {
        q.rect(x, 22, 3, 20, f)
        q.vline(x, 22, 41, lit(f, 1.2))
        q.hline(x, x + 2, 28, dim(f, 0.7))
        q.hline(x, x + 2, 34, dim(f, 0.7))
      }
      q.rect(3, 66, 26, 4, hex('#e8ecf0'))
      q.hline(3, 28, 66, hex('#ffffff'))
      for (const x of [3, 26]) q.rect(x, 70, 3, 3, INK)
      // the bed's remote on its cord
      q.rect(24, 44, 3, 5, hex('#e8ecf0'))
      q.set(25, 46, hex('#c8333a'))
    })
  },
})

add({
  id: 'jail_cot',
  name: 'Cot',
  foot: [1, 2],
  size: [32, 66],
  use: 'sleep',
  paint(p) {
    shadowBox(p, 1, 8, 31, 56, 60)
    const f = hex('#6a7078')
    inked(p, (q) => {
      // a welded steel frame and a thin striped mattress
      q.rect(2, 4, 28, 56, f)
      q.hline(2, 29, 4, lit(f, 1.3))
      q.rect(4, 6, 24, 52, hex('#9a9a8a'))
      for (let x = 6; x < 28; x += 4) q.vline(x, 6, 57, hex('#8a8a7a'))
      rr(q, 7, 8, 18, 7, hex('#c8c6b8'), 2)
      // a grey wool blanket
      const b = hex('#5a5e66')
      q.rect(4, 26, 24, 32, b)
      q.hline(4, 27, 26, lit(b, 1.2))
      q.hline(4, 27, 30, hex('#3a3e46'))
      q.hline(4, 27, 52, hex('#3a3e46'))
      q.line(9, 36, 16, 42, dim(b, 0.8))
      q.rect(2, 58, 28, 4, dim(f, 0.8))
      q.rect(2, 62, 3, 3, dim(f, 0.6))
      q.rect(27, 62, 3, 3, dim(f, 0.6))
    })
  },
})

add({
  id: 'jail_bars',
  name: 'Cell bars',
  foot: [1, 1],
  size: [32, 66],
  paint(p) {
    const c = hex('#5a6068')
    p.rect(0, 62, 32, 4, sh(60))
    // flat bars top and bottom, round bars between, full width so runs join
    p.rect(0, 2, 32, 4, c)
    p.hline(0, 31, 2, lit(c, 1.4))
    p.hline(0, 31, 5, dim(c, 0.6))
    p.rect(0, 30, 32, 3, c)
    p.hline(0, 31, 30, lit(c, 1.4))
    p.rect(0, 60, 32, 4, c)
    p.hline(0, 31, 60, lit(c, 1.4))
    p.hline(0, 31, 63, dim(c, 0.5))
    for (let x = 2; x < 32; x += 5) {
      p.vline(x, 6, 59, dim(c, 0.7))
      p.vline(x + 1, 6, 59, lit(c, 1.3))
      p.vline(x + 2, 6, 59, c)
      p.set(x + 1, 33, dim(c, 0.6))
    }
  },
})

/** A courtroom seal: the scales of justice on a disc. */
function seal(p: Pix, cx: number, cy: number): void {
  p.disc(cx, cy, 7, BRASS)
  p.disc(cx, cy, 6, dim(BRASS, 0.7))
  p.vline(cx, cy - 4, cy + 4, lit(BRASS, 1.3))
  p.hline(cx - 4, cx + 4, cy - 3, lit(BRASS, 1.3))
  p.hline(cx - 5, cx - 3, cy + 1, lit(BRASS, 1.3))
  p.hline(cx + 3, cx + 5, cy + 1, lit(BRASS, 1.3))
  p.line(cx - 4, cy - 3, cx - 5, cy + 1, lit(BRASS, 1.2))
  p.line(cx + 4, cy - 3, cx + 5, cy + 1, lit(BRASS, 1.2))
  p.hline(cx - 2, cx + 2, cy + 4, lit(BRASS, 1.3))
}

add({
  id: 'judge_bench',
  name: "Judge's bench",
  foot: [3, 2],
  size: [96, 74],
  paint(p) {
    const c = hex('#6e4430')
    shadowBox(p, 2, 64, 93, 10, 64)
    inked(
      p,
      (q) => {
        // the high-backed leather chair behind
        rr(q, 36, 2, 24, 26, hex('#2a1a1a'), 4)
        q.hline(39, 56, 2, hex('#4a2a2a'))
        for (let x = 40; x < 57; x += 4) for (let y = 7; y < 24; y += 5) q.set(x, y, hex('#1a1010'))
        // the raised bench top and its panelled front
        wood(q, 2, 24, 92, 10, lit(c, 1.1), 17)
        q.hline(2, 93, 24, lit(c, 1.3))
        q.rect(0, 34, 96, 3, lit(c, 1.05))
        q.hline(0, 95, 36, dim(c, 0.65))
        woodV(q, 2, 37, 92, 30, c, 9, 3)
        for (const x of [4, 66]) {
          panel(q, x, 40, 26, 22, c)
          panel(q, x + 3, 43, 20, 16, c)
        }
        q.rect(32, 38, 32, 26, dim(c, 0.88))
        q.vline(32, 38, 63, lit(c, 1.1))
        q.vline(63, 38, 63, dim(c, 0.7))
        q.rect(2, 66, 92, 4, dim(c, 0.6))
      },
      edge(c),
    )
    seal(p, 48, 50)
    // the gavel, its block, a nameplate and a stack of filings
    p.ellipse(68, 29, 3, 1.4, WALNUT)
    p.rect(64, 26, 6, 3, hex('#5a3424'))
    p.line(69, 27, 74, 30, hex('#5a3424'))
    p.rect(40, 30, 16, 4, BRASS)
    p.hline(42, 53, 31, dim(BRASS, 0.6))
    p.rect(14, 26, 12, 6, PAPER)
    p.hline(14, 25, 28, hex('#cfcabd'))
  },
})

add({
  id: 'witness_stand',
  name: 'Witness stand',
  foot: [1, 1],
  size: [32, 52],
  paint(p) {
    const c = hex('#6e4430')
    shadowBox(p, 2, 45, 29, 7, 64)
    inked(
      p,
      (q) => {
        // the chair back peeking out, a rail, a panelled box and a microphone
        rr(q, 9, 6, 14, 14, hex('#2a1a1a'), 3)
        q.hline(11, 20, 6, hex('#4a2a2a'))
        q.rect(2, 18, 28, 4, lit(c, 1.12))
        q.hline(2, 29, 18, lit(c, 1.3))
        woodV(q, 2, 22, 28, 26, c, 4, 3)
        panel(q, 5, 25, 22, 19, c)
        q.rect(2, 47, 28, 2, dim(c, 0.6))
        q.line(22, 18, 24, 10, INK)
        q.rect(23, 7, 3, 4, hex('#3a3a44'))
      },
      edge(c),
    )
  },
})

add({
  id: 'court_bench',
  name: 'Gallery bench',
  foot: [3, 1],
  size: [96, 46],
  use: 'sit',
  paint(p) {
    const c = hex('#7b4f34')
    shadowBox(p, 2, 38, 93, 8, 64)
    inked(
      p,
      (q) => {
        // a pew: a tall back with a capping rail, a seat, end panels
        woodV(q, 4, 6, 88, 18, c, 5, 3)
        q.rect(3, 3, 90, 4, lit(c, 1.15))
        q.hline(3, 92, 3, lit(c, 1.35))
        q.hline(4, 91, 22, dim(c, 0.7))
        wood(q, 4, 24, 88, 7, lit(c, 1.1), 7)
        q.hline(4, 91, 24, lit(c, 1.3))
        q.rect(4, 31, 88, 3, dim(c, 0.75))
        for (const x of [1, 91]) {
          woodV(q, x, 2, 4, 40, c, x, 2)
          q.vline(x, 2, 41, lit(c, 1.2))
          q.rect(x, 1, 4, 2, lit(c, 1.3))
        }
        q.rect(5, 34, 86, 6, dim(c, 0.5))
      },
      edge(c),
    )
  },
})

add({
  id: 'flag_indoor',
  name: 'Flag',
  foot: [1, 1],
  size: [32, 66],
  paint(p) {
    shadow(p, 16, 62, 7, 2, 66)
    inked(p, (q) => {
      // the stand, a polished pole with a ball finial
      q.ellipse(16, 62, 6, 2, BRASS)
      q.rect(14, 58, 5, 3, dim(BRASS, 0.8))
      q.rect(15, 4, 2, 56, WALNUT)
      q.vline(15, 4, 59, lit(WALNUT, 1.3))
      q.disc(16, 3, 2, BRASS)
      // a state-style flag hanging in folds: white field, a red bar, a brown bear, a star
      const w = hex('#f2efe6')
      q.poly([17, 6, 30, 7, 29, 36, 17, 34], w)
      for (const x of [20, 24, 28]) q.vline(x, 8, 34, dim(w, 0.86))
      q.poly([17, 31, 29, 33, 29, 36, 17, 34], hex('#c0362c'))
      q.rect(20, 20, 7, 4, hex('#7a4a2c'))
      q.rect(26, 19, 2, 2, hex('#7a4a2c'))
      q.rect(20, 24, 1, 2, hex('#7a4a2c'))
      q.rect(25, 24, 1, 2, hex('#7a4a2c'))
      q.set(19, 11, hex('#c0362c'))
      q.hline(18, 21, 28, hex('#4f8a46'))
    })
  },
})

// ---------------------------------------------------------------- gym extras

add({
  id: 'locker',
  name: 'Lockers',
  foot: [1, 1],
  size: [32, 64],
  paint(p) {
    const c = hex('#5a7a9a')
    p.rect(0, 58, 32, 6, sh(60))
    // two narrow doors, full tile width so runs of lockers join
    p.rect(0, 2, 32, 4, lit(c, 1.12))
    p.hline(0, 31, 2, lit(c, 1.3))
    p.rect(0, 6, 32, 54, c)
    p.hline(0, 31, 6, dim(c, 0.6))
    for (const x of [0, 16]) {
      p.vline(x, 7, 58, dim(c, 0.55))
      p.vline(x + 1, 7, 58, lit(c, 1.15))
      for (const y of [9, 12, 15, 50, 53]) p.hline(x + 4, x + 11, y, dim(c, 0.55))
      p.rect(x + 6, 20, 4, 3, PAPER)
      p.text(String(x === 0 ? 1 : 2), x + 7, 19, INK)
      p.rect(x + 12, 30, 2, 7, hex('#c9ced6'))
      p.set(x + 12, 30, hex('#ffffff'))
    }
    p.rect(0, 59, 32, 3, dim(c, 0.45))
  },
})

add({
  id: 'cold_plunge',
  name: 'Cold plunge',
  foot: [2, 1],
  size: [64, 42],
  use: 'swim',
  paint(p) {
    const c = hex('#a8784c')
    shadowBox(p, 2, 34, 61, 8, 62)
    inked(
      p,
      (q) => {
        // a cedar-clad tub of ice water
        rr(q, 2, 4, 60, 30, lit(c, 1.06), 3)
        q.hline(4, 59, 4, lit(c, 1.3))
        rr(q, 6, 7, 52, 21, STEEL, 3)
        rr(q, 7, 8, 50, 19, hex('#8fd0e6'), 3)
        q.hline(9, 54, 8, hex('#c8eef8'))
        for (const [x, y] of [[12, 12], [20, 18], [30, 11], [38, 20], [46, 13], [51, 21], [25, 23]] as const) {
          q.rect(x, y, 4, 3, hex('#f2fbff'))
          q.hline(x, x + 3, y + 2, hex('#b8e2f0'))
          q.set(x, y, hex('#ffffff'))
        }
        woodV(q, 2, 30, 60, 8, c, 3, 4)
        q.hline(2, 61, 30, lit(c, 1.15))
        q.hline(2, 61, 37, dim(c, 0.6))
        // the chiller's readout
        q.rect(48, 31, 11, 6, INK)
      },
      edge(c),
    )
    p.text('39', 49, 32, hex('#5fd0ff'))
  },
  glow: (p) => void p.text('39', 49, 32, hex('#5fd0ff')),
})

add({
  id: 'climbing_wall',
  name: 'Climbing wall',
  foot: [2, 1],
  size: [64, 64],
  tags: ['wall'],
  use: 'exercise',
  paint(p) {
    const ply = hex('#c8bba0')
    wallShadow(p, 1, 1, 62, 62)
    p.rect(1, 1, 62, 62, ply)
    p.hline(1, 62, 1, lit(ply, 1.2))
    p.vline(32, 1, 62, dim(ply, 0.85))
    p.hline(1, 62, 32, dim(ply, 0.85))
    for (let y = 5; y < 62; y += 6) for (let x = 4 + ((y / 6) % 2 ? 3 : 0); x < 62; x += 6) p.set(x, y, dim(ply, 0.7))
    const r = rng(23)
    const cols = ['#e2443a', '#f0cf43', '#3e9a5a', '#3e6fb0', '#e07bd0', '#f29a3a', '#7a4fb0'].map((c) => hex(c))
    // holds: jugs, slopers and crimps, set in loose diagonal routes
    for (let i = 0; i < 46; i++) {
      const route = i % 4
      const t = (i >> 2) / 11
      const x = Math.round(6 + route * 15 + Math.sin(t * 6 + route) * 5 + r.int(-2, 2))
      const y = Math.round(58 - t * 52 + r.int(-2, 2))
      const c = cols[(route * 2 + (i % 3 === 0 ? 1 : 0)) % cols.length]!
      const s = r.int(2, 3)
      if (r.chance(0.3)) {
        p.rect(x - s, y, s * 2 + 1, 2, c)
        p.hline(x - s, x + s, y, lit(c, 1.35))
      } else {
        p.ellipse(x, y, s + 0.3, s * 0.8 + 0.2, c)
        p.set(x - 1, y - 1, lit(c, 1.4))
        p.set(x + 1, y + 1, dim(c, 0.6))
      }
      p.set(x, y, dim(c, 0.55))
    }
    // a route's start tape
    p.rect(10, 52, 4, 1, hex('#ffffff'))
    p.rect(40, 50, 4, 1, hex('#ffffff'))
  },
})

add({
  id: 'massage_chair',
  name: 'Massage chair',
  foot: [1, 1],
  size: [32, 50],
  use: 'sit',
  ...buy(3000, 'seating', 4),
  paint(p) {
    const c = hex('#4a3a34')
    shadow(p, 16, 45, 14, 3.5, 66)
    inked(p, (q) => {
      // a bulky reclined back with its roller hump and headrest
      rr(q, 6, 2, 20, 24, c, 5)
      rr(q, 8, 3, 16, 7, lit(c, 1.2), 3)
      for (let y = 12; y < 24; y += 3) q.hline(10, 21, y, dim(c, 0.78))
      q.vline(16, 11, 24, lit(c, 1.15))
      // wide arms with the remote on the right
      for (const x of [1, 25]) {
        rr(q, x, 14, 6, 26, x === 1 ? lit(c, 1.05) : dim(c, 0.85), 2)
        q.hline(x + 1, x + 4, 14, lit(c, 1.3))
      }
      q.rect(26, 19, 4, 6, hex('#d6d2c8'))
      q.set(27, 21, hex('#5fb0ff'))
      // the seat and the leg cradle
      q.rect(7, 26, 18, 8, lit(c, 1.1))
      q.hline(7, 24, 26, lit(c, 1.3))
      rr(q, 8, 33, 16, 12, dim(c, 0.86), 2)
      q.vline(16, 34, 44, dim(c, 0.6))
      q.hline(9, 22, 33, c)
    })
  },
})

// ---------------------------------------------------------------- library, music, hobbies

/** A green banker's lamp; lit, the glow pass paints only the bulb's spill under the shade. */
function bankersLamp(p: Pix, x: number, y: number, glowOnly: boolean): void {
  if (!glowOnly) {
    p.rect(x + 3, y + 4, 1, 4, BRASS)
    p.rect(x + 1, y + 8, 5, 1, BRASS)
    p.rect(x, y, 8, 3, hex('#2f7a4a'))
    p.hline(x, x + 7, y, hex('#5fb07a'))
  }
  p.hline(x + 1, x + 6, y + 3, hex('#ffe7a8'))
}

add({
  id: 'study_table',
  name: 'Library table',
  foot: [2, 1],
  size: [64, 46],
  use: 'read',
  paint(p) {
    table(p, 2, 12, 60, 16, 44, OAK, { seed: 21 })
    bankersLamp(p, 14, 5, false)
    bankersLamp(p, 42, 5, false)
    // open books and a stack
    for (const x of [10, 38]) {
      p.rect(x, 18, 12, 7, PAPER)
      p.vline(x + 6, 18, 24, hex('#cfcabd'))
      for (let y = 20; y < 24; y += 2) {
        p.hline(x + 1, x + 4, y, hex('#a8a498'))
        p.hline(x + 8, x + 11, y, hex('#a8a498'))
      }
    }
    books(p, 26, 22, [hex('#7a4f8a'), hex('#2f4f6f')])
  },
  glow(p) {
    bankersLamp(p, 14, 5, true)
    bankersLamp(p, 42, 5, true)
  },
})

add({
  id: 'piano',
  name: 'Upright piano',
  foot: [2, 1],
  size: [64, 60],
  use: 'play',
  ...buy(5000, 'fun', 4),
  paint(p) {
    const c = hex('#1f1c22')
    shadowBox(p, 2, 52, 61, 8, 66)
    inked(
      p,
      (q) => {
        // the lid, the case front and its music desk
        q.rect(2, 2, 60, 5, hex('#3a3540'))
        q.hline(2, 61, 2, hex('#5a5462'))
        q.rect(2, 7, 60, 25, c)
        q.vline(2, 7, 31, hex('#3a3540'))
        q.rect(8, 10, 48, 12, hex('#26222a'))
        q.line(10, 21, 24, 10, hex('#3a3540'))
        // sheet music on the desk
        q.rect(24, 12, 16, 10, PAPER)
        for (let y = 14; y < 21; y += 2) q.hline(25, 38, y, hex('#a8a498'))
        q.set(28, 13, INK)
        q.set(33, 15, INK)
        q.set(36, 17, INK)
        // the keyboard
        q.rect(4, 32, 56, 6, hex('#f2efe6'))
        for (let x = 4; x < 60; x += 3) q.vline(x, 32, 37, hex('#c9c6bd'))
        for (let x = 6; x < 58; x += 3) if (x % 21 !== 15) q.rect(x, 32, 2, 3, INK)
        q.rect(2, 38, 60, 3, c)
        q.hline(2, 61, 38, hex('#3a3540'))
        // posts, the lower panel and the pedals
        q.rect(2, 30, 3, 24, c)
        q.rect(59, 30, 3, 24, c)
        q.rect(5, 41, 54, 13, hex('#26222a'))
        q.rect(26, 52, 3, 2, BRASS)
        q.rect(31, 52, 3, 2, BRASS)
        q.rect(36, 52, 3, 2, BRASS)
        q.rect(1, 54, 62, 2, c)
        // a brass candleholder each side, as old uprights have
        q.rect(10, 26, 3, 2, BRASS)
        q.rect(51, 26, 3, 2, BRASS)
      },
      hex('#0e0c12'),
    )
  },
})

/** The aquarium's lit water, plants and fish for one frame (also its glow). */
function tank(p: Pix, f: number): void {
  p.gradV(5, 9, 54, 23, hex('#7ac8e0'), hex('#2f7aa8'), 4)
  // gravel, a rock, plants that sway
  p.rect(5, 29, 54, 3, hex('#d8c49a'))
  for (let x = 6; x < 58; x += 3) p.set(x, 30, hex('#b8a47a'))
  p.ellipse(44, 28, 5, 3, hex('#7a7f88'))
  for (const [x, h] of [[10, 14], [14, 10], [52, 12]] as const) {
    for (let y = 0; y < h; y++) p.set(x + Math.round(Math.sin((y + f * 2) * 0.6)), 28 - y, hex('#3f9a4a'))
    for (let y = 0; y < h; y += 3) p.set(x + 1, 27 - y, hex('#5fb85a'))
  }
  // fish, swimming
  const fish: [number, number, number, string][] = [
    [20, 14, 1, '#f29a3a'],
    [40, 19, -1, '#f0cf43'],
    [30, 24, 1, '#e2443a'],
    [48, 12, -1, '#5fd0ff'],
  ]
  for (const [x0, y, dir, c] of fish) {
    const x = 5 + ((((x0 + dir * f * 3) % 50) + 50) % 50)
    p.rect(x, y, 3, 2, hex(c))
    p.set(x - dir, y, hex(c))
    p.set(x - dir, y + 1, hex(c))
    p.set(dir > 0 ? x + 2 : x, y, INK)
  }
  // bubbles
  for (let i = 0; i < 3; i++) p.set(47 + (i % 2), 26 - ((f * 3 + i * 6) % 16), hex('#e6f8ff'))
}

add({
  id: 'aquarium',
  name: 'Aquarium',
  foot: [2, 1],
  size: [64, 58],
  frames: 4,
  fps: 3,
  use: 'look',
  ...buy(1500, 'decor', 4),
  paint(p, f) {
    shadowBox(p, 2, 50, 61, 8, 64)
    inked(p, (q) => {
      // the hood, the tank's frame, the black stand
      q.rect(3, 4, 58, 5, INK)
      q.hline(3, 60, 4, hex('#3a3a44'))
      q.rect(3, 9, 58, 25, hex('#2a2a31'))
      q.rect(3, 34, 58, 3, INK)
      q.rect(4, 37, 56, 16, hex('#2a2a31'))
      q.hline(4, 59, 37, hex('#3a3a44'))
      panel(q, 6, 39, 25, 12, hex('#2a2a31'))
      panel(q, 33, 39, 25, 12, hex('#2a2a31'))
    })
    tank(p, f)
    p.line(7, 30, 20, 10, withAlpha(hex('#ffffff'), 60))
    p.hline(5, 58, 8, hex('#e6f8ff'))
  },
  glow(p, f) {
    tank(p, f)
    p.hline(5, 58, 8, hex('#e6f8ff'))
  },
  light: { radius: 2, color: hex('#7ac8e0') },
})

add({
  id: 'record_player',
  name: 'Record player',
  foot: [1, 1],
  size: [32, 44],
  frames: 2,
  fps: 3,
  use: 'play',
  ...buy(400, 'fun', 2),
  paint(p, f) {
    const c = WALNUT
    shadowBox(p, 2, 37, 29, 7, 64)
    inked(
      p,
      (q) => {
        // a low cabinet full of records
        wood(q, 2, 16, 28, 4, lit(c, 1.1), 4)
        q.rect(2, 20, 28, 18, c)
        q.hline(2, 29, 20, lit(c, 1.04))
        q.rect(4, 22, 24, 13, dim(c, 0.45))
        for (let x = 5; x < 27; x += 2) q.rect(x, 23, 1, 12, BOOK_COLORS[(x * 3) % BOOK_COLORS.length]!)
        leg(q, 3, 38, 3, c)
        leg(q, 27, 38, 3, c)
        // the turntable: plinth, platter, record, tonearm
        q.rect(4, 4, 24, 14, hex('#d8c4a0'))
        q.hline(4, 27, 4, hex('#ead8b8'))
        q.rect(4, 16, 24, 2, hex('#a8946c'))
        q.ellipse(14, 10, 8, 5, hex('#18181c'))
        q.ellipse(14, 10, 5.5, 3.4, hex('#26262c'))
        q.ellipse(14, 10, 2, 1.4, hex('#c8333a'))
        q.set(14, 10, PAPER)
        // the shine on the vinyl turns
        if (f % 2 === 0) q.line(9, 8, 11, 7, hex('#4a4a56'))
        else q.line(17, 13, 19, 12, hex('#4a4a56'))
        q.line(25, 6, 22, 11, STEEL)
        q.rect(24, 5, 3, 2, lit(STEEL, 1.2))
        q.rect(21, 11, 2, 2, INK)
      },
      edge(c),
    )
  },
})

add({
  id: 'guitar_stand',
  name: 'Guitar',
  foot: [1, 1],
  size: [32, 58],
  use: 'play',
  ...buy(600, 'fun', 2),
  paint(p) {
    shadow(p, 15, 53, 10, 3, 66)
    inked(p, (q) => {
      // the A-frame stand
      q.line(9, 54, 15, 32, INK)
      q.line(21, 54, 15, 32, INK)
      q.hline(8, 22, 44, INK)
      // a sunburst body: dark rim to amber centre
      q.ellipse(15, 46, 8, 6, hex('#3a1a10'))
      q.ellipse(15, 38, 6.5, 5, hex('#3a1a10'))
      q.ellipse(15, 46, 6.5, 4.5, hex('#a8481e'))
      q.ellipse(15, 38, 5, 3.8, hex('#a8481e'))
      q.ellipse(15, 44, 4, 3, hex('#e8a03a'))
      q.ellipse(14, 39, 2.5, 2, hex('#e8a03a'))
      q.rect(14, 41, 3, 2, PAPER)
      q.rect(13, 47, 5, 1, INK)
      // neck, frets, headstock with tuners
      q.rect(14, 8, 3, 32, hex('#5a3a24'))
      for (let y = 10; y < 34; y += 3) q.hline(14, 16, y, hex('#c9ced6'))
      q.rect(13, 2, 5, 7, hex('#2a1a14'))
      for (const y of [3, 5, 7]) {
        q.set(12, y, STEEL)
        q.set(18, y, STEEL)
      }
    })
    // a little practice amp
    inked(p, (q) => {
      q.rect(22, 42, 9, 12, hex('#2a2a31'))
      q.rect(23, 45, 7, 7, hex('#4a4038'))
      for (let y = 46; y < 52; y += 2) q.hline(23, 29, y, hex('#3a322c'))
      q.hline(22, 30, 42, hex('#4a4a56'))
      q.set(29, 43, hex('#e2443a'))
    })
  },
})

add({
  id: 'globe',
  name: 'Globe',
  foot: [1, 1],
  size: [32, 46],
  ...buy(200, 'decor', 1),
  paint(p) {
    shadow(p, 16, 42, 9, 2.5, 66)
    inked(p, (q) => {
      // a tripod of turned wood
      q.line(16, 30, 8, 43, WALNUT)
      q.line(16, 30, 24, 43, WALNUT)
      q.line(16, 30, 16, 41, dim(WALNUT, 0.8))
      q.rect(14, 28, 5, 4, WALNUT)
      // the sphere: ocean, continents, a highlight, the brass meridian
      q.disc(16, 16, 11, hex('#3e7ab0'))
      q.ellipse(12, 12, 4, 3, hex('#7aa65a'))
      q.ellipse(10, 17, 3, 5, hex('#7aa65a'))
      q.ellipse(20, 11, 3, 2, hex('#c8a86a'))
      q.ellipse(21, 19, 3, 4, hex('#7aa65a'))
      q.ellipse(12, 10, 3, 2, withAlpha(hex('#ffffff'), 110))
      q.ellipse(19, 21, 6, 4, withAlpha(rgb(20, 20, 60), 60))
      for (let a = 0; a < 40; a++) {
        const t = (a / 40) * Math.PI * 2
        q.set(Math.round(16 + Math.cos(t) * 12.5), Math.round(16 + Math.sin(t) * 12.5), a < 20 ? BRASS : lit(BRASS, 1.25))
      }
    })
  },
})

add({
  id: 'trophy_case',
  name: 'Trophy case',
  foot: [2, 1],
  size: [64, 66],
  ...buy(900, 'decor', 2),
  paint(p) {
    const c = WALNUT
    shadowBox(p, 2, 58, 61, 8, 62)
    inked(
      p,
      (q) => {
        cabinet(q, 2, 2, 60, 60, 4, c)
        q.rect(5, 7, 54, 42, hex('#3a3440'))
        // three glass shelves of glory
        for (let s = 0; s < 3; s++) {
          const base = 19 + s * 14
          q.rect(5, base, 54, 1, hex('#c8dce6'))
          if (s === 0) {
            trophy(q, 10, base, 1)
            trophy(q, 24, base, 0)
            trophy(q, 38, base, 1)
            trophy(q, 50, base, 0)
          } else if (s === 1) {
            // a plaque and a medal on its ribbon
            q.rect(9, base - 10, 18, 10, dim(c, 0.8))
            q.rect(11, base - 8, 14, 6, BRASS)
            q.text('1ST', 12, base - 8, dim(BRASS, 0.5))
            q.line(36, base - 11, 38, base - 6, hex('#3e6fb0'))
            q.line(40, base - 11, 38, base - 6, hex('#c8333a'))
            q.disc(38, base - 4, 2.4, BRASS)
            trophy(q, 50, base, 1)
          } else {
            // a crystal award and a framed term sheet
            q.poly([12, base, 16, base - 11, 20, base], withAlpha(hex('#d8f0ff'), 220))
            q.line(15, base - 8, 17, base - 3, hex('#ffffff'))
            q.rect(28, base - 11, 12, 11, PAPER)
            for (let y = base - 9; y < base - 2; y += 2) q.hline(30, 37, y, hex('#a8a498'))
            q.stroke(28, base - 11, 12, 11, INK)
            trophy(q, 50, base, 0)
          }
        }
        q.rect(5, 7, 54, 42, withAlpha(hex('#cfe9f2'), 40))
        q.line(8, 40, 26, 9, withAlpha(hex('#ffffff'), 90))
        panel(q, 4, 51, 56, 9, c)
        q.rect(30, 54, 4, 1, BRASS)
      },
      edge(c),
    )
  },
})

/** A small gold cup trophy standing on `base`; style 1 has handles. */
function trophy(q: Pix, x: number, base: number, style: number): void {
  q.rect(x - 1, base - 2, 7, 2, hex('#2a2a31'))
  q.rect(x + 2, base - 5, 1, 3, BRASS)
  q.poly([x, base - 11, x + 5, base - 11, x + 4, base - 6, x + 1, base - 6], BRASS)
  q.vline(x + 1, base - 10, base - 7, lit(BRASS, 1.4))
  if (style) {
    q.set(x - 1, base - 10, BRASS)
    q.set(x - 1, base - 9, BRASS)
    q.set(x + 6, base - 10, BRASS)
    q.set(x + 6, base - 9, BRASS)
  }
}

add({
  id: 'cat_tree',
  name: 'Cat tree',
  foot: [1, 1],
  size: [32, 66],
  ...buy(120, 'fun', 2),
  paint(p) {
    const carpet = hex('#c8b8a0')
    const sisal = hex('#d8c08a')
    shadowBox(p, 2, 59, 29, 7, 64)
    inked(p, (q) => {
      // a carpeted base with a cubby
      q.rect(3, 46, 26, 16, carpet)
      q.hline(3, 28, 46, lit(carpet, 1.15))
      q.rect(3, 50, 26, 12, dim(carpet, 0.88))
      q.ellipse(16, 56, 6, 4.5, hex('#4a3a30'))
      // sisal posts and two platforms
      for (const [x, y0, y1] of [[7, 30, 46], [22, 14, 46], [12, 10, 30]] as const) {
        q.rect(x, y0, 4, y1 - y0, sisal)
        for (let y = y0 + 1; y < y1; y += 2) q.hline(x, x + 3, y, dim(sisal, 0.8))
      }
      rr(q, 3, 26, 16, 6, carpet, 2)
      q.hline(4, 17, 26, lit(carpet, 1.15))
      q.rect(3, 30, 16, 2, dim(carpet, 0.8))
      rr(q, 13, 10, 18, 6, carpet, 2)
      q.hline(14, 29, 10, lit(carpet, 1.15))
      q.rect(13, 14, 18, 2, dim(carpet, 0.8))
      // a dangling mouse on a string
      q.vline(5, 32, 38, hex('#e8e0cc'))
      q.ellipse(5, 40, 1.6, 1.2, hex('#8a8f99'))
      // a ginger cat asleep on the top perch
      const cat = hex('#e09a4a')
      q.ellipse(22, 8, 7, 3.6, cat)
      q.ellipse(17, 7, 3.4, 3, cat)
      q.poly([15, 5, 16, 2, 17.5, 5], cat)
      q.poly([18, 5, 19.5, 2, 20.5, 5], cat)
      for (const x of [21, 24, 27]) q.vline(x, 5, 7, dim(cat, 0.7))
      q.hline(16, 17, 7, dim(cat, 0.5))
      q.hline(28, 30, 10, cat)
      q.ellipse(21, 6, 4, 1.2, lit(cat, 1.2))
    })
  },
})

add({
  id: 'dog_bed',
  name: 'Dog bed',
  foot: [1, 1],
  size: [32, 32],
  solid: false,
  layer: 'floor',
  ...buy(60, 'decor', 1),
  paint(p) {
    const c = hex('#7a5a8a')
    shadow(p, 16, 21, 14, 9, 50)
    inked(p, (q) => {
      // a round bolster bed with a plaid cushion and a chewed bone
      q.ellipse(16, 18, 14, 10, c)
      q.ellipse(15, 15, 13, 7, lit(c, 1.15))
      q.ellipse(16, 18, 10, 6.5, hex('#c8b090'))
      for (let x = 8; x < 25; x += 3) q.vline(x, 13, 23, hex('#b8462e'))
      for (let y = 14; y < 23; y += 3) q.hline(7, 25, y, hex('#b8a080'))
      q.ellipse(16, 18, 10, 6.5, withAlpha(rgb(0, 0, 0), 0))
      q.rect(18, 19, 6, 2, PAPER)
      q.disc(18, 19, 1.2, PAPER)
      q.disc(18, 21, 1.2, PAPER)
      q.disc(24, 19, 1.2, PAPER)
      q.disc(24, 21, 1.2, PAPER)
      q.ellipse(16, 26.5, 11, 1.4, dim(c, 0.7))
    }, edge(c))
  },
})

add(hang(12, {
  id: 'dart_board',
  name: 'Dartboard',
  foot: [1, 1],
  size: [32, 32],
  tags: ['wall'],
  use: 'play',
  ...buy(80, 'fun', 1),
  paint(p) {
    p.disc(17, 17, 12, sh(50))
    p.disc(16, 16, 12, INK)
    // alternating segments, then the double and treble rings and the bull
    for (let y = -10; y <= 10; y++)
      for (let x = -10; x <= 10; x++) {
        const d = Math.sqrt(x * x + y * y)
        if (d > 10) continue
        const seg = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 20 + 0.5) % 2
        let c = seg ? hex('#f0e6c8') : hex('#1f1c1a')
        if ((d > 8.6 && d <= 10) || (d > 4.8 && d <= 6)) c = seg ? hex('#3a8a4a') : hex('#c8333a')
        if (d <= 1.6) c = hex('#c8333a')
        else if (d <= 2.8) c = hex('#3a8a4a')
        p.set(16 + x, 16 + y, c)
      }
    // three darts in it
    for (const [x, y] of [[13, 13], [19, 17], [16, 21]] as const) {
      p.line(x, y, x + 3, y - 3, STEEL)
      p.rect(x + 3, y - 5, 2, 2, hex('#3e9ad0'))
    }
  },
}))

add({
  id: 'rowing_machine',
  name: 'Rowing machine',
  foot: [1, 2],
  size: [32, 66],
  use: 'exercise',
  ...buy(1100, 'fitness', 1),
  paint(p) {
    shadow(p, 16, 40, 8, 24, 50)
    inked(p, (q) => {
      // the rail, the seat near us, foot plates, the fan housing and its monitor at the far end
      q.rect(14, 20, 4, 44, hex('#26262d'))
      q.vline(14, 20, 63, hex('#4a4a56'))
      q.rect(10, 61, 12, 3, INK)
      rr(q, 10, 46, 12, 7, hex('#2a2a31'), 2)
      q.hline(11, 20, 46, hex('#4a4a56'))
      for (const x of [7, 19]) {
        q.rect(x, 26, 6, 7, hex('#3a3a44'))
        q.hline(x, x + 5, 30, hex('#c8333a'))
      }
      q.ellipse(16, 15, 10, 8, hex('#26262d'))
      q.ellipse(16, 15, 8, 6, hex('#3a3a44'))
      for (let a = 0; a < 6; a++) {
        const t = (a / 6) * Math.PI * 2
        q.line(16, 15, Math.round(16 + Math.cos(t) * 6), Math.round(15 + Math.sin(t) * 4.5), hex('#2a2a31'))
      }
      q.rect(14, 22, 4, 3, INK)
      q.rect(15, 3, 2, 5, hex('#3a3a44'))
      rr(q, 11, 0, 10, 6, INK, 1)
    })
    p.rect(12, 1, 8, 4, hex('#1a3a2a'))
    p.text('1', 13, 0, hex('#5dff8a'))
    p.hline(16, 19, 3, hex('#5dff8a'))
  },
  glow(p) {
    p.text('1', 13, 0, hex('#5dff8a'))
    p.hline(16, 19, 3, hex('#5dff8a'))
  },
})

add({
  id: 'bench_press',
  name: 'Bench press',
  foot: [1, 2],
  size: [32, 70],
  use: 'exercise',
  ...buy(700, 'fitness', 1),
  paint(p) {
    shadowBox(p, 6, 10, 21, 60, 56)
    inked(p, (q) => {
      // the uprights and the racked bar with plates at the far end
      for (const x of [6, 24]) {
        q.rect(x, 4, 3, 26, INK)
        q.vline(x, 4, 29, hex('#4a4a56'))
        q.rect(x - 1, 9, 5, 2, hex('#4a4a56'))
      }
      // a flat padded bench on a steel frame
      q.rect(14, 54, 4, 12, INK)
      q.rect(9, 64, 14, 3, INK)
      q.rect(14, 22, 4, 8, INK)
      rr(q, 10, 18, 12, 38, hex('#2a2a31'), 2)
      rr(q, 11, 18, 10, 36, hex('#c8333a'), 2)
      q.vline(11, 20, 52, lit(hex('#c8333a'), 1.25))
      q.hline(12, 19, 18, lit(hex('#c8333a'), 1.35))
      q.rect(11, 52, 10, 2, dim(hex('#c8333a'), 0.7))
      q.rect(0, 8, 32, 2, STEEL)
      q.hline(0, 31, 8, lit(STEEL, 1.4))
      for (const x of [1, 27]) {
        q.rect(x, 3, 4, 12, hex('#26262d'))
        q.vline(x, 3, 14, hex('#4a4a56'))
        q.rect(x + (x === 1 ? 3 : -1), 5, 2, 8, hex('#3a3a44'))
      }
    })
  },
})

add({
  id: 'cubicle_wall',
  name: 'Cubicle wall',
  foot: [1, 1],
  size: [32, 50],
  variants: 2,
  paint(p, _f, v) {
    const c = hex('#7d8a9a')
    p.rect(0, 46, 32, 4, sh(55))
    // fabric panels on aluminium posts, full tile width so runs join
    p.rect(0, 2, 32, 3, hex('#c9ced6'))
    p.hline(0, 31, 2, hex('#e8ecf0'))
    p.rect(0, 5, 32, 41, c)
    p.noise(0, 5, 32, 41, 0.1, 3)
    p.vline(0, 2, 47, hex('#b8bec6'))
    p.vline(31, 2, 47, hex('#8e959e'))
    if (v % 2 === 1) {
      // a frosted glass upper panel
      p.rect(1, 5, 30, 13, hex('#d8e4ea'))
      p.line(4, 16, 12, 6, hex('#eef4f6'))
      p.rect(1, 18, 30, 2, hex('#c9ced6'))
    } else {
      // pinned up: a photo, a sticky note, the team's OKRs
      p.rect(5, 10, 7, 6, PAPER)
      p.rect(6, 11, 5, 3, hex('#8fb8d8'))
      p.set(8, 9, hex('#c8333a'))
      p.rect(16, 12, 5, 5, hex('#f5d76a'))
      p.rect(22, 8, 7, 9, PAPER)
      for (let y = 10; y < 16; y += 2) p.hline(23, 27, y, hex('#a8a498'))
      p.set(25, 7, hex('#3e6fb0'))
    }
    p.rect(0, 44, 32, 3, hex('#4a4f58'))
  },
})

// ---------------------------------------------------------------- collectibles

add({
  id: 'plush_lubaboo',
  name: 'Lubaboo plush',
  foot: [1, 1],
  size: [32, 32],
  solid: false,
  ...buy(300, 'decor', 3),
  paint(p) {
    const fur = hex('#d8a890')
    shadow(p, 16, 29, 7, 2, 66)
    inked(p, (q) => {
      // tall ears, a fuzzy round head, a stubby body
      q.ellipse(11, 7, 2, 5, fur)
      q.ellipse(21, 7, 2, 5, fur)
      q.ellipse(11, 7, 1, 3.5, hex('#f2b8c0'))
      q.ellipse(21, 7, 1, 3.5, hex('#f2b8c0'))
      q.ellipse(16, 24, 6, 5, dim(fur, 0.9))
      q.ellipse(16, 16, 8, 7, fur)
      q.noise(8, 9, 16, 20, 0.12, 8)
      q.ellipse(16, 17, 5.5, 4.5, hex('#f6e0d0'))
      // big round eyes and the famous too-many-teeth grin
      q.rect(12, 13, 2, 3, INK)
      q.rect(18, 13, 2, 3, INK)
      q.set(12, 13, hex('#ffffff'))
      q.set(18, 13, hex('#ffffff'))
      q.hline(11, 21, 18, INK)
      for (let x = 12; x <= 20; x += 2) q.set(x, 19, hex('#ffffff'))
      for (let x = 11; x <= 21; x += 2) q.set(x, 18, hex('#ffffff'))
      q.hline(12, 20, 20, INK)
      // little feet and a hang tag
      q.rect(12, 28, 3, 1, dim(fur, 0.7))
      q.rect(17, 28, 3, 1, dim(fur, 0.7))
      q.rect(22, 22, 3, 4, hex('#e2443a'))
    })
  },
})

add({
  id: 'squeezero',
  name: 'Squeezero juicer',
  foot: [1, 1],
  size: [32, 46],
  ...buy(400, 'decor', 1),
  paint(p) {
    shadowBox(p, 5, 39, 23, 7, 64)
    inked(p, (q) => {
      // a white display plinth
      q.rect(6, 28, 20, 4, lit(WHITE, 1.1))
      q.rect(6, 32, 20, 10, WHITE)
      q.vline(6, 32, 41, lit(WHITE, 1.1))
      q.vline(25, 32, 41, dim(WHITE, 0.8))
      // the juicer: a sleek white press with its door open on a juice pack
      rr(q, 8, 4, 16, 20, hex('#f6f5f2'), 2)
      q.hline(10, 21, 4, hex('#ffffff'))
      q.vline(23, 6, 22, hex('#d6d4ce'))
      q.rect(10, 8, 12, 9, hex('#c9ced6'))
      q.rect(11, 9, 10, 7, hex('#7fc05a'))
      q.rect(12, 10, 8, 2, hex('#a8e07a'))
      q.text('$', 14, 11, hex('#3f7a3a'))
      q.rect(14, 19, 4, 3, hex('#d6d4ce'))
      q.rect(8, 23, 16, 2, hex('#d6d4ce'))
      // the glass, and the juice you could have squeezed by hand
      q.rect(14, 24, 4, 5, withAlpha(hex('#e8f4f8'), 220))
      q.rect(14, 26, 4, 3, hex('#8ad05a'))
    })
  },
})

add({
  id: 'vintage_pear',
  name: 'Vintage Pear',
  foot: [1, 1],
  size: [32, 48],
  ...buy(2000, 'decor', 2),
  paint(p) {
    const beige = hex('#ddd3b8')
    shadowBox(p, 4, 41, 25, 7, 64)
    inked(p, (q) => {
      // a little walnut side table
      q.rect(4, 30, 24, 4, lit(WALNUT, 1.1))
      q.hline(4, 27, 30, lit(WALNUT, 1.3))
      q.rect(4, 34, 24, 2, dim(WALNUT, 0.75))
      leg(q, 5, 36, 8, WALNUT)
      leg(q, 25, 36, 8, WALNUT)
      // the beige all-in-one: tall case, small CRT, a floppy slot, the rainbow-ish pear
      q.rect(8, 4, 16, 22, beige)
      q.hline(8, 23, 4, lit(beige, 1.15))
      q.vline(8, 4, 25, lit(beige, 1.1))
      q.vline(23, 5, 25, dim(beige, 0.8))
      q.rect(10, 6, 12, 10, dim(beige, 0.75))
      q.rect(17, 20, 5, 1, hex('#5a5448'))
      q.set(11, 21, hex('#5fa84a'))
      q.set(11, 22, hex('#e8873a'))
      q.set(12, 20, hex('#5fa84a'))
      q.rect(8, 26, 16, 2, dim(beige, 0.7))
      // the keyboard
      q.rect(7, 28, 18, 3, beige)
      for (let x = 8; x < 24; x += 2) q.set(x, 29, dim(beige, 0.7))
    })
    pearCrt(p)
  },
  glow: (p) => pearCrt(p),
})

/** The old Pear's tiny screen: a smiling computer. */
function pearCrt(p: Pix): void {
  p.rect(11, 7, 10, 8, hex('#e8eee6'))
  p.rect(14, 9, 4, 4, hex('#3a3a44'))
  p.rect(15, 10, 2, 2, hex('#e8eee6'))
  p.set(14, 9, hex('#e8eee6'))
  p.set(17, 9, hex('#e8eee6'))
  p.hline(14, 17, 12, hex('#3a3a44'))
}

add(hang(8, {
  id: 'pixel_monkey_nft',
  name: 'Pixel Monkey NFT',
  foot: [1, 1],
  size: [32, 34],
  tags: ['wall'],
  ...buy(50000, 'decor', 0),
  paint(p) {
    wallShadow(p, 3, 2, 26, 30)
    // an ornate gold frame around a digital display
    p.rect(3, 2, 26, 30, BRASS)
    p.hline(3, 28, 2, lit(BRASS, 1.4))
    p.vline(3, 2, 31, lit(BRASS, 1.2))
    p.hline(3, 28, 31, dim(BRASS, 0.6))
    p.vline(28, 3, 31, dim(BRASS, 0.7))
    for (let x = 5; x < 28; x += 3) {
      p.set(x, 3, dim(BRASS, 0.7))
      p.set(x, 30, lit(BRASS, 1.3))
    }
    p.rect(5, 4, 22, 26, INK)
    ape(p)
  },
  glow: (p) => ape(p),
}))

/** The ape itself, on a teal field, wearing sunglasses and a cap. */
function ape(p: Pix): void {
  p.rect(6, 5, 20, 24, hex('#4fb8b0'))
  const fur = hex('#7a4a2c')
  const face = hex('#c8986a')
  p.rect(9, 10, 14, 15, fur)
  p.rect(7, 14, 2, 4, fur)
  p.rect(23, 14, 2, 4, fur)
  p.rect(11, 15, 10, 10, face)
  p.rect(10, 14, 12, 3, INK)
  p.rect(11, 15, 4, 1, hex('#3a3a8a'))
  p.rect(17, 15, 4, 1, hex('#3a3a8a'))
  p.hline(13, 19, 22, dim(face, 0.6))
  p.rect(8, 8, 16, 3, hex('#e2443a'))
  p.rect(18, 10, 7, 1, hex('#e2443a'))
  p.rect(6, 25, 20, 4, hex('#f0cf43'))
}

add({
  id: 'cable_car_bell',
  name: 'Cable car bell',
  foot: [1, 1],
  size: [32, 52],
  ...buy(1500, 'decor', 2),
  paint(p) {
    shadowBox(p, 6, 46, 21, 6, 64)
    inked(p, (q) => {
      // a turned post on a plinth with a yoke
      q.rect(7, 44, 18, 4, WALNUT)
      q.hline(7, 24, 44, lit(WALNUT, 1.25))
      q.rect(14, 8, 4, 36, WALNUT)
      q.vline(14, 8, 43, lit(WALNUT, 1.25))
      q.rect(6, 6, 20, 3, WALNUT)
      q.hline(6, 25, 6, lit(WALNUT, 1.3))
      // the brass bell hanging from the yoke
      q.poly([10, 24, 22, 24, 20, 13, 12, 13], BRASS)
      q.rect(9, 23, 14, 3, dim(BRASS, 0.8))
      q.ellipse(16, 13, 4, 2, lit(BRASS, 1.1))
      q.vline(12, 15, 22, lit(BRASS, 1.45))
      q.vline(19, 15, 22, dim(BRASS, 0.75))
      q.rect(15, 9, 2, 3, INK)
      q.disc(16, 27, 1.2, dim(BRASS, 0.6))
      // the pull rope and a little plaque
      q.line(22, 20, 24, 40, hex('#d6c08a'))
      q.rect(23, 40, 2, 2, hex('#b8a06a'))
      q.rect(10, 34, 12, 5, BRASS)
      q.hline(11, 20, 36, dim(BRASS, 0.6))
    })
  },
})
