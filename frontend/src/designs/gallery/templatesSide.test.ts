/** The side part "Vorlagen": where the pages of a template land, and which come first. */
import { describe, expect, it } from 'vitest'

import { blankPage, MAX_PAGES, type DesignDocument, type Page } from '../model'
import { insertPages } from '../workbench/ops'
import { sameFormat } from './api'

const box = { id: 'e1', type: 'shape', name: '', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1 }
const full = (): Page => ({ ...blankPage(), elements: [{ ...box }] })
const doc = (pages: Page[]): DesignDocument => ({ schema: 1, format: { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }, pages })

describe('insertPages', () => {
  it('puts the first page in place of an empty one and the others after it', () => {
    const empty = blankPage()
    const made = insertPages(doc([full(), empty]), 1, [full(), full()])!
    expect(made.index).toBe(1)
    expect(made.doc.pages).toHaveLength(3)
    expect(made.doc.pages.map((page) => page.id)).not.toContain(empty.id)
  })

  it('puts all pages after a page with content, with new ids', () => {
    const first = full()
    const given = [full(), full()]
    const made = insertPages(doc([first, full()]), 0, given)!
    expect(made.index).toBe(1)
    expect(made.doc.pages).toHaveLength(4)
    expect(made.doc.pages[0]).toBe(first)
    expect(made.doc.pages[1].elements[0].id).not.toBe(given[0].elements[0].id)
    expect(made.doc.pages[1].id).not.toBe(given[0].id)
  })

  it('refuses more than MAX_PAGES pages and counts the replaced one', () => {
    const many = Array.from({ length: MAX_PAGES - 1 }, full)
    expect(insertPages(doc(many), 0, [full(), full()])).toBeNull()
    expect(insertPages(doc([...many, blankPage()]), MAX_PAGES - 1, [full()])).not.toBeNull()
  })
})

describe('sameFormat', () => {
  const format = { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' as const }
  it('knows the format by key or by size', () => {
    expect(sameFormat({ format_key: 'instagram-post', width: 1, height: 1, unit: 'px' }, format)).toBe(true)
    expect(sameFormat({ format_key: '', width: 1080, height: 1080, unit: 'px' }, format)).toBe(true)
    expect(sameFormat({ format_key: 'postcard-a6', width: 148, height: 105, unit: 'mm' }, format)).toBe(false)
  })
})
