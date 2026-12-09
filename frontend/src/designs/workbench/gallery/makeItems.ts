/**
 * What the tiles of "Formen" and "Rahmen" put on the page. Sizes follow the page like every new element (``make.ts``);
 * the workbench places the result in the middle or where it was dropped.
 */
import { newId, type Element } from '../../model'
import type { FrameSpec } from '../../render/frames'
import { INK, SHAPE_FILL } from '../make'
import type { Cell, FrameSet, GalleryFrame } from './frameData'
import type { FormSpec } from './formData'

type Size = { width: number; height: number }

function side(page: Size, part: number): number {
  return Math.max(16, Math.min(page.width, page.height) * part)
}

/** A box of the given proportions whose longer side is ``long``. */
function box(ratio: number, long: number): { width: number; height: number } {
  return ratio >= 1 ? { width: long, height: long / ratio } : { width: long * ratio, height: long }
}

/** A shape of "Formen" drawn here: its outline, its room for text and, for some, rounded corners from the start. */
export function formElement(spec: FormSpec, page: Size): Element {
  const outline = spec.outline
  if (!outline) throw new Error(`no outline: ${spec.id}`)
  const size = box(outline.view[0] / outline.view[1], side(page, spec.ink ? 0.42 : 0.3))
  const element: Element = {
    id: newId('e'),
    type: 'shape',
    name: '',
    shape: 'path',
    path: outline.d,
    view: [...outline.view],
    x: 0,
    y: 0,
    ...size,
    rotation: 0,
    opacity: 1,
    fill: spec.ink ? INK : SHAPE_FILL,
    radius: spec.radius ? Math.round(spec.radius * Math.min(size.width, size.height)) : 0,
  }
  if (outline.room) element.room = [...outline.room]
  return element
}

/** A single frame of the gallery in its own proportions (letters wait for their font in the workbench). */
export function frameElement(spec: FrameSpec & { radius?: number }, page: Size): Element {
  const size = box(spec.ratio, side(page, 0.36))
  const element: Element = { id: newId('e'), type: 'frame', name: '', ...structuredClone(spec.fields), x: 0, y: 0, ...size, rotation: 0, opacity: 1 }
  if (spec.radius) element.radius = Math.round(spec.radius * Math.min(size.width, size.height))
  return element
}

function cellFrame(cell: Cell, k: number): Element {
  const frame: Element = { id: newId('e'), type: 'frame', name: '', shape: cell.shape ?? 'rect', x: cell.x * k, y: cell.y * k, width: cell.w * k, height: cell.h * k, rotation: cell.turn ?? 0, opacity: 1 }
  if (cell.shape === 'path' && cell.d && cell.view) {
    frame.path = cell.d
    frame.view = [...cell.view]
  }
  if (cell.round) frame.radius = cell.round * Math.min(frame.width, frame.height)
  return frame
}

/**
 * A frame with several images as a group: one shape with the parts around (in their colours), a frame for every cell
 * on top, and the parts that lie over the images last. Each cell takes its own image.
 */
export function frameSetElement(frameSet: FrameSet, page: Size): Element {
  const [vw, vh] = frameSet.view
  const size = box(vw / vh, side(page, 0.5))
  const k = size.width / vw
  const children: Element[] = []
  const partsShape = (list: FrameSet['before']): Element => ({
    id: newId('e'),
    type: 'shape',
    name: '',
    shape: 'path',
    path: list[0].d,
    view: [vw, vh],
    paths: list.map((one) => ({ d: one.d, fill: one.fill })),
    fill: list[0].fill,
    x: 0,
    y: 0,
    ...size,
    rotation: 0,
    opacity: 1,
    keepRatio: true,
  })
  if (frameSet.before.length) children.push(partsShape(frameSet.before))
  for (const cell of frameSet.cells) children.push(cellFrame(cell, k))
  if (frameSet.after.length) children.push(partsShape(frameSet.after))
  return { id: newId('e'), type: 'group', name: '', x: 0, y: 0, ...size, rotation: 0, opacity: 1, children }
}

/** What a tile of "Rahmen" puts on the page, or null for letters (the workbench measures their font first). */
export function galleryFrameElement(frame: GalleryFrame, page: Size): Element | null {
  if (frame.set) return frameSetElement(frame.set, page)
  if (frame.spec && frame.spec.fields.shape !== 'letters') return frameElement(frame.spec, page)
  return null
}
