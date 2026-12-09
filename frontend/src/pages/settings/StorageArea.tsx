/**
 * Server › Storage and backups: the cards "Speicher" and "Sicherung" of the shared module sicherung
 * (`vendor/nexsicherung`) over its routes (`/api/server/storage`), and between them nexdesign's own card "Belegter Platz
 * je Konto". nexdesign hands the module its sentence of what a backup holds, the count of an entry (its accounts) and its way of writing a moment (the reader's own time, as
 * everywhere in nexdesign). Above the cards, while less than 1 GB is free under the data folder, the band "Datenordner
 * fast voll": the module's card has no place for a band of the app.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { accountsApi, spaceApi, tabId, type AccountRow, type Space } from '../../api/client'
import { Avatar } from '../../components/Avatar'
import { useAuth } from '../../state/auth'
import { BackupCard, StorageCard } from '../../vendor/nexsicherung/StorageArea'
import { bytes, makeSicherungApi, type Entry } from '../../vendor/nexsicherung/sicherung'
import { Card, formatMoment, languageOf, Notice, Row, Rows } from '../../vendor/nexui'

/** nexdesign's own client for the module: every request names its tab (changes are refused without it). */
const api = makeSicherungApi((path, init) => {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  headers.set('X-Nexdesign-Client', tabId())
  return fetch(path, { ...init, headers })
}, '/api/server/storage')

const number = (value: unknown) => (typeof value === 'number' ? value : 0)

/** "Datenordner fast voll" with what is left: below 1 GB, not at it; nothing while there is room. */
export function NearlyFull() {
  const { t, i18n } = useTranslation()
  const [space, setSpace] = useState<Space | null>(null)
  useEffect(() => {
    spaceApi.read().then(setSpace, () => setSpace(null))
  }, [])
  if (!space?.nearly_full) return null
  return (
    <Notice tone="danger" title={t('server.nearlyFull.title')} testId="nearly-full">
      {t('server.nearlyFull.text', { free: bytes(space.free, languageOf(i18n.language)) })}
    </Notice>
  )
}

/** "Belegter Platz je Konto": picture, name and room of every account, the largest first, then the
 * sentence that there is no limit. Nowhere a field for one. */
export function AccountSpaceCard() {
  const { t, i18n } = useTranslation()
  const [rows, setRows] = useState<AccountRow[] | null>(null)
  useEffect(() => {
    accountsApi.list().then(setRows, () => setRows([]))
  }, [])
  const language = languageOf(i18n.language)
  const sorted = [...(rows ?? [])].sort((a, b) => (b.storage_used ?? 0) - (a.storage_used ?? 0))
  return (
    <Card icon="Users" title={t('server.space.title')} id="account-space" testId="account-space">
      {rows !== null && (
        <Rows label={t('server.space.title')}>
          {sorted.map((row) => {
            const shown = row.display_name || row.name
            return (
              <Row
                key={row.id}
                lead={<Avatar accountId={row.id} name={shown} stamp={row.avatar} size={32} />}
                name={shown}
                detail={bytes(row.storage_used ?? 0, language)}
                testId={`account-space-${row.id}`}
              />
            )
          })}
        </Rows>
      )}
      <p className="m-0 mt-2 text-[13px] text-mist-400" data-testid="account-space-note">
        {t('server.space.text')}
      </p>
    </Card>
  )
}

export function StorageArea() {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const facts = (entry: Entry) => (entry.facts && 'accounts' in entry.facts ? t('server.countAccounts', { count: number(entry.facts.accounts) }) : null)
  const props = {
    app: 'nexdesign',
    things: t('settings.things'),
    holds: t('server.backupHolds'),
    api,
    password: me?.sign_in === 'password',
    facts,
    language: languageOf(i18n.language),
    when: (iso: string, language: string) => formatMoment(iso, language),
  }
  return (
    <>
      <NearlyFull />
      <StorageCard {...props} />
      <AccountSpaceCard />
      <BackupCard {...props} />
    </>
  )
}
