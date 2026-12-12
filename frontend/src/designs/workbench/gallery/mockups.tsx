/**
 * The section "Mockups" of "Elemente": photos of devices, posters and more whose surface shows a picture or a page of
 * the design in perspective (``render/mockup.ts``). The scenes come from the server (``GET /api/mockups``) with the
 * fields of a new element; a tile shows the photo.
 */
import { imageUrl } from '../../render/assets'
import { GROUP_NAMES, mockupElement, scenes, type Scene } from '../../mockups/scenes'
import { registerSection, type GalleryGroup, type GalleryItem } from '../gallery'

let groups: GalleryGroup[] = Object.entries(GROUP_NAMES)
  .slice(0, 2)
  .map(([id, name]) => ({ id: `mockups-${id}`, name, items: null }))
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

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
  loading ??= scenes().then(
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
