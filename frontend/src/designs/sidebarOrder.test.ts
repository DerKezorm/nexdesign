/**
 * The trash is the last of the sidebar's places and scrolls with them, as in the other nex apps; only the account
 * stands at the foot.
 */
import { describe, expect, it } from 'vitest'

import { SIDEBAR_SECTIONS } from '../extensions'
import './register'

describe('the places of the sidebar', () => {
  it('end with the trash', () => {
    const keys = SIDEBAR_SECTIONS.map((section) => section.key)
    expect(keys.at(-1)).toBe('trash')
    expect(keys.indexOf('designs')).toBeLessThan(keys.indexOf('trash'))
  })
})
