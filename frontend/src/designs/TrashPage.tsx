/**
 * "Papierkorb": the entries with picture, name, format with where they
 * came from, the days left (in the warning colour in the last 7), "Zurückholen" and "Endgültig löschen"; "Papierkorb
 * leeren" asks first. The period is the operator's.
 */
import { Palette } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTitle } from '../lib/title'
import { problemText } from '../lib/errors'
import { designsApi, type TrashEntry } from './api'
import { FinalDialog } from './dialogs'
import { FolderMark } from './FolderMark'
import { designFormatName } from './formats'
import { PagePreview } from './Preview'
import { designsChanged, useDesignsState } from './store'
import { showToast } from './toastStore'

export function TrashPage() {
  const { t } = useTranslation()
  const { version } = useDesignsState()
  const [entries, setEntries] = useState<TrashEntry[] | null>(null)
  const [days, setDays] = useState(30)
  const [ask, setAsk] = useState<{ kind: 'one'; entry: TrashEntry } | { kind: 'all' } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useTitle(t('designs.trash.title'))

  const load = useCallback(async () => {
    try {
      const found = await designsApi.trashList()
      setEntries(found.entries)
      setDays(found.trash_days)
    } catch (error) {
      showToast(problemText(error))
      setEntries([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, version])

  const restore = async (entry: TrashEntry) => {
    if (busy) return
    setBusy(entry.id)
    try {
      await designsApi.restore(entry.kind, entry.id)
      designsChanged()
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setBusy(null)
    }
  }

  const origin = (entry: TrashEntry) => {
    if (entry.origin.gone && entry.origin.name) return t('designs.trash.fromGoneToTop', { name: entry.origin.name })
    if (entry.origin.gone) return t('designs.trash.goneToTop')
    if (entry.origin.name) return t('designs.trash.from', { name: entry.origin.name })
    return ''
  }

  const designCount = (entries ?? []).reduce((sum, entry) => sum + (entry.kind === 'design' ? 1 : entry.kind === 'folder' ? entry.designs : 0), 0)
  const folderCount = (entries ?? []).filter((entry) => entry.kind === 'folder').length
  const brandCount = (entries ?? []).filter((entry) => entry.kind === 'brand').length
  const emptyText = [
    designCount || !brandCount ? t('designs.trash.emptyText', { count: designCount }) : '',
    folderCount ? t('designs.trash.emptyFolders', { count: folderCount }) : '',
    brandCount ? (designCount || folderCount ? t('brands.emptyAlso', { count: brandCount }) : t('brands.emptyOnly', { count: brandCount })) : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="flex min-h-full flex-col px-6 py-6 md:px-10" data-testid="trash-page">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex items-baseline gap-2 text-2xl font-bold tracking-[-0.02em] text-mist-100">
          {t('designs.trash.title')}
          {entries && <span className="text-base font-semibold text-mist-500 tabular-nums">{entries.length}</span>}
        </h1>
        <button type="button" className="nn-btn nn-btn-danger ml-auto h-9" disabled={!entries?.length} onClick={() => setAsk({ kind: 'all' })} data-testid="trash-empty">
          {t('designs.trash.empty')}
        </button>
      </div>
      {entries && entries.length > 0 && <p className="mt-2 mb-0 text-sm text-mist-400">{t('designs.trash.keeps', { count: days })}</p>}

      {entries && entries.length === 0 && (
        <div className="mt-16 flex flex-col items-center gap-2 text-center" data-testid="trash-nothing">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('designs.trash.nothing')}</h2>
          <p className="m-0 text-sm text-mist-400">{t('designs.trash.nothingText', { count: days })}</p>
        </div>
      )}

      <ul className="m-0 mt-5 list-none p-0">
        {entries === null &&
          Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="flex items-center gap-3 border-b border-ink-700 py-3" data-testid="skeleton">
              <div className="h-11 w-16 animate-pulse rounded-md bg-ink-800" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-1/3 animate-pulse rounded bg-ink-800" />
                <div className="h-2.5 w-1/4 animate-pulse rounded bg-ink-800" />
              </div>
            </li>
          ))}
        {entries?.map((entry) => {
          const subtitle =
            entry.kind === 'design'
              ? [designFormatName(entry), origin(entry)].filter(Boolean).join(' · ')
              : entry.kind === 'brand'
                ? t('brands.kind')
                : [t('designs.count.designs', { count: entry.designs }), origin(entry)].filter(Boolean).join(' · ')
          const warn = entry.days_left < 7
          return (
            <li key={`${entry.kind}-${entry.id}`} className="flex flex-wrap items-center gap-3 border-b border-ink-700 py-3" data-testid="trash-entry">
              <div className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-ink-800">
                {entry.kind === 'design' && entry.preview ? (
                  <PagePreview {...entry.preview} className="h-full w-full p-1" />
                ) : entry.kind === 'brand' ? (
                  entry.colors.length ? (
                    <span className="flex h-full w-full" aria-hidden>
                      {entry.colors.map((color, index) => (
                        <span key={index} className="h-full flex-1" style={{ background: color }} />
                      ))}
                    </span>
                  ) : (
                    <Palette className="h-5 w-5 text-mist-500" strokeWidth={1.8} aria-hidden />
                  )
                ) : (
                  entry.kind === 'folder' && <FolderMark folder={entry} size={20} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold text-mist-100" title={entry.name}>
                  {entry.name}
                </div>
                <div className="truncate text-xs text-mist-500" title={subtitle}>
                  {subtitle}
                </div>
              </div>
              <span className={'text-xs tabular-nums ' + (warn ? 'font-semibold text-[#b45309]' : 'text-mist-500')} data-testid="trash-left">
                {entry.days_left === 0 ? t('designs.trash.lastDay') : t('designs.trash.left', { count: entry.days_left })}
              </span>
              <button type="button" className="nn-btn nn-btn-ghost h-8" disabled={busy === entry.id} onClick={() => void restore(entry)} data-testid="trash-restore">
                {t('designs.trash.restore')}
              </button>
              <button type="button" className="nn-btn nn-btn-danger h-8" onClick={() => setAsk({ kind: 'one', entry })} data-testid="trash-purge">
                {t('designs.trash.purgeGo')}
              </button>
            </li>
          )
        })}
      </ul>

      {ask?.kind === 'one' && (
        <FinalDialog
          title={t('designs.trash.confirmPurge')}
          text={ask.entry.kind === 'folder' ? t('designs.trash.purgeFolder', { title: ask.entry.name }) : t('designs.trash.purgeDesign', { title: ask.entry.name })}
          go={async () => {
            await designsApi.purge(ask.entry.kind, ask.entry.id)
            designsChanged()
          }}
          onClose={() => setAsk(null)}
        />
      )}
      {ask?.kind === 'all' && (
        <FinalDialog
          title={t('designs.trash.confirmEmpty')}
          text={emptyText}
          go={async () => {
            await designsApi.emptyTrash()
            designsChanged()
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  )
}
