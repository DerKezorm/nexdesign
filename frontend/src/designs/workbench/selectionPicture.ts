/**
 * "Auswahl herunterladen": the chosen elements alone as a PNG, cut to their bounds, see-through around them, drawn by
 * the same functions as the downloads (full images, fonts waited for).
 */
import { deliver } from '../download/choice'
import { canvas, prepare } from '../download/render'
import { boundsOf, unionOf, type Element } from '../model'
import { drawElement } from '../render/draw'
import { mockupOf } from '../render/mockup'

/** Browsers refuse larger pictures; the scale goes down to stay below. */
const MOST_PIXELS = 40_000_000

export function selectionScale(width: number, height: number, wanted = 2): number {
  const area = Math.max(1, width * height)
  return Math.max(0.1, Math.min(wanted, Math.sqrt(MOST_PIXELS / area)))
}

export async function selectionPicture(elements: Element[]): Promise<Blob | null> {
  const shown = elements.filter((element) => !element.hidden)
  if (!shown.length) return null
  const images = await prepare([{ id: 'selection', name: '', background: '#ffffff', elements: shown }])
  const box = unionOf(shown.map(boundsOf))
  // A mockup alone comes in the size of its photo, the sharpest it can be.
  const photo = shown.length === 1 ? mockupOf(shown[0]) : null
  const scale = selectionScale(box.width, box.height, photo ? Math.max(1, photo.pixels[0] / Math.max(1, shown[0].width)) : 2)
  const out = canvas(box.width * scale, box.height * scale)
  const ctx = out.getContext('2d')
  if (!ctx) return null
  ctx.scale(scale, scale)
  ctx.translate(-box.x, -box.y)
  for (const element of shown) drawElement(ctx, element, { quality: 'full', editing: false, images })
  return new Promise((resolve) => out.toBlob(resolve, 'image/png'))
}

/** What a selection download tells the person: being made, nothing to show, failed, done. */
export type SelectionState = 'making' | 'hidden' | 'failed' | 'done'

/** "Auswahl herunterladen" with the feedback of the normal download: it says while the picture is made and when it
 * fails, and runs one at a time (a second click meanwhile does nothing). */
export function selectionDownloader(
  say: (state: SelectionState) => void,
  make: (elements: Element[]) => Promise<Blob | null> = selectionPicture,
  give: (blob: Blob, name: string, share: boolean) => Promise<void> = deliver,
): (elements: Element[], name: string) => Promise<void> {
  let running = false
  return async (elements, name) => {
    if (running) return
    if (!elements.some((element) => !element.hidden)) return say('hidden')
    running = true
    say('making')
    try {
      const blob = await make(elements)
      if (!blob) throw new Error('The selection could not be drawn')
      await give(blob, name, false)
      say('done')
    } catch {
      say('failed')
    } finally {
      running = false
    }
  }
}
