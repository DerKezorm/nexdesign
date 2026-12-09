// Comments on a design: counts for the floating bar and the order of the side part.
import { describe, expect, it } from 'vitest'

import { elementLabel, openCounts, ordered, type CommentThread } from './api'

const thread = (id: string, page: string, element: string | null, resolved = false): CommentThread => ({
  id,
  page_id: page,
  element_id: element,
  author: null,
  text: id,
  created_at: '2026-12-08T10:00:00Z',
  edited: false,
  mine: false,
  can_delete: false,
  resolved,
  answers: [],
})

describe('openCounts', () => {
  it('counts the open threads per element, not the done ones or those on a page', () => {
    const counts = openCounts([thread('a', 'p1', 'e1'), thread('b', 'p1', 'e1'), thread('c', 'p1', 'e1', true), thread('d', 'p1', null), thread('e', 'p2', 'e2')])
    expect([...counts]).toEqual([
      ['e1', 2],
      ['e2', 1],
    ])
  })
})

describe('ordered', () => {
  const all = [thread('a', 'p1', null), thread('b', 'p2', 'e1', true), thread('c', 'p2', null), thread('d', 'p3', null), thread('e', 'gone', null)]

  it('puts the shown page first and hides the done ones', () => {
    expect(ordered(all, ['p1', 'p2', 'p3'], 'p2', false).map((one) => one.id)).toEqual(['c', 'a', 'e', 'd'])
  })

  it('shows the done ones after the open ones of their page', () => {
    expect(ordered(all, ['p1', 'p2', 'p3'], 'p2', true).map((one) => one.id)).toEqual(['c', 'b', 'a', 'e', 'd'])
  })
})

describe('elementLabel', () => {
  it('names a text by its start and other elements by their name', () => {
    const t = (key: string) => key
    const text = { id: 't', type: 'text', name: '', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, paragraphs: [{ runs: [{ text: 'Sommerfest   am See' }] }] }
    expect(elementLabel(text as never, t)).toMatch(/· Sommerfest am See$/)
    expect(elementLabel({ ...text, type: 'shape', name: 'Balken' } as never, t)).toMatch(/· Balken$/)
  })
})
