/**
 * Looking at a design on a phone: the tab carries the design's name, buttons turn the pages, and the templates, which
 * need a tablet, say so instead of leading to the overview without a word.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import type { DesignFull } from '../api'
import type { DesignDocument } from '../model'

vi.mock('../../lib/phone', async (original) => ({ ...(await original<typeof import('../../lib/phone')>()), usePhone: () => true }))

const { Phone } = await import('../workbench/Phone')
const { NotOnPhone } = await import('./PhoneHome')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

const page = (id: string) => ({ id, background: '#ffffff', elements: [] })
const doc = { schema: 1, format: { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }, pages: [page('a'), page('b'), page('c')] } as unknown as DesignDocument
const design = { id: 'd1', name: 'Sommerfest', level: 'owner', guest_link: false, shared_with: [] } as unknown as DesignFull

beforeEach(async () => {
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  document.title = ''
})

describe('a design on a phone', () => {
  it('names the design in the tab', async () => {
    await act(async () => root.render(<MemoryRouter><Phone design={design} doc={doc} /></MemoryRouter>))
    expect(document.title).toBe('Sommerfest · nexdesign')
  })

  it('turns the pages with buttons, not only by swiping', async () => {
    await act(async () => root.render(<MemoryRouter><Phone design={design} doc={doc} /></MemoryRouter>))
    const shown = () => box.querySelector('[data-testid="phone-page"]')!.textContent!.split(' · ')[0]
    const previous = box.querySelector<HTMLButtonElement>('[data-testid="phone-previous"]')!
    const next = box.querySelector<HTMLButtonElement>('[data-testid="phone-next"]')!
    expect([shown(), previous.disabled, previous.getAttribute('aria-label')]).toEqual(['Seite 1 von 3', true, 'Vorherige Seite'])
    act(() => next.click())
    act(() => next.click())
    expect([shown(), next.disabled]).toEqual(['Seite 3 von 3', true])
    act(() => previous.click())
    expect(shown()).toBe('Seite 2 von 3')
  })
})

describe('the templates on a phone', () => {
  it('say that they need a tablet, with a way to the own designs', async () => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/templates']}><NotOnPhone saying="templates"><p data-testid="gallery">gallery</p></NotOnPhone></MemoryRouter>))
    expect(box.querySelector('[data-testid="gallery"]')).toBeNull()
    const hint = box.querySelector('[data-testid="phone-no-templates"]')!
    expect(hint.textContent).toContain('Vorlagen gibt es ab Tablet-Größe')
    expect(hint.querySelector('a')!.getAttribute('href')).toBe('/')
  })
})
