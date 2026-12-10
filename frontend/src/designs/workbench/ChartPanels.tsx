/**
 * The properties of an icon (colour, line width, fill) and of a chart (kind, data table, colours, what it shows, its
 * text and shape). The chart's data are edited in a small grid: labels down the left, a column per series, pasting
 * cells from a spreadsheet fills the grid from the cell pasted into (into the corner: the whole table); a CSV file
 * replaces the whole table. A unit before or after the numbers ("€", "km") shows on the axis and over the bars.
 */
import { FileUp, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import type { Element } from '../model'
import { fontName } from '../render/assets'
import {
  chartOf,
  chartTextPx,
  fromGrid,
  gridUnit,
  isProgress,
  isRound,
  kindsFor,
  MAX_ROWS,
  MAX_SERIES,
  MAX_UNIT,
  paletteColor,
  readCsvFile,
  parsePasted,
  pasteGrid,
  toGrid,
  type ChartFields,
} from '../render/chart'
import { iconLook, ICON_FILL, ICON_INK } from '../render/icons'
import { ColorInput, Group, NumberField, PaintField, Segment } from './controls'
import { layerOf } from './ops'
import { showToast } from '../toastStore'

function Head({ title, element, elements }: { title: string; element: Element; elements: Element[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="m-0 truncate text-[15px] font-bold text-mist-100">{title}</h2>
      <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
        {t('workbench.layer', layerOf(elements, element.id))}
      </span>
    </div>
  )
}

/** An icon: its colour, the width of its lines, and a fill for a filled look. */
export function IconProps({ element, elements, colors, onChange }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void }) {
  const { t } = useTranslation()
  const look = iconLook(element)
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={t('workbench.kinds.icon')} element={element} elements={elements} />
      <PaintField label={t('icons.color')} value={look.color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange({ color: paint })} testId="icon-color" />
      <NumberField label={t('icons.width')} value={look.strokeWidth} suffix="" digits={2} min={0.25} max={6} onCommit={(strokeWidth) => onChange({ strokeWidth })} testId="icon-width" />
      <Group title={t('icons.fill')} testId="icon-fill">
        <Segment
          value={look.fill === 'none' ? 'none' : 'color'}
          testPrefix="icon-fill"
          onPick={(mode) => onChange({ fill: mode === 'none' ? 'none' : look.color.toLowerCase() === ICON_FILL ? ICON_INK : ICON_FILL })}
          options={[
            { value: 'none', label: t('icons.noFill') },
            { value: 'color', label: t('icons.withFill') },
          ]}
        />
        {look.fill !== 'none' && <PaintField label="" value={look.fill} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && onChange({ fill: paint })} testId="icon-paint" />}
      </Group>
    </div>
  )
}

const CELL = 'h-7 min-w-0 w-full rounded-[6px] border border-ink-700 bg-ink-850 px-1.5 text-[12px] text-mist-100 outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo'

type Unit = { prefix: string; suffix: string } | null

