// Paints part of the San Francisco map for the artboard: the ground at full detail, then every
// building, landmark and prop over it, as the game would draw them at noon.
import { Pix } from '../src/engine/art/pix'
import { TILE } from '../src/engine/types'

export async function renderMapRegion(x: number, y: number, w: number, h: number): Promise<Pix> {
  const { buildCity } = await import('../src/worlds/sf/city')
  const { drawMapRegion } = await import('../src/worlds/sf/preview')
  const city = buildCity()
  const p = new Pix(w * TILE, h * TILE)
  drawMapRegion(city, p, x, y)
  return p
}

/** One pixel per tile: the whole city at a glance. */
export async function renderOverview(): Promise<Pix> {
  const { buildCity } = await import('../src/worlds/sf/city')
  const city = buildCity()
  const g = city.ground
  const p = new Pix(g.w, g.h)
  for (let ty = 0; ty < g.h; ty++) for (let tx = 0; tx < g.w; tx++) p.data[ty * g.w + tx] = g.colorAt(tx * TILE + 16, ty * TILE + 16)
  for (const b of city.buildings) p.rect(b.x, b.y, b.w, b.d, b.landmark ? 0xff3030c0 : 0xff505878)
  return p
}
