/**
 * The pages of the AI tools (MCP, the shared module `vendor/nexmcp`): "Programm verbinden" at `/oauth/authorize`, where
 * a program that connects by OAuth asks the signed-in account (its level), and the page of one request at
 * `/mcp/requests/<id>`, where the account allows or declines what a program asked for. Both only for a browser that
 * is signed in (they come back here after signing in); the parts come from the module, the frame from nexdesign.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'

import { Logo } from '../components/Logo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { formatMoment } from '../vendor/nexui'
import { useTitle } from '../lib/title'
import { ConsentPage, RequestPage } from '../vendor/nexmcp'
import { mcpRequest, useMcpWords } from './settings/mcpWords'

/** The frame of the pages before the app (as the sign-in pages): the logo, the theme, the module's card. */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  useTitle(title)
  return (
    <div className="nn-scroll flex min-h-dvh flex-col overflow-y-auto">
      <header className="flex items-center justify-between px-5 py-4">
        <Logo withWordmark />
        <ThemeSwitcher />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[6vh] pb-10">{children}</main>
    </div>
  )
}

export function McpConsentPage() {
  const { t, i18n } = useTranslation()
  const words = useMcpWords()
  return (
    <Frame title={t('mcp.consentTitle')}>
      <ConsentPage request={mcpRequest} words={words.tools} language={i18n.language} />
    </Frame>
  )
}

export function McpRequestPage() {
  const { t, i18n } = useTranslation()
  const { id = '' } = useParams()
  const words = useMcpWords()
  useTitle(t('mcp.requestTitle'))
  return (
    <div className="nn-scroll flex h-full flex-col overflow-y-auto px-4 py-6">
      <div className="mx-auto w-full max-w-2xl">
        <RequestPage request={mcpRequest} id={id} words={words.tools} language={i18n.language} when={(iso, language) => formatMoment(iso, language)} />
      </div>
    </div>
  )
}
