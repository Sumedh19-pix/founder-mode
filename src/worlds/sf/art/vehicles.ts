// Vehicles, painted per direction. Conventions are in ./ART.md.
//
// Every view is an oblique top-down projection: a top face (lit) above a south face. Side views are
// painted facing left and mirrored for right; their labels are drawn after the mirror so they read.
import { type Color, Pix, hex, hueShade, rgb, textWidth, withAlpha } from '../../../engine/art/pix'
import { hash01 } from '../../../engine/math'
import type { Dir } from '../../../engine/types'

export type VehicleKind =
  | 'car'
  | 'waymore'
  | 'bus'
  | 'cable_car'
  | 'tezla'
  | 'cyberbruck'
  | 'police'
  | 'scooter'
  | 'bike'
  | 'ferry'
  | 'sailboat'
  | 'container_ship'
  | 'bart_train'
  | 'caltrain'

export const VEHICLE_KINDS: readonly VehicleKind[] = ['car', 'waymore', 'bus', 'cable_car', 'tezla', 'cyberbruck', 'police', 'scooter', 'bike', 'ferry', 'sailboat', 'container_ship', 'bart_train', 'caltrain']

type Size = readonly [number, number]
/** [side (left/right), down, up] sprite sizes. */
const SIZES: Record<VehicleKind, readonly [Size, Size, Size]> = {
  car: [[70, 42], [38, 68], [38, 68]],
  waymore: [[70, 48], [38, 70], [38, 70]],
  bus: [[134, 66], [48, 124], [48, 124]],
  cable_car: [[104, 70], [46, 100], [46, 100]],
  tezla: [[70, 40], [38, 66], [38, 66]],
  cyberbruck: [[78, 46], [40, 74], [40, 74]],
  police: [[70, 46], [38, 68], [38, 68]],
  scooter: [[34, 24], [24, 24], [24, 24]],
  bike: [[44, 28], [24, 28], [24, 28]],
  ferry: [[208, 84], [76, 160], [76, 160]],
  sailboat: [[70, 100], [40, 104], [40, 104]],
  container_ship: [[324, 116], [76, 320], [76, 320]],
  bart_train: [[260, 68], [56, 164], [56, 164]],
  caltrain: [[260, 84], [56, 180], [56, 180]],
}

/** Sprite size in art pixels for a vehicle facing `dir`. */
export function vehicleSize(kind: VehicleKind, dir: Dir): readonly [number, number] {
  const s = SIZES[kind]
  return dir === 1 || dir === 2 ? s[0] : dir === 0 ? s[1] : s[2]
}

const FRAMES: Record<VehicleKind, number> = {
  car: 2,
  waymore: 4,
  bus: 2,
  cable_car: 2,
  tezla: 2,
  cyberbruck: 2,
  police: 2,
  scooter: 2,
  bike: 2,
  ferry: 2,
  sailboat: 2,
  container_ship: 2,
  bart_train: 1,
  caltrain: 1,
}

/** How many animation frames a vehicle has (wheels, a spinning roof sensor, a wake). */
export const vehicleFrames = (kind: VehicleKind): number => FRAMES[kind]

/** How many colour or livery variants a kind has (`variant` is taken modulo this). */
export const vehicleVariants = (kind: VehicleKind): number =>
  kind === 'car' ? CAR_COLORS.length : kind === 'tezla' ? TEZLA_COLORS.length : kind === 'container_ship' ? 4 : kind === 'sailboat' ? 3 : 1

/**
 * How far a rider's feet sit above the ground the vehicle stands on: the scooter's deck, the bike's pedals; 0
 * for the rest. A vehicle's wheels meet the ground three rows above its sprite's bottom edge, as a person's
 * feet do in theirs, so drawing the rider anchored like the vehicle and raised by this many pixels puts them on it.
 */
export function riderLift(kind: VehicleKind): number {
  return kind === 'scooter' ? 5 : kind === 'bike' ? 6 : 0
}

/** Paints `kind` facing `dir` into `p` (sized by vehicleSize), bottom-centre on the vehicle's position. */
export function paintVehicle(p: Pix, kind: VehicleKind, dir: Dir, frame: number, variant: number): void {
  const f = frame % FRAMES[kind]
  const v = Math.abs(variant | 0)
  if (dir === 1 || dir === 2) side(p, dir === 2, (q, labels) => SIDE[kind](q, f, v, labels))
  else END[kind](p, dir === 3, f, v)
}

// ---------------------------------------------------------------- palette and helpers

const OUTLINE = rgb(28, 22, 38)
const SHADOW = rgb(0, 0, 0, 72)
const TIRE = hex('#1d1b22')
const TIRE_L = hex('#3b3843')
const RIM = hex('#a9acb6')
const RIM_D = hex('#6c6f7a')
const RIM_H = hex('#e4e6ec')
const GLASS = hex('#243147')
const GLASS_M = hex('#34496a')
const GLASS_L = hex('#7896b6')
const GLASS_H = hex('#c6dcec')
const HEAD = hex('#fff3c4')
const AMBER = hex('#f0a838')
const TAIL = hex('#d22f3a')
const TAIL_D = hex('#8a1d2a')
const PLATE = hex('#efece2')
const TRIM = hex('#34323b')
const CHROME = hex('#cdd0d8')
const WATER_D = withAlpha(hex('#1d3e5c'), 150)
const FOAM = hex('#eef6fa')

interface Label {
  text: string
  x: number
  y: number
  c: Color
}

/** Paints a left-facing side view, mirrors it for right, then draws its labels unmirrored. */
function side(p: Pix, right: boolean, paint: (q: Pix, labels: Label[]) => void): void {
  const q = new Pix(p.w, p.h)
  const labels: Label[] = []
  paint(q, labels)
  p.blit(q, 0, 0, right)
  for (const l of labels) p.text(l.text, right ? p.w - l.x - textWidth(l.text) : l.x, l.y, l.c)
}

/** Paints into a clear layer, outlines it and copies it onto `p` (over a shadow painted first). */
function layer(p: Pix, outline: Color | null, paint: (q: Pix) => void): void {
  const q = new Pix(p.w, p.h)
  paint(q)
  if (outline !== null) q.outline(outline)
  p.blit(q, 0, 0)
}

/** A rectangle with rounded corners: radii [top-left, top-right, bottom-right, bottom-left]. */
function rrect(p: Pix, x: number, y: number, w: number, h: number, r: number | readonly [number, number, number, number], c: Color): void {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r
  const cut = (rad: number, i: number, fromBottom: boolean) => {
    if (rad <= 0) return 0
    const k = fromBottom ? h - 1 - i : i
    if (k >= rad) return 0
    const dy = rad - k - 0.5
    return Math.max(0, Math.ceil(rad - Math.sqrt(Math.max(0, rad * rad - dy * dy)) - 0.25))
  }
  for (let i = 0; i < h; i++) {
    const l = Math.max(cut(tl, i, false), cut(bl, i, true))
    const rr = Math.max(cut(tr, i, false), cut(br, i, true))
    if (w - l - rr > 0) p.rect(x + l, y + i, w - l - rr, 1, c)
  }
}

/** A prism: the polygon `pts` is the top face; its south faces hang `h` pixels below it, coloured by depth. */
function extrude(p: Pix, pts: readonly number[], h: number, sideColor: (i: number) => Color, top: Color | null): void {
  for (let i = h; i >= 1; i--)
    p.poly(
      pts.map((v, k) => (k % 2 ? v + i : v)),
      sideColor(i),
    )
  if (top !== null) p.poly(pts, top)
}

/** A side-view wheel; the bright spoke moves between frames so it turns. */
function wheel(p: Pix, cx: number, cy: number, r: number, frame: number, rim = RIM): void {
  p.disc(cx, cy, r, TIRE)
  p.disc(cx, cy, r - 1, TIRE_L)
  p.disc(cx, cy, r - 2, hueShade(rim, 0.65))
  p.disc(cx - 0.4, cy - 0.4, r - 2.6, rim)
  const ix = Math.floor(cx)
  const iy = Math.floor(cy)
  p.set(ix, iy, TIRE)
  if (r >= 4) {
    if (frame % 2) {
      p.set(ix - 1, iy + 1, RIM_H)
      p.set(ix + 1, iy - 1, RIM_D)
    } else {
      p.set(ix - 1, iy - 1, RIM_H)
      p.set(ix + 1, iy + 1, RIM_D)
    }
  }
}

/** A light glass streak across a pane, lit from the upper left. */
function glint(p: Pix, x: number, y: number, len: number, c = GLASS_L): void {
  for (let i = 0; i < len; i++) p.set(x + i, y - i, c)
}

// ---------------------------------------------------------------- cars

interface Car {
  body: Color
  /** Side-view length of the body and its width seen from the front. */
  len: number
  wid: number
  /** Depth of the top face in side views, height of the body's side, height of the cabin. */
  top: number
  bodyH: number
  cabH: number
  /** Along the body from the nose: windshield base, roof front, roof back, rear glass base. */
  cab: readonly [number, number, number, number]
  axles: readonly [number, number]
  wheelR: number
  angular?: boolean
  /** Door panels in another colour (police). */
  doors?: Color
  roof?: Color
  glassRoof?: boolean
  grille?: 'sedan' | 'none' | 'police' | 'bar'
  handles?: boolean
}

const CAR_COLORS = ['#b8383a', '#2f5d9a', '#e6e2d8', '#2b2b32', '#9ea3ab', '#3f6b4e', '#d39a3a', '#5f7f9a'] as const
const TEZLA_COLORS = ['#eef0f2', '#202126', '#b0222c', '#2a3d63'] as const

const SEDAN: Omit<Car, 'body'> = {
  len: 64,
  wid: 34,
  top: 12,
  bodyH: 12,
  cabH: 8,
  cab: [0.28, 0.44, 0.68, 0.84],
  axles: [0.19, 0.8],
  wheelR: 5.5,
  grille: 'sedan',
  handles: true,
}

const carLook = (v: number): Car => ({ ...SEDAN, body: hex(CAR_COLORS[v % CAR_COLORS.length]!) })
const tezlaLook = (v: number): Car => ({
  ...SEDAN,
  body: hex(TEZLA_COLORS[v % TEZLA_COLORS.length]!),
  top: 12,
  bodyH: 11,
  cabH: 7,
  cab: [0.26, 0.46, 0.64, 0.9],
  glassRoof: true,
  grille: 'none',
  handles: false,
})
const POLICE: Car = { ...SEDAN, body: hex('#1e1f25'), doors: hex('#f1f1ee'), roof: hex('#f1f1ee'), grille: 'police' }
const WAYMORE: Car = { ...SEDAN, body: hex('#e9ecef'), bodyH: 13, cabH: 9, cab: [0.28, 0.44, 0.72, 0.86], grille: 'none' }
const CYBER: Car = {
  len: 72,
  wid: 36,
  top: 13,
  bodyH: 13,
  cabH: 11,
  cab: [0.27, 0.48, 0.5, 0.97],
  axles: [0.18, 0.8],
  wheelR: 6,
  angular: true,
  body: hex('#b9bdc3'),
  grille: 'bar',
}

interface SideGeo {
  x0: number
  x1: number
  G: number
  bodyBot: number
  bodyTop: number
  topTop: number
  cbase: number
  ctop: number
  rd: number
  f: readonly [number, number, number, number]
  mid: number
}

function carSideGeo(q: Pix, c: Car): SideGeo {
  const x0 = (q.w - c.len) >> 1
  const G = q.h - 3
  const bodyBot = G - 3
  const bodyTop = bodyBot - c.bodyH
  const inset = 2
  const cbase = bodyTop - inset
  const ctop = cbase - c.cabH
  const at = (t: number) => Math.round(x0 + t * c.len)
  const f = [at(c.cab[0]), at(c.cab[1]), at(c.cab[2]), at(c.cab[3])] as const
  return { x0, x1: x0 + c.len, G, bodyBot, bodyTop, topTop: bodyTop - c.top, cbase, ctop, rd: c.top - inset * 2, f, mid: Math.round((f[1] + f[2]) / 2) }
}

