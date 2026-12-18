/**
 * The mockup scenes the server ships (``GET /api/mockups``): a photo with surfaces, its name, group and words, and the
 * fields of a new element. Asked for once; the page "Mockups" and the section "Mockups" of "Elemente" share them.
 */
import { api } from '../../api/client'
import { newId, type Element } from '../model'
import { mockupOf, withContent, type MockupContent } from '../render/mockup'

export type Named = { de: string; en: string }
export type Scene = { key: string; name: Named; group: string; words: string[]; element: Record<string, unknown> }
export type SceneList = { groups: string[]; scenes: Scene[] }

export const GROUP_NAMES: Record<string, Named> = {
  devices: { de: 'Geräte', en: 'Devices' },
  print: { de: 'Druck und Wand', en: 'Print and wall' },
  drinkware: { de: 'Tassen und Flaschen', en: 'Mugs and bottles' },
  fabric: { de: 'Stoff', en: 'Fabric' },
  packaging: { de: 'Verpackung', en: 'Packaging' },
}

let asked: Promise<SceneList> | null = null

/** The scenes; a failed answer is asked for again next time. */
export function scenes(): Promise<SceneList> {
  asked ??= api<SceneList>('/api/mockups').catch((error: unknown) => {
    asked = null
    throw error
  })
  return asked
}

export function named(name: Named, lang: string): string {
  return lang.startsWith('de') ? name.de || name.en : name.en || name.de
}

/** The photo's size in pixels, never zero. */
export function photoPixels(fields: Record<string, unknown>): [number, number] {
  const pixels = Array.isArray(fields.pixels) ? (fields.pixels as unknown[]) : []
  const side = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 1 ? value : 1)
  return [side(pixels[0]), side(pixels[1])]
}

/** A new mockup element of a scene, as large as fits in ``share`` of ``page``, keeping the photo's proportions. */
export function mockupElement(fields: Record<string, unknown>, page: { width: number; height: number }, share = 0.9): Element {
  const pixels = photoPixels(fields)
  const k = Math.min((page.width * share) / pixels[0], (page.height * share) / pixels[1])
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

/** Whether a scene answers a search: every word typed is found in its name, group or words. */
export function sceneFits(scene: Scene, query: string): boolean {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const group = GROUP_NAMES[scene.group]
  const text = [scene.name.de, scene.name.en, group?.de ?? '', group?.en ?? '', ...scene.words, 'mockup'].join(' ').toLocaleLowerCase()
  return words.every((word) => text.includes(word))
}

/** Every empty surface gets the content too, the one aimed at always: a scene with two cards is filled at once. */
export function filled(element: Element, at: number, content: MockupContent | null): Element {
  const mockup = mockupOf(element)
  if (!mockup) return element
  let next = withContent(element, at, content)
  if (content) mockup.surfaces.forEach((surface, index) => {
    if (index !== at && !surface.content) next = withContent(next, index, content)
  })
  return next
}