/** The data of a chart as a grid to type and paste into, or to fill from a CSV file. */
function DataTable({ fields, onData }: { fields: ChartFields; onData: (data: Pick<ChartFields, 'labels' | 'series'>, unit: Unit) => void }) {
  const { t } = useTranslation()
  const picker = useRef<HTMLInputElement>(null)
  const shown = toGrid(fields)
  const [grid, setGrid] = useState(shown)
  const key = JSON.stringify(shown)
  // A change from elsewhere (undo, another field) shows at once.
  useEffect(() => setGrid(JSON.parse(key) as string[][]), [key])
  const commit = (next: string[][]) => {
    const data = fromGrid(next, fields)
    const unit = gridUnit(next)
    if (JSON.stringify(toGrid({ ...fields, ...data })) !== key || (unit && !fields.prefix && !fields.suffix)) onData(data, unit)
    else setGrid(JSON.parse(key) as string[][])
  }
  const set = (r: number, c: number, value: string) => setGrid((now) => now.map((row, y) => (y === r ? row.map((cell, x) => (x === c ? value : cell)) : row)))
  const paste = (r: number, c: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text/plain')
    if (!/[\t\n]/.test(text.trim())) return
    event.preventDefault()
    commit(pasteGrid(grid, r, c, parsePasted(text)))
  }
  const loadCsv = async (file: File) => {
    const read = await readCsvFile(file).catch(() => 'empty' as const)
    if (read === 'tooBig') return showToast(t('charts.csvTooBig'))
    if (read === 'empty') return showToast(t('charts.csvEmpty'))
    commit(pasteGrid(grid, 0, 0, read.rows))
    showToast(read.cut ? t('charts.csvCut', { rows: MAX_ROWS, series: MAX_SERIES }) : t('charts.csvRead', { name: file.name }))
  }
  const cols = grid[0]?.length ?? 1
  const round = isRound(fields.kind)
  const template = `76px repeat(${cols - 1}, minmax(52px, 1fr)) 20px`
  const input = (r: number, c: number, label: string) => (
    <input
      className={CELL + (c > 0 && r > 0 ? ' text-right tabular-nums' : '')}
      value={grid[r]?.[c] ?? ''}
      aria-label={label}
      inputMode={c > 0 && r > 0 ? 'decimal' : undefined}
      onChange={(event) => set(r, c, event.target.value)}
      onBlur={() => commit(grid)}
      onPaste={paste(r, c)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
      }}
      data-testid={`chart-cell-${r}-${c}`}
    />
  )
  return (
    <Group title={t('charts.data')} testId="chart-data">
      <div className="overflow-x-auto">
        <div className="grid gap-1" style={{ gridTemplateColumns: template, minWidth: 76 + (cols - 1) * 56 + 24 }}>
          <input
            className={CELL + ' placeholder:text-mist-500'}
            value=""
            readOnly
            placeholder={round ? t('charts.part') : ''}
            aria-label={t('charts.corner')}
            title={t('charts.corner')}
            onPaste={paste(0, 0)}
            onKeyDown={(event) => event.stopPropagation()}
            data-testid="chart-cell-0-0"
          />
          {grid[0].slice(1).map((_, s) => (
            <div key={s} className="flex min-w-0 items-center">
              {input(0, s + 1, t('charts.seriesName', { n: s + 1 }))}
            </div>
          ))}
          <span />
          {grid.slice(1).map((row, y) => (
            <div key={y} className="contents">
              {input(y + 1, 0, t('charts.label', { n: y + 1 }))}
              {row.slice(1).map((_, s) => (
                <div key={s} className="min-w-0">
                  {input(y + 1, s + 1, `${row[0] || t('charts.label', { n: y + 1 })} · ${grid[0][s + 1] || t('charts.seriesName', { n: s + 1 })}`)}
                </div>
              ))}
              <button
                type="button"
                className="inline-flex h-7 w-5 items-center justify-center rounded-[6px] text-mist-500 not-disabled:hover:bg-ink-800 not-disabled:hover:text-mist-200 disabled:opacity-30"
                disabled={grid.length <= 2}
                title={t('charts.removeRow')}
                aria-label={t('charts.removeRow')}
                onClick={() => commit(grid.filter((_, at) => at !== y + 1))}
                data-testid="chart-remove-row"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
          {!round && cols > 2 && (
            <>
              <span />
              {grid[0].slice(1).map((_, s) => (
                <button
                  key={s}
                  type="button"
                  className="inline-flex h-6 items-center justify-center rounded-[6px] text-mist-500 hover:bg-ink-800 hover:text-mist-200"
                  title={t('charts.removeSeries')}
                  aria-label={`${t('charts.removeSeries')}: ${grid[0][s + 1] || t('charts.seriesName', { n: s + 1 })}`}
                  onClick={() => commit(grid.map((row) => row.filter((_, at) => at !== s + 1)))}
                  data-testid="chart-remove-series"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ))}
              <span />
            </>
          )}
        </div>
      </div>
      <div className="flex gap-1.5">
        <button type="button" className="nn-btn nn-btn-ghost flex-1 !px-2 text-[12.5px]" disabled={grid.length > MAX_ROWS} onClick={() => commit([...grid, Array.from({ length: cols }, () => '')])} data-testid="chart-add-row">
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {t('charts.addRow')}
        </button>
        {!round && (
          <button
            type="button"
            className="nn-btn nn-btn-ghost flex-1 !px-2 text-[12.5px]"
            disabled={cols > MAX_SERIES}
            onClick={() => commit(grid.map((row, y) => [...row, y === 0 ? t('charts.seriesName', { n: cols }) : '']))}
            data-testid="chart-add-series"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {t('charts.addSeries')}
          </button>
        )}
      </div>
      <button type="button" className="nn-btn nn-btn-ghost !px-2 text-[12.5px]" onClick={() => picker.current?.click()} data-testid="chart-csv">
        <FileUp className="h-3.5 w-3.5" aria-hidden />
        {t('charts.csv')}
      </button>
      <input
        ref={picker}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void loadCsv(file)
        }}
        data-testid="chart-csv-file"
      />
      <span className="text-[11.5px] leading-[1.4] text-mist-500">{t('charts.pasteHint')}</span>
    </Group>
  )
}

