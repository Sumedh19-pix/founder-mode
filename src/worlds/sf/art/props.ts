// Outdoor props: trees, street furniture, signs, docks, the things that make a street San Francisco.
// Conventions are in ./ART.md.
import { type Color, Pix, hex, hueShade, mix, rgb, textWidth, withAlpha } from '../../../engine/art/pix'
import { rng } from '../../../engine/math'
import type { ObjectKind } from '../../../engine/types'

/** Park names for `sign_board`: its variant indexes this list. */
export const PARK_SIGNS = ['DOLORES PARK', 'GOLDEN GATE PARK', 'PRESIDIO', 'CRISSY FIELD', 'OCEAN BEACH', 'ALAMO SQUARE', 'LANDS END', 'TWIN PEAKS', 'UNION SQUARE', 'MARINA GREEN', 'WASHINGTON SQ', 'BUENA VISTA', 'BERNAL HILL', 'MISSION BAY', 'SELLFORCE PARK', 'STERN GROVE', 'LAKE MERCED', 'AQUATIC PARK', 'PANHANDLE', 'GLEN CANYON'] as const

// ---------------------------------------------------------------- helpers

const OUT = rgb(28, 22, 38)
const lit = (c: Color, f = 1.18) => hueShade(c, f)
const dim = (c: Color, f = 0.78) => hueShade(c, f)
const shadow = (p: Pix, cx: number, cy: number, rx: number, ry: number, a = 70) => p.ellipse(cx, cy, rx, ry, rgb(0, 0, 0, a))

/** Paints on its own layer, outlines it, then lays it over `p`, so the contact shadow stays soft. */
function inked(p: Pix, draw: (q: Pix) => void, edge: Color = OUT): void {
  const q = new Pix(p.w, p.h)
  draw(q)
  q.outline(edge)
  p.blit(q, 0, 0)
}

/** Text centred on `cx` in the 3x5 font. */
function ctext(p: Pix, s: string, cx: number, y: number, c: Color, scale = 1): void {
  p.text(s, Math.round(cx - textWidth(s, scale) / 2), y, c, scale)
}

/** Splits `s` into lines of at most `max` characters, breaking at spaces. */
function wrap(s: string, max: number): string[] {
  const lines: string[] = []
  for (const word of s.split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && last.length + 1 + word.length <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** A box seen in 3/4: a lit top face `top` rows tall above a front face. */
function box(p: Pix, x: number, y: number, w: number, h: number, top: number, c: Color): void {
  p.rect(x, y, w, top, lit(c, 1.12))
  p.rect(x, y + top, w, h - top, c)
  p.rect(x, y + top, w, 1, dim(c, 0.9))
  p.rect(x, y + h - 1, w, 1, dim(c, 0.72))
  p.rect(x + w - 1, y + top, 1, h - top, dim(c, 0.82))
}

/**
 * Leaves in clusters: overlapping clumps, each with its own shadowed lower-right rim and a lit
 * upper-left cap, sorted back to front. Clumps on the canopy's lower right are darker overall.
 */
function foliage(p: Pix, cx: number, cy: number, rx: number, ry: number, base: Color, seed: number, k = 4, density = 1.5): void {
  const r = rng(seed)
  const n = Math.max(4, Math.round(((rx * ry) / (k * k)) * density))
  const clumps: [number, number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r())
    const x = cx + Math.cos(a) * d * Math.max(1, rx - k)
    const y = cy + Math.sin(a) * d * Math.max(1, ry - k)
    clumps.push([x, y, k * (0.8 + r() * 0.4)])
  }
  clumps.sort((a, b) => a[1] - b[1])
  p.ellipse(cx, cy + 1, rx - k * 0.5, ry - k * 0.5, hueShade(base, 0.55))
  for (const [x, y, s] of clumps) {
    const t = ((x - cx) / rx) * 0.6 + ((y - cy) / ry) * 0.9
    const f = t > 0.55 ? 0.78 : t > 0 ? 0.9 : t > -0.5 ? 1 : 1.1
    p.disc(x, y, s, hueShade(base, 0.6 * f))
    p.disc(x - 0.6, y - 0.8, s - 0.9, hueShade(base, 0.82 * f))
    p.disc(x - 1.2, y - 1.6, Math.max(0.8, s - 2), hueShade(base, 1.02 * f))
    if (t < -0.3) p.disc(x - 1.6, y - 2.1, Math.max(0.6, s - 3), hueShade(base, 1.25))
  }
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 0.9
    const x = Math.round(cx + Math.cos(a) * d * rx)
    const y = Math.round(cy + Math.sin(a) * d * ry)
    if (p.get(x, y) >>> 24) p.set(x, y, hueShade(base, r() < 0.6 ? 0.58 : 1.16))
  }
}

/** A trunk tapering from `w0` at the bottom to `w1` at the top, lit on its left. */
function trunk(p: Pix, cx: number, y0: number, y1: number, w0: number, w1: number, c: Color, lean = 0): void {
  for (let y = y1; y <= y0; y++) {
    const t = (y - y1) / Math.max(1, y0 - y1)
    const w = Math.round(w1 + (w0 - w1) * t)
    const x = Math.round(cx - w / 2 + lean * (1 - t))
    p.rect(x, y, w, 1, c)
    p.set(x, y, lit(c, 1.15))
    if (w > 3) p.set(x + 1, y, lit(c, 1.06))
    p.set(x + w - 1, y, dim(c, 0.7))
  }
}

const kind = (id: string, name: string, foot: readonly [number, number], size: readonly [number, number], paint: ObjectKind['paint'], extra: Partial<ObjectKind> = {}): ObjectKind => ({ id, name, foot, size, paint, ...extra })

// ---------------------------------------------------------------- trees and plants

const STREET_TREE_HUES = ['#5d8f3a', '#86a03c', '#3f7d55'] as const

function treeGrate(p: Pix, cx: number, y: number, w: number): void {
  const iron = hex('#38332f')
  p.rect(cx - w / 2, y, w, 7, iron)
  p.rect(cx - w / 2, y, w, 1, hex('#57504a'))
  for (let x = cx - w / 2 + 2; x < cx + w / 2 - 1; x += 2) p.vline(x, y + 2, y + 5, hex('#1f1b19'))
  p.rect(cx - 4, y + 2, 8, 3, hex('#4a3b2c'))
  p.rect(cx - w / 2, y + 6, w, 1, hex('#24201d'))
}

const TREES: ObjectKind[] = [
  kind('tree_street', 'Street tree', [1, 1], [48, 80], (p, _f, v) => {
    const hue = hex(STREET_TREE_HUES[((v % 3) + 3) % 3]!)
    shadow(p, 27, 74, 19, 5, 45)
    shadow(p, 24, 75, 13, 3.5)
    treeGrate(p, 24, 70, 24)
    inked(p, (q) => {
      // stakes and the trunk under the canopy
      const stake = hex('#b89a6a')
      q.rect(17, 56, 2, 18, stake)
      q.rect(30, 56, 2, 18, dim(stake))
      q.hline(19, 21, 60, hex('#3b3330'))
      q.hline(27, 29, 60, hex('#3b3330'))
      trunk(q, 24, 73, 40, 5, 4, hex('#6b5440'))
      q.line(23, 46, 17, 36, hex('#5b4636'))
      q.line(25, 44, 31, 34, hex('#5b4636'))
      q.rect(22, 44, 5, 2, hex('#3d3029'))
      foliage(q, 24, 26, 22, 22, hue, 11 + v, 4.2)
    })
  }, { variants: 3 }),

  kind('tree_palm', 'Canary Island date palm', [1, 1], [56, 104], (p) => {
    shadow(p, 28, 100, 13, 3.5)
    shadow(p, 30, 99, 22, 5, 35)
    inked(p, (q) => {
      // trunk: pineapple diamonds of old leaf bases
      const bark = hex('#8a6a46')
      for (let y = 38; y <= 100; y++) {
        const w = 12 + Math.max(0, Math.floor((y - 92) / 3)) * 2
        q.rect(28 - w / 2, y, w, 1, bark)
      }
      for (let row = 0; row < 16; row++) {
        const y = 38 + row * 4
        for (let col = 0; col < 4; col++) {
          const x = 22 + col * 4 + (row % 2 ? 2 : 0)
          if (x > 33) continue
          q.set(x, y, hex('#b08d5e'))
          q.set(x + 1, y + 1, hex('#a07e52'))
          q.set(x + 1, y - 1, hex('#5f4630'))
          q.set(x + 2, y, hex('#5f4630'))
        }
      }
      q.vline(22, 38, 100, hex('#b08d5e'))
      q.vline(33, 38, 100, hex('#4e3a28'))
      // the crown's knob of leaf bases
      q.ellipse(28, 36, 9, 6, hex('#7a6a3a'))
      for (let i = 0; i < 9; i++) q.set(21 + i * 2, 34 + (i % 2) * 3, hex('#a28a4c'))
      // fronds: the ones reaching up and back first, the drooping skirt in front last
      const fronds: [number, number, number, number][] = [
        [-112, 28, 0.22, 0.72], [-68, 28, 0.22, 0.72], [-90, 26, 0.3, 0.68], [-140, 27, 0.4, 0.8], [-40, 27, 0.4, 0.8],
        [-165, 26, 0.6, 0.9], [-15, 26, 0.6, 0.9], [172, 24, 0.85, 1], [8, 24, 0.85, 1],
        [150, 20, 0.95, 1.08], [30, 20, 0.95, 1.08], [118, 16, 1, 1.15], [62, 16, 1, 1.15], [92, 12, 1, 1.2],
      ]
      q.ellipse(28, 30, 15, 11, hex('#3e5e2a'))
      for (const [deg, len, droop, light] of fronds) frond(q, 28, 34, (deg * Math.PI) / 180, len, droop, light)
    })
  }),

  kind('tree_cypress', 'Monterey cypress', [2, 1], [96, 96], (p) => {
    shadow(p, 50, 90, 34, 5, 50)
    shadow(p, 44, 91, 10, 3)
    inked(p, (q) => {
      const bark = hex('#6a5a4c')
      for (let i = 0; i < 4; i++) {
        q.line(42 + i, 92, 38 + i, 62, bark)
        q.line(38 + i, 62, 26 + i, 46, i < 2 ? lit(bark) : bark)
        q.line(40 + i, 66, 64 + i, 44, i < 1 ? lit(bark) : dim(bark))
      }
      q.line(36, 60, 30, 64, bark)
      q.line(28, 64, 22, 60, bark)
      q.rect(40, 88, 7, 4, bark)
      q.vline(41, 66, 90, lit(bark, 1.25))
      const g = hex('#355e3c')
      foliage(q, 26, 52, 22, 9, g, 31, 4)
      foliage(q, 70, 48, 24, 10, g, 32, 4)
      foliage(q, 52, 32, 44, 14, g, 33, 4.5)
      foliage(q, 58, 18, 34, 8, g, 34, 4)
      // the flat, wind-clipped top
      q.rect(0, 0, 96, 10, 0)
    })
  }),

  kind('tree_eucalyptus', 'Blue gum eucalyptus', [1, 1], [56, 120], (p) => {
    shadow(p, 28, 116, 9, 3)
    shadow(p, 30, 114, 20, 4, 35)
    inked(p, (q) => {
      const bark = hex('#d8d0bb')
      const limb = (pts: number[], w: number) => {
        for (let i = 0; i + 3 < pts.length; i += 2)
          for (let k = 0; k < w; k++) q.line(pts[i]! + k, pts[i + 1]!, pts[i + 2]! + k, pts[i + 3]!, k === 0 ? lit(bark, 1.1) : k === w - 1 ? dim(bark, 0.8) : bark)
      }
      limb([25, 62, 17, 40, 12, 24], 3)
      limb([27, 58, 36, 34, 42, 18], 3)
      limb([26, 52, 28, 26, 26, 8], 2)
      limb([24, 70, 20, 52], 2)
      trunk(q, 28, 117, 52, 8, 5, bark, -3)
      // peeling strips and patches
      const r = rng(7)
      for (let i = 0; i < 18; i++) {
        const y = 62 + Math.floor(r() * 52)
        const x = 25 + Math.floor(r() * 5) - Math.round((3 * (117 - y)) / 67)
        q.vline(x, y, y + 2 + Math.floor(r() * 4), r() < 0.5 ? hex('#a59f8f') : hex('#c4a088'))
      }
      q.vline(31, 84, 92, hex('#7a5c44'))
      q.vline(27, 98, 104, hex('#7a5c44'))
      const leaf = hex('#7f9c86')
      foliage(q, 13, 24, 11, 14, leaf, 41, 2.6, 1.1)
      foliage(q, 41, 19, 12, 12, leaf, 42, 2.6, 1.1)
      foliage(q, 27, 10, 10, 9, leaf, 43, 2.6, 1.1)
      foliage(q, 21, 44, 10, 7, leaf, 44, 2.6, 1)
      foliage(q, 38, 38, 9, 7, leaf, 45, 2.6, 1)
    })
  }),

  kind('tree_redwood', 'Coast redwood', [1, 1], [48, 120], (p) => {
    shadow(p, 24, 116, 12, 3.5)
    inked(p, (q) => {
      const bark = hex('#8a4a32')
      for (let y = 84; y <= 117; y++) {
        const w = y > 110 ? 12 + (y - 110) : 10
        q.rect(24 - w / 2, y, w, 1, bark)
      }
      for (let x = 20; x <= 28; x += 2) q.vline(x, 86, 114, x < 24 ? lit(bark, 1.12) : dim(bark, 0.8))
      q.vline(19, 84, 116, lit(bark, 1.25))
      const g = hex('#2f5c3a')
      for (let k = 0; k < 11; k++) {
        const cy = 8 + k * 8.2
        const rx = 4 + k * 1.9
        foliage(q, 24, cy, rx, 5 + k * 0.3, g, 50 + k, 3, 1.6)
      }
      q.rect(22, 0, 4, 4, hueShade(g, 0.9))
      q.set(23, 0, hueShade(g, 1.2))
    })
  }),

  kind('tree_pine', 'Pine', [1, 1], [48, 88], (p) => {
    shadow(p, 24, 84, 13, 3.5)
    inked(p, (q) => {
      trunk(q, 24, 85, 66, 6, 4, hex('#6a4a34'))
      const g = hex('#2f6248')
      const tiers: [number, number, number][] = [
        [4, 22, 8], [12, 34, 13], [22, 48, 17], [34, 62, 20], [48, 74, 22],
      ]
      for (const [top, bottom, w] of tiers) {
        q.poly([24, top, 24 - w, bottom, 24 + w, bottom], hueShade(g, 0.72))
        q.poly([24, top, 24 - w, bottom, 24 - 1, bottom - 2], g)
        q.poly([24, top + 2, 24 - w + 4, bottom - 3, 24 - 3, bottom - 4], hueShade(g, 1.15))
        for (let x = 24 - w; x <= 24 + w; x += 3) q.rect(x, bottom - 1, 2, 2 + ((x * 5) % 3 === 0 ? 1 : 0), x < 24 ? g : hueShade(g, 0.6))
        for (let i = 0; i < 6; i++) q.set(24 - 2 - i * 2, top + 4 + i * 2, hueShade(g, 1.35))
      }
    })
  }),

  kind('tree_blossom', 'Cherry blossom', [1, 1], [48, 80], (p) => {
    shadow(p, 24, 76, 15, 3.5)
    const petal = hex('#f2b6c8')
    for (const [x, y] of [[8, 74], [12, 77], [35, 73], [40, 76], [17, 78], [30, 78], [6, 77]] as const) p.set(x, y, petal)
    inked(p, (q) => {
      const bark = hex('#4e3a32')
      trunk(q, 24, 76, 46, 5, 4, bark)
      q.line(23, 50, 12, 36, bark)
      q.line(22, 50, 11, 36, bark)
      q.line(25, 48, 36, 34, bark)
      q.line(24, 52, 24, 30, bark)
      foliage(q, 24, 28, 22, 21, hex('#e795b2'), 61, 3.4, 1.6)
      const r = rng(62)
      for (let i = 0; i < 40; i++) {
        const x = Math.round(6 + r() * 36)
        const y = Math.round(10 + r() * 34)
        if (q.get(x, y) >>> 24) q.set(x, y, i % 3 ? hex('#fff1f5') : hex('#c4587e'))
      }
    })
  }),

  kind('bush', 'Bush', [1, 1], [32, 32], (p, _f, v) => {
    shadow(p, 16, 28, 13, 3.5)
    inked(p, (q) => {
      const flowering = v % 2 === 1
      foliage(q, 16, 18, 14, 11, hex(flowering ? '#4f8a4a' : '#5c8c3c'), 71 + (v % 2), 3.4)
      if (flowering) {
        const r = rng(73)
        for (let i = 0; i < 16; i++) {
          const x = Math.round(5 + r() * 22)
          const y = Math.round(9 + r() * 15)
          if (!(q.get(x, y) >>> 24)) continue
          const c = i % 2 ? hex('#b58ad8') : hex('#e58fb4')
          q.rect(x, y, 2, 2, c)
          q.set(x, y, lit(c, 1.3))
        }
      }
    })
  }, { variants: 2 }),

  kind('hedge', 'Hedge', [1, 1], [32, 36], (p) => {
    p.rect(0, 33, 32, 3, rgb(0, 0, 0, 70))
    const g = hex('#4d7d3a')
    // top face, then front face, full width so neighbouring hedges join
    p.rect(0, 5, 32, 11, lit(g, 1.08))
    for (let x = 0; x < 32; x += 4) p.ellipse(x + 2, 5, 2.6, 2, lit(g, 1.08))
    p.rect(0, 16, 32, 18, dim(g, 0.84))
    p.rect(0, 16, 32, 1, dim(g, 0.6))
    p.rect(0, 33, 32, 1, dim(g, 0.55))
    const r = rng(81)
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(r() * 32)
      const y = 3 + Math.floor(r() * 30)
      if (!(p.get(x, y) >>> 24)) continue
      const front = y >= 16
      p.set(x, y, hueShade(g, front ? (i % 2 ? 0.62 : 0.98) : i % 2 ? 0.86 : 1.32))
      if (!front && i % 3 === 0) p.set(x + 1, y, hueShade(g, 1.32))
    }
    for (let x = 1; x < 32; x += 5) p.set(x, 17, dim(g, 0.68))
  }),

  kind('flower_bed', 'Flower bed', [1, 1], [32, 32], (p, _f, v) => {
    const kinds = [
      ['#d23c3c', '#f07070'],
      ['#f0c53a', '#fff0a0'],
      ['#8a64c8', '#b89ae8'],
      ['#f08a2a', '#5a7ad8'],
    ] as const
    const [c1, c2] = kinds[((v % 4) + 4) % 4]!
    const wood = hex('#8a6440')
    p.rect(1, 3, 30, 28, wood)
    p.rect(1, 3, 30, 1, lit(wood))
    p.rect(1, 30, 30, 1, dim(wood, 0.6))
    p.rect(3, 5, 26, 24, hex('#5a4030'))
    p.noise(3, 5, 26, 24, 0.25, 9 + v)
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const x = 5 + col * 6 + (row % 2 ? 2 : 0)
        const y = 7 + row * 6
        if (x > 26) continue
        p.rect(x, y + 2, 3, 2, hex('#4f7d3a'))
        p.set(x + 1, y + 4, hex('#3a5e2c'))
        const c = hex(v % 4 === 3 ? ((row + col) % 2 ? c2 : c1) : c1)
        if (v % 4 === 2) {
          p.vline(x + 1, y - 1, y + 2, c)
          p.set(x + 1, y - 1, lit(c, 1.3))
          p.set(x, y + 1, c)
        } else {
          p.rect(x, y, 3, 2, c)
          p.set(x, y, hex(c2))
          p.set(x + 1, y + 1, dim(c, 0.6))
        }
      }
  }, { variants: 4, layer: 'floor', solid: false }),

  kind('tall_grass', 'Tall grass', [1, 1], [32, 32], (p) => {
    const r = rng(91)
    const cols = [hex('#9a7d3e'), hex('#c9a95a'), hex('#e0c178'), hex('#b39248')]
    for (let i = 0; i < 70; i++) {
      const x = 1 + Math.floor(r() * 30)
      const y = 8 + Math.floor(r() * 23)
      const h = 4 + Math.floor(r() * 6)
      const lean = Math.floor(r() * 3) - 1
      const c = cols[Math.min(3, Math.floor(r() * 4))]!
      p.line(x, y, x + lean, y - h, c)
      if (i % 5 === 0) p.set(x + lean, y - h - 1, hex('#f0dca0'))
      p.set(x, y, withAlpha(hex('#5a4a24'), 160))
    }
  }, { layer: 'floor', solid: false }),

  kind('rock', 'Rock', [1, 1], [32, 28], (p, _f, v) => {
    const m = ((v % 3) + 3) % 3
    shadow(p, 16, 24, 13, 3.5)
    inked(p, (q) => {
      const c = hex(m === 2 ? '#9a5a48' : m === 1 ? '#8c8a84' : '#a09a8e')
      const shape = m === 1 ? [4, 22, 6, 12, 13, 7, 22, 8, 28, 15, 28, 23] : m === 2 ? [6, 23, 8, 14, 15, 9, 25, 12, 27, 23] : [3, 23, 5, 15, 11, 9, 20, 8, 27, 13, 29, 23]
      q.poly(shape, dim(c, 0.78))
      q.poly(shape.map((n, i) => (i % 2 ? n - 1 : n - 0.5)).slice(0, -4).concat([16, 18, shape[0]!, shape[1]! - 3]), c)
      q.ellipse(13, 13, 6, 3, lit(c, 1.15))
      q.line(15, 16, 19, 20, dim(c, 0.62))
      q.line(19, 20, 22, 19, dim(c, 0.62))
      if (m !== 2) for (const [x, y] of [[9, 18], [10, 19], [21, 13]] as const) q.set(x, y, hex('#9aa86a'))
      if (m === 2) for (let y = 12; y < 22; y += 3) q.hline(10, 24, y, dim(c, 0.88))
    })
  }, { variants: 3 }),
]

