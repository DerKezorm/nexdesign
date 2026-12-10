/**
 * A search that finds no template says what to do next, in the gallery and in the workbench's side part, and offers
 * to clear the search and the filters.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { GalleryPage } from './GalleryPage'
import { TemplatesSide } from './TemplatesSide'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
let urls: string[]

const one = {
  id: 'b-1', builtin: true, name: 'Sommerfest', occasion: 'club', tags: [], description: '', format_key: 'instagram-post', format_group: 'social', width: 1080, height: 1080,
  unit: 'px', pages: 1, source: '', preview: null, owner_name: null, own: false, may_withdraw: false, created_at: null, favorite: false, animated: false,
}

beforeEach(async () => {
  urls = []
  await i18n.changeLanguage('de')
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url)
    const items = url.includes('q=') ? [] : [one]
    return new Response(JSON.stringify({ items, total: items.length }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 400))))
async function type(testId: string, words: string) {
  const field = box.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input, input[data-testid="${testId}"]`)!
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(field, words)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
}

describe('no template found', () => {
  it('in the side part: says what to try and clears the search', async () => {
    await act(async () => root.render(<TemplatesSide design="d1" format={{ key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }} onPages={() => undefined} />))
    await settle()
    await type('templates-search', 'Zahnarztpraxis')
    const none = box.querySelector('[data-testid="templates-none"]')!
    expect(none.textContent).toContain('Keine Vorlage passt zur Suche. Versuch es mit einem anderen Wort oder Filter.')
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="templates-reset"]')!.click())
    await settle()
    expect(box.querySelector('[data-testid="templates-none"]')).toBeNull()
    expect(urls.at(-1)).not.toContain('q=')
  })

  it('in the gallery: offers to clear search and filters', async () => {
    await act(async () => root.render(<MemoryRouter><GalleryPage /></MemoryRouter>))
    await settle()
    await type('gallery-search', 'Zahnarztpraxis')
    expect(box.querySelector('[data-testid="gallery-none"]')!.textContent).toContain('Suche und Filter zurücksetzen')
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="gallery-reset"]')!.click())
    await settle()
    expect(box.querySelector('[data-testid="gallery-none"]')).toBeNull()
  })
})
