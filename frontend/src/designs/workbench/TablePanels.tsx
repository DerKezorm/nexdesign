/**
 * Tables on the workbench: the side part "Tabelle" with the 6 × 6 choice of size, the
 * properties of a chosen row, column or cells, and what lies over a chosen table to pick cells, pick whole rows and
 * columns at their tabs, drag the lines between them and open a cell for typing. The
 * table itself is drawn on the surface like every element; nothing here writes into it but the callbacks.
 */
import { AlignCenter, AlignLeft, AlignRight, Bold } from 'lucide-react'
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import type { Paint } from '../render/paint'
import { cellsIn, LINE_KINDS, linesOf, rangeKind, tableLayout, tableOf, type CellRange, type LineKind, type TableFields } from '../render/table'
import type { Align as TextAlign } from '../render/text'
import { CHIP, ColorInput, Group, NumberField, PaintField } from './controls'
import { layerOf } from './ops'
import { ACCENT, type View } from './view'

const SIDE = 'flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4'
const GRID = 6

/** "Tabelle": rows and columns chosen in a 6 × 6 grid, then "Tabelle einfügen". */
export function TableSide({ onInsert }: { onInsert: (rows: number, cols: number) => void }) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState({ rows: 4, cols: 2 })
  const [hover, setHover] = useState<{ rows: number; cols: number } | null>(null)
  const shown = hover ?? chosen
  return (
    <aside className={SIDE} data-testid="side-table">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.table')}</h2>
      <span className="text-[12.5px] text-mist-400">{t('workbench.table.pick')}</span>
      <div className="grid grid-cols-6 gap-1 self-start" onMouseLeave={() => setHover(null)} role="grid" aria-label={t('workbench.table.pick')}>
        {Array.from({ length: GRID * GRID }, (_, index) => {
          const r = Math.floor(index / GRID) + 1
          const c = (index % GRID) + 1
          const on = r <= shown.rows && c <= shown.cols
          return (
            <button
              key={index}
              type="button"
              aria-label={`${t('workbench.table.rows', { count: r })} × ${t('workbench.table.cols', { count: c })}`}
              aria-pressed={r === chosen.rows && c === chosen.cols}
              onMouseEnter={() => setHover({ rows: r, cols: c })}
              onFocus={() => setHover({ rows: r, cols: c })}
              onClick={() => setChosen({ rows: r, cols: c })}
              className={'h-[30px] w-[30px] rounded-[5px] border ' + (on ? 'border-accent-500 bg-[rgba(132,204,22,0.22)]' : 'border-ink-700 bg-ink-850 hover:border-mist-500')}
              data-testid={`table-size-${r}-${c}`}
            />
          )
        })}
      </div>
      <span className="text-[13px] font-semibold text-mist-100" data-testid="table-size">
        {t('workbench.table.rows', { count: shown.rows })} × {t('workbench.table.cols', { count: shown.cols })}
      </span>
      <button type="button" className="nn-btn nn-btn-ghost w-full" onClick={() => onInsert(chosen.rows, chosen.cols)} data-testid="table-insert">
        {t('workbench.table.insert')}
      </button>
    </aside>
  )
}

export type TableAction = 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'delete'

/** The properties of a table: what is chosen, its buttons, "Füllung der Zellen",
 * "Linien" and "Schrift". Without chosen cells they apply to the whole table. */