/** A chart: its kind, its data, its colours, what it shows, its text and its shape. */
export function ChartProps({ element, elements, colors, onChange, onFont }: { element: Element; elements: Element[]; colors: string[]; onChange: (patch: Partial<Element>) => void; onFont: () => void }) {
  const { t } = useTranslation()
  const fields = chartOf(element)
  const set = (patch: Partial<ChartFields>) => onChange({ chart: { ...fields, ...patch } })
  const progress = isProgress(fields.kind)
  const round = isRound(fields.kind)
  const lines = fields.kind === 'line' || fields.kind === 'area' || fields.kind === 'scatter'
  const bars = !progress && !round && !lines
  const unit = Math.min(element.width, element.height) / 100
  const size = chartTextPx(fields, element.width, element.height)
  const color = fields.series[0]?.color ?? paletteColor(0)
  return (
    <div className="flex flex-col gap-[13px]">
      <Head title={t('workbench.kinds.chart')} element={element} elements={elements} />
      <label className="flex flex-col gap-1">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('charts.kind')}</span>
        <select className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100" value={fields.kind} onChange={(event) => set({ kind: event.target.value as ChartFields['kind'] })} data-testid="chart-kind">
          {kindsFor(fields).map((kind) => (
            <option key={kind} value={kind}>
              {t(`charts.kinds.${kind}`)}
            </option>
          ))}
        </select>
      </label>
      {progress ? (
        <>
          <NumberField label={t('charts.value')} value={fields.value} suffix="%" digits={1} min={0} max={100} onCommit={(value) => set({ value })} testId="chart-value" />
          <PaintField label={t('charts.color')} value={color} colors={colors} allowGradient={false} onChange={(paint) => typeof paint === 'string' && paint !== 'none' && set({ series: [{ name: '', color: paint, values: [] }] })} testId="chart-progress-color" />
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-mist-500">{t('charts.track')}</span>
            <ColorInput value={fields.track} label={t('charts.track')} onChange={(track) => set({ track })} testId="chart-track" />
          </div>
        </>
      ) : (
        <>
          <DataTable fields={fields} onData={(data, unit) => set(unit && !fields.prefix && !fields.suffix ? { ...data, ...unit } : data)} />
          {!round && (
            <Group title={t('charts.unit')} testId="chart-unit">
              <div className="grid grid-cols-2 gap-2.5">
                <UnitField label={t('charts.prefix')} value={fields.prefix} placeholder={t('charts.prefixExample')} onCommit={(prefix) => set({ prefix })} testId="chart-prefix" />
                <UnitField label={t('charts.suffix')} value={fields.suffix} placeholder={t('charts.suffixExample')} onCommit={(suffix) => set({ suffix })} testId="chart-suffix" />
              </div>
              <span className="text-[11.5px] leading-[1.4] text-mist-500">{t('charts.unitHint')}</span>
            </Group>
          )}
          <Group title={round ? t('charts.sliceColors') : t('charts.seriesColors')} testId="chart-colors">
            {(round ? fields.labels : fields.series.map((one) => one.name)).map((name, index) => (
              <div key={index} className="grid grid-cols-[minmax(0,76px)_1fr] items-center gap-2">
                <span className="truncate text-[12px] text-mist-300">{name || (round ? t('charts.label', { n: index + 1 }) : t('charts.seriesName', { n: index + 1 }))}</span>
                <ColorInput
                  value={round ? fields.slices[index] : fields.series[index].color}
                  label={`${t('charts.color')}: ${name}`}
                  onChange={(value) => (round ? set({ slices: fields.slices.map((one, at) => (at === index ? value : one)) }) : set({ series: fields.series.map((one, at) => (at === index ? { ...one, color: value } : one)) }))}
                  testId="chart-series-color"
                />
              </div>
            ))}
            {colors.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-mist-500">{t('charts.designColors')}</span>
                <div className="flex flex-wrap gap-1">
                  {colors.slice(0, 8).map((one) => (
                    <button
                      key={one}
                      type="button"
                      className="h-6 w-6 rounded-[7px] border border-[#dcdce4]"
                      style={{ background: one }}
                      title={t('charts.applyDesignColors')}
                      aria-label={`${t('charts.applyDesignColors')}: ${one}`}
                      onClick={() => {
                        const from = colors.indexOf(one)
                        const pick = (index: number) => colors[(from + index) % colors.length]
                        if (round) set({ slices: fields.slices.map((_, index) => pick(index)) })
                        else set({ series: fields.series.map((series, index) => ({ ...series, color: pick(index) })) })
                      }}
                      data-testid="chart-design-color"
                    />
                  ))}
                </div>
              </div>
            )}
          </Group>
        </>
      )}
      <Group title={t('charts.show')} testId="chart-show">
        {!progress && <CheckRow label={t('charts.legend')} checked={fields.legend} onChange={(legend) => set({ legend })} testId="chart-legend" />}
        <CheckRow label={progress ? t('charts.percent') : t('charts.values')} checked={fields.showValues} onChange={(showValues) => set({ showValues })} testId="chart-values" />
        {!progress && !round && <CheckRow label={t('charts.grid')} checked={fields.grid} onChange={(grid) => set({ grid })} testId="chart-grid" />}
        {!progress && !round && <CheckRow label={t('charts.axes')} checked={fields.axes} onChange={(axes) => set({ axes })} testId="chart-axes" />}
        {(fields.kind === 'line' || fields.kind === 'area') && <CheckRow label={t('charts.dots')} checked={fields.dots} onChange={(dots) => set({ dots })} testId="chart-dots" />}
      </Group>
      <Group title={t('charts.text')} testId="chart-text">
        <button type="button" className="flex h-9 items-center justify-between rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-[13px] text-mist-100 hover:border-mist-600" onClick={onFont} data-testid="chart-font">
          <span className="truncate">{fontName(fields.font)}</span>
          <span className="text-[11.5px] text-mist-500">{t('charts.font')}</span>
        </button>
        <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-mist-500">{t('charts.textColor')}</span>
            <ColorInput value={fields.textColor} label={t('charts.textColor')} onChange={(textColor) => set({ textColor })} testId="chart-text-color" />
          </div>
          <NumberField label={t('charts.textSize')} value={Math.round(size)} suffix="px" digits={0} min={1} max={2000} onCommit={(px) => set({ textSize: (px / size) * fields.textSize })} testId="chart-text-size" />
        </div>
      </Group>
      <div className="grid grid-cols-2 gap-2.5">
        {(bars || progress) && <NumberField label={t('charts.corners')} value={Math.round(fields.radius * 100)} suffix="%" digits={0} min={0} max={100} onCommit={(value) => set({ radius: value / 100 })} testId="chart-corners" />}
        {(fields.kind === 'donut' || fields.kind === 'progressRing') && <NumberField label={t('charts.hole')} value={Math.round(fields.hole * 100)} suffix="%" digits={0} min={20} max={90} onCommit={(value) => set({ hole: value / 100 })} testId="chart-hole" />}
        {lines && fields.kind !== 'scatter' && (
          <NumberField label={t('charts.lineWidth')} value={Math.round(fields.lineWidth * unit * 10) / 10} suffix="px" digits={1} min={0.5} max={500} onCommit={(px) => set({ lineWidth: px / Math.max(unit, 0.01) })} testId="chart-line-width" />
        )}
      </div>
    </div>
  )
}

/** A short text before or after the chart's numbers, taken when the field is left or Enter is pressed. */
function UnitField({ label, value, placeholder, onCommit, testId }: { label: string; value: string; placeholder: string; onCommit: (value: string) => void; testId: string }) {
  const [text, setText] = useState(value)
  const cancelled = useRef(false)
  // A change from elsewhere (undo, another chart) shows at once.
  useEffect(() => setText(value), [value])
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      setText(value)
    } else if (text !== value) onCommit(text)
  }
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11.5px] font-semibold text-mist-500">{label}</span>
      <input
        className="h-9 min-w-0 rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-[13px] text-mist-100 outline-none placeholder:text-mist-600 focus:border-focus focus:ring-3 focus:ring-focus-halo"
        value={text}
        maxLength={MAX_UNIT}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          if (event.key === 'Escape') {
            cancelled.current = true
            ;(event.target as HTMLInputElement).blur()
          }
        }}
        data-testid={testId}
      />
    </label>
  )
}

function CheckRow({ label, checked, onChange, testId }: { label: string; checked: boolean; onChange: (value: boolean) => void; testId: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-mist-200">
      <Check checked={checked} onChange={onChange} data-testid={testId} />
      {label}
    </label>
  )
}
