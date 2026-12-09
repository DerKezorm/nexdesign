/**
 * Tables: the model of a table element, its layout and how it is drawn, the same on the surface, in
 * previews, when presenting and in every export.
 *
 * A table keeps the widths of its columns (``cols``), the least height of each row (``rows``), its cells row by row and
 * the strokes of its lines: ``h`` holds the horizontal edges (one row more than the table, one entry per column), ``v``
 * the vertical ones (one entry per row, one column more). A width of 0 is no line. Each cell is a small text field
 * with its own paragraphs, its formatting and its fill; its text breaks inside the column and makes the row higher, the
 * column keeps its width. Cells hold only text: nothing in them is markup, nothing runs.
 */
import type { Element } from '../model'
import { assetsVersion } from './assets'
import { canvasPaint, cleanPaint, safeColor, type Paint } from './paint'
import { defaultStyle, drawText, fontsOf, layout, textOf, textReady, type Align, type Paragraph, type TextFields, type TextStyle } from './text'

export type Cell = { paragraphs: Paragraph[]; style: Required<TextStyle>; align?: Align; fill?: Paint }
export type TableFields = {
  cols: number[]
  rows: number[]
  cells: Cell[][]
  h: number[][]
  v: number[][]
  lineColor: string
  padding: number
  lineHeight: number
}
/** A rectangle of cells, both ends included. */
export type CellRange = { r0: number; c0: number; r1: number; c1: number }
export type LineKind = 'all' | 'horizontal' | 'outer' | 'none'

export const LINE_KINDS: LineKind[] = ['all', 'horizontal', 'outer', 'none']
const MAX_CELLS = 4000

function num(value: unknown, fallback: number, low: number, high: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback
}

/** A cell as a text field reads it (alignment and runs checked like any text). */
function cleanCell(raw: unknown, base: Required<TextStyle>): Cell {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const fields = textOf({ paragraphs: source.paragraphs, style: { ...base, ...(source.style && typeof source.style === 'object' ? source.style : {}) }, align: source.align })
  const cell: Cell = { paragraphs: fields.paragraphs, style: fields.style }
  if (fields.align !== 'left') cell.align = fields.align
  if (source.fill !== undefined && source.fill !== 'none') {
    const fill = cleanPaint(source.fill, 'none')
    if (fill !== 'none') cell.fill = fill
  }
  return cell
}

/** The fields of a table, read defensively from a document; missing cells and lines are filled in. */
export function tableOf(element: Record<string, unknown>): TableFields {
  const colsRaw = Array.isArray(element.cols) ? element.cols : [element.width ?? 100]
  const cols = colsRaw.map((width) => num(width, 100, 4, 20000)).slice(0, 60)
  const rowsRaw = Array.isArray(element.rows) ? element.rows : [40]
  const rows = rowsRaw.map((height) => num(height, 40, 4, 20000)).slice(0, Math.max(1, Math.floor(MAX_CELLS / Math.max(1, cols.length))))
  const base = defaultStyle(16)
  const cellsRaw = Array.isArray(element.cells) ? element.cells : []
  const cells = rows.map((_, r) => {
    const line = Array.isArray(cellsRaw[r]) ? (cellsRaw[r] as unknown[]) : []
    return cols.map((__, c) => cleanCell(line[c], base))
  })
  const grid = (raw: unknown, height: number, width: number): number[][] =>
    Array.from({ length: height }, (_, r) => {
      const line = Array.isArray(raw) && Array.isArray(raw[r]) ? (raw[r] as unknown[]) : []
      return Array.from({ length: width }, (__, c) => num(line[c], 0, 0, 200))
    })
  return {
    cols,
    rows,
    cells,
    h: grid(element.h, rows.length + 1, cols.length),
    v: grid(element.v, rows.length, cols.length + 1),
    lineColor: safeColor(element.lineColor, '#61616f'),
    padding: num(element.padding, 8, 0, 400),
    lineHeight: num(element.lineHeight, 1.25, 0.5, 5),
  }
}

/** A cell as a text field: what layout, drawing and the cell editor take. */
export function cellText(cell: Cell, table: Pick<TableFields, 'lineHeight'>): TextFields {
  return { paragraphs: cell.paragraphs, style: cell.style, align: cell.align ?? 'left', lineHeight: table.lineHeight, letterSpacing: 0, effect: null, caps: false }
}

export type TableLayout = { xs: number[]; ys: number[]; heights: number[]; width: number; height: number }

