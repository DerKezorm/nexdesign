/**
 * Graphics on a page: the element a graphic becomes, its colours one by one (G4: "je Farbe ein Farbfeld"), and a
 * generated graphic made anew ("Neu würfeln"). A graphic is a shape with ``shape: 'path'`` (``render/draw.ts``) or,
 * for a gradient into transparency, a rectangle with a gradient; ``graphic`` says where it came from.
 */
import { newId, type Element } from '../model'
import { isGradient, type Gradient } from '../render/paint'
import { OWN_ITEMS } from './catalogue'
import type { GraphicData, GraphicRef, OwnItem } from './types'

type Size = { width: number; height: number }

/** The colour without its alpha, lower case: two paths with the same colour at another strength share a field. */
export function baseColor(color: string): string {
  const c = color.toLowerCase()
  if (/^#[0-9a-f]{3}$/.test(c) || /^#[0-9a-f]{4}$/.test(c)) return '#' + c.slice(1, 4).replace(/./g, (x) => x + x)
  return c.slice(0, 7)
}

function alphaOf(color: string): string {
  const c = color.toLowerCase()
  if (/^#[0-9a-f]{8}$/.test(c)) return c.slice(7)
  if (/^#[0-9a-f]{4}$/.test(c)) return c[4] + c[4]
  return ''
}

/** A colour with the alpha of another one (the light part of a duotone icon stays light). */
export function withAlphaOf(color: string, old: string): string {
  return baseColor(color) + alphaOf(old)
}

/** The box a graphic starts in: its proportions, as large as a part of the page. */
function startBox(view: [number, number], page: Size, part: number, wide: boolean): { width: number; height: number } {
  const ratio = view[0] / view[1]
  if (wide) {
    const width = page.width * Math.min(0.8, Math.max(part, 0.6))
    return { width, height: Math.max(1, width / ratio) }
  }
  const side = Math.max(16, Math.min(page.width, page.height) * part)
  return ratio >= 1 ? { width: side, height: side / ratio } : { width: side * ratio, height: side }
}

/** The element of a graphic made of paths, in the middle of the page. */
export function pathElement(data: GraphicData, ref: GraphicRef, name: string, page: Size, options: { part?: number; wide?: boolean; stretch?: boolean } = {}): Element {
  const { width, height } = startBox(data.view, page, options.part ?? 0.35, options.wide ?? false)
  const paths = data.paths.map((path) => ({ ...path }))
  return {
    id: newId('e'),
    type: 'shape',
    name,
    shape: 'path',
    path: paths[0]?.d ?? 'M0 0Z',
    view: [...data.view],
    fill: paths[0]?.fill ?? '#000000',
    paths,
    graphic: ref,
    x: (page.width - width) / 2,
    y: (page.height - height) / 2,
    width,
    height,
    rotation: 0,
    opacity: 1,
    ...(options.stretch ? {} : { keepRatio: true }),
  } as Element
}

/** The element of one of nexdesign's own graphics, with a seed (for the generated ones) and its colours. */
export function ownElement(item: OwnItem, setId: string, name: string, page: Size, seed = 1, colors = item.colors): Element {
  const ref: GraphicRef = { set: setId, id: item.id, ...(item.seeded ? { seed } : {}), colors: [...colors] }
  if (item.gradient) {
    const look = item.gradient(colors)
    // A gradient lies over the page: as wide (or as high) as the page, in its own proportions.
    const width = look.ratio >= 1 ? page.width : Math.min(page.width, page.height * look.ratio)
    const height = look.ratio >= 1 ? Math.min(page.height, page.width / look.ratio) : page.height
    return {
      id: newId('e'),
      type: 'shape',
      name,
      shape: look.shape,
      fill: look.fill,
      graphic: ref,
      x: (page.width - width) / 2,
      y: (page.height - height) / 2,
      width,
      height,
      rotation: 0,
      opacity: 1,
      radius: 0,
    } as Element
  }
  const data = item.make ? item.make(seed, colors) : { view: [1, 1] as [number, number], paths: [] }
  return pathElement(data, ref, name, page, { part: item.size, wide: item.wide, stretch: item.stretch })
}

function refOf(element: Element): GraphicRef | null {
  const ref = element.graphic as GraphicRef | undefined
  return ref && typeof ref === 'object' && typeof ref.set === 'string' && typeof ref.id === 'string' ? ref : null
}

/** Whether the element is a graphic of "Elemente › Grafiken". */
export function isGraphic(element: Element): boolean {
  return element.type === 'shape' && !!refOf(element)
}

function pathList(element: Element): { d: string; fill?: string; rule?: string }[] {
  return Array.isArray(element.paths) ? (element.paths as { d: string; fill?: string; rule?: string }[]).filter((one) => one && typeof one === 'object') : []
}

/** The colours of a graphic in the order they first appear, one field each (alpha left out). */
export function graphicColors(element: Element): string[] {
  const fill = element.fill
  if (isGradient(fill)) return [baseColor(fill.from)]
  const seen: string[] = []
  const add = (color: unknown) => {
    if (typeof color !== 'string' || !color.startsWith('#')) return
    const base = baseColor(color)
    if (!seen.includes(base)) seen.push(base)
  }
  const paths = pathList(element)
  if (paths.length) paths.forEach((one) => add(one.fill))
  else add(fill)
  return seen
}

/** The graphic with one of its colours (``from``, as ``graphicColors`` gives it) changed to ``to``. */
export function recolored(element: Element, from: string, to: string): Partial<Element> {
  const target = baseColor(to)
  const ref = refOf(element)
  const colors = ref?.colors?.map((one) => (baseColor(one) === from ? withAlphaOf(target, one) : one))
  const graphic = ref ? { ...ref, ...(colors ? { colors } : {}) } : undefined
  const fill = element.fill
  if (isGradient(fill)) {
    const next: Gradient = { ...fill, from: withAlphaOf(target, fill.from), to: withAlphaOf(target, fill.to) }
    return { fill: next, ...(graphic ? { graphic } : {}) }
  }
  const paths = pathList(element).map((one) => (typeof one.fill === 'string' && baseColor(one.fill) === from ? { ...one, fill: withAlphaOf(target, one.fill) } : one))
  const first = typeof fill === 'string' && baseColor(fill) === from ? withAlphaOf(target, fill) : fill
  return { ...(paths.length ? { paths } : {}), fill: first, ...(graphic ? { graphic } : {}) }
}

/** The own graphic a ref points at, when it can be made anew. */
export function ownItemOf(element: Element): OwnItem | null {
  const ref = refOf(element)
  if (!ref || ref.set !== 'own') return null
  return OWN_ITEMS.get(ref.id) ?? null
}

/** Whether "Neu würfeln" applies: a generated graphic of nexdesign's own. */
export function canReroll(element: Element): boolean {
  return !!ownItemOf(element)?.seeded && element.shape === 'path'
}

/** The generated graphic made anew with the next seed, in its current colours, in its box. */
export function rerolled(element: Element): Partial<Element> | null {
  const item = ownItemOf(element)
  const ref = refOf(element)
  if (!item?.seeded || !item.make || !ref) return null
  const seed = (ref.seed ?? 1) + 1
  const colors = ref.colors && ref.colors.length === item.colors.length ? ref.colors : item.colors
  const data = item.make(seed, colors)
  const paths = data.paths.map((path) => ({ ...path }))
  return { path: paths[0]?.d ?? 'M0 0Z', view: [...data.view], fill: paths[0]?.fill ?? '#000000', paths, graphic: { ...ref, seed, colors: [...colors] } }
}
