/**
 * The image being dragged from a side part (Meine Bilder, Fotos, a brand set's logo). While it hangs over a picture
 * frame the workbench shows it inside, before it is let go; the drag's own data cannot be read before the drop.
 */
import type { Element } from '../model'
import { coverCrop } from './CropEditor'
import { patchDeep } from './ops'
import { withContent } from '../render/mockup'

export type Dragged = { image: string; pixels: [number, number] }

/** Images that are not in "Meine Bilder" yet (a stock photo) are drawn from their preview's address. */
export const PICTURE_PREFIX = 'picture:'

let now: Dragged | null = null

export function draggedImage(): Dragged | null {
  return now
}

export function dragImage(image: Dragged | null): void {
  now = image
}

/** The elements as the surface shows them while ``dragged`` hangs over ``frame``: the image inside, cut to cover it. */
export function withDropped(elements: Element[], frame: string, dragged: Dragged, surface = 0): Element[] {
  return patchDeep(elements, frame, (element) => {
    if (element.type === 'mockup') return withContent(element, surface, { kind: 'image', image: dragged.image, pixels: dragged.pixels })
    const next: Element = { ...element, image: dragged.image, pixels: dragged.pixels, crop: coverCrop(element, dragged.pixels) }
    delete next.erase
    return next
  })
}