/** A car facing left: nose at the left. */
function carSide(q: Pix, c: Car, frame: number, extra?: (q: Pix, g: SideGeo) => void): SideGeo {
  const g = carSideGeo(q, c)
  const { x0, x1, G, bodyBot, bodyTop, topTop, cbase, ctop, rd, f } = g
  const B = c.body
  const BL = hueShade(B, 1.14)
  const BH = hueShade(B, 1.32)
  const BD = hueShade(B, 0.74)
  const BDD = hueShade(B, 0.58)
  const D = c.doors ?? B
  q.ellipse(q.w / 2, G + 0.5, c.len / 2 + 2, 2.6, SHADOW)
  layer(q, OUTLINE, (p) => {
    const r = c.angular ? 0 : 3
    // top face (hood and trunk), then the side
    rrect(p, x0, topTop, c.len, c.top, c.angular ? [4, 0, 0, 0] : [r, 2, 0, 0], BL)
    p.hline(x0 + 2, x1 - 2, bodyTop - 1, BH)
    rrect(p, x0, bodyTop, c.len, c.bodyH, c.angular ? 0 : [1, 1, 2, 3], B)
    if (c.doors) p.rect(g.f[0] + 1, bodyTop, g.f[3] - g.f[0] - 2, c.bodyH - 3, D)
    p.hline(x0 + 1, x1 - 2, bodyTop, hueShade(D === B ? B : B, 1.2))
    p.rect(x0 + 1, bodyBot - 3, c.len - 2, 2, BD)
    p.rect(x0 + 2, bodyBot - 1, c.len - 4, 1, BDD)
    if (c.angular) {
      p.noise(x0, topTop, c.len, bodyBot - topTop, 0.08, 3)
      // the crease that runs the length of the body
      p.hline(x0 + 1, x1 - 2, bodyTop + 5, hueShade(B, 0.88))
    }
    // wheel arches and wheels
    for (const a of c.axles) {
      const cx = Math.round(x0 + a * c.len) + 0.5
      const cy = G - c.wheelR + 0.5
      if (c.angular) {
        p.poly([cx - c.wheelR - 3, bodyBot, cx - c.wheelR, cy - c.wheelR - 2, cx + c.wheelR, cy - c.wheelR - 2, cx + c.wheelR + 3, bodyBot], hex('#2c2c33'))
      } else p.ellipse(cx, cy, c.wheelR + 1.5, c.wheelR + 1.5, BDD)
      p.ellipse(cx, cy, c.wheelR + 0.6, c.wheelR + 0.6, TIRE)
      wheel(p, cx, cy, c.wheelR, frame)
    }
    // cabin: sloped glass top faces, the roof, then the side with its windows
    p.poly([f[0], cbase - rd, f[1], ctop - rd, f[1], ctop, f[0], cbase], GLASS_M)
    glint(p, f[0] + 2, cbase - 3, 3)
    glint(p, f[0] + 1, cbase - rd + 2, 2, GLASS_H)
    if (f[3] > f[2]) p.poly([f[2], ctop - rd, f[3], cbase - rd, f[3], cbase, f[2], ctop], c.angular ? hueShade(B, 0.95) : GLASS)
    if (f[2] > f[1]) p.rect(f[1], ctop - rd, f[2] - f[1], rd, c.glassRoof ? GLASS : (c.roof ?? BL))
    if (c.glassRoof) {
      glint(p, f[1] + 3, ctop - 2, 4, GLASS_M)
      p.hline(f[1], f[2] - 1, ctop - 1, hueShade(B, 1.2))
    }
    if (c.angular) {
      p.noise(f[2], ctop - rd, f[3] - f[2], cbase - ctop + rd, 0.08, 4)
      p.line(f[2], ctop - rd, f[3], cbase - rd, hueShade(B, 1.25))
    }
    p.poly([f[0], cbase, f[1], ctop, f[2], ctop, f[3], cbase], c.roof ?? D)
    if (c.angular) {
      const wEnd = f[1] + 12
      p.poly([f[0] + 3, cbase - 1, f[1] + 1, ctop + 2, wEnd, ctop + 2 + Math.round(((wEnd - f[1]) * c.cabH) / (f[3] - f[2])), wEnd, cbase - 1], GLASS_M)
    } else {
      p.poly([f[0] + 3, cbase, f[1] + 1, ctop + 1, f[2] - 1, ctop + 1, f[3] - 3, cbase], GLASS_M)
      p.rect(g.mid - 1, ctop + 1, 2, c.cabH - 1, c.roof ?? D)
      glint(p, f[1] + 1, ctop + 4, 3)
      glint(p, g.mid + 3, ctop + 4, 3)
    }
    // doors, handles, mirror
    const dl = hueShade(D, 0.72)
    const doorBot = bodyBot - 3
    p.vline(f[0] + 1, bodyTop + 1, doorBot - 1, dl)
    p.vline(g.mid, bodyTop + 1, doorBot - 1, dl)
    if (!c.angular) p.vline(f[3] - 2, bodyTop + 1, doorBot - 1, dl)
    if (c.handles) {
      p.rect(g.mid - 6, bodyTop + 3, 3, 1, hueShade(D, 1.35))
      p.rect(f[3] - 8, bodyTop + 3, 3, 1, hueShade(D, 1.35))
    }
    p.rect(f[0] - 1, cbase - 2, 3, 2, D)
    p.set(f[0] - 1, cbase - 2, hueShade(D, 1.3))
    // lights and bumpers
    if (c.angular) {
      p.hline(x0, x0 + 3, bodyTop - 1, HEAD)
      p.hline(x1 - 4, x1 - 1, bodyTop + 1, TAIL)
    } else {
      p.rect(x0 + 1, bodyTop + 1, 3, 2, HEAD)
      p.set(x0 + 4, bodyTop + 2, AMBER)
      p.rect(x1 - 3, bodyTop + 1, 2, 3, TAIL)
      p.set(x1 - 3, bodyTop + 1, hueShade(TAIL, 1.3))
      p.rect(x0, bodyBot - 4, 5, 3, TRIM)
      p.rect(x1 - 4, bodyBot - 4, 4, 3, TRIM)
    }
    extra?.(p, g)
  })
  return g
}

/** Seen end-on the cabin is drawn a little lower than in profile, so the roof stays over the car. */
const endCab = (c: Car) => Math.round(c.cabH * 0.75)

interface EndGeo {
  bx0: number
  bx1: number
  G: number
  bodyBot: number
  faceTop: number
  L: number
  inset: number
  /** Screen row of a point along the top face, by its fraction from the nose. */
  row: (t: number) => number
}

function endGeo(q: Pix, wid: number, len: number, bodyH: number, rear: boolean, k = 0.8): EndGeo {
  const bx0 = (q.w - wid) >> 1
  const G = q.h - 2
  const bodyBot = G - 1
  const faceTop = bodyBot - bodyH
  const L = Math.round(len * k)
  return { bx0, bx1: bx0 + wid, G, bodyBot, faceTop, L, inset: 3, row: (t) => Math.round(rear ? faceTop - (1 - t) * L : faceTop - t * L) }
}

/** A car seen from the front (`rear` false, driving toward the viewer) or the back. */
function carEnd(q: Pix, c: Car, rear: boolean, frame: number, extra?: (q: Pix, g: EndGeo) => void): EndGeo {
  const g = endGeo(q, c.wid, c.len, c.bodyH, rear)
  const { bx0, bx1, bodyBot, faceTop, L, row } = g
  const W = c.wid
  const B = c.body
  const BL = hueShade(B, 1.14)
  const BH = hueShade(B, 1.32)
  const BD = hueShade(B, 0.74)
  const ins = g.inset
  rrect(q, bx0, faceTop - L + c.bodyH + 1, W + 1, L + 2, 4, SHADOW)
  layer(q, OUTLINE, (p) => {
    // tyres peeking out at the sides
    for (const a of c.axles) {
      const gr = row(a) + c.bodyH
      p.rect(bx0 - 1, gr - c.wheelR * 2, 2, c.wheelR * 2 + 1, TIRE)
      p.rect(bx1 - 1, gr - c.wheelR * 2, 2, c.wheelR * 2 + 1, TIRE)
      p.vline(bx0 - 1, gr - c.wheelR * 2 + (frame % 2), gr - c.wheelR, TIRE_L)
    }
    // top face
    rrect(p, bx0, faceTop - L, W, L, c.angular ? [2, 2, 0, 0] : [4, 4, 0, 0], BL)
    p.vline(bx0, faceTop - L + 3, faceTop - 1, BH)
    p.vline(bx1 - 1, faceTop - L + 3, faceTop - 1, hueShade(B, 1.02))
    if (c.doors) {
      const a = Math.min(row(c.cab[0]), row(c.cab[3]))
      const b = Math.max(row(c.cab[0]), row(c.cab[3]))
      p.rect(bx0, a, 2, b - a, c.doors)
      p.rect(bx1 - 2, a, 2, b - a, hueShade(c.doors, 0.85))
    }
    if (c.angular) p.noise(bx0, faceTop - L, W, L, 0.07, 5)
    // cabin: far glass, roof, near glass (the near one faces the viewer)
    const gx0 = bx0 + ins
    const gx1 = bx1 - ins
    const wsTop = row(c.cab[1]) - endCab(c)
    const rgTop = row(c.cab[2]) - endCab(c)
    const shield = [gx0, row(c.cab[0]), gx0 + 1, wsTop, gx1 - 1, wsTop, gx1, row(c.cab[0])]
    const back = [gx0, row(c.cab[3]), gx0 + 1, rgTop, gx1 - 1, rgTop, gx1, row(c.cab[3])]
    const roofA = Math.min(wsTop, rgTop)
    const roofB = Math.max(wsTop, rgTop)
    const roofCol = c.glassRoof ? GLASS : (c.roof ?? BL)
    p.poly(rear ? shield : back, c.angular && !rear ? BL : GLASS)
    p.rect(gx0 + 1, roofA, gx1 - gx0 - 2, roofB - roofA, roofCol)
    if (!c.glassRoof && !c.angular) {
      p.hline(gx0 + 2, gx1 - 3, roofA, hueShade(roofCol, 1.2))
      p.vline(gx0 + 1, roofA, roofB - 1, hueShade(roofCol, 1.2))
    }
    // side windows, seen at a glance down both flanks of the cabin
    p.vline(gx0, roofA + 1, roofB - 1, GLASS)
    p.vline(gx1 - 1, roofA + 1, roofB - 1, GLASS)
    if (c.glassRoof) glint(p, gx0 + 3, roofB - 3, 5, GLASS_M)
    if (c.angular) p.noise(gx0, roofA, gx1 - gx0, roofB - roofA, 0.07, 6)
    if (rear && c.angular) {
      // the tonneau cover slopes all the way back to the tailgate
      p.poly(back, hueShade(B, 1.05))
      for (let y = rgTop + 5; y < row(c.cab[3]) - 1; y += 3) p.hline(gx0 + 1, gx1 - 2, y, hueShade(B, 0.9))
      p.rect(gx0 + 2, rgTop, gx1 - gx0 - 4, 3, GLASS)
    } else {
      p.poly(rear ? back : shield, GLASS_M)
      const nearTop = rear ? rgTop : wsTop
      const nearBot = rear ? row(c.cab[3]) : row(c.cab[0])
      glint(p, gx0 + 3, nearBot - 2, Math.min(5, nearBot - nearTop - 2))
      glint(p, gx0 + 8, nearBot - 2, Math.min(3, nearBot - nearTop - 2), GLASS_H)
    }
    // hood creases
    if (!c.angular) {
      const [ha, hb] = rear ? [faceTop - L + 3, row(c.cab[0]) - 1] : [row(c.cab[0]) + 1, faceTop - 2]
      p.vline(bx0 + 8, ha, hb, hueShade(B, 1.04))
      p.vline(bx1 - 9, ha, hb, hueShade(B, 1.04))
    }
    // mirrors
    const mr = row(c.cab[0]) - 2
    p.rect(bx0 - 2, mr, 2, 2, c.doors ?? B)
    p.rect(bx1, mr, 2, 2, hueShade(c.doors ?? B, 0.8))
    // the end face: nose or tail
    rrect(p, bx0, faceTop, W, c.bodyH, c.angular ? [0, 0, 1, 1] : [0, 0, 3, 3], B)
    p.hline(bx0 + 1, bx1 - 2, faceTop, BH)
    p.rect(bx0 + 1, bodyBot - 3, W - 2, 2, BD)
    if (c.angular) {
      p.noise(bx0, faceTop, W, c.bodyH, 0.07, 7)
      p.hline(bx0 + 1, bx1 - 2, faceTop + 1, rear ? TAIL : HEAD)
      if (rear) p.hline(bx0 + 1, bx1 - 2, faceTop + 2, TAIL_D)
      p.rect(bx0 + 1, bodyBot - 3, W - 2, 3, hex('#2c2c33'))
    } else if (rear) {
      p.rect(bx0 + 1, faceTop + 2, 7, 3, TAIL)
      p.rect(bx1 - 8, faceTop + 2, 7, 3, TAIL)
      p.hline(bx0 + 1, bx0 + 7, faceTop + 2, hueShade(TAIL, 1.35))
      p.hline(bx1 - 8, bx1 - 2, faceTop + 2, hueShade(TAIL, 1.35))
      if (c.grille !== 'none') p.rect(bx0 + (W >> 1) - 5, faceTop + 5, 10, 4, PLATE)
      p.rect(bx0 + 1, bodyBot - 3, W - 2, 3, TRIM)
    } else {
      p.rect(bx0 + 1, faceTop + 2, 7, 3, HEAD)
      p.rect(bx1 - 8, faceTop + 2, 7, 3, HEAD)
      p.set(bx0 + 1, faceTop + 4, AMBER)
      p.set(bx1 - 2, faceTop + 4, AMBER)
      if (c.grille === 'sedan' || c.grille === 'police') {
        p.rect(bx0 + 10, faceTop + 3, W - 20, 4, TRIM)
        p.hline(bx0 + 10, bx1 - 11, faceTop + 4, CHROME)
      }
      if (c.grille !== 'none') p.rect(bx0 + (W >> 1) - 5, faceTop + 7, 10, 3, PLATE)
      p.rect(bx0 + 1, bodyBot - 2, W - 2, 2, TRIM)
      if (c.grille === 'none') p.rect(bx0 + 9, faceTop + 7, W - 18, 2, TRIM)
      if (c.grille === 'police') {
        // push bar
        p.rect(bx0 + 7, faceTop + 2, 2, c.bodyH - 1, hex('#18181c'))
        p.rect(bx1 - 9, faceTop + 2, 2, c.bodyH - 1, hex('#18181c'))
        p.hline(bx0 + 7, bx1 - 8, faceTop + 6, hex('#18181c'))
      }
    }
    extra?.(p, g)
  })
  return g
}

