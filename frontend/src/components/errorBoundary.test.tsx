/** A drawing error shows a page with the way on, not a white page; the rest of the app is not taken with it. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { CrashPage, ErrorBoundary } from './ErrorBoundary'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

beforeEach(async () => {
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.appendChild(box)
  root = createRoot(box)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.restoreAllMocks()
})

function Broken(): never {
  throw new Error('drawing failed')
}

describe('a part that cannot be drawn', () => {
  it('shows what happened and "Neu laden" in its place', () => {
    act(() =>
      root.render(
        <div>
          <p data-testid="beside">Daneben</p>
          <ErrorBoundary fallback={() => <CrashPage />}>
            <Broken />
          </ErrorBoundary>
        </div>,
      ),
    )
    expect(box.querySelector('[data-testid="crash"]')?.textContent).toContain('Hier ist etwas schiefgegangen')
    expect(box.querySelector('[data-testid="crash-reload"]')?.textContent).toBe('Neu laden')
    expect(box.querySelector('[data-testid="beside"]')).not.toBeNull()
  })

  it('draws its children while nothing goes wrong', () => {
    act(() =>
      root.render(
        <ErrorBoundary fallback={() => <CrashPage />}>
          <p data-testid="fine">Alles gut</p>
        </ErrorBoundary>,
      ),
    )
    expect(box.querySelector('[data-testid="fine"]')).not.toBeNull()
    expect(box.querySelector('[data-testid="crash"]')).toBeNull()
  })
})
