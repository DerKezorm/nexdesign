// @vitest-environment jsdom
/**
 * Accounts and signing in, as the operator sees it under Server › Konten: the sentence of "Was du siehst" word for
 * word, and the question before deleting an account in numbers, never content (the numbers are the server's,
 * `backend/tests/test_account_rights.py`).
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import i18n from '../../i18n'
import { AuthProvider } from '../../state/auth'

const SEES_DE =
  'Als Betreiber siehst du Namen, Anmeldung, Rolle und den belegten Platz je Konto, aber nie Designs, Bilder und Marken-Sets anderer, außer sie teilen sie mit dir oder bieten sie als Vorlage an.'

let root: Root
let box: HTMLDivElement

function answer(path: string): unknown {
  const answers: Record<string, unknown> = {
    '/api/setup': { needs_setup: false, signed_in: true, code_required: true, version: '0.1.0', min_password: 12 },
    '/api/auth/me': {
      id: 1, name: 'tester', display_name: 'Tester', email: 'tester@example.com', email_confirmed: true, sign_in: 'password', language: '',
      two_factor: false, two_factor_recovery_left: 0, version: '0.1.0', whats_new_seen: '0.1.0', theme: 'system', role: 'operator',
    },
    '/api/connections/admin/keys': { keys: [] },
  }
  return answers[path.split('?')[0]] ?? []
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(answer(String(input))), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

async function openAccounts(): Promise<void> {
  const { SettingsPage } = await import('../SettingsPage')
  await act(async () =>
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/settings/accounts']}>
          <Routes>
            <Route path="/settings/:tab" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    ),
  )
  for (let i = 0; i < 20; i++) await act(async () => await Promise.resolve())
}

describe('accounts and signing in under Konten', () => {
  it('"Was du siehst" says what the operator sees and never sees, word for word', async () => {
    await i18n.changeLanguage('de')
    await openAccounts()
    expect(box.querySelector('[data-card="accounts-what-you-see"]')!.textContent).toContain(SEES_DE)
  })

  it('in English in the same sense', async () => {
    await i18n.changeLanguage('en')
    await openAccounts()
    const card = box.querySelector('[data-card="accounts-what-you-see"]')!.textContent
    expect(card).toContain('but never the designs, images and brand sets of others, unless they share them with you or publish them as a template')
  })

  it('the question before deleting names designs, folders, images, brand sets, shares and links for guests', async () => {
    await i18n.changeLanguage('de')
    const sentence = (designs: number, folders: number, images: number, brandSets: number, shared: number, guestLinks: number) =>
      i18n.t('accounts.removeNumbers', {
        name: 'Kim',
        designs: i18n.t('accounts.countDesigns', { count: designs }),
        folders: i18n.t('accounts.countFolders', { count: folders }),
        images: i18n.t('accounts.countImages', { count: images }),
        brandSets: i18n.t('accounts.countBrandSets', { count: brandSets }),
        shared: i18n.t('accounts.countShared', { count: shared }),
        guestLinks: i18n.t('accounts.countGuestLinks', { count: guestLinks }),
      })
    expect(sentence(12, 3, 40, 2, 4, 2)).toBe(
      'Kim hat 12 Designs in 3 Ordnern, 40 Bilder und 2 Marken-Sets. 4 Designs sind mit anderen geteilt, 2 Links für Gäste hören auf zu gehen.',
    )
    expect(sentence(1, 1, 1, 1, 1, 1)).toBe(
      'Kim hat 1 Design in 1 Ordner, 1 Bild und 1 Marken-Set. 1 Design ist mit anderen geteilt, 1 Link für Gäste hört auf zu gehen.',
    )
  })
})