export function TableProps({
  element,
  elements,
  range,
  colors,
  onAction,
  onCells,
  onLines,
  onLineColor,
  onFont,
}: {
  element: Element
  elements: Element[]
  range: CellRange | null
  colors: string[]
  onAction: (action: TableAction) => void
  onCells: (change: { fill?: Paint | 'none'; align?: TextAlign; bold?: boolean; color?: Paint; size?: number }) => void
  onLines: (kind: LineKind, width: number) => void
  onLineColor: (color: string) => void
  onFont: () => void
}) {
  const { t } = useTranslation()
  const table = tableOf(element)
  const all: CellRange = { r0: 0, c0: 0, r1: table.rows.length - 1, c1: table.cols.length - 1 }
  const area = range ?? all
  const kind = range ? rangeKind(table, range) : null
  const count = cellsIn(area).length
  const title = !range
    ? t('workbench.kinds.table')
    : kind === 'row'
      ? t('workbench.table.row', { n: range.r0 + 1 })
      : kind === 'col'
        ? t('workbench.table.col', { n: range.c0 + 1 })
        : t('workbench.table.cells', { count })
  const first = table.cells[area.r0][area.c0]
  const fills = cellsIn(area).map(({ r, c }) => table.cells[r][c].fill ?? 'none')
  const fill = fills.every((one) => JSON.stringify(one) === JSON.stringify(fills[0])) ? fills[0] : 'none'
  const lines = linesOf(table, area)
  const font = first.paragraphs.flatMap((p) => p.runs).find((run) => run.font)?.font ?? first.style.font
  const bold = cellsIn(area).every(({ r, c }) => table.cells[r][c].style.bold)
  const align = first.align ?? 'left'
  const chip = (action: TableAction) => (
    <button key={action} type="button" className={CHIP} onClick={() => onAction(action)} data-testid={`table-${action}`}>
      {t(`workbench.table.${action}`)}
    </button>
  )
  const actions: TableAction[] = kind === 'row' ? ['rowAbove', 'rowBelow', 'colRight', 'delete'] : kind === 'col' ? ['colLeft', 'colRight', 'rowBelow', 'delete'] : []
  const alignButton = (value: TextAlign, icon: React.ReactNode, label: string) => (
    <button
      type="button"
      aria-pressed={align === value}
      aria-label={label}
      title={label}
      onClick={() => onCells({ align: value })}
      className={'flex h-[30px] flex-1 items-center justify-center rounded-[7px] hover:bg-ink-900 ' + (align === value ? 'nn-chosen' : 'text-mist-200')}
      data-testid={`table-align-${value}`}
    >
      {icon}
    </button>
  )
  return (
    <div className="flex flex-col gap-[13px]" data-testid="table-props">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="m-0 truncate text-[15px] font-bold text-mist-100" data-testid="table-head">
          {title}
        </h2>
        <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
          {t('workbench.layer', layerOf(elements, element.id))}
        </span>
      </div>
      {actions.length > 0 && <div className="flex flex-wrap gap-1.5">{actions.map(chip)}</div>}
      <PaintField
        label={t('workbench.table.fill')}
        value={fill}
        colors={colors}
        allowNone
        allowGradient={false}
        onChange={(paint) => onCells({ fill: paint })}
        testId="table-fill"
      />
      <Group title={t('workbench.table.lines')} testId="table-lines">
        <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
          <select
            className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
            value={lines.kind ?? ''}
            aria-label={t('workbench.table.lines')}
            onChange={(event) => onLines(event.target.value as LineKind, lines.width || 1)}
            data-testid="table-line-kind"
          >
            {lines.kind === null && <option value="" disabled />}
            {LINE_KINDS.map((one) => (
              <option key={one} value={one}>
                {t(`workbench.table.kinds.${one}`)}
              </option>
            ))}
          </select>
          <NumberField
            label={t('workbench.table.lineWidth')}
            value={lines.kind === 'none' ? 0 : lines.width}
            suffix="px"
            digits={1}
            min={0}
            max={40}
            onCommit={(width) => onLines(width > 0 ? (lines.kind === 'none' || lines.kind === null ? 'all' : lines.kind) : 'none', Math.max(width, 0) || 1)}
            testId="table-line-width"
          />
        </div>
        <ColorInput value={table.lineColor} label={t('workbench.table.lineColor')} onChange={onLineColor} testId="table-line-color" />
      </Group>
      <Group title={t('workbench.table.font')} testId="table-font">
        <button
          type="button"
          onClick={onFont}
          className="flex h-9 min-w-0 items-center rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-left text-[13px] text-mist-100 hover:border-accent-500"
          data-testid="table-font-pick"
        >
          <span className="min-w-0 truncate">{font}</span>
        </button>
        <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
          <div className="flex gap-0.5 rounded-[9px] bg-ink-800 p-[3px]">
            <button
              type="button"
              aria-pressed={bold}
              aria-label={t('workbench.text.bold')}
              title={t('workbench.text.bold')}
              onClick={() => onCells({ bold: !bold })}
              className={'flex h-[30px] flex-1 items-center justify-center rounded-[7px] hover:bg-ink-900 ' + (bold ? 'nn-chosen' : 'text-mist-200')}
              data-testid="table-bold"
            >
              <Bold className="h-4 w-4" aria-hidden />
            </button>
            {alignButton('left', <AlignLeft className="h-4 w-4" aria-hidden />, t('workbench.text.left'))}
            {alignButton('center', <AlignCenter className="h-4 w-4" aria-hidden />, t('workbench.text.center'))}
            {alignButton('right', <AlignRight className="h-4 w-4" aria-hidden />, t('workbench.text.right'))}
          </div>
          <NumberField label={t('workbench.text.size')} value={first.style.size} suffix="px" digits={0} min={4} max={1000} onCommit={(size) => onCells({ size })} testId="table-size-font" />
        </div>
        <ColorInput value={typeof first.style.color === 'string' ? first.style.color : '#14141a'} label={t('workbench.paint.color')} onChange={(color) => onCells({ color })} testId="table-text-color" />
      </Group>
    </div>
  )
}

