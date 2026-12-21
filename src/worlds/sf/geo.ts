// San Francisco's shape: the coastline, the parks and hills, the neighbourhoods and the named
// streets, written in real latitude and longitude and converted to tiles. One tile is about 35 m,
// so the city is 400 x 452 tiles: about a minute and a half to walk across, much less on a scooter.

import { MAT, type AreaFeature, type Mat, type RoadFeature } from '../../engine/ground'

export const MAP_W = 400
export const MAP_H = 452
const LON0 = -122.515
const LAT0 = 37.832

/** Tile coordinates of a latitude/longitude. */
export const ll = (lat: number, lon: number): [number, number] => [(lon - LON0) * 2500, (LAT0 - lat) * 3551.4]

/** A flat tile-space point list from [lat, lon] pairs. */
const path = (...pts: [number, number][]) => pts.flatMap(([lat, lon]) => ll(lat, lon))
const rect = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1]

/** The mainland, clockwise from Fort Funston. */
export const MAINLAND = path(
  [37.705, -122.5045],
  [37.735, -122.5072],
  [37.76, -122.5102],
  [37.7745, -122.5118],
  [37.778, -122.5132],
  [37.7805, -122.5138],
  [37.7835, -122.511],
  [37.7872, -122.5045],
  [37.7878, -122.4955],
  [37.7885, -122.4905],
  [37.7903, -122.4865],
  [37.7935, -122.4838],
  [37.799, -122.4815],
  [37.8045, -122.4795],
  [37.8105, -122.4775],
  [37.8095, -122.4748],
  [37.8065, -122.4705],
  [37.8052, -122.465],
  [37.8048, -122.457],
  [37.8045, -122.4505],
  [37.8062, -122.4458],
  [37.8085, -122.4438],
  [37.8083, -122.4412],
  [37.8068, -122.4395],
  [37.8075, -122.436],
  [37.8085, -122.4318],
  [37.8092, -122.428],
  [37.8085, -122.4252],
  [37.8104, -122.4242],
  [37.8104, -122.4232],
  [37.8075, -122.4232],
  [37.8063, -122.4212],
  [37.8085, -122.4188],
  [37.8095, -122.4145],
  [37.8098, -122.4098],
  [37.8085, -122.4058],
  [37.8062, -122.4022],
  [37.8025, -122.3995],
  [37.7995, -122.3975],
  [37.7965, -122.3948],
  [37.7945, -122.3925],
  [37.791, -122.3885],
  [37.7875, -122.3872],
  [37.782, -122.3872],
  [37.7778, -122.3878],
  [37.7745, -122.3862],
  [37.771, -122.3838],
  [37.7655, -122.3825],
  [37.76, -122.3808],
  [37.7545, -122.382],
  [37.7495, -122.3845],
  [37.7448, -122.3875],
  [37.7432, -122.3832],
  [37.741, -122.378],
  [37.7385, -122.372],
  [37.7348, -122.366],
  [37.7305, -122.3585],
  [37.7255, -122.361],
  [37.7225, -122.3692],
  [37.719, -122.375],
  [37.7135, -122.378],
  [37.7108, -122.3835],
  [37.708, -122.391],
  [37.705, -122.3935],
)

export const ISLANDS = [
  // Alcatraz
  path([37.8282, -122.4265], [37.8286, -122.4215], [37.8262, -122.4195], [37.8248, -122.4222], [37.8256, -122.4262]),
  // Treasure Island and Yerba Buena Island
  path([37.832, -122.3755], [37.832, -122.3585], [37.8185, -122.3585], [37.8155, -122.3625], [37.8095, -122.3605], [37.8075, -122.3655], [37.8085, -122.373], [37.8125, -122.3725], [37.8175, -122.3755]),
]

const R = rect
const P = path

/** Parks, beaches, hills and plazas, painted in order (later wins). `streets: false` keeps the street grid out. */
export interface Area extends AreaFeature {
  name?: string
  /** Generated streets are cut where they would cross this area. */
  noStreets?: boolean
  /** Props to scatter: trees by kind and density per tile. */
  trees?: { kinds: string[]; density: number }
}

