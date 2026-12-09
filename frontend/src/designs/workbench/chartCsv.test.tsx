/**
 * Charts from a CSV file and with a unit: the delimiter and the decimal sign are found in the file, quoted cells keep
 * their delimiters and line breaks, Excel's Windows-1252 reads right; a unit shared by all values ("12 km") is taken
 * off the numbers and offered to the chart. The unit stands before or after the values on the axis and over the bars,
 * with the space each language writes; a chart without one shows its numbers alone.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import type { Element } from '../model'
import {
  chartOf,
  CHART_PRESETS,
  csvDelimiter,
  decodeCsv,
  drawChart,
  exampleChart,
  formatValue,
  fromGrid,
  gridUnit,
  MAX_CSV_BYTES,
  parseCsv,
  readCsvFile,
  valueText,
  withUnit,
  type ChartFields,
} from '../render/chart'
import * as toasts from '../toastStore'
import { ChartProps } from './ChartPanels'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const WORDS = { categories: ['Q1', 'Q2', 'Q3', 'Q4'], series: ['Umsatz', 'Kosten'], parts: ['Miete', 'Essen', 'Freizeit', 'Sparen'], locale: 'de' }
const grouped = CHART_PRESETS.find((one) => one.id === 'grouped')!

function chart(fields: Partial<ChartFields> = {}, width = 600, height = 400): Element {
  return { id: 'c', type: 'chart', name: '', x: 0, y: 0, width, height, rotation: 0, opacity: 1, chart: { ...exampleChart(grouped, WORDS), ...fields } }
}

/** A canvas that only writes down the texts drawn on it. */
function texts(element: Element): string[] {
  const drawn: string[] = []
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key === 'fillText') return (text: string) => drawn.push(text)
      if (key === 'measureText') return (text: string) => ({ width: text.length * 6 })
      if (key in target) return target[key]
      return () => undefined
    },
    set(target, key, value) {
      target[key] = value
      return true
    },
  })
  drawChart(ctx as unknown as CanvasRenderingContext2D, element)
  return drawn
}

describe('a CSV file', () => {
  it('finds its delimiter: semicolons from a German spreadsheet, commas, tabs, bars', () => {
    expect(csvDelimiter('Monat;Umsatz;Kosten\nJan;1.234,5;800\nFeb;1.350;910,25\n')).toBe(';')
    expect(csvDelimiter('Month,Sales\nJan,"1,234.5"\nFeb,1350\n')).toBe(',')
    expect(csvDelimiter('Monat\tUmsatz\nJan\t12,5\n')).toBe('\t')
    expect(csvDelimiter('a|b|c\n1|2|3\n')).toBe('|')
    // Decimal commas in a semicolon file do not make it a comma file.
    expect(csvDelimiter('Q;Wert\nQ1;12,5\nQ2;13,75\nQ3;9,1\n')).toBe(';')
  })

  it('reads quoted cells with delimiters, doubled quotes and line breaks; drops a byte order mark and empty lines', () => {
    expect(parseCsv('﻿Name;"Wert; netto"\r\n"Sagt ""hallo""";"1,5"\r\n"zwei\nZeilen";2\r\n\r\n\r\n')).toEqual([
      ['Name', 'Wert; netto'],
      ['Sagt "hallo"', '1,5'],
      ['zwei\nZeilen', '2'],
    ])
    expect(parseCsv('nur\neine\nSpalte')).toEqual([['nur'], ['eine'], ['Spalte']])
  })

  it('reads UTF-8 and the Windows-1252 Excel writes', () => {
    expect(decodeCsv(new TextEncoder().encode('Mär;Größe'))).toBe('Mär;Größe')
    expect(decodeCsv(new Uint8Array([0x4d, 0xe4, 0x72, 0x3b, 0x80]))).toBe('Mär;€')
  })

  it('gives the chart its numbers with a decimal comma or point as the file writes them', () => {
    const fields = chartOf(chart())
    const german = fromGrid(parseCsv(';Umsatz;Kosten\nJan;1.234,5;800\nFeb;1.350;910,25\n'), fields)
    expect(german.labels).toEqual(['Jan', 'Feb'])
    expect(german.series.map((one) => one.values)).toEqual([
      [1234.5, 1350],
      [800, 910.25],
    ])
    const english = fromGrid(parseCsv(',Sales\nJan,"1,234.5"\nFeb,1350.25\n'), { ...fields, locale: 'en' })
    expect(english.series[0].values).toEqual([1234.5, 1350.25])
  })

  it('is refused when too big or empty, and says when rows or series were cut', async () => {
    expect(await readCsvFile(new Blob([new Uint8Array(MAX_CSV_BYTES + 1)]))).toBe('tooBig')
    expect(await readCsvFile(new Blob([';;\n;;\n']))).toBe('empty')
    const long = ['Monat;Wert', ...Array.from({ length: 60 }, (_, index) => `M${index};${index}`)].join('\n')
    const read = await readCsvFile(new Blob([long]))
    expect(read).toMatchObject({ cut: true })
    expect(await readCsvFile(new Blob(['a;b\n1;2']))).toMatchObject({ cut: false, rows: [['a', 'b'], ['1', '2']] })
  })
})

