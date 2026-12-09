import { describe, expect, it } from 'vitest'

import iconNodes from 'lucide-static/icon-nodes.json'
import iconTags from 'lucide-static/tags.json'

import {
  barRects,
  cartesian,
  chartLayout,
  chartNumber,
  chartOf,
  CHART_PRESETS,
  exampleChart,
  fromGrid,
  kindsFor,
  niceScale,
  numberStyle,
  parsePasted,
  pasteGrid,
  pieSlices,
  progressValue,
  seriesPoints,
  stackSums,
  toGrid,
  valueScale,
  type ChartFields,
} from '../render/chart'
import { iconNodesOf, iconParts, nodePart, type IconNode } from '../render/icons'
import type { Element } from '../model'
import { ICON_COUNT, iconEntries, iconMatches, searchIcons } from './iconData'
import { newChart, newIcon } from './make'

const WORDS = { categories: ['Q1', 'Q2', 'Q3', 'Q4'], series: ['Umsatz', 'Kosten'], parts: ['Miete', 'Essen', 'Freizeit', 'Sparen'], locale: 'de' }
const measure = (text: string, size: number) => text.length * size * 0.55
const preset = (id: string) => CHART_PRESETS.find((one) => one.id === id)!

function chart(fields: Partial<ChartFields>, width = 600, height = 400): Element {
  return { id: 'c', type: 'chart', name: '', x: 0, y: 0, width, height, rotation: 0, opacity: 1, chart: { ...exampleChart(preset('grouped'), WORDS), ...fields } }
}

const inside = (outer: { x: number; y: number; width: number; height: number }, box: { x: number; y: number; width: number; height: number }) =>
  box.x >= outer.x - 1e-6 && box.y >= outer.y - 1e-6 && box.x + box.width <= outer.x + outer.width + 1e-6 && box.y + box.height <= outer.y + outer.height + 1e-6

