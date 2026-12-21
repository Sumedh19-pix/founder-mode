// A* over a map's walkable tiles, bounded so a far click can't stall a frame.
import { Cell, type GameMap } from './types'

export function findPath(
  map: GameMap,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  opts: { maxNodes?: number; swim?: boolean; passable?: (x: number, y: number) => boolean } = {},
): [number, number][] | null {
  const { w, h, cells } = map
  const max = opts.maxNodes ?? 6000
  const ok =
    opts.passable ??
    ((x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false
      const c = cells[y * w + x]
      return c === Cell.Open || (!!opts.swim && c === Cell.Swim)
    })
  if (!ok(tx, ty)) {
    // Aim for the nearest open neighbour of a solid target (a person, a counter).
    let best: [number, number] | null = null
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) if (ok(tx + dx, ty + dy)) best = best ?? [tx + dx, ty + dy]
    if (!best) return null
    ;[tx, ty] = best
  }
  const key = (x: number, y: number) => y * w + x
  const open: number[] = [key(sx, sy)]
  const g = new Map<number, number>([[key(sx, sy), 0]])
  const from = new Map<number, number>()
  const f = (k: number) => g.get(k)! + Math.abs((k % w) - tx) + Math.abs(Math.floor(k / w) - ty)
  let seen = 0
  while (open.length && seen++ < max) {
    let bi = 0
    for (let i = 1; i < open.length; i++) if (f(open[i]!) < f(open[bi]!)) bi = i
    const cur = open.splice(bi, 1)[0]!
    const cx = cur % w
    const cy = Math.floor(cur / w)
    if (cx === tx && cy === ty) {
      const out: [number, number][] = []
      let k: number | undefined = cur
      while (k !== undefined && k !== key(sx, sy)) {
        out.push([k % w, Math.floor(k / w)])
        k = from.get(k)
      }
      return out.reverse()
    }
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const nx = cx + dx
      const ny = cy + dy
      if (!ok(nx, ny)) continue
      const nk = key(nx, ny)
      const ng = g.get(cur)! + 1
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng)
        from.set(nk, cur)
        if (!open.includes(nk)) open.push(nk)
      }
    }
  }
  return null
}
