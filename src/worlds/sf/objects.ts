// Every object kind the San Francisco world places, by id.
import type { ObjectKind } from '../../engine/types'
import { FURNITURE } from './art/furniture'
import { PROPS } from './art/props'
import { SPECIAL } from './art/special'

const KINDS = new Map<string, ObjectKind>()
for (const k of [...PROPS, ...FURNITURE, ...SPECIAL]) {
  if (KINDS.has(k.id)) throw new Error(`object kind ${k.id} defined twice`)
  KINDS.set(k.id, k)
}

export const objectKind = (id: string): ObjectKind | undefined => KINDS.get(id)
export const allObjectKinds = (): ObjectKind[] => [...KINDS.values()]
/** Furniture a player can buy, by shop category. */
export const buyable = (): ObjectKind[] => allObjectKinds().filter((k) => k.price !== undefined)