// ---------------------------------------------------------------- per-kind painters

type SidePaint = (q: Pix, frame: number, variant: number, labels: Label[]) => void
type EndPaint = (p: Pix, rear: boolean, frame: number, variant: number) => void

const SIDE: Record<VehicleKind, SidePaint> = {
  car: (q, f, v) => void carSide(q, carLook(v), f),
  tezla: (q, f, v) => void carSide(q, tezlaLook(v), f),
  police: (q, f, _v, labels) => {
    const g = carSide(q, POLICE, f, (p, g) => lightBarSide(p, g, f))
    labels.push({ text: 'POLICE', x: g.f[0] + 3, y: g.bodyTop + 3, c: hex('#1e1f25') })
  },
  waymore: (q, f, _v, labels) => {
    const g = carSide(q, WAYMORE, f, (p, g) => {
      lidarSide(p, g, f)
      // corner sensors on the front and rear fenders
      p.rect(g.x0 + 6, g.bodyTop - 2, 3, 2, hex('#23262c'))
      p.set(g.x0 + 6, g.bodyTop - 2, hex('#5a6470'))
      p.rect(g.x1 - 8, g.bodyTop - 2, 3, 2, hex('#23262c'))
      p.rect(g.x0 + 1, g.bodyTop + 6, 2, 2, hex('#23262c'))
    })
    labels.push({ text: 'WAYMORE', x: g.f[0] + 2, y: g.bodyTop + 4, c: hex('#3f7f8c') })
  },
  cyberbruck: (q, f) => void carSide(q, CYBER, f),
  bus: busSide,
  cable_car: cableCarSide,
  scooter: scooterSide,
  bike: bikeSide,
  ferry: ferrySide,
  sailboat: sailboatSide,
  container_ship: shipSide,
  bart_train: (q, f, v, labels) => trainSide(q, f, v, labels, 'bart'),
  caltrain: (q, f, v, labels) => trainSide(q, f, v, labels, 'caltrain'),
}

const END: Record<VehicleKind, EndPaint> = {
  car: (p, rear, f, v) => void carEnd(p, carLook(v), rear, f),
  tezla: (p, rear, f, v) =>
    void carEnd(p, tezlaLook(v), rear, f, (q, g) => {
      if (!rear) return
      const t = 'TEZLA'
      q.text(t, g.bx0 + ((g.bx1 - g.bx0 - textWidth(t)) >> 1), g.faceTop + 5, hueShade(tezlaLook(v).body, tezlaLook(v).body === hex(TEZLA_COLORS[0]) ? 0.55 : 1.6))
    }),
  police: (p, rear, f) =>
    void carEnd(p, POLICE, rear, f, (q, g) => {
      lightBarEnd(q, g, POLICE, f)
      if (!rear) q.text('POLICE', g.bx0 + ((g.bx1 - g.bx0 - textWidth('POLICE')) >> 1), g.row(0.18) - 3, hex('#f1f1ee'))
    }),
  waymore: (p, rear, f) => void carEnd(p, WAYMORE, rear, f, (q, g) => lidarEnd(q, g, WAYMORE, f)),
  cyberbruck: (p, rear, f) => void carEnd(p, CYBER, rear, f),
  bus: busEnd,
  cable_car: cableCarEnd,
  scooter: scooterEnd,
  bike: bikeEnd,
  ferry: ferryEnd,
  sailboat: sailboatEnd,
  container_ship: shipEnd,
  bart_train: (p, rear, f, v) => trainEnd(p, rear, f, v, 'bart'),
  caltrain: (p, rear, f, v) => trainEnd(p, rear, f, v, 'caltrain'),
}

function lightBarSide(p: Pix, g: SideGeo, frame: number): void {
  const x = g.mid - 3
  const base = g.ctop - 1
  const d = g.rd - 2
  const red = frame % 2 ? hex('#ff4a4a') : hex('#8e2a30')
  const blue = frame % 2 ? hex('#2a3a8e') : hex('#4a7aff')
  p.rect(x, base - 2 - d, 7, d, hex('#2a2a30'))
  p.rect(x + 1, base - 2 - d, 5, d >> 1, red)
  p.rect(x + 1, base - 2 - d + (d >> 1), 5, d - (d >> 1), blue)
  p.rect(x, base - 2, 7, 2, blue)
  p.set(x + 1, base - 2, hueShade(blue, 1.4))
}

function lightBarEnd(p: Pix, g: EndGeo, c: Car, frame: number): void {
  const r = Math.round((g.row(c.cab[1]) + g.row(c.cab[2])) / 2) - endCab(c)
  const x0 = g.bx0 + 5
  const x1 = g.bx1 - 5
  const red = frame % 2 ? hex('#ff4a4a') : hex('#8e2a30')
  const blue = frame % 2 ? hex('#2a3a8e') : hex('#4a7aff')
  const mid = (x0 + x1) >> 1
  p.rect(x0, r - 5, x1 - x0, 3, hex('#2a2a30'))
  p.rect(x0 + 1, r - 5, mid - x0 - 1, 2, hueShade(red, 1.15))
  p.rect(mid, r - 5, x1 - mid - 1, 2, hueShade(blue, 1.15))
  p.rect(x0, r - 2, mid - x0, 2, red)
  p.rect(mid, r - 2, x1 - mid, 2, blue)
}

function lidarSide(p: Pix, g: SideGeo, frame: number): void {
  const cx = g.mid
  const base = g.ctop - (g.rd >> 1)
  const body = hex('#2b2f36')
  // the mast, the spinning drum and its cap
  p.rect(cx - 2, base - 2, 4, 2, hex('#d9dde1'))
  p.rect(cx - 3, base - 7, 6, 5, body)
  p.rect(cx - 3, base - 8, 6, 1, hex('#4b525c'))
  p.rect(cx - 2, base - 9, 4, 1, hex('#6c7480'))
  const sweep = [-2, 0, 2, 0][frame % 4]!
  p.vline(cx + sweep, base - 7, base - 3, hex('#7fe0e6'))
  if (frame % 4 === 1 || frame % 4 === 3) p.vline(cx + (frame % 4 === 1 ? 1 : -1), base - 7, base - 3, hex('#3c8a94'))
}

function lidarEnd(p: Pix, g: EndGeo, c: Car, frame: number): void {
  const cx = (g.bx0 + g.bx1) / 2
  const r = Math.round((g.row(c.cab[1]) + g.row(c.cab[2])) / 2) - endCab(c)
  const body = hex('#2b2f36')
  p.rect(Math.floor(cx) - 2, r - 2, 4, 2, hex('#d9dde1'))
  p.rect(Math.floor(cx) - 3, r - 7, 6, 5, body)
  p.ellipse(cx, r - 8, 3, 1.5, hex('#4b525c'))
  const sweep = [-2, 0, 2, 0][frame % 4]!
  p.vline(Math.floor(cx) + sweep, r - 7, r - 3, hex('#7fe0e6'))
  // fender sensors
  p.rect(g.bx0 - 1, g.row(0.12) - 3, 2, 3, body)
  p.rect(g.bx1 - 1, g.row(0.12) - 3, 2, 3, body)
}

// ---------------------------------------------------------------- shared big-vehicle helpers

/** An axis-aligned box: its top face spans rows [y, y + d), its south face the `h` rows below. */
function box(p: Pix, x: number, y: number, w: number, d: number, h: number, top: Color, south: Color): void {
  p.rect(x, y, w, d, top)
  p.rect(x, y + d, w, h, south)
}

/** A bike-style wheel: a tyre ring with spokes that turn between frames. */
function spokedWheel(p: Pix, cx: number, cy: number, r: number, frame: number, rim = hex('#b8bcc4')): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d <= r && d > r - 1.4) p.set(x, y, TIRE)
      else if (d <= r - 1.4 && d > r - 2.2) p.set(x, y, rim)
    }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI + (frame % 2) * (Math.PI / 8)
    const dx = Math.cos(a) * (r - 2)
    const dy = Math.sin(a) * (r - 2)
    p.line(cx - dx, cy - dy, cx + dx, cy + dy, withAlpha(rim, 200))
  }
  p.rect(Math.floor(cx) - 1, Math.floor(cy) - 1, 2, 2, hex('#55585f'))
}

// ---------------------------------------------------------------- Muni bus

const MUNI_RED = hex('#c4302b')
const BUS_WHITE = hex('#eceae4')
const BUS_GREY = hex('#a6aab1')
const BUS_ROOF = hex('#d6d7d3')
const BUS_EDGE = hex('#3b3d48')
const AD_PURPLE = hex('#5b3fa0')