/** A point of the surface as it lies in the table's own box (turned back around its centre). */
function localDelta(element: Element, view: View, dx: number, dy: number): { x: number; y: number } {
  const angle = (-(element.rotation || 0) * Math.PI) / 180
  return { x: (dx * Math.cos(angle) - dy * Math.sin(angle)) / view.scale, y: (dx * Math.sin(angle) + dy * Math.cos(angle)) / view.scale }
}

function cellOf(target: EventTarget | null, x: number, y: number): { r: number; c: number } | null {
  const found = (document.elementFromPoint(x, y) ?? (target as HTMLElement | null)) as HTMLElement | null
  const cell = found?.closest?.('[data-cell]') as HTMLElement | null
  if (!cell?.dataset.cell) return null
  const [r, c] = cell.dataset.cell.split(',').map(Number)
  return { r, c }
}

/**
 * Over a chosen table: a tap picks a cell, dragging over cells picks several, a double tap opens the cell for
 * typing; the tabs left of the rows and above the columns pick them whole; the lines between them can be dragged
 *. It lies turned and scaled like the table.
 */
export function TableOverlay({
  element,
  view,
  range,
  onRange,
  onType,
  onLive,
  onLiveDone,
}: {
  element: Element
  view: View
  range: CellRange | null
  onRange: (range: CellRange) => void
  onType: (r: number, c: number) => void
  onLive: (table: TableFields) => void
  onLiveDone: () => void
}) {
  const { t } = useTranslation()
  const table = tableOf(element)
  const grid = tableLayout(table)
  const anchor = useRef<{ r: number; c: number } | null>(null)
  const resize = useRef<{ kind: 'col' | 'row'; index: number; x: number; y: number; base: TableFields; heights: number[] } | null>(null)
  const s = view.scale
  const w = element.width
  const h = element.height
  const tab = 16 / s
  const grip = 8 / s

  const pick = (from: { r: number; c: number }, to: { r: number; c: number }) =>
    onRange({ r0: Math.min(from.r, to.r), c0: Math.min(from.c, to.c), r1: Math.max(from.r, to.r), c1: Math.max(from.c, to.c) })

  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    if (event.button !== 0) return
    const cell = cellOf(event.target, event.clientX, event.clientY)
    if (!cell) return
    if (event.shiftKey && range) {
      pick({ r: range.r0, c: range.c0 }, cell)
      return
    }
    anchor.current = cell
    pick(cell, cell)
  }
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const sizing = resize.current
    if (sizing) {
      const delta = localDelta(element, view, event.clientX - sizing.x, event.clientY - sizing.y)
      const base = sizing.base
      if (sizing.kind === 'col') {
        const cols = [...base.cols]
        const i = sizing.index
        if (i < cols.length - 1) {
          const d = Math.max(8 - cols[i], Math.min(cols[i + 1] - 8, delta.x))
          cols[i] += d
          cols[i + 1] -= d
        } else cols[i] = Math.max(8, cols[i] + delta.x)
        onLive({ ...base, cols })
      } else {
        const rows = [...base.rows]
        rows[sizing.index] = Math.max(4, sizing.heights[sizing.index] + delta.y)
        onLive({ ...base, rows })
      }
      return
    }
    if (!anchor.current || !(event.buttons & 1)) return
    const cell = cellOf(event.target, event.clientX, event.clientY)
    if (cell) pick(anchor.current, cell)
  }
  const up = () => {
    anchor.current = null
    if (resize.current) {
      resize.current = null
      onLiveDone()
    }
  }
  const startResize = (event: ReactPointerEvent<HTMLDivElement>, kind: 'col' | 'row', index: number) => {
    event.stopPropagation()
    event.preventDefault()
    ;(event.currentTarget.parentElement as HTMLElement).setPointerCapture?.(event.pointerId)
    resize.current = { kind, index, x: event.clientX, y: event.clientY, base: table, heights: grid.heights }
  }

  const sel = range ? { x: grid.xs[range.c0], y: grid.ys[range.r0], width: grid.xs[range.c1 + 1] - grid.xs[range.c0], height: grid.ys[range.r1 + 1] - grid.ys[range.r0] } : null
  return (
    <div
      className="absolute top-0 left-0 touch-none"
      style={{
        width: w,
        height: h,
        transformOrigin: '0 0',
        transform: `translate(${view.x + element.x * s}px, ${view.y + element.y * s}px) scale(${s}) translate(${w / 2}px, ${h / 2}px) rotate(${element.rotation || 0}deg) translate(${-w / 2}px, ${-h / 2}px)`,
      }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={(event) => {
        const cell = cellOf(event.target, event.clientX, event.clientY)
        if (cell) onType(cell.r, cell.c)
      }}
      data-testid="table-overlay"
    >
      {table.cells.map((line, r) =>
        line.map((_, c) => (
          <div
            key={`${r}-${c}`}
            data-cell={`${r},${c}`}
            className="absolute cursor-cell"
            style={{ left: grid.xs[c], top: grid.ys[r], width: table.cols[c], height: grid.heights[r] }}
            data-testid={`table-cell-${r}-${c}`}
          />
        )),
      )}
      {sel && <div className="pointer-events-none absolute" style={{ left: sel.x, top: sel.y, width: sel.width, height: sel.height, background: 'rgba(132, 204, 22, 0.16)', outline: `${2 / s}px solid ${ACCENT}` }} data-testid="table-range" />}
      {table.rows.map((_, r) => (
        <button
          key={`row${r}`}
          type="button"
          aria-label={t('workbench.table.row', { n: r + 1 })}
          className="absolute rounded-[3px] bg-ink-700 hover:bg-accent-500"
          style={{ left: -tab - 4 / s, top: grid.ys[r] + 2 / s, width: tab, height: Math.max(2 / s, grid.heights[r] - 4 / s) }}
          onPointerDown={(event) => {
            event.stopPropagation()
            onRange({ r0: r, c0: 0, r1: r, c1: table.cols.length - 1 })
          }}
          data-testid={`table-row-${r}`}
        />
      ))}
      {table.cols.map((_, c) => (
        <button
          key={`col${c}`}
          type="button"
          aria-label={t('workbench.table.col', { n: c + 1 })}
          className="absolute rounded-[3px] bg-ink-700 hover:bg-accent-500"
          style={{ top: -tab - 4 / s, left: grid.xs[c] + 2 / s, height: tab, width: Math.max(2 / s, table.cols[c] - 4 / s) }}
          onPointerDown={(event) => {
            event.stopPropagation()
            onRange({ r0: 0, c0: c, r1: table.rows.length - 1, c1: c })
          }}
          data-testid={`table-col-${c}`}
        />
      ))}
      {table.cols.map((_, c) => (
        <div
          key={`cg${c}`}
          className="absolute cursor-col-resize"
          style={{ left: grid.xs[c + 1] - grip / 2, top: 0, width: grip, height: grid.height }}
          onPointerDown={(event) => startResize(event, 'col', c)}
          data-testid={`table-col-line-${c}`}
        />
      ))}
      {table.rows.map((_, r) => (
        <div
          key={`rg${r}`}
          className="absolute cursor-row-resize"
          style={{ top: grid.ys[r + 1] - grip / 2, left: 0, height: grip, width: grid.width }}
          onPointerDown={(event) => startResize(event, 'row', r)}
          data-testid={`table-row-line-${r}`}
        />
      ))}
    </div>
  )
}

/** The cell being typed into as a text field of its own, where it lies on the page (for the text editor). */
// eslint-disable-next-line react-refresh/only-export-components
export function cellField(element: Element, r: number, c: number): Element {
  const table = tableOf(element)
  const grid = tableLayout(table)
  const cell = table.cells[r]?.[c]
  if (!cell) return { ...element, type: 'text' }
  const width = Math.max(1, table.cols[c] - 2 * table.padding)
  const height = Math.max(1, grid.heights[r] - 2 * table.padding)
  // The cell's centre, turned with the table around the table's centre.
  const lx = grid.xs[c] + table.padding + width / 2 - element.width / 2
  const ly = grid.ys[r] + table.padding + height / 2 - element.height / 2
  const angle = ((element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2 + lx * Math.cos(angle) - ly * Math.sin(angle)
  const cy = element.y + element.height / 2 + lx * Math.sin(angle) + ly * Math.cos(angle)
  return {
    id: element.id,
    type: 'text',
    name: element.name,
    opacity: 1,
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
    rotation: element.rotation || 0,
    paragraphs: cell.paragraphs,
    style: cell.style,
    align: cell.align ?? 'left',
    lineHeight: table.lineHeight,
  }
}
