/**
 * "Raster": ready layouts of picture frames that fill the page. A layout is a list of cells as parts of the page
 * (x, y, width, height from 0 to 1); placed, the cells keep a small gap between them and meet the page's edges.
 * Frames placed from a layout carry a shared ``grid`` mark (its id, the layout, their cell, the gap and the corners), so
 * the whole grid can be chosen and laid out again with another gap or other corners ("Raster bearbeiten"). Older grids
 * without the mark stay loose frames.
 */
import { cropOf, type Crop } from '../render/crop'
import { newId, type Box, type Element } from '../model'

export type Cell = [number, number, number, number]
export type GridLayout = { id: string; cells: Cell[]; words: string[] }

const third = 1 / 3

function even(cols: number, rows: number): Cell[] {
  const cells: Cell[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c / cols, r / rows, 1 / cols, 1 / rows])
  return cells
}

/** The layouts of "Raster", in their order. */
export const GRIDS: GridLayout[] = [
  { id: 'one', cells: even(1, 1), words: ['ganz', 'voll', 'full', 'single'] },
  { id: 'twoCols', cells: even(2, 1), words: ['zwei', 'nebeneinander', 'two', 'side by side', 'spalten', 'columns'] },
  { id: 'twoRows', cells: even(1, 2), words: ['zwei', 'übereinander', 'two', 'stacked', 'zeilen', 'rows'] },
  { id: 'threeCols', cells: even(3, 1), words: ['drei', 'spalten', 'three', 'columns'] },
  { id: 'threeRows', cells: even(1, 3), words: ['drei', 'zeilen', 'three', 'rows'] },
  { id: 'bigLeft', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], words: ['eins groß', 'one big', 'drei', 'three'] },
  { id: 'bigTop', cells: [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], words: ['eins groß', 'one big', 'drei', 'three'] },
  { id: 'twoByTwo', cells: even(2, 2), words: ['vier', 'four', '2 × 2', '2x2', 'quadrate'] },
  { id: 'bigTopThree', cells: [[0, 0, 1, 2 * third], [0, 2 * third, third, third], [third, 2 * third, third, third], [2 * third, 2 * third, third, third]], words: ['eins und drei', 'one and three', 'vier', 'four'] },
  { id: 'bigLeftThree', cells: [[0, 0, 2 * third, 1], [2 * third, 0, third, third], [2 * third, third, third, third], [2 * third, 2 * third, third, third]], words: ['eins und drei', 'one and three', 'vier', 'four'] },
  { id: 'pinwheel', cells: [[0, 0, 0.6, 0.4], [0.6, 0, 0.4, 0.6], [0.4, 0.6, 0.6, 0.4], [0, 0.4, 0.4, 0.6], [0.4, 0.4, 0.2, 0.2]], words: ['mosaik', 'mosaic', 'windrad', 'pinwheel', 'fünf', 'five'] },
  { id: 'mosaic', cells: [[0, 0, 0.6, 0.6], [0.6, 0, 0.4, 0.3], [0.6, 0.3, 0.4, 0.3], [0, 0.6, 0.3, 0.4], [0.3, 0.6, 0.7, 0.4]], words: ['mosaik', 'mosaic', 'collage', 'fünf', 'five'] },
  { id: 'twoByThree', cells: even(2, 3), words: ['sechs', 'six', '2 × 3', '2x3'] },
  { id: 'threeByThree', cells: even(3, 3), words: ['neun', 'nine', '3 × 3', '3x3'] },
]

export function gridLayout(id: string): GridLayout | undefined {
  return GRIDS.find((one) => one.id === id)
}

/** The gap between the frames: a hundredth of the page's shorter side, at least 2 px. */
export function gridGap(page: { width: number; height: number }): number {
  return Math.max(2, Math.round(Math.min(page.width, page.height) * 0.01))
}

/** The cells placed on a page: inner edges move apart by half the gap each, outer edges stay on the page's edge. */
export function gridBoxes(cells: Cell[], page: { width: number; height: number }, gap: number): { x: number; y: number; width: number; height: number }[] {
  const edge = (value: number) => value < 1e-6 || value > 1 - 1e-6
  return cells.map(([cx, cy, cw, ch]) => {
    const left = cx * page.width + (edge(cx) ? 0 : gap / 2)
    const right = (cx + cw) * page.width - (edge(cx + cw) ? 0 : gap / 2)
    const top = cy * page.height + (edge(cy) ? 0 : gap / 2)
    const bottom = (cy + ch) * page.height - (edge(cy + ch) ? 0 : gap / 2)
    return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
  })
}

/** The frames of a layout, ready to put onto the page (all chosen afterwards, so they move together). */
export function newGrid(layout: GridLayout, name: string, page: { width: number; height: number }, gap = gridGap(page)): Element[] {
  const id = newId('g')
  return gridBoxes(layout.cells, page, gap).map((box, cell) => ({
    id: newId('e'),
    type: 'frame',
    name,
    shape: 'rect',
    ...box,
    rotation: 0,
    opacity: 1,
    grid: { id, layout: layout.id, cell, gap, radius: 0 } satisfies GridMark,
  }))
}

// ---- Editing a placed grid ------------------------------------------------------------------------------------------