function busSide(q: Pix, frame: number, _v: number, labels: Label[]): void {
  const len = 126
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 3
  const bodyBot = G - 3
  const bodyTop = bodyBot - 32
  const roofTop = bodyTop - 16
  q.ellipse(q.w / 2, G + 0.5, len / 2 + 3, 3, SHADOW)
  layer(q, BUS_EDGE, (p) => {
    // roof with its air-conditioning pod and hatches
    rrect(p, x0 + 1, roofTop, len - 2, 16, [4, 2, 0, 0], BUS_ROOF)
    p.hline(x0 + 3, x1 - 2, bodyTop - 1, hex('#f4f4f0'))
    p.hline(x0 + 3, x1 - 3, roofTop + 1, hueShade(BUS_ROOF, 0.92))
    box(p, x0 + 46, roofTop - 1, 40, 9, 4, hex('#e2e3df'), hex('#b3b5b8'))
    for (let x = x0 + 49; x < x0 + 84; x += 4) p.vline(x, roofTop + 1, roofTop + 6, hex('#c5c7c6'))
    p.rect(x0 + 14, roofTop + 4, 8, 6, hueShade(BUS_ROOF, 0.9))
    p.rect(x0 + 98, roofTop + 4, 8, 6, hueShade(BUS_ROOF, 0.9))
    // body side
    rrect(p, x0, bodyTop, len, 32, [3, 1, 1, 2], BUS_WHITE)
    p.hline(x0 + 2, x1 - 2, bodyTop, hex('#fbfbf8'))
    p.rect(x0, bodyBot - 6, len, 6, BUS_GREY)
    p.hline(x0, x1 - 1, bodyBot - 6, hueShade(BUS_GREY, 1.15))
    p.rect(x0 + 1, bodyBot - 2, len - 2, 2, hueShade(BUS_GREY, 0.72))
    p.rect(x0, bodyBot - 10, len, 4, MUNI_RED)
    p.hline(x0, x1 - 1, bodyBot - 10, hueShade(MUNI_RED, 1.2))
    // windows between the doors
    const winTop = bodyTop + 5
    const winBot = bodyTop + 16
    for (const [a, b] of [
      [x0 + 20, x0 + 63],
      [x0 + 78, x1 - 4],
    ] as const) {
      p.rect(a, winTop, b - a, winBot - winTop, GLASS_M)
      p.rect(a, winTop, b - a, 2, GLASS)
      for (let x = a + 11; x < b - 2; x += 11) p.rect(x, winTop, 2, winBot - winTop, BUS_WHITE)
      for (let x = a + 3; x < b - 4; x += 11) glint(p, x, winBot - 2, 4)
    }
    // doors: glass leaves in a dark frame
    for (const dx of [x0 + 5, x0 + 64]) {
      p.rect(dx, bodyTop + 4, 13, bodyBot - bodyTop - 5, TRIM)
      p.rect(dx + 1, bodyTop + 5, 5, bodyBot - bodyTop - 8, GLASS_M)
      p.rect(dx + 7, bodyTop + 5, 5, bodyBot - bodyTop - 8, GLASS_M)
      glint(p, dx + 2, bodyTop + 12, 3)
      glint(p, dx + 8, bodyTop + 12, 3)
    }
    // the nose: wrap-around windshield, destination sign, lights
    p.rect(x0, bodyTop + 4, 3, 16, GLASS)
    p.set(x0 + 1, bodyTop + 6, GLASS_L)
    p.rect(x0 + 1, bodyTop + 1, 18, 3, TRIM)
    for (let x = x0 + 3; x < x0 + 17; x += 2) p.set(x, bodyTop + 2, AMBER)
    p.rect(x0, bodyBot - 9, 2, 2, HEAD)
    p.rect(x1 - 2, bodyTop + 13, 2, 8, TAIL)
    // bike rack folded on the nose
    p.vline(x0 - 3, bodyBot - 10, bodyBot - 3, TRIM)
    p.hline(x0 - 3, x0 - 1, bodyBot - 10, TRIM)
    p.hline(x0 - 3, x0 - 1, bodyBot - 4, TRIM)
    // wheels
    for (const ax of [x0 + 27, x1 - 26]) {
      p.ellipse(ax + 0.5, G - 6, 8.5, 8, hex('#2b2a31'))
      wheel(p, ax + 0.5, G - 6, 6.5, frame)
    }
  })
  labels.push({ text: 'MUNI', x: x0 + 34, y: bodyTop + 17, c: MUNI_RED })
  labels.push({ text: '38', x: x0 + 96, y: bodyTop + 17, c: hex('#4a4c55') })
}

function busEnd(p: Pix, rear: boolean, frame: number): void {
  const wid = 42
  const bodyH = 32
  const g = endGeo(p, wid, 108, bodyH, rear)
  const { bx0, bx1, bodyBot, faceTop, L } = g
  rrect(p, bx0, faceTop - L + bodyH, wid + 1, L + 2, 4, SHADOW)
  layer(p, BUS_EDGE, (q) => {
    // roof
    rrect(q, bx0, faceTop - L, wid, L, [5, 5, 0, 0], BUS_ROOF)
    q.vline(bx0, faceTop - L + 3, faceTop - 1, hex('#f2f2ee'))
    q.vline(bx1 - 1, faceTop - L + 3, faceTop - 1, hueShade(BUS_ROOF, 0.85))
    q.vline(bx0 + 2, faceTop - L + 3, faceTop - 2, hueShade(BUS_ROOF, 0.93))
    q.vline(bx1 - 3, faceTop - L + 3, faceTop - 2, hueShade(BUS_ROOF, 0.93))
    const podTop = faceTop - L + (rear ? 22 : 34)
    box(q, bx0 + 6, podTop, wid - 12, 26, 4, hex('#e2e3df'), hex('#b3b5b8'))
    for (let y = podTop + 3; y < podTop + 24; y += 4) q.hline(bx0 + 9, bx1 - 10, y, hex('#c5c7c6'))
    q.rect(bx0 + 15, faceTop - L + 8, 12, 8, hueShade(BUS_ROOF, 0.9))
    q.rect(bx0 + 15, faceTop - 16, 12, 8, hueShade(BUS_ROOF, 0.9))
    // end face
    rrect(q, bx0, faceTop, wid, bodyH, [0, 0, 2, 2], BUS_WHITE)
    q.hline(bx0 + 1, bx1 - 2, faceTop, hex('#fbfbf8'))
    q.rect(bx0, bodyBot - 4, wid, 4, TRIM)
    if (!rear) {
      q.rect(bx0 + 2, faceTop + 1, wid - 4, 7, TRIM)
      q.text('38 GEARY', bx0 + ((wid - textWidth('38 GEARY')) >> 1), faceTop + 2, AMBER)
      q.rect(bx0 + 2, faceTop + 9, wid - 4, 12, GLASS_M)
      q.rect(bx0 + 2, faceTop + 9, wid - 4, 2, GLASS)
      q.vline(bx0 + (wid >> 1), faceTop + 9, faceTop + 20, TRIM)
      glint(q, bx0 + 4, faceTop + 19, 6)
      glint(q, bx0 + 24, faceTop + 19, 6)
      q.line(bx0 + 9, faceTop + 20, bx0 + 15, faceTop + 15, TRIM)
      q.line(bx0 + 30, faceTop + 20, bx0 + 36, faceTop + 15, TRIM)
      q.rect(bx0, faceTop + 23, wid, 2, MUNI_RED)
      q.rect(bx0 + 2, faceTop + 22, 5, 3, HEAD)
      q.rect(bx1 - 7, faceTop + 22, 5, 3, HEAD)
      q.set(bx0 + 2, faceTop + 25, AMBER)
      q.set(bx1 - 3, faceTop + 25, AMBER)
      // bike rack
      q.hline(bx0 + 9, bx1 - 10, faceTop + 21, hex('#2a2a30'))
      q.hline(bx0 + 9, bx1 - 10, faceTop + 27, hex('#2a2a30'))
      q.vline(bx0 + 9, faceTop + 21, faceTop + 27, hex('#2a2a30'))
      q.vline(bx1 - 10, faceTop + 21, faceTop + 27, hex('#2a2a30'))
    } else {
      q.rect(bx0 + 6, faceTop + 2, wid - 12, 6, GLASS)
      glint(q, bx0 + 8, faceTop + 6, 3)
      q.rect(bx0 + 7, faceTop + 10, wid - 14, 13, AD_PURPLE)
      q.hline(bx0 + 7, bx1 - 8, faceTop + 10, hueShade(AD_PURPLE, 1.3))
      q.text('HIRE', bx0 + ((wid - textWidth('HIRE')) >> 1), faceTop + 11, hex('#ffffff'))
      q.text('AGENTS', bx0 + ((wid - textWidth('AGENTS')) >> 1), faceTop + 17, hex('#f6e27a'))
      q.rect(bx0 + 1, faceTop + 9, 4, 15, TAIL)
      q.rect(bx1 - 5, faceTop + 9, 4, 15, TAIL)
      q.vline(bx0 + 1, faceTop + 9, faceTop + 23, hueShade(TAIL, 1.3))
      for (let y = faceTop + 24; y < bodyBot - 4; y += 2) q.hline(bx0 + 8, bx1 - 9, y, hueShade(BUS_GREY, 0.7))
    }
    q.rect(bx0 - 1, bodyBot - 5 + (frame % 2), 2, 5, TIRE)
    q.rect(bx1 - 1, bodyBot - 5 + (frame % 2), 2, 5, TIRE)
  })
}

// ---------------------------------------------------------------- cable car

const CC_MAROON = hex('#7a2131')
const CC_CREAM = hex('#efe2c2')
const CC_GOLD = hex('#d8ab48')
const CC_WOOD = hex('#7d5636')
const CC_ROOF = hex('#e6dccb')
const CC_DARK = hex('#2f2321')
const CC_EDGE = hex('#3b1820')

function cableCarSide(q: Pix, frame: number, _v: number, labels: Label[]): void {
  const len = 92
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 3
  const bodyBot = G - 6
  const bodyTop = bodyBot - 32
  const roofTop = bodyTop - 15
  q.ellipse(q.w / 2, G + 0.5, len / 2 + 2, 2.6, SHADOW)
  layer(q, CC_EDGE, (p) => {
    // trucks and wheels
    p.rect(x0 + 6, bodyBot, 22, 3, hex('#2a2a2e'))
    p.rect(x1 - 28, bodyBot, 22, 3, hex('#2a2a2e'))
    for (const ax of [x0 + 11, x0 + 23, x1 - 23, x1 - 11]) wheel(p, ax + 0.5, G - 3.5, 3.5, frame, hex('#8a8c92'))
    // roof: top face with its raised clerestory, overhanging both ends
    rrect(p, x0 - 3, roofTop, len + 6, 13, [4, 4, 0, 0], CC_ROOF)
    box(p, x0 + 6, roofTop + 2, len - 12, 4, 3, hex('#f4ecdc'), hex('#c9bca2'))
    for (let x = x0 + 9; x < x1 - 8; x += 6) p.rect(x, roofTop + 6, 3, 2, GLASS_M)
    p.rect(x0 - 3, bodyTop - 2, len + 6, 2, CC_MAROON)
    p.hline(x0 - 3, x1 + 2, bodyTop - 2, CC_GOLD)
    // letterboard
    p.rect(x0, bodyTop, len, 7, CC_CREAM)
    p.hline(x0, x1 - 1, bodyTop + 6, hueShade(CC_CREAM, 0.8))
    // window band: open ends, enclosed middle
    const wTop = bodyTop + 7
    p.rect(x0, wTop, len, 12, CC_DARK)
    const mid0 = x0 + 30
    const mid1 = x1 - 30
    p.rect(mid0, wTop, mid1 - mid0, 12, CC_CREAM)
    for (let x = mid0 + 2; x < mid1 - 2; x += 8) {
      p.rect(x, wTop + 1, 6, 9, GLASS_M)
      glint(p, x + 1, wTop + 7, 3)
    }
    for (const [a, b] of [
      [x0, mid0],
      [mid1, x1],
    ] as const) {
      // outward-facing benches and brass grab poles
      p.rect(a + 1, wTop + 8, b - a - 2, 2, CC_WOOD)
      p.hline(a + 1, b - 2, wTop + 8, hueShade(CC_WOOD, 1.3))
      p.rect(a + 1, wTop + 3, b - a - 2, 2, hueShade(CC_WOOD, 0.8))
      for (let x = a + 1; x < b; x += 7) p.vline(x, wTop, wTop + 11, CC_GOLD)
    }
    p.vline(x0, bodyTop, bodyBot - 4, CC_CREAM)
    p.vline(x1 - 1, bodyTop, bodyBot - 4, hueShade(CC_CREAM, 0.8))
    // lower panels with gold pinstripes and the car number
    p.rect(x0, wTop + 12, len, 10, CC_MAROON)
    p.hline(x0, x1 - 1, wTop + 12, hueShade(CC_MAROON, 1.3))
    for (const [a, b] of [
      [x0 + 2, mid0 - 1],
      [mid0 + 1, mid1 - 1],
      [mid1 + 1, x1 - 2],
    ] as const)
      p.stroke(a, wTop + 14, b - a, 6, CC_GOLD)
    // running board
    p.rect(x0 - 2, bodyBot - 3, len + 4, 3, CC_WOOD)
    p.hline(x0 - 2, x1 + 1, bodyBot - 3, hueShade(CC_WOOD, 1.35))
    p.rect(x0 - 1, wTop + 13, 2, 2, frame % 2 ? HEAD : hueShade(HEAD, 0.85))
  })
  labels.push({ text: 'POWELL & HYDE', x: x0 + ((len - textWidth('POWELL & HYDE')) >> 1), y: bodyTop + 1, c: CC_MAROON })
  labels.push({ text: '12', x: x0 + (len >> 1) - 3, y: bodyTop + 21, c: CC_GOLD })
}

