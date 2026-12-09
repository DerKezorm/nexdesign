/** The crop of an image or a filled frame: the part of the picture it shows (0 to 1 of its width and height). */
import type { Element } from '../model'

export type Crop = { x: number; y: number; w: number; h: number }

const numberOr = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

export function cropOf(element: Element): Crop {
  const raw = element.crop as Partial<Crop> | undefined
  const crop = { x: numberOr(raw?.x, 0), y: numberOr(raw?.y, 0), w: numberOr(raw?.w, 1), h: numberOr(raw?.h, 1) }
  crop.w = Math.min(1, Math.max(0.001, crop.w))
  crop.h = Math.min(1, Math.max(0.001, crop.h))
  crop.x = Math.min(1 - crop.w, Math.max(0, crop.x))
  crop.y = Math.min(1 - crop.h, Math.max(0, crop.y))
  return crop
}
