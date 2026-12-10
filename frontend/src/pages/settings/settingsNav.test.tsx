// @vitest-environment jsdom
/**
 * The settings in areas (the frame of the ui kit): "Mein Konto" with Profile, Security, Appearance and Connections
 * (besides KI and Benachrichtigungen), "Server" with General, Connections (Interfaces only), Sign-in, Mail, Storage and
 * backups, nexdesign's own "Dienste", Accounts and Log (besides "KI-Anbieter"), and "Über nexdesign" set apart; each area at its own address, a
 * member sent from a server area to the profile, every card in its area. The way back to the start is the sidebar's.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import i18n from '../../i18n'
import { AuthProvider } from '../../state/auth'
import { areaText, NEXUI_TEXTS } from '../../vendor/nexui'
import { resolveArea } from './areas'

const KIT = NEXUI_TEXTS.en
const title = (slug: string) => areaText(KIT, slug, { app: 'nexdesign', things: 'designs', thingsDative: 'designs' })!.title

let role: 'member' | 'operator' = 'operator'
let canAdd = true
let root: Root
let box: HTMLDivElement

const ME = {
  id: 1, name: 'tester', display_name: 'Tester', email: 'tester@example.com', email_confirmed: true, sign_in: 'password', language: '',
  two_factor: false, two_factor_recovery_left: 0, version: '0.1.0', whats_new_seen: '0.1.0', theme: 'system',
}
const KEYS = { app: 'nexdesign', api: true, mcp: null, programs: false, api_path: '/api/v1', mcp_path: null, keys_wait: false, warn_days: 7, kinds: [{ id: 'api', prefix: 'ds_api_', creatable: true, editable: true, rights: ['read'], default_right: 'read', options: [], areas: null, areas_required: false, expiry_days: [30, 90, 365, null], default_days: 90, max: 20, count: 0 }], keys: [], address: 'https://design.example.com' }
const SIGN_IN = { password_login: true, factor_required: false, passkeys_allowed: true, password_may_go_off: false, factor_may_go_on: false, second_factor_off: false, public_url: '', operator_has_password: true }

function answer(path: string): unknown {
  const url = path.split('?')[0]
  const answers: Record<string, unknown> = {
    '/api/setup': { needs_setup: false, signed_in: true, code_required: true, version: '0.1.0', min_password: 12 },
    '/api/auth/me': { ...ME, role, passkeys_can_add: canAdd },
    '/api/connections/keys': KEYS,
    '/api/connections/interfaces': { api: true, mcp: true },
    '/api/connections/mcp/admin': { programs: true, max_level: 'write', levels: ['read', 'write'], blocked_tools: [], tools: [] },
    '/api/connections/mcp/requests': [],
    '/api/connections/admin/keys': { keys: [] },
    '/api/connect/admin': { connections: true, partners: ['nexnotes', 'nexlore'], addresses: { nexnotes: '', nexlore: '' }, local: false, suggestions: [] },
    '/api/server/sign-in': SIGN_IN,
    '/api/server/sign-in/readiness': { state: 'warn', open: 1, points: [] },
    '/api/server/mail': { host: '', port: 587, security: 'starttls', user: '', password_set: false, sender: '', sender_name: '', sender_name_default: 'nexdesign', last_ok_at: null, last_error: '', last_error_at: null, waiting: 0 },
    '/api/oidc/authentik/address': { public_url: '', seen: 'http://localhost:3000', forwarded_proto: '', forwarded_host: '', proxy_ignored: false, callback_path: '/api/oidc/authentik/callback', redirect_uri: '', registered_redirect_uri: '', stale: false },
    '/api/server/storage': { app: 'nexdesign', used: 1000, parts: [], complete: true, total: 1e12, disk_used: 1e11, free: 9e11, nearly_full: false, where: {}, network: [] },
    '/api/server/space': { free: 9e11, nearly_full: false, full: false, nearly_full_below: 1024 ** 3 },
    '/api/server/storage/backups': { schedule: { every: 'daily', time: '03:00', keep: 7 }, zone: 'UTC', last: null, count: 0, kept: 0, failure: null, running: false, restore_failure: null, restored: null, restore: 'restart', download_password: false, backups: [] },
    '/api/about': { version: '0.1.0', license: 'AGPL-3.0', repo_url: 'https://example.com/nexdesign', releases_url: 'https://example.com/nexdesign/releases', project_url: '' },
    '/api/about/updates': { update_check: true, checked: false, latest: null, newer: false, checked_at: null, release_url: null, hidden: false },
    '/api/logs/level': { mode: 'normal', until: null, fixed_by_env: false, variable: 'NEXDESIGN_LOG_LEVEL', modes: ['quiet', 'normal', 'detailed', 'trace'], durations: [30, 60, 120, 480] },
  }
  return answers[url]
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  role = 'operator'
  canAdd = true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const found = answer(String(input)) ?? []
      return new Response(JSON.stringify(found), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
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

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await act(async () => await Promise.resolve())
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search + location.hash}</output>
}

async function open(at: string): Promise<void> {
  const { FormerAboutAddress, SettingsPage } = await import('../SettingsPage')
  await act(async () =>
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[at]}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/:tab" element={<SettingsPage />} />
            <Route path="/about" element={<FormerAboutAddress />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </AuthProvider>,
    ),
  )
  await settle()
}

const where = () => box.querySelector('[data-testid="where"]')!.textContent
const $ = (testId: string) => box.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
const current = () => [...box.querySelectorAll('[data-testid="settings-nav"] [aria-current="page"]')].map((entry) => entry.getAttribute('data-testid'))
const heading = () => box.querySelector('h1')!.textContent
const links = () => [...box.querySelectorAll<HTMLAnchorElement>('[data-testid="settings-nav"] a[data-testid^="settings-nav-"]')].map((link) => link.getAttribute('href'))

const ACCOUNT = ['profile', 'security', 'appearance', 'ai', 'notifications', 'connections']
const SERVER = ['general', 'server-connections', 'sign-in', 'mail', 'storage', 'ai-provider', 'services', 'accounts', 'log']

describe('the addresses of the settings', () => {
  it('each area at its own address, an unknown one to the start', () => {
    for (const kept of [...ACCOUNT, ...SERVER]) expect(resolveArea(kept, 'operator', '')).toEqual({ area: kept })
    for (const kept of ACCOUNT) expect(resolveArea(kept, 'member', '')).toEqual({ area: kept })
    expect(resolveArea(undefined, 'member', '')).toEqual({ area: 'profile' })
    expect(resolveArea('nothing-here', 'operator', '')).toEqual({ redirect: '/settings' })
    // No bell: Benachrichtigungen holds the mail of sharing only.
    expect(resolveArea('bell', 'operator', '')).toEqual({ redirect: '/settings' })
  })

  it('a member asking for a server area lands on the profile', () => {
    for (const slug of SERVER) expect(resolveArea(slug, 'member', '')).toEqual({ redirect: '/settings' })
  })

  it('the answer of a provider after linking goes to Security, with its message', () => {
    expect(resolveArea(undefined, 'member', '?linked=sso')).toEqual({ redirect: '/settings/security?linked=sso' })
  })

  it('the old address /about leads to the area', async () => {
    await open('/about')
    expect(where()).toBe('/settings/about')
    expect(current()).toEqual(['settings-nav-about'])
  })
})

describe('the navigation of the settings', () => {
  it('the operator sees both groups in their order', async () => {
    await open('/settings/sign-in')
    expect(links()).toEqual([...ACCOUNT, ...SERVER, 'about'].map((slug) => `/settings/${slug}`))
    expect(current()).toEqual(['settings-nav-sign-in'])
    expect($('settings-nav-connections')!.textContent).toBe(title('connections'))
    expect($('settings-nav-notifications')!.textContent).toBe(title('notifications'))
  })

  it('a member sees "Mein Konto" and "Über nexdesign" only', async () => {
    role = 'member'
    await open('/settings')
    expect(links()).toEqual([...ACCOUNT, 'about'].map((slug) => `/settings/${slug}`))
    expect(box.querySelector('[data-group="server"]')).toBeNull()
  })

  it('"Dienste" carries nexdesign\'s own title, between Storage and Accounts', async () => {
    await open('/settings/services')
    expect(heading()).toBe('Services')
    expect($('settings-nav-services')!.textContent).toBe('Services')
    await act(async () => { await i18n.changeLanguage('de') })
    await settle()
    expect($('settings-nav-services')!.textContent).toBe('Dienste')
  })

  it('nexdesign\'s own areas say in a line what they hold, like the others', async () => {
    for (const language of ['de', 'en']) {
      const words = i18n.getResourceBundle(language, 'translation').settings.areas as Record<string, { text: string }>
      for (const slug of ['services', 'ai']) expect([language, slug, words[slug].text.length > 20]).toEqual([language, slug, true])
    }
    await open('/settings/services')
    expect(box.textContent).toContain('Stock photos for every account')
  })
})

describe('every card in its area', () => {
  const cards = () => [...box.querySelectorAll('section[data-card]')].map((card) => card.getAttribute('data-card'))

  it.each([
    ['profile', ['profile', 'sign-out']],
    ['security', ['security']],
    ['appearance', ['appearance', 'keys']],
    ['connections', ['api-keys', 'ai-tools']],
    ['notifications', ['notify-ways', 'sharing']],
    ['general', ['limits', 'features', 'languages']],
    ['server-connections', ['immich', 'nex-apps', 'interfaces']],
    ['sign-in', ['sign-in-ready', 'sign-in', 'sign-in-providers', 'sign-in-authentik']],
    ['mail', ['mail']],
    ['storage', ['storage', 'account-space', 'backups']],
    ['services', []],
    ['accounts', ['accounts', 'accounts-what-you-see', 'all-api-keys']],
    ['log', ['log']],
    ['about', ['about', 'about-updates', 'about-built-with']],
  ])('%s shows its cards and no others', async (slug, ids) => {
    await open(`/settings/${slug}`)
    expect(cards()).toEqual(ids)
    // 24 px between cards, as the kit's list of cards has it: a wrapper of the app around several cards keeps it.
    const list = box.querySelector('[data-part="settings-cards"]')!
    for (const card of box.querySelectorAll('section[data-card]')) {
      for (let around = card.parentElement; around && around !== list; around = around.parentElement) {
        if (around.querySelectorAll('section[data-card]').length > 1) expect([slug, around.className]).toEqual([slug, expect.stringMatching(/\b(space-y-6|gap-6)\b/)])
      }
    }
  })

  it('a member sees the own version in About, not the card Aktualisierungen, and nexdesign never asks for the state', async () => {
    role = 'member'
    await open('/settings/about')
    expect(cards()).toEqual(['about', 'about-built-with'])
    const asked = (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((call) => String(call[0]))
    expect(asked).toContain('/api/about')
    expect(asked).not.toContain('/api/about/updates')
  })

  it('the operator\'s card Aktualisierungen names GitHub and says nexdesign calls nothing else yet', async () => {
    await open('/settings/about')
    const card = box.querySelector('[data-card="about-updates"]')!
    expect(card.textContent).toContain('api.github.com')
    expect(card.textContent).toContain('calls nobody by itself')
  })

  it('Server › Verbindungen holds Schnittstellen with the switch MCP-Zugang and the operator\'s settings of the AI tools, and the other nex apps', async () => {
    await open('/settings/server-connections')
    expect(heading()).toBe('Connections')
    const card = box.querySelector('[data-card="interfaces"]')!
    expect(card.querySelector('[data-testid="mcp-operator"]')).not.toBeNull()
    expect(card.textContent).toContain('MCP')
    expect(box.querySelector('[data-card="nex-apps"]')!.textContent).toContain('nexnotes')
  })

  it('the heading and line of a shared area are the kit\'s', async () => {
    await open('/settings/connections')
    expect(heading()).toBe(title('connections'))
    expect($('settings-area-connections')!.textContent).toContain(areaText(KIT, 'connections', { app: 'nexdesign', things: 'designs', thingsDative: 'designs' })!.text)
  })

  it('the line of Server › Allgemein names only nexdesign\'s cards there, in their order (ui 1.1.3)', async () => {
    await open('/settings/general')
    const line = $('settings-area-general')!.querySelector('h1 + p')!.textContent
    expect(line).toBe('Limits, features for every account and added languages.')
    expect(cards()).toEqual(['limits', 'features', 'languages'])
  })
})

describe('every place in the settings is written the same way', () => {
  it('group › area › card, never with commas, arrows or "Karte …"', async () => {
    type Files = { readFileSync: (file: string, encoding: string) => string; readdirSync: (folder: string, options: { recursive: true }) => string[] }
    const fsName = 'node:fs'
    const files = (await import(/* @vite-ignore */ fsName)) as Files
    const sources = files
      .readdirSync('src', { recursive: true })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /\.(tsx?|json)$/.test(name) && !name.includes('.test.') && !name.startsWith('vendor/'))
      .map((name) => [name, files.readFileSync(`src/${name}`, 'utf-8')] as const)
    const AREAS = 'Profil|Sicherheit|Darstellung|Verbindungen|Allgemein|Anmeldung|Mail|Speicher und Sicherung|Konten|Log'
    const wrong = [
      new RegExp(`(Einstellungen|Mein Konto|Server), (${AREAS})\\b`),
      new RegExp(`(Mein Konto|Server|Einstellungen) → `),
      /›[^„"\n]{0,40}, Karte „/,
      new RegExp(`unter „(${AREAS})“`),
    ]
    const found = sources.flatMap(([name, text]) => text.split('\n').filter((line) => wrong.some((rule) => rule.test(line))).map((line) => `${name}: ${line.trim().slice(0, 120)}`))
    expect(found).toEqual([])
  })
})

