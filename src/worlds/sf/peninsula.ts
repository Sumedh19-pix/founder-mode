// The Peninsula, forty minutes down Caltrain: downtown Palo Alto along University Ave, the
// Stanfurd campus and its tower, Sand Hill Road winding into the oak hills past the venture
// firms and the Rosebud hotel bar, Menlo Park's Facespace campus and Mountain View's Gargle.
// Drawn in tile coordinates (it is a stylised map, not to scale with the city).

import { MAT } from '../../engine/ground'
import { buildRegion, type City, type FixedPlace, type RegionSpec } from './city'
import type { Area, District } from './geo'

const W = 150
const H = 110
const rect = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1]

const DOWNTOWN = ['#e8d2b6', '#f0e2c8', '#c9dbe8', '#e6dfb8', '#d8c8e6']
const SANDSTONE = ['#d8c09a', '#e0cba6', '#cdb58c']

export const PENINSULA_DISTRICTS: District[] = [
  { id: 'paloalto', name: 'Downtown Palo Alto', rect: [86, 38, 128, 70], grid: [10, 9], character: 'mixed', styles: ['storefront', 'storefront', 'modern_house', 'glass'], tier: 5, floors: [1, 3], corridors: ['University Ave'], industries: ['ai', 'venture', 'saas', 'consumer', 'fintech'], palette: DOWNTOWN },
  { id: 'professorville', name: 'Professorville', rect: [86, 70, 124, 80], grid: [10, 9], character: 'residential', styles: ['modern_house', 'victorian', 'marina'], tier: 5, floors: [2, 2], industries: ['education', 'health', 'venture'], palette: DOWNTOWN },
  { id: 'menlopark', name: 'Menlo Park', rect: [70, 0, 124, 38], grid: [10, 9], character: 'residential', styles: ['modern_house', 'marina', 'mansion'], tier: 5, floors: [1, 2], corridors: ['Santa Cruz Ave'], industries: ['venture', 'social', 'philanthropy'], palette: DOWNTOWN },
  { id: 'mountainview', name: 'Mountain View', rect: [86, 80, 124, 110], grid: [10, 9], character: 'campus', styles: ['glass', 'glass', 'modern_house'], tier: 4, floors: [2, 5], corridors: ['Castro St MV'], industries: ['ai', 'data', 'infra', 'hardware'], palette: ['#7a9ab8', '#8aa8c0', '#e8d2b6'] },
  { id: 'sandhill', name: 'Sand Hill Road', rect: [0, 0, 70, 50], grid: [16, 14], character: 'park', styles: ['vc_office', 'vc_office', 'modern_house'], tier: 5, floors: [1, 2], industries: ['venture', 'finance', 'philanthropy'], palette: SANDSTONE },
  { id: 'stanfurd', name: 'Stanfurd', rect: [0, 50, 86, 110], grid: [16, 14], character: 'campus', styles: ['marina', 'stone'], tier: 4, floors: [2, 3], industries: ['ai', 'education', 'biotech', 'robotics'], palette: SANDSTONE },
  { id: 'baylands', name: 'Baylands', rect: [124, 0, 150, 110], grid: [16, 14], character: 'park', styles: ['industrial'], tier: 3, floors: [1, 1], industries: ['climate', 'education'], palette: SANDSTONE },
]