/** One arching palm frond: a midrib along a drooping curve with leaflets hanging off both sides. */
function frond(p: Pix, cx: number, cy: number, angle: number, len: number, droop: number, light: number): void {
  const g = hueShade(hex('#6c9a3e'), light)
  const leaf = dim(g, 0.82)
  const steps = Math.round(len)
  let px = cx
  let py = cy
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const x = cx + Math.cos(angle) * len * t
    const y = cy + Math.sin(angle) * len * t + droop * t * t * len
    const dx = x - px
    const dy = y - py
    const m = Math.hypot(dx, dy) || 1
    const ux = dx / m
    const uy = dy / m
    if (t > 0.08) {
      const l = 2 + 4.5 * Math.sin(Math.PI * Math.min(1, t * 1.05))
      for (const side of [-1, 1]) {
        const ex = x - uy * side * l + ux * 1.5
        const ey = y + ux * side * l + uy * 1.5 + l * 0.45
        p.line(Math.round(x), Math.round(y), Math.round(ex), Math.round(ey), i % 2 ? leaf : ux * side > 0 ? lit(leaf, 1.12) : dim(leaf, 0.85))
      }
    }
    p.line(Math.round(px), Math.round(py), Math.round(x), Math.round(y), lit(g, 1.2))
    px = x
    py = y
  }
}

// ---------------------------------------------------------------- street furniture

const IRON = hex('#2c2a2e')
const STEEL = hex('#8a9098')
const MUNI_RED = hex('#b8302a')

const SIGNAL_LAMPS = [
  ['#ff4a3a', '#4a1c1c'],
  ['#ffc23a', '#4a3c1a'],
  ['#3cf08a', '#173a2a'],
] as const

/** The lit lamp of a traffic signal in `frame` (0 green, 1 yellow, 2 red), on `p`. */
function signalLamp(p: Pix, frame: number, lit_: boolean): void {
  const which = [2, 1, 0][((frame % 3) + 3) % 3]!
  for (let i = 0; i < 3; i++) {
    const on = i === which
    if (lit_ && !on) continue
    const [onC, offC] = SIGNAL_LAMPS[i]!
    p.disc(10, 8 + i * 9, 3.2, hex(on ? onC : offC))
    if (on) p.rect(8, 6 + i * 9, 2, 2, hex('#fffbe8'))
  }
  // the pedestrian head: a walker on green, a hand otherwise
  if (which === 2) p.rect(12, 41, 2, 4, hex('#f4f4f0'))
  else p.rect(12, 41, 3, 3, hex('#ff8a2a'))
}

/** An elliptical ring: a wheel seen at an angle. */
function ring(p: Pix, cx: number, cy: number, rx: number, ry: number, c: Color, inner = 0.62): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      const d = dx * dx + dy * dy
      if (d <= 1 && d > inner * inner) p.set(x, y, c)
    }
}

/** A Bay Wheelz bike parked at an angle, its front wheel in the dock post. */
function dockBike(p: Pix, cx: number): void {
  const teal = hex('#1fa39c')
  const tire = hex('#1a1a1e')
  ring(p, cx - 7, 27, 5, 7.5, tire)
  ring(p, cx + 6, 32, 5, 7.5, tire)
  p.set(cx - 7, 27, hex('#8a8e94'))
  p.set(cx + 6, 32, hex('#8a8e94'))
  const tube = (x0: number, y0: number, x1: number, y1: number, c = teal) => {
    p.line(x0, y0, x1, y1, c)
    p.line(x0, y0 + 1, x1, y1 + 1, dim(c, 0.75))
  }
  tube(cx - 7, 27, cx - 1, 30)
  tube(cx - 1, 30, cx - 4, 18)
  tube(cx - 1, 30, cx + 4, 21)
  tube(cx + 4, 19, cx + 6, 32)
  p.line(cx - 12, 22, cx - 7, 19, teal)
  p.line(cx + 1, 25, cx + 11, 25, dim(teal, 0.6))
  p.rect(cx - 7, 16, 6, 2, hex('#2a2a30'))
  p.rect(cx + 1, 16, 7, 1, hex('#4a4c52'))
  p.rect(cx, 15, 2, 2, tire)
  p.rect(cx + 7, 16, 2, 2, tire)
  p.rect(cx + 5, 19, 7, 5, dim(teal, 0.8))
  p.rect(cx + 5, 19, 7, 1, lit(teal, 1.25))
  p.set(cx + 11, 22, hex('#fffbe0'))
  p.rect(cx - 1, 30, 2, 2, hex('#3a3c42'))
}

/** A dock post and its slice of the base rail. */
function dockPost(p: Pix, cx: number): void {
  p.rect(cx + 6, 8, 5, 24, STEEL)
  p.rect(cx + 6, 8, 1, 24, lit(STEEL, 1.2))
  p.rect(cx + 5, 7, 7, 2, dim(STEEL, 0.7))
  p.set(cx + 8, 11, hex('#4cff7a'))
}

interface Ad {
  bg: string
  fg: string
  accent: string
  lines: readonly string[]
  brand: string
}

const ADS: readonly Ad[] = [
  { bg: '#1f2a5a', fg: '#f4f2ea', accent: '#ffcf3a', lines: ['AGENTS >', 'INTERNS'], brand: 'AGENTLY' },
  { bg: '#ece6d4', fg: '#c0362c', accent: '#1f1f24', lines: ['STOP HIRING', 'HUMANS'], brand: 'ARTISANAL AI' },
  { bg: '#2f7fd0', fg: '#ffffff', accent: '#9fe0ff', lines: ['YOUR CRM,', 'BUT AI'], brand: 'SELLFORCE' },
  { bg: '#121416', fg: '#3cf08a', accent: '#3cf08a', lines: ['SHIP FASTER.', 'SLEEP NEVER.'], brand: 'DEPLOYR' },
  { bg: '#f0c53a', fg: '#1a1a1a', accent: '#c0362c', lines: ['WE PUT AN', 'LLM IN IT'], brand: 'TOASTR AI' },
  { bg: '#5e3594', fg: '#ffffff', accent: '#ff8ad0', lines: ['DEVTOOLS', 'FOR YOUR', 'DEVTOOLS'], brand: 'METADEV' },
  { bg: '#0f3d2e', fg: '#f2e6c8', accent: '#d8b04a', lines: ['SERIES Z?', 'WE FUND IT'], brand: 'Z COMBINATOR' },
  { bg: '#ff6f59', fg: '#ffffff', accent: '#ffe08a', lines: ['VIBE CODE', 'YOUR CAREER'], brand: 'VIBECAMP' },
]

function paintAd(p: Pix, v: number): void {
  const ad = ADS[((v % ADS.length) + ADS.length) % ADS.length]!
  const bg = hex(ad.bg)
  p.gradV(5, 5, 118, 52, lit(bg, 1.08), dim(bg, 0.9), 3)
  p.rect(5, 5, 118, 3, hex(ad.accent))
  const lh = 13
  const top = 10 + Math.round((38 - ad.lines.length * lh) / 2)
  ad.lines.forEach((line, i) => {
    ctext(p, line, 64 + 1, top + i * lh + 1, dim(bg, 0.6), 2)
    ctext(p, line, 64, top + i * lh, hex(ad.fg), 2)
  })
  const bw = textWidth(ad.brand) + 8
  p.rect(118 - bw, 49, 4, 5, hex(ad.accent))
  p.text(ad.brand, 123 - bw, 49, hex(ad.fg))
}

