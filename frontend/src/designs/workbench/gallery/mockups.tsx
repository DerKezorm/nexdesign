/**
 * The section "Mockups" of "Elemente": photos of devices, posters and more whose surface shows a picture or a page of
 * the design in perspective (``render/mockup.ts``). The scenes come from the server (``GET /api/mockups``) with the
 * fields of a new element; a tile shows the photo.
 */
import { api } from '../../../api/client'
import { newId, type Element } from '../../model'
import { imageUrl } from '../../render/assets'
import { registerSection, type GalleryGroup, type GalleryItem, type Named, type Size } from '../gallery'

type Scene = { key: string; name: Named; group: string; words: string[]; element: Record<string, unknown> }

const GROUP_NAMES: Record<string, Named> = {
  devices: { de: 'Geräte', en: 'Devices' },
  print: { de: 'Druck und Wand', en: 'Print and wall' },
  drinkware: { de: 'Tassen und Flaschen', en: 'Mugs and bottles' },
  fabric: { de: 'Stoff', en: 'Fabric' },
}

let groups: GalleryGroup[] = Object.entries(GROUP_NAMES)
  .slice(0, 2)
  .map(([id, name]) => ({ id: `mockups-${id}`, name, items: null }))
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

/** A new mockup element of a scene, as large as fits in 90 % of the page, keeping the photo's proportions. */
export function mockupElement(fields: Record<string, unknown>, page: Size): Element {
  const pixels = Array.isArray(fields.pixels) ? (fields.pixels as number[]) : [1, 1]
  const k = Math.min((page.width * 0.9) / pixels[0], (page.height * 0.9) / pixels[1])
  return {
    ...structuredClone(fields),
    id: newId('e'),
    type: 'mockup',
    name: '',
    x: 0,
    y: 0,
    width: pixels[0] * k,
    height: pixels[1] * k,
    rotation: 0,
    opacity: 1,
    keepRatio: true,
  }
}

function item(scene: Scene): GalleryItem {
  const photo = typeof scene.element.photo === 'string' ? scene.element.photo : ''
  return {
    id: `mockup/${scene.key}`,
    name: scene.name,
    words: [...scene.words, 'mockup'],
    picture: () => <img src={imageUrl(photo, 'thumb')} alt="" draggable={false} className="h-full w-full rounded object-cover" />,
    make: (page) => mockupElement(scene.element, page),
  }
}

async function load(): Promise<void> {
  loading ??= api<{ groups: string[]; scenes: Scene[] }>('/api/mockups').then(
    (answer) => {
      groups = answer.groups
        .map((id) => ({ id: `mockups-${id}`, name: GROUP_NAMES[id] ?? { de: id, en: id }, items: answer.scenes.filter((scene) => scene.group === id).map(item) }))
        .filter((group) => group.items.length > 0)
      for (const listener of listeners) listener()
    },
    () => {
      loading = null
    },
  )
  return loading
}

registerSection(
  {
    id: 'mockups',
    name: { de: 'Mockups', en: 'Mockups' },
    groups: () => groups,
    load,
    onChange: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  },
  25,
)