describe('chart geometry', () => {
  it('every bar of every bar kind lies inside the plot and inside the element box', () => {
    for (const kind of ['column', 'stacked', 'bar', 'barStacked'] as const) {
      for (const values of [
        [12, 19, 15, 24],
        [-5, 8, 0, -12],
      ]) {
        const element = chart({ kind, series: [{ name: 'a', color: '#84cc16', values }, { name: 'b', color: '#1f2430', values: values.map((v) => v / 2) }], showValues: true })
        const fields = chartOf(element)
        const layout = chartLayout(fields, element.width, element.height, measure)
        const frame = cartesian(fields, layout.plot, layout.size, measure)
        const bars = barRects(fields, frame.inner, frame.scale)
        expect(bars.length).toBeGreaterThan(0)
        for (const bar of bars) {
          expect(inside(frame.inner, bar)).toBe(true)
          expect(inside({ x: 0, y: 0, width: element.width, height: element.height }, bar)).toBe(true)
        }
      }
    }
  })

  it('stacked bars end at the sum of their values, grouped ones side by side without overlap', () => {
    const fields = chartOf(chart({ kind: 'stacked' }))
    const sums = stackSums(fields.series, fields.labels.length)
    expect(sums.positive).toEqual([20, 30, 29, 41])
    const scale = valueScale(fields)
    expect(scale.max).toBeGreaterThanOrEqual(41)
    const inner = { x: 0, y: 0, width: 400, height: 300 }
    const bars = barRects(fields, inner, scale)
    for (let index = 0; index < 4; index++) {
      const column = bars.filter((bar) => bar.index === index)
      const top = Math.min(...column.map((bar) => bar.y))
      const height = 300 - top
      expect(height).toBeCloseTo((sums.positive[index] / scale.max) * 300, 6)
      expect(column.filter((bar) => bar.outer)).toHaveLength(1)
    }
    const grouped = barRects({ ...fields, kind: 'column' }, inner, valueScale({ ...fields, kind: 'column' }))
    for (let index = 0; index < 4; index++) {
      const [a, b] = grouped.filter((bar) => bar.index === index)
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1e-9)
    }
  })

  it('a pie\'s slices go round once from twelve o\'clock and leave out nothing but zero and less', () => {
    const slices = pieSlices([40, 25, 0, 20, -3, 15, null])
    expect(slices.map((one) => one.index)).toEqual([0, 1, 3, 5])
    const sweep = slices.reduce((sum, one) => sum + (one.end - one.start), 0)
    expect((sweep * 180) / Math.PI).toBeCloseTo(360, 9)
    expect(slices[0].start).toBeCloseTo(-Math.PI / 2, 12)
    expect(slices[slices.length - 1].end).toBeCloseTo((Math.PI * 3) / 2, 12)
    expect(slices.reduce((sum, one) => sum + one.share, 0)).toBeCloseTo(1, 12)
    expect(pieSlices([0, 0])).toEqual([])
  })

  it('progress stays between 0 and 100', () => {
    expect(progressValue(-20)).toBe(0)
    expect(progressValue(140)).toBe(100)
    expect(progressValue(Number.NaN)).toBe(0)
    expect(chartOf(chart({ kind: 'progressBar', value: 250 })).value).toBe(100)
    expect(chartOf(chart({ kind: 'progressRing', value: -1 })).value).toBe(0)
  })

  it('scales take round steps and hold every value and zero', () => {
    expect(niceScale(0, 24).ticks).toEqual([0, 5, 10, 15, 20, 25])
    expect(niceScale(-12, 8).ticks).toEqual([-15, -10, -5, 0, 5, 10])
    expect(niceScale(0, 0.7).ticks.at(-1)).toBeCloseTo(0.8, 12)
    expect(niceScale(5, 5).ticks[0]).toBe(0)
  })

  it('points of lines sit in the middle of their label, those of a scatter plot at their number', () => {
    const fields = chartOf(chart({ kind: 'line' }))
    const layout = chartLayout(fields, 600, 400, measure)
    const frame = cartesian(fields, layout.plot, layout.size, measure)
    const points = seriesPoints(fields, fields.series[0], frame)
    expect(points[0]!.x).toBeCloseTo(frame.inner.x + frame.band / 2, 9)
    for (const point of points) expect(point!.y).toBeGreaterThanOrEqual(frame.inner.y - 1e-9)
    const scatter = chartOf(chart(exampleChart(preset('scatter'), WORDS)))
    const sFrame = cartesian(scatter, chartLayout(scatter, 600, 400, measure).plot, 20, measure)
    const first = seriesPoints(scatter, scatter.series[0], sFrame)
    expect(first[0]!.x).toBeLessThan(first[5]!.x)
    expect(first[5]!.x).toBeLessThanOrEqual(sFrame.inner.x + sFrame.inner.width + 1e-9)
  })

  it('the legend takes rows when its names do not fit in one', () => {
    const fields = chartOf(chart({ legend: true }))
    const wide = chartLayout(fields, 600, 400, measure)
    const narrow = chartLayout({ ...fields, series: Array.from({ length: 8 }, (_, index) => ({ ...fields.series[0], name: `Eine lange Reihe ${index}` })) }, 600, 400, measure)
    expect(new Set(wide.legend.map((item) => item.y)).size).toBe(1)
    expect(new Set(narrow.legend.map((item) => item.y)).size).toBeGreaterThan(1)
    expect(narrow.plot.y).toBeGreaterThan(wide.plot.y)
  })
})