const STREET: ObjectKind[] = [
  kind('lamp_post', 'Street lamp', [1, 1], [20, 88], (p) => {
    shadow(p, 10, 85, 6, 2)
    inked(p, (q) => {
      const g = hex('#2f4438')
      q.rect(5, 80, 10, 6, g)
      q.rect(6, 76, 8, 4, g)
      q.rect(7, 70, 6, 6, g)
      q.rect(5, 80, 2, 6, lit(g, 1.25))
      q.rect(6, 76, 2, 4, lit(g, 1.25))
      q.rect(8, 19, 4, 51, g)
      q.vline(8, 19, 75, lit(g, 1.35))
      q.vline(10, 22, 68, lit(g, 1.1))
      q.vline(11, 19, 75, dim(g, 0.7))
      q.rect(6, 17, 8, 3, g)
      q.rect(7, 14, 6, 3, dim(g, 0.8))
      lampGlobe(q)
      q.ellipse(10, 4, 5, 2.5, g)
      q.rect(9, 0, 2, 3, g)
      q.set(8, 3, lit(g, 1.4))
    })
  }, { light: { radius: 3, color: rgb(255, 214, 140), at: [10, 9] }, glow: (p) => lampGlobe(p) }),

  kind('traffic_light', 'Traffic light', [1, 1], [20, 72], (p, f) => {
    shadow(p, 10, 69, 5, 2)
    inked(p, (q) => {
      const pole = hex('#3c4436')
      q.rect(8, 34, 4, 36, pole)
      q.vline(8, 34, 69, lit(pole, 1.3))
      q.rect(6, 66, 8, 4, pole)
      // backplate with a yellow reflective border, then the housing and visors
      q.rect(2, 1, 16, 32, hex('#e8c23a'))
      q.rect(3, 2, 14, 30, hex('#18181c'))
      q.rect(5, 3, 10, 28, hex('#2e3430'))
      for (let i = 0; i < 3; i++) q.rect(5, 3 + i * 9, 10, 2, hex('#141416'))
      signalLamp(q, f, false)
      q.rect(11, 40, 5, 6, hex('#22242a'))
    })
  }, { frames: 3, fps: 0.25, glow: (p, f) => signalLamp(p, f, true) }),

  kind('fire_hydrant', 'Fire hydrant', [1, 1], [16, 22], (p, _f, v) => {
    shadow(p, 8, 20, 6, 2)
    inked(p, (q) => {
      const body = hex('#e8e6df')
      const cap = hex(['#3a6ab8', '#c23a32', '#2a2a30'][((v % 3) + 3) % 3]!)
      q.rect(3, 17, 10, 3, dim(body, 0.82))
      q.rect(3, 17, 10, 1, body)
      q.rect(4, 6, 8, 11, body)
      q.rect(4, 6, 2, 11, lit(body, 1.1))
      q.rect(10, 6, 2, 11, dim(body, 0.8))
      q.rect(1, 9, 3, 4, dim(body, 0.9))
      q.rect(12, 9, 3, 4, dim(body, 0.8))
      q.rect(0, 9, 1, 4, cap)
      q.rect(15, 9, 1, 4, dim(cap, 0.8))
      q.rect(6, 10, 4, 4, dim(body, 0.75))
      q.rect(6, 10, 4, 1, cap)
      q.rect(3, 5, 10, 2, dim(cap, 0.85))
      q.ellipse(8, 4.5, 4.5, 2.2, cap)
      q.set(6, 3, lit(cap, 1.4))
      q.set(7, 3, lit(cap, 1.2))
      q.rect(7, 1, 2, 2, dim(cap, 0.75))
    })
  }, { variants: 3 }),

  kind('trash_bins', 'Recology carts', [1, 1], [30, 30], (p) => {
    shadow(p, 15, 27, 15, 3)
    inked(p, (q) => {
      const carts = ['#2c2e33', '#2f63b0', '#3a8a3a'] as const
      carts.forEach((hc, i) => {
        const c = hex(hc)
        const x = 1 + i * 10
        q.poly([x, 11, x + 9, 11, x + 8, 27, x + 1, 27], c)
        q.vline(x + 1, 11, 26, lit(c, 1.15))
        q.vline(x + 7, 11, 26, dim(c, 0.75))
        q.rect(x, 6, 9, 5, lit(c, 1.12))
        q.rect(x, 10, 9, 1, dim(c, 0.65))
        q.rect(x + 1, 5, 7, 1, dim(c, 0.6))
        q.rect(x + 3, 15, 3, 3, i === 0 ? hex('#8a8c90') : hex('#f2f0ea'))
        q.rect(x + 1, 26, 2, 3, hex('#151518'))
        q.rect(x + 6, 26, 2, 3, hex('#151518'))
      })
    })
  }),

  kind('trash_can', 'City trash can', [1, 1], [22, 30], (p) => {
    shadow(p, 11, 27, 9, 2.5)
    inked(p, (q) => {
      const g = hex('#2f6b46')
      q.rect(3, 10, 16, 17, g)
      for (let x = 5; x < 18; x += 3) q.vline(x, 11, 25, lit(g, 1.12))
      q.rect(3, 10, 2, 17, lit(g, 1.2))
      q.rect(17, 10, 2, 17, dim(g, 0.72))
      q.rect(3, 18, 16, 2, dim(g, 0.75))
      q.rect(3, 26, 16, 1, dim(g, 0.6))
      q.ellipse(11, 9, 8.5, 4.5, dim(g, 0.85))
      q.ellipse(10, 7.5, 6, 2.5, lit(g, 1.1))
      q.rect(6, 9, 10, 3, hex('#141816'))
      q.text('SF', 7, 20, hex('#e8e6df'))
    })
  }),

  kind('bench', 'Bench', [2, 1], [64, 36], (p, _f, v) => {
    shadow(p, 32, 33, 29, 3)
    inked(p, (q) => {
      if (v % 2 === 0) {
        const wood = hex('#a8784a')
        for (let i = 0; i < 3; i++) {
          q.rect(6, 5 + i * 4, 52, 3, i === 0 ? lit(wood, 1.1) : wood)
          q.rect(6, 7 + i * 4, 52, 1, dim(wood, 0.72))
        }
        q.rect(6, 18, 52, 7, lit(wood, 1.12))
        for (let y = 20; y < 25; y += 2) q.hline(6, 57, y, dim(wood, 0.85))
        q.rect(6, 25, 52, 2, dim(wood, 0.7))
        for (const x of [3, 57]) {
          q.rect(x, 4, 4, 14, IRON)
          q.rect(x - 1, 15, 6, 3, IRON)
          q.rect(x, 18, 4, 15, IRON)
          q.rect(x - 1, 31, 6, 2, IRON)
          q.set(x, 6, lit(IRON, 1.6))
        }
        q.rect(10, 27, 2, 6, IRON)
        q.rect(52, 27, 2, 6, IRON)
      } else {
        const stone = hex('#b6b1a6')
        const wood = hex('#b8874f')
        q.rect(4, 22, 56, 11, stone)
        q.rect(4, 22, 56, 1, lit(stone, 1.15))
        q.rect(4, 32, 56, 1, dim(stone, 0.7))
        q.noise(4, 23, 56, 9, 0.12, 5)
        q.rect(2, 13, 60, 8, lit(wood, 1.1))
        for (let x = 2; x < 62; x += 6) q.vline(x, 13, 20, dim(wood, 0.8))
        q.rect(2, 20, 60, 2, dim(wood, 0.7))
        q.rect(30, 24, 4, 7, dim(stone, 0.85))
      }
    })
  }, { variants: 2, use: 'sit' }),

  kind('picnic_table', 'Picnic table', [2, 2], [64, 64], (p) => {
    shadow(p, 32, 54, 30, 8, 55)
    inked(p, (q) => {
      const wood = hex('#a9784a')
      q.rect(8, 8, 48, 5, lit(wood, 1.12))
      q.rect(8, 13, 48, 2, dim(wood, 0.7))
      q.rect(12, 15, 3, 4, dim(wood, 0.6))
      q.rect(49, 15, 3, 4, dim(wood, 0.6))
      q.rect(4, 18, 56, 20, wood)
      for (let i = 0; i < 4; i++) {
        q.rect(4, 18 + i * 5, 56, 1, lit(wood, 1.18))
        q.rect(4, 22 + i * 5, 56, 1, dim(wood, 0.72))
      }
      q.noise(4, 18, 56, 20, 0.1, 3)
      q.rect(4, 38, 56, 3, dim(wood, 0.7))
      for (const x of [10, 51]) {
        q.line(x, 41, x - 3, 56, dim(wood, 0.62))
        q.line(x + 1, 41, x - 2, 56, dim(wood, 0.62))
        q.line(x + 2, 41, x + 5, 56, dim(wood, 0.55))
      }
      q.rect(8, 46, 48, 5, lit(wood, 1.1))
      q.rect(8, 46, 48, 1, lit(wood, 1.25))
      q.rect(8, 51, 48, 2, dim(wood, 0.68))
      q.rect(12, 53, 3, 7, dim(wood, 0.6))
      q.rect(49, 53, 3, 7, dim(wood, 0.6))
    })
  }, { use: 'sit' }),

  kind('bus_shelter', 'Muni shelter', [3, 1], [96, 72], (p) => {
    p.rect(2, 66, 92, 5, rgb(0, 0, 0, 60))
    // bench and back glass
    const glass = withAlpha(hex('#a8d0e0'), 150)
    p.rect(6, 18, 84, 46, glass)
    for (let i = 0; i < 6; i++) p.line(10 + i * 14, 60, 22 + i * 14, 22, withAlpha(hex('#ffffff'), 90))
    inked(p, (q) => {
      for (const x of [5, 33, 61, 89]) q.rect(x, 16, 2, 50, STEEL)
      q.hline(6, 89, 40, dim(STEEL, 0.8))
      q.rect(20, 50, 36, 4, hex('#9aa0a8'))
      q.rect(20, 54, 36, 1, dim(STEEL, 0.6))
      q.rect(22, 55, 2, 9, IRON)
      q.rect(52, 55, 2, 9, IRON)
      // the ad panel, lit
      q.rect(62, 20, 26, 38, hex('#22242a'))
      shelterAd(q)
      // arrival sign hanging under the roof
      q.rect(30, 20, 26, 9, hex('#121214'))
      q.rect(42, 17, 2, 3, IRON)
      shelterSign(q)
      // roof and its Muni fascia
      q.rect(1, 3, 94, 9, hex('#c8ccd0'))
      q.rect(1, 3, 94, 1, hex('#eef0f2'))
      q.rect(1, 12, 94, 6, MUNI_RED)
      q.rect(1, 17, 94, 1, dim(MUNI_RED, 0.6))
      q.text('MUNI', 5, 12, hex('#ffffff'))
      q.text('38 GEARY', 60, 12, hex('#ffe9c0'))
    })
  }, {
    use: 'transit',
    light: { radius: 2, color: rgb(200, 220, 255), at: [75, 40] },
    glow: (p) => {
      shelterAd(p)
      shelterSign(p)
    },
  }),

  kind('bart_entrance', 'BART entrance', [2, 2], [64, 72], (p) => {
    const granite = hex('#a6a29a')
    // the pit: a deep back wall, then treads stepping down toward it
    p.rect(17, 10, 44, 60, granite)
    p.rect(20, 12, 38, 14, hex('#3e4046'))
    p.rect(20, 12, 38, 2, hex('#2a2c30'))
    p.rect(24, 15, 30, 7, hex('#1b3d78'))
    p.text('BART', 31, 16, hex('#f4f4f0'))
    for (let i = 0; i < 11; i++) {
      const y = 26 + i * 4
      const t = i / 10
      const tread = mix(hex('#4a4c50'), hex('#b8b4aa'), t)
      p.rect(20, y, 38, 3, tread)
      p.rect(20, y + 3, 38, 1, mix(hex('#26282c'), hex('#7a7670'), t))
      p.set(21, y, hex('#e0b040'))
      p.set(56, y, hex('#e0b040'))
    }
    p.rect(20, 26, 2, 44, withAlpha(hex('#2a2c30'), 120))
    p.rect(56, 26, 2, 44, withAlpha(hex('#2a2c30'), 160))
    p.rect(17, 10, 3, 60, lit(granite, 1.1))
    p.rect(58, 10, 3, 60, dim(granite, 0.85))
    p.rect(17, 9, 44, 3, lit(granite, 1.15))
    inked(p, (q) => {
      // railings on the sides and back
      const rail = hex('#b8bec6')
      q.hline(18, 60, 2, rail)
      for (let x = 18; x <= 60; x += 7) q.vline(x, 2, 9, dim(rail, 0.8))
      for (const x of [18, 60]) {
        q.vline(x, 2, 60, rail)
        for (let y = 16; y <= 64; y += 12) q.vline(x, y - 8, y, dim(rail, 0.75))
      }
      // the blue pillar sign
      shadow(q, 8, 70, 6, 1.5, 0)
      q.rect(5, 30, 6, 40, hex('#1f5fa8'))
      q.rect(5, 30, 2, 40, lit(hex('#1f5fa8'), 1.2))
      q.rect(0, 16, 16, 15, hex('#1f5fa8'))
      q.rect(0, 16, 16, 2, lit(hex('#1f5fa8'), 1.25))
      q.text('BART', 0, 21, hex('#ffffff'))
      q.rect(2, 27, 12, 2, hex('#2fc0d8'))
      q.rect(3, 68, 10, 2, dim(hex('#1f5fa8'), 0.6))
    })
    shadow(p, 8, 70, 7, 2)
  }, { use: 'transit' }),

  kind('muni_stop_sign', 'Muni stop', [1, 1], [20, 64], (p) => {
    shadow(p, 10, 62, 5, 2)
    inked(p, (q) => {
      q.rect(9, 20, 3, 43, hex('#8a8e94'))
      q.vline(9, 20, 62, hex('#b8bcc2'))
      q.rect(9, 40, 3, 7, hex('#f0c53a'))
      q.set(9, 40, hex('#fff0a0'))
      q.rect(1, 3, 18, 18, hex('#f4f2ea'))
      q.rect(1, 3, 18, 8, MUNI_RED)
      q.text('MUNI', 3, 4, hex('#ffffff'))
      q.text('38 5', 3, 13, hex('#1f1f24'))
      q.rect(1, 20, 18, 1, dim(hex('#f4f2ea'), 0.7))
    })
  }),

  kind('bike_dock', 'Bay Wheelz dock', [3, 1], [96, 44], (p) => {
    p.rect(14, 37, 80, 5, rgb(0, 0, 0, 55))
    for (const cx of [36, 58, 80]) shadow(p, cx, 39, 12, 2.5)
    inked(p, (q) => {
      const teal = hex('#1fa39c')
      q.rect(22, 30, 72, 5, hex('#8a9098'))
      q.rect(22, 30, 72, 2, hex('#a8aeb6'))
      q.rect(22, 34, 72, 1, hex('#4a4e54'))
      for (const cx of [36, 58, 80]) dockPost(q, cx)
      // the kiosk
      q.rect(3, 4, 13, 36, hex('#3a3e44'))
      q.rect(3, 4, 13, 7, teal)
      q.text('BW', 6, 5, hex('#ffffff'))
      q.rect(5, 13, 9, 8, hex('#10181c'))
      kioskScreen(q)
      q.rect(5, 24, 9, 10, hex('#e8e6df'))
      for (let y = 26; y < 33; y += 2) q.hline(6, 12, y, hex('#9aa0a8'))
      q.rect(3, 4, 1, 36, hex('#5a5e66'))
      for (const cx of [36, 58, 80]) dockBike(q, cx)
    })
  }, { use: 'ride', glow: (p) => kioskScreen(p) }),

  kind('lemon_scooter', 'Lemon scooter', [1, 1], [26, 30], (p) => {
    shadow(p, 13, 27, 11, 2.5)
    inked(p, (q) => {
      const lime = hex('#c8dc3a')
      q.line(19, 4, 21, 20, lime)
      q.line(20, 4, 22, 20, dim(lime, 0.75))
      q.rect(15, 3, 9, 2, hex('#1e1e22'))
      q.rect(14, 3, 2, 2, hex('#3a3c42'))
      q.set(21, 7, hex('#fffbe0'))
      q.rect(2, 20, 21, 6, hex('#2a2c30'))
      q.rect(2, 20, 21, 1, hex('#4a4c52'))
      q.text('LEMON', 3, 21, lime)
      q.rect(2, 25, 21, 2, lime)
      q.rect(2, 26, 21, 1, dim(lime, 0.7))
      q.disc(4.5, 27.5, 2.5, hex('#18181c'))
      q.disc(21.5, 27.5, 2.5, hex('#18181c'))
      q.set(4, 27, hex('#8a8c90'))
      q.set(21, 27, hex('#8a8c90'))
      q.line(10, 27, 8, 29, hex('#3a3c42'))
    })
  }, { use: 'ride', solid: false }),

  kind('billboard', 'Billboard', [4, 1], [128, 120], (p, _f, v) => {
    shadow(p, 64, 116, 44, 3.5, 55)
    inked(p, (q) => {
      const steel = hex('#6a7078')
      for (const x of [36, 86]) {
        q.rect(x, 60, 7, 58, steel)
        q.rect(x, 60, 2, 58, lit(steel, 1.25))
        q.rect(x + 5, 60, 2, 58, dim(steel, 0.7))
        q.rect(x - 2, 114, 11, 4, dim(steel, 0.8))
      }
      q.rect(30, 80, 64, 3, dim(steel, 0.85))
      q.rect(2, 2, 124, 58, hex('#2a2c34'))
      q.rect(2, 2, 124, 1, hex('#4a4e58'))
      paintAd(q, v)
      // catwalk and uplights
      q.rect(4, 60, 120, 3, hex('#3a3c42'))
      for (let x = 6; x < 124; x += 3) q.set(x, 61, hex('#5a5e66'))
      for (const x of [22, 64, 106]) {
        q.rect(x - 1, 63, 2, 4, steel)
        billboardLamp(q, x)
      }
    })
  }, {
    variants: ADS.length,
    light: { radius: 3, color: rgb(255, 236, 200), at: [64, 40] },
    glow: (p, _f, v) => {
      paintAd(p, v)
      for (const x of [22, 64, 106]) billboardLamp(p, x)
    },
  }),

  kind('sign_board', 'Park sign', [2, 1], [64, 56], (p, _f, v) => {
    shadow(p, 32, 53, 27, 3)
    inked(p, (q) => {
      const wood = hex('#7a5232')
      q.rect(9, 30, 5, 24, dim(wood, 0.8))
      q.rect(50, 30, 5, 24, dim(wood, 0.8))
      q.vline(9, 30, 53, wood)
      q.vline(50, 30, 53, wood)
      q.rect(2, 3, 60, 3, lit(wood, 1.2))
      q.rect(2, 6, 60, 28, wood)
      q.stroke(2, 6, 60, 28, dim(wood, 0.62))
      q.stroke(4, 8, 56, 24, lit(wood, 1.1))
      for (let y = 12; y < 32; y += 6) q.hline(5, 58, y, dim(wood, 0.92))
      const name = PARK_SIGNS[((v % PARK_SIGNS.length) + PARK_SIGNS.length) % PARK_SIGNS.length]!
      const lines = wrap(name, 13)
      const cream = hex('#f0e2b8')
      const y0 = lines.length === 1 ? 13 : 10
      lines.forEach((l, i) => ctext(q, l, 32, y0 + i * 7, cream))
      ctext(q, 'REC + PARK', 32, 25, hex('#c8a878'))
    })
  }, { variants: PARK_SIGNS.length }),
]