const layouts = new WeakMap<object, { key: string; found: TableLayout }>()

/** Where columns and rows begin, and how high each row is with its text. Kept per element object, so a page of
 * many rows draws without laying out every cell again. */
export function tableLayout(table: TableFields, owner?: object, key = ''): TableLayout {
  if (owner) {
    const hit = layouts.get(owner)
    if (hit && hit.key === key) return hit.found
  }
  const xs = [0]
  for (const width of table.cols) xs.push(xs[xs.length - 1] + width)
  const heights = table.rows.map((least, r) => {
    let need = least
    table.cells[r].forEach((cell, c) => {
      const room = Math.max(1, table.cols[c] - 2 * table.padding)
      const text = layout(cellText(cell, table), room).height
      need = Math.max(need, text + 2 * table.padding)
    })
    return need
  })
  const ys = [0]
  for (const height of heights) ys.push(ys[ys.length - 1] + height)
  const found = { xs, ys, heights, width: xs[xs.length - 1], height: ys[ys.length - 1] }
  if (owner) layouts.set(owner, { key, found })
  return found
}

export function tableReady(table: TableFields): boolean {
  return table.cells.every((line) => line.every((cell) => textReady(cellText(cell, table))))
}

export function tableFonts(table: TableFields): ReturnType<typeof fontsOf> {
  return table.cells.flatMap((line) => line.flatMap((cell) => fontsOf(cellText(cell, table))))
}

/** The table into its box (0, 0, width, height): fills, texts, then the lines over them. */
export function drawTable(ctx: CanvasRenderingContext2D, element: Element, skip?: { r: number; c: number }): void {
  const table = tableOf(element)
  const grid = tableLayout(table, element, String(assetsVersion()))
  table.cells.forEach((line, r) => {
    line.forEach((cell, c) => {
      const box = { x: grid.xs[c], y: grid.ys[r], width: table.cols[c], height: grid.heights[r] }
      if (cell.fill) {
        const paint = canvasPaint(ctx, cell.fill, box)
        if (paint) {
          ctx.fillStyle = paint
          ctx.fillRect(box.x, box.y, box.width, box.height)
        }
      }
      const fields = cellText(cell, table)
      if ((skip && skip.r === r && skip.c === c) || !textReady(fields)) return
      ctx.save()
      ctx.beginPath()
      ctx.rect(box.x, box.y, box.width, box.height)
      ctx.clip()
      ctx.translate(box.x + table.padding, box.y + table.padding)
      const room = Math.max(1, box.width - 2 * table.padding)
      drawText(ctx, fields, room, Math.max(1, box.height - 2 * table.padding))
      ctx.restore()
    })
  })
  ctx.save()
  ctx.strokeStyle = table.lineColor
  ctx.lineCap = 'square'
  table.h.forEach((line, r) => {
    line.forEach((width, c) => {
      if (!width) return
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(grid.xs[c], grid.ys[r])
      ctx.lineTo(grid.xs[c + 1], grid.ys[r])
      ctx.stroke()
    })
  })
  table.v.forEach((line, r) => {
    line.forEach((width, c) => {
      if (!width) return
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(grid.xs[c], grid.ys[r])
      ctx.lineTo(grid.xs[c], grid.ys[r + 1])
      ctx.stroke()
    })
  })
  ctx.restore()
}

// ---- Changing a table (every function returns new fields) -----------------------------------------------------------

function blankCell(like: Cell): Cell {
  return { paragraphs: [{ runs: [] }], style: { ...like.style }, ...(like.align ? { align: like.align } : {}), ...(like.fill ? { fill: like.fill } : {}) }
}

/** An empty table of ``rows`` × ``cols`` cells over ``width``, every line 1 px. */
export function newTableFields(rows: number, cols: number, width: number, size: number): TableFields {
  const style = defaultStyle(size)
  const padding = Math.max(4, Math.round(size * 0.5))
  return {
    cols: Array.from({ length: cols }, () => width / cols),
    rows: Array.from({ length: rows }, () => Math.round(size * 1.25 + 2 * padding)),
    cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ paragraphs: [{ runs: [] }], style: { ...style } }))),
    h: Array.from({ length: rows + 1 }, () => Array.from({ length: cols }, () => 1)),
    v: Array.from({ length: rows }, () => Array.from({ length: cols + 1 }, () => 1)),
    lineColor: '#61616f',
    padding,
    lineHeight: 1.25,
  }
}