/** The mark of a frame placed from a layout: which grid, which layout and cell, the gap and the corners. */
export type GridMark = { id: string; layout: string; cell: number; gap: number; radius: number }

export function gridMarkOf(element: Element): GridMark | null {
  const raw = element.grid
  if (element.type !== 'frame' || !raw || typeof raw !== 'object') return null
  const mark = raw as Record<string, unknown>
  const layout = typeof mark.layout === 'string' ? gridLayout(mark.layout) : undefined
  const cell = Number(mark.cell)
  if (typeof mark.id !== 'string' || !mark.id || !layout || !Number.isInteger(cell) || cell < 0 || cell >= layout.cells.length) return null
  const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0)
  return { id: mark.id, layout: layout.id, cell, gap: number(mark.gap), radius: number(mark.radius) }
}

/** The frames of one grid on a level of the page, in their order. */
export function gridMembers(elements: Element[], id: string): Element[] {
  return elements.filter((element) => gridMarkOf(element)?.id === id)
}

/** What the chosen elements are of a grid: all frames of the same one (``whole`` when no frame of it is left out), with
 * its gap and corners; null for anything else. */
export function gridOfSelection(elements: Element[], selection: readonly string[]): { id: string; members: string[]; whole: boolean; gap: number; radius: number } | null {
  if (!selection.length) return null
  const chosen = elements.filter((element) => selection.includes(element.id))
  if (chosen.length !== selection.length) return null
  const marks = chosen.map(gridMarkOf)
  const first = marks[0]
  if (!first || marks.some((mark) => !mark || mark.id !== first.id)) return null
  const members = gridMembers(elements, first.id).map((element) => element.id)
  return { id: first.id, members, whole: members.length === chosen.length, gap: first.gap, radius: first.radius }
}

/** The whole box a grid's frames were laid out in: worked back from where its frames stand now and the cells they hold
 * (with the gap they were laid out with), so a grid moved or resized as a whole keeps its new place, and a grid that
 * lost frames keeps its full size. */
export function gridBox(members: Element[]): Box | null {
  const marks = members.map(gridMarkOf)
  const first = marks[0]
  if (!first) return null
  const layout = gridLayout(first.layout)
  if (!layout) return null
  const cells = marks.map((mark) => layout.cells[mark!.cell])
  const left = Math.min(...cells.map((cell) => cell[0]))
  const top = Math.min(...cells.map((cell) => cell[1]))
  const right = Math.max(...cells.map((cell) => cell[0] + cell[2]))
  const bottom = Math.max(...cells.map((cell) => cell[1] + cell[3]))
  const x0 = Math.min(...members.map((one) => one.x))
  const y0 = Math.min(...members.map((one) => one.y))
  const x1 = Math.max(...members.map((one) => one.x + one.width))
  const y1 = Math.max(...members.map((one) => one.y + one.height))
  const half = first.gap / 2
  const inner = (value: number) => value > 1e-6 && value < 1 - 1e-6
  const padL = inner(left) ? half : 0
  const padR = inner(right) ? half : 0
  const padT = inner(top) ? half : 0
  const padB = inner(bottom) ? half : 0
  const width = (x1 - x0 + padL + padR) / Math.max(1e-6, right - left)
  const height = (y1 - y0 + padT + padB) / Math.max(1e-6, bottom - top)
  return { x: x0 - padL - left * width, y: y0 - padT - top * height, width, height }
}

/** A crop that covers a frame of a new shape, around the middle of the crop it had (the picture does not jump). */
export function refitCrop(crop: Crop, frame: { width: number; height: number }, pixels: [number, number]): Crop {
  const image = pixels[0] / Math.max(1, pixels[1])
  const box = frame.width / Math.max(1, frame.height)
  // The visible part keeps its width (as a part of the picture) when it can, else its height.
  let w = crop.w
  let h = (w * image) / box
  if (h > 1) {
    h = 1
    w = Math.min(1, (h * box) / image)
  }
  const cx = crop.x + crop.w / 2
  const cy = crop.y + crop.h / 2
  return { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h }
}

/** The grid laid out again in its box with another gap or other corners; every other element stays as it is. */
export function relayoutGrid(elements: Element[], id: string, change: { gap?: number; radius?: number }): Element[] {
  const members = gridMembers(elements, id)
  const box = gridBox(members)
  const first = members.length ? gridMarkOf(members[0]) : null
  const layout = first ? gridLayout(first.layout) : undefined
  if (!box || !first || !layout) return elements
  const gap = Math.max(0, Math.min(change.gap ?? first.gap, Math.min(box.width, box.height) / 3))
  const radius = Math.max(0, change.radius ?? first.radius)
  const boxes = gridBoxes(layout.cells, box, gap)
  return elements.map((element) => {
    const mark = gridMarkOf(element)
    if (!mark || mark.id !== id) return element
    const place = boxes[mark.cell]
    const next: Element = { ...element, x: box.x + place.x, y: box.y + place.y, width: place.width, height: place.height, grid: { ...mark, gap, radius } }
    if (radius > 0) next.radius = radius
    else delete next.radius
    const pixels = Array.isArray(element.pixels) ? (element.pixels as [number, number]) : null
    if (typeof element.image === 'string' && element.image && pixels) next.crop = refitCrop(cropOf(element), next, pixels)
    return next
  })
}