export const AREAS: Area[] = [
  // --- big green spaces
  { name: 'Presidio', mat: MAT.forest, noStreets: true, pts: P([37.8075, -122.4835], [37.8085, -122.4745], [37.8045, -122.4705], [37.8025, -122.4545], [37.8035, -122.4475], [37.7975, -122.4465], [37.789, -122.4475], [37.7875, -122.4715], [37.7875, -122.4815], [37.7935, -122.4835]), trees: { kinds: ['tree_eucalyptus', 'tree_cypress', 'tree_pine', 'tree_redwood'], density: 0.09 } },
  { name: 'Presidio Main Post', mat: MAT.lawn, pts: P([37.8015, -122.4605], [37.8015, -122.4555], [37.7975, -122.4555], [37.7975, -122.4605]) },
  { name: 'Crissy Field', mat: MAT.lawn, noStreets: true, pts: P([37.8058, -122.4685], [37.805, -122.4505], [37.8025, -122.4505], [37.8028, -122.4685]) },
  { name: 'Crissy Field beach', mat: MAT.sand, noStreets: true, pts: P([37.8068, -122.4705], [37.8058, -122.45], [37.8046, -122.45], [37.8052, -122.4705]) },
  { name: 'Crissy marsh', mat: MAT.marsh, pts: P([37.8045, -122.4625], [37.8045, -122.458], [37.8032, -122.458], [37.8032, -122.4625]) },
  { name: 'Marina Green', mat: MAT.lawn, noStreets: true, pts: P([37.8072, -122.4415], [37.8072, -122.4335], [37.8053, -122.4335], [37.8053, -122.4415]) },
  { name: 'Fort Mason', mat: MAT.lawn, noStreets: true, pts: P([37.8085, -122.4318], [37.8085, -122.4262], [37.8045, -122.4262], [37.8045, -122.4318]), trees: { kinds: ['tree_cypress', 'tree_street'], density: 0.03 } },
  { name: 'Aquatic Park', mat: MAT.sand, noStreets: true, pts: P([37.8072, -122.4238], [37.8072, -122.4205], [37.8062, -122.4205], [37.8062, -122.4238]) },
  { name: 'Lands End', mat: MAT.forest, noStreets: true, pts: P([37.7865, -122.5115], [37.788, -122.4905], [37.7845, -122.4845], [37.7805, -122.4905], [37.7785, -122.5005], [37.7785, -122.5125]), trees: { kinds: ['tree_cypress', 'tree_eucalyptus'], density: 0.08 } },
  { name: 'Lincoln Park golf', mat: MAT.lawn, noStreets: true, pts: P([37.7845, -122.502], [37.7848, -122.4905], [37.7805, -122.4905], [37.7802, -122.502]), trees: { kinds: ['tree_cypress'], density: 0.02 } },
  { name: 'Sutro Heights', mat: MAT.rock, noStreets: true, pts: P([37.7815, -122.5138], [37.7812, -122.5098], [37.7778, -122.5098], [37.7778, -122.5132]) },
  { name: 'Golden Gate Park', mat: MAT.grass, noStreets: true, pts: P([37.7745, -122.5108], [37.7745, -122.4535], [37.7656, -122.4535], [37.7656, -122.5108]), trees: { kinds: ['tree_eucalyptus', 'tree_cypress', 'tree_pine', 'tree_redwood', 'tree_street'], density: 0.075 } },
  { name: 'Panhandle', mat: MAT.grass, noStreets: true, pts: P([37.7732, -122.4535], [37.7742, -122.4385], [37.7722, -122.4385], [37.7712, -122.4535]), trees: { kinds: ['tree_eucalyptus', 'tree_street'], density: 0.12 } },
  { name: 'Ocean Beach', mat: MAT.sand, noStreets: true, pts: P([37.7745, -122.5135], [37.7745, -122.5095], [37.705, -122.5025], [37.705, -122.507]) },
  { name: 'Baker Beach', mat: MAT.sand, noStreets: true, pts: P([37.7995, -122.4818], [37.7998, -122.4782], [37.7905, -122.4838], [37.79, -122.4868]) },
  { name: 'Lake Merced', mat: MAT.grass, noStreets: true, pts: P([37.7335, -122.5025], [37.734, -122.4835], [37.7075, -122.4825], [37.7075, -122.5005]), trees: { kinds: ['tree_cypress', 'tree_pine'], density: 0.05 } },
  { name: 'SF Zoo', mat: MAT.dirt, noStreets: true, pts: P([37.7345, -122.5065], [37.7345, -122.4985], [37.7275, -122.4985], [37.7275, -122.5065]), trees: { kinds: ['tree_palm', 'tree_cypress'], density: 0.05 } },
  { name: 'Stern Grove', mat: MAT.forest, noStreets: true, pts: P([37.7378, -122.4815], [37.7378, -122.4705], [37.7338, -122.4705], [37.7338, -122.4815]), trees: { kinds: ['tree_eucalyptus', 'tree_redwood'], density: 0.15 } },
  { name: 'Twin Peaks', mat: MAT.dry, noStreets: true, pts: P([37.7585, -122.4525], [37.7585, -122.4435], [37.7535, -122.4405], [37.7495, -122.4445], [37.7495, -122.4535], [37.7535, -122.4555]) },
  { name: 'Twin Peaks summit', mat: MAT.rock, pts: P([37.7558, -122.4495], [37.7558, -122.4462], [37.7528, -122.4462], [37.7528, -122.4495]) },
  { name: 'Sutro Tower hill', mat: MAT.forest, noStreets: true, pts: P([37.7585, -122.4605], [37.7585, -122.4525], [37.7525, -122.4525], [37.7525, -122.4605]), trees: { kinds: ['tree_eucalyptus'], density: 0.12 } },
  { name: 'Mount Davidson', mat: MAT.forest, noStreets: true, pts: P([37.7405, -122.4575], [37.7405, -122.4505], [37.7355, -122.4505], [37.7355, -122.4575]), trees: { kinds: ['tree_eucalyptus', 'tree_pine'], density: 0.14 } },
  { name: 'Glen Canyon', mat: MAT.dry, noStreets: true, pts: P([37.7428, -122.4435], [37.7428, -122.4385], [37.7355, -122.4385], [37.7355, -122.4435]), trees: { kinds: ['tree_eucalyptus'], density: 0.06 } },
  { name: 'Bernal Heights Park', mat: MAT.dry, noStreets: true, pts: P([37.7448, -122.4185], [37.7448, -122.4115], [37.7415, -122.4105], [37.7405, -122.4175]) },
  { name: 'McLaren Park', mat: MAT.grass, noStreets: true, pts: P([37.7215, -122.4265], [37.7215, -122.4125], [37.7155, -122.4125], [37.7155, -122.4265]), trees: { kinds: ['tree_eucalyptus', 'tree_pine'], density: 0.08 } },
  { name: 'Buena Vista Park', mat: MAT.forest, noStreets: true, pts: P([37.7705, -122.4428], [37.7705, -122.4385], [37.7672, -122.4385], [37.7672, -122.4428]), trees: { kinds: ['tree_cypress', 'tree_eucalyptus'], density: 0.16 } },
  { name: 'Corona Heights', mat: MAT.rock, noStreets: true, pts: P([37.7655, -122.4395], [37.7655, -122.4365], [37.7635, -122.4365], [37.7635, -122.4395]) },
  { name: 'Dolores Park', mat: MAT.lawn, noStreets: true, pts: P([37.7615, -122.4282], [37.7615, -122.4255], [37.7578, -122.4255], [37.7578, -122.4282]), trees: { kinds: ['tree_palm', 'tree_street'], density: 0.03 } },
  { name: 'Alamo Square', mat: MAT.lawn, noStreets: true, pts: P([37.7775, -122.4358], [37.7775, -122.4333], [37.7752, -122.4333], [37.7752, -122.4358]), trees: { kinds: ['tree_cypress', 'tree_pine'], density: 0.06 } },
  { name: 'Lafayette Park', mat: MAT.lawn, noStreets: true, pts: P([37.7922, -122.4285], [37.7922, -122.4262], [37.7905, -122.4262], [37.7905, -122.4285]), trees: { kinds: ['tree_cypress'], density: 0.06 } },
  { name: 'Alta Plaza', mat: MAT.lawn, noStreets: true, pts: P([37.7918, -122.4385], [37.7918, -122.4362], [37.79, -122.4362], [37.79, -122.4385]), trees: { kinds: ['tree_cypress'], density: 0.05 } },
  { name: 'Duboce Park', mat: MAT.lawn, noStreets: true, pts: P([37.7695, -122.4345], [37.7695, -122.4318], [37.7685, -122.4318], [37.7685, -122.4345]) },
  { name: 'Washington Square', mat: MAT.lawn, noStreets: true, pts: P([37.8012, -122.4105], [37.8012, -122.4085], [37.7997, -122.4085], [37.7997, -122.4105]), trees: { kinds: ['tree_cypress', 'tree_street'], density: 0.05 } },
  { name: 'Telegraph Hill', mat: MAT.forest, noStreets: true, pts: P([37.8035, -122.4072], [37.8035, -122.4042], [37.8012, -122.4042], [37.8012, -122.4072]), trees: { kinds: ['tree_cypress'], density: 0.08 } },
  { name: 'Russian Hill park', mat: MAT.garden, noStreets: false, pts: P([37.8024, -122.4195], [37.8024, -122.418], [37.8016, -122.418], [37.8016, -122.4195]) },
  { name: 'Union Square', mat: MAT.plaza, noStreets: true, pts: P([37.7882, -122.4082], [37.7882, -122.4062], [37.7872, -122.4062], [37.7872, -122.4082]) },
  { name: 'Civic Center Plaza', mat: MAT.plaza, noStreets: true, pts: P([37.7798, -122.4192], [37.7798, -122.4168], [37.7782, -122.4168], [37.7782, -122.4192]) },
  { name: 'Yerba Buena Gardens', mat: MAT.lawn, noStreets: true, pts: P([37.7855, -122.4035], [37.7855, -122.4012], [37.7838, -122.4012], [37.7838, -122.4035]), trees: { kinds: ['tree_street'], density: 0.05 } },
  { name: 'Embarcadero Plaza', mat: MAT.brick, noStreets: true, pts: P([37.7955, -122.3965], [37.7955, -122.3945], [37.7942, -122.3945], [37.7942, -122.3965]) },
  { name: 'Mission Bay Park', mat: MAT.lawn, noStreets: true, pts: P([37.7728, -122.3925], [37.7728, -122.3895], [37.7705, -122.3895], [37.7705, -122.3925]), trees: { kinds: ['tree_street'], density: 0.05 } },
  { name: 'Potrero Hill rec', mat: MAT.turf, noStreets: true, pts: P([37.7578, -122.3985], [37.7578, -122.3962], [37.7562, -122.3962], [37.7562, -122.3985]) },
  { name: 'Hunters Point', mat: MAT.concrete, pts: P([37.7345, -122.3725], [37.7348, -122.3615], [37.7262, -122.3605], [37.726, -122.3712]) },
  { name: 'Port yard', mat: MAT.concrete, noStreets: true, pts: P([37.7465, -122.3895], [37.7462, -122.383], [37.7395, -122.3755], [37.738, -122.3825], [37.7435, -122.3895]) },
  { name: 'Candlestick Point', mat: MAT.dry, noStreets: true, pts: P([37.716, -122.3825], [37.7155, -122.3775], [37.7085, -122.3845], [37.709, -122.389]) },
  { name: 'Alcatraz Island', mat: MAT.rock, noStreets: true, pts: P([37.8285, -122.4268], [37.8288, -122.421], [37.8258, -122.4192], [37.8245, -122.4225], [37.8255, -122.4265]) },
  { name: 'Treasure Island', mat: MAT.yard, pts: P([37.8315, -122.375], [37.8315, -122.359], [37.819, -122.359], [37.819, -122.375]) },
  { name: 'Treasure Island lawn', mat: MAT.lawn, noStreets: true, pts: P([37.8235, -122.373], [37.8235, -122.369], [37.8195, -122.369], [37.8195, -122.373]) },
  // --- water inside the land
  { name: 'Mission Creek', mat: MAT.water, noStreets: true, pts: P([37.7772, -122.3965], [37.7772, -122.3875], [37.7762, -122.3875], [37.7762, -122.3965]) },
  { name: 'Islais Creek', mat: MAT.water, noStreets: true, pts: P([37.7438, -122.3935], [37.7438, -122.386], [37.7426, -122.386], [37.7426, -122.3935]) },
  { name: 'Lake Merced water', mat: MAT.water, noStreets: true, pts: P([37.7315, -122.4985], [37.7318, -122.4865], [37.7225, -122.4855], [37.7175, -122.4885], [37.7105, -122.4865], [37.7098, -122.4975], [37.7185, -122.4985]) },
  { name: 'Stow Lake', mat: MAT.water, pts: P([37.7705, -122.4785], [37.7705, -122.4735], [37.7688, -122.4735], [37.7688, -122.4785]) },
  { name: 'Spreckels Lake', mat: MAT.water, pts: P([37.7708, -122.4955], [37.7708, -122.4925], [37.7698, -122.4925], [37.7698, -122.4955]) },
  { name: 'Palace lagoon', mat: MAT.water, pts: P([37.8035, -122.4495], [37.8035, -122.4468], [37.8022, -122.4468], [37.8022, -122.4495]) },
  { name: 'Mountain Lake', mat: MAT.water, pts: P([37.7882, -122.4705], [37.7882, -122.4682], [37.7872, -122.4682], [37.7872, -122.4705]) },
  // --- piers along the Embarcadero and the Wharf (wood over water)
  ...[37.808, 37.8065, 37.805, 37.803, 37.801, 37.7985, 37.7965, 37.7925, 37.79].map((lat, i): Area => {
    const [x, y] = ll(lat, i < 5 ? -122.3995 + i * 0.0006 : -122.3925 + (i - 5) * 0.0004)
    return { name: `Pier ${[39, 35, 33, 31, 27, 23, 15, 3, 14][i]}`, mat: MAT.pier, noStreets: true, pts: R(x - 1, y - 1.5, x + 9, y + 1.5) }
  }),
  { name: 'Ferry Building pier', mat: MAT.plaza, noStreets: true, pts: P([37.7968, -122.3934], [37.7968, -122.3884], [37.7944, -122.3884], [37.7944, -122.3934]) },
  { name: 'Hyde St Pier', mat: MAT.pier, noStreets: true, pts: P([37.8095, -122.4215], [37.8095, -122.4205], [37.8068, -122.4205], [37.8068, -122.4215]) },
  { name: 'Wharf piers', mat: MAT.pier, noStreets: true, pts: P([37.8098, -122.418], [37.8098, -122.4135], [37.8086, -122.4135], [37.8086, -122.418]) },
]

