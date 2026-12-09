/** The view of the surface: where the page stands and how large. */

export type View = { scale: number; x: number; y: number }
export const MIN_SCALE = 0.05
export const MAX_SCALE = 8
export const ACCENT = '#84cc16'

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

/** The view that shows the whole page in a box of this size with some room around it. */
export function fitView(box: { width: number; height: number }, page: { width: number; height: number }): View {
  const room = 48
  const scale = clampScale(Math.min((box.width - room * 2) / page.width, (box.height - room * 2) / page.height))
  return { scale, x: (box.width - page.width * scale) / 2, y: (box.height - page.height * scale) / 2 }
}

/** The view zoomed by `factor` so that the point `at` (in the box) stays where it is. */
export function zoomedAt(view: View, factor: number, at: { x: number; y: number }): View {
  const scale = clampScale(view.scale * factor)
  const ratio = scale / view.scale
  return { scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio }
}
