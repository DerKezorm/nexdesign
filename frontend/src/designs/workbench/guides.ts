/**
 * "Hilfslinien": lines pulled from the rulers onto the page, kept per page in ``guides`` (page
 * coordinates; ``x`` holds the vertical ones, ``y`` the horizontal ones). Elements snap to them while the rulers show;
 * they are never drawn into an export or a presentation. Pulled back onto their ruler, or beside the page, they go.
 */
import type { Page } from '../model'

export type Guides = { x: number[]; y: number[] }
export type GuideAxis = keyof Guides

/** The most guides a page keeps per direction. */
export const MOST_GUIDES = 40
/** The rulers' thickness in screen pixels. */
export const RULER = 20

const clean = (raw: unknown): number[] => (Array.isArray(raw) ? raw.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, MOST_GUIDES) : [])

export function guidesOf(page: Pick<Page, 'guides'> | Record<string, unknown>): Guides {
  const raw = (page as { guides?: unknown }).guides as Partial<Record<GuideAxis, unknown>> | undefined
  return { x: clean(raw?.x), y: clean(raw?.y) }
}

export function hasGuides(page: Pick<Page, 'guides'> | Record<string, unknown>): boolean {
  const found = guidesOf(page)
  return found.x.length + found.y.length > 0
}

/** The guides after one is put down (``index`` null: a new one), moved, or taken away (``at`` null). */
export function withGuide(guides: Guides, axis: GuideAxis, index: number | null, at: number | null): Guides {
  const list = [...guides[axis]]
  if (index === null) {
    if (at === null || list.length >= MOST_GUIDES) return guides
    list.push(at)
  } else if (at === null) list.splice(index, 1)
  else list[index] = at
  return { ...guides, [axis]: list }
}

/**
 * Where a guide being pulled lies on the page: ``point`` is the pointer in the surface's box, ``view`` its scroll and
 * zoom. ``away`` when it is over its own ruler or beside the page: let go there, it goes.
 */
export function guideAt(axis: GuideAxis, point: { x: number; y: number }, view: { x: number; y: number; scale: number }, size: { width: number; height: number }): { at: number; away: boolean } {
  const screen = axis === 'x' ? point.x : point.y
  const at = Math.round(((screen - (axis === 'x' ? view.x : view.y)) / view.scale) * 10) / 10
  const length = axis === 'x' ? size.width : size.height
  return { at, away: screen < RULER || at < 0 || at > length }
}