export interface District {
  id: string
  name: string
  /** Rough outline (tile rect) used for "you are in" and for picking styles. Earlier entries win. */
  rect: readonly [number, number, number, number]
  /** Street grid: spacing in tiles (x between vertical streets, y between horizontal ones) and offset. */
  grid: readonly [number, number]
  /** What gets built and how it looks. */
  character: 'residential' | 'mixed' | 'downtown' | 'soma' | 'industrial' | 'port' | 'park' | 'waterfront' | 'campus'
  styles: readonly string[]
  /** 1 (cheap) .. 5 (very expensive): rents, NPC wealth, shop prices. */
  tier: number
  /** Storeys. */
  floors: readonly [number, number]
  /** Commercial streets inside this district (names of roads). */
  corridors?: readonly string[]
  /** Which industries' people you meet here more often. */
  industries?: readonly string[]
  palette?: readonly string[]
}

const PASTEL = ['#e8c4c4', '#c9dbe8', '#e6dfb8', '#c8e0c8', '#e8d2b6', '#d8c8e6', '#f0e2c8', '#bcd8d6', '#f2c9a8', '#e0e0d4']
const VIC = ['#7fa6b8', '#d88a6a', '#e6c26a', '#8fb08a', '#b87a9a', '#6f8fb8', '#e0a8a0', '#a8b878', '#9a7ab0', '#d8b48a']
const BRICK = ['#9a5a48', '#8a4e3e', '#a8664e', '#7e4a3c', '#b07058']
const GLASS = ['#7a9ab8', '#6f8fa8', '#8aa8c0', '#5f7f98', '#9ab0c0']
const STONE = ['#c8bea8', '#b8ae98', '#d8d0bc', '#a8a090']