describe('a unit in the cells', () => {
  it('is found when every value shares it, and taken off the numbers', () => {
    const grid = parseCsv(';Strecke\nMo;12 km\nDi;3,5 km\nMi;\n')
    expect(gridUnit(grid)).toEqual({ prefix: '', suffix: 'km' })
    expect(fromGrid(grid, chartOf(chart())).series[0].values).toEqual([12, 3.5, null])
    expect(gridUnit([[''], ['a', '€ 3,50'], ['b', '€ 12']])).toEqual({ prefix: '€', suffix: '' })
    expect(gridUnit([[''], ['a', '45 %'], ['b', '12 %']])).toEqual({ prefix: '', suffix: '%' })
  })

  it('is none when the cells differ or hold plain numbers', () => {
    expect(gridUnit([[''], ['a', '12 km'], ['b', '3 m']])).toBeNull()
    expect(gridUnit([[''], ['a', '12'], ['b', '3,5']])).toBeNull()
    expect(gridUnit([[''], ['a', 'viel'], ['b', '3']])).toBeNull()
  })
})

describe('the unit of a chart', () => {
  const de = { locale: 'de', prefix: '', suffix: '' }
  const en = { ...de, locale: 'en' }

  it('stands with the space each language writes', () => {
    expect(withUnit('12', { ...de, suffix: '%' })).toBe('12 %')
    expect(withUnit('12', { ...en, suffix: '%' })).toBe('12%')
    expect(withUnit('12', { ...de, suffix: '€' })).toBe('12 €')
    expect(withUnit('12', { ...en, suffix: 'km' })).toBe('12 km')
    expect(withUnit('12', { ...en, prefix: '$' })).toBe('$12')
    expect(withUnit('12', { ...de, prefix: 'CHF' })).toBe('CHF 12')
    expect(withUnit('20', { ...de, suffix: '°' })).toBe('20°')
    expect(withUnit('20', { ...de, suffix: '°C' })).toBe('20 °C')
    expect(withUnit('5', { ...de, suffix: ' Stück' })).toBe('5 Stück')
    expect(valueText(1234.5, { ...de, suffix: '€' })).toBe('1.234,5 €')
  })

  it('is kept short and plain', () => {
    const fields = chartOf(chart({ prefix: 'ab\nc', suffix: 'x'.repeat(40) } as Partial<ChartFields>))
    expect(fields.prefix).toBe('ab c')
    expect(fields.suffix).toHaveLength(12)
  })

  it('is empty on a chart made before, which draws exactly as it did', () => {
    const before = chart()
    delete (before.chart as Record<string, unknown>).prefix
    delete (before.chart as Record<string, unknown>).suffix
    const fields = chartOf(before)
    expect([fields.prefix, fields.suffix]).toEqual(['', ''])
    expect(valueText(1234.5, fields)).toBe(formatValue(1234.5, 'de'))
    expect(texts(before)).toEqual(texts(chart()))
  })

  it('shows on the value axis and over the bars, not on the labels', () => {
    const drawn = texts(chart({ suffix: '€', showValues: true }))
    expect(drawn).toContain('0 €')
    expect(drawn).toContain('24 €')
    expect(drawn).toContain('Q1')
    expect(drawn).not.toContain('Q1 €')
    const bars = texts(chart({ kind: 'bar', prefix: '$', locale: 'en', showValues: true }))
    expect(bars).toContain('$12')
    const lines = texts(chart({ kind: 'line', suffix: 'km', showValues: true }))
    expect(lines).toContain('19 km')
  })
})

describe('the chart panel', () => {
  let box: HTMLDivElement
  let root: Root
  let changes: Partial<Element>[]

  beforeEach(async () => {
    changes = []
    await i18n.changeLanguage('de')
    box = document.createElement('div')
    document.body.append(box)
    root = createRoot(box)
  })

  afterEach(() => {
    act(() => root.unmount())
    box.remove()
    vi.restoreAllMocks()
  })

  const show = (element: Element) =>
    act(async () => root.render(<ChartProps element={element} elements={[element]} colors={[]} onChange={(patch) => changes.push(patch)} onFont={() => undefined} />))

  it('replaces the table with a CSV file and takes its unit', async () => {
    const toast = vi.spyOn(toasts, 'showToast')
    await show(chart())
    const input = box.querySelector<HTMLInputElement>('[data-testid="chart-csv-file"]')!
    const file = new File([';Strecke\nMo;12 km\nDi;3,5 km\n'], 'laufen.csv', { type: 'text/csv' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise((done) => setTimeout(done, 0))
    })
    const made = changes.at(-1)!.chart as ChartFields
    expect(made.labels).toEqual(['Mo', 'Di'])
    expect(made.series).toHaveLength(1)
    expect(made.series[0]).toMatchObject({ name: 'Strecke', values: [12, 3.5] })
    expect(made.suffix).toBe('km')
    expect(toast).toHaveBeenCalledWith('„laufen.csv“ übernommen.')
  })

  it('takes a unit typed before or after the number when the field is left', async () => {
    await show(chart())
    const suffix = box.querySelector<HTMLInputElement>('[data-testid="chart-suffix"]')!
    expect(box.querySelector('[data-testid="chart-unit"]')!.textContent).toContain('Nach der Zahl')
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(suffix, '€')
      suffix.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => suffix.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    expect((changes.at(-1)!.chart as ChartFields).suffix).toBe('€')
  })

  it('has no unit for a pie, which shows shares', async () => {
    await show(chart({ ...exampleChart(CHART_PRESETS.find((one) => one.id === 'pie')!, WORDS) }))
    expect(box.querySelector('[data-testid="chart-unit"]')).toBeNull()
  })
})