describe('"Beschreibung der Schnittstelle" as nexnotes has it', () => {
  it.each([
    ['connections', 'api-keys'],
    ['server-connections', 'interfaces'],
  ])('%s: the card %s links the description of the interface, small, secondary, BookOpen', async (slug, card) => {
    await open(`/settings/${slug}`)
    const link = [...box.querySelectorAll<HTMLElement>(`[data-card="${card}"] [data-icon="BookOpen"]`)].find((entry) => entry.textContent?.includes('Beschreibung der Schnittstelle') || entry.textContent?.includes('Interface description') || entry.getAttribute('href') === '/api/v1/docs')
    expect(link).toBeDefined()
    expect([link!.getAttribute('href'), link!.dataset.kind, link!.dataset.size]).toEqual(['/api/v1/docs', 'secondary', 'sm'])
  })
})

describe('the box Passkeys under Security', () => {
  beforeEach(() => {
    vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {})
    if (!navigator.credentials) Object.defineProperty(navigator, 'credentials', { value: {}, configurable: true })
  })

  it('offers "Passkey hinzufügen" where the server can add one', async () => {
    await open('/settings/security')
    expect($('passkey-add')).not.toBeNull()
    expect($('passkey-needs-address')).toBeNull()
  })

  it('without a public https address tells the operator where to enter it, with no button', async () => {
    canAdd = false
    await open('/settings/security')
    expect($('passkey-add')).toBeNull()
    expect($('passkey-needs-address-place')!.getAttribute('href')).toBe('/settings/sign-in')
  })

  it('without a public https address tells a member the operator has to enter it', async () => {
    canAdd = false
    role = 'member'
    await open('/settings/security')
    expect($('passkey-add')).toBeNull()
    expect($('passkey-needs-address')).not.toBeNull()
    expect($('passkey-needs-address-place')).toBeNull()
  })
})

describe('the dialog "Passwort ändern" (konten 1.1.2)', () => {
  it('names the fields "Aktuelles Passwort", "Neues Passwort" and "Passwort wiederholen"', async () => {
    await i18n.changeLanguage('de')
    await open('/settings/security')
    await act(async () => $('password-change')!.click())
    await settle()
    const labels = [...document.querySelectorAll('[role="dialog"] label')].map((label) => label.textContent?.trim())
    expect(labels).toEqual(['Aktuelles Passwort', 'Neues Passwort', 'Passwort wiederholen'])
  })
})
