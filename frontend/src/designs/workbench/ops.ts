/**
 * What the workbench does to a design, without the screen: layers, groups, alignment, copies, pages. Every
 * function returns new arrays and objects and leaves what it was given as it was, so the history can keep the old
 * document as it stands. The elements of a page lie back to front: the last is in front.
 */
import { surfaceAt } from '../render/mockup'
import { scaledTable } from '../render/table'
import { textHeight, textOf } from '../render/text'
import { fromShapeField, holdsText, shapeTextField } from '../render/shapeText'
import { aligned, blankPage, boundsOf, copyPage, MAX_PAGES, newId, unionOf, withNewIds, type Box, type DesignDocument, type Element, type Page } from '../model'

export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

/** The key of the kind's word ("Form", "Gruppe", "Text"); other kinds bring their own. */
export function kindKey(type: string): string {
  switch (type) {
    case 'shape':
    case 'group':
    case 'text':
    case 'image':
    case 'table':
    case 'line':
    case 'draw':
    case 'qr':
    case 'frame':
    case 'icon':
    case 'chart':
    case 'sticker':
    case 'mockup':
      return `workbench.kinds.${type}`
    default:
      return 'workbench.kinds.element'
  }
}

export function withPage(doc: DesignDocument, index: number, change: (page: Page) => Page): DesignDocument {
  return { ...doc, pages: doc.pages.map((page, at) => (at === index ? change(page) : page)) }
}

export function withElements(doc: DesignDocument, index: number, change: (elements: Element[]) => Element[]): DesignDocument {
  return withPage(doc, index, (page) => ({ ...page, elements: change(page.elements) }))
}

export function patch(elements: Element[], ids: readonly string[], change: (element: Element) => Element): Element[] {
  const chosen = new Set(ids)
  return elements.map((element) => (chosen.has(element.id) ? change(element) : element))
}

/** The chosen texts, also those inside chosen groups and in shapes (as their text fields; the bars format them
 * together). */
export function textsIn(elements: Element[]): Element[] {
  return elements.flatMap((element) =>
    element.type === 'text' ? [element] : holdsText(element) ? [shapeTextField(element)] : element.type === 'group' ? textsIn(element.children ?? []) : [],
  )
}

/** ``patch`` for texts: the chosen texts, the texts of chosen shapes and every text inside a chosen group; locked ones
 * stay. */
export function patchTexts(elements: Element[], ids: readonly string[], change: (element: Element) => Element): Element[] {
  const deep = (element: Element): Element =>
    element.locked
      ? element
      : element.type === 'text'
        ? change(element)
        : holdsText(element)
          ? fromShapeField(element, change(shapeTextField(element)))
          : element.type === 'group'
            ? { ...element, children: (element.children ?? []).map(deep) }
            : element
  return patch(elements, ids, deep)
}

/** "Überlappend" in the layers: the chosen elements and every element whose box touches one of theirs. */
export function overlapping(elements: Element[], ids: readonly string[]): Set<string> {
  const chosen = elements.filter((element) => ids.includes(element.id)).map(boundsOf)
  const out = new Set<string>()
  for (const element of elements) {
    const box = boundsOf(element)
    const touches = chosen.some((one) => box.x < one.x + one.width && one.x < box.x + box.width && box.y < one.y + one.height && one.y < box.y + box.height)
    if (ids.includes(element.id) || touches) out.add(element.id)
  }
  return out
}

/** Shift the chosen elements; locked ones stay. */
export function moveBy(elements: Element[], ids: readonly string[], dx: number, dy: number): Element[] {
  return patch(elements, ids, (element) => (element.locked ? element : { ...element, x: element.x + dx, y: element.y + dy }))
}

export type Arrange = 'forward' | 'backward' | 'front' | 'back'

/** One layer to the front or the back, or all the way ("Ganz nach vorn", "Ganz nach hinten"); several chosen
 * ones keep their order among themselves. */
