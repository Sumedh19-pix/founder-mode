// The world's outdoor regions (San Francisco and the Peninsula), and lookups across them.
import { buildCity, type Building, type City, type Station } from './city'
import { DISTRICTS, type District } from './geo'
import { buildPeninsula, PENINSULA_DISTRICTS } from './peninsula'

export const REGION_IDS = ['sf', 'peninsula'] as const

export const regions = (): City[] => [buildCity(), buildPeninsula()]

/** The region an outdoor map id names. */
export function regionFor(mapId: string): City | undefined {
  if (mapId === 'sf') return buildCity()
  if (mapId === 'peninsula') return buildPeninsula()
  return undefined
}

export function buildingById(id: string): Building | undefined {
  return buildCity().byId.get(id) ?? buildPeninsula().byId.get(id)
}

/** Every station in the world, with the region it's in. */
export function allStations(): (Station & { region: string })[] {
  return regions().flatMap((r) => r.stations.map((s) => ({ ...s, region: r.id })))
}

export const districtById = (id: string | undefined): District | undefined => (id ? (DISTRICTS.find((d) => d.id === id) ?? PENINSULA_DISTRICTS.find((d) => d.id === id)) : undefined)

export const districtIdByName = (name: string): string | undefined => (DISTRICTS.find((d) => d.name === name) ?? PENINSULA_DISTRICTS.find((d) => d.name === name))?.id
