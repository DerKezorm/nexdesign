/**
 * "Elemente" sections of the graphics: Grafiken (nexdesign's own, G1–G3), Menschen (Open Peeps, Humaaans), Emoji
 * (Fluent Emoji) and the filled and duotone icons (Phosphor). Each tile's ``make`` gives the element; the sets'
 * paths load the first time one of their tiles is shown or picked.
 */
import i18next from 'i18next'

import type { GalleryGroup, GalleryItem, GallerySection } from '../workbench/gallery'
import { OWN_ALL, ownPicture } from './catalogue'
import { ownElement, pathElement } from './element'
import { GradientPicture, PathsPicture, SetPicture } from './Picture'
import { loadIndexes, onSets, setGraphic, setIndex, SETS, type SetDef } from './sets'
import type { Named, OwnItem } from './types'

/** A section with its place in "Elemente" (forms 10, frames 20, graphics 30, icons 40 …). */
export type GraphicSection = GallerySection & { order: number }

const OWN_SET = 'own'

/** The element's name in the language of the interface (the layers show it). */
const named = (name: Named) => ((i18next.language ?? 'de').startsWith('de') ? name.de : name.en)

function ownTile(item: OwnItem): GalleryItem {
  const name = item.name
  return {
    id: `graphic/own/${item.id}`,
    name,
    words: item.words,
    picture: () => {
      if (item.gradient) return <GradientPicture {...item.gradient(item.colors)} />
      const data = ownPicture(item)
      return data ? <PathsPicture data={data} /> : null
    },
    // Each tile starts with seed 1, so it puts on the page what it shows; "Neu würfeln" goes on from there.
    make: (page) => ownElement(item, OWN_SET, named(name), page, 1, item.colors),
  }
}

function setTiles(set: SetDef): GalleryItem[] | null {
  const entries = setIndex(set.id)
  if (!entries) return null
  return entries.map((entry, at) => ({
    id: `graphic/${set.id}/${entry.id}`,
    name: entry.name,
    words: entry.words,
    picture: () => <SetPicture set={set} at={at} />,
    // The paths of the set load with the tile's picture; a click before that waits for them.
    make: async (page) => {
      const found = await setGraphic(set.id, entry.id)
      if (!found) throw new Error(`graphic ${set.id}/${entry.id} is missing`)
      return pathElement(found.data, { set: set.id, id: entry.id }, named(entry.name), page, { part: set.part })
    },
  }))
}

const setGroup = (set: SetDef): GalleryGroup => ({ id: set.id, name: set.name, items: setTiles(set), credit: set.credit })

const sets = (ids: string[]) => SETS.filter((set) => ids.some((id) => set.id === id || set.id.startsWith(id + '-')))

/** Groups whose graphics are long and flat: their tiles take two places. */
const WIDE_GROUPS = new Set(['waves', 'dividers', 'underlines', 'brushes', 'labels'])

const OWN_TILES: GalleryGroup[] = OWN_ALL.map((group) => ({ id: `own-${group.id}`, name: group.name, items: group.items.map(ownTile), ...(WIDE_GROUPS.has(group.id) ? { wide: true } : {}) }))

export const GRAPHIC_SECTIONS: GraphicSection[] = [
  {
    id: 'graphics',
    name: { de: 'Grafiken', en: 'Graphics' },
    groups: () => OWN_TILES,
    featured: ['graphic/own/blob-1', 'graphic/own/waves-3-1', 'graphic/own/tape-stripes', 'graphic/own/fade-up-1', 'graphic/own/seal-burst', 'graphic/own/confetti', 'graphic/own/brush', 'graphic/own/arrow-curve'],
    order: 30,
  },
  {
    id: 'people',
    name: { de: 'Menschen', en: 'People' },
    groups: () => sets(['open-peeps', 'humaaans']).map(setGroup),
    load: loadIndexes,
    onChange: onSets,
    featured: ['graphic/humaaans/standing-1', 'graphic/open-peeps/peep-standing-3', 'graphic/humaaans/sitting-2', 'graphic/open-peeps/peep-4'],
    order: 32,
  },
  {
    id: 'emoji',
    name: { de: 'Emoji', en: 'Emoji' },
    groups: () => sets(['emoji']).map(setGroup),
    load: loadIndexes,
    onChange: onSets,
    featured: ['graphic/emoji-smileys/grinning-face-with-big-eyes', 'graphic/emoji-smileys/red-heart', 'graphic/emoji-activities/party-popper', 'graphic/emoji-people/thumbs-up'],
    order: 34,
  },
  {
    id: 'icon-styles',
    name: { de: 'Icons gefüllt und Duoton', en: 'Filled and duotone icons' },
    groups: () => sets(['phosphor']).map(setGroup),
    load: loadIndexes,
    onChange: onSets,
    featured: ['graphic/phosphor-fill/heart', 'graphic/phosphor-duotone/star', 'graphic/phosphor-fill/map-pin', 'graphic/phosphor-duotone/coffee'],
    order: 42,
  },
]
