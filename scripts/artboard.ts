// Renders art to PNG files so it can be looked at without the game:
//   bun scripts/artboard.ts people            -> people.png
//   bun scripts/artboard.ts objects [filter]  -> objects.png (every object kind, or ids containing filter)
//   bun scripts/artboard.ts vehicles          -> vehicles.png (four directions, two frames each)
//   bun scripts/artboard.ts buildings         -> buildings.png (every style and landmark)
//   bun scripts/artboard.ts map <x> <y> <w> <h> [scale] -> map.png (a region of the city, in tiles)
//   bun scripts/artboard.ts overview          -> overview.png (one pixel per tile)
// Files go to the folder given by --out (default: ./artboard).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Pix, hex } from '../src/engine/art/pix'
import { encodePng } from './png'

const args = process.argv.slice(2)
const outIdx = args.indexOf('--out')
const outDir = outIdx >= 0 ? args[outIdx + 1]! : 'artboard'
if (outIdx >= 0) args.splice(outIdx, 2)
const scaleIdx = args.indexOf('--scale')
const scale = scaleIdx >= 0 ? Number(args[scaleIdx + 1]) : 3
if (scaleIdx >= 0) args.splice(scaleIdx, 2)
mkdirSync(outDir, { recursive: true })
const what = args[0] ?? 'people'

function save(name: string, p: Pix, s = scale) {
  const file = join(outDir, `${name}.png`)
  writeFileSync(file, encodePng(p, s))
  console.log(`${file} (${p.w} x ${p.h} art px, x${s})`)
}

if (what === 'people') {
  const { paintPerson, randomLook } = await import('../src/engine/art/people')
  const rows = 6
  const p = new Pix(32 * 14, 48 * rows).fill(hex('#7fae5a'))
  for (let r = 0; r < rows; r++) {
    const look = randomLook(`artboard-${r}`, { tech: r / rows })
    for (let d = 0; d < 4; d++) for (let f = 0; f < 3; f++) paintPerson(p, look, d, f, 'walk', (d * 3 + f) * 32, r * 48)
    paintPerson(p, look, 0, 0, 'sit', 12 * 32, r * 48)
    paintPerson(p, look, 0, 1, 'swim', 13 * 32, r * 48)
  }
  save('people', p)
} else if (what === 'objects') {
  const { allObjectKinds } = await import('../src/worlds/sf/objects')
  const filter = args[1] ?? ''
  const kinds = allObjectKinds().filter((k) => k.id.includes(filter))
  const cols = 8
  const cell = 128
  const rows = Math.ceil(kinds.length / cols)
  const p = new Pix(cols * cell, rows * (cell + 8)).fill(hex('#bfb6a4'))
  kinds.forEach((k, i) => {
    const x = (i % cols) * cell
    const y = Math.floor(i / cols) * (cell + 8)
    p.rect(x + 1, y + 1, cell - 2, cell - 2, hex('#d8cfbd'))
    const sprite = new Pix(k.size[0], k.size[1])
    k.paint(sprite, 0, 0)
    p.blit(sprite, x + Math.max(0, (cell - k.size[0]) >> 1), y + Math.max(0, cell - 4 - k.size[1]))
    p.text(k.id.slice(0, 31), x + 2, y + cell + 1, hex('#222'))
  })
  save('objects', p, 2)
} else if (what === 'vehicles') {
  const { VEHICLE_KINDS, paintVehicle, vehicleSize, vehicleFrames } = await import('../src/worlds/sf/art/vehicles')
  const filter = args[1] ?? ''
  const kinds = VEHICLE_KINDS.filter((k) => k.includes(filter))
  // One row per kind (four directions, two frames each), its cells sized to the kind's largest view.
  const cells = kinds.map((kind) => {
    let w = 0
    let h = 0
    for (let d = 0; d < 4; d++) {
      const [vw, vh] = vehicleSize(kind, d as 0)
      w = Math.max(w, vw)
      h = Math.max(h, vh)
    }
    return [Math.max(120, w + 8), Math.max(120, h + 16)] as const
  })
  const p = new Pix(Math.max(...cells.map(([w]) => w * 8)), cells.reduce((s, [, h]) => s + h, 0)).fill(hex('#5d5f66'))
  let top = 0
  kinds.forEach((kind, row) => {
    const [cw, ch] = cells[row]!
    for (let d = 0; d < 4; d++)
      for (let f = 0; f < 2; f++) {
        const [w, h] = vehicleSize(kind, d as 0)
        const s = new Pix(w, h)
        paintVehicle(s, kind, d as 0, f % vehicleFrames(kind), row)
        p.blit(s, (d * 2 + f) * cw + ((cw - w) >> 1), top + ch - 6 - h)
      }
    p.text(kind, 2, top + 2, hex('#fff'))
    top += ch
  })
  save('vehicles', p, 2)
} else if (what === 'buildings') {
  const { buildingSamples } = await import('../src/worlds/sf/art/buildings')
  const samples = buildingSamples()
  let x = 4
  let y = 4
  let rowH = 0
  const W = 2400
  const placed: [Pix, number, number][] = []
  for (const s of samples) {
    if (x + s.w > W) {
      x = 4
      y += rowH + 12
      rowH = 0
    }
    placed.push([s, x, y])
    x += s.w + 12
    rowH = Math.max(rowH, s.h)
  }
  const p = new Pix(W, y + rowH + 8).fill(hex('#8a9a7a'))
  for (const [s, px, py] of placed) p.blit(s, px, py)
  save('buildings', p, 1)
} else if (what === 'map') {
  const [x, y, w, h] = args.slice(1, 5).map(Number) as [number, number, number, number]
  const { renderMapRegion } = await import('./map-region')
  save('map', await renderMapRegion(x, y, w, h), Number(args[5] ?? 1))
} else if (what === 'overview') {
  const { renderOverview } = await import('./map-region')
  save('overview', await renderOverview(), 2)
} else {
  console.error(`unknown: ${what}`)
  process.exit(1)
}