function lampGlobe(p: Pix): void {
  p.ellipse(10, 9.5, 4.5, 5, hex('#ffeeb0'))
  p.ellipse(9, 8.5, 2, 2.5, hex('#fffbe8'))
  p.rect(6, 13, 8, 1, hex('#e8c070'))
}

function shelterAd(p: Pix): void {
  p.gradV(63, 21, 24, 36, hex('#ff7a59'), hex('#c8406a'), 3)
  p.text('SHIP', 67, 25, hex('#ffffff'))
  p.text('IT', 71, 32, hex('#ffffff'))
  p.disc(75, 46, 5, hex('#ffe08a'))
  p.rect(73, 44, 1, 2, hex('#1f1f24'))
  p.rect(77, 44, 1, 2, hex('#1f1f24'))
  p.hline(73, 77, 48, hex('#1f1f24'))
}

function shelterSign(p: Pix): void {
  p.text('47 MIN', 32, 22, hex('#ffb03a'))
}

function kioskScreen(p: Pix): void {
  p.rect(6, 14, 7, 6, hex('#3ac8c0'))
  p.rect(7, 15, 3, 1, hex('#e8fffc'))
  p.rect(7, 17, 5, 1, hex('#a8f0ea'))
}

function billboardLamp(p: Pix, x: number): void {
  p.rect(x - 3, 65, 6, 3, hex('#2a2c30'))
  p.rect(x - 2, 64, 4, 1, hex('#fff6d0'))
}

// ---------------------------------------------------------------- parks, plazas and food

const WATER = hex('#4a8ab8')
const GRANITE = hex('#b0aaa0')

function fountainWater(p: Pix, f: number): void {
  const spray = hex('#d8f0ff')
  const fall = hex('#a8d8f4')
  // jet and droplets above the top bowl
  p.rect(31, 4, 2, 12, spray)
  for (let i = 0; i < 6; i++) {
    const t = ((i * 5 + f * 3) % 12) / 12
    const side = i % 2 ? 1 : -1
    p.set(Math.round(32 + side * (2 + t * 8)), Math.round(6 + t * t * 14), spray)
  }
  // sheets falling from the upper bowl
  for (let x = 23; x <= 41; x++) {
    if (x > 27 && x < 37) continue
    for (let y = 23; y < 40; y++) if ((y + f * 2 + x) % 5 !== 0) p.set(x, y, withAlpha(fall, 200))
  }
}

function fountain(p: Pix, f: number): void {
  shadow(p, 32, 56, 30, 7, 50)
  p.ellipse(32, 47, 30, 13, dim(GRANITE, 0.72))
  p.ellipse(32, 44, 30, 13, GRANITE)
  p.ellipse(32, 43.5, 30, 12.5, lit(GRANITE, 1.08))
  p.ellipse(32, 44, 26, 10, WATER)
  p.ellipse(31, 42, 20, 6, lit(WATER, 1.08))
  const r = 6 + ((f % 4) * 4)
  ring(p, 32, 43, r, r * 0.4, withAlpha(hex('#d8f0ff'), 150), 0.82)
  ring(p, 32, 43, ((r + 8) % 22) + 4, (((r + 8) % 22) + 4) * 0.4, withAlpha(hex('#d8f0ff'), 110), 0.86)
  // pedestal and the upper bowl
  p.rect(29, 22, 6, 22, GRANITE)
  p.rect(29, 22, 2, 22, lit(GRANITE, 1.15))
  p.rect(33, 22, 2, 22, dim(GRANITE, 0.75))
  p.ellipse(32, 23, 10, 3.5, dim(GRANITE, 0.8))
  p.ellipse(32, 21.5, 10, 3, GRANITE)
  p.ellipse(32, 21.5, 8, 2, WATER)
  p.rect(30, 14, 4, 7, GRANITE)
  p.rect(30, 14, 1, 7, lit(GRANITE, 1.15))
  fountainWater(p, f)
}

function bronzeFigure(p: Pix): void {
  const br = hex('#4f7a6a')
  const L = lit(br, 1.25)
  const D = dim(br, 0.7)
  // legs and coat
  p.rect(13, 34, 3, 8, D)
  p.rect(17, 34, 3, 8, br)
  p.poly([11, 34, 22, 34, 20, 20, 13, 20], br)
  p.vline(13, 21, 33, L)
  p.vline(20, 21, 33, D)
  // the raised arm, holding a torch, and the other at the side
  p.line(20, 21, 24, 12, br)
  p.line(21, 21, 25, 12, D)
  p.rect(23, 8, 3, 4, hex('#8a7040'))
  p.rect(23, 6, 3, 2, hex('#c8a050'))
  p.line(12, 21, 10, 30, br)
  // head
  p.disc(16.5, 16, 3, br)
  p.set(15, 14, L)
  p.set(16, 14, L)
  p.rect(14, 19, 5, 1, D)
}

function truckWheel(p: Pix, cx: number, cy: number): void {
  p.disc(cx, cy, 6, hex('#1a1a1e'))
  p.disc(cx, cy, 3, hex('#8a8e94'))
  p.set(cx - 1, cy - 1, hex('#c8ccd0'))
  p.set(cx, cy, hex('#3a3c42'))
}

const FOOD_TRUCKS = [
  { body: '#e8742a', trim: '#f0c53a', awn: '#c0362c', sign: 'TACOS', menu: ['ASADA', 'PASTOR', 'VEG'] },
  { body: '#f0a8c8', trim: '#8a5ac8', awn: '#ffffff', sign: 'BOBA', menu: ['TARO', 'MATCHA', 'MANGO'] },
  { body: '#6a4632', trim: '#f0e2c8', awn: '#3a7a5a', sign: 'COFFEE', menu: ['DRIP', 'OAT', 'COLD'] },
] as const

const PARKS: ObjectKind[] = [
  kind('fountain', 'Fountain', [2, 2], [64, 64], (p, f) => fountain(p, f), { frames: 4, fps: 6 }),

  kind('statue', 'Statue', [1, 1], [32, 64], (p) => {
    shadow(p, 16, 61, 13, 3)
    inked(p, (q) => {
      box(q, 5, 40, 22, 22, 5, GRANITE)
      q.rect(5, 45, 2, 17, lit(GRANITE, 1.08))
      q.rect(4, 58, 24, 4, dim(GRANITE, 0.85))
      q.rect(4, 58, 24, 1, GRANITE)
      q.rect(10, 48, 12, 6, hex('#8a6a3a'))
      q.hline(11, 20, 50, hex('#c8a050'))
      q.hline(11, 18, 52, hex('#c8a050'))
      bronzeFigure(q)
    })
  }),

  kind('parklet', 'Parklet', [3, 1], [96, 48], (p) => {
    p.rect(2, 44, 92, 4, rgb(0, 0, 0, 65))
    inked(p, (q) => {
      const wood = hex('#b48654')
      q.rect(2, 14, 92, 26, wood)
      for (let x = 2; x < 94; x += 4) q.vline(x, 14, 39, dim(wood, 0.84))
      q.noise(2, 14, 92, 26, 0.1, 21)
      q.rect(2, 40, 92, 5, dim(wood, 0.66))
      for (let x = 4; x < 94; x += 8) q.vline(x, 40, 44, dim(wood, 0.52))
      // planters along the back and the ends
      const box_ = hex('#5a5e62')
      q.rect(2, 8, 92, 8, box_)
      q.rect(2, 8, 92, 1, lit(box_, 1.25))
      foliage(q, 24, 6, 20, 5, hex('#5c8c3c'), 121, 3)
      foliage(q, 72, 6, 20, 5, hex('#6a9a3a'), 122, 3)
      for (const x of [2, 86]) {
        q.rect(x, 16, 8, 24, box_)
        q.rect(x, 16, 1, 24, lit(box_, 1.25))
        foliage(q, x + 4, 22, 4, 6, hex('#4f8a4a'), 123 + x, 2.5)
      }
      for (const [x, y] of [[16, 12], [40, 10], [62, 12], [80, 10]] as const) {
        q.rect(x, y, 2, 2, hex('#e85a7a'))
        q.set(x, y, hex('#ffb0c0'))
      }
      // the bench along the back and a cafe table with two stools
      q.rect(12, 18, 72, 4, lit(wood, 1.15))
      q.rect(12, 22, 72, 2, dim(wood, 0.62))
      q.ellipse(48, 31, 6, 3, hex('#3a3c42'))
      q.ellipse(48, 30.5, 6, 2.5, hex('#5a5e66'))
      q.rect(47, 33, 2, 5, hex('#2a2c30'))
      for (const x of [36, 60]) {
        q.ellipse(x, 33, 3, 1.6, hex('#c8a060'))
        q.rect(x - 1, 34, 2, 4, hex('#2a2c30'))
      }
    })
  }, { use: 'sit' }),

  kind('planter', 'Planter', [1, 1], [32, 32], (p) => {
    shadow(p, 16, 29, 14, 3)
    inked(p, (q) => {
      const wood = hex('#9a6c44')
      q.rect(4, 14, 24, 4, hex('#4a3426'))
      q.rect(3, 13, 26, 1, lit(wood, 1.2))
      q.rect(3, 18, 26, 11, wood)
      for (let y = 20; y < 29; y += 3) q.hline(3, 28, y, dim(wood, 0.8))
      q.rect(3, 18, 1, 11, lit(wood, 1.15))
      q.rect(28, 18, 1, 11, dim(wood, 0.7))
      foliage(q, 16, 10, 11, 7, hex('#5c8c3c'), 131, 3)
      for (const [x, y] of [[10, 7], [19, 5], [22, 11], [13, 12]] as const) {
        q.rect(x, y, 2, 2, hex('#f0c53a'))
        q.set(x, y, hex('#fff0a0'))
      }
    })
  }),

  kind('food_truck', 'Food truck', [3, 2], [96, 80], (p, _f, v) => {
    const t = FOOD_TRUCKS[((v % 3) + 3) % 3]!
    const body = hex(t.body)
    const trim = hex(t.trim)
    shadow(p, 48, 75, 44, 5)
    inked(p, (q) => {
      // the cab
      q.poly([4, 70, 4, 40, 10, 28, 30, 28, 30, 70], body)
      q.poly([7, 42, 12, 31, 26, 31, 26, 42], hex('#2a3a4a'))
      q.line(9, 41, 15, 32, hex('#6a8aa8'))
      q.rect(4, 40, 2, 30, lit(body, 1.15))
      q.rect(2, 62, 6, 4, hex('#c8ccd0'))
      q.rect(4, 48, 3, 2, hex('#fff6d0'))
      // the box and its roof
      q.rect(28, 12, 66, 58, body)
      q.rect(28, 8, 66, 5, lit(body, 1.2))
      q.rect(28, 12, 66, 1, dim(body, 0.75))
      q.rect(28, 12, 2, 58, lit(body, 1.1))
      q.rect(92, 12, 2, 58, dim(body, 0.7))
      q.rect(28, 56, 66, 3, trim)
      q.rect(28, 66, 66, 4, dim(body, 0.6))
      // sign on the roof
      q.rect(40, 0, 44, 9, hex('#1f1f24'))
      q.rect(41, 1, 42, 7, trim)
      ctext(q, t.sign, 62, 2, hex('#1f1f24'))
      // serving window, awning propped up, counter
      q.rect(36, 24, 36, 20, hex('#2a2024'))
      q.rect(36, 24, 36, 3, hex('#4a3a3a'))
      q.rect(40, 30, 6, 5, hex('#c8c2b5'))
      q.rect(50, 28, 4, 8, hex('#8a8e94'))
      q.rect(58, 31, 10, 3, hex('#e8e6df'))
      q.poly([34, 16, 74, 16, 78, 24, 30, 24], hex(t.awn))
      for (let x = 34; x < 76; x += 6) q.poly([x, 16, x + 3, 16, x + 4, 24, x + 1, 24], dim(hex(t.awn), 0.78))
      q.rect(34, 44, 40, 3, hex('#c8ccd0'))
      q.rect(34, 47, 40, 1, hex('#6a6e74'))
      for (const [x, c] of [[42, '#f4f2ea'], [56, '#f4f2ea']] as const) {
        q.rect(x, 41, 4, 3, hex(c))
        q.set(x + 1, 41, trim)
      }
      // menu board beside the window
      q.rect(76, 22, 14, 24, hex('#1f2a24'))
      t.menu.forEach((m, i) => q.text(m.slice(0, 3), 77, 24 + i * 7, hex('#f4f2ea')))
      truckWheel(q, 18, 70)
      truckWheel(q, 78, 70)
    })
  }, { variants: 3, use: 'shop' }),

  kind('tent_event', 'Event tent', [3, 3], [96, 88], (p, _f, v) => {
    const stripe = hex(['#c0362c', '#2f63b0', '#1fa39c'][((v % 3) + 3) % 3]!)
    const white = hex('#f4f2ea')
    shadow(p, 48, 82, 44, 6, 55)
    inked(p, (q) => {
      // back legs, the table under the tent, then front legs
      for (const x of [12, 83]) q.rect(x, 38, 2, 34, hex('#8a8e94'))
      q.rect(26, 58, 44, 4, white)
      q.rect(26, 62, 44, 12, dim(white, 0.9))
      q.rect(26, 62, 44, 1, dim(white, 0.75))
      q.rect(30, 64, 36, 7, stripe)
      ctext(q, 'DEMO DAY', 48, 65, white)
      q.rect(34, 54, 10, 5, hex('#3a3c42'))
      q.rect(35, 55, 8, 3, hex('#7ab8e8'))
      q.rect(52, 55, 6, 4, hex('#f0c53a'))
      q.rect(60, 56, 4, 3, hex('#e85a7a'))
      for (const x of [3, 92]) {
        q.rect(x, 46, 2, 38, hex('#a8aeb6'))
        q.rect(x - 1, 83, 4, 2, hex('#5a5e66'))
      }
      // roof: three visible slopes, then the striped valance
      q.poly([2, 40, 10, 18, 48, 4], dim(white, 0.86))
      q.poly([94, 40, 86, 18, 48, 4], dim(white, 0.74))
      q.poly([2, 40, 94, 40, 48, 4], white)
      q.line(48, 4, 48, 40, dim(white, 0.9))
      q.line(48, 4, 26, 40, dim(white, 0.94))
      q.line(48, 4, 70, 40, dim(white, 0.94))
      q.rect(2, 40, 92, 7, white)
      for (let x = 2; x < 94; x += 8) {
        q.rect(x, 40, 4, 7, stripe)
        q.set(x + 1, 47, stripe)
        q.set(x + 2, 47, stripe)
      }
      q.rect(2, 40, 92, 1, dim(white, 0.8))
      q.disc(48, 4, 1.5, stripe)
    })
  }, { variants: 3 }),

  kind('telescope', 'Coin telescope', [1, 1], [24, 44], (p) => {
    shadow(p, 12, 41, 7, 2)
    inked(p, (q) => {
      const c = hex('#3a6a6a')
      q.rect(10, 22, 4, 18, dim(c, 0.85))
      q.vline(10, 22, 39, lit(c, 1.2))
      q.rect(6, 38, 12, 3, dim(c, 0.7))
      q.rect(6, 38, 12, 1, c)
      // the binocular head in profile: eyepiece hood on the left, lens barrels pointing out to sea
      q.ellipse(12, 12, 8, 6, c)
      q.ellipse(11, 10, 6, 3, lit(c, 1.2))
      q.rect(4, 15, 16, 2, dim(c, 0.72))
      q.rect(19, 8, 4, 8, dim(c, 0.85))
      q.rect(22, 8, 1, 8, hex('#1a1a1e'))
      q.rect(20, 9, 1, 2, hex('#8ac8e8'))
      q.rect(1, 8, 4, 6, hex('#1a1a1e'))
      q.rect(6, 4, 11, 3, dim(c, 0.6))
      q.rect(12, 18, 4, 4, dim(c, 0.8))
      q.rect(14, 26, 4, 5, hex('#5a5e66'))
      q.rect(15, 27, 2, 1, hex('#c8a050'))
    })
  }, { use: 'look' }),

  kind('bonfire_ring', 'Fire ring', [1, 1], [32, 40], (p, f) => {
    shadow(p, 16, 36, 15, 3.5)
    const conc = hex('#b8b2a6')
    p.ellipse(16, 33, 14, 6, dim(conc, 0.72))
    p.ellipse(16, 31, 14, 6, conc)
    p.ellipse(16, 30.5, 14, 5.5, lit(conc, 1.06))
    p.ellipse(16, 31, 10.5, 4, hex('#3a3230'))
    p.noise(6, 28, 20, 6, 0.3, 4)
    for (const [x0, y0, x1, y1] of [[8, 33, 22, 28], [10, 28, 24, 33], [16, 27, 16, 34]] as const) {
      p.line(x0, y0, x1, y1, hex('#6a4a32'))
      p.line(x0, y0 + 1, x1, y1 + 1, hex('#3e2a1e'))
    }
    flames(p, f)
  }, { frames: 4, fps: 8, light: { radius: 4, color: rgb(255, 140, 60), at: [16, 24] }, glow: (p, f) => flames(p, f) }),
]

