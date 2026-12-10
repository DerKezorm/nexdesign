/**
 * "Animationen anhalten" holds everywhere a thing moves, the moving stickers of the gallery too; and until it was
 * chosen in this browser, a change of the system's wish for less motion counts at once, without reloading.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { allStickers } from './stickers'
import { motionStopped, stopMotion, useMotionStopped } from './stillMotion'
import { playingTile, playTile, stopAllTiles } from './tilePlay'
import { StickerPicture } from './workbench/gallery/moving'
import { ViewOptions } from './workbench/RestPanels'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const drawn = vi.hoisted(() => ({ times: [] as (number | undefined)[] }))
vi.mock('./stickers', async (original) => {
  const real = await original<typeof import('./stickers')>()
  return { ...real, drawSticker: (_ctx: unknown, _element: unknown, time?: number) => void drawn.times.push(time) }
})

let box: HTMLDivElement
let root: Root
let changes: (() => void)[] = []
let reduce = false

beforeEach(() => {
  changes = []
  reduce = false
  drawn.times = []
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return reduce && query.includes('reduce')
    },
    addEventListener: (_type: string, listener: () => void) => changes.push(listener),
    removeEventListener: () => undefined,
  }))
  const fake = { setTransform() {}, clearRect() {}, translate() {} }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake as unknown as CanvasRenderingContext2D)
  vi.stubGlobal('requestAnimationFrame', () => 0)
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  localStorage.clear()
  stopAllTiles()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Shown() {
  return <p data-testid="still">{useMotionStopped() ? 'still' : 'moving'}</p>
}

describe('pausing animations', () => {
  it('follows a change of the system at once while nothing was chosen here', async () => {
    await act(async () => root.render(<Shown />))
    const shown = () => box.querySelector('[data-testid="still"]')!.textContent
    expect(shown()).toBe('moving')
    reduce = true
    await act(async () => changes.forEach((listener) => listener()))
    expect(shown()).toBe('still')
    // Chosen here: the system's wish does not count any more.
    await act(async () => stopMotion(false))
    expect(shown()).toBe('moving')
    await act(async () => changes.forEach((listener) => listener()))
    expect(shown()).toBe('moving')
  })

  it('keeps a moving sticker of the gallery still under the pointer', async () => {
    const def = allStickers()[0]
    stopMotion(true)
    await act(async () => root.render(<StickerPicture def={def} />))
    const picture = box.querySelector('canvas')!
    await act(async () => picture.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })))
    await act(async () => picture.dispatchEvent(new PointerEvent('pointerenter')))
    expect(drawn.times.length).toBeGreaterThan(0)
    expect(drawn.times.every((time) => time === undefined)).toBe(true)
    // Not paused: under the pointer it plays (drawn with a time).
    drawn.times = []
    await act(async () => stopMotion(false))
    expect(drawn.times.some((time) => time !== undefined)).toBe(true)
  })

  it('is ticked in the view menu of the workbench: the tick keeps it for this browser and stops a playing tile', async () => {
    await act(async () => root.render(<ViewOptions margins={false} bleed={false} canBleed={false} onMargins={() => undefined} onBleed={() => undefined} />))
    playTile('a')
    expect(playingTile()).toBe('a')
    await act(async () => document.querySelector<HTMLElement>('[data-testid="view-options"]')!.click())
    const tick = () => document.querySelector<HTMLInputElement>('[data-testid="view-still"]')!
    expect(tick().checked).toBe(false)
    await act(async () => tick().click())
    expect(motionStopped()).toBe(true)
    expect(localStorage.getItem('nexdesign.stillMotion')).toBe('1')
    expect(playingTile()).toBeNull()
    expect(tick().checked).toBe(true)
    await act(async () => tick().click())
    expect(localStorage.getItem('nexdesign.stillMotion')).toBe('0')
    expect(tick().checked).toBe(false)
  })
})
