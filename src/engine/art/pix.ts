// A pixel buffer every piece of art is painted into. It has no DOM: the page turns a Pix into a
// canvas (art/canvas.ts), scripts/artboard.ts writes it to a PNG, and tests read it directly.
//
// Colours are packed 32-bit RGBA in memory order (what ImageData wants on little-endian machines):
// 0xAABBGGRR. Build them with rgb() or hex(); never write the number by hand.

export type Color = number

export const rgb = (r: number, g: number, b: number, a = 255): Color =>
  (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0

/** '#rgb', '#rrggbb' or '#rrggbbaa'. */
export function hex(s: string, a?: number): Color {
  let h = s.startsWith('#') ? s.slice(1) : s
  if (h.length === 3) h = h[0]! + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = parseInt(h.slice(0, 6), 16)
  const alpha = a ?? (h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255)
  return rgb((n >> 16) & 255, (n >> 8) & 255, n & 255, alpha)
}

export const R = (c: Color) => c & 255
export const G = (c: Color) => (c >>> 8) & 255
export const B = (c: Color) => (c >>> 16) & 255
export const A = (c: Color) => c >>> 24

/** Multiplies brightness: 0.8 darker, 1.2 lighter (lighter moves toward white, keeping hue). */
export function shade(c: Color, f: number): Color {
  if (f <= 1) return rgb(R(c) * f, G(c) * f, B(c) * f, A(c))
  const t = Math.min(1, f - 1)
  return rgb(R(c) + (255 - R(c)) * t, G(c) + (255 - G(c)) * t, B(c) + (255 - B(c)) * t, A(c))
}

export function mix(a: Color, b: Color, t: number): Color {
  return rgb(R(a) + (R(b) - R(a)) * t, G(a) + (G(b) - G(a)) * t, B(a) + (B(b) - B(a)) * t, A(a) + (A(b) - A(a)) * t)
}

export const withAlpha = (c: Color, a: number): Color => ((c & 0xffffff) | ((a & 255) << 24)) >>> 0

/** Cool shadows, warm lights: shifts a colour's hue a little as it darkens, the way pixel artists do. */
export function hueShade(c: Color, f: number): Color {
  const base = shade(c, f)
  if (f < 1) return mix(base, rgb(40, 30, 90, A(c)), (1 - f) * 0.25)
  return mix(base, rgb(255, 240, 200, A(c)), (f - 1) * 0.2)
}

export const CLEAR: Color = 0

export class Pix {
  readonly data: Uint32Array
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint32Array(w * h)
  }

  get(x: number, y: number): Color {
    x |= 0
    y |= 0
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0
    return this.data[y * this.w + x]!
  }

  /** Sets a pixel, blending when the colour is translucent. */
  set(x: number, y: number, c: Color): void {
    x |= 0
    y |= 0
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const a = c >>> 24
    if (a === 255) this.data[y * this.w + x] = c
    else if (a > 0) {
      const i = y * this.w + x
      const d = this.data[i]!
      const da = d >>> 24
      if (da === 0) {
        this.data[i] = c
        return
      }
      const t = a / 255
      const outA = Math.min(255, a + da * (1 - t))
      this.data[i] = rgb(R(d) + (R(c) - R(d)) * t, G(d) + (G(c) - G(d)) * t, B(d) + (B(c) - B(d)) * t, outA)
    }
  }

  fill(c: Color): this {
    this.data.fill(c)
    return this
  }

  rect(x: number, y: number, w: number, h: number, c: Color): this {
    const x0 = Math.max(0, x | 0)
    const y0 = Math.max(0, y | 0)
    const x1 = Math.min(this.w, (x + w) | 0)
    const y1 = Math.min(this.h, (y + h) | 0)
    if (c >>> 24 === 255) {
      for (let yy = y0; yy < y1; yy++) this.data.fill(c, yy * this.w + x0, yy * this.w + x1)
    } else for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c)
    return this
  }

  /** A one-pixel frame. */
  stroke(x: number, y: number, w: number, h: number, c: Color): this {
    this.hline(x, x + w - 1, y, c)
    this.hline(x, x + w - 1, y + h - 1, c)
    this.vline(x, y + 1, y + h - 2, c)
    this.vline(x + w - 1, y + 1, y + h - 2, c)
    return this
  }

  hline(x0: number, x1: number, y: number, c: Color): this {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c)
    return this
  }

  vline(x: number, y0: number, y1: number, c: Color): this {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.set(x, y, c)
    return this
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color): this {
    x0 |= 0
    y0 |= 0
    x1 |= 0
    y1 |= 0
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (;;) {
      this.set(x0, y0, c)
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x0 += sx
      }
      if (e2 <= dx) {
        err += dx
        y0 += sy
      }
    }
    return this
  }

  /** Filled ellipse centred on (cx, cy); half-pixel centres give even widths. */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx
        const dy = (y + 0.5 - cy) / ry
        if (dx * dx + dy * dy <= 1) this.set(x, y, c)
      }
    return this
  }

  disc(cx: number, cy: number, r: number, c: Color): this {
    return this.ellipse(cx, cy, r, r, c)
  }

  /** Filled polygon, points flat [x0, y0, x1, y1, ...]. */
  poly(pts: readonly number[], c: Color): this {
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 1; i < pts.length; i += 2) {
      minY = Math.min(minY, pts[i]!)
      maxY = Math.max(maxY, pts[i]!)
    }
    const n = pts.length / 2
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const py = y + 0.5
      const xs: number[] = []
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = pts[i * 2 + 1]!
        const yj = pts[j * 2 + 1]!
        if (yi > py !== yj > py) xs.push(pts[i * 2]! + ((py - yi) / (yj - yi)) * (pts[j * 2]! - pts[i * 2]!))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]!); x < Math.round(xs[k + 1]!); x++) this.set(x, y, c)
    }
    return this
  }

  /** Vertical gradient, banded (pixel art has no smooth gradients): `steps` flat bands. */
  gradV(x: number, y: number, w: number, h: number, top: Color, bottom: Color, steps = 4): this {
    for (let i = 0; i < h; i++) {
      const t = Math.floor((i / Math.max(1, h - 1)) * steps) / steps
      this.rect(x, y + i, w, 1, mix(top, bottom, t))
    }
    return this
  }

  /** Brightness noise over a rectangle, stable for a seed: texture for walls, ground, fabric. */
  noise(x: number, y: number, w: number, h: number, amount: number, seed = 1): this {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        const c = this.get(xx, yy)
        if (c >>> 24 === 0) continue
        const n = ((Math.imul(xx * 374761393 + yy * 668265263 + seed * 2246822519, 3266489917) >>> 16) & 255) / 255
        this.data[yy * this.w + xx] = shade(c, 1 + (n - 0.5) * amount)
      }
    return this
  }

  /** Copies `src` onto this buffer at (dx, dy), blending translucent pixels; mirrored if asked. */
  blit(src: Pix, dx: number, dy: number, flipX = false): this {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.data[y * src.w + (flipX ? src.w - 1 - x : x)]!
        if (c >>> 24) this.set(dx + x, dy + y, c)
      }
    return this
  }

  /** A one-pixel outline around everything opaque (selection, emphasis, readable sprites). */
  outline(c: Color): this {
    const copy = this.data.slice()
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : copy[y * this.w + x]! >>> 24)
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (at(x, y)) continue
        if (at(x - 1, y) > 128 || at(x + 1, y) > 128 || at(x, y - 1) > 128 || at(x, y + 1) > 128) this.data[y * this.w + x] = c
      }
    return this
  }

  /** Recolours every opaque pixel of `from` to `to` (palette swaps). */
  swap(from: Color, to: Color): this {
    for (let i = 0; i < this.data.length; i++) if (this.data[i] === from) this.data[i] = to
    return this
  }

  /** Draws text in the 3x5 pixel font (upper case). Returns the width drawn. */
  text(s: string, x: number, y: number, c: Color, scale = 1): number {
    let cx = x
    for (const ch of s.toUpperCase()) {
      const g = GLYPHS[ch] ?? GLYPHS['?']!
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 3; col++)
          if (g[row * 3 + col] === '#') this.rect(cx + col * scale, y + row * scale, scale, scale, c)
      cx += 4 * scale
    }
    return cx - x - scale
  }
}

