// Draws part of the city into a Pix the way the game does at noon (ground, then props and
// buildings sorted by their base), for the artboard and for checking the generator by eye.
import { Pix } from '../../engine/art/pix'
import { TILE } from '../../engine/types'
import { buildingSize, paintBuilding } from './art/buildings'
import { landmark } from './art/landmarks'
import type { City } from './city'
import { objectKind } from './objects'

export function drawMapRegion(city: City, p: Pix, tx: number, ty: number): void {
  const px0 = tx * TILE
  const py0 = ty * TILE
  city.ground.paint(p, px0, py0, 0)
  const tw = p.w / TILE
  const th = p.h / TILE
  const items: { base: number; draw: () => void }[] = []
  for (const b of city.buildings) {
    if (b.x > tx + tw + 2 || b.x + b.w < tx - 2 || b.y > ty + th + 30 || b.y + b.d < ty - 2) continue
    const baseY = (b.y + b.d) * TILE
    if (b.landmark) {
      const lm = landmark(b.landmark)
      if (!lm) continue
      items.push({
        base: baseY,
        draw: () => {
          const s = new Pix(lm.size[0], lm.size[1])
          lm.paint(s, 0)
          p.blit(s, b.x * TILE + (b.w * TILE - lm.size[0]) / 2 - px0, baseY - lm.size[1] - py0)
        },
      })
    } else if (b.look) {
      const look = b.look
      items.push({
        base: baseY,
        draw: () => {
          const [w, h] = buildingSize(look)
          const s = new Pix(w, h)
          paintBuilding(s, look)
          p.blit(s, b.x * TILE - px0, baseY - h - py0)
        },
      })
    }
  }
  for (const o of city.props) {
    if (o.x > tx + tw + 2 || o.x < tx - 6 || o.y > ty + th + 8 || o.y < ty - 2) continue
    const k = objectKind(o.kind)
    if (!k) continue
    const baseY = (o.y + k.foot[1]) * TILE
    items.push({
      base: k.layer === 'floor' ? -1 : baseY,
      draw: () => {
        const s = new Pix(k.size[0], k.size[1])
        k.paint(s, 0, o.variant ?? 0)
        const ox = k.offset ? k.offset[0] : (k.foot[0] * TILE - k.size[0]) / 2
        const oy = k.offset ? k.offset[1] : k.foot[1] * TILE - k.size[1]
        p.blit(s, Math.round(o.x * TILE + ox - px0), Math.round(o.y * TILE + oy - py0))
      },
    })
  }
  items.sort((a, b) => a.base - b.base)
  for (const it of items) it.draw()
}
