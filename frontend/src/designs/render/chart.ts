/**
 * Diagrams (element ``chart``): columns, bars, stacked ones, lines, areas, pie, donut, progress bar and ring, scatter.
 * Everything a chart needs stands in the element (``chart``: kind, labels, series with name, colour and values, the
 * options), so documents stay self-contained. Drawn with canvas primitives inside the element's box; text and lines
 * grow with the box (their sizes are hundredths of its shorter side), so exports are as sharp as the page.
 *
 * The geometry (layout, scales, bars, slices, points) and the data table (grid, pasting from a spreadsheet) are pure
 * functions the tests and the properties share; ``drawChart`` puts them on the canvas.
 */
import type { Element } from '../model'
import { fontReady, fontString } from './assets'
import { safeColor } from './paint'

export const CHART_KINDS = ['column', 'stacked', 'bar', 'barStacked', 'line', 'area', 'pie', 'donut', 'progressBar', 'progressRing', 'scatter'] as const
export type ChartKind = (typeof CHART_KINDS)[number]

const PROGRESS: readonly ChartKind[] = ['progressBar', 'progressRing']
const STACKED: readonly ChartKind[] = ['stacked', 'barStacked']
const HORIZONTAL: readonly ChartKind[] = ['bar', 'barStacked']
const CATEGORY: readonly ChartKind[] = ['column', 'stacked', 'bar', 'barStacked', 'line', 'area']

export const isProgress = (kind: ChartKind) => PROGRESS.includes(kind)
export const isStacked = (kind: ChartKind) => STACKED.includes(kind)
export const isHorizontal = (kind: ChartKind) => HORIZONTAL.includes(kind)
export const isRound = (kind: ChartKind) => kind === 'pie' || kind === 'donut'

/** The colours a new series takes, in turn: nexdesign's lime family and neutral greys. */
export const CHART_PALETTE = ['#84cc16', '#1f2430', '#bef264', '#8b92a1', '#3f6212', '#d4d4dc', '#65a30d', '#4b5563']

export const MAX_ROWS = 50
export const MAX_SERIES = 12

export type Series = { name: string; color: string; values: (number | null)[] }

export type ChartFields = {
  kind: ChartKind
  labels: string[]
  series: Series[]
  /** The colours of the slices of a pie or a donut, one per label. */
  slices: string[]
  /** Progress bar and ring: 0 to 100 (per cent). */
  value: number
  legend: boolean
  showValues: boolean
  grid: boolean
  axes: boolean
  font: string
  textColor: string
  /** Text size in hundredths of the box's shorter side. */
  textSize: number
  /** Rounding of bars and of progress: 0 square, 1 fully round. */
  radius: number
  /** The hole of a donut or a progress ring, a part of the radius (0.2 to 0.9). */
  hole: number
  /** Width of lines in hundredths of the box's shorter side. */
  lineWidth: number
  dots: boolean
  /** The colour of the empty part of a progress bar or ring. */
  track: string
  /** How numbers are written (decimal comma or point): the language the chart was made in. */
  locale: string
  /** Written before every value on the axis and over the bars ("€", "CHF"); empty: nothing. */
  prefix: string
  /** Written after every value ("%", "km", "€"); empty: nothing. */
  suffix: string
}

export const CHART_DEFAULTS = {
  legend: true,
  showValues: false,
  grid: true,
  axes: true,
  font: 'Inter',
  textColor: '#1f2430',
  textSize: 4.5,
  radius: 0.25,
  hole: 0.55,
  lineWidth: 1,
  dots: true,
  track: '#e4e4ea',
  locale: 'de',
  prefix: '',
  suffix: '',
}

/** The longest unit a chart takes before or after its values. */
export const MAX_UNIT = 12

/** A unit as the chart keeps it: text, at most ``MAX_UNIT`` characters, line breaks and tabs as spaces. */
export function unitText(value: unknown): string {
  return typeof value === 'string' ? [...value.replace(/[\t\r\n]+/g, ' ')].slice(0, MAX_UNIT).join('') : ''
}

const finite = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))

export function paletteColor(index: number): string {
  return CHART_PALETTE[((index % CHART_PALETTE.length) + CHART_PALETTE.length) % CHART_PALETTE.length]
}

/** A chart's fields as the element keeps them, checked, with defaults for what is missing. */
export function chartOf(element: Element): ChartFields {
  const raw = (element.chart && typeof element.chart === 'object' ? element.chart : {}) as Record<string, unknown>
  const kind = (CHART_KINDS as readonly string[]).includes(String(raw.kind)) ? (raw.kind as ChartKind) : 'column'
  const labels = Array.isArray(raw.labels) ? raw.labels.slice(0, MAX_ROWS).map((one) => String(one ?? '')) : []
  const series = (Array.isArray(raw.series) ? raw.series : []).slice(0, MAX_SERIES).map((one, index) => {
    const s = (one && typeof one === 'object' ? one : {}) as Record<string, unknown>
    const values = Array.isArray(s.values) ? s.values : []
    return {
      name: String(s.name ?? ''),
      color: safeColor(s.color, paletteColor(index)),
      values: labels.map((_, at) => (typeof values[at] === 'number' && Number.isFinite(values[at]) ? (values[at] as number) : null)),
    }
  })
  const slices = Array.isArray(raw.slices) ? raw.slices : []
  return {
    kind,
    labels,
    series,
    slices: labels.map((_, index) => safeColor(slices[index], paletteColor(index))),
    value: progressValue(finite(raw.value, 0)),
    legend: typeof raw.legend === 'boolean' ? raw.legend : CHART_DEFAULTS.legend,
    showValues: typeof raw.showValues === 'boolean' ? raw.showValues : CHART_DEFAULTS.showValues,
    grid: typeof raw.grid === 'boolean' ? raw.grid : CHART_DEFAULTS.grid,
    axes: typeof raw.axes === 'boolean' ? raw.axes : CHART_DEFAULTS.axes,
    font: typeof raw.font === 'string' && raw.font ? raw.font : CHART_DEFAULTS.font,
    textColor: safeColor(raw.textColor, CHART_DEFAULTS.textColor),
    textSize: clamp(finite(raw.textSize, CHART_DEFAULTS.textSize), 1, 30),
    radius: clamp(finite(raw.radius, CHART_DEFAULTS.radius), 0, 1),
    hole: clamp(finite(raw.hole, CHART_DEFAULTS.hole), 0.2, 0.9),
    lineWidth: clamp(finite(raw.lineWidth, CHART_DEFAULTS.lineWidth), 0.1, 10),
    dots: typeof raw.dots === 'boolean' ? raw.dots : CHART_DEFAULTS.dots,
    track: safeColor(raw.track, CHART_DEFAULTS.track),
    locale: raw.locale === 'en' ? 'en' : 'de',
    prefix: unitText(raw.prefix),
    suffix: unitText(raw.suffix),
  }
}