describe('chart data', () => {
  it('reads numbers as spreadsheets give them', () => {
    expect(chartNumber('1.234,5')).toBe(1234.5)
    expect(chartNumber('1,234.5')).toBe(1234.5)
    expect(chartNumber('12,5')).toBe(12.5)
    expect(chartNumber('12.5')).toBe(12.5)
    expect(chartNumber('1.234.567')).toBe(1234567)
    expect(chartNumber('42 %')).toBe(42)
    expect(chartNumber('€ 3,50')).toBe(3.5)
    expect(chartNumber('−7')).toBe(-7)
    expect(chartNumber('')).toBeNull()
    expect(chartNumber('abc')).toBeNull()
    expect(chartNumber('1.350', 'comma')).toBe(1350)
    expect(chartNumber('1,350', 'point')).toBe(1350)
  })

  it('a block of cells shows its decimal sign; without a hint the language decides', () => {
    expect(numberStyle(['1.200,5', '1.350'], 'en')).toBe('comma')
    expect(numberStyle(['1,350', '12.25'], 'de')).toBe('point')
    expect(numberStyle(['1.350', '980'], 'de')).toBe('comma')
    expect(numberStyle(['1,350', '980'], 'en')).toBe('point')
    const fields = chartOf(chart({}))
    const data = fromGrid(parsePasted('\t2024\nJan\t1.200,5\nFeb\t1.350\nMär\t980'), fields)
    expect(data.series[0].values).toEqual([1200.5, 1350, 980])
  })

  it('parses pasted cells by tabs, else by semicolons, without the last empty line', () => {
    expect(parsePasted('\tA\tB\r\nQ1\t1\t2\r\nQ2\t3\t4\r\n')).toEqual([
      ['', 'A', 'B'],
      ['Q1', '1', '2'],
      ['Q2', '3', '4'],
    ])
    expect(parsePasted('x;1\ny;2')).toEqual([
      ['x', '1'],
      ['y', '2'],
    ])
  })

  it('pasting into a cell fills from there and grows the grid; into the corner it replaces it', () => {
    const fields = chartOf(chart({}))
    const grid = toGrid(fields)
    const grown = pasteGrid(grid, 4, 2, parsePasted('9\t10\n11\t12'))
    expect(grown).toHaveLength(6)
    expect(grown[0]).toHaveLength(4)
    expect(grown[4].slice(2)).toEqual(['9', '10'])
    expect(grown[5].slice(2)).toEqual(['11', '12'])
    const data = fromGrid(grown, fields)
    expect(data.series).toHaveLength(3)
    expect(data.labels).toHaveLength(5)
    expect(data.series[1].values[3]).toBe(9)
    expect(data.series[0].color).toBe(fields.series[0].color)
    const replaced = fromGrid(pasteGrid(grid, 0, 0, parsePasted('\tX\nJan\t1,5\nFeb\t2')), fields)
    expect(replaced).toEqual({ labels: ['Jan', 'Feb'], series: [{ name: 'X', color: fields.series[0].color, values: [1.5, 2] }] })
  })

  it('a grid goes back to the same data; empty rows at the end fall away', () => {
    const fields = chartOf(chart({}))
    expect(fromGrid(toGrid(fields), fields)).toEqual({ labels: fields.labels, series: fields.series })
    const grid = [...toGrid(fields), ['', '', '']]
    expect(fromGrid(grid, fields).labels).toHaveLength(4)
  })

  it('offers only the kinds that fit the data', () => {
    const two = chartOf(chart({}))
    expect(kindsFor(two)).not.toContain('pie')
    expect(kindsFor({ ...two, series: [two.series[0]] })).toContain('pie')
    expect(kindsFor(two)).not.toContain('progressBar')
    expect(kindsFor({ ...two, kind: 'progressRing' })).toEqual(['progressBar', 'progressRing'])
    expect(kindsFor({ ...two, labels: ['1', '2,5', '4', '8'] })).toContain('scatter')
  })

  it('every preset makes a chart of its kind with example data that its kind fits', () => {
    for (const one of CHART_PRESETS) {
      const element = newChart(one, WORDS, one.id, { width: 1080, height: 1080 })
      const fields = chartOf(element)
      expect(fields.kind).toBe(one.kind)
      expect(kindsFor(fields)).toContain(one.kind)
      expect(element.width).toBeGreaterThan(0)
      expect(element.height).toBeGreaterThan(0)
    }
    expect(chartOf(newChart(preset('grouped'), WORDS, '', { width: 500, height: 500 })).labels).toEqual(['Q1', 'Q2', 'Q3', 'Q4'])
  })
})

