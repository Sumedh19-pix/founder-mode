// Every interior layout in the city. Each takes a Room, a seed and the building, and furnishes it:
// counters and tables, desks and meeting rooms, where the staff stand and where guests sit (two
// guests at one table are mid-conversation, which the player can interrupt).

import { rng, type Rng } from '../../engine/math'
import { FLOOR, Room, type RoomStyle } from '../../engine/room'

export type Layout = (r: Room, rand: Rng, opts: LayoutOpts) => void
export interface LayoutOpts {
  /** Floors in the building, for elevators. */
  floors: number
  /** Unit or suite count per floor (halls). */
  units?: number
  /** Map ids for the doors along a hall, with their labels. */
  unitDoors?: { to: string; label: string }[]
  company?: string
  sign?: string
}

export interface InteriorDef {
  size: (rand: Rng) => [number, number]
  style: (rand: Rng) => RoomStyle
  layout: Layout
}

const paint = (rand: Rng, colors: string[]) => rand.pick(colors)
const WARM = ['#efe6d6', '#e8dcc4', '#f2ead8', '#e6e0d0', '#dfe8e2']
const COOL = ['#dfe6ea', '#e6e8ec', '#d8e0e6', '#eef0f0']

/** A two-seat table with chairs either side; the seats are spots for guests who talk to each other. */
function table2(r: Room, x: number, y: number, table = 'cafe_table'): void {
  r.put(table, x, y)
  const g = r.newGroup()
  r.put('dining_chair', x - 1, y, 1, 1, 0, true)
  r.put('dining_chair', x + 1, y, 1, 1, 1, true)
  r.spot(x - 1, y, 'seat', 2, g)
  r.spot(x + 1, y, 'seat', 1, g)
}

/** A long table with seats above and below. */
function tableRow(r: Room, x: number, y: number, n: number, table = 'restaurant_table'): void {
  for (let i = 0; i < n; i++) {
    r.put(table, x + i * 2, y, 2, 1)
    const g = r.newGroup()
    r.spot(x + i * 2, y - 1, 'seat', 0, g)
    r.spot(x + i * 2 + 1, y + 1, 'seat', 3, g)
  }
}

function deskPods(r: Room, x: number, y: number, cols: number, rows: number): void {
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const px = x + i * 4
      const py = y + j * 4
      if (!r.free(px, py, 2, 2)) continue
      r.put('desk_pod', px, py, 2, 2)
      r.spot(px, py - 1, 'seat', 0)
      r.spot(px + 1, py + 2, 'seat', 3)
    }
}

function plants(r: Room, rand: Rng, n: number): void {
  const kinds = ['plant_monstera', 'plant_fiddle', 'plant_snake']
  const corners: [number, number][] = [
    [1, 2],
    [r.w - 2, 2],
    [1, r.h - 2],
    [r.w - 2, r.h - 2],
  ]
  for (const [x, y] of rand.shuffle(corners).slice(0, n)) if (r.free(x, y)) r.put(rand.pick(kinds), x, y)
}

function stands(r: Room, rand: Rng, n: number, x0 = 2, y0 = 3, x1 = r.w - 3, y1 = r.h - 3): void {
  for (let i = 0; i < n * 4 && n > 0; i++) {
    const x = rand.int(x0, x1)
    const y = rand.int(y0, y1)
    if (!r.free(x, y)) continue
    r.spot(x, y, 'stand', rand.pick([0, 1, 2, 3] as const))
    n--
  }
}

function elevatorBank(r: Room, x: number, floors: number): void {
  if (floors > 1) r.onWall('elevator', x, 0, { elevator: true })
}