function flames(p: Pix, f: number): void {
  const r = rng(200 + (f % 4))
  const tongues: [number, number, number][] = [[16, 9, 5], [12, 15, 3.5], [20, 14, 3.5], [9, 20, 2.5], [23, 19, 2.5]]
  for (const [x, top, w] of tongues) {
    const sway = Math.round(r() * 2 - 1)
    const tip = top + Math.round(r() * 3)
    p.poly([x - w, 31, x + w, 31, x + sway, tip], hex('#e8501e'))
    p.poly([x - w * 0.6, 31, x + w * 0.6, 31, x + sway, tip + 4], hex('#ff9a2a'))
    p.poly([x - w * 0.3, 31, x + w * 0.3, 31, x + sway, tip + 9], hex('#ffe07a'))
  }
  for (let i = 0; i < 4; i++) p.set(Math.round(8 + r() * 16), Math.round(2 + r() * 8), hex('#ffb04a'))
}

// ---------------------------------------------------------------- waterfront

const CONTAINERS = [
  ['#b8402f', 'FOGLINE'],
  ['#2f6ab0', 'BAYLINE'],
  ['#3a8a5a', 'PACIFICA'],
  ['#d8a03a', 'TIDEWAY'],
  ['#7a7f88', 'SHIPIT'],
  ['#e07a2a', 'CONTAINR'],
] as const

function seaLion(p: Pix, x: number, y: number, flip: boolean, pose: number, wet: boolean): void {
  const c = hex(wet ? '#4a3426' : '#7a5638')
  const s = flip ? -1 : 1
  // a body thick at the shoulders, tapering to the hind flippers
  p.ellipse(x - s * 2, y, 6.5, 3.8, dim(c, 0.8))
  p.ellipse(x + s * 5, y + 0.5, 5, 2.6, dim(c, 0.8))
  p.ellipse(x - s * 2.5, y - 0.8, 6, 3, c)
  p.ellipse(x + s * 4.5, y, 4.5, 2, c)
  p.hline(x - 6, x + 5, y - 3, lit(c, 1.2))
  p.poly([x + s * 9, y, x + s * 13, y - 2, x + s * 13, y + 2], dim(c, 0.65))
  p.poly([x - s * 3, y + 2, x - s * 1, y + 5, x + s * 2, y + 2], dim(c, 0.7))
  const hx = x - s * 9
  if (pose === 0) {
    p.ellipse(hx, y, 3.4, 2.6, c)
    p.rect(hx - s * 3 - (s > 0 ? 1 : 0), y, 2, 2, dim(c, 0.85))
    p.set(hx - s, y - 1, hex('#1a1414'))
  } else {
    // neck up, snout to the sky; an open mouth when barking
    p.poly([x - s * 4, y - 3, x - s * 8, y - 8, x - s * 10, y - 6, x - s * 7, y + 1], c)
    p.ellipse(hx, y - 8, 3, 2.6, c)
    p.set(hx - s, y - 9, hex('#1a1414'))
    p.rect(hx - s * 3 - (s > 0 ? 1 : 0), y - 11, 2, 3, dim(c, 0.9))
    if (pose === 2) {
      p.set(hx - s * 4, y - 12, dim(c, 0.9))
      p.set(hx - s * 4, y - 10, hex('#e87a7a'))
    }
  }
}

function fishingBoat(p: Pix, dy: number): void {
  const white = hex('#e8e6df')
  const blue = hex('#2f5f9a')
  p.poly([4, 34 + dy, 92, 40 + dy, 90, 54 + dy, 82, 58 + dy, 20, 58 + dy], white)
  p.poly([4, 34 + dy, 92, 40 + dy, 92, 43 + dy, 5, 37 + dy], blue)
  p.poly([10, 50 + dy, 90, 52 + dy, 82, 58 + dy, 20, 58 + dy], hex('#b8402f'))
  p.line(5, 38 + dy, 91, 44 + dy, lit(white, 1.1))
  p.text('NORA K', 16, 44 + dy, blue)
  // deck house
  box(p, 52, 22 + dy, 22, 19, 3, white)
  p.rect(54, 27 + dy, 5, 5, hex('#2a3a4a'))
  p.rect(61, 27 + dy, 5, 5, hex('#2a3a4a'))
  p.set(54, 27 + dy, hex('#8ac8e8'))
  p.set(61, 27 + dy, hex('#8ac8e8'))
  p.rect(68, 26 + dy, 4, 12, dim(white, 0.85))
  // mast, booms and rigging
  const steel = hex('#5a5e66')
  p.rect(40, 4 + dy, 2, 34, steel)
  p.rect(36, 10 + dy, 10, 1, steel)
  p.line(41, 6 + dy, 6, 34 + dy, withAlpha(hex('#c8ccd0'), 200))
  p.line(41, 6 + dy, 90, 38 + dy, withAlpha(hex('#c8ccd0'), 200))
  p.line(40, 12 + dy, 20, 4 + dy, steel)
  p.line(42, 12 + dy, 62, 4 + dy, steel)
  // nets and floats on deck
  p.ellipse(30, 38 + dy, 8, 3, hex('#3a7a5a'))
  for (const x of [24, 29, 34]) p.disc(x, 36 + dy, 1.5, hex('#f07a2a'))
  p.rect(78, 34 + dy, 8, 4, hex('#c8a060'))
}

const WATERFRONT: ObjectKind[] = [
  kind('port_crane', 'Container crane', [3, 2], [160, 220], (p) => {
    shadow(p, 80, 214, 70, 5, 55)
    inked(p, (q) => {
      const w = hex('#d8d6d0')
      const red = hex('#c0362c')
      const back = dim(w, 0.7)
      // back legs and stays, darker and higher up
      for (const x of [46, 126]) q.rect(x, 56, 4, 140, back)
      q.rect(46, 112, 84, 4, back)
      // boom: a truss from the water side to the back
      q.rect(0, 52, 160, 3, w)
      q.rect(0, 64, 160, 3, dim(w, 0.8))
      for (let x = 0; x < 158; x += 8) {
        q.line(x, 54, x + 4, 64, dim(w, 0.85))
        q.line(x + 4, 64, x + 8, 54, dim(w, 0.85))
      }
      q.rect(0, 52, 6, 15, red)
      // the apex and its stays
      q.line(76, 6, 40, 52, w)
      q.line(77, 6, 41, 52, dim(w, 0.8))
      q.line(84, 6, 120, 52, w)
      q.line(85, 6, 121, 52, dim(w, 0.8))
      q.rect(76, 4, 9, 4, red)
      q.line(78, 6, 2, 52, withAlpha(hex('#8a8e94'), 220))
      q.line(82, 6, 158, 52, withAlpha(hex('#8a8e94'), 220))
      // front legs, portal beams, braces
      for (const x of [36, 116]) {
        q.rect(x, 67, 7, 139, w)
        q.rect(x, 67, 2, 139, lit(w, 1.12))
        q.rect(x + 5, 67, 2, 139, dim(w, 0.75))
        q.rect(x - 8, 204, 23, 9, hex('#3a3c42'))
        for (let i = 0; i < 4; i++) q.disc(x - 4 + i * 5, 213, 2, hex('#1a1a1e'))
      }
      q.rect(36, 120, 87, 6, w)
      q.rect(36, 125, 87, 1, dim(w, 0.7))
      q.rect(36, 67, 87, 8, w)
      q.line(43, 75, 116, 120, dim(w, 0.82))
      q.line(116, 75, 43, 120, dim(w, 0.82))
      q.rect(36, 160, 7, 3, red)
      q.rect(116, 160, 7, 3, red)
      // machinery house on the back, trolley, cab and spreader over the water
      box(q, 98, 36, 46, 17, 4, w)
      q.rect(100, 44, 42, 2, red)
      q.text('PORT', 112, 47, dim(w, 0.5))
      q.rect(24, 67, 16, 5, hex('#5a5e66'))
      q.rect(26, 72, 10, 8, hex('#e8e6df'))
      q.rect(28, 74, 6, 4, hex('#2a3a4a'))
      q.vline(27, 80, 150, hex('#2a2c30'))
      q.vline(37, 72, 150, hex('#2a2c30'))
      q.rect(18, 150, 26, 4, hex('#f0c53a'))
      q.rect(18, 153, 26, 1, dim(hex('#f0c53a'), 0.7))
    })
  }, { glow: (p) => p.rect(79, 2, 3, 2, hex('#ff3a2a')) }),

  kind('shipping_container', 'Shipping container', [2, 1], [64, 40], (p, _f, v) => {
    const [hc, name] = CONTAINERS[((v % 6) + 6) % 6]!
    const c = hex(hc)
    p.rect(2, 36, 61, 4, rgb(0, 0, 0, 70))
    p.rect(1, 2, 62, 10, lit(c, 1.14))
    for (let x = 4; x < 62; x += 6) p.vline(x, 3, 10, lit(c, 1.05))
    p.rect(1, 12, 62, 25, c)
    for (let x = 5; x < 60; x += 3) {
      p.vline(x, 13, 35, lit(c, 1.12))
      p.vline(x + 1, 13, 35, dim(c, 0.82))
    }
    p.rect(1, 12, 62, 2, dim(c, 0.7))
    p.rect(1, 35, 62, 2, dim(c, 0.62))
    for (const x of [1, 60]) {
      p.rect(x, 2, 3, 35, dim(c, 0.72))
      p.rect(x, 2, 3, 3, hex('#3a3c42'))
      p.rect(x, 34, 3, 3, hex('#3a3c42'))
    }
    p.rect(8, 19, textWidth(name) + 4, 9, dim(c, 0.8))
    p.text(name, 10, 21, hex('#f4f2ea'))
    p.text(`${(v * 37 + 12) % 90}0${(v * 7) % 9}`, 44, 28, withAlpha(hex('#f4f2ea'), 200))
    p.rect(0, 1, 64, 1, dim(c, 0.6))
  }, { variants: 6 }),

  kind('sea_lions', 'Sea lions', [3, 2], [96, 48], (p, f) => {
    p.rect(4, 42, 88, 5, rgb(10, 20, 40, 80))
    const wood = hex('#8a7a62')
    p.rect(4, 14, 88, 25, wood)
    for (let y = 14; y < 39; y += 5) {
      p.hline(4, 91, y, lit(wood, 1.12))
      p.hline(4, 91, y + 4, dim(wood, 0.72))
    }
    p.noise(4, 14, 88, 25, 0.15, 13)
    p.rect(4, 39, 88, 4, dim(wood, 0.55))
    for (const x of [10, 48, 86]) p.rect(x, 39, 4, 4, hex('#2a2a2e'))
    p.rect(4, 39, 88, 1, hex('#c8c2b5'))
    const lions: [number, number, boolean, boolean][] = [[20, 28, false, true], [42, 22, true, false], [60, 32, false, false], [76, 22, true, true], [84, 34, true, false]]
    lions.forEach(([x, y, flip, wet], i) => {
      const phase = (f + i * 3) % 4
      const pose = i % 2 === 0 ? (phase === 0 ? 2 : phase === 1 ? 1 : 0) : phase === 2 ? 1 : phase === 3 ? 2 : 0
      const q = new Pix(p.w, p.h)
      shadow(q, x, y + 3, 10, 2, 60)
      p.blit(q, 0, 0)
      inked(p, (r) => seaLion(r, x, y, flip, pose, wet))
    })
  }, { frames: 4, fps: 3 }),

  kind('boat_fishing', 'Fishing boat', [3, 2], [96, 64], (p, f) => {
    const dy = f % 2
    p.ellipse(48, 59, 42, 4, rgb(10, 20, 40, 70))
    inked(p, (q) => fishingBoat(q, dy))
    for (let x = 10; x < 90; x += 9) p.hline(x + (f % 2) * 3, x + 4 + (f % 2) * 3, 61, withAlpha(hex('#d8f0ff'), 170))
  }, { frames: 2, fps: 1.5 }),

  kind('sailboat_moored', 'Moored sailboat', [2, 2], [56, 88], (p, f) => {
    const dy = f % 2
    p.ellipse(28, 83, 24, 3, rgb(10, 20, 40, 70))
    inked(p, (q) => {
      const white = hex('#f4f2ea')
      q.poly([2, 70 + dy, 54, 70 + dy, 48, 82 + dy, 10, 82 + dy], white)
      q.poly([2, 70 + dy, 54, 70 + dy, 53, 72 + dy, 3, 72 + dy], dim(white, 0.82))
      q.rect(9, 78 + dy, 40, 2, hex('#2f5f9a'))
      q.rect(18, 66 + dy, 16, 5, dim(white, 0.9))
      q.rect(20, 67 + dy, 3, 2, hex('#2a3a4a'))
      q.rect(26, 67 + dy, 3, 2, hex('#2a3a4a'))
      q.line(27, 3 + dy, 3, 70 + dy, withAlpha(hex('#b8bcc2'), 220))
      q.line(28, 3 + dy, 52, 70 + dy, withAlpha(hex('#b8bcc2'), 220))
      q.rect(27, 3 + dy, 2, 64, hex('#c8ccd0'))
      q.rect(14, 58 + dy, 26, 2, hex('#8a8e94'))
      q.poly([15, 54 + dy, 38, 56 + dy, 38, 59 + dy, 15, 59 + dy], hex('#2f5f9a'))
      q.hline(16, 37, 55 + dy, lit(hex('#2f5f9a'), 1.25))
      q.poly([29, 2 + dy, 35, 4 + dy, 29, 6 + dy], hex('#c0362c'))
    })
  }, { frames: 2, fps: 1 }),
]

