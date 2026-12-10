/**
 * A design tile opens the design through a real link (its name), and its buttons (star, menu) lie beside that link,
 * not inside it: a screen reader hears a link and two buttons, not a link with buttons in it.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import i18n from '../i18n'
import type { DesignSummary } from './api'
import { DesignItem } from './DesignsPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

const design = {
  id: 'd1', name: 'Sommerfest', folder_id: null, folder_name: null, format_key: 'instagram-post', format_group: 'social', width: 1080, height: 1080, unit: 'px',
  pages: 1, source: '', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', preview: null, shared_with: [], guest_link: false, favorite: false,
} as DesignSummary

beforeEach(async () => {
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
})

describe('a design tile', () => {
  for (const view of ['tiles', 'list'] as const) {
    it(`is a link with its buttons beside it (${view})`, async () => {
      await act(async () =>
        root.render(
          <MemoryRouter>
            <Routes>
              <Route path="/" element={<DesignItem design={design} view={view} onMenu={() => undefined} onFavorite={() => undefined} />} />
              <Route path="/design/:id" element={<p data-testid="opened">opened</p>} />
            </Routes>
          </MemoryRouter>,
        ),
      )
      const tile = box.querySelector('[data-testid="design-tile"]')!
      expect(tile.getAttribute('role')).toBeNull()
      const links = tile.querySelectorAll('a, [role="link"]')
      expect(links).toHaveLength(1)
      expect([links[0].textContent, links[0].getAttribute('href')]).toEqual(['Sommerfest', '/design/d1'])
      expect(links[0].querySelectorAll('button')).toHaveLength(0)
      expect(tile.querySelectorAll('button')).toHaveLength(2)
      // The link lies over the whole tile: its title carries the line under the name, which is cut in the list.
      const meta = tile.querySelector('[data-testid="tile-meta"]')!.textContent!
      expect(meta).toContain('Instagram')
      expect(links[0].getAttribute('title')).toBe(`Sommerfest\n${meta}`)
      await act(async () => (links[0] as HTMLElement).click())
      expect(box.querySelector('[data-testid="opened"]')).not.toBeNull()
    })
  }
})