export const INTERIORS: Record<string, InteriorDef> = {
  cafe: {
    size: (rand) => [rand.int(13, 15), rand.int(9, 10)],
    style: (rand) => ({ wall: rand.pick(['brick', 'paint', 'wood'] as const), wallColor: paint(rand, ['#b8705a', '#efe6d6', '#8a6448', '#dfe8e2']), floor: rand.pick([FLOOR.herringbone, FLOOR.oak, FLOOR.checker, FLOOR.terrazzo]), windows: 0 }),
    layout: (r, rand) => {
      r.onWall('menu_board', 3, rand.int(0, 2))
      r.onWall(rand.pick(['neon_sign', 'framed_art', 'poster']), r.w - 5, rand.int(0, 5))
      for (let x = 2; x <= 8; x++) r.put('coffee_counter', x, 3, 1, 1, x === 3 ? 1 : x === 5 ? 2 : x === 7 ? 3 : 0)
      r.spot(4, 2, 'staff', 0)
      r.spot(6, 2, 'staff', 0)
      for (let y = 5; y < r.h - 2; y += 2) {
        table2(r, 3, y)
        if (r.w > 12) table2(r, 7, y)
        table2(r, r.w - 4, y)
      }
      r.put('plant_fiddle', r.w - 2, 3)
      stands(r, rand, 2, 10, 3, r.w - 3, 4)
    },
  },
  restaurant: {
    size: (rand) => [rand.int(15, 17), rand.int(10, 11)],
    style: (rand) => ({ wall: rand.pick(['brick', 'wood', 'tile', 'paint'] as const), wallColor: paint(rand, ['#c86a4a', '#e6d2a8', '#2f5d50', '#efe6d6', '#8a2f38']), floor: rand.pick([FLOOR.tile, FLOOR.checker, FLOOR.oak, FLOOR.terrazzo]) }),
    layout: (r, rand) => {
      r.onWall('menu_board', 2, rand.int(0, 2))
      for (let x = 2; x < 8; x++) r.put('bar_counter', x, 3, 1, 1, x === 4 ? 2 : 0)
      r.spot(3, 2, 'staff', 0)
      r.spot(r.w - 3, 3, 'staff', 0)
      tableRow(r, 2, 6, Math.floor((r.w - 4) / 3), 'restaurant_table')
      for (let x = 2; x + 2 < r.w - 1; x += 4) {
        if (r.free(x, r.h - 3, 2, 1)) {
          r.put('booth', x, r.h - 3, 2, 1)
          const g = r.newGroup()
          r.spot(x, r.h - 3, 'seat', 0, g)
          r.spot(x + 1, r.h - 3, 'seat', 0, g)
        }
      }
      plants(r, rand, 1)
    },
  },
  fine_dining: {
    size: () => [15, 11],
    style: () => ({ wall: 'wood', wallColor: '#4a3428', floor: FLOOR.carpetRed, windows: 4, view: 'bay', light: 0.8 }),
    layout: (r, rand) => {
      r.onWall('framed_art', 3, rand.int(0, 3))
      r.onWall('liquor_shelf', r.w - 5)
      for (let y = 4; y < r.h - 2; y += 3) {
        table2(r, 3, y, 'dining_table')
        table2(r, 8, y, 'dining_table')
      }
      r.put('piano', r.w - 4, r.h - 3, 2, 1)
      r.spot(r.w - 3, 3, 'staff', 0)
      r.spot(r.w - 6, 4, 'staff', 0)
      plants(r, rand, 2)
    },
  },
  bar: {
    size: (rand) => [rand.int(13, 15), rand.int(9, 11)],
    style: (rand) => ({ wall: rand.pick(['brick', 'wood'] as const), wallColor: paint(rand, ['#6a3a2a', '#3a2a2a', '#5a4030']), floor: rand.pick([FLOOR.walnut, FLOOR.concrete, FLOOR.checker]), light: 0.72 }),
    layout: (r, rand) => {
      r.onWall('liquor_shelf', 2)
      r.onWall('liquor_shelf', 4)
      r.onWall('neon_sign', r.w - 5, rand.int(0, 5))
      for (let x = 2; x <= 8; x++) r.put('bar_counter', x, 3, 1, 1, x === 3 || x === 6 ? 1 : x === 8 ? 2 : 0)
      r.spot(4, 2, 'staff', 0)
      for (let x = 2; x <= 8; x += 2) {
        r.put('stool', x, 4, 1, 1, 0, false)
        r.spot(x, 4, 'seat', 3, x < 6 ? 101 : 102)
      }
      for (let x = 2; x + 1 < r.w - 1; x += 4) {
        if (!r.free(x, r.h - 2, 2, 1)) continue
        r.put('booth', x, r.h - 2, 2, 1)
        const g = r.newGroup()
        r.spot(x, r.h - 2, 'seat', 3, g)
        r.spot(x + 1, r.h - 2, 'seat', 3, g)
      }
      if (r.free(r.w - 3, 4)) r.put(rand.pick(['arcade_cabinet', 'foosball', 'arcade_cabinet']), r.w - 3, 4, 1, 1)
      r.onWall('dart_board', r.w - 2)
      stands(r, rand, 3, 2, 6, r.w - 3, r.h - 4)
    },
  },
  store: {
    size: (rand) => [rand.int(10, 12), rand.int(8, 9)],
    style: (rand) => ({ wall: 'paint', wallColor: paint(rand, WARM), floor: rand.pick([FLOOR.lino, FLOOR.tile]) }),
    layout: (r, rand) => {
      for (let y = 4; y < r.h - 3; y += 2) for (let x = 2; x + 1 < r.w - 4; x += 3) r.put('grocery_shelf', x, y, 2, 1, rand.int(0, 3))
      r.put('counter', r.w - 3, r.h - 3, 1, 1, 0)
      r.put('cash_register', r.w - 3, r.h - 4, 1, 1)
      r.spot(r.w - 2, r.h - 4, 'staff', 1)
      stands(r, rand, 2)
    },
  },
  grocery: {
    size: () => [18, 12],
    style: () => ({ wall: 'paint', wallColor: '#e6e8dc', floor: FLOOR.lino, windows: 0 }),
    layout: (r, rand) => {
      for (let x = 2; x < r.w - 2; x += 3) r.put('produce_bin', x, 3, 2, 1, rand.int(0, 3))
      for (let y = 5; y < r.h - 4; y += 2) for (let x = 2; x + 1 < r.w - 2; x += 3) r.put('grocery_shelf', x, y, 2, 1, (x + y) % 4)
      for (let x = 3; x < r.w - 4; x += 4) {
        r.put('counter', x, r.h - 3, 1, 1, 0)
        r.put('cash_register', x + 1, r.h - 3, 1, 1)
        r.spot(x + 2, r.h - 3, 'staff', 1)
      }
      stands(r, rand, 4, 2, 4, r.w - 3, r.h - 5)
    },
  },
  pear_store: {
    size: () => [18, 11],
    style: () => ({ wall: 'wood', wallColor: '#d8c4a4', floor: FLOOR.stone, windows: 3, view: 'city' }),
    layout: (r, rand) => {
      for (let y = 4; y < r.h - 2; y += 3) for (let x = 2; x + 1 < r.w - 2; x += 4) r.put('display_table', x, y, 2, 1, rand.int(0, 2))
      for (let i = 0; i < 3; i++) r.spot(4 + i * 4, 3, 'staff', 0)
      stands(r, rand, 5)
    },
  },
  clothing: {
    size: () => [12, 9],
    style: (rand) => ({ wall: 'paint', wallColor: paint(rand, ['#efe6d6', '#e2e6e0', '#f0ece4']), floor: FLOOR.oak }),
    layout: (r, rand) => {
      for (let y = 4; y < r.h - 2; y += 2) for (let x = 2; x + 1 < r.w - 4; x += 3) r.put('clothing_rack', x, y, 2, 1, rand.int(0, 2))
      r.onWall('mirror', r.w - 3)
      r.put('counter', r.w - 3, r.h - 3, 1, 1)
      r.spot(r.w - 2, r.h - 3, 'staff', 1)
      stands(r, rand, 2)
    },
  },
  showroom: {
    size: () => [22, 14],
    style: () => ({ wall: 'paint', wallColor: '#f2f2ee', floor: FLOOR.concrete }),
    layout: (r) => {
      // Room vignettes: a living room, a bedroom, a home office, a kitchen.
      r.put('rug', 2, 4, 3, 2, 1, false)
      r.put('couch', 2, 3, 3, 1, 2)
      r.put('coffee_table', 2, 5, 2, 1)
      r.put('floor_lamp', 5, 3)
      r.put('bed_double', 8, 3, 2, 2, 1)
      r.put('nightstand', 10, 3)
      r.put('desk', 13, 3, 2, 1, 2)
      r.put('office_chair', 13, 4)
      r.put('bookshelf', 16, 3, 2, 1)
      r.put('sectional', 2, 8, 3, 2, 0)
      r.put('armchair', 6, 8)
      r.put('dining_table', 9, 8, 2, 1)
      r.put('dining_chair', 9, 9)
      r.put('dining_chair', 10, 9, 1, 1, 1)
      r.put('fridge', 14, 8)
      r.put('stove', 15, 8)
      r.put('counter', 16, 8, 1, 1, 1)
      r.put('plant_monstera', 19, 8)
      r.put('beanbag', 19, 4, 1, 1, 2)
      r.put('counter', 19, 11, 1, 1)
      r.put('cash_register', 18, 11)
      r.spot(20, 11, 'staff', 1)
      r.spot(11, 6, 'staff', 0)
      r.spot(5, 6, 'stand', 0)
      r.spot(12, 10, 'stand', 3)
      r.spot(7, 11, 'stand', 2)
    },
  },
  dealership: {
    size: () => [18, 11],
    style: () => ({ wall: 'glass', wallColor: '#e8eef2', floor: FLOOR.marble, windows: 2, view: 'city' }),
    layout: (r) => {
      r.put('car_display', 3, 4, 3, 2, 0)
      r.put('car_display', 9, 4, 3, 2, 1)
      r.put('car_display', 3, 8, 3, 2, 2)
      r.put('car_display', 9, 8, 3, 2, 3)
      r.put('desk', 14, 4, 2, 1, 2)
      r.put('office_chair', 14, 5)
      r.spot(15, 3, 'staff', 0)
      r.spot(14, 8, 'staff', 1)
      r.spot(7, 6, 'stand', 0)
      r.spot(13, 9, 'stand', 1)
    },
  },
  library: {
    size: () => [14, 10],
    style: () => ({ wall: 'wood', wallColor: '#7a5236', floor: FLOOR.carpet, light: 0.9 }),
    layout: (r, rand) => {
      for (let x = 2; x + 1 < r.w - 1; x += 2) r.put('bookshelf', x, 2, 2, 1, rand.int(0, 2))
      for (let y = 5; y < r.h - 2; y += 3) {
        r.put('study_table', 3, y, 2, 1)
        r.spot(3, y - 1, 'seat', 0)
        r.spot(4, y + 1, 'seat', 3)
        r.put('study_table', 8, y, 2, 1)
        r.spot(8, y - 1, 'seat', 0)
      }
      r.put('counter', r.w - 3, r.h - 3)
      r.spot(r.w - 2, r.h - 3, 'staff', 1)
    },
  },
  gym: {
    size: () => [17, 11],
    style: () => ({ wall: 'concrete', wallColor: '#3a3a44', floor: FLOOR.rubber, windows: 4, view: 'city' }),
    layout: (r, rand) => {
      for (let x = 2; x < 9; x += 2) {
        r.put('treadmill', x, 3, 1, 2)
        r.spot(x, 4, 'stand', 3)
      }
      r.put('weight_rack', 11, 3, 2, 1)
      r.put('bench_press', 14, 3, 1, 2)
      r.put('rowing_machine', 11, 6, 1, 2)
      r.put('pelotron_bike', 13, 6, 1, 2)
      for (let x = 2; x < 9; x += 2) r.put('yoga_mat', x, 7, 1, 2, 0, false)
      r.spot(2, 7, 'stand', 0)
      r.spot(6, 7, 'stand', 0)
      r.put('coffee_counter', r.w - 4, r.h - 3, 1, 1, 2)
      r.put('coffee_counter', r.w - 3, r.h - 3, 1, 1, 1)
      r.spot(r.w - 3, r.h - 4, 'staff', 0)
      r.put('locker', 1 + 1, r.h - 2)
      r.put('cold_plunge', 4, r.h - 2, 2, 1)
      r.onWall('mirror', 4)
      r.onWall('mirror', 6)
      stands(r, rand, 2)
    },
  },
  climbing: {
    size: () => [17, 11],
    style: () => ({ wall: 'concrete', wallColor: '#5a5f6a', floor: FLOOR.rubber, light: 0.95 }),
    layout: (r, rand) => {
      for (let x = 1; x + 1 < r.w - 1; x += 2) r.onWall('climbing_wall', x, rand.int(0, 3))
      for (let x = 2; x < r.w - 2; x += 3) r.spot(x, 3, 'stand', 3)
      r.put('bench_indoor', 3, 7, 2, 1)
      r.put('bench_indoor', 8, 7, 2, 1)
      r.spot(3, 7, 'seat', 0, 201)
      r.spot(4, 7, 'seat', 0, 201)
      r.spot(8, 7, 'seat', 0, 202)
      r.spot(9, 7, 'seat', 0, 202)
      r.put('counter', r.w - 3, r.h - 3)
      r.spot(r.w - 2, r.h - 3, 'staff', 1)
      stands(r, rand, 2, 2, 5, r.w - 3, r.h - 3)
    },
  },
  night_club: {
    size: () => [17, 12],
    style: () => ({ wall: 'concrete', wallColor: '#1f1a2a', floor: FLOOR.concrete, light: 0.45 }),
    layout: (r, rand) => {
      r.put('stage', 6, 2, 3, 2, 0, false)
      r.put('podium', 7, 3)
      r.spot(7, 2, 'staff', 0)
      r.onWall('neon_sign', 2, rand.int(0, 5))
      r.onWall('neon_sign', r.w - 4, rand.int(0, 5))
      for (let y = 3; y < 9; y++) r.put('bar_counter', r.w - 3, y, 1, 1, y === 5 ? 1 : 0)
      r.spot(r.w - 2, 4, 'staff', 1)
      stands(r, rand, 10, 3, 5, r.w - 5, r.h - 3)
    },
  },
  office_lobby: {
    size: () => [15, 10],
    style: (rand) => ({ wall: rand.pick(['stone', 'wood', 'glass'] as const), wallColor: paint(rand, ['#d8d0bc', '#8a6448', '#c8d8e0']), floor: rand.pick([FLOOR.marble, FLOOR.terrazzo, FLOOR.concrete]) }),
    layout: (r, rand, o) => {
      r.put('reception_desk', 6, 4, 3, 1)
      r.spot(7, 3, 'staff', 0)
      elevatorBank(r, 2, o.floors)
      elevatorBank(r, r.w - 4, o.floors)
      if (o.floors <= 1) r.put('stairs_up', r.w - 4, 3, 2, 2)
      r.put('couch', 2, r.h - 3, 3, 1, rand.int(0, 3))
      r.put('coffee_table', 2, r.h - 4, 2, 1)
      r.spot(3, r.h - 3, 'seat', 3)
      r.onWall('framed_art', 6, rand.int(0, 3))
      r.put('turnstile', 5, 6)
      r.put('turnstile', 9, 6)
      plants(r, rand, 2)
      stands(r, rand, 2)
    },
  },
  office_floor: {
    size: () => [20, 13],
    style: (rand) => ({ wall: rand.pick(['brick', 'paint', 'concrete'] as const), wallColor: paint(rand, ['#a8664e', '#e8e4dc', '#c8ccd0']), floor: rand.pick([FLOOR.concrete, FLOOR.carpet, FLOOR.oak]), windows: 3, view: 'city' }),
    layout: (r, rand, o) => {
      elevatorBank(r, 2, o.floors)
      r.onWall('whiteboard', 6)
      r.onWall('monitor_wall', 10)
      deskPods(r, 2, 5, 3, 2)
      // A glass meeting room in the corner.
      r.wallV(r.w - 8, 2, 6, [5])
      r.put('meeting_table', r.w - 6, 3, 4, 2)
      const g = r.newGroup()
      r.spot(r.w - 6, 5, 'seat', 3, g)
      r.spot(r.w - 4, 5, 'seat', 3, g)
      r.spot(r.w - 5, 2, 'seat', 0, g)
      // Kitchen.
      r.put('kombucha_tap', r.w - 7, r.h - 3)
      r.put('fridge', r.w - 6, r.h - 3)
      r.put('espresso_machine', r.w - 5, r.h - 3)
      r.put(rand.pick(['ping_pong_table', 'foosball']), r.w - 6, r.h - 6, 3, 2)
      r.put('phone_booth_office', 2, r.h - 3)
      r.put('gong', r.w - 2, 8)
      plants(r, rand, 2)
      stands(r, rand, 2)
    },
  },
  coworking: {
    size: () => [20, 13],
    style: () => ({ wall: 'brick', wallColor: '#a8664e', floor: FLOOR.oak, windows: 3, view: 'city' }),
    layout: (r, rand) => {
      r.put('reception_desk', 2, 3, 3, 1)
      r.spot(3, 2, 'staff', 0)
      r.onWall('neon_sign', 8, rand.int(0, 5))
      for (let y = 5; y < r.h - 3; y += 3)
        for (let x = 2; x + 1 < r.w - 6; x += 4) {
          r.put('desk', x, y, 2, 1, 1)
          r.put('office_chair', x, y - 1, 1, 1, 0, false)
          r.spot(x, y - 1, 'seat', 0)
          r.spot(x + 1, y - 1, 'seat', 0)
        }
      r.put('phone_booth_office', r.w - 3, 3)
      r.put('phone_booth_office', r.w - 3, 6)
      r.put('kegerator', r.w - 5, r.h - 3)
      r.put('kombucha_tap', r.w - 4, r.h - 3)
      r.put('couch', r.w - 7, r.h - 6, 3, 1, 1)
      r.spot(r.w - 6, r.h - 6, 'seat', 0, 301)
      r.spot(r.w - 5, r.h - 6, 'seat', 0, 301)
      stands(r, rand, 2)
    },
  },
  /** The three cofounders' own office: desks, a whiteboard, a coffee corner. */
  yap_office: {
    size: () => [16, 11],
    style: () => ({ wall: 'brick', wallColor: '#b8705a', floor: FLOOR.oak, windows: 2, view: 'city' }),
    layout: (r, rand) => {
      r.onWall('whiteboard', 4)
      r.onWall('neon_sign', 12, 0)
      for (let x = 2; x <= 8; x += 3) {
        r.put('desk', x, 4, 2, 1, x % 2 ? 1 : 2)
        r.put('gaming_chair', x, 3)
        r.spot(x, 3, 'seat', 0)
      }
      r.put('server_rack', r.w - 2, 2)
      // The coffee corner, where every decision is really made.
      r.put('coffee_counter', r.w - 3, 4, 1, 1, 1)
      r.put('espresso_machine', r.w - 4, 5)
      r.put('meeting_table', 3, 8, 3, 2)
      r.spot(3, 7, 'seat', 0)
      r.spot(5, 7, 'seat', 0)
      r.put('couch', 10, 8, 3, 1, 2)
      r.spot(11, 8, 'seat', 3)
      r.put('plant_fiddle', 1, r.h - 2)
      r.put('plant_monstera', r.w - 2, r.h - 2)
      r.put('water_cooler', 8, r.h - 2)
      stands(r, rand, 1, 6, 6, 9, 6)
    },
  },
  vc_office: {
    size: () => [15, 11],
    style: () => ({ wall: 'wood', wallColor: '#6b4a32', floor: FLOOR.walnut, windows: 4, view: 'bay' }),
    layout: (r, rand) => {
      r.put('reception_desk', 2, 3, 3, 1)
      r.spot(3, 2, 'staff', 0)
      r.onWall('framed_art', 6, rand.int(0, 3))
      r.wallV(8, 2, r.h - 4, [6])
      r.put('meeting_table', 10, 4, 4, 2)
      const g = r.newGroup()
      r.spot(10, 3, 'seat', 0, g)
      r.spot(12, 3, 'seat', 0, g)
      r.spot(11, 6, 'seat', 3, g)
      r.put('couch', 2, 7, 3, 1, 3)
      r.spot(3, 7, 'seat', 3)
      r.put('trophy_case', 5, r.h - 3, 2, 1)
      r.put('espresso_machine', 10, r.h - 3)
      plants(r, rand, 2)
    },
  },
  bank: {
    size: () => [15, 10],
    style: () => ({ wall: 'stone', wallColor: '#d8d0bc', floor: FLOOR.marble }),
    layout: (r, rand) => {
      r.put('reception_desk', 3, 4, 3, 1)
      r.put('reception_desk', 8, 4, 3, 1)
      r.spot(4, 3, 'staff', 0)
      r.spot(9, 3, 'staff', 0)
      r.put('desk', 11, 7, 2, 1, 1)
      r.spot(12, 6, 'staff', 0)
      r.put('flag_indoor', 1 + 1, 3)
      r.put('court_bench', 3, r.h - 3, 3, 1)
      plants(r, rand, 2)
      stands(r, rand, 2, 2, 6, 9, r.h - 4)
    },
  },
  warehouse_floor: {
    size: () => [20, 13],
    style: () => ({ wall: 'concrete', wallColor: '#7a7a80', floor: FLOOR.concrete }),
    layout: (r, rand) => {
      for (let y = 3; y < r.h - 4; y += 3) for (let x = 2; x < r.w - 8; x += 3) r.put(rand.pick(['pallet_stack', 'crate_stack', 'pallet_stack']), x, y)
      r.put('forklift', r.w - 7, 5)
      r.wallV(r.w - 6, 2, 6, [4])
      r.put('desk', r.w - 4, 3, 2, 1, 1)
      r.spot(r.w - 4, 4, 'staff', 3)
      r.put('filing_cabinet', r.w - 2, 3)
      stands(r, rand, 5, 2, 3, r.w - 8, r.h - 3)
    },
  },
  clinic: {
    size: () => [13, 9],
    style: () => ({ wall: 'paint', wallColor: '#e6eef0', floor: FLOOR.lino }),
    layout: (r) => {
      r.put('reception_desk', 2, 3, 3, 1)
      r.spot(3, 2, 'staff', 0)
      r.wallV(7, 2, r.h - 3, [5])
      r.put('hospital_bed', 9, 3, 1, 2)
      r.spot(10, 4, 'staff', 1)
      for (let x = 2; x < 6; x++) {
        r.put('dining_chair', x, r.h - 3)
        r.spot(x, r.h - 3, 'seat', 3)
      }
    },
  },
  hospital: {
    size: () => [17, 11],
    style: () => ({ wall: 'paint', wallColor: '#e6eef0', floor: FLOOR.lino, windows: 4, view: 'bay' }),
    layout: (r) => {
      r.put('reception_desk', 7, 3, 3, 1)
      r.spot(8, 2, 'staff', 0)
      for (let x = 2; x < r.w - 2; x += 3) {
        r.put('hospital_bed', x, 6, 1, 2)
        r.spot(x + 1, 6, 'staff', 1)
      }
      for (let x = 2; x < 6; x++) {
        r.put('dining_chair', x, r.h - 3)
        r.spot(x, r.h - 3, 'seat', 3)
      }
    },
  },
  hotel_lobby: {
    size: () => [17, 11],
    style: () => ({ wall: 'stone', wallColor: '#e0d4bc', floor: FLOOR.marble, windows: 4, view: 'city' }),
    layout: (r, rand, o) => {
      r.put('reception_desk', 7, 4, 3, 1)
      r.spot(8, 3, 'staff', 0)
      elevatorBank(r, 2, o.floors)
      r.put('rug', 3, 7, 3, 2, 2, false)
      r.put('couch', 3, 7, 3, 1, 3)
      r.put('armchair', 6, 8)
      r.spot(4, 7, 'seat', 3, 401)
      r.spot(6, 8, 'seat', 1, 401)
      r.put('piano', r.w - 5, r.h - 4, 2, 1)
      r.put('bar_counter', r.w - 3, 4)
      r.put('bar_counter', r.w - 3, 5, 1, 1, 1)
      plants(r, rand, 3)
      stands(r, rand, 2)
    },
  },
  apartment_lobby: {
    size: () => [12, 9],
    style: (rand) => ({ wall: rand.pick(['paint', 'wallpaper', 'brick'] as const), wallColor: paint(rand, WARM), floor: rand.pick([FLOOR.tile, FLOOR.checker, FLOOR.terrazzo]) }),
    layout: (r, rand, o) => {
      elevatorBank(r, 2, o.floors)
      r.put('stairs_up', r.w - 4, 2, 2, 2)
      r.put('desk', 5, 4, 2, 1, 0)
      r.spot(5, 3, 'staff', 0)
      r.onWall('framed_art', 7, rand.int(0, 3))
      r.put('filing_cabinet', 1 + 1, r.h - 3)
      r.put('plant_snake', r.w - 2, r.h - 3)
      r.put('couch', 4, r.h - 3, 3, 1, rand.int(0, 3))
    },
  },
  apartment_hall: {
    size: (rand) => [rand.int(14, 16), 7],
    style: (rand) => ({ wall: rand.pick(['paint', 'wallpaper'] as const), wallColor: paint(rand, WARM), floor: FLOOR.carpet }),
    layout: (r, _rand, o) => {
      elevatorBank(r, 1, o.floors)
      const doors = o.unitDoors ?? []
      doors.forEach((d, i) => r.wallDoor(4 + i * 3, d.to, d.label))
      r.put('stairs_down', r.w - 3, 3, 2, 2)
      r.put('plant_snake', 1, r.h - 2)
    },
  },
  suite_hall: {
    size: () => [16, 7],
    style: () => ({ wall: 'paint', wallColor: '#e2e6e8', floor: FLOOR.carpet }),
    layout: (r, _rand, o) => {
      elevatorBank(r, 1, o.floors)
      const doors = o.unitDoors ?? []
      doors.forEach((d, i) => r.wallDoor(4 + i * 4, d.to, d.label))
      r.put('water_cooler', r.w - 2, 3)
      r.put('plant_fiddle', 1, r.h - 2)
    },
  },
  hacker_house: {
    size: () => [17, 12],
    style: (rand) => ({ wall: 'paint', wallColor: paint(rand, ['#e8dcc4', '#dfe8e2', '#e6e0d0']), floor: FLOOR.oak, windows: 4, view: 'trees' }),
    layout: (r, rand) => {
      r.onWall('neon_sign', 3, 0)
      r.onWall('whiteboard', 7)
      r.onWall('poster', 11, rand.int(0, 5))
      for (let x = 2; x + 1 < 12; x += 3) {
        r.put('desk', x, 4, 2, 1, x % 2 ? 2 : 1)
        r.put('gaming_chair', x, 3, 1, 1, 0, false)
        r.spot(x, 3, 'seat', 0)
      }
      r.put('server_rack', r.w - 2, 3)
      r.put('server_rack', r.w - 3, 3)
      r.put('sectional', 2, 8, 3, 2, rand.int(0, 1))
      r.spot(3, 8, 'seat', 3, 501)
      r.spot(4, 9, 'seat', 3, 501)
      r.put('beanbag', 6, 9, 1, 1, rand.int(0, 3))
      r.spot(6, 9, 'seat', 3, 501)
      r.put('tv_stand', 3, r.h - 2, 2, 1)
      r.wallV(11, 6, r.h - 2, [8])
      r.put('bunk_bed', 12, 7, 1, 2)
      r.put('bunk_bed', 14, 7, 1, 2)
      r.put('mini_fridge', r.w - 2, r.h - 2)
      r.put('ping_pong_table', 7, 6, 3, 2)
      stands(r, rand, 2)
    },
  },
  market_hall: {
    size: () => [22, 11],
    style: () => ({ wall: 'stone', wallColor: '#d8d0bc', floor: FLOOR.terrazzo, windows: 3, view: 'bay' }),
    layout: (r, rand) => {
      for (let x = 2; x < r.w - 3; x += 5) {
        r.put('coffee_counter', x, 3, 1, 1, rand.int(0, 3))
        r.put('coffee_counter', x + 1, 3, 1, 1, 3)
        r.put('coffee_counter', x + 2, 3, 1, 1, 1)
        r.spot(x + 1, 2, 'staff', 0)
      }
      for (let x = 3; x < r.w - 3; x += 5) table2(r, x, 7)
      stands(r, rand, 6, 2, 5, r.w - 3, r.h - 3)
    },
  },
  city_hall: {
    size: () => [19, 12],
    style: () => ({ wall: 'stone', wallColor: '#e2dccc', floor: FLOOR.marble }),
    layout: (r, rand) => {
      r.put('stairs_up', 8, 2, 2, 2)
      r.put('flag_indoor', 6, 3)
      r.put('flag_indoor', 11, 3)
      r.put('reception_desk', 2, 6, 3, 1)
      r.put('reception_desk', 14, 6, 3, 1)
      r.spot(3, 5, 'staff', 0)
      r.spot(15, 5, 'staff', 0)
      r.put('court_bench', 7, r.h - 3, 3, 1)
      r.spot(8, r.h - 3, 'seat', 3)
      stands(r, rand, 3)
    },
  },
  courthouse: {
    size: () => [17, 12],
    style: () => ({ wall: 'wood', wallColor: '#5a3e2a', floor: FLOOR.carpetRed }),
    layout: (r) => {
      r.put('judge_bench', 7, 2, 3, 2)
      r.spot(8, 4, 'staff', 0)
      r.put('flag_indoor', 5, 2)
      r.put('flag_indoor', 11, 2)
      r.put('witness_stand', 12, 4)
      r.put('desk', 4, 6, 2, 1, 0)
      r.put('desk', 10, 6, 2, 1, 0)
      r.spot(4, 7, 'seat', 3)
      r.spot(11, 7, 'seat', 3)
      for (let x = 2; x < r.w - 4; x += 4) {
        r.put('court_bench', x, 9, 3, 1)
        r.spot(x + 1, 9, 'seat', 3)
      }
      r.spot(r.w - 2, 4, 'staff', 1)
      r.wallDoor(r.w - 3, 'b:hall_of_justice:1', 'Holding cells')
    },
  },
  jail: {
    size: () => [14, 10],
    style: () => ({ wall: 'concrete', wallColor: '#8a8a88', floor: FLOOR.stone, light: 0.75 }),
    layout: (r) => {
      for (let x = 1; x < r.w - 1; x += 4) {
        for (let y = 2; y < 6; y++) if (x > 1) r.put('jail_bars', x, y)
        r.put('jail_cot', x + 1, 2, 1, 2)
      }
      for (let x = 1; x < r.w - 1; x++) if (x % 4 !== 3) r.put('jail_bars', x, 6)
      r.put('desk', 3, r.h - 3, 2, 1)
      r.spot(5, 7, 'staff', 0)
    },
  },
  accelerator: {
    size: () => [21, 13],
    style: () => ({ wall: 'brick', wallColor: '#9a5a48', floor: FLOOR.concrete, windows: 4, view: 'city' }),
    layout: (r, rand) => {
      r.put('stage', 8, 2, 3, 2, 0, false)
      r.put('podium', 9, 3)
      r.spot(9, 2, 'staff', 0)
      r.onWall('poster', 4, 5)
      r.onWall('poster', 15, 4)
      for (let y = 6; y < r.h - 2; y += 3) {
        for (let x = 2; x + 1 < r.w - 2; x += 3) {
          if (!r.free(x, y, 2, 1)) continue
          r.put('dining_table', x, y, 2, 1)
          const g = r.newGroup()
          r.spot(x, y - 1, 'seat', 0, g)
          r.spot(x + 1, y + 1, 'seat', 3, g)
        }
      }
      r.wallV(r.w - 5, 2, 4, [])
      r.put('desk', r.w - 4, 3, 2, 1, 2)
      r.spot(r.w - 3, 2, 'staff', 0)
      r.spot(r.w - 2, 4, 'staff', 1)
      stands(r, rand, 3)
    },
  },
  expo_hall: {
    size: () => [25, 15],
    style: () => ({ wall: 'concrete', wallColor: '#4a4f5a', floor: FLOOR.carpetBlue, light: 0.95 }),
    layout: (r, rand) => {
      r.put('stage', 10, 2, 3, 2, 0, false)
      r.put('podium', 11, 3)
      r.spot(11, 2, 'staff', 0)
      for (let y = 6; y < r.h - 3; y += 4) for (let x = 2; x + 2 < r.w - 2; x += 5) r.put('expo_booth', x, y, 3, 2, rand.int(0, 3))
      for (let y = 6; y < r.h - 3; y += 4) for (let x = 2; x + 2 < r.w - 2; x += 5) r.spot(x + 1, y + 2, 'staff', 0)
      stands(r, rand, 10, 2, 4, r.w - 3, r.h - 3)
    },
  },
  museum: {
    size: () => [17, 11],
    style: () => ({ wall: 'paint', wallColor: '#f4f2ec', floor: FLOOR.oak }),
    layout: (r, rand) => {
      for (let x = 2; x < r.w - 2; x += 3) r.onWall('framed_art', x, rand.int(0, 3))
      r.put('statue', 5, 6)
      r.put('statue', 11, 6)
      r.put('court_bench', 7, 8, 3, 1)
      r.spot(8, 8, 'seat', 0)
      r.spot(r.w - 2, r.h - 3, 'staff', 1)
      stands(r, rand, 4)
    },
  },
  rooftop_park: {
    size: () => [23, 12],
    style: () => ({ wall: 'glass', wallColor: '#e8f0f4', floor: FLOOR.turf, view: 'sky', windows: 2 }),
    layout: (r, rand) => {
      r.floor(2, 6, r.w - 4, 1, FLOOR.concrete)
      for (let x = 2; x < r.w - 2; x += 4) {
        r.put(rand.pick(['tree_street', 'tree_blossom', 'tree_palm']), x, 3)
        if (r.free(x + 1, 8, 2, 1)) {
          r.put('bench', x + 1, 8, 2, 1)
          r.spot(x + 1, 8, 'seat', 0, 600 + x)
          r.spot(x + 2, 8, 'seat', 0, 600 + x)
        }
      }
      r.put('fountain', 10, 9, 2, 2)
      stands(r, rand, 4, 2, 4, r.w - 3, r.h - 3)
    },
  },
  arena: {
    size: () => [23, 14],
    style: () => ({ wall: 'concrete', wallColor: '#3a3f4a', floor: FLOOR.concrete }),
    layout: (r) => {
      r.floor(4, 6, r.w - 8, 5, FLOOR.turf, true)
      for (let x = 2; x < r.w - 3; x += 3) {
        r.put('court_bench', x, 3, 3, 1)
        r.spot(x + 1, 3, 'seat', 0)
        if (r.free(x, r.h - 3, 3, 1)) {
          r.put('court_bench', x, r.h - 3, 3, 1)
          r.spot(x + 1, r.h - 3, 'seat', 3)
        }
      }
      r.put('coffee_counter', 1 + 1, 6, 1, 1, 3)
      r.spot(2, 7, 'staff', 0)
    },
  },
  caltrain_station: {
    size: () => [17, 10],
    style: () => ({ wall: 'brick', wallColor: '#8a5444', floor: FLOOR.terrazzo, windows: 4, view: 'city' }),
    layout: (r) => {
      r.onWall('departure_board', 6, 0, { line: 'caltrain' })
      r.put('ticket_machine', 2, 3, 1, 1, 0, true, { line: 'caltrain' })
      r.put('ticket_machine', 3, 3, 1, 1, 0, true, { line: 'caltrain' })
      r.put('airport_seating', 7, 6, 3, 1)
      r.put('airport_seating', 11, 6, 3, 1)
      r.put('train_doors', 12, 2, 4, 2, 1, true, { line: 'caltrain' })
      r.spot(14, 5, 'staff', 0)
    },
  },
  bart_station: {
    size: () => [18, 10],
    style: () => ({ wall: 'tile', wallColor: '#c8b88a', floor: FLOOR.terrazzo, light: 0.9 }),
    layout: (r) => {
      r.floor(1, 2, r.w - 2, 2, FLOOR.track)
      r.floor(1, 4, r.w - 2, 1, FLOOR.tactile)
      r.put('train_doors', 3, 2, 4, 2, 0, true, { line: 'bart' })
      r.put('train_doors', 10, 2, 4, 2, 0, true, { line: 'bart' })
      r.put('ticket_machine', 2, r.h - 3, 1, 1, 0, true, { line: 'bart' })
      r.put('ticket_machine', 3, r.h - 3, 1, 1, 0, true, { line: 'bart' })
      r.put('airport_seating', 8, 6, 3, 1)
      r.spot(14, 6, 'staff', 0)
    },
  },
  viewpoint: {
    size: () => [10, 8],
    style: () => ({ wall: 'stone', wallColor: '#e8e2d2', floor: FLOOR.stone, windows: 2, view: 'bay' }),
    layout: (r, rand) => {
      r.put('telescope', 3, 3)
      r.put('telescope', 6, 3)
      stands(r, rand, 3)
    },
  },
}

