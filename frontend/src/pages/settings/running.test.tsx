// @vitest-environment jsdom
/**
 * Installation and running, as the operator sees it under Server › Speicher und Sicherung and Server › Dienste: the
 * sentence of the card "Sicherung" word for word, "Belegter Platz je Konto" right after "Speicher", the band
 * "Datenordner fast voll" only while the server says less than 1 GB is free (where the line lies is the server's,
 * `backend/tests/test_running.py`), and "Ohne Internet" only while the server reaches nothing.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import i18n from '../../i18n'
import { AuthProvider } from '../../state/auth'

const GIB = 1024 ** 3
const HOLDS_DE =
  'Konten, Designs mit Fassungen und Papierkorb, Ordner, Meine Bilder, Marken-Sets, alle benutzten Schriften, die Vorlagen der Galerie, Teilen, Links für Gäste und alle Einstellungen.'
const OFFLINE_DE = 'Gerade keine Verbindung nach draußen. Google Fonts, Stockfotos und die Update-Prüfung pausieren; alles andere geht weiter.'

let free = 9e11
let online = true
let root: Root
let box: HTMLDivElement

function answer(path: string): unknown {
  const answers: Record<string, unknown> = {
    '/api/setup': { needs_setup: false, signed_in: true, code_required: true, version: '0.1.0', min_password: 12 },
    '/api/auth/me': {
      id: 1, name: 'tester', display_name: 'Tester', email: 'tester@example.com', email_confirmed: true, sign_in: 'password', language: '',
      two_factor: false, two_factor_recovery_left: 0, version: '0.1.0', whats_new_seen: '0.1.0', theme: 'system', role: 'operator',
    },
    '/api/server/space': { free, nearly_full: free < GIB, full: false, nearly_full_below: GIB },
    '/api/server/space/outside': { online },
    '/api/accounts': [
      { id: 1, name: 'tester', display_name: 'Tester', role: 'operator', storage_used: 220 * 1024 ** 2 },
      { id: 2, name: 'kim', display_name: 'Kim', role: 'member', storage_used: 3.1 * GIB },
      { id: 3, name: 'mika', display_name: '', role: 'member', storage_used: 0 },
    ],
    '/api/server/storage': { app: 'nexdesign', used: 1000, parts: [], complete: true, total: 1e12, disk_used: 1e11, free, nearly_full: false, where: {}, network: [] },
    '/api/server/storage/backups': { schedule: { every: 'daily', time: '03:00', keep: 7 }, zone: 'UTC', last: null, count: 0, kept: 0, failure: null, running: false, restore_failure: null, restored: null, restore: 'restart', download_password: false, backups: [] },
  }
  return answers[path.split('?')[0]] ?? []
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  free = 9e11
  online = true
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(answer(String(input))), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await i18n.changeLanguage('de')
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

async function openStorage(area = 'storage'): Promise<void> {
  const { SettingsPage } = await import('../SettingsPage')
  await act(async () =>
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/settings/${area}`]}>
          <Routes>
            <Route path="/settings/:tab" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    ),
  )
  for (let i = 0; i < 20; i++) await act(async () => await Promise.resolve())
}

describe('installation and running under Speicher und Sicherung', () => {
  it('the card Sicherung says what a backup holds, word for word', async () => {
    await openStorage()
    expect(box.querySelector('[data-card="backups"]')!.textContent).toContain(HOLDS_DE)
  })

  it('no band while there is room, and none at exactly 1 GB', async () => {
    await openStorage()
    expect(box.querySelector('[data-testid="nearly-full"]')).toBeNull()
    act(() => root.unmount())
    root = createRoot(box)
    free = GIB
    await openStorage()
    expect(box.querySelector('[data-testid="nearly-full"]')).toBeNull()
  })

  it('below 1 GB the band "Datenordner fast voll" names what is left and what to do', async () => {
    free = 500 * 1024 ** 2
    await openStorage()
    const band = box.querySelector('[data-testid="nearly-full"]')!
    expect(band.textContent).toContain('Datenordner fast voll')
    expect(band.textContent).toContain('Ist er voll, lässt sich nichts mehr speichern oder hochladen. Lösch alte Sicherungen oder vergrößere das Laufwerk.')
    expect(band.textContent).toMatch(/Noch \S+ \S+ frei\./)
    // Above the module's cards.
    const cards = box.querySelector('[data-card="storage"]')!
    expect(band.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('"Belegter Platz je Konto" follows "Speicher", the largest first, with no field for a limit', async () => {
    await openStorage()
    const order = [...box.querySelectorAll('[data-card]')].map((card) => card.getAttribute('data-card'))
    expect(order.indexOf('account-space')).toBe(order.indexOf('storage') + 1)
    expect(order.indexOf('backups')).toBeGreaterThan(order.indexOf('account-space'))
    const card = box.querySelector('[data-card="account-space"]')!
    expect(card.textContent).toContain('Belegter Platz je Konto')
    const rows = [...card.querySelectorAll('li')].map((row) => row.getAttribute('data-testid'))
    expect(rows).toEqual(['account-space-2', 'account-space-1', 'account-space-3'])
    const first = card.querySelector('li')!.textContent!
    expect(first).toContain('Kim')
    expect(first).toMatch(/3,1\sGB/)
    expect(card.querySelector('[data-testid="account-space-3"]')!.textContent).toContain('mika')
    expect(box.querySelector('[data-testid="account-space-note"]')!.textContent).toBe('Designs, Fassungen, Bilder und Marken-Sets zusammen. Keine Grenze.')
    expect(card.querySelector('input, select')).toBeNull()
  })
})

describe('installation and running under Dienste', () => {
  it('"Ohne Internet" stands there only while the server reaches nothing outside', async () => {
    await openStorage('services')
    expect(box.querySelector('[data-card="offline"]')).toBeNull()
    act(() => root.unmount())
    root = createRoot(box)
    online = false
    await openStorage('services')
    const card = box.querySelector('[data-card="offline"]')!
    expect(card.textContent).toContain('Ohne Internet')
    expect(card.textContent).toContain(OFFLINE_DE)
  })
})
