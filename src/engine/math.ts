// Seeded randomness, hashing and noise. Everything the world generates (the city, every
// building's look, every NPC) comes from these, so the page and the server build the same
// world from the same seed without sending it over the wire.

/** 32-bit FNV-1a of a string, mixed. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return mix32(h)
}

/** A well-mixed 32-bit hash of integers. */
export function hash(...n: number[]): number {
  let h = 0x9e3779b9
  for (const v of n) {
    h ^= Math.imul((v | 0) ^ (v / 4294967296) | 0, 0x85ebca6b)
    h = Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64
  }
  return mix32(h)
}

export function mix32(h: number): number {
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d)
  h ^= h >>> 15
  h = Math.imul(h, 0x846ca68b)
  h ^= h >>> 16
  return h >>> 0
}

/** Uniform in [0, 1) from integers. */
export const hash01 = (...n: number[]) => hash(...n) / 4294967296

export interface Rng {
  /** [0, 1) */
  (): number
  int(min: number, max: number): number
  range(min: number, max: number): number
  pick<T>(list: readonly T[]): T
  chance(p: number): boolean
  /** Picks by weight: entries are [value, weight]. */
  weighted<T>(list: readonly (readonly [T, number])[]): T
  shuffle<T>(list: T[]): T[]
  /** Normal-ish (sum of three uniforms) with the given mean and spread. */
  normal(mean: number, spread: number): number
}

/** mulberry32. */
export function rng(seed: number | string): Rng {
  let a = typeof seed === 'string' ? hashStr(seed) : seed >>> 0
  const next = (() => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }) as Rng
  next.int = (min, max) => min + Math.floor(next() * (max - min + 1))
  next.range = (min, max) => min + next() * (max - min)
  next.pick = (list) => list[Math.floor(next() * list.length)]!
  next.chance = (p) => next() < p
  next.weighted = (list) => {
    let total = 0
    for (const [, w] of list) total += w
    let r = next() * total
    for (const [v, w] of list) {
      r -= w
      if (r <= 0) return v
    }
    return list[list.length - 1]![0]
  }
  next.shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      ;[list[i], list[j]] = [list[j]!, list[i]!]
    }
    return list
  }
  next.normal = (mean, spread) => mean + ((next() + next() + next()) / 1.5 - 1) * spread
  return next
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Value noise in [0, 1). */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = smooth(x - xi)
  const yf = smooth(y - yi)
  const a = hash01(xi, yi, seed)
  const b = hash01(xi + 1, yi, seed)
  const c = hash01(xi, yi + 1, seed)
  const d = hash01(xi + 1, yi + 1, seed)
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
}

/** Fractal value noise in [0, 1). */
export function fbm(x: number, y: number, seed = 0, octaves = 3): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, seed + i * 131) * amp
    norm += amp
    x *= 2.03
    y *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Distance from a point to a segment, and where along it (0..1) the nearest point is. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1)
  const x = ax + dx * t - px
  const y = ay + dy * t - py
  return [Math.sqrt(x * x + y * y), t]
}

/** Even-odd point in polygon (flat [x0, y0, x1, y1, ...]). */
export function inPoly(px: number, py: number, pts: readonly number[]): boolean {
  let inside = false
  const n = pts.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2]!
    const yi = pts[i * 2 + 1]!
    const xj = pts[j * 2]!
    const yj = pts[j * 2 + 1]!
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Formats money the way the game shows it: $1.2M, $45.3K, $812. */
export function money(n: number): string {
  const sign = n < 0 ? '-' : ''
  const a = Math.abs(n)
  if (a >= 1e12) return `${sign}$${(a / 1e12).toFixed(2)}T`
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`
  if (a >= 1e4) return `${sign}$${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`
}