/** A progress value as it is drawn: 0 to 100. */
export function progressValue(value: number): number {
  return Number.isFinite(value) ? clamp(value, 0, 100) : 0
}

/** The kinds a chart may switch to with its data: progress among itself; pie and donut with one series; scatter when
 * every label is a number. */
export function kindsFor(fields: Pick<ChartFields, 'kind' | 'labels' | 'series'>): ChartKind[] {
  if (isProgress(fields.kind)) return [...PROGRESS]
  const kinds: ChartKind[] = [...CATEGORY]
  if (fields.series.length === 1) kinds.push('pie', 'donut')
  if (fields.labels.length && fields.labels.every((label) => chartNumber(label) !== null)) kinds.push('scatter')
  return kinds
}

// ---- Numbers ----------------------------------------------------------------------------------------------------------

/** Which sign is the decimal one in a block of numbers: ``comma`` ("1.234,5"), ``point`` ("1,234.5") or ``guess``. */
export type NumberStyle = 'comma' | 'point' | 'guess'

const plainCell = (text: string) => String(text).replace(/[\s\u00a0\u202f]/g, '').replace(/[%\u20ac$\u00a3\u00a5]/g, '').replace(/^\+/, '').replace(/\u2212/g, '-')

/**
 * The decimal sign of a block of cells, read from the cells that tell: both signs in one cell (the last is the decimal
 * one), or a sign not followed by exactly three digits ("12,5", "0.25"). When no cell tells ("1.350" alone), the
 * chart's language decides: German writes a decimal comma.
 */
export function numberStyle(cells: string[], locale: string): NumberStyle {
  for (const cell of cells.map(plainCell)) {
    const comma = cell.lastIndexOf(',')
    const point = cell.lastIndexOf('.')
    if (comma >= 0 && point >= 0) return comma > point ? 'comma' : 'point'
  }
  for (const cell of cells.map(plainCell)) {
    if (/,(\d{0,2}|\d{4,})$/.test(cell)) return 'comma'
    if (/\.(\d{0,2}|\d{4,})$/.test(cell)) return 'point'
  }
  return locale === 'en' ? 'point' : 'comma'
}

/**
 * A number as a spreadsheet hands it over: "1.234,5" and "1,234.5" and "12 %" and "€ 3,50". With a ``style`` the
 * other sign groups thousands; without one, the last of both signs is the decimal one, a comma alone is a decimal
 * comma, points alone are thousands when they group.
 */
export function chartNumber(text: string, style: NumberStyle = 'guess'): number | null {
  let clean = plainCell(text)
  if (!clean) return null
  const comma = clean.lastIndexOf(',')
  const point = clean.lastIndexOf('.')
  if (style === 'comma') clean = clean.replace(/\./g, '').replace(',', '.')
  else if (style === 'point') clean = clean.replace(/,/g, '')
  else if (comma >= 0 && point >= 0) {
    if (comma > point) clean = clean.replace(/\./g, '').replace(',', '.')
    else clean = clean.replace(/,/g, '')
  } else if (comma >= 0) {
    clean = /^-?\d{1,3}(,\d{3}){2,}$/.test(clean) ? clean.replace(/,/g, '') : clean.replace(',', '.')
  } else if (point >= 0 && /^-?\d{1,3}(\.\d{3}){2,}$/.test(clean)) {
    clean = clean.replace(/\./g, '')
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return null
  const value = Number(clean)
  return Number.isFinite(value) ? value : null
}

const formats = new Map<string, Intl.NumberFormat>()
function format(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options)
  let one = formats.get(key)
  if (!one) {
    one = new Intl.NumberFormat(locale, options)
    formats.set(key, one)
  }
  return one
}

/** A value for the chart and the data table: up to two places, no grouping in the table. */
export function formatValue(value: number, locale: string, grouping = true): string {
  return format(locale, { maximumFractionDigits: 2, useGrouping: grouping }).format(value)
}

const NBSP = '\u00a0'

/**
 * A value with the chart's unit. A space (that never breaks) goes between unit and number where it is written so:
 * after a prefix ending in a letter ("CHF 12"), before a suffix starting with a letter or digit ("12 km"), and in
 * German before a sign after the number ("12 %", "12 €"; not "12°"). A space typed at that end is kept as typed.
 */
export function withUnit(number: string, fields: Pick<ChartFields, 'prefix' | 'suffix' | 'locale'>): string {
  const { prefix, suffix } = fields
  let text = number
  if (prefix) text = prefix + (/\s$/.test(prefix) || !/\p{L}$/u.test(prefix) ? '' : NBSP) + text
  if (suffix) {
    const spaced = /^\s/.test(suffix) || /^°$/.test(suffix) ? false : /^[\p{L}\p{N}]/u.test(suffix) || fields.locale !== 'en'
    text += (spaced ? NBSP : '') + suffix
  }
  return text
}

/** A value as the chart writes it on its axis and over its bars: the number in the chart's language, with its unit. */
export function valueText(value: number, fields: Pick<ChartFields, 'prefix' | 'suffix' | 'locale'>): string {
  return withUnit(formatValue(value, fields.locale), fields)
}

function formatShare(share: number, locale: string): string {
  return format(locale, { style: 'percent', maximumFractionDigits: 0 }).format(share)
}

// ---- The data table ----------------------------------------------------------------------------------------------------

