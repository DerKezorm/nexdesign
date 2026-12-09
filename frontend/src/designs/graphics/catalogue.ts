/**
 * Every graphic nexdesign draws itself, by group and by id (G1–G3), and how many there are.
 */
import { DECO_GROUPS } from './deco'
import { OWN_GROUPS } from './own'
import type { GraphicData, OwnGroup, OwnItem } from './types'

export const OWN_ALL: OwnGroup[] = [...OWN_GROUPS, ...DECO_GROUPS]

export const OWN_ITEMS = new Map<string, OwnItem>(OWN_ALL.flatMap((group) => group.items.map((item) => [item.id, item] as const)))

export const OWN_COUNT = OWN_ITEMS.size

const made = new Map<string, GraphicData>()

/** The paths of an own graphic with its first seed and its own colours (the tile's picture), made once. */
export function ownPicture(item: OwnItem): GraphicData | null {
  if (!item.make) return null
  let data = made.get(item.id)
  if (!data) {
    data = item.make(1, item.colors)
    made.set(item.id, data)
  }
  return data
}
