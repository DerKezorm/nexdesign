/**
 * The card "Auf diesem Gerät installieren" under My account › Connections, first, before the keys (as
 * nexcanvas and nextime place it): the browser's own question while it offers one, else the way for this browser, in
 * the installed app that it runs installed, and without https only the hint that installing needs it. And the
 * bar "Es gibt eine neue Version von nexdesign." with "Neu laden".
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import i18n from '../i18n'

vi.mock('../pages/settings/keyCards', () => ({
  ApiKeysCard: () => <section data-testid="keys-cards" />,
  ToolsCard: () => null,
  InterfacesCard: () => null,
  AllKeysCard: () => null,
}))
// "Andere nex-Apps" needs the signed-in account; here only the order of the cards counts.
vi.mock('../designs/connect/AppsArea', () => ({
  AppsArea: () => <section data-testid="nex-apps" />,
  Consent: () => null,
  Return: () => null,
}))

// The design features dock their parts onto the frame (`extensions.ts`), as `main.tsx` does it.
await import('../designs/register')
const { InstallCard, installWay } = await import('./InstallCard')
const { UpdateBanner } = await import('./register')
const { setPwaState } = await import('./worker')
const { ConnectionsTab } = await import('../pages/settings/ConnectionsTab')

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

beforeEach(async () => {
  await i18n.changeLanguage('de')
  setPwaState({ update: false, standalone: false, installable: false, ios: false })
  secure(true)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  await i18n.changeLanguage('en')
})

/** Whether the page came over https (jsdom says nothing of it). */
function secure(on: boolean) {
  Object.defineProperty(window, 'isSecureContext', { value: on, configurable: true })
}

const show = async (node: React.ReactNode) => act(async () => root.render(node))
const byTestId = (id: string) => host.querySelector(`[data-testid="${id}"]`)

describe('Auf diesem Gerät installieren', () => {
  it('stands first under My account › Connections, before the keys', async () => {
    await show(<ConnectionsTab />)
    const card = host.querySelector('[data-card="install"]')
    expect(card?.textContent).toContain('Auf diesem Gerät installieren')
    const keys = byTestId('keys-cards')!
    expect(card!.compareDocumentPosition(keys) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers the browser\'s own question while there is one, and asks it once', async () => {
    const prompt = vi.fn(async () => undefined)
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) })
    await act(async () => void window.dispatchEvent(offer))
    expect(offer.defaultPrevented).toBe(true)
    await show(<InstallCard />)
    const button = byTestId('install') as HTMLButtonElement
    expect(button.textContent).toContain('Installieren')
    await act(async () => button.click())
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(byTestId('install')).toBeNull()
    expect(byTestId('install-asked')?.textContent).toContain('nexdesign bei deinen Apps')
  })

  it('names the way of this browser without a question, and says so in the installed app; shows the symbol light and dark', async () => {
    setPwaState({ ios: true })
    await show(<InstallCard />)
    expect(byTestId('install-ios')?.textContent).toContain('Teilen › Zum Home-Bildschirm')
    const symbols = [...host.querySelectorAll<HTMLImageElement>('[data-testid="install-symbols"] img')].map((image) => `${image.getAttribute('src')} ${image.width} ${image.alt}`)
    expect(symbols).toEqual([
      '/icons/apple-touch-icon.png?v=1 64 Symbol der Web-App',
      '/icons/apple-touch-icon.png?v=1 48 Symbol der Web-App',
      '/icons/apple-touch-icon.png?v=1 32 Symbol der Web-App',
      '/icons/apple-touch-icon-dark.png?v=1 64 Symbol der Web-App, dunkel',
    ])
    await act(async () => setPwaState({ ios: false, standalone: true }))
    expect(byTestId('install-done')?.textContent).toBe(' nexdesign läuft auf diesem Gerät schon als installierte App.')
    expect(byTestId('install-ios')).toBeNull()
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
    expect(installWay(false, mac)).toBe('safari')
    expect(installWay(false, 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('firefox')
    expect(installWay(false, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe('other')
  })

  it('Firefox on Android installs through its menu; only Firefox on a computer is told it cannot', async () => {
    const android = 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'
    const tablet = 'Mozilla/5.0 (Android 14; Tablet; rv:139.0) Gecko/139.0 Firefox/139.0'
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'
    const linux = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'
    expect([android, tablet].map((agent) => installWay(false, agent))).toEqual(['firefoxAndroid', 'firefoxAndroid'])
    expect([windows, linux].map((agent) => installWay(false, agent))).toEqual(['firefox', 'firefox'])
    // Chrome on Android keeps the browser's own question or the general way.
    expect(installWay(false, 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36')).toBe('other')
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(android)
    await show(<InstallCard />)
    const way = byTestId('install-firefoxAndroid')
    expect(way?.textContent).toBe(' In Firefox auf Android: Menü › „Zum Startbildschirm hinzufügen“ oder „Installieren“.')
    expect(way?.textContent).not.toContain('nicht installieren')
    expect(byTestId('install-firefox')).toBeNull()
    await act(async () => i18n.changeLanguage('en'))
    expect(byTestId('install-firefoxAndroid')?.textContent).toBe(' In Firefox on Android: menu › “Add to Home screen” or “Install”.')
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(windows)
    await act(async () => root.render(<InstallCard key="windows" />))
    expect(byTestId('install-firefox')?.textContent).toBe(' Firefox cannot install web apps. Open nexdesign in another browser for it, such as Chrome, Edge or Safari.')
    vi.restoreAllMocks()
  })

  it('without https only the hint that installing needs https and that a bookmark goes until then', async () => {
    secure(false)
    setPwaState({ installable: true })
    await show(<InstallCard />)
    const hint = byTestId('install-https')
    expect(hint?.textContent).toBe('Nur über httpsInstallieren geht erst, wenn nexdesign über eine https-Adresse läuft. Bis dahin geht nur ein Lesezeichen.')
    expect(byTestId('install')).toBeNull()
    expect(byTestId('install-other')).toBeNull()
    expect(byTestId('install-symbols')).toBeNull()
    await act(async () => i18n.changeLanguage('en'))
    expect(byTestId('install-https')?.textContent).toBe('Only over httpsInstalling works once nexdesign runs at an https address. Until then, only a bookmark works.')
  })

  it('shows a waiting new version as a bar with "Neu laden"', async () => {
    await show(<UpdateBanner />)
    expect(byTestId('pwa-update')).toBeNull()
    await act(async () => setPwaState({ update: true }))
    expect(byTestId('pwa-update')?.textContent).toBe('Es gibt eine neue Version von nexdesign.Neu laden')
  })
})