// ---------------------------------------------------------------- animals

const DOGS = [
  { c: '#d8a050', ear: 'flop', legs: 6 },
  { c: '#2a2628', ear: 'flop', legs: 6 },
  { c: '#d87a3a', ear: 'point', legs: 3 },
  { c: '#8a8e98', ear: 'point', legs: 6 },
] as const

const ANIMALS: ObjectKind[] = [
  kind('dog', 'Dog', [1, 1], [28, 24], (p, f, v) => {
    const d = DOGS[((v % 4) + 4) % 4]!
    const c = hex(d.c)
    const belly = v % 4 >= 2 ? hex('#f4f2ea') : lit(c, 1.15)
    const top = 22 - d.legs
    shadow(p, 14, 22, 10, 2)
    inked(p, (q) => {
      const step = f % 2
      for (const [x, s] of [[7, 0], [10, 1], [17, 1], [20, 0]] as const) q.rect(x, top - 1 + (s === step ? 0 : 1), 2, d.legs + (s === step ? 1 : 0), x === 10 || x === 20 ? dim(c, 0.75) : c)
      q.ellipse(14, top - 3, 8, 4, c)
      q.hline(8, 19, top - 6, lit(c, 1.2))
      q.ellipse(14, top - 1.5, 5, 1.6, belly)
      // tail wags between frames
      if (step === 0) q.line(6, top - 4, 3, top - 9, c)
      else q.line(6, top - 4, 2, top - 6, c)
      // head
      q.ellipse(22, top - 7, 4, 3.5, c)
      q.rect(24, top - 6, 3, 3, v % 4 === 3 ? belly : c)
      q.set(26, top - 6, hex('#1a1414'))
      q.set(22, top - 8, hex('#1a1414'))
      if (d.ear === 'flop') q.rect(19, top - 9, 2, 4, dim(c, 0.7))
      else q.poly([19, top - 9, 21, top - 14, 22, top - 9], dim(c, 0.85))
      q.rect(19, top - 5, 3, 1, hex('#c0362c'))
      if (v % 4 === 3) q.ellipse(22, top - 5, 2, 1.5, belly)
    })
  }, { frames: 2, fps: 3, variants: 4, solid: false }),

  kind('pigeons', 'Pigeons', [1, 1], [32, 20], (p, f) => {
    const birds: [number, number, boolean][] = [[8, 12, false], [19, 9, true], [25, 16, false]]
    for (const [x, y] of birds) shadow(p, x, y + 3, 4, 1.2, 60)
    inked(p, (q) => {
      birds.forEach(([x, y, flip], i) => {
        const peck = (f + i) % 2 === 0 && i !== 1
        const s = flip ? -1 : 1
        const g = hex('#8a8e9a')
        q.ellipse(x, y, 4, 2.5, g)
        q.hline(x - 3, x + 1, y - 2, lit(g, 1.2))
        q.rect(x - s * 4 - (s > 0 ? 1 : 0), y - 1, 2, 2, dim(g, 0.6))
        q.hline(x - 1, x + 1, y, dim(g, 0.75))
        const hx = x + s * 3
        const hy = peck ? y + 1 : y - 3
        q.disc(hx, hy, 1.6, hex('#6a6e7a'))
        q.set(hx, hy + 1, hex('#5a9a7a'))
        q.set(hx + s * 2, hy, hex('#3a3434'))
        q.set(x, y + 3, hex('#e8807a'))
        q.set(x + 1, y + 3, hex('#e8807a'))
      })
    })
  }, { frames: 2, fps: 2, solid: false }),

  kind('seagull', 'Seagull', [1, 1], [24, 20], (p, f) => {
    shadow(p, 12, 18, 6, 1.5, 60)
    inked(p, (q) => {
      const w = hex('#f4f2ea')
      const g = hex('#9aa0aa')
      q.rect(11, 14, 1, 4, hex('#e8a07a'))
      q.rect(13, 14, 1, 4, hex('#e8a07a'))
      q.ellipse(12, 11, 6, 3.5, w)
      q.rect(4, 9, 3, 2, hex('#1f1f24'))
      if (f % 2 === 0) {
        q.ellipse(11, 9.5, 5, 2.2, g)
        q.hline(7, 14, 8, lit(g, 1.2))
      } else {
        q.poly([8, 10, 14, 10, 10, 2], g)
        q.poly([10, 10, 15, 10, 13, 4], dim(g, 0.8))
      }
      q.disc(17, 7, 2.6, w)
      q.set(18, 6, hex('#1a1414'))
      q.rect(19, 7, 3, 1, hex('#f0c53a'))
      q.set(21, 8, hex('#c0362c'))
    })
  }, { frames: 2, fps: 2, solid: false }),

  kind('bison', 'Bison', [2, 1], [64, 44], (p, f) => {
    shadow(p, 32, 41, 26, 3)
    inked(p, (q) => {
      const c = hex('#4a3224')
      const mane = hex('#6e4a30')
      const graze = f % 2 === 1
      for (const [x, d] of [[14, 0], [20, 1], [42, 0], [48, 1]] as const) q.rect(x, 30, 4, 10, d ? dim(c, 0.7) : c)
      q.ellipse(40, 24, 15, 9, c)
      q.hline(30, 50, 16, lit(c, 1.15))
      q.poly([6, 28, 9, 14, 16, 6, 26, 5, 34, 12, 36, 30, 30, 34, 12, 34], mane)
      q.poly([10, 16, 16, 8, 26, 7, 31, 12, 20, 14], lit(mane, 1.1))
      const r = rng(17)
      for (let i = 0; i < 60; i++) {
        const x = Math.round(11 + r() * 24)
        const y = Math.round(10 + r() * 21)
        if ((q.get(x, y) & 0xffffff) === (mane & 0xffffff) || (q.get(x, y) & 0xffffff) === (lit(mane, 1.1) & 0xffffff)) q.set(x, y, i % 2 ? dim(mane, 0.7) : lit(mane, 1.3))
      }
      // tail swishes
      if (graze) q.line(55, 20, 58, 28, c)
      else q.line(55, 20, 56, 30, c)
      q.rect(56, 29, 2, 3, mane)
      // head, low; lower still when grazing
      const hy = graze ? 31 : 27
      q.ellipse(9, hy, 6, 6, dim(c, 0.9))
      q.rect(4, hy + 2, 6, 5, dim(mane, 0.8))
      q.set(5, hy - 1, hex('#1a1414'))
      q.line(9, hy - 5, 12, hy - 8, hex('#d8cfbd'))
      q.line(5, hy - 5, 4, hy - 8, hex('#d8cfbd'))
      q.rect(2, hy + 1, 3, 2, hex('#2a1c14'))
    })
  }, { frames: 2, fps: 1 }),

  kind('coyote', 'Coyote', [1, 1], [32, 24], (p, f) => {
    shadow(p, 16, 22, 11, 2)
    inked(p, (q) => {
      const c = hex('#a88a62')
      const step = f % 2
      for (const [x, s] of [[9, 0], [12, 1], [20, 1], [23, 0]] as const) q.rect(x, 14 + (s === step ? 0 : 1), 2, 7 - (s === step ? 0 : 1), s ? dim(c, 0.75) : c)
      q.ellipse(16, 12, 9, 3.6, c)
      q.hline(9, 22, 9, lit(c, 1.15))
      q.ellipse(16, 14, 6, 1.2, hex('#e8dcc0'))
      q.poly([7, 11, 1, 18, 4, 18], dim(c, 0.85))
      q.set(2, 18, hex('#2a2420'))
      q.ellipse(25, 8, 3.5, 3, c)
      q.poly([26, 8, 31, 10, 26, 11], c)
      q.set(30, 10, hex('#1a1414'))
      q.poly([22, 6, 23, 1, 25, 6], dim(c, 0.8))
      q.poly([25, 6, 27, 1, 28, 6], c)
      q.set(26, 7, hex('#1a1414'))
    })
  }, { frames: 2, fps: 3, solid: false }),
]

// ---------------------------------------------------------------- more street, shops and monuments

const CHROME = hex('#c8ccd0')

function waveFlag(p: Pix, x0: number, y0: number, w: number, h: number, f: number, cell: (x: number, y: number) => Color): void {
  for (let x = 0; x < w; x++) {
    const off = Math.round(Math.sin((x / w) * Math.PI * 1.5 - f * (Math.PI / 2)) * 1.5 * (x / w))
    const shadeF = Math.sin((x / w) * Math.PI * 1.5 - f * (Math.PI / 2) + 0.8) > 0.3 ? 1.08 : 0.88
    for (let y = 0; y < h; y++) p.set(x0 + x, y0 + y + off, hueShade(cell(x, y), shadeF))
  }
}

function sfFlag(x: number, y: number): Color {
  if (y < 1 || y >= 11 || x >= 15) return hex('#e0b040')
  const cx = 8
  if (y >= 7 && Math.abs(x - cx) <= 3 && (x + y) % 2 === 0) return hex('#e8501e')
  if (y >= 3 && y < 7 && Math.abs(x - cx) <= 1 + (y === 4 ? 3 : 0)) return hex('#c8902a')
  return hex('#f4f2ea')
}

const PRIDE = ['#e33b3b', '#f08a2a', '#f4d03a', '#3aa85a', '#2f6ab8', '#7a4aa8'] as const

function lanterns(p: Pix): void {
  for (const x of [5, 19]) {
    p.ellipse(x, 22, 4.5, 4, hex('#e0302a'))
    p.ellipse(x - 1, 21, 2, 2.2, hex('#ff7a5a'))
    p.rect(x - 3, 17, 6, 1, hex('#e0b040'))
    p.rect(x - 3, 26, 6, 1, hex('#e0b040'))
  }
}

function atmScreen(p: Pix): void {
  p.rect(5, 4, 14, 4, hex('#3a8ad8'))
  p.text('ATM', 7, 4, hex('#ffffff'))
  p.rect(6, 12, 12, 8, hex('#5ab8f0'))
  p.rect(7, 13, 6, 1, hex('#e8f8ff'))
  p.rect(7, 15, 9, 1, hex('#a8dcf8'))
}

function boothHeader(p: Pix): void {
  p.rect(3, 4, 22, 7, hex('#3a7ad8'))
  p.text('PHONE', 4, 5, hex('#ffffff'))
}

function chargerScreen(p: Pix): void {
  p.rect(7, 9, 6, 5, hex('#3cf08a'))
  p.rect(8, 10, 2, 1, hex('#e8ffe8'))
}

