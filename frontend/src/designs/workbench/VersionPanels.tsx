/**
 * Versions in the workbench: the side part "Fassungen" with "Jetzt" on top and the
 * older ones under it, newest first, more as the list is scrolled; the properties of an older version that is
 * open; and the properties while the workbench only looks.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { versionsApi, type Preview, type VersionItem } from '../api'
import { PagePreview } from '../Preview'
import { versionTime } from './versions'

const PAGE = 30

function Thumb({ preview }: { preview: Preview | null }) {
  return (
    <span className="flex h-[66px] w-12 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-ink-700 bg-ink-800">
      {preview && <PagePreview {...preview} className="h-full max-h-full w-full max-w-full" />}
    </span>
  )
}

export function VersionsSide({ id, nowPreview, nowAuthor, open, onOpen, stamp }: {
  id: string
  nowPreview: Preview | null
  nowAuthor: string
  /** The older version shown on the surface, or null for the current state. */
  open: string | null
  onOpen: (version: VersionItem | null) => void
  /** Changes when a version was added (after bringing one back), so the list reads again. */
  stamp: number
}) {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState<VersionItem[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [author, setAuthor] = useState(nowAuthor)
  const loading = useRef(false)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    loading.current = true
    versionsApi.list(id, 0, PAGE).then(
      (answer) => {
        if (!alive) return
        setItems(answer.items)
        setTotal(answer.total)
        if (answer.now.author) setAuthor(answer.now.author)
        loading.current = false
      },
      () => {
        loading.current = false
      },
    )
    return () => {
      alive = false
    }
  }, [id, stamp])

  const more = () => {
    const box = list.current
    if (!box || loading.current || total === null || items.length >= total) return
    if (box.scrollTop + box.clientHeight < box.scrollHeight - 200) return
    loading.current = true
    versionsApi.list(id, items.length, PAGE).then(
      (answer) => {
        setItems((old) => [...old, ...answer.items.filter((item) => !old.some((one) => one.id === item.id))])
        setTotal(answer.total)
        loading.current = false
      },
      () => {
        loading.current = false
      },
    )
  }

  const now = new Date()
  const row = (chosen: boolean) =>
    'flex w-full items-center gap-2.5 rounded-[10px] border p-2 text-left ' + (chosen ? 'border-accent-500 bg-accent-500/14' : 'border-transparent hover:bg-ink-800')
  return (
    <aside ref={list} onScroll={more} className="flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-ink-700 bg-ink-900 p-4" data-testid="side-versions">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.history.title')}</h2>
      <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('workbench.history.intro')}</p>
      <div className="flex flex-col gap-1">
        <button type="button" className={row(open === null)} onClick={() => onOpen(null)} data-testid="version-now">
          <Thumb preview={nowPreview} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <strong className="text-[13.5px] text-mist-100">{t('workbench.history.now')}</strong>
            <span className="truncate text-xs text-mist-400">{t('workbench.history.nowLine', { name: author })}</span>
          </span>
        </button>
        {items.map((item) => (
          <button key={item.id} type="button" className={row(open === item.id)} onClick={() => onOpen(item)} data-testid="version-item">
            <Thumb preview={item.preview} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <strong className="text-[13.5px] text-mist-100">{versionTime(new Date(item.created_at), now, i18n.language, t)}</strong>
              <span className="truncate text-xs text-mist-400">{item.author}</span>
            </span>
          </button>
        ))}
      </div>
    </aside>
  )
}

/** The properties of an open older version: its time, the sentence and the two ways on. */
export function OlderProps({ when, busy, mayRestore, onRestore, onCopy }: { when: string; busy: boolean; mayRestore: boolean; onRestore: () => void; onCopy: () => void }) {
  const { t } = useTranslation()
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l border-ink-700 bg-ink-900 p-4" data-testid="older-props">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{when}</h2>
      <p className="m-0 text-[13px] leading-normal text-mist-400">{t('workbench.history.older')}</p>
      {mayRestore && (
        <button type="button" className="nn-btn nn-btn-accent w-full" disabled={busy} onClick={onRestore} data-testid="version-restore">
          {t('workbench.history.restore')}
        </button>
      )}
      <button type="button" className="nn-btn nn-btn-ghost w-full" disabled={busy} onClick={onCopy} data-testid="version-copy">
        {t('workbench.history.copy')}
      </button>
    </aside>
  )
}

/** "Nur ansehen" in the properties: who works, and that looking, downloading and a copy still go. */
export function ViewOnlyProps({ holder, onDownload }: { holder: string | null; onDownload?: () => void }) {
  const { t } = useTranslation()
  return (
    <aside className="flex w-[292px] shrink-0 flex-col gap-[13px] overflow-y-auto border-l border-ink-700 bg-ink-900 p-4" data-testid="view-only-props">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.lock.viewOnly')}</h2>
      {holder && <p className="m-0 text-[13px] leading-normal text-mist-400">{t('workbench.lock.side', { name: holder })}</p>}
      <button type="button" className="nn-btn nn-btn-ghost w-full" disabled={!onDownload} onClick={onDownload} data-testid="view-only-download">
        {t('workbench.lock.download')}
      </button>
    </aside>
  )
}
