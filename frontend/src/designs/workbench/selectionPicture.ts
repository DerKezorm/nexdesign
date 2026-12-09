/**
 * "Auswahl herunterladen": the chosen elements alone as a PNG, cut to their bounds, see-through around them, drawn by
 * the same functions as the downloads (full images, fonts waited for).
 */
import { canvas, prepare } from '../download/render'
import { boundsOf, unionOf, type Element } from '../model'
import { drawElement } from '../render/draw'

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
  const scale = selectionScale(box.width, box.height)
  const out = canvas(box.width * scale, box.height * scale)
  const ctx = out.getContext('2d')
  if (!ctx) return null
  ctx.scale(scale, scale)
  ctx.translate(-box.x, -box.y)
  for (const element of shown) drawElement(ctx, element, { quality: 'full', editing: false, images })
  return new Promise((resolve) => out.toBlob(resolve, 'image/png'))
}
