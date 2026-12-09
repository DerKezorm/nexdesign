/**
 * Settings › My account › Connections: "Auf diesem Gerät installieren", first, before the keys (nexdesign has no devices
 * card), as nexcanvas and nextime have it. The card always stands there:
 * - the button "Installieren" while the browser offers its own question, otherwise a short way for this browser (Safari
 *   on iPhone and iPad: Share › Add to Home Screen; Safari on the Mac: File › Add to Dock; Firefox on Android: its menu ›
 *   Add to Home screen or Install; Firefox on a computer says it cannot install web apps; any other: its menu), and in
 *   the installed app that it runs installed already;
 * - the symbol of the web app, light at 180, 96 and 48 px and dark;
 * - without a secure address (`window.isSecureContext === false`) none of that, but "Nur über https": installing
 *   needs https, until then only a bookmark goes. The ui kit has no words for it, so they are nexdesign's own.
 */
import { Info, Share } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Buttons, Card, Notice } from '../vendor/nexui'
import { install, usePwa } from './worker'

/** The way to install for a browser without its own question (`ios` from the worker's state). */
export type InstallWay = 'ios' | 'safari' | 'firefox' | 'firefoxAndroid' | 'other'

// eslint-disable-next-line react-refresh/only-export-components
export function installWay(ios: boolean, agent = typeof navigator === 'undefined' ? '' : navigator.userAgent): InstallWay {
  if (ios) return 'ios'
  // Firefox for Android installs a web app with a manifest through its menu; only Firefox on a computer cannot.
  if (/Firefox\//.test(agent)) return /Android/.test(agent) ? 'firefoxAndroid' : 'firefox'
  if (/Macintosh/.test(agent) && /Safari\//.test(agent) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(agent)) return 'safari'
  return 'other'
}

/** Whether this page came over a secure address (https, or the own computer): browsers install only then. */
// eslint-disable-next-line react-refresh/only-export-components
export function secureHere(): boolean {
  return typeof window === 'undefined' || window.isSecureContext !== false
}

function Way({ testId, share, children }: { testId: string; share?: boolean; children: string }) {
  const Icon = share ? Share : Info
  return (
    <p className="m-0 flex items-start gap-2 text-sm text-[var(--nexui-text)]" data-testid={testId}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nexui-accent-text)]" aria-hidden /> {children}
    </p>
  )
}

/** The symbol as the home screen shows it: light in three sizes, and its dark look. */
function Symbols() {
  const { t } = useTranslation()
  const light = t('pwa.install.symbol')
  return (
    <div className="flex flex-wrap items-end gap-3" data-testid="install-symbols">
      <img src="/icons/apple-touch-icon.png?v=1" width={64} height={64} alt={light} className="rounded-[14px]" />
      <img src="/icons/apple-touch-icon.png?v=1" width={48} height={48} alt={light} className="rounded-[11px]" />
      <img src="/icons/apple-touch-icon.png?v=1" width={32} height={32} alt={light} className="rounded-[8px]" />
      <img src="/icons/apple-touch-icon-dark.png?v=1" width={64} height={64} alt={t('pwa.install.symbolDark')} className="rounded-[14px]" />
      <span className="text-xs text-[var(--nexui-text-muted)]">{light}</span>
    </div>
  )
}

export function InstallCard() {
  const { t } = useTranslation()
  const { installable, ios, standalone } = usePwa()
  const [asked, setAsked] = useState(false)
  const way = installWay(ios)
  if (!secureHere())
    return (
      <Card id="install" icon="Download" title={t('pwa.install.title')} subtitle={t('pwa.install.text')}>
        <Notice tone="warn" title={t('pwa.install.httpsTitle')} testId="install-https">
          {t('pwa.install.https')}
        </Notice>
      </Card>
    )
  return (
    <Card id="install" icon="Download" title={t('pwa.install.title')} subtitle={t('pwa.install.text')}>
      {standalone && <Way testId="install-done">{t('pwa.install.installed')}</Way>}
      {!standalone && installable && (
        <Buttons>
          <Button
            kind="primary"
            icon="Download"
            onClick={() => {
              setAsked(true)
              void install()
            }}
            testId="install"
          >
            {t('pwa.install.button')}
          </Button>
        </Buttons>
      )}
      {!standalone && !installable && asked && <Way testId="install-asked">{t('pwa.install.asked')}</Way>}
      {!standalone && !installable && !asked && (
        <Way testId={`install-${way}`} share={way === 'ios'}>
          {t(`pwa.install.${way}`)}
        </Way>
      )}
      <Symbols />
    </Card>
  )
}