/** Width of `s` in the 3x5 font. */
export const textWidth = (s: string, scale = 1) => Math.max(0, s.length * 4 * scale - scale)

const G5 = (rows: string) => rows.replace(/ /g, '')
const GLYPHS: Record<string, string> = {
  A: G5('.#. #.# ### #.# #.#'), B: G5('##. #.# ##. #.# ##.'), C: G5('.## #.. #.. #.. .##'), D: G5('##. #.# #.# #.# ##.'),
  E: G5('### #.. ##. #.. ###'), F: G5('### #.. ##. #.. #..'), G: G5('.## #.. #.# #.# .##'), H: G5('#.# #.# ### #.# #.#'),
  I: G5('### .#. .#. .#. ###'), J: G5('..# ..# ..# #.# .#.'), K: G5('#.# #.# ##. #.# #.#'), L: G5('#.. #.. #.. #.. ###'),
  M: G5('#.# ### ### #.# #.#'), N: G5('##. #.# #.# #.# #.#'), O: G5('.#. #.# #.# #.# .#.'), P: G5('##. #.# ##. #.. #..'),
  Q: G5('.#. #.# #.# ##. .##'), R: G5('##. #.# ##. #.# #.#'), S: G5('.## #.. .#. ..# ##.'), T: G5('### .#. .#. .#. .#.'),
  U: G5('#.# #.# #.# #.# ###'), V: G5('#.# #.# #.# #.# .#.'), W: G5('#.# #.# ### ### #.#'), X: G5('#.# #.# .#. #.# #.#'),
  Y: G5('#.# #.# .#. .#. .#.'), Z: G5('### ..# .#. #.. ###'),
  '0': G5('### #.# #.# #.# ###'), '1': G5('.#. ##. .#. .#. ###'), '2': G5('##. ..# .#. #.. ###'), '3': G5('##. ..# .#. ..# ##.'),
  '4': G5('#.# #.# ### ..# ..#'), '5': G5('### #.. ##. ..# ##.'), '6': G5('.## #.. ### #.# ###'), '7': G5('### ..# .#. .#. .#.'),
  '8': G5('### #.# ### #.# ###'), '9': G5('### #.# ### ..# ##.'),
  ' ': G5('... ... ... ... ...'), '.': G5('... ... ... ... .#.'), ',': G5('... ... ... .#. #..'), '!': G5('.#. .#. .#. ... .#.'),
  '?': G5('##. ..# .#. ... .#.'), '-': G5('... ... ### ... ...'), '+': G5('... .#. ### .#. ...'), ':': G5('... .#. ... .#. ...'),
  '/': G5('..# ..# .#. #.. #..'), $: G5('.## ##. .#. .## ##.'), '&': G5('.#. #.# .#. #.# .##'), "'": G5('.#. .#. ... ... ...'),
  '%': G5('#.# ..# .#. #.. #.#'), '#': G5('#.# ### #.# ### #.#'), '(': G5('.#. #.. #.. #.. .#.'), ')': G5('.#. ..# ..# ..# .#.'),
  '*': G5('... #.# .#. #.# ...'), '=': G5('... ### ... ### ...'), '@': G5('### #.# ### #.. ###'), '<': G5('..# .#. #.. .#. ..#'),
  '>': G5('#.. .#. ..# .#. #..'), _: G5('... ... ... ... ###'), '"': G5('#.# #.# ... ... ...'), ';': G5('... .#. ... .#. #..'), '♥': G5('#.# ### ### .#. ...'),
}