/** Rows of cells from pasted text: tabs (a spreadsheet), else semicolons; a last empty line is left out. */
export function parsePasted(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  const tabs = lines.some((line) => line.includes('\t'))
  const semicolons = !tabs && lines.some((line) => line.includes(';'))
  return lines.map((line) => (tabs ? line.split('\t') : semicolons ? line.split(';') : [line]).map((cell) => cell.trim().replace(/^"(.*)"$/, '$1')))
}

// ---- CSV files ---------------------------------------------------------------------------------------------------------

/** The signs a CSV file may part its cells with, in the order they win a tie (German spreadsheets write semicolons). */
export const CSV_DELIMITERS = [';', '\t', ',', '|'] as const

/** How often ``delimiter`` parts each of the first lines (outside quotes); a line break inside quotes stays in its line. */
function delimiterCounts(text: string, delimiter: string, lines = 20): number[] {
  const counts: number[] = []
  let count = 0
  let quoted = false
  for (let at = 0; at < text.length && counts.length < lines; at++) {
    const char = text[at]
    if (char === '"') quoted = !quoted
    else if (!quoted && char === delimiter) count++
    else if (!quoted && char === '\n') {
      counts.push(count)
      count = 0
    }
  }
  if (counts.length < lines && text) counts.push(count)
  return counts
}

/**
 * The sign that parts the cells of a CSV file: the one that parts every line into the same number of cells (most
 * lines, if a few differ), the more cells the better; on a tie the earlier in ``CSV_DELIMITERS``. A file without any
 * is one column.
 */
export function csvDelimiter(text: string): string {
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '')
  let best = { delimiter: ';', score: 0 }
  for (const delimiter of CSV_DELIMITERS) {
    const counts = delimiterCounts(clean, delimiter)
    if (!counts.length) continue
    const tally = new Map<number, number>()
    for (const count of counts) tally.set(count, (tally.get(count) ?? 0) + 1)
    const [cells, lines] = [...tally.entries()].filter(([count]) => count > 0).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0]
    // Lines that agree count most; more cells break a tie between two signs that part every line.
    const score = cells > 0 ? (lines / counts.length) * 1000 + Math.min(cells, 99) : 0
    if (score > best.score) best = { delimiter, score }
  }
  return best.delimiter
}

/**
 * Rows of cells from the text of a CSV file (RFC 4180: cells in double quotes may hold the delimiter, line breaks and
 * doubled quotes). The delimiter is found with ``csvDelimiter``; a byte order mark and empty lines at the end go.
 */