export function buildInterior(layoutId: string, seed: string, opts: LayoutOpts): Room {
  const def = INTERIORS[layoutId] ?? INTERIORS.office_lobby!
  const rand = rng(seed)
  const [w, h] = def.size(rand)
  const r = new Room(w, h, def.style(rand))
  def.layout(r, rand, opts)
  return r
}

/** Apartment and office unit sizes by kind. */
export const UNIT_SIZES = {
  studio: [9, 8],
  one_bed: [12, 9],
  two_bed: [14, 10],
  penthouse: [17, 11],
  suite_small: [12, 9],
  suite_medium: [16, 11],
  suite_floor: [22, 13],
} as const
export type UnitSize = keyof typeof UNIT_SIZES

export const UNIT_STYLE = (seed: string, office: boolean): RoomStyle => {
  const r = rng(seed)
  return office
    ? { wall: r.pick(['brick', 'paint', 'concrete'] as const), wallColor: r.pick(['#a8664e', '#e8e4dc', '#c8ccd0']), floor: r.pick([FLOOR.concrete, FLOOR.oak, FLOOR.carpet]), windows: 3, view: 'city' }
    : { wall: r.pick(['paint', 'brick', 'wallpaper'] as const), wallColor: r.pick([...WARM, ...COOL, '#b8705a']), floor: r.pick([FLOOR.oak, FLOOR.walnut, FLOOR.herringbone]), windows: 3, view: r.pick(['city', 'trees', 'bay'] as const) }
}