const AREAS: Area[] = [
  { name: 'Sand Hill oaks', mat: MAT.dry, noStreets: true, pts: rect(0, 0, 68, 48), trees: { kinds: ['tree_street', 'tree_pine', 'tree_cypress'], density: 0.05 } },
  { name: 'Stanfurd campus', mat: MAT.lawn, noStreets: true, pts: rect(10, 50, 84, 106), trees: { kinds: ['tree_eucalyptus', 'tree_palm', 'tree_street'], density: 0.04 } },
  { name: 'The Oval', mat: MAT.grass, noStreets: true, pts: rect(56, 60, 66, 66) },
  { name: 'Main Quad', mat: MAT.plaza, noStreets: true, pts: rect(38, 80, 60, 90) },
  { name: 'Baylands marsh', mat: MAT.marsh, noStreets: true, pts: [126, 0, 136, 0, 142, 110, 128, 110], trees: { kinds: ['tall_grass'], density: 0.02 } },
  { name: 'Shoreline Park', mat: MAT.lawn, noStreets: true, pts: rect(112, 100, 128, 110), trees: { kinds: ['tree_pine'], density: 0.04 } },
  { name: 'Gargle campus', mat: MAT.lawn, noStreets: true, pts: rect(104, 82, 124, 98), trees: { kinds: ['tree_street', 'tree_blossom'], density: 0.03 } },
]

const ROADS: RegionSpec['roads'] = [
  { name: 'El Camino Real', style: 'boulevard', w: 4, walk: 1, pts: [70, 0, 74, 55, 82, 110] },
  { name: 'Caltrain', style: 'rail', w: 1.2, walk: 0, pts: [82, 0, 88, 55, 106, 110] },
  { name: 'University Ave', style: 'arterial', w: 3, walk: 1.5, pts: [72, 52, 128, 52] },
  { name: 'Palm Drive', style: 'boulevard', w: 3, walk: 0.5, pts: [72, 54, 56, 72, 50, 78] },
  { name: 'Sand Hill Rd', style: 'arterial', w: 3, walk: 1, pts: [72, 44, 56, 40, 40, 34, 24, 30, 4, 22] },
  { name: 'Campus Dr', style: 'street', w: 2, walk: 0.5, pts: [30, 60, 66, 60, 66, 96, 30, 96, 30, 60] },
  { name: 'Middlefield Rd', style: 'arterial', w: 3, walk: 1, pts: [110, 0, 112, 110] },
  { name: 'Embarcadero Rd', style: 'arterial', w: 3, walk: 1, pts: [74, 76, 128, 76] },
  { name: 'Willow Rd', style: 'arterial', w: 3, walk: 1, pts: [70, 14, 128, 16] },
  { name: 'Santa Cruz Ave', style: 'street', w: 2, walk: 1.5, pts: [70, 28, 108, 28] },
  { name: 'Castro St MV', style: 'street', w: 2, walk: 1.5, pts: [96, 80, 96, 110] },
  { name: 'Shoreline Blvd', style: 'arterial', w: 3, walk: 1, pts: [124, 70, 126, 110] },
  { name: 'Baylands Trail', style: 'path', w: 1, walk: 0, pts: [130, 4, 134, 60, 138, 106] },
]

const VC: [string, number, number][] = [
  ['Redwood Capital', 60, 37],
  ['a17z', 48, 34],
  ['Kleiner Perks', 36, 29],
  ['Bench Press Capital', 26, 26],
  ['Greylatch', 14, 21],
  ['Accelerando', 54, 46],
  ['Warpspeed Ventures', 40, 42],
  ['General Catalyzt', 30, 37],
]