/** A new row above (``at``) or below (``at + 1``) an existing one; it copies the formatting of its neighbour. */
export function insertRow(table: TableFields, at: number): TableFields {
  const from = Math.min(Math.max(0, at === table.rows.length ? at - 1 : at), table.rows.length - 1)
  const rows = [...table.rows]
  rows.splice(at, 0, table.rows[from])
  const cells = [...table.cells]
  cells.splice(at, 0, table.cells[from].map(blankCell))
  // The edge between the new row and its neighbour copies an inner edge; the outline stays where it was.
  const h = [...table.h]
  const inner = table.h[Math.min(Math.max(at, 1), Math.max(1, table.rows.length - 1))] ?? table.h[at]
  h.splice(at === table.rows.length ? at : at + 1, 0, [...inner])
  const v = [...table.v]
  v.splice(at, 0, [...table.v[from]])
  return { ...table, rows, cells, h, v }
}

/** A new column left (``at``) or right (``at + 1``) of an existing one, as wide as its neighbour; the table keeps its width. */
export function insertCol(table: TableFields, at: number): TableFields {
  const from = Math.min(Math.max(0, at === table.cols.length ? at - 1 : at), table.cols.length - 1)
  const cols = [...table.cols]
  cols.splice(at, 0, table.cols[from])
  const cells = table.cells.map((line) => {
    const next = [...line]
    next.splice(at, 0, blankCell(line[from]))
    return next
  })
  const h = table.h.map((line) => {
    const next = [...line]
    next.splice(at, 0, line[from])
    return next
  })
  const v = table.v.map((line) => {
    const next = [...line]
    const inner = line[Math.min(Math.max(at, 1), Math.max(1, table.cols.length - 1))] ?? line[at]
    next.splice(at === table.cols.length ? at : at + 1, 0, inner)
    return next
  })
  // The table keeps its width: the columns make room for the new one.
  const before = table.cols.reduce((sum, one) => sum + one, 0)
  const after = cols.reduce((sum, one) => sum + one, 0)
  const fit = after > 0 ? before / after : 1
  return { ...table, cols: cols.map((one) => one * fit), cells, h, v }
}

/** The rows from ``r0`` to ``r1`` away; ``null`` when none is left. */
export function deleteRows(table: TableFields, r0: number, r1: number): TableFields | null {
  const count = r1 - r0 + 1
  if (count >= table.rows.length) return null
  const keep = (_: unknown, index: number) => index < r0 || index > r1
  const h = table.h.filter((_, index) => index <= r0 || index > r1 + 1)
  return { ...table, rows: table.rows.filter(keep), cells: table.cells.filter(keep), h, v: table.v.filter(keep) }
}

/** The columns from ``c0`` to ``c1`` away; ``null`` when none is left. */
export function deleteCols(table: TableFields, c0: number, c1: number): TableFields | null {
  const count = c1 - c0 + 1
  if (count >= table.cols.length) return null
  const keep = (_: unknown, index: number) => index < c0 || index > c1
  return {
    ...table,
    cols: table.cols.filter(keep),
    cells: table.cells.map((line) => line.filter(keep)),
    h: table.h.map((line) => line.filter(keep)),
    v: table.v.map((line) => line.filter((_, index) => index <= c0 || index > c1 + 1)),
  }
}

export function cellsIn(range: CellRange): { r: number; c: number }[] {
  const out: { r: number; c: number }[] = []
  for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) out.push({ r, c })
  return out
}

/** A change to every cell of a range (fill, font, alignment); the other cells stay as they are. */
export function patchCells(table: TableFields, range: CellRange, change: (cell: Cell) => Cell): TableFields {
  return {
    ...table,
    cells: table.cells.map((line, r) => line.map((cell, c) => (r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1 ? change(cell) : cell))),
  }
}

/** "Linien" for a range: every edge, only horizontal ones, only the outline, or none. */
export function setLines(table: TableFields, range: CellRange, kind: LineKind, width: number): TableFields {
  const h = table.h.map((line) => [...line])
  const v = table.v.map((line) => [...line])
  for (let r = range.r0; r <= range.r1 + 1; r++) {
    for (let c = range.c0; c <= range.c1; c++) {
      const outer = r === range.r0 || r === range.r1 + 1
      h[r][c] = kind === 'none' ? 0 : kind === 'outer' && !outer ? 0 : width
    }
  }
  for (let r = range.r0; r <= range.r1; r++) {
    for (let c = range.c0; c <= range.c1 + 1; c++) {
      const outer = c === range.c0 || c === range.c1 + 1
      v[r][c] = kind === 'all' || (kind === 'outer' && outer) ? width : 0
    }
  }
  return { ...table, h, v }
}