const MORE: ObjectKind[] = [
  kind('stop_sign', 'Stop sign', [1, 1], [20, 56], (p) => {
    shadow(p, 10, 54, 5, 1.8)
    inked(p, (q) => {
      q.rect(9, 18, 2, 37, hex('#9a9ea4'))
      q.vline(9, 18, 54, hex('#c8ccd0'))
      const oct = [6, 1, 14, 1, 19, 6, 19, 14, 14, 19, 6, 19, 1, 14, 1, 6]
      q.poly(oct, hex('#f4f2ea'))
      q.poly([6.8, 2, 13.2, 2, 18, 6.8, 18, 13.2, 13.2, 18, 6.8, 18, 2, 13.2, 2, 6.8], hex('#c8302a'))
      q.text('STOP', 2, 8, hex('#ffffff'))
    })
  }),

  kind('newspaper_box', 'Newspaper box', [1, 1], [20, 32], (p, _f, v) => {
    const c = hex(v % 2 ? '#c0362c' : '#2f63b0')
    shadow(p, 10, 30, 8, 2)
    inked(p, (q) => {
      q.rect(4, 24, 2, 6, IRON)
      q.rect(14, 24, 2, 6, IRON)
      box(q, 2, 4, 16, 21, 4, c)
      q.rect(4, 9, 12, 8, hex('#d8e8f0'))
      q.rect(5, 10, 10, 6, hex('#f4f2ea'))
      q.hline(6, 13, 11, hex('#3a3a3e'))
      q.hline(6, 11, 13, hex('#8a8a8e'))
      q.hline(6, 12, 14, hex('#8a8a8e'))
      q.text(v % 2 ? 'FREE' : 'NEWS', 3, 18, hex('#ffffff'))
      q.rect(13, 5, 3, 1, IRON)
    })
  }, { variants: 2 }),

  kind('parking_meter', 'Parking meter', [1, 1], [14, 40], (p) => {
    shadow(p, 7, 38, 4, 1.5)
    inked(p, (q) => {
      q.rect(6, 18, 2, 20, hex('#7a7e84'))
      q.vline(6, 18, 37, hex('#a8acb2'))
      q.rect(2, 6, 10, 13, hex('#5a5e66'))
      q.rect(2, 6, 10, 2, hex('#7a7e86'))
      q.rect(3, 4, 8, 2, hex('#2a3a5a'))
      q.rect(4, 9, 6, 4, hex('#a8d878'))
      q.rect(5, 15, 4, 1, hex('#1a1a1e'))
      q.set(10, 15, hex('#3cf08a'))
    })
  }),

  kind('ev_charger', 'EV charger', [1, 1], [20, 44], (p) => {
    shadow(p, 10, 42, 7, 2)
    inked(p, (q) => {
      const w = hex('#e8e6df')
      q.rect(4, 4, 12, 37, w)
      q.rect(4, 4, 2, 37, lit(w, 1.1))
      q.rect(14, 4, 2, 37, dim(w, 0.78))
      q.rect(4, 4, 12, 3, hex('#1fa39c'))
      q.rect(6, 8, 8, 7, hex('#1a1a1e'))
      chargerScreen(q)
      q.text('EV', 7, 17, hex('#1fa39c'))
      q.rect(15, 24, 3, 5, hex('#2a2a30'))
      q.line(17, 29, 16, 38, hex('#2a2a30'))
      q.line(16, 38, 12, 40, hex('#2a2a30'))
      q.rect(3, 39, 14, 2, dim(w, 0.7))
    })
  }, { glow: (p) => chargerScreen(p) }),

  kind('atm', 'ATM', [1, 1], [24, 44], (p) => {
    shadow(p, 12, 42, 10, 2)
    inked(p, (q) => {
      const c = hex('#4a4e58')
      q.rect(3, 2, 18, 40, c)
      q.rect(3, 2, 2, 40, lit(c, 1.2))
      q.rect(19, 2, 2, 40, dim(c, 0.72))
      q.rect(5, 10, 14, 12, hex('#1a1a1e'))
      atmScreen(q)
      q.rect(5, 23, 14, 4, hex('#2a2c32'))
      for (let i = 0; i < 6; i++) q.rect(6 + (i % 3) * 3, 24 + Math.floor(i / 3) * 2, 2, 1, hex('#c8ccd0'))
      q.rect(15, 24, 3, 3, hex('#3cf08a'))
      q.rect(6, 29, 12, 2, hex('#1a1a1e'))
      q.rect(3, 38, 18, 4, dim(c, 0.6))
    })
  }, { glow: (p) => atmScreen(p), light: { radius: 1, color: rgb(120, 180, 255), at: [12, 16] } }),

  kind('phone_booth', 'Phone booth', [1, 1], [28, 64], (p) => {
    shadow(p, 14, 61, 12, 2.5)
    p.rect(4, 12, 20, 46, withAlpha(hex('#a8d0e0'), 140))
    inked(p, (q) => {
      q.rect(2, 2, 24, 10, CHROME)
      q.rect(2, 2, 24, 1, lit(CHROME, 1.2))
      boothHeader(q)
      for (const x of [2, 24]) q.rect(x, 12, 2, 48, CHROME)
      q.hline(4, 23, 34, dim(CHROME, 0.8))
      q.rect(9, 18, 10, 12, hex('#3a3e44'))
      q.rect(10, 19, 4, 6, hex('#1a1a1e'))
      q.rect(15, 20, 3, 6, hex('#2a2c30'))
      q.rect(2, 58, 24, 3, dim(CHROME, 0.7))
      q.line(6, 50, 12, 38, withAlpha(hex('#ffffff'), 140))
    })
  }, { use: 'call', glow: (p) => boothHeader(p), light: { radius: 1, color: rgb(150, 190, 255), at: [14, 8] } }),

  kind('coffee_cart', 'Coffee cart', [2, 1], [64, 52], (p) => {
    shadow(p, 32, 48, 28, 3.5)
    inked(p, (q) => {
      const blue = hex('#3a7ab8')
      // umbrella-free cart: counter, machine, cups, wheels
      q.rect(6, 22, 52, 22, blue)
      q.rect(6, 22, 52, 2, lit(blue, 1.25))
      q.rect(6, 42, 52, 2, dim(blue, 0.62))
      q.rect(4, 18, 56, 5, hex('#c8a070'))
      q.rect(4, 18, 56, 1, hex('#e0c098'))
      ctext(q, 'BLUE BEAKER', 32, 31, hex('#f4f2ea'))
      q.rect(26, 26, 12, 3, hex('#f4f2ea'))
      q.rect(30, 24, 4, 2, hex('#f4f2ea'))
      box(q, 10, 6, 16, 13, 3, CHROME)
      q.rect(13, 12, 3, 3, hex('#2a2a30'))
      q.rect(19, 12, 3, 3, hex('#2a2a30'))
      q.rect(11, 2, 6, 4, hex('#7a7e84'))
      for (const x of [32, 37, 42]) {
        q.rect(x, 13, 4, 5, hex('#f4f2ea'))
        q.rect(x, 13, 4, 1, hex('#5a3d2b'))
      }
      q.rect(48, 8, 8, 10, hex('#e8e2d0'))
      q.text('$5', 49, 10, hex('#5a3d2b'))
      truckWheel(q, 14, 45)
      truckWheel(q, 50, 45)
    })
  }, { use: 'shop' }),

  kind('hotdog_cart', 'Hot dog cart', [2, 1], [64, 60], (p) => {
    shadow(p, 32, 56, 28, 3.5)
    inked(p, (q) => {
      q.rect(31, 6, 2, 26, hex('#8a8e94'))
      q.rect(10, 30, 44, 20, CHROME)
      q.rect(10, 30, 44, 2, lit(CHROME, 1.25))
      q.rect(10, 48, 44, 2, dim(CHROME, 0.6))
      for (let x = 13; x < 52; x += 4) q.vline(x, 33, 46, dim(CHROME, 0.9))
      q.rect(14, 35, 36, 8, hex('#f0c53a'))
      ctext(q, 'HOT DOGS', 32, 37, hex('#c0362c'))
      q.rect(8, 26, 48, 5, hex('#8a8e94'))
      q.rect(8, 26, 48, 1, CHROME)
      q.rect(14, 22, 3, 5, hex('#c0362c'))
      q.rect(18, 22, 3, 5, hex('#f0c53a'))
      q.rect(44, 23, 8, 3, hex('#d8a060'))
      q.rect(45, 22, 6, 1, hex('#b84a3a'))
      truckWheel(q, 18, 51)
      truckWheel(q, 46, 51)
      // the umbrella, red and yellow
      q.poly([4, 14, 32, 2, 60, 14], hex('#c0362c'))
      for (const [a, b] of [[8, 16], [24, 32], [40, 48]] as const) q.poly([a + ((32 - a) * 0) , 14, 32, 2, b, 14].map((n, i) => (i === 0 ? a : n)), hex('#f0c53a'))
      q.rect(4, 14, 56, 2, dim(hex('#c0362c'), 0.7))
      q.disc(32, 2, 1.2, hex('#8a8e94'))
    })
  }, { use: 'shop' }),

  kind('kiosk', 'Kiosk', [2, 1], [64, 60], (p, _f, v) => {
    const flowers = v % 2 === 1
    shadow(p, 32, 56, 29, 3.5)
    inked(p, (q) => {
      const g = hex('#2f5a44')
      q.rect(8, 16, 48, 40, g)
      q.rect(8, 16, 2, 40, lit(g, 1.2))
      q.rect(54, 16, 2, 40, dim(g, 0.7))
      q.rect(12, 20, 40, 20, hex('#2a2024'))
      q.poly([2, 16, 8, 4, 56, 4, 62, 16], dim(g, 0.9))
      q.poly([2, 16, 8, 4, 56, 4, 62, 16].map((n, i) => (i % 2 ? n : n)).slice(0, 8), dim(g, 0.9))
      q.rect(8, 4, 48, 2, lit(g, 1.25))
      q.rect(2, 15, 60, 2, dim(g, 0.6))
      q.rect(15, 8, 34, 7, hex('#e0b040'))
      ctext(q, flowers ? 'FLOWERS' : 'NEWS', 32, 9, g)
      q.rect(10, 40, 44, 3, hex('#c8a070'))
      if (!flowers) {
        const covers = ['#e33b3b', '#3a7ad8', '#f0c53a', '#f4f2ea', '#3aa85a', '#e87ab8', '#1f1f24', '#f08a2a']
        covers.forEach((c, i) => {
          const x = 13 + (i % 4) * 10
          const y = 22 + Math.floor(i / 4) * 9
          q.rect(x, y, 8, 8, hex(c))
          q.hline(x + 1, x + 6, y + 1, hex(i % 2 ? '#1f1f24' : '#ffffff'))
          q.hline(x + 1, x + 4, y + 3, withAlpha(hex('#ffffff'), 150))
        })
        for (const x of [14, 30, 46]) q.rect(x, 43, 8, 2, hex('#f4f2ea'))
      } else {
        for (let i = 0; i < 6; i++) {
          const x = 10 + i * 8
          q.rect(x, 46, 7, 9, hex('#6a7e8a'))
          q.rect(x, 46, 7, 1, hex('#9ab0bc'))
          const c = hex(['#e33b3b', '#f0c53a', '#e87ab8', '#f4f2ea', '#f08a2a', '#b58ad8'][i]!)
          q.rect(x + 1, 40, 5, 6, hex('#4f8a4a'))
          q.rect(x, 38, 7, 4, c)
          q.set(x + 1, 38, lit(c, 1.3))
          q.set(x + 4, 39, lit(c, 1.3))
        }
        q.rect(14, 24, 36, 12, hex('#3a2a2a'))
        for (let x = 15; x < 49; x += 3) q.rect(x, 26 + (x % 2), 2, 2, hex(['#e33b3b', '#f0c53a', '#e87ab8'][x % 3]!))
      }
    })
  }, { variants: 2, use: 'shop' }),

  kind('dewey_monument', 'Dewey Monument', [2, 2], [64, 140], (p) => {
    shadow(p, 32, 136, 30, 4)
    inked(p, (q) => {
      const stone = hex('#c8c2b4')
      box(q, 4, 118, 56, 20, 5, dim(stone, 0.9))
      box(q, 10, 104, 44, 16, 4, stone)
      box(q, 18, 92, 28, 14, 3, lit(stone, 1.04))
      q.rect(26, 109, 12, 6, hex('#8a6a3a'))
      q.hline(27, 36, 111, hex('#c8a050'))
      // the column, fluted, and its capital
      q.rect(26, 26, 12, 66, stone)
      for (let x = 27; x < 37; x += 2) q.vline(x, 28, 90, dim(stone, 0.86))
      q.vline(26, 26, 91, lit(stone, 1.15))
      q.vline(37, 26, 91, dim(stone, 0.7))
      q.rect(23, 20, 18, 7, lit(stone, 1.08))
      q.rect(22, 19, 20, 2, stone)
      for (let x = 24; x < 40; x += 3) q.set(x, 23, dim(stone, 0.7))
      q.rect(25, 88, 14, 4, stone)
      // Victory with her trident and wreath, wings back
      const br = hex('#5a8a7a')
      q.poly([28, 19, 36, 19, 34, 8, 30, 8], br)
      q.poly([30, 10, 20, 2, 26, 12], dim(br, 0.8))
      q.poly([34, 10, 44, 2, 38, 12], dim(br, 0.8))
      q.disc(32, 6, 2, br)
      q.vline(25, 0, 18, br)
      q.hline(23, 27, 1, br)
      q.disc(39, 11, 2, hex('#b8a050'))
      q.vline(29, 9, 18, lit(br, 1.25))
    })
  }),

  kind('flag_pole', 'Flag pole', [1, 1], [20, 96], (p, f, v) => {
    shadow(p, 3, 93, 4, 1.5)
    inked(p, (q) => {
      q.rect(2, 4, 2, 90, hex('#b8bcc2'))
      q.vline(2, 4, 93, hex('#e0e2e6'))
      q.disc(3, 3, 1.8, hex('#e0b040'))
      q.rect(1, 90, 4, 4, hex('#8a8e94'))
      if (v % 2 === 0) waveFlag(q, 4, 5, 15, 12, f, sfFlag)
      else
        waveFlag(q, 4, 5, 15, 11, f, (x, y) => {
          const d = Math.hypot(x - 7, y - 5)
          return d < 3.2 && d > 1.4 ? hex('#ffffff') : hex('#2f63b0')
        })
    })
  }, { frames: 4, fps: 4, variants: 2 }),

  kind('rainbow_flag', 'Rainbow flag', [1, 1], [36, 120], (p, f) => {
    shadow(p, 4, 117, 5, 2)
    inked(p, (q) => {
      q.rect(3, 4, 3, 114, hex('#c8ccd0'))
      q.vline(3, 4, 117, hex('#eceef0'))
      q.disc(4, 3, 2, hex('#e0b040'))
      q.rect(1, 112, 7, 6, hex('#8a8e94'))
      waveFlag(q, 6, 5, 28, 18, f, (_x, y) => hex(PRIDE[Math.min(5, Math.floor(y / 3))]!))
    })
  }, { frames: 4, fps: 4 }),

  kind('lantern_post', 'Lantern post', [1, 1], [24, 64], (p) => {
    shadow(p, 12, 62, 5, 2)
    inked(p, (q) => {
      const red = hex('#a02a24')
      q.rect(10, 8, 4, 54, red)
      q.vline(10, 8, 61, lit(red, 1.25))
      q.rect(8, 58, 8, 4, dim(red, 0.7))
      q.rect(1, 10, 22, 3, red)
      q.rect(1, 10, 22, 1, lit(red, 1.3))
      q.rect(10, 4, 4, 4, hex('#e0b040'))
      for (const x of [5, 19]) {
        q.vline(x, 13, 17, hex('#2a2a2e'))
        q.vline(x, 27, 30, hex('#e0b040'))
      }
      lanterns(q)
    })
  }, { light: { radius: 2, color: rgb(255, 80, 60), at: [12, 22] }, glow: (p) => lanterns(p) }),

  kind('chess_table', 'Chess table', [1, 1], [32, 32], (p) => {
    shadow(p, 16, 29, 14, 3)
    inked(p, (q) => {
      const stone = hex('#b0aaa0')
      // two stools, the pedestal, then the top with its board seen at an angle
      for (const x of [3, 29]) {
        q.ellipse(x, 22, 3, 1.6, lit(stone, 1.1))
        q.rect(x - 2, 23, 4, 5, dim(stone, 0.78))
      }
      q.rect(13, 20, 6, 9, dim(stone, 0.8))
      q.rect(11, 27, 10, 2, dim(stone, 0.7))
      q.rect(6, 6, 20, 13, lit(stone, 1.08))
      q.rect(6, 19, 20, 3, dim(stone, 0.75))
      const rows = [1, 1, 2, 1, 2, 1, 2, 1]
      let y = 7
      rows.forEach((h, r) => {
        for (let c = 0; c < 8; c++) q.rect(8 + c * 2, y, 2, h, (r + c) % 2 ? hex('#3a3434') : hex('#e8e2d0'))
        y += h
      })
      for (const [x, yy, w] of [[10, 6, 0], [16, 7, 0], [20, 6, 0], [12, 16, 1], [18, 15, 1], [14, 12, 1]] as const) {
        q.rect(x, yy, 2, 2, w ? hex('#f8f4ea') : hex('#1a1414'))
        q.set(x, yy - 1, w ? hex('#f8f4ea') : hex('#1a1414'))
      }
    })
  }, { use: 'play' }),

  kind('playground', 'Playground', [3, 2], [96, 72], (p) => {
    p.ellipse(48, 52, 46, 18, hex('#c8704a'))
    p.ellipse(48, 51, 44, 16.5, hex('#d88a5a'))
    p.noise(4, 34, 88, 36, 0.12, 31)
    shadow(p, 66, 62, 18, 4)
    shadow(p, 20, 60, 16, 3)
    inked(p, (q) => {
      const steel = hex('#3a7ad8')
      // swings on the left
      q.line(6, 60, 14, 14, steel)
      q.line(22, 60, 14, 14, steel)
      q.line(28, 60, 36, 14, steel)
      q.line(44, 60, 36, 14, steel)
      q.rect(14, 13, 23, 2, steel)
      for (const x of [20, 30]) {
        q.vline(x - 2, 15, 44, hex('#8a8e94'))
        q.vline(x + 2, 15, 44, hex('#8a8e94'))
        q.rect(x - 3, 44, 7, 2, hex('#1f1f24'))
      }
      // tower with a roof, then the slide coming toward the viewer
      for (const x of [54, 76]) q.rect(x, 28, 2, 32, hex('#f0c53a'))
      q.rect(52, 36, 26, 4, hex('#c8a070'))
      q.rect(52, 40, 26, 2, hex('#8a6a40'))
      q.poly([50, 28, 65, 14, 80, 28], hex('#c0362c'))
      q.poly([50, 28, 65, 14, 65, 28], lit(hex('#c0362c'), 1.15))
      q.poly([70, 40, 78, 40, 90, 64, 82, 64], hex('#3aa85a'))
      q.poly([72, 40, 76, 40, 87, 62, 83, 62], lit(hex('#3aa85a'), 1.2))
      q.rect(58, 42, 2, 18, hex('#8a8e94'))
      for (let y = 44; y < 60; y += 4) q.hline(56, 61, y, hex('#8a8e94'))
    })
  }, { use: 'play' }),

  kind('basketball_hoop', 'Basketball hoop', [1, 1], [32, 72], (p) => {
    shadow(p, 16, 70, 6, 2)
    inked(p, (q) => {
      q.rect(14, 20, 4, 50, hex('#5a5e66'))
      q.vline(14, 20, 69, hex('#8a8e94'))
      q.rect(12, 66, 8, 4, hex('#3a3c42'))
      q.rect(14, 18, 4, 4, hex('#5a5e66'))
      q.rect(3, 2, 26, 18, hex('#f4f2ea'))
      q.stroke(3, 2, 26, 18, hex('#c0362c'))
      q.stroke(11, 9, 10, 8, hex('#c0362c'))
      q.ellipse(16, 20, 6, 1.8, hex('#f08a2a'))
      for (let x = 11; x <= 21; x += 2) q.line(x, 21, 16 + (x - 16) * 0.6, 27, hex('#f4f2ea'))
    })
  }, { use: 'play' }),
]

// ---------------------------------------------------------------- docks, beach and the street edge

const WOOD = hex('#a8784a')

function pallet(p: Pix, x: number, y: number, w: number): void {
  p.rect(x, y, w, 3, lit(WOOD, 1.12))
  for (let i = x; i < x + w; i += 5) p.vline(i, y, y + 2, dim(WOOD, 0.85))
  p.rect(x, y + 3, w, 3, dim(WOOD, 0.62))
  for (const bx of [x, x + w / 2 - 2, x + w - 4]) p.rect(bx, y + 3, 4, 3, WOOD)
}

function crate(p: Pix, x: number, y: number, s: number): void {
  const c = hex('#b88a58')
  p.rect(x, y, s, 4, lit(c, 1.15))
  p.rect(x, y + 4, s, s - 4, c)
  p.stroke(x, y + 4, s, s - 4, dim(c, 0.62))
  for (let i = y + 7; i < y + s - 1; i += 3) p.hline(x + 1, x + s - 2, i, dim(c, 0.82))
  p.line(x + 1, y + 5, x + s - 2, y + s - 2, dim(c, 0.62))
}