function cableCarEnd(p: Pix, rear: boolean, frame: number): void {
  const wid = 38
  const bodyH = 34
  const g = endGeo(p, wid, 72, bodyH, rear)
  const { bx0, bx1, bodyBot, faceTop, L } = g
  const cx = (bx0 + bx1) >> 1
  rrect(p, bx0, faceTop - L + bodyH, wid + 1, L + 2, 3, SHADOW)
  layer(p, CC_EDGE, (q) => {
    // roof with the clerestory down its middle
    rrect(q, bx0 - 3, faceTop - L, wid + 6, L, [5, 5, 0, 0], CC_ROOF)
    q.vline(bx0 - 3, faceTop - L + 3, faceTop - 1, hueShade(CC_ROOF, 1.1))
    q.vline(bx1 + 2, faceTop - L + 3, faceTop - 1, hueShade(CC_ROOF, 0.85))
    box(q, cx - 6, faceTop - L + 3, 12, L - 8, 2, hex('#f4ecdc'), hex('#c9bca2'))
    // route sign on the roof end
    q.rect(cx - 14, faceTop - 8, 28, 7, CC_CREAM)
    q.stroke(cx - 14, faceTop - 8, 28, 7, CC_MAROON)
    q.text('POWELL', cx - (textWidth('POWELL') >> 1), faceTop - 7, CC_MAROON)
    // roof edge
    q.rect(bx0 - 3, faceTop, wid + 6, 3, CC_MAROON)
    q.hline(bx0 - 3, bx1 + 2, faceTop, CC_GOLD)
    // open platform: dark inside, bulkhead window, grab poles, the grip lever
    q.rect(bx0, faceTop + 3, wid, 15, CC_DARK)
    q.rect(cx - 9, faceTop + 4, 18, 11, CC_CREAM)
    q.rect(cx - 7, faceTop + 5, 6, 8, GLASS_M)
    q.rect(cx + 1, faceTop + 5, 6, 8, GLASS_M)
    glint(q, cx - 6, faceTop + 11, 3)
    q.vline(bx0 + 1, faceTop + 3, faceTop + 17, CC_GOLD)
    q.vline(bx1 - 2, faceTop + 3, faceTop + 17, CC_GOLD)
    if (!rear) {
      q.vline(cx - 12, faceTop + 8, faceTop + 18, hex('#5a5a60'))
      q.rect(cx - 13, faceTop + 7, 3, 2, hex('#a0a0a8'))
    }
    // dash
    q.rect(bx0, faceTop + 18, wid, 12, CC_MAROON)
    q.hline(bx0, bx1 - 1, faceTop + 18, hueShade(CC_MAROON, 1.3))
    q.stroke(bx0 + 2, faceTop + 20, wid - 4, 8, CC_GOLD)
    q.disc(cx, faceTop + 23.5, 2.5, rear ? TAIL : frame % 2 ? HEAD : hueShade(HEAD, 0.9))
    q.text('12', bx0 + 4, faceTop + 21, CC_GOLD)
    // running board
    q.rect(bx0 - 2, faceTop + 30, wid + 4, 3, CC_WOOD)
    q.hline(bx0 - 2, bx1 + 1, faceTop + 30, hueShade(CC_WOOD, 1.35))
    q.rect(bx0 + 3, bodyBot - 1, 4, 2, TIRE)
    q.rect(bx1 - 7, bodyBot - 1, 4, 2, TIRE)
  })
}

// ---------------------------------------------------------------- Lemon scooter and Bay Wheelz bike

const LEMON = hex('#cddc39')
const LEMON_D = hueShade(LEMON, 0.72)
const GRIP = hex('#2b2b31')
const BIKE_TEAL = hex('#1fa59a')
const BIKE_TEAL_D = hueShade(BIKE_TEAL, 0.72)
const FENDER = hex('#e9ece9')

// Riders stand (scooter) or pedal (bike) riderLift() pixels above the wheels' ground line, which is three
// rows above the sprite's bottom like a person's; hands reach the bars nine pixels above the feet.

function scooterSide(q: Pix, frame: number): void {
  const G = q.h - 3
  q.ellipse(q.w / 2, G + 0.5, 13, 2, SHADOW)
  layer(q, OUTLINE, (p) => {
    // deck: grip tape on top (where the rider's feet go), lemon sides
    p.rect(8, G - 4, 19, 2, LEMON)
    p.hline(8, 26, G - 3, LEMON_D)
    p.hline(9, 26, G - 5, GRIP)
    p.set(20, G - 4, hex('#f4f8c0'))
    // rear fender and light
    p.line(24, G - 5, 30, G - 4, LEMON)
    p.set(31, G - 4, TAIL)
    // stem and handlebar
    p.line(7, G - 3, 9, G - 14, LEMON)
    p.line(8, G - 3, 10, G - 14, LEMON_D)
    p.rect(7, G - 15, 6, 2, GRIP)
    p.set(12, G - 15, hex('#55555c'))
    p.rect(8, G - 10, 2, 2, HEAD)
    wheel(p, 6.5, G - 2.5, 3, frame, hex('#7a7c84'))
    wheel(p, 27.5, G - 2.5, 3, frame, hex('#7a7c84'))
  })
}

function scooterEnd(p: Pix, rear: boolean, frame: number): void {
  const G = p.h - 3
  const cx = p.w >> 1
  p.ellipse(cx, G + 0.5, 4, 2, SHADOW)
  layer(p, OUTLINE, (q) => {
    // far wheel peeking past the deck
    q.rect(cx - 1, G - 14, 2, 3, TIRE)
    // deck: top face, then its near end
    q.rect(cx - 3, G - 12, 6, 7, GRIP)
    q.rect(cx - 3, G - 5, 6, 2, LEMON)
    q.hline(cx - 3, cx + 2, G - 4, LEMON_D)
    q.rect(cx - 1, G - 3, 2, 3, TIRE)
    q.set(cx - 1, G - 3 + (frame % 2), TIRE_L)
    if (rear) {
      q.rect(cx - 2, G - 6, 4, 1, LEMON)
      q.set(cx, G - 6, TAIL)
      q.set(cx - 1, G - 6, TAIL)
    }
    // stem up to the handlebar
    const base = rear ? G - 12 : G - 5
    q.rect(cx - 1, G - 15, 2, base - (G - 15), LEMON)
    q.vline(cx, G - 15, base - 1, LEMON_D)
    q.rect(2, G - 15, p.w - 4, 2, GRIP)
    q.rect(cx - 2, G - 15, 4, 2, LEMON)
    q.hline(3, p.w - 4, G - 15, hex('#4a4a52'))
    if (!rear) q.rect(cx - 1, G - 10, 2, 2, HEAD)
  })
}

function bikeSide(q: Pix, frame: number): void {
  const G = q.h - 3
  const fy = G - 5.5
  q.ellipse(q.w / 2, G + 0.5, 18, 2, SHADOW)
  layer(q, OUTLINE, (p) => {
    spokedWheel(p, 10, fy, 6, frame)
    spokedWheel(p, 34, fy, 6, frame)
    for (const wx of [10, 34])
      for (let a = 200; a <= 340; a += 9) {
        const r = (a * Math.PI) / 180
        p.set(wx + Math.cos(r) * 6.8, fy + Math.sin(r) * 6.8, FENDER)
      }
    // step-through frame, fork, stays
    const bx = 22
    const by = G - 6
    p.line(14, G - 15, 16, G - 9, BIKE_TEAL)
    p.line(15, G - 15, 17, G - 9, BIKE_TEAL)
    p.line(16, G - 9, bx, by, BIKE_TEAL)
    p.line(16, G - 8, bx, by + 1, BIKE_TEAL_D)
    p.line(bx, by, 27, G - 15, BIKE_TEAL)
    p.line(bx + 1, by, 28, G - 15, BIKE_TEAL_D)
    p.line(27, G - 14, 34, fy, BIKE_TEAL_D)
    p.line(bx, by, 34, fy, BIKE_TEAL_D)
    p.line(14, G - 14, 10, fy, hex('#8a8e96'))
    // chain guard, crank and pedals
    p.rect(bx - 1, by - 1, 12, 3, BIKE_TEAL_D)
    p.hline(bx, bx + 10, by - 1, BIKE_TEAL)
    const s = frame % 2 ? 1 : -1
    p.line(bx, by, bx + 2 * s, by + 2 * s, GRIP)
    p.rect(bx + 2 * s - 1, by + 2 * s, 3, 1, GRIP)
    // seat at the rider's hips, bars at their hands
    p.rect(25, G - 17, 7, 2, GRIP)
    p.set(25, G - 17, hex('#56565e'))
    p.vline(14, G - 17, G - 15, hex('#8a8e96'))
    p.rect(14, G - 18, 5, 2, GRIP)
    // front basket with its light
    p.rect(3, G - 17, 10, 5, hex('#3a3d44'))
    p.hline(3, 12, G - 17, hex('#6a6e78'))
    for (let x = 5; x < 12; x += 2) p.vline(x, G - 16, G - 13, hex('#2a2c31'))
    p.rect(3, G - 15, 10, 2, BIKE_TEAL)
    p.rect(2, G - 13, 2, 2, HEAD)
  })
}

function bikeEnd(p: Pix, rear: boolean, frame: number): void {
  const G = p.h - 3
  const cx = p.w >> 1
  p.ellipse(cx, G + 0.5, 4, 2, SHADOW)
  layer(p, OUTLINE, (q) => {
    // far wheel, behind the rider
    q.rect(cx - 1, G - 20, 2, 6, TIRE)
    q.rect(2, G - 19, p.w - 4, 2, GRIP)
    q.rect(cx - 2, G - 19, 4, 2, rear ? hex('#8a8e96') : BIKE_TEAL)
    q.hline(3, p.w - 4, G - 19, hex('#4a4a52'))
    // pedals stick out on both sides at the rider's feet
    const s = frame % 2 ? 1 : -1
    q.rect(cx - 6, G - 6 + s, 3, 1, GRIP)
    q.rect(cx + 3, G - 6 - s, 3, 1, GRIP)
    q.rect(cx - 3, G - 7, 6, 2, BIKE_TEAL_D)
    // near wheel seen edge-on, with its fender
    q.rect(cx - 1, G - 11, 2, 11, TIRE)
    q.vline(cx - 1, G - 10 + (frame % 2) * 2, G - 4 + (frame % 2) * 2, TIRE_L)
    q.rect(cx - 2, G - 13, 4, 3, FENDER)
    if (rear) {
      q.rect(cx - 1, G - 12, 2, 2, TAIL)
      q.rect(cx - 3, G - 17, 6, 2, GRIP)
      q.rect(cx - 2, G - 15, 4, 2, BIKE_TEAL)
    } else {
      // basket with the headlight
      q.rect(cx - 6, G - 17, 12, 3, hex('#5a5e68'))
      q.rect(cx - 6, G - 14, 12, 5, hex('#3a3d44'))
      for (let x = cx - 5; x < cx + 6; x += 2) q.vline(x, G - 14, G - 10, hex('#2a2c31'))
      q.rect(cx - 6, G - 12, 12, 2, BIKE_TEAL)
      q.rect(cx - 1, G - 10, 2, 2, HEAD)
    }
  })
}

