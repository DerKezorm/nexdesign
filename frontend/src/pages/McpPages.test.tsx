// @vitest-environment jsdom
/**
 * nexdesign's pages of the AI tools: "Programm verbinden" (`/oauth/authorize`) shows the program and agrees through
 * `/api/oauth/authorize` (nexdesign limits no key to areas, so the page offers none); the page of one request
 * (`/mcp/requests/<id>`) shows the request and decides through the module's route.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { formatMoment } from '../vendor/nexui'
import { McpConsentPage, McpRequestPage } from './McpPages'

let root: Root
let box: HTMLDivElement
let asked: { path: string; method: string }[]

const CONSENT = {
  app: 'nexdesign',
  client: { id: 'c1', name: 'Probe program' },
  redirect_uri: 'http://127.0.0.1:33418/callback',
  redirect_host: '127.0.0.1:33418',
  levels: ['read', 'write'],
  level: 'read',
  areas: [],
  extras: [],
  ai_allowed: true,
}
const REQUEST = {
  id: 7, key_id: 3, key_name: 'Notebook', tool: 'probe_tool', arguments: { id: 'x' }, digest: 'd', status: 'waiting',
  created_at: '2026-11-26T09:00:00Z', expires_at: '2026-11-27T09:00:00Z', decided_at: null, decided_by: '', result: null,
  summary: 'A probe of the module', dangerous: false,
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  asked = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).split('?')[0]!
      asked.push({ path, method: init?.method ?? 'GET' })
      const body = path === '/api/oauth/authorize' ? CONSENT : path.startsWith('/api/connections/mcp/requests/') ? REQUEST : {}
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  window.history.replaceState(null, '', '/oauth/authorize?client_id=c1&redirect_uri=http%3A%2F%2F127.0.0.1%3A33418%2Fcallback&response_type=code&code_challenge=abc&code_challenge_method=S256&state=s')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await i18n.changeLanguage('en')
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

async function show(at: string): Promise<void> {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/oauth/authorize" element={<McpConsentPage />} />
          <Route path="/mcp/requests/:id" element={<McpRequestPage />} />
        </Routes>
      </MemoryRouter>,
    ),
  )
  for (let i = 0; i < 20; i++) await act(async () => await Promise.resolve())
}

describe('the pages of the AI tools', () => {
  it('the consent page names the program and offers no areas', async () => {
    await show('/oauth/authorize')
    const page = box.querySelector('[data-testid="mcp-consent"]')!
    expect(page.textContent).toContain('Probe program')
    expect(page.querySelector('[data-testid="consent-areas"]')).toBeNull()
    // MCP 20: decline on the left, allow on the right.
    expect(Array.from(page.querySelectorAll<HTMLElement>('[data-size]')).map((found) => found.dataset.testid).filter((id) => id?.startsWith('consent-'))).toEqual(['consent-refuse', 'consent-allow'])
    expect(asked).toContainEqual({ path: '/api/oauth/authorize', method: 'GET' })
  })

  it('the page of a request shows what the program asked for', async () => {
    await show('/mcp/requests/7')
    const page = box.querySelector('[data-testid="request-page"]')!
    expect(page.textContent).toContain('A probe of the module')
    // The moments of the request in the one form of all nex apps ("26/11/2026, 10:00", never "11/26/2026").
    expect(page.textContent).toContain(formatMoment('2026-11-26T09:00:00Z', 'en'))
    // MCP 20: decline on the left, allow on the right.
    expect(Array.from(page.querySelectorAll<HTMLElement>('[data-size]')).map((found) => found.dataset.testid)).toEqual(['request-decline', 'request-approve'])
    expect(asked).toContainEqual({ path: '/api/connections/mcp/requests/7', method: 'GET' })
  })
})
