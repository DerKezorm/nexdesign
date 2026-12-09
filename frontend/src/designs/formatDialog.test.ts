import { beforeEach, describe, expect, it } from 'vitest'

import { FORMATS } from './formats'
import { kindOf, sheetSize } from './formatSketch'
import { POPULAR, popularFormats, recentFormats, rememberFormat } from './recentFormats'

describe('the dialog "Neues Design"', () => {
  beforeEach(() => localStorage.clear())

  it('remembers the last four predefined formats, newest first, each once', () => {
    for (const key of ['a4', 'flyer-a5', 'logo', 'a4', 'bookmark', 'instagram-post']) rememberFormat(key)
    expect(recentFormats().map((format) => format.key)).toEqual(['instagram-post', 'bookmark', 'a4', 'logo'])
  })

  it('forgets what is not a format and survives a broken store', () => {
    rememberFormat('no-such-format')
    expect(recentFormats()).toEqual([])
    localStorage.setItem('nexdesign.recentFormats', '{broken')
    expect(recentFormats()).toEqual([])
    localStorage.setItem('nexdesign.recentFormats', JSON.stringify(['gone', 'a4', 7]))
    expect(recentFormats().map((format) => format.key)).toEqual(['a4'])
  })

  it('shows only formats that exist as popular ones', () => {
    expect(popularFormats().map((format) => format.key)).toEqual(POPULAR)
  })

  it('draws every format in its true proportions inside the box', () => {
    for (const format of FORMATS) {
      const sheet = sheetSize(format.width, format.height, { w: 132, h: 78 })
      expect(sheet.w).toBeLessThanOrEqual(132)
      expect(sheet.h).toBeLessThanOrEqual(78)
      if (sheet.w > 10 && sheet.h > 10) expect(Math.abs(sheet.w / sheet.h - format.width / format.height)).toBeLessThan(0.08 * (format.width / format.height))
    }
    expect(sheetSize(1080, 1920, { w: 132, h: 78 })).toEqual({ w: 44, h: 78 })
  })

  it('gives every format a small layout of its own kind, an own size the blank one', () => {
    expect(kindOf('instagram-story')).toBe('story')
    expect(kindOf('poster-a3-landscape')).toBe('poster')
    expect(kindOf('roll-up')).toBe('poster')
    expect(kindOf(null)).toBe('blank')
    for (const format of FORMATS) expect(kindOf(format.key)).not.toBe('blank')
  })
})