export function reorder(elements: Element[], ids: readonly string[], direction: Arrange): Element[] {
  const chosen = new Set(ids)
  if (direction === 'front' || direction === 'back') {
    const picked = elements.filter((element) => chosen.has(element.id))
    const rest = elements.filter((element) => !chosen.has(element.id))
    return direction === 'front' ? [...rest, ...picked] : [...picked, ...rest]
  }
  const list = [...elements]
  if (direction === 'forward') {
    for (let at = list.length - 2; at >= 0; at--) {
      if (chosen.has(list[at].id) && !chosen.has(list[at + 1].id)) [list[at], list[at + 1]] = [list[at + 1], list[at]]
    }
  } else {
    for (let at = 1; at < list.length; at++) {
      if (chosen.has(list[at].id) && !chosen.has(list[at - 1].id)) [list[at], list[at - 1]] = [list[at - 1], list[at]]
    }
  }
  return list
}

/** An element to another place in the order (dragging in the layer list); `index` counts back to front. */
export function moveTo(elements: Element[], id: string, index: number): Element[] {
  const from = elements.findIndex((element) => element.id === id)
  if (from < 0) return elements
  const list = [...elements]
  const [element] = list.splice(from, 1)
  list.splice(Math.max(0, Math.min(index, list.length)), 0, element)
  return list
}

/** The chosen elements as one group at the place of the front one of them. Children lie relative to the group. */
export function group(elements: Element[], ids: readonly string[]): { elements: Element[]; id: string | null } {
  const chosen = elements.filter((element) => ids.includes(element.id))
  if (chosen.length < 2) return { elements, id: null }
  const box = unionOf(chosen.map(boundsOf))
  const front = chosen[chosen.length - 1]
  const id = newId('e')
  const made: Element = {
    id,
    type: 'group',
    name: front.name,
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    rotation: 0,
    opacity: 1,
    children: chosen.map((element) => ({ ...element, x: element.x - box.x, y: element.y - box.y })),
  }
  const at = elements.indexOf(front)
  const list: Element[] = []
  elements.forEach((element, index) => {
    if (index === at) list.push(made)
    else if (!ids.includes(element.id)) list.push(element)
  })
  return { elements: list, id }
}

