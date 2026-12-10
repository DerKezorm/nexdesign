/** A drawing error shows a page with the way on, not a white page; the rest of the app is not taken with it. */
import { act, useEffect } from 'react'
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

  it('puts the focus on what happened and announces only the text, not the buttons', () => {
    act(() =>
      root.render(
        <ErrorBoundary fallback={() => <CrashPage />}>
          <Broken />
        </ErrorBoundary>,
      ),
    )
    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement?.textContent).toBe('Hier ist etwas schiefgegangen')
    const alerts = [...box.querySelectorAll('[role="alert"]')]
    expect(alerts.map((one) => one.textContent)).toEqual([i18n.t('crash.text')])
  })

  it('tells of the crash before the part is taken down', () => {
    const order: string[] = []
    function Leaving({ broken }: { broken: boolean }) {
      if (broken) throw new Error('drawing failed')
      return null
    }
    function Watched({ broken }: { broken: boolean }) {
      useEffect(() => () => void order.push('taken down'), [])
      return <Leaving broken={broken} />
    }
    const draw = (broken: boolean) =>
      act(() =>
        root.render(
          <ErrorBoundary onCrash={() => order.push('crash')} fallback={() => <CrashPage />}>
            <Watched broken={broken} />
          </ErrorBoundary>,
        ),
      )
    draw(false)
    draw(true)
    expect(order).toEqual(['crash', 'taken down'])
  })
})
