// Pictures of big posters in 2× are larger than a browser can draw: the dialog knows before it tries.
import { describe, expect, it } from 'vitest'

import { pagePx, type DesignFormat } from '../model'
import { pictureFits } from './render'

const desktop = { side: 16_384, area: 60_000_000 }
const iphone = { side: 16_384, area: 16_777_216 }
const a0: DesignFormat = { key: 'poster-a0', width: 841, height: 1189, unit: 'mm' }
const a1: DesignFormat = { key: 'poster-a1', width: 594, height: 841, unit: 'mm' }
const rollUp: DesignFormat = { key: 'roll-up', width: 850, height: 2000, unit: 'mm' }
const post: DesignFormat = { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }

describe('pictures a browser can draw', () => {
  it('big posters in 2× do not fit, in 1× they do; a post fits always', () => {
    expect(pictureFits(a0, pagePx(a0), 2, desktop)).toBe(false)
    expect(pictureFits(a0, pagePx(a0), 1, desktop)).toBe(true)
    expect(pictureFits(a1, pagePx(a1), 2, desktop)).toBe(false)
    expect(pictureFits(rollUp, pagePx(rollUp), 2, desktop)).toBe(false)
    expect(pictureFits(rollUp, pagePx(rollUp), 1, desktop)).toBe(true)
    expect(pictureFits(post, pagePx(post), 2, desktop)).toBe(true)
  })

  it('on an iPhone or iPad the limit is lower', () => {
    expect(pictureFits(a0, pagePx(a0), 1, iphone)).toBe(false)
    expect(pictureFits(rollUp, pagePx(rollUp), 1, iphone)).toBe(false)
    expect(pictureFits(post, pagePx(post), 2, iphone)).toBe(true)
  })
})
