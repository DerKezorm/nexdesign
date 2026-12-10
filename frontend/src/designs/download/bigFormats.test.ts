// Pictures of big posters: nothing is closed that this browser can draw, and what it cannot is known before it tries.
import { describe, expect, it } from 'vitest'

import { pagePx, type DesignFormat } from '../model'
import { canvasDraws, pictureFits, type Probe } from './render'

const a0: DesignFormat = { key: 'poster-a0', width: 841, height: 1189, unit: 'mm' }
const a1: DesignFormat = { key: 'poster-a1', width: 594, height: 841, unit: 'mm' }
const rollUp: DesignFormat = { key: 'roll-up', width: 850, height: 2000, unit: 'mm' }
const post: DesignFormat = { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }

/** A browser that draws up to ``area`` pixels and ``side`` a side, counting what it was asked to try. */
function browser(area: number, side: number) {
  const tried: string[] = []
  const probe: Probe = (width, height) => {
    tried.push(`${width}x${height}`)
    return width <= side && height <= side && width * height <= area
  }
  return { tried, draws: (width: number, height: number) => canvasDraws(width, height, probe) }
}

describe('pictures a browser can draw', () => {
  it('are tried on the browser itself: A1 in 2× is open where the browser draws it', () => {
    const chrome = browser(268_435_456, 32_767)
    expect(pictureFits(a1, pagePx(a1), 2, chrome.draws)).toBe(true)
    expect(pictureFits(a0, pagePx(a0), 2, chrome.draws)).toBe(true)
    expect(pictureFits(rollUp, pagePx(rollUp), 2, chrome.draws)).toBe(true)
    expect(pictureFits(post, pagePx(post), 2, chrome.draws)).toBe(true)
  })

  it('are closed where the browser cannot draw them, as on an iPhone', () => {
    const iphone = browser(16_777_216, 16_384)
    expect(pictureFits(a0, pagePx(a0), 1, iphone.draws)).toBe(false)
    expect(pictureFits(rollUp, pagePx(rollUp), 1, iphone.draws)).toBe(false)
    expect(pictureFits(post, pagePx(post), 2, iphone.draws)).toBe(true)
  })

  it('are tried once per size, and not at all when every browser draws them', () => {
    const chrome = browser(268_435_456, 32_767)
    pictureFits(a1, pagePx(a1), 2, chrome.draws)
    pictureFits(a1, pagePx(a1), 2, chrome.draws)
    pictureFits(post, pagePx(post), 2, chrome.draws)
    expect(chrome.tried).toHaveLength(2)
    expect(chrome.tried[0]).toBe('1x1')
  })

  it('follow the known limits where nothing can be tried', () => {
    const apple = { side: 16_384, area: 16_777_216 }
    const desktop = { side: 32_767, area: 268_435_456 }
    expect(canvasDraws(7_016, 9_933, () => null, desktop)).toBe(true)
    expect(canvasDraws(7_016, 9_933, () => null, apple)).toBe(false)
  })
})