/** A group apart again; its children keep where they are on the page, also when the group was turned. */
export function ungroup(elements: Element[], id: string): { elements: Element[]; ids: string[] } {
  const at = elements.findIndex((element) => element.id === id)
  const made = elements[at]
  if (!made || made.type !== 'group' || !made.children) return { elements, ids: [] }
  const angle = ((made.rotation || 0) * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const gx = made.x + made.width / 2
  const gy = made.y + made.height / 2
  const freed = made.children.map((child) => {
    // The child's centre in the group, from the group's centre, turned with the group.
    const cx = child.x + child.width / 2 - made.width / 2
    const cy = child.y + child.height / 2 - made.height / 2
    const px = gx + cx * cos - cy * sin
    const py = gy + cx * sin + cy * cos
    return {
      ...child,
      x: px - child.width / 2,
      y: py - child.height / 2,
      rotation: (((child.rotation || 0) + (made.rotation || 0)) % 360 + 360) % 360,
      opacity: (child.opacity ?? 1) * (made.opacity ?? 1),
    }
  })
  const list = [...elements]
  list.splice(at, 1, ...freed)
  return { elements: list, ids: freed.map((child) => child.id) }
}

/** One element against the page, several against each other. Locked ones stay. */
export function align(elements: Element[], ids: readonly string[], how: Align, page: { width: number; height: number }): Element[] {
  const chosen = elements.filter((element) => ids.includes(element.id))
  if (!chosen.length) return elements
  const frame: Box = chosen.length === 1 ? { x: 0, y: 0, width: page.width, height: page.height } : unionOf(chosen.map(boundsOf))
  return patch(elements, ids, (element) => {
    if (element.locked) return element
    const { dx, dy } = aligned(boundsOf(element), frame, how)
    return { ...element, x: element.x + dx, y: element.y + dy }
  })
}

/** "Gleichmäßig verteilen" (3 and more): the first and the last stay, the others move so the gaps between all of them
 * are the same, along ``axis``. Locked ones (a background) take no part. */
export function distribute(elements: Element[], ids: readonly string[], axis: 'x' | 'y'): Element[] {
  const chosen = elements.filter((element) => ids.includes(element.id) && !element.locked)
  if (chosen.length < 3) return elements
  const pos = (box: Box) => (axis === 'x' ? box.x : box.y)
  const len = (box: Box) => (axis === 'x' ? box.width : box.height)
  const sorted = chosen.map((element) => ({ element, box: boundsOf(element) })).sort((a, b) => pos(a.box) - pos(b.box) || a.element.id.localeCompare(b.element.id))
  const first = sorted[0].box
  const last = sorted[sorted.length - 1].box
  const span = pos(last) + len(last) - pos(first)
  const gap = (span - sorted.reduce((sum, one) => sum + len(one.box), 0)) / (sorted.length - 1)
  const shift = new Map<string, number>()
  let at = pos(first)
  for (const one of sorted) {
    shift.set(one.element.id, at - pos(one.box))
    at += len(one.box) + gap
  }
  return patch(elements, ids, (element) => {
    const by = shift.get(element.id) ?? 0
    if (Math.abs(by) < 1e-9) return element
    return axis === 'x' ? { ...element, x: element.x + by } : { ...element, y: element.y + by }
  })
}

/**
 * "Aufräumen" (2 and more): the chosen elements in neat rows and columns in their reading order (rows by their middles,
 * left to right), around the middle of all of them, with one gap between all (the gaps they had on average).
 * Each sits in the middle of its cell. Locked ones (a background) take no part.
 */
export function tidy(elements: Element[], ids: readonly string[]): Element[] {
  const chosen = elements.filter((element) => ids.includes(element.id) && !element.locked)
  if (chosen.length < 2) return elements
  const items = chosen.map((element) => ({ element, box: boundsOf(element) }))
  const tall = items.reduce((sum, one) => sum + one.box.height, 0) / items.length
  // Rows: elements whose middles lie within half an average height of each other.
  const byMiddle = [...items].sort((a, b) => a.box.y + a.box.height / 2 - (b.box.y + b.box.height / 2))
  const rows: (typeof items)[] = []
  for (const one of byMiddle) {
    const row = rows[rows.length - 1]
    const middle = one.box.y + one.box.height / 2
    if (row && Math.abs(middle - (row[0].box.y + row[0].box.height / 2)) <= tall / 2) row.push(one)
    else rows.push([one])
  }
  for (const row of rows) row.sort((a, b) => a.box.x - b.box.x)
  const order = rows.flat()
  const columns = Math.max(...rows.map((row) => row.length))
  const gaps: number[] = []
  for (const row of rows) for (let i = 1; i < row.length; i++) gaps.push(row[i].box.x - (row[i - 1].box.x + row[i - 1].box.width))
  for (let i = 1; i < rows.length; i++) {
    const above = Math.max(...rows[i - 1].map((one) => one.box.y + one.box.height))
    gaps.push(Math.min(...rows[i].map((one) => one.box.y)) - above)
  }
  const area = unionOf(items.map((one) => one.box))
  const positive = gaps.filter((gap) => gap > 0)
  const gap = positive.length ? positive.reduce((sum, one) => sum + one, 0) / positive.length : Math.max(area.width, area.height) * 0.04
  const lines = Math.ceil(order.length / columns)
  const widths = Array.from({ length: columns }, (_, c) => Math.max(0, ...order.filter((_, i) => i % columns === c).map((one) => one.box.width)))
  const heights = Array.from({ length: lines }, (_, r) => Math.max(0, ...order.slice(r * columns, (r + 1) * columns).map((one) => one.box.height)))
  // The tidy block keeps the middle of where the elements were (stacked ones spread out to both sides).
  const blockW = widths.reduce((sum, w) => sum + w, 0) + gap * (columns - 1)
  const blockH = heights.reduce((sum, h) => sum + h, 0) + gap * (lines - 1)
  const startX = area.x + (area.width - blockW) / 2
  const startY = area.y + (area.height - blockH) / 2
  const shift = new Map<string, { dx: number; dy: number }>()
  order.forEach((one, i) => {
    const c = i % columns
    const r = Math.floor(i / columns)
    const left = startX + widths.slice(0, c).reduce((sum, w) => sum + w + gap, 0)
    const top = startY + heights.slice(0, r).reduce((sum, h) => sum + h + gap, 0)
    const x = left + (widths[c] - one.box.width) / 2
    const y = top + (heights[r] - one.box.height) / 2
    shift.set(one.element.id, { dx: x - one.box.x, dy: y - one.box.y })
  })
  return patch(elements, ids, (element) => {
    const by = shift.get(element.id)
    if (!by || element.locked) return element
    return { ...element, x: element.x + by.dx, y: element.y + by.dy }
  })
}

/** What an image carries, the same in an image and in a picture frame. */
const IMAGE_FIELDS = ['image', 'crop', 'pixels', 'original', 'origin', 'showCredit', 'filter', 'strength', 'brightness', 'contrast', 'saturation', 'grayscale', 'adjust', 'duotone'] as const

/** The crop of an image with natural proportions ``ratio`` (width / height) that fills a box of ``target`` proportions,
 * around the middle of ``around`` (parts of the image). */
export function coverCrop(ratio: number, target: number, around: { x: number; y: number } = { x: 0.5, y: 0.5 }): { x: number; y: number; w: number; h: number } {
  const w = ratio > target ? target / ratio : 1
  const h = ratio > target ? 1 : ratio / target
  const x = Math.min(1 - w, Math.max(0, around.x - w / 2))
  const y = Math.min(1 - h, Math.max(0, around.y - h / 2))
  return { x, y, w, h }
}

/**
 * "Als Hintergrund festlegen": the image fills the page (cut to it, without distortion, around the middle of its own
 * crop), lies behind everything and is locked. A picture frame gives its image to a new image behind everything and
 * stays as an empty frame. ``null`` when the element has no image.
 */
export function asBackground(elements: Element[], id: string, page: { width: number; height: number }): { elements: Element[]; id: string } | null {
  const element = elements.find((one) => one.id === id)
  if (!element || typeof element.image !== 'string' || !element.image) return null
  const raw = (element.crop ?? {}) as Partial<{ x: number; y: number; w: number; h: number }>
  const crop = { x: raw.x ?? 0, y: raw.y ?? 0, w: raw.w ?? 1, h: raw.h ?? 1 }
  const pixels = Array.isArray(element.pixels) ? (element.pixels as number[]) : null
  // The image's own proportions: from its pixels, or from its box and crop (an image shows without distortion).
  const ratio = pixels && pixels[0] > 0 && pixels[1] > 0 ? pixels[0] / pixels[1] : (element.width / Math.max(1, element.height)) * (crop.h / Math.max(0.001, crop.w))
  const background: Element = {
    ...(element.type === 'image' ? element : { id: newId('e'), type: 'image', name: element.name, opacity: element.opacity }),
    x: 0,
    y: 0,
    width: page.width,
    height: page.height,
    rotation: 0,
    locked: true,
    hidden: false,
    crop: coverCrop(ratio, page.width / page.height, { x: crop.x + crop.w / 2, y: crop.y + crop.h / 2 }),
  } as Element
  if (element.type !== 'image') for (const key of IMAGE_FIELDS) if (element[key] !== undefined) background[key] = structuredClone(element[key])
  delete background.shadow
  delete background.radius
  delete background.stroke
  const rest = elements.filter((one) => one.id !== id)
  if (element.type === 'image') return { elements: [background, ...rest], id: background.id }
  const emptied: Element = { ...element }
  for (const key of IMAGE_FIELDS) delete emptied[key]
  return { elements: [background, ...elements.map((one) => (one.id === id ? emptied : one))], id: background.id }
}

/** Whether a locked image fills the page (it can go "Vom Hintergrund lösen"). */
export function isBackground(element: Element, page: { width: number; height: number }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b * 0.002)
  return element.type === 'image' && !!element.locked && near(element.x, 0) && near(element.y, 0) && near(element.width, page.width) && near(element.height, page.height)
}