// ---------------------------------------------------------------- boats

/** Wake foam: scattered white pixels that reshuffle every frame. */
function foam(p: Pix, x: number, y: number, w: number, h: number, frame: number, density: number, seed: number): void {
  for (let yy = 0; yy < h; yy++)
    for (let xx = 0; xx < w; xx++)
      if (hash01(xx, yy, frame, seed) < density) p.set(x + xx, y + yy, hash01(xx, yy, seed, 9) < 0.5 ? FOAM : withAlpha(FOAM, 150))
}

/** A hull's deck seen in profile (bow at the left): the top face of the prism the hull is extruded from. */
function deckSide(x0: number, x1: number, top: number, depth: number, bow: number): number[] {
  const mid = top + depth / 2
  return [x0, mid, x0 + bow * 0.45, top + 1, x0 + bow, top, x1 - 2, top, x1, top + 2, x1, top + depth - 2, x1 - 2, top + depth, x0 + bow, top + depth, x0 + bow * 0.45, top + depth - 1]
}

/** A hull's deck seen end-on, `len` rows long: the bow at the bottom (`bowDown`) or at the top. */
function deckEnd(x0: number, x1: number, top: number, len: number, bow: number, bowDown: boolean): number[] {
  const w = x1 - x0
  const cx = x0 + w / 2
  const pts = [x0 + 2, 0, x1 - 2, 0, x1, 2, x1, len - bow, x1 - w * 0.12, len - bow * 0.4, cx + w * 0.12, len - 2, cx, len, cx - w * 0.12, len - 2, x0 + w * 0.12, len - bow * 0.4, x0, len - bow, x0, 2]
  return pts.map((v, i) => (i % 2 ? (bowDown ? top + v : top + len - v) : v))
}

const FERRY_WHITE = hex('#f1f2ef')
const FERRY_ROOF = hex('#dcdfdc')
const FERRY_NAVY = hex('#203a5e')
const FERRY_EDGE = hex('#2a3246')
const LIFEBUOY = hex('#e8692c')

function ferrySide(q: Pix, frame: number, _v: number, labels: Label[]): void {
  const len = 196
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 6
  const hullH = 18
  const depth = 16
  const sheer = G - hullH
  const deckTop = sheer - depth
  q.rect(x0 + 8, G - 1, len - 8, 3, WATER_D)
  foam(q, x1 - 2, G - 7, 6, 9, frame, 0.5, 1)
  foam(q, x1 + 3, G - 3, 4, 5, frame, 0.3, 2)
  foam(q, x0 - 2, G - 3, 16, 4, frame, 0.45, 3)
  layer(q, FERRY_EDGE, (p) => {
    extrude(p, deckSide(x0, x1, deckTop, depth, 34), hullH, (i) => (i <= 2 ? FERRY_NAVY : i >= hullH - 3 ? hueShade(FERRY_NAVY, 0.75) : FERRY_WHITE), hex('#c7cbc8'))
    for (let x = x0 + 84; x < x1 - 6; x += 8) p.rect(x, sheer + 9, 2, 2, GLASS)
    // foredeck: bollards and the anchor winch
    p.rect(x0 + 16, deckTop + 6, 2, 2, hex('#3a3f4a'))
    p.rect(x0 + 26, deckTop + 4, 4, 3, hex('#5a6270'))
    // main cabin
    const c0 = x0 + 36
    const c1 = x1 - 10
    const cH = 15
    const fTop = deckTop + 2
    const fBot = sheer - 2
    rrect(p, c0, fTop - cH, c1 - c0, fBot - fTop, [6, 1, 0, 3], FERRY_ROOF)
    p.rect(c0, fBot - cH, c1 - c0, cH, FERRY_WHITE)
    p.hline(c0 + 1, c1 - 2, fBot - cH, hex('#ffffff'))
    p.hline(c0, c1 - 1, fBot - 1, hueShade(FERRY_WHITE, 0.8))
    const wy = fBot - cH + 3
    p.rect(c0 + 4, wy, c1 - c0 - 8, 6, GLASS_M)
    p.rect(c0 + 4, wy, c1 - c0 - 8, 1, GLASS)
    for (let x = c0 + 10; x < c1 - 6; x += 8) p.vline(x, wy, wy + 5, FERRY_WHITE)
    for (let x = c0 + 6; x < c1 - 8; x += 16) glint(p, x, wy + 4, 3)
    for (const dx of [c0 + 44, c1 - 34]) p.rect(dx, wy - 1, 5, cH - 3, hex('#5e6a78'))
    for (const lx of [c0 + 22, c1 - 16]) {
      p.rect(lx, fBot - 5, 4, 4, LIFEBUOY)
      p.rect(lx + 1, fBot - 4, 2, 2, FERRY_WHITE)
    }
    // upper deck and wheelhouse
    const u0 = x0 + 68
    const u1 = x1 - 46
    const uH = 10
    const uTop = fTop + 2 - cH - uH
    const uBot = fBot - 2 - cH - uH
    rrect(p, u0, uTop, u1 - u0, uBot - uTop, [5, 1, 0, 2], hex('#e8eae7'))
    p.rect(u0, uBot, u1 - u0, uH, FERRY_WHITE)
    p.rect(u0 + 2, uBot + 2, 22, 5, GLASS)
    glint(p, u0 + 4, uBot + 5, 3, GLASS_L)
    p.rect(u0 + 28, uBot + 3, u1 - u0 - 32, 4, GLASS_M)
    for (let x = u0 + 34; x < u1 - 4; x += 7) p.vline(x, uBot + 3, uBot + 6, FERRY_WHITE)
    p.hline(u0, u1 - 1, uBot + uH - 1, hueShade(FERRY_WHITE, 0.8))
    // railing around the main roof
    const ry = fBot - cH - 3
    p.hline(c0 + 3, c1 - 3, ry, hex('#8f97a3'))
    for (let x = c0 + 3; x < c1 - 2; x += 4) p.vline(x, ry, ry + 2, hex('#8f97a3'))
    // mast with radar, and the exhaust stack
    const mx = u0 + 14
    p.vline(mx, uTop - 14, uTop + 4, hex('#5a6270'))
    p.hline(mx - 4, mx + 4, uTop - 10, hex('#3a3f4a'))
    p.set(mx, uTop - 15, frame % 2 ? HEAD : TAIL)
    box(p, u1 - 18, uTop - 6, 8, 5, 8, FERRY_NAVY, hueShade(FERRY_NAVY, 1.15))
    p.rect(u1 - 18, uTop - 1, 8, 2, FERRY_WHITE)
  })
  labels.push({ text: 'BAY FERRY', x: x0 + 44, y: sheer + 3, c: FERRY_NAVY })
}

function ferryEnd(p: Pix, rear: boolean, frame: number): void {
  const w = 62
  const x0 = (p.w - w) >> 1
  const x1 = x0 + w
  const cx = p.w >> 1
  const hullH = 14
  const G = p.h - 5
  const len = 108
  const top = G - hullH - len
  // rows along the deck by fraction from the stern
  const row = (t: number) => Math.round(rear ? top + (1 - t) * len : top + t * len)
  if (rear) {
    foam(p, x0 + 2, G - 2, w - 4, 6, frame, 0.55, 4)
    foam(p, x0 + 10, G + 3, w - 20, 2, frame, 0.35, 5)
  } else {
    foam(p, cx - 16, G - 4, 32, 6, frame, 0.4, 6)
  }
  p.poly(deckEnd(x0, x1, top + hullH + 1, len, 34, !rear), WATER_D)
  layer(p, FERRY_EDGE, (q) => {
    extrude(q, deckEnd(x0, x1, top, len, 34, !rear), hullH, (i) => (i <= 2 ? FERRY_NAVY : i >= hullH - 3 ? hueShade(FERRY_NAVY, 0.75) : FERRY_WHITE), hex('#c7cbc8'))
    // bow fittings
    const bowRow = rear ? row(0.92) : row(0.86)
    q.rect(cx - 3, bowRow - 2, 6, 3, hex('#5a6270'))
    q.rect(cx - 12, bowRow, 2, 2, hex('#3a3f4a'))
    q.rect(cx + 10, bowRow, 2, 2, hex('#3a3f4a'))
    const cH = 15
    const uH = 10
    const [a, b] = rear ? [row(0.62), row(0.03)] : [row(0.03), row(0.62)]
    // main cabin
    q.rect(x0 + 5, a - cH, w - 10, b - a, FERRY_ROOF)
    q.vline(x0 + 5, a - cH, b - cH - 1, hex('#f4f5f3'))
    q.rect(x0 + 5, b - cH, w - 10, cH, FERRY_WHITE)
    q.hline(x0 + 5, x1 - 6, b - cH, hex('#ffffff'))
    q.rect(x0 + 8, b - cH + 3, w - 16, 6, GLASS_M)
    q.rect(x0 + 8, b - cH + 3, w - 16, 1, GLASS)
    for (let x = x0 + 14; x < x1 - 9; x += 7) q.vline(x, b - cH + 3, b - cH + 8, FERRY_WHITE)
    q.rect(cx - 3, b - cH + 2, 6, cH - 3, hex('#5e6a78'))
    q.hline(x0 + 5, x1 - 6, b - 1, hueShade(FERRY_WHITE, 0.8))
    q.rect(x0 + 8, b - 5, 4, 4, LIFEBUOY)
    q.rect(x0 + 9, b - 4, 2, 2, FERRY_WHITE)
    // upper deck and wheelhouse
    const [a2, b2] = rear ? [row(0.5), row(0.12)] : [row(0.1), row(0.5)]
    q.rect(x0 + 11, a2 - cH - uH, w - 22, b2 - a2, hex('#e8eae7'))
    q.rect(x0 + 11, b2 - cH - uH, w - 22, uH, FERRY_WHITE)
    q.rect(x0 + 13, b2 - cH - uH + 2, w - 26, 5, rear ? GLASS_M : GLASS)
    for (let x = x0 + 19; x < x1 - 13; x += 6) q.vline(x, b2 - cH - uH + 2, b2 - cH - uH + 6, FERRY_WHITE)
    glint(q, x0 + 14, b2 - cH - uH + 5, 3, GLASS_L)
    // railing at the front of the main roof
    const ry = b - cH - 3
    q.hline(x0 + 7, x1 - 8, ry, hex('#8f97a3'))
    for (let x = x0 + 7; x < x1 - 7; x += 4) q.vline(x, ry, ry + 2, hex('#8f97a3'))
    // mast, radar and stack
    const mr = Math.round((a2 + b2) / 2) - cH - uH
    q.vline(cx, mr - 14, mr, hex('#5a6270'))
    q.hline(cx - 5, cx + 5, mr - 10, hex('#3a3f4a'))
    q.set(cx, mr - 15, frame % 2 ? HEAD : TAIL)
    const sr = rear ? a2 + 6 : a2 + 2
    box(q, cx + 10, sr - cH - uH - 8, 7, 5, 8, FERRY_NAVY, hueShade(FERRY_NAVY, 1.15))
  })
}

const SAIL = hex('#f6f3ea')
const SAIL_D = hex('#d6d2c6')
const BOAT_STRIPES = ['#1f3557', '#9a2b2b', '#2f6b55'] as const
const TEAK = hex('#b98c5a')

