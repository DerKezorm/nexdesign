/**
 * Moving templates: the chip "Bewegt" in the gallery and in the workbench's side part asks
 * the server for the moving ones, their tiles carry a play mark, and a tile plays its first page on its own while the
 * pointer rests on it (one tile at a time), after a long press on a touch screen, never with less motion asked for.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { nearestMiddle, playingTile, playTile, stopTile, tileTime, TILE_PAUSE, LONG_PRESS } from '../tilePlay'
import type { TemplateSummary } from './api'
import { GalleryPage } from './GalleryPage'
import { TemplatesSide } from './TemplatesSide'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
let urls: string[]

const preview = { width: 1080, height: 1080, background: '#ffffff', elements: [{ id: 'e1', type: 'shape', x: 0, y: 0, width: 10, height: 10, animation: { kind: 'pop' } }], duration: 4 }
const template = (id: string, name: string, animated: boolean): TemplateSummary => ({
  id,
  builtin: true,
  name,
  occasion: 'birthday',
  tags: [],
  description: '',
  format_key: 'instagram-post',
  format_group: 'social',
  width: 1080,
  height: 1080,
  unit: 'px',
  pages: 1,
  source: '',
  preview: animated ? preview : { ...preview, elements: [], duration: undefined },
  owner_name: null,
  own: false,
  may_withdraw: false,
  created_at: null,
  favorite: false,
  animated,
})

function answer(data: unknown): Response {
  return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

function stubMedia(matches: (query: string) => boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
}

beforeEach(async () => {
  urls = []
  await i18n.changeLanguage('de')
  stubMedia((query) => query === '(hover: hover)')
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url)
    const moving = url.includes('animated=true')
    const items = moving ? [template('b-86', 'Countdown', true)] : [template('b-86', 'Countdown', true), template('b-100', 'Urlaubstagebuch', false)]
    return answer({ items, total: items.length })
  })
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.useRealTimers()
  const now = playingTile()
  if (now) stopTile(now)
})

const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

function pointer(target: Element, type: string, pointerType: string): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  target.dispatchEvent(event)
}

describe('time on a tile', () => {
  it('plays the page from its start to its end, stands still a moment and begins again', () => {
    expect(tileTime(0, 4000)).toBe(0)
    expect(tileTime(3999, 4000)).toBe(3999)
    expect(tileTime(4000, 4000)).toBeNull()
    expect(tileTime(4000 + TILE_PAUSE - 1, 4000)).toBeNull()
    expect(tileTime(4000 + TILE_PAUSE + 250, 4000)).toBe(250)
    expect(tileTime(-5, 4000)).toBe(0)
  })

  it('on a touch screen the tile nearest the middle plays, only one at least half on the screen', () => {
    const tile = (key: string, top: number) => ({ key, top, bottom: top + 200, left: 0, right: 200 })
    // A screen of 200 × 800: the middle is at 400.
    expect(nearestMiddle([tile('a', 0), tile('b', 320), tile('c', 700)], 200, 800)).toBe('b')
    // "c" shows with only 100 of its 200 px … still half; "d" shows 50 px.
    expect(nearestMiddle([tile('c', 700), tile('d', 750)], 200, 800)).toBe('c')
    expect(nearestMiddle([tile('d', 750), tile('e', -150)], 200, 800)).toBeNull()
    expect(nearestMiddle([], 200, 800)).toBeNull()
  })

  it('one tile at a time, none where the system asks for less motion', () => {
    playTile('a')
    playTile('b')
    expect(playingTile()).toBe('b')
    stopTile('a')
    expect(playingTile()).toBe('b')
    stopTile('b')
    expect(playingTile()).toBeNull()
    stubMedia((query) => query === '(prefers-reduced-motion: reduce)')
    playTile('a')
    expect(playingTile()).toBeNull()
  })
})

describe('the gallery', () => {
  const tiles = () => [...box.querySelectorAll<HTMLElement>('[data-testid="template-tile"]')]

  it('asks for the moving templates, marks them and plays one under the pointer', async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <GalleryPage />
        </MemoryRouter>,
      ),
    )
    await settle()
    expect(tiles()).toHaveLength(2)
    const [moving, still] = tiles()
    expect(moving.querySelector('[data-testid="template-moving"]')!.textContent).toBe('Bewegt sich')
    expect(still.querySelector('[data-testid="template-moving"]')).toBeNull()

    await act(async () => pointer(moving, 'pointerover', 'mouse'))
    expect(moving.dataset.playing).toBe('true')
    // A still template never plays; the one that played stops when the pointer goes.
    await act(async () => pointer(still, 'pointerover', 'mouse'))
    expect(still.dataset.playing).toBeUndefined()
    await act(async () => pointer(moving, 'pointerout', 'mouse'))
    expect(moving.dataset.playing).toBeUndefined()

    const chip = box.querySelector<HTMLButtonElement>('[data-testid="gallery-moving"]')!
    expect(chip.textContent).toBe('Bewegt')
    await act(async () => chip.click())
    await settle()
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(urls.at(-1)).toContain('animated=true')
    expect(tiles()).toHaveLength(1)
  })

  it('plays nothing with less motion asked for', async () => {
    stubMedia((query) => query === '(hover: hover)' || query === '(prefers-reduced-motion: reduce)')
    await act(async () =>
      root.render(
        <MemoryRouter>
          <GalleryPage />
        </MemoryRouter>,
      ),
    )
    await settle()
    await act(async () => pointer(tiles()[0], 'pointerover', 'mouse'))
    expect(tiles()[0].dataset.playing).toBeUndefined()
    // The mark stays: it says what the template does.
    expect(tiles()[0].querySelector('[data-testid="template-moving"]')).not.toBeNull()
  })
})

describe('the side part of the workbench', () => {
  it('has the chip "Bewegt" and plays a tile after a long press on a touch screen', async () => {
    stubMedia(() => false)
    await act(async () => root.render(<TemplatesSide design="d1" format={{ key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }} onPages={() => undefined} />))
    await settle()
    const chip = box.querySelector<HTMLButtonElement>('[data-testid="templates-moving"]')!
    await act(async () => chip.click())
    await act(async () => await new Promise((done) => setTimeout(done, 20)))
    expect(urls.at(-1)).toContain('animated=true')
    const tile = box.querySelector<HTMLElement>('[data-testid="templates-tile"]')!
    expect(tile.querySelector('[data-testid="template-moving"]')).not.toBeNull()
    vi.useFakeTimers()
    await act(async () => pointer(tile, 'pointerdown', 'touch'))
    expect(tile.dataset.playing).toBeUndefined()
    await act(async () => vi.advanceTimersByTime(LONG_PRESS))
    expect(tile.dataset.playing).toBe('true')
  })
})