/** Copies of the chosen elements, a little apart, in front of everything. */
export function duplicate(elements: Element[], ids: readonly string[], offset: number): { elements: Element[]; ids: string[] } {
  const copies = elements
    .filter((element) => ids.includes(element.id))
    .map((element) => ({ ...withNewIds(element), x: element.x + offset, y: element.y + offset, locked: false }))
  return { elements: [...elements, ...copies], ids: copies.map((copy) => copy.id) }
}

/** Elements from the clipboard onto a page, in front, shifted by `offset`. */
export function paste(elements: Element[], pasted: Element[], offset: number): { elements: Element[]; ids: string[] } {
  const copies = pasted.map((element) => ({ ...withNewIds(element), x: element.x + offset, y: element.y + offset }))
  return { elements: [...elements, ...copies], ids: copies.map((copy) => copy.id) }
}

/** Away with the chosen elements; locked ones stay. */
export function remove(elements: Element[], ids: readonly string[]): Element[] {
  const chosen = new Set(ids)
  return elements.filter((element) => !chosen.has(element.id) || element.locked)
}

/** A new size for an element; a group takes its children along. */
export function resized(element: Element, width: number, height: number): Element {
  if (element.type === 'text') return fitText({ ...element, width })
  if (element.type === 'table') return scaledTable(element, width, height)
  if (element.type !== 'group' || !element.children || !element.width || !element.height) return { ...element, width, height }
  const sx = width / element.width
  const sy = height / element.height
  return {
    ...element,
    width,
    height,
    children: element.children.map((child) => resized({ ...child, x: child.x * sx, y: child.y * sy }, child.width * sx, child.height * sy)),
  }
}