const FIXED: FixedPlace[] = [
  { id: 'caltrain_pa', kind: 'station', name: 'Palo Alto Caltrain', landmark: 'caltrain_station', at: [95, 46], interior: 'caltrain_station', people: [['officer', 1], ['customer', 4], ['student', 2]], tags: ['caltrain'] },
  { id: 'caltrain_mv', kind: 'station', name: 'Mountain View Caltrain', landmark: 'caltrain_station', at: [104, 78], interior: 'caltrain_station', people: [['officer', 1], ['customer', 3], ['engineer', 2]], tags: ['caltrain'] },
  { id: 'stanfurd_tower', kind: 'viewpoint', name: 'Stanfurd Tower', landmark: 'stanfurd_tower', at: [52, 76], interior: 'viewpoint', people: [['student', 3]] },
  { id: 'stanfurd_quad', kind: 'university', name: 'Stanfurd Main Quad', at: [48, 86], foot: [10, 4], style: 'marina', floors: 2, interior: 'library', people: [['student', 6], ['professor', 2], ['founder', 1]] },
  { id: 'stanfurd_cs', kind: 'university', name: 'Stanfurd Computer Science', at: [62, 92], foot: [7, 4], style: 'stone', floors: 3, interior: 'coworking', people: [['student', 6], ['professor', 2], ['engineer', 2], ['founder', 2]] },
  { id: 'stanfurd_gsb', kind: 'university', name: 'Stanfurd GSB', at: [36, 66], foot: [8, 4], style: 'glass', floors: 3, interior: 'accelerator', people: [['student', 6], ['professor', 1], ['vc', 2], ['executive', 2]] },
  { id: 'rosebud', kind: 'hotel', name: 'The Rosebud', at: [64, 47], foot: [7, 4], style: 'modern_house', floors: 2, interior: 'hotel_lobby', people: [['receptionist', 1], ['vc', 4], ['executive', 2], ['founder', 2]], sells: ['cocktail', 'dinner', 'tasting_menu', 'hotel_night'], tags: ['investor_dinner'] },
  ...VC.map(([name, x, y]): FixedPlace => ({ id: `sh_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`, kind: 'vc_firm', name, at: [x, y], foot: [6, 4], style: 'vc_office', floors: 2, interior: 'vc_office', people: [['receptionist', 1], ['vc', 4], ['associate', 2]], tags: ['investors'] })),
  { id: 'hq_gargle', kind: 'office', name: 'Gargle HQ', at: [114, 88], foot: [8, 5], style: 'glass', floors: 6, company: 'Gargle', industry: 'ai' },
  { id: 'hq_facespace', kind: 'office', name: 'Facespace HQ', at: [118, 8], foot: [8, 5], style: 'glass', floors: 4, company: 'Facespace', industry: 'social' },
  { id: 'cuppa', kind: 'cafe', name: 'Cuppa Café', at: [100, 48], foot: [4, 3], style: 'storefront', interior: 'cafe', people: [['barista', 1], ['founder', 3], ['vc', 2], ['student', 2]], sells: ['latte', 'drip', 'matcha', 'croissant', 'avocado_toast'], tags: ['work_spot', 'network'] },
]

export const PENINSULA_SPEC: RegionSpec = {
  id: 'peninsula',
  name: 'The Peninsula',
  prefix: 'p',
  w: W,
  h: H,
  land: [[0, 0, 136, 0, 140, 30, 144, 60, 146, 110, 0, 110]],
  areas: AREAS,
  roads: ROADS,
  districts: PENINSULA_DISTRICTS,
  fixed: FIXED,
  stops: [
    { id: 'paloalto', name: 'Palo Alto', line: 'caltrain', at: [95, 46], building: 'caltrain_pa' },
    { id: 'mountainview', name: 'Mountain View', line: 'caltrain', at: [104, 78], building: 'caltrain_mv' },
  ],
  grid: { gx: 10, gy: 9, ox: 3, oy: 2 },
  seed: 'the-peninsula',
  swimReach: 3,
  spawnStation: 'paloalto',
  palms: ['Palm Drive', 'University Ave'],
  kindBoost(d, kind) {
    if (d?.id === 'paloalto' && (kind === 'vc_firm' || kind === 'coworking')) return 4
    if (d?.id === 'mountainview' && kind === 'office') return 8
    return 0
  },
  spots(near) {
    near('fountain', 49, 81, 2, 2)
    near('statue', 44, 82)
    near('statue', 56, 82, 1, 1, 1)
    near('tent_event', 58, 61, 3, 3, 1)
    near('telescope', 20, 14)
    near('telescope', 8, 30)
    for (let i = 0; i < 3; i++) near('bike_dock', 106 + i * 5, 99, 3, 1)
    near('food_truck', 116, 98, 3, 2, 1)
  },
}

export function buildPeninsula(): City {
  return buildRegion(PENINSULA_SPEC)
}
