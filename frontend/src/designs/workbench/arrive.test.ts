import { describe, expect, it } from 'vitest'

import type { DesignDocument, Element } from '../model'
import { landed, topOf, type Aim } from './arrive'
import * as ops from './ops'

const text = (id: string): Element => ({ id, type: 'text', name: id, x: 10, y: 10, width: 100, height: 40, rotation: 0, opacity: 1 })
const frame = (id: string): Element => ({ id, type: 'frame', name: id, x: 0, y: 0, width: 200, height: 200, rotation: 0, opacity: 1 })
const image = (id: string): Element => ({ id, type: 'image', name: id, image: 'img-1', x: 0, y: 0, width: 50, height: 50, rotation: 0, opacity: 1 })

function design(): DesignDocument {
  return {
    schema: 1,
    format: { key: 'custom', width: 1080, height: 1080, unit: 'px' },
    pages: [{ id: 'p1', name: '', background: '#ffffff', elements: [frame('f1')] }],
  } as DesignDocument
}

describe('what arrives after a wait', () => {
  it('lands on the document as it is when it arrives, keeping what happened meanwhile', () => {
    const before = design()
    const aim: Aim = { page: before.pages[0].id }
    // Meanwhile: a new page with a text on it.
    const added = ops.addPage(before, 0)
    const meanwhile = ops.withElements(added.doc, added.index, (list) => [...list, text('t1')])
    const made = landed(meanwhile, aim, image('i1'))
    expect(made).not.toBeNull()
    expect(made!.doc.pages).toHaveLength(2)
    expect(made!.doc.pages[1].elements.map((one) => one.id)).toEqual(['t1'])
    expect(made!.doc.pages[0].elements.map((one) => one.id)).toEqual(['f1', 'i1'])
    expect(made!.index).toBe(0)
    expect(made!.chosen).toBe('i1')
  })

  it('finds its page by id when pages moved', () => {
    const before = design()
    const added = ops.addPage(before, 0)
    const moved = ops.shiftPage(added.doc, 0, 1).doc
    const made = landed(moved, { page: 'p1' }, image('i1'))
    expect(made!.index).toBe(1)
    expect(made!.doc.pages[1].elements.map((one) => one.id)).toEqual(['f1', 'i1'])
  })

  it('fills the frame it was meant for, also inside a group made meanwhile', () => {
    const before = design()
    const withText = ops.withElements(before, 0, (list) => [...list, text('t1')])
    const grouped = ops.group(withText.pages[0].elements, ['f1', 't1'])
    const meanwhile = ops.withElements(withText, 0, () => grouped.elements)
    const made = landed(meanwhile, { page: 'p1', frame: 'f1' }, null, (one) => ({ ...one, image: 'img-9' }))
    expect(made!.chosen).toBe(grouped.id)
    expect(topOf(made!.doc.pages[0].elements, 'f1')).toBe(grouped.id)
    const group = made!.doc.pages[0].elements[0]
    expect(group.children?.find((one) => one.id === 'f1')?.image).toBe('img-9')
  })

  it('lands nowhere when its page or its frame went meanwhile', () => {
    const before = design()
    const added = ops.addPage(before, 0)
    const pageGone = ops.deletePage(added.doc, 0).doc
    expect(landed(pageGone, { page: 'p1' }, image('i1'))).toBeNull()
    const frameGone = ops.withElements(before, 0, (list) => ops.remove(list, ['f1']))
    expect(landed(frameGone, { page: 'p1', frame: 'f1' }, null, (one) => one)).toBeNull()
  })
})