const box = (lat0: number, lon0: number, lat1: number, lon1: number): [number, number, number, number] => {
  const [x0, y0] = ll(lat0, lon0)
  const [x1, y1] = ll(lat1, lon1)
  return [Math.round(Math.min(x0, x1)), Math.round(Math.min(y0, y1)), Math.round(Math.max(x0, x1)), Math.round(Math.max(y0, y1))]
}

export const DISTRICTS: District[] = [
  { id: 'wharf', name: "Fisherman's Wharf", rect: box(37.8105, -122.425, 37.8045, -122.403), grid: [12, 9], character: 'waterfront', styles: ['storefront', 'warehouse', 'stone'], tier: 3, floors: [1, 3], corridors: ['Jefferson St'], industries: ['fishing', 'tourism', 'food'], palette: PASTEL },
  { id: 'marina', name: 'Marina', rect: box(37.806, -122.4505, 37.7985, -122.4275), grid: [13, 10], character: 'residential', styles: ['marina', 'marina', 'edwardian', 'storefront'], tier: 4, floors: [2, 3], corridors: ['Chestnut St'], industries: ['finance', 'consulting', 'sales'], palette: PASTEL },
  { id: 'cowhollow', name: 'Cow Hollow', rect: box(37.7985, -122.4505, 37.795, -122.4235), grid: [13, 10], character: 'mixed', styles: ['victorian', 'storefront', 'edwardian'], tier: 4, floors: [2, 3], corridors: ['Union St'], industries: ['finance', 'retail', 'marketing'], palette: VIC },
  { id: 'russianhill', name: 'Russian Hill', rect: box(37.806, -122.4235, 37.7955, -122.411), grid: [11, 10], character: 'residential', styles: ['apartment', 'edwardian', 'victorian', 'storefront'], tier: 5, floors: [2, 6], corridors: ['Polk St', 'Hyde St'], industries: ['law', 'finance', 'media'], palette: PASTEL },
  { id: 'northbeach', name: 'North Beach', rect: box(37.808, -122.411, 37.7965, -122.3995), grid: [11, 10], character: 'mixed', styles: ['storefront', 'edwardian', 'apartment', 'storefront'], tier: 3, floors: [2, 4], corridors: ['Columbus Ave', 'Grant Ave'], industries: ['food', 'media', 'art', 'tourism'], palette: PASTEL },
  { id: 'jacksonsq', name: 'Jackson Square', rect: box(37.7985, -122.4045, 37.7955, -122.3985), grid: [11, 10], character: 'mixed', styles: ['warehouse', 'stone', 'warehouse'], tier: 5, floors: [2, 4], industries: ['venture', 'law', 'design'], palette: BRICK },
  { id: 'chinatown', name: 'Chinatown', rect: box(37.7965, -122.4105, 37.79, -122.4045), grid: [10, 9], character: 'mixed', styles: ['chinatown', 'chinatown', 'apartment', 'storefront'], tier: 2, floors: [2, 5], corridors: ['Grant Ave', 'Stockton St'], industries: ['food', 'retail', 'import'], palette: ['#c8463a', '#e6c26a', '#5f9a7a', '#d8d0bc'] },
  { id: 'fidi', name: 'Financial District', rect: box(37.7975, -122.4045, 37.7885, -122.3925), grid: [12, 11], character: 'downtown', styles: ['tower', 'tower', 'stone', 'glass'], tier: 5, floors: [8, 40], industries: ['finance', 'law', 'consulting', 'venture', 'enterprise'], palette: [...STONE, ...GLASS] },
  { id: 'nobhill', name: 'Nob Hill', rect: box(37.7955, -122.4235, 37.7885, -122.4105), grid: [11, 10], character: 'residential', styles: ['apartment', 'stone', 'apartment', 'edwardian'], tier: 5, floors: [4, 10], corridors: ['Polk St'], industries: ['hospitality', 'law', 'finance'], palette: [...STONE, ...PASTEL] },
  { id: 'pacheights', name: 'Pacific Heights', rect: box(37.795, -122.4475, 37.7865, -122.4235), grid: [13, 10], character: 'residential', styles: ['mansion', 'victorian', 'edwardian', 'modern_house', 'storefront'], tier: 5, floors: [2, 4], corridors: ['Fillmore St', 'Sacramento St'], industries: ['venture', 'finance', 'philanthropy'], palette: VIC },
  { id: 'unionsq', name: 'Union Square', rect: box(37.7895, -122.4105, 37.785, -122.4025), grid: [11, 10], character: 'downtown', styles: ['stone', 'glass', 'storefront', 'tower'], tier: 5, floors: [4, 14], industries: ['retail', 'hospitality', 'fashion'], palette: STONE },
  { id: 'tenderloin', name: 'Tenderloin', rect: box(37.787, -122.4205, 37.7795, -122.4085), grid: [10, 9], character: 'mixed', styles: ['apartment', 'apartment', 'storefront'], tier: 1, floors: [4, 8], corridors: ['Larkin St', 'Polk St'], industries: ['nonprofit', 'food', 'art'], palette: [...BRICK, ...PASTEL] },
  { id: 'japantown', name: 'Japantown', rect: box(37.7875, -122.4335, 37.7835, -122.4255), grid: [12, 10], character: 'mixed', styles: ['storefront', 'glass', 'apartment'], tier: 3, floors: [2, 6], corridors: ['Post St'], industries: ['retail', 'food', 'gaming'], palette: PASTEL },
  { id: 'civic', name: 'Civic Center', rect: box(37.7815, -122.4225, 37.7755, -122.4125), grid: [12, 11], character: 'downtown', styles: ['stone', 'glass', 'apartment'], tier: 2, floors: [4, 10], industries: ['government', 'law', 'arts', 'social'], palette: STONE },
  { id: 'hayes', name: 'Hayes Valley', rect: box(37.7795, -122.4305, 37.7725, -122.4175), grid: [11, 10], character: 'mixed', styles: ['victorian', 'storefront', 'modern_house', 'storefront'], tier: 4, floors: [2, 4], corridors: ['Hayes St'], industries: ['design', 'fashion', 'consumer'], palette: VIC },
  { id: 'nopa', name: 'Alamo Square', rect: box(37.7865, -122.4475, 37.7745, -122.4305), grid: [12, 10], character: 'residential', styles: ['victorian', 'victorian', 'edwardian', 'storefront'], tier: 4, floors: [2, 3], corridors: ['Divisadero St'], industries: ['consumer', 'health', 'design'], palette: VIC },
  { id: 'haight', name: 'Haight-Ashbury', rect: box(37.7745, -122.4545, 37.7655, -122.4365), grid: [11, 10], character: 'mixed', styles: ['victorian', 'victorian', 'storefront', 'edwardian'], tier: 3, floors: [2, 3], corridors: ['Haight St'], industries: ['music', 'retail', 'health', 'crypto'], palette: VIC },
  { id: 'lowerhaight', name: 'Lower Haight', rect: box(37.7745, -122.4365, 37.7695, -122.4255), grid: [11, 10], character: 'mixed', styles: ['victorian', 'edwardian', 'storefront'], tier: 3, floors: [2, 3], industries: ['ai', 'devtools', 'crypto'], palette: VIC },
  { id: 'castro', name: 'Castro', rect: box(37.7685, -122.4405, 37.7555, -122.4285), grid: [11, 10], character: 'mixed', styles: ['victorian', 'storefront', 'edwardian'], tier: 4, floors: [2, 3], corridors: ['Castro St', '18th St'], industries: ['health', 'media', 'design', 'nonprofit'], palette: VIC },
  { id: 'mission', name: 'Mission', rect: box(37.7695, -122.4285, 37.7475, -122.4055), grid: [11, 10], character: 'mixed', styles: ['victorian', 'edwardian', 'storefront', 'storefront', 'warehouse', 'apartment'], tier: 3, floors: [2, 4], corridors: ['Valencia St', 'Mission St', '24th St', '16th St'], industries: ['ai', 'food', 'art', 'nonprofit', 'consumer'], palette: VIC },
  { id: 'soma', name: 'SoMa', rect: box(37.7875, -122.4175, 37.7695, -122.3895), grid: [14, 11], character: 'soma', styles: ['warehouse', 'glass', 'warehouse', 'glass', 'apartment', 'storefront', 'garage'], tier: 4, floors: [2, 12],  industries: ['ai', 'saas', 'devtools', 'fintech', 'enterprise', 'media'], palette: [...BRICK, ...GLASS] },
  { id: 'southbeach', name: 'South Beach', rect: box(37.791, -122.3955, 37.7765, -122.3865), grid: [12, 11], character: 'soma', styles: ['glass', 'apartment', 'warehouse'], tier: 5, floors: [4, 16], industries: ['saas', 'fintech', 'sports'], palette: GLASS },
  { id: 'missionbay', name: 'Mission Bay', rect: box(37.7765, -122.3995, 37.7625, -122.3845), grid: [14, 12], character: 'campus', styles: ['glass', 'glass', 'apartment'], tier: 4, floors: [4, 10], industries: ['biotech', 'health', 'sports', 'ai'], palette: GLASS },
  { id: 'potrero', name: 'Potrero Hill', rect: box(37.7665, -122.4105, 37.7505, -122.3925), grid: [11, 10], character: 'residential', styles: ['victorian', 'modern_house', 'edwardian', 'storefront'], tier: 4, floors: [2, 3], corridors: ['18th St'], industries: ['design', 'hardware', 'climate'], palette: VIC },
  { id: 'dogpatch', name: 'Dogpatch', rect: box(37.7665, -122.3925, 37.7475, -122.3815), grid: [12, 10], character: 'industrial', styles: ['warehouse', 'industrial', 'warehouse', 'storefront'], tier: 3, floors: [1, 3], corridors: ['3rd St'], industries: ['hardware', 'robotics', 'manufacturing', 'climate', 'food'], palette: BRICK },
  { id: 'bayview', name: 'Bayview', rect: box(37.7475, -122.4055, 37.7105, -122.3555), grid: [12, 10], character: 'industrial', styles: ['industrial', 'sunset', 'warehouse', 'storefront', 'edwardian'], tier: 1, floors: [1, 3], corridors: ['3rd St'], industries: ['manufacturing', 'logistics', 'construction', 'shipping', 'food'], palette: PASTEL },
  { id: 'port', name: 'Port of San Francisco', rect: box(37.7475, -122.3925, 37.7355, -122.3705), grid: [16, 12], character: 'port', styles: ['industrial', 'warehouse'], tier: 1, floors: [1, 2], industries: ['shipping', 'logistics', 'fishing', 'manufacturing'], palette: BRICK },
  { id: 'bernal', name: 'Bernal Heights', rect: box(37.7475, -122.4255, 37.7335, -122.4055), grid: [11, 9], character: 'residential', styles: ['victorian', 'edwardian', 'sunset', 'storefront'], tier: 3, floors: [2, 3], corridors: ['Cortland Ave'], industries: ['education', 'health', 'climate'], palette: PASTEL },
  { id: 'noe', name: 'Noe Valley', rect: box(37.7555, -122.4405, 37.7425, -122.4255), grid: [11, 9], character: 'residential', styles: ['victorian', 'edwardian', 'modern_house', 'storefront'], tier: 5, floors: [2, 3], corridors: ['24th St'], industries: ['education', 'health', 'consumer'], palette: VIC },
  { id: 'glenpark', name: 'Glen Park', rect: box(37.7425, -122.4455, 37.7275, -122.4255), grid: [11, 9], character: 'residential', styles: ['edwardian', 'sunset', 'modern_house'], tier: 4, floors: [2, 3], industries: ['education', 'health'], palette: PASTEL },
  { id: 'twinpeaks', name: 'Twin Peaks', rect: box(37.7625, -122.4655, 37.7425, -122.4405), grid: [12, 10], character: 'residential', styles: ['modern_house', 'sunset', 'edwardian'], tier: 4, floors: [2, 3], industries: ['media', 'design'], palette: PASTEL },
  { id: 'westportal', name: 'West Portal', rect: box(37.7425, -122.4755, 37.7205, -122.4455), grid: [12, 9], character: 'residential', styles: ['sunset', 'marina', 'storefront'], tier: 4, floors: [2, 2], corridors: ['West Portal Ave', 'Ocean Ave'], industries: ['education', 'health', 'real estate'], palette: PASTEL },
  { id: 'excelsior', name: 'Excelsior', rect: box(37.7335, -122.4455, 37.705, -122.4055), grid: [11, 9], character: 'residential', styles: ['sunset', 'sunset', 'edwardian', 'storefront'], tier: 1, floors: [2, 2], corridors: ['Mission St'], industries: ['construction', 'food', 'logistics', 'health'], palette: PASTEL },
  { id: 'visitacion', name: 'Visitacion Valley', rect: box(37.7205, -122.4255, 37.705, -122.3935), grid: [11, 9], character: 'residential', styles: ['sunset', 'edwardian', 'storefront'], tier: 1, floors: [2, 2], industries: ['construction', 'logistics', 'manufacturing'], palette: PASTEL },
  { id: 'richmond', name: 'Richmond', rect: box(37.7875, -122.5105, 37.7745, -122.4475), grid: [9, 10], character: 'residential', styles: ['sunset', 'edwardian', 'sunset', 'storefront', 'marina'], tier: 3, floors: [2, 3], corridors: ['Clement St', 'Geary Blvd'], industries: ['food', 'health', 'education', 'real estate'], palette: PASTEL },
  { id: 'seacliff', name: 'Sea Cliff', rect: box(37.7905, -122.4905, 37.7845, -122.4775), grid: [12, 10], character: 'residential', styles: ['mansion', 'marina', 'modern_house'], tier: 5, floors: [2, 3], industries: ['venture', 'philanthropy', 'finance'], palette: PASTEL },
  { id: 'sunset', name: 'Sunset', rect: box(37.7655, -122.5105, 37.7335, -122.4605), grid: [9, 10], character: 'residential', styles: ['sunset', 'sunset', 'sunset', 'storefront'], tier: 2, floors: [2, 2], corridors: ['Irving St', 'Judah St', 'Noriega St', 'Taraval St'], industries: ['education', 'food', 'health', 'surfing'], palette: PASTEL },
  { id: 'parkside', name: 'Parkside', rect: box(37.7335, -122.5105, 37.705, -122.4755), grid: [10, 9], character: 'residential', styles: ['sunset', 'sunset', 'marina'], tier: 2, floors: [2, 2], corridors: ['Taraval St'], industries: ['education', 'health', 'logistics'], palette: PASTEL },
  { id: 'presidio', name: 'Presidio', rect: box(37.8105, -122.4835, 37.7875, -122.4465), grid: [16, 14], character: 'park', styles: ['stone', 'warehouse'], tier: 5, floors: [2, 3], industries: ['venture', 'media', 'nonprofit', 'gaming'], palette: ['#d8d0bc', '#c8b8a0', '#e8e0cc'] },
  { id: 'treasure', name: 'Treasure Island', rect: box(37.832, -122.376, 37.807, -122.358), grid: [14, 12], character: 'industrial', styles: ['industrial', 'warehouse', 'sunset'], tier: 1, floors: [1, 2], industries: ['events', 'art', 'manufacturing'], palette: PASTEL },
]

