// Tables without the screen.
import { describe, expect, it } from 'vitest'

import { clipboardTable, deleteCols, deleteRows, insertCol, insertRow, linesOf, newTableFields, rangeKind, setLines, tableLayout, tableOf, withTable } from '../render/table'
import { plainText } from '../render/text'
import { newTable } from './make'
import { resized } from './ops'

const page = { width: 1080, height: 1080 }

describe('tables', () => {
  it('inserts an empty table of the chosen size in the middle of the page', () => {
    const table = newTable(4, 2, 'Tabelle', page)!
    const fields = tableOf(table)
    expect(fields.rows).toHaveLength(4)
    expect(fields.cols).toHaveLength(2)
    expect(table.x + table.width / 2).toBeCloseTo(540)
    expect(table.y + table.height / 2).toBeCloseTo(540)
    expect(fields.cells.flat().every((cell) => plainText(cell.paragraphs) === '')).toBe(true)
  })

  it('adds and deletes rows and columns; the last one takes the table away', () => {
    let fields = newTableFields(4, 2, 600, 20)
    fields = insertRow(fields, 2)
    expect(fields.rows).toHaveLength(5)
    expect(fields.h).toHaveLength(6)
    expect(fields.v).toHaveLength(5)
    fields = insertCol(fields, 2)
    expect(fields.cols).toHaveLength(3)
    expect(fields.cols.reduce((a, b) => a + b, 0)).toBeCloseTo(600)
    expect(fields.v[0]).toHaveLength(4)
    expect(fields.h[0]).toHaveLength(3)
    expect(deleteRows(fields, 0, 3)!.rows).toHaveLength(1)
    expect(deleteRows(fields, 0, 4)).toBeNull()
    expect(deleteCols(fields, 0, 2)).toBeNull()
    expect(deleteCols(fields, 1, 1)!.v[0]).toHaveLength(3)
  })

  it('names what is chosen: a row, a column or cells', () => {
    const fields = newTableFields(4, 2, 600, 20)
    expect(rangeKind(fields, { r0: 2, c0: 0, r1: 2, c1: 1 })).toBe('row')
    expect(rangeKind(fields, { r0: 0, c0: 1, r1: 3, c1: 1 })).toBe('col')
    expect(rangeKind(fields, { r0: 0, c0: 0, r1: 1, c1: 1 })).toBe('cells')
  })

  it('sets lines only for the chosen cells and knows the kind again', () => {
    const fields = newTableFields(3, 3, 600, 20)
    const range = { r0: 1, c0: 0, r1: 1, c1: 2 }
    const made = setLines(fields, range, 'horizontal', 2)
    expect(linesOf(made, range)).toEqual({ kind: 'horizontal', width: 2 })
    expect(made.h[0]).toEqual([1, 1, 1])
    expect(made.v[0]).toEqual([1, 1, 1, 1])
    expect(made.v[1]).toEqual([0, 0, 0, 0])
    expect(linesOf(setLines(fields, range, 'none', 1), range).kind).toBe('none')
    expect(linesOf(setLines(fields, range, 'outer', 3), range)).toEqual({ kind: 'outer', width: 3 })
  })

  it('makes a row higher for long text and keeps the column', () => {
    const fields = newTableFields(2, 2, 200, 20)
    const before = tableLayout(fields)
    fields.cells[0][0] = { ...fields.cells[0][0], paragraphs: [{ runs: [{ text: 'Donaudampfschifffahrtsgesellschaft 1.234.567,89 €' }] }] }
    const after = tableLayout(fields)
    expect(after.heights[0]).toBeGreaterThan(before.heights[0])
    expect(after.width).toBeCloseTo(before.width)
  })

  it('keeps cell texts exactly, as text', () => {
    const typed = '  Ä ö ü ß 🎃 € <script>alert(1)</script>  '
    const fields = tableOf({ cols: [100], rows: [40], cells: [[{ paragraphs: [{ runs: [{ text: typed }] }] }]] })
    expect(plainText(fields.cells[0][0].paragraphs)).toBe(typed)
  })

  it('takes tables from the clipboard as text only', () => {
    const html = '<table><tr><th style="color:red"><b>Gericht</b></th><td>Preis</td></tr><tr><td>Suppe<br>klein</td><td>4,50&nbsp;€</td></tr></table>'
    expect(clipboardTable(html, '')).toEqual([['Gericht', 'Preis'], ['Suppe\nklein', '4,50 €']])
    expect(clipboardTable('', 'a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']])
    expect(clipboardTable('', 'only text')).toBeNull()
    const table = newTable(0, 0, 'Tabelle', page, [['a', 'b'], ['c']])!
    expect(tableOf(table).cols).toHaveLength(2)
    expect(plainText(tableOf(table).cells[1][1].paragraphs)).toBe('')
  })

  it('scales with its handles', () => {
    const table = withTable({ id: 't', type: 'table', name: '', x: 0, y: 0, width: 0, height: 0, rotation: 0, opacity: 1 }, newTableFields(2, 2, 400, 20))
    const bigger = resized(table, 800, table.height * 2)
    expect(tableOf(bigger).cols).toEqual([400, 400])
    expect(bigger.width).toBeCloseTo(800)
  })
})
