// Standing up from a desk and loading a save inside a desk: both must place the player on the
// nearest open tile, never inside a solid tile where no movement is possible.
import { describe, expect, test } from 'bun:test'
import { standSpot } from '../src/engine/actors'
import { Cell, type GameMap, TILE } from '../src/engine/types'

function room() {
  const w = 12
  const h = 10
  const cells = new Uint8Array(w * h)
  // Walls all around the room.
  for (let x = 0; x < w; x++) {
    cells[x] = Cell.Solid
    cells[(h - 1) * w + x] = Cell.Solid
  }
  for (let y = 0; y < h; y++) {
    cells[y * w] = Cell.Solid
    cells[y * w + w - 1] = Cell.Solid
  }
  // A desk at (5, 4): one solid tile. The tile behind it, (5, 3), is open floor.
  cells[4 * w + 5] = Cell.Solid
  const map = { id: 'test:office', name: 'Office', w, h, outdoor: false, cells, objects: [], doors: [], spawn: { x: 2, y: 2 } } as unknown as GameMap
  return map
}

const tileOfSpot = (x: number, y: number): [number, number] => [Math.floor(x / TILE), Math.floor(y / TILE)]

describe('standing up and loading at a desk', () => {
  test('stand-up from the desk tile moves the player to the nearest open tile', () => {
    const map = room()
    // A player stuck inside the desk tile, as the old stand-up code left them.
    const stuckX = 5 * TILE + 16
    const stuckY = 4 * TILE + 4
    const spot = standSpot(map, stuckX, stuckY)!
    expect(spot).not.toBeNull()
    const [tx, ty] = tileOfSpot(spot[0], spot[1])
    expect(map.cells[ty * map.w + tx]).toBe(Cell.Open)
    // A tile right next to the desk, and the spot is the centre of that tile.
    expect(Math.max(Math.abs(tx - 5), Math.abs(ty - 4))).toBe(1)
    expect(spot[0]).toBe(tx * TILE + TILE / 2)
    expect(spot[1]).toBe(ty * TILE + TILE / 2 + 4)
  })

  test('a player behind the desk stands up on that tile and can then move', () => {
    const map = room()
    // Sitting behind the desk: the open tile just above it.
    const sitX = 5 * TILE + 16
    const sitY = 3 * TILE + TILE / 2 + 6
    const spot = standSpot(map, sitX, sitY)!
    const [tx, ty] = tileOfSpot(spot[0], spot[1])
    expect([tx, ty]).toEqual([5, 3])
    expect(map.cells[ty * map.w + tx]).toBe(Cell.Open)
    // Every tile around the standing spot is open floor, so movement is not blocked.
    expect(map.cells[ty * map.w + tx - 1]).toBe(Cell.Open)
    expect(map.cells[(ty - 1) * map.w + tx]).toBe(Cell.Open)
  })

  test('a saved player inside a desk recovers on load', () => {
    const map = room()
    const saved = { x: 5 * TILE + 16, y: 4 * TILE + 4 }
    expect(map.cells[tileOfSpot(saved.x, saved.y)[1] * map.w + tileOfSpot(saved.x, saved.y)[0]]).toBe(Cell.Solid)
    const spot = standSpot(map, saved.x, saved.y)!
    const [tx, ty] = tileOfSpot(spot[0], spot[1])
    expect(map.cells[ty * map.w + tx]).toBe(Cell.Open)
  })

  test('a spot already on open floor stays on its own tile', () => {
    const map = room()
    const spot = standSpot(map, 2 * TILE + 16, 2 * TILE + 20)!
    expect(tileOfSpot(spot[0], spot[1])).toEqual([2, 2])
  })
})