export function parseCsv(text: string, delimiter = csvDelimiter(text)): string[][] {
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let at = 0; at < clean.length; at++) {
    const char = clean[at]
    if (quoted) {
      if (char === '"' && clean[at + 1] === '"') {
        cell += '"'
        at++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (char === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (char === '\n') {
      row.push(cell.trim())
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell || row.length) {
    row.push(cell.trim())
    rows.push(row)
  }
  while (rows.length && rows[rows.length - 1].every((one) => !one)) rows.pop()
  return rows
}

/** The text of a CSV file's bytes: UTF-8, else Windows-1252 (what Excel writes in Germany without asking). */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** The largest CSV file a chart reads (a chart holds 50 rows and 12 series; more is not a chart's table). */
export const MAX_CSV_BYTES = 2 * 1024 * 1024

/** The rows of a CSV file for the table, or why not: too big, or no cells. */
export async function readCsvFile(file: Blob): Promise<{ rows: string[][]; cut: boolean } | 'tooBig' | 'empty'> {
  if (file.size > MAX_CSV_BYTES) return 'tooBig'
  const rows = parseCsv(decodeCsv(new Uint8Array(await file.arrayBuffer())))
  if (!rows.some((row) => row.some(Boolean))) return 'empty'
  return { rows, cut: rows.length > MAX_ROWS + 1 || rows.some((row) => row.length > MAX_SERIES + 1) }
}

/** A cell's unit: what stands before and after the number ("€ 3,50", "12 km", "45 %"), without the spaces. */
function cellUnit(cell: string): { prefix: string; suffix: string } | null {
  const found = /^([^\d+\-\u2212.,]*?)\s*([+\-\u2212]?[\d.,\s\u00a0\u202f]*\d)\s*([^\d]*)$/u.exec(cell.trim())
  if (!found) return null
  return { prefix: found[1].trim(), suffix: found[3].trim() }
}

/**
 * The unit all filled value cells of a grid share ("12 km", "3 km"), or null when they have none or differ. Only
 * units of up to ``MAX_UNIT`` characters without digits count.
 */
export function gridUnit(grid: string[][]): { prefix: string; suffix: string } | null {
  const cells = grid.slice(1).flatMap((row) => row.slice(1)).map((cell) => cell.trim()).filter(Boolean)
  if (!cells.length) return null
  let unit: { prefix: string; suffix: string } | null = null
  for (const cell of cells) {
    const one = cellUnit(cell)
    if (!one) return null
    if (unit && (unit.prefix !== one.prefix || unit.suffix !== one.suffix)) return null
    unit = one
  }
  if (!unit || (!unit.prefix && !unit.suffix) || unit.prefix.length > MAX_UNIT || unit.suffix.length > MAX_UNIT) return null
  return unit
}

/** A cell without the grid's unit, so "12 km" reads as 12. */
function withoutUnit(cell: string, unit: { prefix: string; suffix: string } | null): string {
  let text = cell.trim()
  if (!unit || !text) return text
  if (unit.prefix && text.startsWith(unit.prefix)) text = text.slice(unit.prefix.length)
  if (unit.suffix && text.endsWith(unit.suffix)) text = text.slice(0, text.length - unit.suffix.length)
  return text.trim()
}

/** The data as a grid: the first row the series' names (its first cell empty), then a row per label. */
export function toGrid(fields: Pick<ChartFields, 'labels' | 'series' | 'locale'>): string[][] {
  const head = ['', ...fields.series.map((one) => one.name)]
  return [head, ...fields.labels.map((label, r) => [label, ...fields.series.map((one) => (one.values[r] === null || one.values[r] === undefined ? '' : formatValue(one.values[r] as number, fields.locale, false)))])]
}

/** Labels and series back from a grid; empty rows at the end and empty series at the right fall away, one row and one
 * series stay. Colours stay with their series, new ones take the palette's next. */
export function fromGrid(grid: string[][], before: Pick<ChartFields, 'series' | 'locale'>): Pick<ChartFields, 'labels' | 'series'> {
  const width = Math.min(MAX_SERIES + 1, Math.max(2, ...grid.map((row) => row.length)))
  const rows = grid.slice(1, MAX_ROWS + 1).map((row) => Array.from({ length: width }, (_, c) => (row[c] ?? '').trim()))
  while (rows.length > 1 && rows[rows.length - 1].every((cell) => !cell)) rows.pop()
  if (!rows.length) rows.push(Array.from({ length: width }, () => ''))
  const head = Array.from({ length: width }, (_, c) => (grid[0]?.[c] ?? '').trim())
  const unit = gridUnit([head, ...rows])
  const style = numberStyle(rows.flatMap((row) => row.slice(1).map((cell) => withoutUnit(cell, unit))), before.locale)
  let count = width - 1
  while (count > 1 && !head[count] && rows.every((row) => !row[count])) count--
  const series = Array.from({ length: count }, (_, s) => ({
    name: head[s + 1],
    color: before.series[s]?.color ?? paletteColor(s),
    values: rows.map((row) => chartNumber(withoutUnit(row[s + 1], unit), style)),
  }))
  return { labels: rows.map((row) => row[0]), series }
}

/** Pasted cells put into the grid from the cell (r, c) on, the grid growing as needed (within its bounds). Pasting
 * into the corner replaces the whole table. */
export function pasteGrid(grid: string[][], r: number, c: number, pasted: string[][]): string[][] {
  if (r === 0 && c === 0) return pasted.map((row) => [...row])
  const rows = Math.min(MAX_ROWS + 1, Math.max(grid.length, r + pasted.length))
  const cols = Math.min(MAX_SERIES + 1, Math.max(...grid.map((row) => row.length), c + Math.max(...pasted.map((row) => row.length))))
  const out = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => grid[y]?.[x] ?? ''))
  pasted.forEach((row, y) =>
    row.forEach((cell, x) => {
      if (r + y < rows && c + x < cols) out[r + y][c + x] = cell
    }),
  )
  return out
}

// ---- Example data ------------------------------------------------------------------------------------------------------

export type ChartWords = { categories: string[]; series: string[]; parts: string[]; locale: string }

/** A chart of the side part: its kind and how many series its example has. */
export type ChartPreset = { id: string; kind: ChartKind; series: number; words: string[] }

export const CHART_PRESETS: ChartPreset[] = [
  { id: 'column', kind: 'column', series: 1, words: ['säulen', 'säulendiagramm', 'column', 'column chart', 'balken', 'bar'] },
  { id: 'grouped', kind: 'column', series: 2, words: ['gruppiert', 'gruppierte säulen', 'grouped', 'clustered', 'column'] },
  { id: 'stacked', kind: 'stacked', series: 2, words: ['gestapelt', 'gestapelte säulen', 'stacked', 'column'] },
  { id: 'bar', kind: 'bar', series: 1, words: ['balken', 'balkendiagramm', 'bar', 'bar chart', 'horizontal'] },
  { id: 'barStacked', kind: 'barStacked', series: 2, words: ['gestapelt', 'gestapelte balken', 'stacked', 'bar'] },
  { id: 'line', kind: 'line', series: 1, words: ['linie', 'liniendiagramm', 'line', 'line chart', 'verlauf', 'trend'] },
  { id: 'lines', kind: 'line', series: 2, words: ['linien', 'mehrere linien', 'lines', 'multi line', 'trend'] },
  { id: 'area', kind: 'area', series: 2, words: ['fläche', 'flächendiagramm', 'area', 'area chart'] },
  { id: 'pie', kind: 'pie', series: 1, words: ['torte', 'tortendiagramm', 'kreisdiagramm', 'kuchen', 'pie', 'pie chart'] },
  { id: 'donut', kind: 'donut', series: 1, words: ['ring', 'ringdiagramm', 'donut', 'doughnut'] },
  { id: 'progressBar', kind: 'progressBar', series: 0, words: ['fortschritt', 'fortschrittsbalken', 'progress', 'progress bar', 'prozent', 'percent'] },
  { id: 'progressRing', kind: 'progressRing', series: 0, words: ['fortschritt', 'fortschrittsring', 'progress', 'progress ring', 'prozent', 'percent'] },
  { id: 'scatter', kind: 'scatter', series: 2, words: ['streu', 'streudiagramm', 'punkte', 'scatter', 'scatter plot', 'dots'] },
]

const EXAMPLE = [
  [12, 19, 15, 24],
  [8, 11, 14, 17],
]
const SCATTER = [
  [2.1, 3.4, 3.0, 4.8, 5.2, 6.1],
  [1.2, 2.0, 2.9, 2.7, 3.8, 4.1],
]

/** A preset's chart with example data in the given words (four quarters and two series, or the parts of a whole). */
export function exampleChart(preset: ChartPreset, words: ChartWords): ChartFields {
  const base = { ...CHART_DEFAULTS, locale: words.locale === 'en' ? 'en' : 'de', kind: preset.kind, slices: [] as string[], value: 0 }
  if (isProgress(preset.kind)) return { ...base, labels: [], series: [], value: 72, legend: false, showValues: true, radius: 1, hole: preset.kind === 'progressRing' ? 0.72 : base.hole }
  if (isRound(preset.kind)) {
    const labels = words.parts.slice(0, 4)
    return { ...base, labels, series: [{ name: words.series[0], color: paletteColor(0), values: [40, 25, 20, 15] }], slices: labels.map((_, index) => paletteColor(index)), showValues: true, grid: false }
  }
  if (preset.kind === 'scatter') {
    const labels = ['1', '2', '3', '4', '5', '6']
    return { ...base, labels, series: SCATTER.slice(0, preset.series).map((values, s) => ({ name: words.series[s], color: paletteColor(s), values })) }
  }
  const labels = words.categories.slice(0, 4)
  const series = EXAMPLE.slice(0, Math.max(1, preset.series)).map((values, s) => ({ name: words.series[s], color: paletteColor(s), values: [...values] }))
  return { ...base, labels, series, legend: series.length > 1 }
}

// ---- Geometry ----------------------------------------------------------------------------------------------------------

export type Box = { x: number; y: number; width: number; height: number }
export type Measure = (text: string, size: number) => number
export type Scale = { min: number; max: number; step: number; ticks: number[] }

/** Round steps around a range: 1, 2, 2.5 or 5 times a power of ten; a flat range gets room. */
export function niceScale(lo: number, hi: number, count = 5): Scale {
  let min = Math.min(lo, hi)
  let max = Math.max(lo, hi)
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0
    max = 1
  }
  if (min === max) {
    if (min === 0) max = 1
    else if (min > 0) min = 0
    else max = 0
  }
  const rough = (max - min) / Math.max(1, count)
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const norm = rough / magnitude
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * magnitude
  const first = Math.floor(min / step + 1e-9) * step
  const last = Math.ceil(max / step - 1e-9) * step
  const ticks: number[] = []
  for (let value = first; value <= last + step / 2; value += step) ticks.push(Number(value.toPrecision(12)))
  return { min: ticks[0], max: ticks[ticks.length - 1], step, ticks }
}

/** The sums per label of the positive and of the negative values (stacked kinds). */
export function stackSums(series: Series[], count: number): { positive: number[]; negative: number[] } {
  const positive = Array.from({ length: count }, () => 0)
  const negative = Array.from({ length: count }, () => 0)
  for (const one of series) {
    one.values.forEach((value, index) => {
      if (value === null || index >= count) return
      if (value >= 0) positive[index] += value
      else negative[index] += value
    })
  }
  return { positive, negative }
}

/** The value axis: from the smallest to the largest value (or sum, stacked), always with zero. */
export function valueScale(fields: Pick<ChartFields, 'kind' | 'labels' | 'series'>): Scale {
  let lo = 0
  let hi = 0
  if (isStacked(fields.kind)) {
    const sums = stackSums(fields.series, fields.labels.length)
    lo = Math.min(0, ...sums.negative)
    hi = Math.max(0, ...sums.positive)
  } else {
    for (const one of fields.series) for (const value of one.values) if (value !== null) {
      lo = Math.min(lo, value)
      hi = Math.max(hi, value)
    }
  }
  return niceScale(lo, hi)
}

/** Where a value stands along an axis from ``start`` (the scale's minimum) to ``end`` (its maximum). */
export function along(scale: Scale, value: number, start: number, end: number): number {
  return start + ((value - scale.min) / (scale.max - scale.min || 1)) * (end - start)
}

export type LegendItem = { name: string; color: string; x: number; y: number }

export type Layout = { size: number; legend: LegendItem[]; legendHeight: number; plot: Box }

/** The text size of a chart in its box. */
export function chartSize(fields: Pick<ChartFields, 'textSize'>, width: number, height: number): number {
  return Math.max(1, (fields.textSize * Math.min(width, height)) / 100)
}

/** The size of a chart's main text as drawn: progress kinds size it from their bar or ring. */
export function chartTextPx(fields: Pick<ChartFields, 'kind' | 'textSize'>, width: number, height: number): number {
  const k = fields.textSize / CHART_DEFAULTS.textSize
  if (fields.kind === 'progressBar') return height * 0.55 * k
  if (fields.kind === 'progressRing') return Math.min(width, height) * 0.2 * k
  return chartSize(fields, width, height)
}

/** The legend over the chart in rows (series, or the slices of a pie), and the rest of the box for the chart. */
export function chartLayout(fields: ChartFields, width: number, height: number, measure: Measure): Layout {
  const size = chartSize(fields, width, height)
  const entries = !fields.legend || isProgress(fields.kind) ? [] : isRound(fields.kind) ? fields.labels.map((name, index) => ({ name, color: fields.slices[index] })) : fields.series.map((one) => ({ name: one.name, color: one.color }))
  const legend: LegendItem[] = []
  const line = size * 1.6
  let x = 0
  let y = line / 2
  for (const entry of entries) {
    const room = size * 0.8 + size * 0.4 + measure(entry.name, size)
    if (x > 0 && x + room > width) {
      x = 0
      y += line
    }
    legend.push({ ...entry, x, y })
    x += room + size * 1.2
  }
  const legendHeight = legend.length ? y + line / 2 + size * 0.5 : 0
  return { size, legend, legendHeight, plot: { x: 0, y: legendHeight, width, height: Math.max(0, height - legendHeight) } }
}

export type Cartesian = { inner: Box; scale: Scale; xScale: Scale | null; horizontal: boolean; band: number; labelSize: number }

const scatterXs = (fields: Pick<ChartFields, 'labels'>) => fields.labels.map((label) => chartNumber(label) ?? 0)

/** Room for the axes' texts and the values over the bars; the area the bars, lines and points fill. */
export function cartesian(fields: ChartFields, plot: Box, size: number, measure: Measure): Cartesian {
  const horizontal = isHorizontal(fields.kind)
  const scale = valueScale(fields)
  const scatter = fields.kind === 'scatter'
  const xs = scatter ? scatterXs(fields) : []
  const xPad = scatter ? (Math.max(...xs) - Math.min(...xs) || 1) * 0.06 : 0
  // A little room at both ends, so the outer points do not sit on the axis.
  const xScale = scatter ? niceScale(Math.min(...xs) - xPad, Math.max(...xs) + xPad) : null
  const n = Math.max(1, fields.labels.length)
  const gap = size * 0.6
  const tickWidth = fields.axes ? Math.max(...scale.ticks.map((tick) => measure(valueText(tick, fields), size))) : 0
  let left = 0
  let bottom = 0
  let top = size * 0.6
  let right = size * 0.6
  let labelSize = size
  if (horizontal) {
    if (fields.axes) {
      const widest = Math.max(0, ...fields.labels.map((label) => measure(label, size)))
      const room = plot.width * 0.35
      labelSize = widest > room ? size * Math.max(0.55, room / widest) : size
      left = Math.min(widest, room) + gap
      bottom = size * 1.7
      right = Math.max(right, tickWidth / 2)
    }
    if (fields.showValues && !isStacked(fields.kind)) right += Math.max(...fields.series.flatMap((one) => one.values.map((value) => (value === null ? 0 : measure(valueText(value, fields), size)))), 0) + size * 0.4
  } else {
    if (fields.axes) {
      left = tickWidth + gap
      bottom = size * 1.7
      if (!scatter) {
        const band = (plot.width - left - right) / n
        const widest = Math.max(0, ...fields.labels.map((label) => measure(label, size)))
        labelSize = widest > band * 0.92 ? size * Math.max(0.5, (band * 0.92) / widest) : size
      }
    }
    if (fields.showValues && !isStacked(fields.kind)) top += size * 1.2
  }
  const inner = { x: plot.x + left, y: plot.y + top, width: Math.max(1, plot.width - left - right), height: Math.max(1, plot.height - top - bottom) }
  return { inner, scale, xScale, horizontal, band: (horizontal ? inner.height : inner.width) / n, labelSize }
}

export type Bar = { series: number; index: number; x: number; y: number; width: number; height: number; value: number; outer: boolean; negative: boolean }

/** The bars of column and bar charts, side by side per label or stacked; ``outer`` marks the end that gets rounded. */
export function barRects(fields: Pick<ChartFields, 'kind' | 'labels' | 'series'>, inner: Box, scale: Scale): Bar[] {
  const horizontal = isHorizontal(fields.kind)
  const stacked = isStacked(fields.kind)
  const n = Math.max(1, fields.labels.length)
  const band = (horizontal ? inner.height : inner.width) / n
  const group = band * (stacked ? 0.56 : 0.72)
  const count = stacked ? 1 : Math.max(1, fields.series.length)
  const thick = group / count
  const pad = stacked || count === 1 ? 0 : thick * 0.06
  const pos = (value: number) => (horizontal ? along(scale, value, inner.x, inner.x + inner.width) : along(scale, value, inner.y + inner.height, inner.y))
  const bars: Bar[] = []
  for (let index = 0; index < fields.labels.length; index++) {
    let up = 0
    let down = 0
    const cross = (horizontal ? inner.y : inner.x) + index * band + (band - group) / 2
    const lastUp = stacked ? fields.series.reduce((at, one, s) => ((one.values[index] ?? 0) > 0 ? s : at), -1) : -1
    const lastDown = stacked ? fields.series.reduce((at, one, s) => ((one.values[index] ?? 0) < 0 ? s : at), -1) : -1
    fields.series.forEach((one, s) => {
      const value = one.values[index]
      if (value === null || value === undefined) return
      const negative = value < 0
      let from = 0
      let to = value
      if (stacked) {
        from = negative ? down : up
        to = from + value
        if (negative) down = to
        else up = to
      }
      const a = pos(from)
      const b = pos(to)
      const start = cross + (stacked ? 0 : s * thick) + pad
      const length = Math.abs(b - a)
      const outer = !stacked || s === (negative ? lastDown : lastUp)
      if (horizontal) bars.push({ series: s, index, x: Math.min(a, b), y: start, width: length, height: thick - pad * 2, value, outer, negative })
      else bars.push({ series: s, index, x: start, y: Math.min(a, b), width: thick - pad * 2, height: length, value, outer, negative })
    })
  }
  return bars
}

export type Slice = { index: number; start: number; end: number; share: number }

/** The slices of a pie from twelve o'clock clockwise; values of zero or below are left out. */
export function pieSlices(values: (number | null)[]): Slice[] {
  const positive = values.map((value) => (value !== null && value > 0 ? value : 0))
  const total = positive.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return []
  let angle = -Math.PI / 2
  const slices: Slice[] = []
  positive.forEach((value, index) => {
    if (value <= 0) return
    const share = value / total
    slices.push({ index, start: angle, end: angle + share * Math.PI * 2, share })
    angle += share * Math.PI * 2
  })
  return slices
}

/** The points of a series in a line, area or scatter chart; null where a value is missing. */
export function seriesPoints(fields: Pick<ChartFields, 'kind' | 'labels'>, one: Series, frame: Cartesian): ({ x: number; y: number; value: number } | null)[] {
  const { inner, scale, xScale, band } = frame
  const xs = xScale ? scatterXs(fields) : null
  return fields.labels.map((_, index) => {
    const value = one.values[index]
    if (value === null || value === undefined) return null
    const x = xScale && xs ? along(xScale, xs[index], inner.x, inner.x + inner.width) : inner.x + (index + 0.5) * band
    return { x, y: along(scale, value, inner.y + inner.height, inner.y), value }
  })
}

// ---- Drawing -----------------------------------------------------------------------------------------------------------

function alpha(color: string, amount: number): string {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6)
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${amount})`
}

function light(color: string): boolean {
  const n = parseInt(color.replace('#', '').slice(0, 6), 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6
}

/** The texts of a chart, so its font is loaded with their letters. */
export function chartText(fields: ChartFields): string {
  return [...fields.labels, ...fields.series.map((one) => one.name), fields.prefix, fields.suffix, '0123456789,.%-−'].join(' ')
}

/** Whether the chart's font is there (else the surface waits and draws again). */
export function chartReady(fields: ChartFields): boolean {
  return fontReady(fields.font, false, false, chartText(fields))
}

/** A rectangle with rounded corners on one end only (the end away from zero). */
function barPath(ctx: CanvasRenderingContext2D, bar: Bar, horizontal: boolean, rounding: number): void {
  const r = bar.outer ? Math.max(0, Math.min(rounding * (horizontal ? bar.height : bar.width) * 0.5, horizontal ? bar.width : bar.height, (horizontal ? bar.height : bar.width) / 2)) : 0
  const { x, y, width: w, height: h } = bar
  ctx.beginPath()
  if (!r) {
    ctx.rect(x, y, w, h)
    return
  }
  let radii: [number, number, number, number]
  if (horizontal) radii = bar.negative ? [r, 0, 0, r] : [0, r, r, 0]
  else radii = bar.negative ? [0, 0, r, r] : [r, r, 0, 0]
  ctx.roundRect(x, y, w, h, radii)
}

function drawProgress(ctx: CanvasRenderingContext2D, fields: ChartFields, w: number, h: number): void {
  const share = progressValue(fields.value) / 100
  const label = formatShare(share, fields.locale)
  ctx.textBaseline = 'middle'
  if (fields.kind === 'progressRing') {
    const side = Math.min(w, h)
    const cx = w / 2
    const cy = h / 2
    const thick = (side / 2) * (1 - fields.hole)
    const radius = side / 2 - thick / 2
    ctx.lineWidth = thick
    ctx.lineCap = 'butt'
    ctx.strokeStyle = fields.track
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.stroke()
    if (share > 0) {
      ctx.strokeStyle = fields.series[0]?.color ?? paletteColor(0)
      ctx.lineCap = fields.radius > 0.5 && share < 1 ? 'round' : 'butt'
      ctx.beginPath()
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2)
      ctx.stroke()
    }
    if (fields.showValues) {
      const size = chartTextPx(fields, w, h)
      ctx.font = fontString(fields.font, size, false, false)
      ctx.fillStyle = fields.textColor
      ctx.textAlign = 'center'
      ctx.fillText(label, cx, cy)
    }
    return
  }
  const size = chartTextPx(fields, w, h)
  ctx.font = fontString(fields.font, size, false, false)
  const room = fields.showValues ? ctx.measureText(formatShare(1, fields.locale)).width + size * 0.5 : 0
  const track = Math.max(1, w - room)
  const r = (fields.radius * h) / 2
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, track, h, r)
  ctx.fillStyle = fields.track
  ctx.fill()
  ctx.clip()
  if (share > 0) {
    ctx.beginPath()
    ctx.roundRect(0, 0, track * share, h, Math.min(r, (track * share) / 2))
    ctx.fillStyle = fields.series[0]?.color ?? paletteColor(0)
    ctx.fill()
  }
  ctx.restore()
  if (fields.showValues) {
    ctx.fillStyle = fields.textColor
    ctx.textAlign = 'right'
    ctx.fillText(label, w, h / 2)
  }
}

function drawLegend(ctx: CanvasRenderingContext2D, fields: ChartFields, layout: Layout): void {
  const { size } = layout
  ctx.font = fontString(fields.font, size, false, false)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  for (const item of layout.legend) {
    ctx.fillStyle = item.color
    ctx.beginPath()
    ctx.roundRect(item.x, item.y - size * 0.4, size * 0.8, size * 0.8, size * 0.2)
    ctx.fill()
    ctx.fillStyle = fields.textColor
    ctx.fillText(item.name, item.x + size * 1.2, item.y)
  }
}

function drawRound(ctx: CanvasRenderingContext2D, fields: ChartFields, plot: Box, size: number): void {
  const slices = pieSlices(fields.series[0]?.values ?? [])
  const radius = Math.max(0, Math.min(plot.width, plot.height) / 2 - size * 0.3)
  const cx = plot.x + plot.width / 2
  const cy = plot.y + plot.height / 2
  const hole = fields.kind === 'donut' ? radius * fields.hole : 0
  for (const slice of slices) {
    ctx.beginPath()
    if (hole) {
      ctx.arc(cx, cy, radius, slice.start, slice.end)
      ctx.arc(cx, cy, hole, slice.end, slice.start, true)
    } else {
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, radius, slice.start, slice.end)
    }
    ctx.closePath()
    ctx.fillStyle = fields.slices[slice.index]
    ctx.fill()
    if (slices.length > 1) {
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(0.5, radius * 0.012)
      ctx.stroke()
    }
  }
  if (!fields.showValues) return
  ctx.font = fontString(fields.font, size, false, false)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const mid = hole ? (radius + hole) / 2 : radius * 0.64
  for (const slice of slices) {
    if (slice.share < 0.04) continue
    const angle = (slice.start + slice.end) / 2
    ctx.fillStyle = light(fields.slices[slice.index]) ? '#1f2430' : '#ffffff'
    ctx.fillText(formatShare(slice.share, fields.locale), cx + Math.cos(angle) * mid, cy + Math.sin(angle) * mid)
  }
}

function drawCartesian(ctx: CanvasRenderingContext2D, fields: ChartFields, plot: Box, size: number, measure: Measure, unit: number): void {
  const frame = cartesian(fields, plot, size, measure)
  const { inner, scale, xScale, horizontal, labelSize } = frame
  const hair = Math.max(0.5, unit * 0.22)
  ctx.font = fontString(fields.font, size, false, false)
  // Grid lines and the value axis' texts.
  ctx.textBaseline = 'middle'
  for (const tick of scale.ticks) {
    const at = horizontal ? along(scale, tick, inner.x, inner.x + inner.width) : along(scale, tick, inner.y + inner.height, inner.y)
    if (fields.grid) {
      ctx.strokeStyle = alpha(fields.textColor, tick === 0 && fields.axes ? 0.45 : 0.14)
      ctx.lineWidth = hair
      ctx.beginPath()
      if (horizontal) {
        ctx.moveTo(at, inner.y)
        ctx.lineTo(at, inner.y + inner.height)
      } else {
        ctx.moveTo(inner.x, at)
        ctx.lineTo(inner.x + inner.width, at)
      }
      ctx.stroke()
    }
    if (fields.axes) {
      ctx.fillStyle = alpha(fields.textColor, 0.7)
      if (horizontal) {
        ctx.textAlign = 'center'
        ctx.fillText(valueText(tick, fields), at, inner.y + inner.height + size * 0.95)
      } else {
        ctx.textAlign = 'right'
        ctx.fillText(valueText(tick, fields), inner.x - size * 0.6, at)
      }
    }
  }
  // The line at zero, when there is no grid.
  if (!fields.grid && fields.axes && fields.kind !== 'scatter') {
    const zero = horizontal ? along(scale, 0, inner.x, inner.x + inner.width) : along(scale, 0, inner.y + inner.height, inner.y)
    ctx.strokeStyle = alpha(fields.textColor, 0.45)
    ctx.lineWidth = hair
    ctx.beginPath()
    if (horizontal) {
      ctx.moveTo(zero, inner.y)
      ctx.lineTo(zero, inner.y + inner.height)
    } else {
      ctx.moveTo(inner.x, zero)
      ctx.lineTo(inner.x + inner.width, zero)
    }
    ctx.stroke()
  }
  // The labels.
  if (fields.axes) {
    ctx.fillStyle = alpha(fields.textColor, 0.85)
    if (xScale) {
      ctx.textAlign = 'center'
      for (const tick of xScale.ticks) ctx.fillText(formatValue(tick, fields.locale), along(xScale, tick, inner.x, inner.x + inner.width), inner.y + inner.height + size * 0.95)
    } else {
      ctx.font = fontString(fields.font, labelSize, false, false)
      fields.labels.forEach((label, index) => {
        const middle = (horizontal ? inner.y : inner.x) + (index + 0.5) * frame.band
        if (horizontal) {
          ctx.textAlign = 'right'
          ctx.fillText(label, inner.x - size * 0.6, middle)
        } else {
          ctx.textAlign = 'center'
          ctx.fillText(label, middle, inner.y + inner.height + size * 0.95)
        }
      })
      ctx.font = fontString(fields.font, size, false, false)
    }
  }
  if (fields.kind === 'line' || fields.kind === 'area' || fields.kind === 'scatter') {
    const width = Math.max(0.5, fields.lineWidth * unit)
    const zero = along(scale, Math.max(scale.min, Math.min(0, scale.max)), inner.y + inner.height, inner.y)
    const all = fields.series.map((one) => seriesPoints(fields, one, frame))
    // Runs without gaps, per series.
    const runsOf = all.map((points) => {
      const runs: { x: number; y: number }[][] = []
      let run: { x: number; y: number }[] = []
      for (const point of points) {
        if (point) run.push(point)
        else if (run.length) {
          runs.push(run)
          run = []
        }
      }
      if (run.length) runs.push(run)
      return runs
    })
    // Areas first, all of them, so no area covers another series' line.
    if (fields.kind === 'area') {
      fields.series.forEach((one, s) => {
        ctx.fillStyle = alpha(one.color, 0.26)
        for (const part of runsOf[s]) {
          if (part.length < 2) continue
          ctx.beginPath()
          ctx.moveTo(part[0].x, zero)
          for (const point of part) ctx.lineTo(point.x, point.y)
          ctx.lineTo(part[part.length - 1].x, zero)
          ctx.closePath()
          ctx.fill()
        }
      })
    }
    fields.series.forEach((one, s) => {
      const points = all[s]
      const runs = runsOf[s]
      if (fields.kind !== 'scatter') {
        ctx.strokeStyle = one.color
        ctx.lineWidth = width
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        for (const part of runs) {
          ctx.beginPath()
          part.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
          ctx.stroke()
        }
      }
      if (fields.dots || fields.kind === 'scatter') {
        const radius = fields.kind === 'scatter' ? Math.max(width * 2.2, size * 0.32) : width * 1.9
        ctx.fillStyle = one.color
        for (const point of points) {
          if (!point) continue
          ctx.beginPath()
          ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
          ctx.fill()
          if (fields.kind !== 'scatter') {
            ctx.strokeStyle = '#ffffff'
            ctx.lineWidth = width * 0.6
            ctx.stroke()
          }
        }
      }
    })
    if (fields.showValues) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillStyle = fields.textColor
      for (const points of all) for (const point of points) if (point) ctx.fillText(valueText(point.value, fields), point.x, point.y - width * 2 - size * 0.25)
      ctx.textBaseline = 'middle'
    }
    return
  }
  const bars = barRects(fields, inner, scale)
  for (const bar of bars) {
    barPath(ctx, bar, horizontal, fields.radius)
    ctx.fillStyle = fields.series[bar.series].color
    ctx.fill()
  }
  if (!fields.showValues) return
  ctx.textBaseline = 'middle'
  // Columns side by side: all values in one size, each no wider than its bar's place (with a gap to the next).
  const slot = (frame.band / Math.max(1, fields.series.length)) * 0.86
  const valueSize = horizontal || isStacked(fields.kind) ? size : Math.min(size, ...bars.map((bar) => (size * slot) / Math.max(1, measure(valueText(bar.value, fields), size))))
  for (const bar of bars) {
    const text = valueText(bar.value, fields)
    if (isStacked(fields.kind)) {
      const room = horizontal ? bar.width : bar.height
      if (room < size * 1.2 || measure(text, size) > (horizontal ? bar.width : bar.width) * 0.95) continue
      ctx.fillStyle = light(fields.series[bar.series].color) ? '#1f2430' : '#ffffff'
      ctx.textAlign = 'center'
      ctx.fillText(text, bar.x + bar.width / 2, bar.y + bar.height / 2)
    } else if (horizontal) {
      ctx.fillStyle = fields.textColor
      ctx.textAlign = bar.negative ? 'right' : 'left'
      ctx.fillText(text, bar.negative ? bar.x - size * 0.3 : bar.x + bar.width + size * 0.3, bar.y + bar.height / 2)
    } else {
      if (valueSize < size * 0.45) continue
      ctx.font = fontString(fields.font, valueSize, false, false)
      ctx.fillStyle = fields.textColor
      ctx.textAlign = 'center'
      ctx.fillText(text, bar.x + bar.width / 2, bar.negative ? bar.y + bar.height + size * 0.7 : bar.y - size * 0.7)
      ctx.font = fontString(fields.font, size, false, false)
    }
  }
}

/** A chart in its box (0, 0, width, height). */
export function drawChart(ctx: CanvasRenderingContext2D, element: Element): void {
  const fields = chartOf(element)
  const w = element.width
  const h = element.height
  if (w <= 0 || h <= 0) return
  ctx.save()
  if (isProgress(fields.kind)) {
    drawProgress(ctx, fields, w, h)
    ctx.restore()
    return
  }
  const measure: Measure = (text, size) => {
    ctx.font = fontString(fields.font, size, false, false)
    return ctx.measureText(text).width
  }
  const layout = chartLayout(fields, w, h, measure)
  drawLegend(ctx, fields, layout)
  if (isRound(fields.kind)) drawRound(ctx, fields, layout.plot, layout.size)
  else if (fields.labels.length && fields.series.length) drawCartesian(ctx, fields, layout.plot, layout.size, measure, Math.min(w, h) / 100)
  ctx.restore()
}
