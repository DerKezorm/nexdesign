/**
 * Ending to type after a page change: the field is found on its own page, so an empty one never stays behind there.
 */
import { describe, expect, it } from 'vitest'

import type { DesignDocument, Element } from '../model'
import * as ops from './ops'
import { typingEnd } from './typingEnd'

const SIZE = { width: 1080, height: 1080 }

function twoPages(first: Element[]): DesignDocument {
  return {
    schema: 1,
    format: { key: 'custom', width: 1080, height: 1080, unit: 'px' },
    pages: [
      { id: 'p1', name: '', background: '#ffffff', elements: first },
      { id: 'p2', name: '', background: '#ffffff', elements: [] },
    ],
  } as DesignDocument
}

describe('ending to type', () => {
  it('removes an empty field from its own page, whichever page is shown', () => {
    const empty = ops.newText('body', SIZE)
    expect(typingEnd(twoPages([empty]), empty.id, false, true)).toEqual({ kind: 'remove', page: 0 })
  })

  it('takes back the step of a new field that never got a letter', () => {
    const empty = ops.newText('heading', SIZE)
    expect(typingEnd(twoPages([empty]), empty.id, true, true)).toEqual({ kind: 'dropStep' })
    expect(typingEnd(twoPages([empty]), empty.id, true, false)).toEqual({ kind: 'remove', page: 0 })
  })

  it('keeps a field with text and one that is gone', () => {
    const full = ops.newText('body', SIZE, 'Hallo')
    expect(typingEnd(twoPages([full]), full.id, true, true)).toEqual({ kind: 'keep' })
    expect(typingEnd(twoPages([]), 'gone', true, true)).toEqual({ kind: 'keep' })
  })
})