describe('icons', () => {
  it('turn each kind of node into path data', () => {
    expect(nodePart('circle', { cx: 12, cy: 12, r: 10 })).toEqual({ d: 'M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12Z', closed: true, solid: false })
    expect(nodePart('line', { x1: 1, y1: 2, x2: 3, y2: 4 })).toEqual({ d: 'M1 2L3 4', closed: false, solid: false })
    expect(nodePart('polyline', { points: '1 2 3 4 5 6' })!.d).toBe('M1 2L3 4L5 6')
    expect(nodePart('polygon', { points: '1,2 3,4 5,6' })).toEqual({ d: 'M1 2L3 4L5 6Z', closed: true, solid: false })
    expect(nodePart('rect', { x: 2, y: 2, width: 20, height: 10 })!.d).toBe('M2 2H22V12H2Z')
    expect(nodePart('rect', { x: 0, y: 0, width: 10, height: 10, rx: 2 })!.d).toContain('A2 2 0 0 1 10 2')
    expect(nodePart('ellipse', { cx: 5, cy: 5, rx: 4, ry: 2 })!.d).toBe('M1 5A4 2 0 1 0 9 5A4 2 0 1 0 1 5Z')
    expect(nodePart('path', { d: 'M1 1L2 2' })!.closed).toBe(false)
    expect(nodePart('path', { d: 'M1 1L2 2Z' })!.closed).toBe(true)
    expect(nodePart('circle', { cx: 1, cy: 1, r: 1, fill: 'currentColor' })!.solid).toBe(true)
    expect(nodePart('script', {})).toBeNull()
    expect(nodePart('circle', { cx: 1, cy: 1, r: 0 })).toBeNull()
  })

  it('every icon of the set converts whole, and the count is right', () => {
    const nodes = iconNodes as unknown as Record<string, IconNode>
    expect(Object.keys(nodes)).toHaveLength(ICON_COUNT)
    for (const [name, list] of Object.entries(nodes)) {
      const parts = iconParts(list)
      expect(parts.length, name).toBe(list.length)
      for (const part of parts) expect(part.d, name).toMatch(/^\s*[Mm]\s*[-\d.]/)
    }
  })

  it('an icon element keeps its own nodes, square, and a document with other things in them draws only the pairs', () => {
    const nodes = (iconNodes as unknown as Record<string, IconNode>).heart
    const element = newIcon('heart', nodes, 'Heart', { width: 1000, height: 500 })
    expect(element.width).toBe(element.height)
    expect(element.keepRatio).toBe(true)
    expect(element.nodes).toEqual(nodes)
    expect(element.nodes).not.toBe(nodes)
    expect(iconNodesOf({ ...element, nodes: [['path', { d: 'M0 0' }], 'x', null, ['circle']] })).toEqual([['path', { d: 'M0 0' }]])
  })

  it('are found by English names and tags and by German words', () => {
    const entries = iconEntries(iconNodes as unknown as Record<string, IconNode>, iconTags as unknown as Record<string, string[]>)
    const heart = entries.find((one) => one.name === 'heart')!
    expect(iconMatches(heart, 'heart')).toBe(true)
    expect(iconMatches(heart, 'love')).toBe(true)
    expect(iconMatches(heart, 'herz')).toBe(true)
    expect(iconMatches(heart, 'auto')).toBe(false)
    expect(searchIcons(entries, 'heart')[0].name).toBe('heart')
    expect(searchIcons(entries, 'haus').some((one) => one.name === 'house')).toBe(true)
    expect(searchIcons(entries, 'kalender').some((one) => one.name === 'calendar')).toBe(true)
  })
})
