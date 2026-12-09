/**
 * Favourites: the star on a design or a template changes at once and tells the server; a refusal puts it back with a
 * toast. The gallery's chip "Favoriten" asks the server for the starred ones only, and a template that loses its star
 * there leaves the list. A tile without the flag (or without a handler) shows no star.
 */
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import type { DesignSummary } from './api'
import { DesignItem } from './DesignsPage'
import { FavoriteStar } from './FavoriteStar'
import { GalleryPage } from './gallery/GalleryPage'
import type { TemplateSummary } from './gallery/api'
import * as toasts from './toastStore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
let calls: { url: string; method: string; body: unknown }[]
let refuse: boolean

const template = (id: string, name: string, favorite: boolean): TemplateSummary => ({
  id,
  builtin: id.startsWith('b-'),
  name,
  occasion: 'club',
  tags: [],
  description: '',
  format_key: 'instagram-post',
  format_group: 'social',
  width: 1080,
  height: 1080,
  unit: 'px',
  pages: 1,
  source: '',
  preview: null,
  owner_name: null,
  own: false,
  may_withdraw: false,
  created_at: null,
  favorite,
})

const design: DesignSummary = {
  id: 'd1',
  name: 'Sommerfest',
  folder_id: null,
  folder_name: null,
  format_key: 'instagram-post',
  format_group: 'social',
  width: 1080,
  height: 1080,
  unit: 'px',
  pages: 1,
  source: '',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  preview: null,
  shared_with: [],
  guest_link: false,
  favorite: false,
}

function answer(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(async () => {
  calls = []
  refuse = false
  await i18n.changeLanguage('de')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ url, method: init.method ?? 'GET', body })
    if (url.startsWith('/api/favorites/')) return refuse ? answer({ detail: { code: 'not_found' } }, 404) : answer({ favorite: body.favorite })
    if (url.startsWith('/api/templates')) {
      const starred = url.includes('favorites=true')
      const items = starred ? [template('b-80', 'Saisonrückblick', true)] : [template('b-80', 'Saisonrückblick', true), template('b-81', 'Grillabend', false)]
      return answer({ items, total: items.length })
    }
    return answer({})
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
  vi.restoreAllMocks()
})

function Holder({ start }: { start: boolean }) {
  const [on, setOn] = useState(start)
  return <FavoriteStar kind="design" id="d1" name="Sommerfest" on={on} onChange={setOn} />
}

const star = (scope: ParentNode = box) => scope.querySelector<HTMLButtonElement>('[data-testid^="favorite-"]')
const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

describe('the star', () => {
  it('turns on at once, tells the server and says what it does', async () => {
    await act(async () => root.render(<Holder start={false} />))
    expect(star()!.getAttribute('aria-label')).toBe('„Sommerfest“ zu den Favoriten')
    await act(async () => star()!.click())
    expect(star()!.getAttribute('aria-pressed')).toBe('true')
    expect(star()!.getAttribute('aria-label')).toBe('„Sommerfest“ aus den Favoriten nehmen')
    await settle()
    expect(calls).toEqual([{ url: '/api/favorites/design/d1', method: 'PUT', body: { favorite: true } }])
  })

  it('goes back with a toast when the server refuses', async () => {
    refuse = true
    const toast = vi.spyOn(toasts, 'showToast')
    await act(async () => root.render(<Holder start={true} />))
    await act(async () => star()!.click())
    await settle()
    expect(calls).toEqual([{ url: '/api/favorites/design/d1', method: 'PUT', body: { favorite: false } }])
    expect(star()!.getAttribute('aria-pressed')).toBe('true')
    expect(toast).toHaveBeenCalledWith('Favorit nicht gespeichert. Bitte noch einmal versuchen.')
  })

  it('never opens the tile it sits on', async () => {
    const opened = vi.fn()
    await act(async () =>
      root.render(
        <div onClick={opened} onPointerDown={opened}>
          <Holder start={false} />
        </div>,
      ),
    )
    await act(async () => {
      star()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      star()!.click()
    })
    expect(opened).not.toHaveBeenCalled()
  })
})

describe('a design tile', () => {
  it('shows the star only with the flag and a handler', async () => {
    const show = (item: DesignSummary, onFavorite?: () => void) =>
      act(async () =>
        root.render(
          <MemoryRouter>
            <DesignItem design={item} view="tiles" onMenu={() => undefined} onFavorite={onFavorite} />
            <DesignItem design={item} view="list" onMenu={() => undefined} onFavorite={onFavorite} />
          </MemoryRouter>,
        ),
      )
    await show(design, () => undefined)
    expect(box.querySelectorAll('[data-testid="favorite-design"]')).toHaveLength(2)
    await show(design)
    expect(box.querySelectorAll('[data-testid="favorite-design"]')).toHaveLength(0)
    await show({ ...design, favorite: undefined }, () => undefined)
    expect(box.querySelectorAll('[data-testid="favorite-design"]')).toHaveLength(0)
  })
})

describe('the gallery', () => {
  const tiles = () => [...box.querySelectorAll<HTMLElement>('[data-testid="template-tile"]')].map((tile) => tile.querySelector('[data-testid="template-name"]')!.textContent)

  it('asks for the starred templates only and drops one whose star goes', async () => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <GalleryPage />
        </MemoryRouter>,
      ),
    )
    await settle()
    expect(tiles()).toEqual(['Saisonrückblick', 'Grillabend'])
    const chip = box.querySelector<HTMLButtonElement>('[data-testid="gallery-favorites"]')!
    expect(chip.textContent).toBe('Favoriten')
    await act(async () => chip.click())
    await settle()
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(calls.at(-1)!.url).toContain('favorites=true')
    expect(tiles()).toEqual(['Saisonrückblick'])
    await act(async () => star(box.querySelector('[data-testid="template-tile"]')!)!.click())
    await settle()
    expect(tiles()).toEqual([])
    expect(box.querySelector('[data-testid="gallery-none"]')!.textContent).toContain('Noch keine Favoriten')
    expect(calls.at(-1)).toEqual({ url: '/api/favorites/template/b-80', method: 'PUT', body: { favorite: false } })
  })
})