const EDGE: ObjectKind[] = [
  kind('pallet_stack', 'Pallets', [1, 1], [32, 30], (p) => {
    p.rect(2, 26, 29, 4, rgb(0, 0, 0, 70))
    inked(p, (q) => {
      for (let i = 0; i < 4; i++) pallet(q, 2 + (i % 2), 20 - i * 6, 28)
    })
  }),

  kind('crate_stack', 'Crates', [1, 1], [32, 40], (p) => {
    p.rect(2, 36, 29, 4, rgb(0, 0, 0, 70))
    inked(p, (q) => {
      crate(q, 2, 20, 18)
      crate(q, 18, 24, 13)
      crate(q, 4, 2, 16)
    })
  }),

  kind('forklift', 'Forklift', [1, 1], [32, 40], (p) => {
    shadow(p, 16, 37, 14, 2.5)
    inked(p, (q) => {
      const y = hex('#f0b42a')
      // mast and forks at the front (left)
      q.rect(5, 6, 3, 28, hex('#3a3c42'))
      q.rect(1, 31, 8, 2, hex('#5a5e66'))
      q.rect(1, 24, 8, 2, hex('#5a5e66'))
      // overhead guard, seat and body
      q.rect(9, 8, 2, 16, hex('#2a2c30'))
      q.rect(24, 8, 2, 16, hex('#2a2c30'))
      q.rect(8, 6, 19, 3, hex('#2a2c30'))
      q.rect(14, 16, 7, 4, hex('#1f1f24'))
      q.rect(9, 22, 21, 11, y)
      q.rect(9, 22, 21, 2, lit(y, 1.2))
      q.rect(24, 18, 7, 12, dim(y, 0.8))
      q.rect(12, 26, 6, 2, hex('#1f1f24'))
      truckWheel(q, 12, 33)
      truckWheel(q, 26, 34)
    })
  }),

  kind('buoy', 'Buoy', [1, 1], [20, 32], (p, f) => {
    const dy = f % 2
    p.ellipse(10, 28, 9, 2.5, rgb(10, 20, 40, 70))
    inked(p, (q) => {
      const red = hex('#d8402f')
      // float, then a lattice tower with its number plate and light
      q.ellipse(10, 25 + dy, 8, 3.5, dim(red, 0.7))
      q.ellipse(10, 23 + dy, 8, 3, red)
      q.ellipse(9, 22 + dy, 5, 1.5, lit(red, 1.25))
      for (const x of [5, 10, 14]) q.line(x, 22 + dy, 10 + (x - 10) / 3, 6 + dy, red)
      q.hline(6, 14, 16 + dy, red)
      q.hline(7, 13, 11 + dy, red)
      q.rect(7, 12 + dy, 6, 5, hex('#f4f2ea'))
      q.text('4', 9, 12 + dy, red)
      q.rect(8, 4 + dy, 4, 3, hex('#3a3c42'))
      q.rect(9, 2 + dy, 2, 2, hex('#ff5a4a'))
    })
    p.hline(1 + dy * 2, 5 + dy * 2, 29, withAlpha(hex('#d8f0ff'), 170))
    p.hline(14 - dy * 2, 18 - dy * 2, 29, withAlpha(hex('#d8f0ff'), 170))
  }, { frames: 2, fps: 1.5, glow: (p, f) => p.rect(9, 2 + (f % 2), 2, 2, hex('#ff5a4a')) }),

  kind('bollard', 'Bollard', [1, 1], [14, 18], (p) => {
    shadow(p, 7, 16, 6, 2)
    inked(p, (q) => {
      const c = hex('#2c2e34')
      q.rect(4, 6, 6, 10, c)
      q.vline(4, 6, 15, lit(c, 1.5))
      q.ellipse(7, 5, 5, 2.4, dim(c, 0.9))
      q.ellipse(6.5, 4.5, 3, 1.3, lit(c, 1.6))
      q.rect(3, 14, 8, 2, dim(c, 0.7))
    })
  }),

  kind('beach_umbrella', 'Beach umbrella', [1, 1], [36, 44], (p, _f, v) => {
    const c = hex(['#c0362c', '#2f63b0', '#f0c53a'][((v % 3) + 3) % 3]!)
    shadow(p, 21, 40, 15, 4, 55)
    inked(p, (q) => {
      q.line(18, 12, 17, 41, hex('#d8d6d0'))
      // the canopy: alternating wedges from the peak to the rim, the far-right ones in shade
      const rim = (a: number) => [18 + Math.cos(a) * 17, 13 + Math.sin(a) * 7.5] as const
      for (let k = 0; k < 16; k++) {
        const a0 = (k / 16) * Math.PI * 2
        const a1 = ((k + 1) / 16) * Math.PI * 2
        const [x0, y0] = rim(a0)
        const [x1, y1] = rim(a1)
        const base = k % 2 ? hex('#f4f2ea') : c
        const f = Math.cos(a0 + Math.PI / 16) > 0.3 && Math.sin(a0 + Math.PI / 16) > -0.5 ? 0.82 : Math.cos(a0 + Math.PI / 16) < -0.3 ? 1.08 : 1
        q.poly([18, 5, x0, y0, x1, y1], hueShade(base, f))
      }
      for (let k = 0; k < 16; k++) {
        const [x, y] = rim((k / 16) * Math.PI * 2)
        q.set(Math.round(x), Math.round(y), dim(c, 0.6))
      }
      q.disc(18, 4, 1.2, hex('#d8d6d0'))
    })
  }, { variants: 3 }),

  kind('beach_towel', 'Beach towel', [1, 2], [32, 64], (p, _f, v) => {
    const sets = [
      ['#e33b3b', '#f4f2ea'],
      ['#2f9ad8', '#f0c53a'],
      ['#3aa85a', '#f4f2ea'],
    ] as const
    const [a, b] = sets[((v % 3) + 3) % 3]!
    p.rect(7, 8, 20, 52, rgb(0, 0, 0, 40))
    for (let y = 0; y < 50; y++) p.rect(6, 7 + y, 20, 1, hex(Math.floor(y / 5) % 2 ? a : b))
    p.vline(6, 7, 56, withAlpha(hex('#ffffff'), 90))
    for (let x = 7; x < 26; x += 2) {
      p.set(x, 6, hex(b))
      p.set(x, 57, hex(b))
    }
  }, { variants: 3, layer: 'floor', solid: false }),

  kind('lifeguard_tower', 'Lifeguard tower', [2, 2], [64, 88], (p) => {
    shadow(p, 32, 84, 28, 4)
    inked(p, (q) => {
      const post = hex('#d8d6d0')
      for (const x of [12, 50]) q.rect(x, 44, 3, 40, post)
      for (const x of [18, 44]) q.rect(x, 40, 3, 36, dim(post, 0.8))
      q.line(14, 60, 50, 80, dim(post, 0.85))
      q.line(14, 80, 50, 60, dim(post, 0.85))
      // ramp down to the sand
      q.poly([2, 84, 10, 84, 22, 50, 16, 50], hex('#b8a080'))
      for (let i = 0; i < 6; i++) q.hline(5 + i * 2, 11 + i * 2, 80 - i * 6, dim(hex('#b8a080'), 0.7))
      // the hut
      const blue = hex('#3a8ad8')
      q.rect(8, 44, 48, 4, hex('#c8a070'))
      q.rect(10, 18, 44, 26, blue)
      q.rect(10, 18, 2, 26, lit(blue, 1.2))
      q.rect(52, 18, 2, 26, dim(blue, 0.7))
      q.rect(14, 22, 36, 9, hex('#2a3a4a'))
      q.line(16, 30, 22, 22, withAlpha(hex('#ffffff'), 120))
      q.rect(14, 34, 36, 7, hex('#f0c53a'))
      ctext(q, 'LIFEGUARD', 32, 35, hex('#c0362c'))
      q.poly([4, 18, 32, 4, 60, 18], hex('#f4f2ea'))
      q.poly([4, 18, 32, 4, 32, 18], lit(hex('#f4f2ea'), 1.05))
      q.rect(4, 18, 56, 2, dim(hex('#f4f2ea'), 0.7))
      q.vline(32, 0, 4, hex('#8a8e94'))
      q.rect(33, 0, 6, 4, hex('#c0362c'))
    })
  }),

  kind('delivery_robot', 'Delivery robot', [1, 1], [24, 24], (p, f) => {
    shadow(p, 12, 22, 10, 2)
    inked(p, (q) => {
      const w = hex('#e8e6df')
      q.vline(18, 0, 10, hex('#3a3c42'))
      q.rect(19, 0 + (f % 2), 4, 3, hex('#f07a2a'))
      q.rect(3, 9, 18, 10, w)
      q.rect(3, 7, 18, 3, lit(w, 1.08))
      q.rect(3, 9, 18, 1, dim(w, 0.8))
      q.rect(3, 17, 18, 2, dim(w, 0.7))
      q.rect(3, 12, 18, 2, hex('#3a3c42'))
      q.rect(18, 12, 3, 2, hex('#fff6d0'))
      q.set(6, 15, hex('#3cf08a'))
      for (const x of [5, 12, 19]) {
        q.disc(x, 20, 2.2, hex('#1a1a1e'))
        q.set(x + (f % 2 ? 1 : -1), 19, hex('#6a6c72'))
      }
    })
  }, { frames: 2, fps: 4, solid: false }),

  kind('mailbox', 'Mailbox', [1, 1], [20, 32], (p) => {
    shadow(p, 10, 30, 8, 2)
    inked(p, (q) => {
      const b = hex('#2f4fa0')
      for (const x of [3, 15]) q.rect(x, 24, 2, 6, b)
      q.rect(2, 10, 16, 15, b)
      q.ellipse(10, 10, 8, 5, b)
      q.ellipse(9, 8, 5, 2.4, lit(b, 1.2))
      q.rect(2, 10, 2, 15, lit(b, 1.15))
      q.rect(16, 10, 2, 15, dim(b, 0.7))
      q.rect(5, 12, 10, 2, hex('#14182a'))
      q.rect(5, 12, 10, 1, dim(b, 0.6))
      q.text('US', 6, 17, hex('#f4f2ea'))
    })
  }),

  kind('bike_rack', 'Bike rack', [2, 1], [64, 32], (p) => {
    for (const x of [10, 26, 42, 54]) shadow(p, x, 29, 6, 1.5)
    inked(p, (q) => {
      for (const x of [6, 22, 38, 50]) {
        q.rect(x, 10, 2, 19, STEEL)
        q.rect(x + 8, 10, 2, 19, dim(STEEL, 0.8))
        q.rect(x, 8, 10, 2, lit(STEEL, 1.2))
        q.set(x, 9, STEEL)
        q.set(x + 9, 9, STEEL)
      }
    })
  }),

  kind('construction_barrier', 'Barrier', [2, 1], [64, 36], (p) => {
    shadow(p, 32, 33, 28, 2.5)
    inked(p, (q) => {
      for (const x of [6, 54]) {
        q.line(x, 8, x - 3, 32, hex('#3a3c42'))
        q.line(x + 2, 8, x + 5, 32, hex('#3a3c42'))
      }
      for (const y of [8, 18]) {
        q.rect(2, y, 60, 6, hex('#f4f2ea'))
        for (let x = 2; x < 62; x += 8) q.poly([x, y + 6, x + 4, y, x + 8, y, x + 4, y + 6], hex('#f07a2a'))
        q.rect(2, y + 5, 60, 1, dim(hex('#f07a2a'), 0.6))
      }
      q.rect(28, 4, 6, 4, hex('#3a3c42'))
      q.rect(29, 3, 4, 3, hex('#f0c53a'))
    })
  }),

  kind('traffic_cone', 'Traffic cone', [1, 1], [16, 20], (p) => {
    shadow(p, 8, 18, 7, 2)
    inked(p, (q) => {
      const o = hex('#f07a2a')
      q.rect(1, 15, 14, 3, dim(o, 0.75))
      q.rect(1, 15, 14, 1, o)
      q.poly([4, 16, 12, 16, 9, 2, 7, 2], o)
      q.poly([5.2, 11, 10.8, 11, 10.1, 8, 5.9, 8], hex('#f4f2ea'))
      q.vline(7, 3, 15, lit(o, 1.3))
    })
  }),

  kind('fence_wood', 'Wooden fence', [1, 1], [32, 32], (p, _f, v) => {
    p.rect(0, 29, 32, 3, rgb(0, 0, 0, 60))
    const c = hex(v % 2 ? '#8a6440' : '#e8e2d0')
    if (v % 2 === 0) {
      p.rect(0, 14, 32, 3, dim(c, 0.78))
      p.rect(0, 24, 32, 3, dim(c, 0.78))
      for (let x = 1; x < 32; x += 6) {
        p.rect(x, 8, 4, 22, c)
        p.vline(x, 8, 29, lit(c, 1.1))
        p.vline(x + 3, 8, 29, dim(c, 0.78))
        p.set(x + 1, 7, c)
        p.set(x + 2, 7, c)
        p.rect(x, 29, 4, 1, dim(c, 0.6))
      }
    } else {
      for (let y = 6; y < 30; y += 6) {
        p.rect(0, y, 32, 5, c)
        p.rect(0, y, 32, 1, lit(c, 1.15))
        p.rect(0, y + 4, 32, 1, dim(c, 0.7))
      }
      for (const x of [0, 30]) p.rect(x, 4, 2, 26, dim(c, 0.62))
      p.noise(0, 6, 32, 24, 0.12, 41)
    }
  }, { variants: 2 }),

  kind('fence_iron', 'Iron fence', [1, 1], [32, 36], (p) => {
    p.rect(0, 33, 32, 3, rgb(0, 0, 0, 60))
    const c = hex('#24242a')
    p.rect(0, 30, 32, 3, hex('#8a8680'))
    p.rect(0, 30, 32, 1, hex('#b0aca4'))
    p.rect(0, 10, 32, 2, c)
    p.rect(0, 26, 32, 2, c)
    for (let x = 2; x < 32; x += 4) {
      p.rect(x, 6, 2, 24, c)
      p.set(x, 8, hex('#5a5a66'))
      p.poly([x - 1, 6, x + 1, 2, x + 3, 6], c)
    }
  }),

  kind('railing', 'Coastal railing', [1, 1], [32, 28], (p) => {
    p.rect(0, 25, 32, 3, rgb(0, 0, 0, 55))
    const c = hex('#e8e6df')
    p.rect(0, 6, 32, 3, c)
    p.rect(0, 6, 32, 1, lit(c, 1.1))
    p.rect(0, 8, 32, 1, dim(c, 0.7))
    p.rect(0, 16, 32, 2, dim(c, 0.9))
    for (const x of [3, 19]) {
      p.rect(x, 6, 4, 20, c)
      p.vline(x, 6, 25, lit(c, 1.1))
      p.vline(x + 3, 6, 25, dim(c, 0.72))
    }
  }),

  kind('boulder', 'Boulder', [2, 1], [64, 44], (p) => {
    shadow(p, 32, 39, 29, 5)
    inked(p, (q) => {
      const c = hex('#9a958a')
      q.poly([3, 39, 6, 22, 16, 10, 34, 5, 50, 8, 60, 20, 62, 39], dim(c, 0.75))
      q.poly([5, 34, 8, 22, 17, 12, 34, 7, 48, 10, 56, 20, 46, 26, 24, 30], c)
      q.poly([12, 20, 18, 13, 33, 9, 42, 12, 30, 18], lit(c, 1.15))
      q.line(30, 18, 34, 30, dim(c, 0.62))
      q.line(46, 26, 52, 36, dim(c, 0.62))
      q.noise(3, 5, 60, 34, 0.12, 51)
      for (const [x, y] of [[14, 30], [15, 31], [44, 14], [20, 24]] as const) q.set(x, y, hex('#9aa86a'))
    })
  }),
]

export const PROPS: ObjectKind[] = [...TREES, ...STREET, ...PARKS, ...WATERFRONT, ...ANIMALS, ...MORE, ...EDGE]