// ---- Pages ----------------------------------------------------------------------------------------------------------

export function addPage(doc: DesignDocument, after: number): { doc: DesignDocument; index: number } {
  if (doc.pages.length >= MAX_PAGES) return { doc, index: after }
  const pages = [...doc.pages]
  pages.splice(after + 1, 0, blankPage())
  return { doc: { ...doc, pages }, index: after + 1 }
}

/**
 * Pages of a template from the side part "Vorlagen": on an empty page the first one
 * takes its place and the others follow it, otherwise all come after the page. One step for "Rückgängig"; `null` when
 * the design would get more than MAX_PAGES pages.
 */
export function insertPages(doc: DesignDocument, at: number, given: Page[]): { doc: DesignDocument; index: number } | null {
  if (!given.length) return { doc, index: at }
  const replace = doc.pages[at] !== undefined && doc.pages[at].elements.length === 0
  if (doc.pages.length - (replace ? 1 : 0) + given.length > MAX_PAGES) return null
  const pages = [...doc.pages]
  pages.splice(replace ? at : at + 1, replace ? 1 : 0, ...given.map(copyPage))
  return { doc: { ...doc, pages }, index: replace ? at : at + 1 }
}

export function duplicatePage(doc: DesignDocument, index: number): { doc: DesignDocument; index: number } {
  if (doc.pages.length >= MAX_PAGES) return { doc, index }
  const pages = [...doc.pages]
  pages.splice(index + 1, 0, copyPage(doc.pages[index]))
  return { doc: { ...doc, pages }, index: index + 1 }
}

export function shiftPage(doc: DesignDocument, index: number, by: -1 | 1): { doc: DesignDocument; index: number } {
  const target = index + by
  if (target < 0 || target >= doc.pages.length) return { doc, index }
  const pages = [...doc.pages]
  ;[pages[index], pages[target]] = [pages[target], pages[index]]
  return { doc: { ...doc, pages }, index: target }
}

