/**
 * The real workbench in a test: a design from a server the test answers for, behind a router, without a browser. Only
 * for tests; the app never imports it.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { vi } from 'vitest'

import { XhrOverFetch } from '../../api/xhrOverFetch'
import i18n from '../../i18n'
import type { LockState } from '../api'
import type { DesignDocument } from '../model'
import { Workbench } from './Workbench'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export function benchDoc(name = ''): DesignDocument {
  return { schema: 1, format: { key: 'custom', width: 1080, height: 1080, unit: 'px' }, pages: [{ id: 'p1', name, background: '#ffffff', elements: [] }] } as unknown as DesignDocument
}

export type Call = { url: string; method: string; body: unknown }
/** An answer of the test's own, or undefined for the usual one. */
export type Answer = (call: Call) => Response | Promise<Response> | undefined

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

export type Bench = {
  box: HTMLDivElement
  calls: Call[]
  router: ReturnType<typeof createMemoryRouter>
  find(testId: string): HTMLElement | null
  click(testId: string): Promise<void>
  wait(ms?: number): Promise<void>
  close(): void
}

/** A 2D context that draws nothing and answers what Konva asks. */
function silentContext(canvas: HTMLCanvasElement): RenderingContext {
  const fake: object = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (name === 'canvas') return canvas
        if (name === 'measureText') return (text: string) => ({ width: text.length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 })
        if (name === 'getImageData') return (_x: number, _y: number, width = 1, height = 1) => ({ data: new Uint8ClampedArray(Math.max(1, width * height) * 4), width, height })
        if (name === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
        if (name === 'isPointInPath' || name === 'isPointInStroke') return () => false
        if (name === 'getLineDash') return () => []
        return () => fake
      },
      set: () => true,
    },
  )
  return fake as RenderingContext
}

/** ``measured``: the surface gets a size (jsdom measures nothing), so what lies over it (the text field) is drawn. */
export async function openBench({ document = benchDoc(), revision = 3, mode = 'edit', answer, measured = false }: { document?: DesignDocument; revision?: number; mode?: LockState['mode']; answer?: Answer; measured?: boolean } = {}): Promise<Bench> {
  await i18n.changeLanguage('de')
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  if (measured) {
    // A canvas that draws nothing: the surface, measured, draws with Konva.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      return silentContext(this)
    } as typeof HTMLCanvasElement.prototype.getContext)
  }
  vi.stubGlobal(
    'ResizeObserver',
    measured
      ? class {
          constructor(private readonly told: () => void) {}
          observe(target: HTMLElement) {
            Object.defineProperty(target, 'clientWidth', { configurable: true, value: 1200 })
            Object.defineProperty(target, 'clientHeight', { configurable: true, value: 800 })
            queueMicrotask(() => this.told())
          }
          unobserve() {}
          disconnect() {}
        }
      : class { observe() {} unobserve() {} disconnect() {} },
  )
  vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const call = { url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined }
    calls.push(call)
    const own = await answer?.(call)
    if (own) return own
    if (url === '/api/designs/d1' && call.method === 'GET') return json({ id: 'd1', name: 'Fest', revision, document, format_key: 'custom', format_group: 'custom', width: 1080, height: 1080, unit: 'px', pages: 1 })
    if (url.endsWith('/open') || url.endsWith('/beat')) return json({ mode, holder: mode === 'view' ? { name: 'Ana' } : null, trashed_by: null, revision })
    if (url.endsWith('/comments')) return json({ comments: [] })
    if (url.endsWith('/document')) return json({ revision: revision + 1, updated_at: '', pages: 1, source: '' })
    if (url.endsWith('/copy')) return json({ id: 'd2', name: (call.body as { name: string }).name })
    return json({})
  })
  const box = window.document.createElement('div')
  window.document.body.append(box)
  const root: Root = createRoot(box)
  const router = createMemoryRouter(
    [
      { path: '/design/:id', element: <Workbench /> },
      { path: '*', element: <p data-testid="elsewhere">elsewhere</p> },
    ],
    { initialEntries: ['/design/d1'] },
  )
  const wait = (ms = 0) => act(async () => await new Promise((done) => setTimeout(done, ms)))
  await act(async () => root.render(<RouterProvider router={router} />))
  await wait(50)
  const find = (testId: string) => box.querySelector<HTMLElement>(`[data-testid="${testId}"]`) ?? window.document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
  return {
    box,
    calls,
    router,
    find,
    wait,
    click: async (testId) => {
      const target = find(testId)
      if (!target) throw new Error(`Nothing with data-testid="${testId}"`)
      await act(async () => target.click())
      await wait()
    },
    close: () => {
      act(() => root.unmount())
      box.remove()
      window.document.body.innerHTML = ''
      vi.unstubAllGlobals()
    },
  }
}