/** The kind of lines a range has now, and their width; ``null`` when it is none of the four. */
export function linesOf(table: TableFields, range: CellRange): { kind: LineKind | null; width: number } {
  let width = 0
  for (let r = range.r0; r <= range.r1 + 1; r++) for (let c = range.c0; c <= range.c1; c++) width = Math.max(width, table.h[r][c])
  for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1 + 1; c++) width = Math.max(width, table.v[r][c])
  if (!width) return { kind: 'none', width: 1 }
  for (const kind of ['all', 'horizontal', 'outer'] as const) {
    const made = setLines(table, range, kind, width)
    if (JSON.stringify(made.h) === JSON.stringify(table.h) && JSON.stringify(made.v) === JSON.stringify(table.v)) return { kind, width }
  }
  return { kind: null, width }
}

/** A table from rows of plain texts (pasted from a spreadsheet or a page), as long and wide as the longest row. */
export function tableFromTexts(texts: string[][], width: number, size: number): TableFields | null {
  const rows = texts.filter((line) => line.length).slice(0, 500)
  const cols = Math.min(60, Math.max(0, ...rows.map((line) => line.length)))
  if (!rows.length || !cols) return null
  const made = newTableFields(rows.length, cols, width, size)
  made.cells = made.cells.map((line, r) =>
    line.map((cell, c) => {
      const text = (rows[r][c] ?? '').replace(/\r\n?/g, '\n')
      return { ...cell, paragraphs: text ? text.split('\n').map((part) => ({ runs: part ? [{ text: part }] : [] })) : [{ runs: [] }] }
    }),
  )
  return made
}

/** Rows of cell texts from the clipboard: an HTML table (spreadsheets, pages) or text with tabs (Excel,
 * Numbers). Only the text comes along, never the formatting or markup. ``null`` when it is no table. */
export function clipboardTable(html: string, plain: string): string[][] | null {
  if (html && /<table[\s>]/i.test(html) && typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(html, 'text/html')
    const table = parsed.querySelector('table')
    if (table) {
      const rows = Array.from(table.querySelectorAll('tr')).map((row) =>
        Array.from(row.querySelectorAll('td, th')).map((cell) => {
          cell.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
          return (cell.textContent ?? '').replace(/\u00a0/g, ' ')
        }),
      )
      const filled = rows.filter((row) => row.length)
      if (filled.length) return filled
    }
  }
  if (plain.includes('\t')) {
    const lines = plain.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
    return lines.map((line) => line.split('\t'))
  }
  return null
}

/** The cell at a point of the table's own box, or ``null`` outside. */
export function cellAt(grid: TableLayout, x: number, y: number): { r: number; c: number } | null {
  if (x < 0 || y < 0 || x > grid.width || y > grid.height) return null
  let c = grid.xs.findIndex((edge, index) => index > 0 && x <= edge) - 1
  let r = grid.ys.findIndex((edge, index) => index > 0 && y <= edge) - 1
  if (c < 0) c = grid.xs.length - 2
  if (r < 0) r = grid.ys.length - 2
  return { r: Math.max(0, r), c: Math.max(0, c) }
}

export function normalRange(a: { r: number; c: number }, b: { r: number; c: number }): CellRange {
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) }
}

/** What a range is: a whole row, a whole column or some cells. */
export function rangeKind(table: Pick<TableFields, 'rows' | 'cols'>, range: CellRange): 'row' | 'col' | 'cells' {
  const fullRow = range.c0 === 0 && range.c1 === table.cols.length - 1
  const fullCol = range.r0 === 0 && range.r1 === table.rows.length - 1
  if (range.r0 === range.r1 && fullRow) return 'row'
  if (range.c0 === range.c1 && fullCol) return 'col'
  return 'cells'
}

/** The element with new table fields, its box as large as the table. */
export function withTable(element: Element, table: TableFields): Element {
  const grid = tableLayout(table)
  return { ...element, ...table, width: grid.width, height: grid.height }
}

/** The table at a new size: columns and least row heights in proportion (the handles). */
export function scaledTable(element: Element, width: number, height: number): Element {
  const table = tableOf(element)
  const sx = element.width ? width / element.width : 1
  const sy = element.height ? height / element.height : 1
  return withTable(element, { ...table, cols: table.cols.map((one) => one * sx), rows: table.rows.map((one) => Math.max(4, one * sy)) })
}