export function deletePage(doc: DesignDocument, index: number): { doc: DesignDocument; index: number } {
  if (doc.pages.length <= 1) return { doc, index }
  const pages = doc.pages.filter((_, at) => at !== index)
  return { doc: { ...doc, pages }, index: Math.min(index, pages.length - 1) }
}

/** The numbers of the page fields (``field`` "page" and "count" in text runs) written into their runs for every page;
 * the same document when every number already stands. Texts in groups count too. */
export function numberPages(doc: DesignDocument): DesignDocument {
  const count = String(doc.pages.length)
  let changed = false
  const fix = (element: Element, page: string): Element => {
    if (element.type === 'group' && element.children) {
      const children = element.children.map((child) => fix(child, page))
      return children.some((child, i) => child !== element.children![i]) ? { ...element, children } : element
    }
    if (element.type !== 'text' || !Array.isArray(element.paragraphs)) return element
    let touched = false
    const paragraphs = (element.paragraphs as { runs?: { text?: string; field?: string }[] }[]).map((paragraph) => {
      if (!Array.isArray(paragraph?.runs) || !paragraph.runs.some((run) => run?.field === 'page' || run?.field === 'count')) return paragraph
      const runs = paragraph.runs.map((run) => {
        const want = run?.field === 'page' ? page : run?.field === 'count' ? count : null
        if (want === null || run.text === want) return run
        touched = true
        return { ...run, text: want }
      })
      return { ...paragraph, runs }
    })
    if (!touched) return element
    changed = true
    return fitText({ ...element, paragraphs })
  }
  const pages = doc.pages.map((page, index) => {
    const elements = page.elements.map((element) => fix(element, String(index + 1)))
    return elements.some((element, i) => element !== page.elements[i]) ? { ...page, elements } : page
  })
  return changed ? { ...doc, pages } : doc
}

/** A "Seitenzahl" field at the bottom middle of a page: its number, and with ``of`` (the word, "von") the number of
 * pages after it. */
export function pageNumberText(page: { width: number; height: number }, of: string | null): Element {
  const made = newText('body', page)
  const size = Math.max(8, Math.round(Math.min(page.width, page.height) * 0.025))
  const width = Math.round(page.width * 0.3)
  const runs: { text: string; field?: 'page' | 'count' }[] = [{ text: '1', field: 'page' }]
  if (of) runs.push({ text: ` ${of} ` }, { text: '1', field: 'count' })
  const element = fitText({
    ...made,
    name: '',
    pageNumber: true,
    width,
    x: (page.width - width) / 2,
    paragraphs: [{ runs }],
    style: { ...(made.style as Record<string, unknown>), size, bold: false, color: '#6b6b78' },
    align: 'center',
    lineHeight: 1.2,
  })
  return { ...element, y: page.height - element.height - Math.round(page.height * 0.035) }
}

/** "Seitenzahl einfügen": on one page (``index``), or on every page that has none yet at the same place. */
export function addPageNumbers(doc: DesignDocument, index: number | 'all', size: { width: number; height: number }, of: string | null): { doc: DesignDocument; ids: string[] } {
  const ids: string[] = []
  const pages = doc.pages.map((page, at) => {
    if (index !== 'all' && at !== index) return page
    if (index === 'all' && page.elements.some((element) => element.pageNumber === true)) return page
    const element = pageNumberText(size, of)
    ids.push(element.id)
    return { ...page, elements: [...page.elements, element] }
  })
  return { doc: numberPages({ ...doc, pages }), ids }
}

/** "1 · Vorderseite", or only the number for a page without a name. */
export function pageLabel(page: Page, index: number): string {
  return page.name.trim() ? `${index + 1} · ${page.name.trim()}` : String(index + 1)
}

/** The element and where it is in the list, from the front: "Ebene 1 von 6". */
export function layerOf(elements: Element[], id: string): { n: number; m: number } {
  const at = elements.findIndex((element) => element.id === id)
  return { n: elements.length - at, m: elements.length }
}