function sailboatSide(q: Pix, frame: number, v: number): void {
  const len = 52
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 5
  const hullH = 7
  const depth = 9
  const sheer = G - hullH
  const deckTop = sheer - depth
  const stripe = hex(BOAT_STRIPES[v % BOAT_STRIPES.length]!)
  q.rect(x0 + 6, G - 1, len - 8, 2, WATER_D)
  foam(q, x1 - 1, G - 3, 4, 4, frame, 0.4, 7)
  foam(q, x0 - 1, G - 2, 8, 3, frame, 0.35, 8)
  layer(q, OUTLINE, (p) => {
    extrude(p, deckSide(x0, x1, deckTop, depth, 16), hullH, (i) => (i === 2 ? stripe : i >= hullH ? hueShade(stripe, 0.7) : FERRY_WHITE), TEAK)
    // cabin with portholes
    box(p, x0 + 20, deckTop - 2, 16, 7, 4, hex('#eceae2'), FERRY_WHITE)
    p.set(x0 + 24, deckTop + 6, GLASS)
    p.set(x0 + 28, deckTop + 6, GLASS)
    p.set(x0 + 32, deckTop + 6, GLASS)
    // mast, boom, mainsail and jib
    const mx = x0 + 19
    const base = deckTop + (depth >> 1)
    const boomY = base - 10
    const luff = frame % 2
    p.poly([mx + 1, 5, mx + 1, boomY, x1 - 4, boomY + 1], SAIL)
    p.poly([mx + 2, boomY - 6, mx + 2, boomY, x1 - 6, boomY], SAIL_D)
    p.line(mx + 2, 7, x1 - 5 + luff, boomY, hueShade(SAIL, 0.75))
    for (let y = boomY - 8; y > 10; y -= 9) p.line(mx + 1, y, mx + 1 + Math.round(((x1 - 4 - mx) * (y - 5)) / (boomY - 5)) - 1, y + 1, SAIL_D)
    p.poly([mx - 1, 14, x0 + 1, deckTop + 3, mx - 2, deckTop + 1], SAIL)
    p.line(mx - 1, 14, x0 + 1 + luff, deckTop + 3, hueShade(SAIL, 0.8))
    p.vline(mx, 3, base, hex('#9aa0aa'))
    p.line(mx, boomY + 1, x1 - 3, boomY + 2, hex('#6a6f78'))
    p.set(mx, 2, TAIL)
  })
}

function sailboatEnd(p: Pix, rear: boolean, frame: number, v: number): void {
  const w = 20
  const x0 = (p.w - w) >> 1
  const x1 = x0 + w
  const cx = p.w >> 1
  const hullH = 6
  const G = p.h - 5
  const len = 40
  const top = G - hullH - len
  const stripe = hex(BOAT_STRIPES[v % BOAT_STRIPES.length]!)
  const bowRow = rear ? top + 4 : top + len - 2
  foam(p, rear ? x0 : cx - 7, G - 2, rear ? w : 14, 4, frame, 0.4, 9)
  layer(p, OUTLINE, (q) => {
    extrude(q, deckEnd(x0, x1, top, len, 14, !rear), hullH, (i) => (i === 2 ? stripe : i >= hullH ? hueShade(stripe, 0.7) : FERRY_WHITE), TEAK)
    const cabA = rear ? top + 10 : top + 14
    box(q, x0 + 4, cabA - 4, w - 8, 14, 4, hex('#eceae2'), FERRY_WHITE)
    q.set(cx - 2, cabA + 12, GLASS)
    q.set(cx + 1, cabA + 12, GLASS)
    const base = rear ? top + 12 : top + 16
    const boomY = base - 10
    const luff = frame % 2
    // mainsail swung out over the right side, jib to the bow on the left
    q.poly([cx + 1, 5, cx + 1, boomY, cx + 13, boomY + 3], SAIL)
    q.poly([cx + 1, 5, cx + 1, boomY, cx + 5, boomY + 1], SAIL_D)
    q.line(cx + 2, 6, cx + 13 - luff, boomY + 2, hueShade(SAIL, 0.78))
    q.poly([cx - 1, 14, cx - 9 - luff, bowRow - 8, cx - 1, bowRow - 3], rear ? SAIL_D : SAIL)
    q.vline(cx, 3, base, hex('#9aa0aa'))
    q.line(cx, boomY + 1, cx + 13, boomY + 4, hex('#6a6f78'))
    q.set(cx, 2, TAIL)
  })
}

// ---------------------------------------------------------------- container ship

const SHIP_HULL = hex('#23324a')
const SHIP_RED = hex('#9a3029')
const SHIP_DECK = hex('#5b6470')
const SHIP_EDGE = hex('#141a26')
const BOX_COLORS = ['#b8432f', '#2f6aa3', '#d8a23a', '#3f7d4f', '#8a8f96', '#e4e1d8', '#6b3f8a', '#c66a2c', '#1f4f6b', '#9c2f4a'] as const
const FUNNEL_BANDS = ['#c0362c', '#2f6aa3', '#d8a23a', '#3f7d4f'] as const
const SHIP_NAME = 'SCALE FAST'

const boxColor = (v: number, a: number, b: number, c: number): Color => hex(BOX_COLORS[Math.floor(hash01(v, a, b, c) * BOX_COLORS.length)]!)

/** One container's face: ribbed for the long side, split by its doors for the end. */
function containerFace(p: Pix, x: number, y: number, w: number, h: number, c: Color, ribs: 'v' | 'h'): void {
  p.rect(x, y, w, h, c)
  if (ribs === 'v') for (let xx = x + 1; xx < x + w - 1; xx += 2) p.vline(xx, y + 1, y + h - 2, hueShade(c, 0.8))
  else for (let yy = y + 2; yy < y + h - 1; yy += 2) p.hline(x + 1, x + w - 2, yy, hueShade(c, 0.82))
  p.hline(x, x + w - 1, y, hueShade(c, 1.22))
  p.hline(x, x + w - 1, y + h - 1, hueShade(c, 0.55))
}

function shipSide(q: Pix, frame: number, v: number, labels: Label[]): void {
  const len = 316
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 5
  const hullH = 24
  const depth = 20
  const sheer = G - hullH
  const deckTop = sheer - depth
  q.rect(x0 + 10, G - 1, len - 10, 3, WATER_D)
  foam(q, x1 - 2, G - 10, 6, 12, frame, 0.5, 11)
  foam(q, x0 - 3, G - 4, 22, 5, frame, 0.45, 12)
  layer(q, SHIP_EDGE, (p) => {
    extrude(p, deckSide(x0, x1, deckTop, depth, 44), hullH, (i) => (i >= hullH - 6 ? SHIP_RED : i <= 1 ? hueShade(SHIP_HULL, 1.35) : SHIP_HULL), SHIP_DECK)
    p.hline(x0 + 30, x1 - 1, sheer + hullH - 7, hex('#e8e4dc'))
    p.disc(x0 + 20, sheer + 4, 1.6, hex('#0e131c'))
    // forecastle mast
    p.vline(x0 + 34, deckTop - 12, deckTop + 8, hex('#c9ccd2'))
    p.set(x0 + 34, deckTop - 13, frame % 2 ? HEAD : hueShade(HEAD, 0.8))
    // containers: bays of stacks, three across, ribbed sides
    const fTop = deckTop + 2
    const fBot = sheer - 1
    const rowD = Math.floor((fBot - fTop) / 3)
    const th = 6
    let bay = 0
    for (let bx = x0 + 46; bx + 15 <= x1 - 74; bx += 16, bay++) {
      const tiers = 3 + Math.floor(hash01(v, bay, 7) * 3)
      const H = tiers * th
      for (let r = 0; r < 3; r++) {
        const c = boxColor(v, bay, tiers, r + 10)
        p.rect(bx, fTop - H + r * rowD, 15, rowD, hueShade(c, 1.12))
        p.hline(bx, bx + 14, fTop - H + r * rowD + rowD - 1, hueShade(c, 0.85))
      }
      for (let t = 0; t < tiers; t++) containerFace(p, bx, fBot - (t + 1) * th, 15, th, boxColor(v, bay, t, 2), 'v')
    }
    // bridge block, its wings, and the funnel
    const b0 = x1 - 70
    const bH = 46
    box(p, b0, fTop - bH, 30, fBot - fTop, bH, hex('#e9ebe8'), hex('#f2f3f0'))
    p.vline(b0, fBot - bH, fBot - 1, hex('#ffffff'))
    for (let y = fBot - bH + 12; y < fBot - 4; y += 6) for (let x = b0 + 3; x < b0 + 28; x += 4) p.rect(x, y, 2, 2, GLASS_M)
    p.rect(b0 - 6, fBot - bH + 1, 42, 6, hex('#f2f3f0'))
    p.rect(b0 - 5, fBot - bH + 2, 40, 3, GLASS)
    glint(p, b0, fBot - bH + 4, 2, GLASS_L)
    p.vline(b0 + 15, fBot - bH - 12, fBot - bH, hex('#c9ccd2'))
    p.hline(b0 + 10, b0 + 20, fBot - bH - 8, hex('#5a6270'))
    const band = hex(FUNNEL_BANDS[v % FUNNEL_BANDS.length]!)
    box(p, x1 - 34, fTop + 3 - 38, 12, fBot - fTop - 6, 38, hex('#2a2d34'), hex('#3a3e47'))
    p.rect(x1 - 34, fBot - 3 - 30, 12, 6, band)
    p.rect(x1 - 34, fBot - 3 - 38, 12, 3, hex('#18191d'))
  })
  labels.push({ text: SHIP_NAME, x: x0 + 26, y: sheer + 6, c: hex('#f1efe8') })
}

function shipEnd(p: Pix, rear: boolean, frame: number, v: number): void {
  const w = 64
  const x0 = (p.w - w) >> 1
  const x1 = x0 + w
  const cx = p.w >> 1
  const hullH = 22
  const G = p.h - 5
  const len = 244
  const top = G - hullH - len
  const row = (t: number) => Math.round(rear ? top + (1 - t) * len : top + t * len)
  if (rear) foam(p, x0 + 2, G - 3, w - 4, 8, frame, 0.55, 13)
  else foam(p, cx - 18, G - 5, 36, 7, frame, 0.4, 14)
  p.poly(deckEnd(x0, x1, top + hullH + 1, len, 50, !rear), WATER_D)
  layer(p, SHIP_EDGE, (q) => {
    extrude(q, deckEnd(x0, x1, top, len, 50, !rear), hullH, (i) => (i >= hullH - 6 ? SHIP_RED : i <= 1 ? hueShade(SHIP_HULL, 1.35) : SHIP_HULL), SHIP_DECK)
    if (rear) q.text(SHIP_NAME, cx - (textWidth(SHIP_NAME) >> 1), G - hullH + 6, hex('#f1efe8'))
    // Things are painted far to near: for the bow-on view the stern block first, for the stern view the bow first.
    const band = hex(FUNNEL_BANDS[v % FUNNEL_BANDS.length]!)
    const paintStern = () => {
      const fr = rear ? row(0.07) : row(0.02)
      box(q, cx - 7, fr - 52, 14, 9, 52, hex('#2a2d34'), hex('#3a3e47'))
      q.rect(cx - 7, fr - 52 + 9 + 10, 14, 6, band)
      q.rect(cx - 7, fr - 52 + 9, 14, 3, hex('#18191d'))
      const ba = rear ? row(0.15) : row(0.07)
      const bH = 46
      box(q, x0 + 6, ba - bH, w - 12, 20, bH, hex('#e9ebe8'), hex('#f2f3f0'))
      const sy = ba - bH + 20
      q.rect(x0 + 1, sy, w - 2, 6, hex('#f2f3f0'))
      q.rect(x0 + 2, sy + 1, w - 4, 3, GLASS)
      glint(q, x0 + 4, sy + 3, 2, GLASS_L)
      for (let y = sy + 10; y < ba - 3; y += 6) for (let x = x0 + 9; x < x1 - 9; x += 5) q.rect(x, y, 2, 2, GLASS_M)
      q.vline(cx, ba - bH - 10, ba - bH, hex('#c9ccd2'))
      q.hline(cx - 6, cx + 6, ba - bH - 6, hex('#5a6270'))
    }
    const paintBoxes = () => {
      const bays: number[] = []
      for (let t = 0.17; t < 0.8; t += 14 / len) bays.push(t)
      if (rear) bays.reverse()
      bays.forEach((t, i) => {
        const bay = rear ? bays.length - 1 - i : i
        const r0 = row(t)
        const fr = rear ? r0 - 13 : r0
        for (let col = 0; col < 6; col++) {
          const tiers = 3 + Math.floor(hash01(v, bay, col, 21) * 3)
          const H = tiers * 6
          const x = x0 + 5 + col * 9
          const c = boxColor(v, bay, col, tiers)
          q.rect(x, fr - H, 8, 13, hueShade(c, 1.12))
          q.hline(x, x + 7, fr - H, hueShade(c, 1.3))
          for (let k = 0; k < tiers; k++) containerFace(q, x, fr - H + 13 + k * 6, 8, 6, boxColor(v, bay, col, k + 30), 'h')
        }
      })
    }
    const paintBow = () => {
      const br = rear ? row(0.92) : row(0.88)
      q.vline(cx, br - 14, br, hex('#c9ccd2'))
      q.set(cx, br - 15, frame % 2 ? HEAD : hueShade(HEAD, 0.8))
      q.rect(cx - 8, br + 2, 4, 3, hex('#3a3f4a'))
      q.rect(cx + 4, br + 2, 4, 3, hex('#3a3f4a'))
    }
    if (rear) {
      paintBow()
      paintBoxes()
      paintStern()
    } else {
      paintStern()
      paintBoxes()
      paintBow()
    }
  })
}