/** The neighbourhood at a tile: the first rect that holds it, else the nearest one (rects leave small gaps). */
export function districtIn(list: readonly District[], x: number, y: number): District | undefined {
  const inside = list.find((d) => x >= d.rect[0] && x < d.rect[2] && y >= d.rect[1] && y < d.rect[3])
  if (inside) return inside
  let best: District | undefined
  let bestD = 14
  for (const d of list) {
    const dx = Math.max(d.rect[0] - x, 0, x - d.rect[2])
    const dy = Math.max(d.rect[1] - y, 0, y - d.rect[3])
    const dist = Math.hypot(dx, dy)
    if (dist < bestD) {
      bestD = dist
      best = d
    }
  }
  return best
}

/** San Francisco's neighbourhood at a tile. */
export const districtAt = (x: number, y: number): District | undefined => districtIn(DISTRICTS, x, y)

/** Named roads, drawn as given. Grid streets come from the districts (city.ts). */
export const ROADS: RoadFeature[] = [
  { name: 'Market St', style: 'boulevard', w: 4, walk: 1.5, tracks: true, pts: P([37.7955, -122.3955], [37.7625, -122.4352]) },
  { name: 'The Embarcadero', style: 'boulevard', w: 4, walk: 1.5, tracks: true, pts: P([37.8075, -122.4118], [37.8075, -122.4055], [37.8045, -122.4018], [37.8005, -122.3992], [37.7968, -122.3962], [37.7925, -122.3925], [37.7885, -122.3898], [37.7835, -122.3895], [37.7775, -122.3905]) },
  { name: 'King St', style: 'arterial', w: 4, walk: 1, tracks: true, pts: P([37.7775, -122.3905], [37.7768, -122.3945], [37.7735, -122.3985]) },
  { name: 'Jefferson St', style: 'street', w: 2, walk: 1.5, pts: P([37.8078, -122.4232], [37.8078, -122.4118]) },
  { name: 'Bay St', style: 'arterial', w: 3, walk: 1, pts: P([37.8035, -122.4475], [37.8045, -122.4335], [37.8048, -122.4118]) },
  { name: 'Marina Blvd', style: 'arterial', w: 3, walk: 1, pts: P([37.8045, -122.4505], [37.8065, -122.4425], [37.8052, -122.4335]) },
  { name: 'Lombard St', style: 'arterial', w: 4, walk: 1, pts: P([37.7995, -122.4475], [37.8002, -122.4235]) },
  { name: 'Broadway', style: 'arterial', w: 3, walk: 1, pts: P([37.7955, -122.4475], [37.7985, -122.3995]) },
  { name: 'Columbus Ave', style: 'arterial', w: 3, walk: 1.5, pts: P([37.8045, -122.4165], [37.7965, -122.4045]) },
  { name: 'California St', style: 'arterial', w: 3, walk: 1, tracks: true, pts: P([37.7865, -122.5005], [37.7875, -122.4475], [37.7905, -122.4235], [37.7935, -122.3975]) },
  { name: 'Geary Blvd', style: 'boulevard', w: 4, walk: 1, pts: P([37.7805, -122.5085], [37.7815, -122.4475], [37.7855, -122.4235], [37.7872, -122.4045]) },
  { name: 'Fulton St', style: 'arterial', w: 3, walk: 1, pts: P([37.7748, -122.5105], [37.7748, -122.4535]) },
  { name: 'Fell St', style: 'arterial', w: 3, walk: 1, pts: P([37.7742, -122.4535], [37.7762, -122.4235]) },
  { name: 'Oak St', style: 'arterial', w: 3, walk: 1, pts: P([37.7712, -122.4535], [37.7735, -122.4235]) },
  { name: 'Haight St', style: 'street', w: 2, walk: 1.5, pts: P([37.7698, -122.4535], [37.7722, -122.4235]) },
  { name: 'Lincoln Way', style: 'arterial', w: 3, walk: 1, pts: P([37.7652, -122.5105], [37.7652, -122.4535]) },
  { name: 'Judah St', style: 'street', w: 2, walk: 1, tracks: true, pts: P([37.7615, -122.5095], [37.7615, -122.4605]) },
  { name: 'Noriega St', style: 'arterial', w: 3, walk: 1, pts: P([37.7538, -122.5085], [37.7538, -122.4705]) },
  { name: 'Taraval St', style: 'street', w: 2, walk: 1, tracks: true, pts: P([37.7428, -122.5075], [37.7428, -122.4705]) },
  { name: 'Sloat Blvd', style: 'arterial', w: 3, walk: 1, pts: P([37.7345, -122.5055], [37.7345, -122.4705]) },
  { name: 'Ocean Ave', style: 'arterial', w: 3, walk: 1, pts: P([37.7238, -122.4825], [37.7238, -122.4475], [37.7232, -122.4355]) },
  { name: 'Great Highway', style: 'arterial', w: 3, walk: 1, pts: P([37.7755, -122.5092], [37.7065, -122.5012]) },
  { name: '19th Ave', style: 'boulevard', w: 4, walk: 1, pts: P([37.7865, -122.4775], [37.7745, -122.4775], [37.7655, -122.4765], [37.7065, -122.4755]) },
  { name: 'Park Presidio', style: 'boulevard', w: 4, walk: 1, pts: P([37.8085, -122.4755], [37.8005, -122.4755], [37.7865, -122.4775]) },
  { name: 'Lincoln Blvd', style: 'street', w: 2, walk: 1, pts: P([37.7995, -122.4815], [37.8045, -122.4755], [37.8025, -122.4605], [37.7995, -122.4505]) },
  { name: 'Golden Gate Bridge', style: 'bridge', w: 4, walk: 1, pts: P([37.8085, -122.4755], [37.832, -122.4785]) },
  { name: 'Bay Bridge', style: 'highway', w: 5, walk: 0, pts: P([37.7882, -122.3905], [37.7968, -122.3805], [37.8085, -122.3665]) },
  { name: 'JFK Promenade', style: 'bikeway', w: 2, walk: 0, pts: P([37.7712, -122.5085], [37.7712, -122.4835], [37.7718, -122.4655], [37.7712, -122.4555]) },
  { name: 'Park Trail', style: 'path', w: 1, walk: 0, pts: P([37.7685, -122.5085], [37.7688, -122.4865], [37.7675, -122.4705], [37.7685, -122.4555]) },
  { name: 'Coastal Trail', style: 'path', w: 1, walk: 0, pts: P([37.7845, -122.5075], [37.7865, -122.4965], [37.7895, -122.4875], [37.7955, -122.4825], [37.8045, -122.4795]) },
  { name: 'Crissy Promenade', style: 'path', w: 1.5, walk: 0, pts: P([37.8055, -122.4745], [37.8045, -122.4505], [37.8062, -122.4425]) },
  { name: 'Twin Peaks Blvd', style: 'street', w: 2, walk: 0.5, pts: P([37.7615, -122.4455], [37.7575, -122.4465], [37.7545, -122.4495], [37.7515, -122.4475], [37.7495, -122.4445]) },
  { name: 'Van Ness Ave', style: 'boulevard', w: 4, walk: 1, pts: P([37.8045, -122.4245], [37.7735, -122.4195]) },
  { name: 'Divisadero St', style: 'arterial', w: 3, walk: 1, pts: P([37.8015, -122.4425], [37.7655, -122.4375]) },
  { name: 'Fillmore St', style: 'street', w: 2, walk: 1.5, pts: P([37.8005, -122.4355], [37.7695, -122.4305]) },
  { name: 'Powell St', style: 'street', w: 2, walk: 1.5, tracks: true, pts: P([37.8055, -122.4135], [37.7845, -122.4078]) },
  { name: 'Grant Ave', style: 'street', w: 2, walk: 1.5, pts: P([37.8035, -122.4075], [37.7875, -122.4045]) },
  { name: 'Mission St', style: 'arterial', w: 3, walk: 1.5, pts: P([37.7745, -122.419], [37.7695, -122.4195], [37.7495, -122.4182], [37.7335, -122.4255], [37.7105, -122.4435]) },
  { name: 'Valencia St', style: 'street', w: 3, walk: 1.5, pts: P([37.7705, -122.4222], [37.7475, -122.4205]) },
  { name: 'Castro St', style: 'street', w: 2, walk: 1.5, pts: P([37.7695, -122.4355], [37.7455, -122.4335]) },
  { name: '16th St', style: 'arterial', w: 3, walk: 1, pts: P([37.7655, -122.4325], [37.7665, -122.3875]) },
  { name: '18th St', style: 'street', w: 2, walk: 1.5, pts: P([37.7615, -122.4365], [37.7625, -122.3875]) },
  { name: '24th St', style: 'street', w: 2, walk: 1.5, pts: P([37.7518, -122.4365], [37.7528, -122.4055]) },
  { name: 'Cesar Chavez St', style: 'boulevard', w: 4, walk: 1, pts: P([37.7478, -122.4335], [37.7488, -122.3875]) },
  { name: 'Cortland Ave', style: 'street', w: 2, walk: 1, pts: P([37.7392, -122.4235], [37.7392, -122.4085]) },
  { name: '3rd St', style: 'arterial', w: 3, walk: 1, tracks: true, pts: P([37.7655, -122.3885], [37.7475, -122.3875], [37.7305, -122.3925], [37.7105, -122.3985]) },
  { name: 'Hwy 101', style: 'highway', w: 4, walk: 0, pts: P([37.7705, -122.4175], [37.7555, -122.4045], [37.7405, -122.4015], [37.7205, -122.3975], [37.705, -122.3985]) },
  { name: 'Caltrain', style: 'rail', w: 1.2, walk: 0, pts: P([37.7765, -122.3945], [37.7695, -122.3955], [37.7555, -122.3935], [37.7405, -122.3955], [37.7205, -122.3965], [37.705, -122.3995]) },
  { name: 'Treasure Island Rd', style: 'street', w: 2, walk: 1, pts: P([37.8085, -122.3665], [37.8135, -122.3715], [37.8295, -122.3715]) },
]

/** Street names by grid line, so a grid street can carry a plausible name in the HUD. */
export const AVENUE_NAMES = ['Arguello', 'Funston', 'Park Presidio', '15th Ave', '19th Ave', '25th Ave', '30th Ave', '34th Ave', '41st Ave', '46th Ave']

export const isWaterMat = (m: Mat) => m === MAT.water