// ---- Text ------------------------------------------------------------------------------------------------

/** A text field as high as its text at its width; the width is the person's. */
export function fitText(element: Element): Element {
  if (element.type !== 'text') return element
  const height = textHeight(textOf(element), Math.max(1, element.width))
  return Math.abs(height - element.height) < 0.01 ? element : { ...element, height }
}

export type TextKind = 'heading' | 'subheading' | 'body'
const TEXT_SIZE: Record<TextKind, number> = { heading: 0.06, subheading: 0.04, body: 0.025 }

/** An empty field of "Überschrift", "Zwischenüberschrift" or "Fließtext" in the middle of the page. */
export function newText(kind: TextKind, page: { width: number; height: number }, text = ''): Element {
  const size = Math.max(8, Math.round(page.width * TEXT_SIZE[kind]))
  const width = Math.round(page.width * (kind === 'body' ? 0.7 : 0.8))
  const lines = text ? text.replace(/\r\n?/g, '\n').split('\n') : ['']
  const element: Element = {
    id: newId('e'),
    type: 'text',
    name: '',
    x: (page.width - width) / 2,
    y: page.height / 2,
    width,
    height: size * 1.2,
    rotation: 0,
    opacity: 1,
    paragraphs: lines.map((line) => ({ runs: line ? [{ text: line }] : [] })),
    style: { font: 'Inter', size, bold: kind !== 'body', italic: false, underline: false, strike: false, color: '#14141a' },
    align: 'left',
    lineHeight: kind === 'body' ? 1.4 : 1.15,
    letterSpacing: 0,
    effect: null,
  }
  const fitted = fitText(element)
  return { ...fitted, y: Math.max(0, (page.height - fitted.height) / 2) }
}

// ---- Frames inside groups (frames with several images) ------------------------------------------------------------------

/** A point in the box of ``element`` (0, 0 at its top left), undoing its turn around its middle. */
function local(element: Element, at: { x: number; y: number }): { x: number; y: number } {
  const angle = (-(element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2
  const cy = element.y + element.height / 2
  const dx = at.x - cx
  const dy = at.y - cy
  return { x: dx * Math.cos(angle) - dy * Math.sin(angle) + element.width / 2, y: dx * Math.sin(angle) + dy * Math.cos(angle) + element.height / 2 }
}

/**
 * The frame under a point, the front one first, also inside groups (a film strip is a group of frames): the frame and
 * the element on the page that holds it (the frame itself, or its group). Hidden and locked ones are left out.
 */
export function frameAtPoint(elements: Element[], at: { x: number; y: number }): { frame: Element; top: Element; surface?: number } | null {
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index]
    if (element.hidden || element.locked) continue
    const inside = local(element, at)
    if (inside.x < 0 || inside.y < 0 || inside.x > element.width || inside.y > element.height) continue
    if (element.type === 'frame') return { frame: element, top: element }
    // A mockup takes an image on the surface under the point, like a frame.
    if (element.type === 'mockup') {
      const surface = surfaceAt(element, inside.x, inside.y)
      if (surface >= 0) return { frame: element, top: element, surface }
      continue
    }
    if (element.type === 'group' && element.children) {
      const found = frameAtPoint(element.children, inside)
      if (found) return { frame: found.frame, top: element, surface: found.surface }
    }
  }
  return null
}

/** The surface of a mockup under a point of the page, or -1. */
export function surfaceUnder(element: Element, at: { x: number; y: number }): number {
  if (element.type !== 'mockup') return -1
  const inside = local(element, at)
  return surfaceAt(element, inside.x, inside.y)
}

/** ``patch`` for one element that may lie inside groups. */
export function patchDeep(elements: Element[], id: string, change: (element: Element) => Element): Element[] {
  return elements.map((element) => {
    if (element.id === id) return change(element)
    if (element.type === 'group' && element.children) {
      const children = patchDeep(element.children, id, change)
      return children.some((child, at) => child !== element.children![at]) ? { ...element, children } : element
    }
    return element
  })
}