// ---------------------------------------------------------------- trains

const SILVER = hex('#c6cad1')
const SILVER_L = hex('#dde0e5')
const SILVER_D = hex('#9a9fa8')
const TRAIN_ROOF = hex('#b4b9c1')
const TRAIN_EDGE = hex('#2a2e38')
const BART_BLUE = hex('#1f86b8')
const CALTRAIN_RED = hex('#c8282e')

type TrainKind = 'bart' | 'caltrain'

function trainSide(q: Pix, frame: number, _v: number, labels: Label[], k: TrainKind): void {
  const bart = k === 'bart'
  const len = 252
  const x0 = (q.w - len) >> 1
  const x1 = x0 + len
  const G = q.h - 3
  const bodyBot = G - 8
  const bodyH = bart ? 32 : 46
  const bodyTop = bodyBot - bodyH
  const roofD = 14
  const roofTop = bodyTop - roofD
  const stripe = bart ? BART_BLUE : CALTRAIN_RED
  const nose = bart ? 16 : 2
  q.rect(x0 + 4, G - 1, len - 8, 3, SHADOW)
  layer(q, TRAIN_EDGE, (p) => {
    // bogies
    for (const bx of [x0 + 18, x1 - 50]) {
      p.rect(bx, bodyBot, 32, 4, hex('#2a2a30'))
      p.rect(bx + 12, bodyBot + 1, 8, 4, hex('#3a3a42'))
      wheel(p, bx + 6.5, G - 4, 4, frame, hex('#7a7d86'))
      wheel(p, bx + 25.5, G - 4, 4, frame, hex('#7a7d86'))
    }
    // roof, with the sloped cab glass in front of it
    rrect(p, x0 + nose, roofTop, len - nose, roofD, [2, 2, 0, 0], TRAIN_ROOF)
    p.hline(x0 + nose + 1, x1 - 2, bodyTop - 1, SILVER_L)
    p.hline(x0 + nose + 2, x1 - 3, roofTop + 3, hueShade(TRAIN_ROOF, 0.92))
    for (const ax of [x0 + 50, x1 - 90]) box(p, ax, roofTop + 1, 40, 8, 3, hex('#c9cdd3'), SILVER_D)
    if (bart) p.poly([x0 + nose, roofTop, x0 + nose, bodyTop, x0, bodyTop + 14, x0, bodyTop + 14 - roofD], GLASS_M)
    // body side
    p.poly(bart ? [x0 + nose, bodyTop, x1, bodyTop, x1, bodyBot, x0, bodyBot, x0, bodyTop + 14] : [x0, bodyTop, x1, bodyTop, x1, bodyBot, x0, bodyBot], SILVER)
    if (!bart) for (let x = x0 + 1; x < x1 - 1; x += 2) p.vline(x, bodyTop + 30, bodyBot - 2, hueShade(SILVER, 0.93))
    p.noise(x0, bodyTop, len, bodyH, 0.05, 17)
    p.hline(x0 + nose, x1 - 1, bodyTop, SILVER_L)
    p.rect(x0, bodyBot - 3, len, 3, SILVER_D)
    if (bart) {
      p.poly([x0 + nose - 1, bodyTop + 1, x0 + nose + 5, bodyTop + 1, x0 + 6, bodyTop + 13, x0 + 1, bodyTop + 13], GLASS)
      glint(p, x0 + 6, bodyTop + 10, 4)
    }
    // windows and doors
    const doorW = 14
    const doors = bart ? [x0 + 58, x0 + 122, x0 + 186] : [x0 + 30, x1 - 46]
    const bands: (readonly [number, number])[] = bart ? [[bodyTop + 5, bodyTop + 15]] : [[bodyTop + 5, bodyTop + 13], [bodyTop + 18, bodyTop + 28]]
    for (const [wt, wb] of bands) {
      const start = bart ? x0 + nose + 8 : x0 + 6
      p.rect(start, wt, x1 - 6 - start, wb - wt, GLASS_M)
      p.rect(start, wt, x1 - 6 - start, 1, GLASS)
      for (let x = start + 15; x < x1 - 8; x += 16) p.rect(x, wt, 2, wb - wt, SILVER)
      for (let x = start + 3; x < x1 - 10; x += 16) glint(p, x, wb - 2, 4)
    }
    const dTop = bart ? bodyTop + 3 : bodyTop + 16
    for (const dx of doors) {
      p.rect(dx, dTop, doorW, bodyBot - 2 - dTop, SILVER_D)
      p.rect(dx + 1, dTop + 1, doorW - 2, bodyBot - 4 - dTop, SILVER)
      p.vline(dx + (doorW >> 1), dTop + 1, bodyBot - 4, SILVER_D)
      p.rect(dx + 2, dTop + 2, 4, 10, GLASS_M)
      p.rect(dx + 8, dTop + 2, 4, 10, GLASS_M)
      p.set(dx + (doorW >> 1), dTop - 1, AMBER)
    }
    // livery stripe
    const sy = bart ? bodyTop + 18 : bodyTop + 31
    for (let x = x0; x < x1; x++) {
      if (doors.some((d) => x >= d && x < d + doorW)) continue
      if (bart && x < x0 + 6) continue
      p.vline(x, sy, sy + 6, stripe)
      p.set(x, sy, hueShade(stripe, 1.25))
    }
    // lights
    p.rect(x0 + (bart ? 1 : 0), sy + 1, 2, 3, HEAD)
    p.rect(x1 - 2, bodyTop + 3, 2, 3, TAIL)
  })
  labels.push(bart ? { text: 'BART', x: x0 + 30, y: bodyTop + 19, c: hex('#ffffff') } : { text: 'CALTRAIN', x: x0 + 70, y: bodyTop + 32, c: hex('#ffffff') })
  labels.push({ text: bart ? '3017' : '4012', x: bart ? x1 - 44 : x1 - 62, y: bart ? bodyTop + 19 : bodyTop + 32, c: hex('#ffffff') })
}

function trainEnd(p: Pix, rear: boolean, frame: number, _v: number, k: TrainKind): void {
  const bart = k === 'bart'
  const wid = 50
  const bodyH = (bart ? 32 : 46) + 6
  const L = p.h - 3 - bodyH - 6
  const g = endGeo(p, wid, L, bodyH, rear, 1)
  const { bx0, bx1, bodyBot, faceTop } = g
  const cx = (bx0 + bx1) >> 1
  const stripe = bart ? BART_BLUE : CALTRAIN_RED
  const under = bodyBot - 6
  rrect(p, bx0 + 2, faceTop - L + bodyH, wid, L + 2, 2, SHADOW)
  layer(p, TRAIN_EDGE, (q) => {
    // roof
    rrect(q, bx0, faceTop - L, wid, L, 3, TRAIN_ROOF)
    q.vline(bx0, faceTop - L + 2, faceTop - 1, SILVER_L)
    q.vline(bx1 - 1, faceTop - L + 2, faceTop - 1, hueShade(TRAIN_ROOF, 0.85))
    q.vline(bx0 + 3, faceTop - L + 2, faceTop - 2, hueShade(TRAIN_ROOF, 0.93))
    q.vline(bx1 - 4, faceTop - L + 2, faceTop - 2, hueShade(TRAIN_ROOF, 0.93))
    for (const t of [0.25, 0.6]) box(q, bx0 + 8, faceTop - L + Math.round(t * L), wid - 16, 26, 3, hex('#c9cdd3'), SILVER_D)
    if (bart && !rear) {
      // the sloped cab glass seen from above
      q.rect(bx0 + 2, faceTop - 10, wid - 4, 10, GLASS_M)
      glint(q, bx0 + 5, faceTop - 2, 6)
    }
    // end face
    q.rect(bx0, faceTop, wid, under - faceTop, SILVER)
    q.noise(bx0, faceTop, wid, under - faceTop, 0.05, 23)
    q.hline(bx0, bx1 - 1, faceTop, SILVER_L)
    q.rect(bx0 + 1, under, wid - 2, 6, hex('#2a2a30'))
    q.rect(cx - 4, under + 1, 8, 4, hex('#4a4a52'))
    q.rect(bx0 + 2, bodyBot - 3 + (frame % 2), 5, 3, TIRE)
    q.rect(bx1 - 7, bodyBot - 3 + (frame % 2), 5, 3, TIRE)
    const sy = bart ? faceTop + 17 : faceTop + 31
    if (!rear) {
      const wTop = bart ? faceTop + 1 : faceTop + 6
      const wBot = bart ? faceTop + 13 : faceTop + 16
      q.rect(bx0 + 3, wTop, wid - 6, wBot - wTop, GLASS)
      q.rect(cx - 12, wTop + 1, 24, 6, TRIM)
      q.text(bart ? 'SFO' : 'SF', cx - (textWidth(bart ? 'SFO' : 'SF') >> 1), wTop + 1, AMBER)
      glint(q, bx0 + 5, wBot - 2, 4)
      glint(q, bx1 - 12, wBot - 2, 4)
      if (!bart) {
        q.rect(bx0 + 3, faceTop + 19, wid - 6, 8, GLASS_M)
        q.vline(cx, faceTop + 19, faceTop + 26, SILVER)
        q.rect(cx - 2, faceTop + 1, 4, 3, HEAD)
      }
      q.rect(bx0, sy, wid, 7, stripe)
      q.hline(bx0, bx1 - 1, sy, hueShade(stripe, 1.25))
      if (!bart) q.text('CALTRAIN', cx - (textWidth('CALTRAIN') >> 1), sy + 1, hex('#ffffff'))
      const hy = bart ? sy + 9 : sy + 9
      q.rect(bx0 + 3, hy, 6, 3, HEAD)
      q.rect(bx1 - 9, hy, 6, 3, HEAD)
      q.rect(bx0 + 3, hy + 4, 3, 2, TAIL_D)
      q.rect(bx1 - 6, hy + 4, 3, 2, TAIL_D)
      if (bart) q.text('3017', cx - (textWidth('3017') >> 1), sy + 9, hex('#4a4e58'))
    } else {
      // the gangway end: a door in the middle, small windows beside it
      q.rect(cx - 7, faceTop + 2, 14, under - faceTop - 2, SILVER_D)
      q.rect(cx - 6, faceTop + 3, 12, under - faceTop - 3, SILVER)
      q.rect(cx - 4, faceTop + 5, 8, 9, GLASS_M)
      glint(q, cx - 3, faceTop + 12, 3)
      q.rect(bx0 + 4, faceTop + 5, 10, 8, GLASS_M)
      q.rect(bx1 - 14, faceTop + 5, 10, 8, GLASS_M)
      if (!bart) {
        q.rect(bx0 + 4, faceTop + 19, 10, 8, GLASS_M)
        q.rect(bx1 - 14, faceTop + 19, 10, 8, GLASS_M)
      }
      q.rect(bx0, sy, cx - 7 - bx0, 7, stripe)
      q.rect(cx + 7, sy, bx1 - cx - 7, 7, stripe)
      q.rect(bx0 + 3, sy + 10, 4, 3, TAIL)
      q.rect(bx1 - 7, sy + 10, 4, 3, TAIL)
    }
  })
}
