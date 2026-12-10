/**
 * The overview on a phone: the head with the logo, "Suchen" and
 * the own picture, below it the tabs "Meine Designs", "Mit mir geteilt" and "Ordner", and the designs as tiles with
 * their picture, name and format. A tile opens "Ansehen"; nothing here makes, renames, moves or deletes anything, and
 * the places of the sidebar (templates, own pictures, brand sets, trash) are not there.
 */
import { ChevronLeft, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { Avatar } from '../../components/Avatar'
import { Logo } from '../../components/Logo'
import { offlineNow, usePhone } from '../../lib/phone'
import { useTitle } from '../../lib/title'
import { useAuth } from '../../state/auth'
import { useShareTexts } from '../../vendor/nexteilen'
import { SearchField } from '../../vendor/nexui'
import { designsApi, type DesignSummary, type FolderLook } from '../api'
import { FolderMark } from '../FolderMark'
import { ListProblem } from '../ListProblem'
import { designFormatName } from '../formats'
import { PagePreview } from '../Preview'
import { sharedApi, type SharedDesign } from '../sharing/api'
import { children, pathOf, useDesignsState } from '../store'

const PAGE = 60
const SEARCH_ASKED = 'phone-search'

/** The head on a phone, in place of the sidebar (every symbol has its words). */
export function PhoneHead() {
  const { t } = useTranslation()
  const { me } = useAuth()
  const navigate = useNavigate()
  const shown = me ? me.display_name || me.name : ''
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-ink-700 bg-ink-900 px-3" data-testid="phone-head">
      <Link to="/" className="mr-auto flex min-w-0 items-center" aria-label={t('home.myDesigns')}>
        <Logo size={26} withWordmark />
      </Link>
      <button
        type="button"
        className="flex h-11 w-11 items-center justify-center rounded-[10px] text-mist-300 hover:bg-ink-800 hover:text-mist-100"
        aria-label={t('designs.search')}
        title={t('designs.search')}
        onClick={() => navigate('/', { state: { [SEARCH_ASKED]: Date.now() } })}
        data-testid="phone-search"
      >
        <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </button>
      {me && (
        <Link to="/settings" className="flex h-11 w-11 items-center justify-center rounded-full" aria-label={t('phone.account')} title={t('phone.account')} data-testid="phone-account">
          <Avatar accountId={me.id} name={shown} stamp={me.avatar} size={32} />
        </Link>
      )}
    </header>
  )
}

function Tabs() {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const { pathname } = useLocation()
  const tabs = [
    { to: '/', label: t('home.myDesigns'), on: pathname === '/', key: 'mine' },
    { to: '/shared', label: terms.sharedWithMe, on: pathname.startsWith('/shared'), key: 'shared' },
    { to: '/folders', label: t('phone.folders'), on: pathname === '/folders' || pathname.startsWith('/folder/'), key: 'folders' },
  ]
  return (
    <nav className="sticky top-0 z-10 flex gap-1 border-b border-ink-700 bg-ink-950 px-3 pt-2" aria-label={t('phone.places')} data-testid="phone-tabs">
      {tabs.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.to}
          aria-current={tab.on ? 'page' : undefined}
          className={
            'min-h-11 min-w-0 flex-1 truncate border-b-2 px-1 pt-2.5 pb-2 text-center text-[13.5px] font-semibold ' +
            (tab.on ? 'border-accent-500 text-mist-100' : 'border-transparent text-mist-400 hover:text-mist-100')
          }
          data-testid={`phone-tab-${tab.key}`}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** "A5 · 2 Seiten": the format, and the pages when there are more than one. */
function formatLine(design: DesignSummary, pages: (count: number) => string): string {
  const format = designFormatName(design)
  return design.pages > 1 ? `${format} · ${pages(design.pages)}` : format
}

function Tile({ design }: { design: DesignSummary }) {
  const { t } = useTranslation()
  const preview = design.preview
  return (
    <Link to={`/design/${design.id}`} className="nn-card flex min-w-0 flex-col overflow-hidden hover:bg-ink-800" data-testid="phone-tile">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-ink-800">
        {preview && <PagePreview {...preview} className="h-full max-h-full w-full max-w-full p-2 drop-shadow" />}
      </div>
      <div className="min-w-0 px-2.5 py-2">
        <div className="line-clamp-2 text-[13px] leading-snug font-bold break-words text-mist-100" title={design.name} data-testid="phone-tile-name">
          {design.name}
        </div>
        <div className="line-clamp-2 text-xs break-words text-mist-500">{formatLine(design, (count) => t('designs.count.pages', { count }))}</div>
      </div>
    </Link>
  )
}

function Placeholders({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="nn-card overflow-hidden" data-testid="skeleton">
          <div className="aspect-[4/3] animate-pulse bg-ink-800" />
          <div className="space-y-1.5 px-2.5 py-2.5">
            <div className="h-3 w-3/4 animate-pulse rounded bg-ink-800" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-ink-800" />
          </div>
        </div>
      ))}
    </>
  )
}

const GRID = 'grid grid-cols-2 gap-3 min-[480px]:grid-cols-3'

function Empty({ title, text, testId }: { title: string; text?: string; testId: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 pt-16 text-center" data-testid={testId}>
      <h2 className="m-0 text-lg font-semibold text-mist-100">{title}</h2>
      {text && <p className="m-0 max-w-xs text-sm text-mist-400">{text}</p>}
    </div>
  )
}

/** "Keine Verbindung. Schon Geladenes bleibt lesbar." with a way to try again. */
export function Offline({ retry }: { retry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="mx-3 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] bg-[#fdf1e6] px-3 py-2 text-[13px] text-[#b45309]" role="status" data-testid="phone-offline">
      <span className="min-w-0 flex-1">{t('phone.offline')}</span>
      {retry && (
        <button type="button" className="min-h-11 font-semibold hover:underline" onClick={retry}>
          {t('phone.retry')}
        </button>
      )}
    </div>
  )
}

function Frame({ children: content, testId }: { children: ReactNode; testId: string }) {
  return (
    <div className="flex min-h-full min-w-0 flex-col overflow-x-hidden bg-ink-950 pb-6" data-testid={testId}>
      <Tabs />
      {content}
    </div>
  )
}

/** What a list showed last, per place and words: back in it without a network, it is still there. Only in this
 * page's memory; nothing of the account is stored on the device. */
const kept = new Map<string, { items: unknown[]; total: number }>()

/** Lists that load on as the page scrolls and keep what they have when the network goes. */
function useList<T>(key: string, fetchPage: (offset: number) => Promise<{ items: T[]; total: number }>, version: number) {
  const [items, setItems] = useState<T[] | null>(() => (kept.get(key)?.items as T[] | undefined) ?? null)
  const [total, setTotal] = useState<number | null>(() => kept.get(key)?.total ?? null)
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  // The server did not answer while the network is there: said so with "Erneut versuchen", which loads again from
  // where it failed (from the start when the first page failed: what the list kept from before may be old).
  const [failedAt, setFailedAt] = useState<number | null>(null)
  const failed = failedAt !== null
  // Every request has its number; an answer to an older one (words typed on meanwhile) is thrown away.
  const asked = useRef(0)
  const load = useCallback(
    async (offset: number) => {
      const ticket = ++asked.current
      setLoading(true)
      setFailedAt(null)
      try {
        const found = await fetchPage(offset)
        if (ticket !== asked.current) return
        setItems((before) => {
          const next = offset === 0 || !before ? found.items : [...before, ...found.items]
          kept.set(key, { items: next, total: found.total })
          return next
        })
        setTotal(found.total)
        setOffline(false)
      } catch {
        if (ticket !== asked.current) return
        setOffline(offlineNow())
        setFailedAt(offlineNow() ? null : offset)
        if (offset === 0) setItems((before) => before ?? (offlineNow() ? [] : null))
      } finally {
        if (ticket === asked.current) setLoading(false)
      }
    },
    [fetchPage, key],
  )
  useEffect(() => {
    void load(0)
  }, [load, version])
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = sentinel.current
    if (!element) return
    const watcher = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading && !failed && items && total !== null && items.length < total) void load(items.length)
    })
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [items, total, loading, load, failed])
  const retry = () => void load(failedAt ?? 0)
  return { items, total, loading, offline, failed, retry, sentinel }
}

/** "Meine Designs" and an own folder (`folderId`) with its folders above the designs. */
export function PhoneDesigns({ folderId }: { folderId?: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  const { tree, version } = useDesignsState()
  const [query, setQuery] = useState('')
  const asked = (location.state as Record<string, number> | null)?.[SEARCH_ASKED]
  const [searching, setSearching] = useState(Boolean(asked))
  const field = useRef<HTMLInputElement | null>(null)
  const folder = folderId ? tree?.folders.find((entry) => entry.id === folderId) : undefined
  useTitle(folder?.name ?? t('home.myDesigns'))

  // "Suchen" in the head opens the field, as on "Meine Designs".
  useEffect(() => {
    if (!asked) return
    setSearching(true)
    window.setTimeout(() => field.current?.focus(), 0)
  }, [asked])

  const words = query.trim()
  const fetchPage = useCallback((offset: number) => designsApi.list({ folder: folderId, q: words || undefined, sort: 'updated', offset, limit: PAGE }), [folderId, words])
  const list = useList(`mine:${folderId ?? ''}:${words}`, fetchPage, version)
  const subfolders = folderId ? children(tree, folderId) : []
  if (folderId && tree && !folder) return <Navigate to="/folders" replace />
  const none = list.items !== null && list.items.length === 0 && !list.loading
  return (
    <Frame testId={folderId ? 'phone-folder' : 'phone-mine'}>
      {folderId && folder && <FolderPath id={folder.id} />}
      {!folderId && searching && (
        <div className="px-3 pt-3">
          <SearchField value={query} onValue={setQuery} label={t('designs.searchField')} inputRef={field} testId="phone-search-field" />
        </div>
      )}
      {list.offline && <Offline retry={list.retry} />}
      {list.failed && <ListProblem busy={list.loading} onRetry={list.retry} />}
      {subfolders.length > 0 && !words && (
        <ul className="m-0 flex list-none flex-col gap-2 px-3 pt-3" data-testid="phone-subfolders">
          {subfolders.map((sub) => (
            <li key={sub.id}>
              <FolderRow id={sub.id} name={sub.name} count={sub.designs_total} look={sub} />
            </li>
          ))}
        </ul>
      )}
      {none && !folderId && !words && !list.offline && <Empty title={t('phone.empty')} text={t('phone.emptyText')} testId="phone-empty" />}
      {none && !folderId && words && <Empty title={t('designs.noHits.title')} text={t('designs.noHits.text')} testId="phone-no-hits" />}
      {none && folderId && !subfolders.length && <Empty title={t('designs.emptyFolder.title')} testId="phone-folder-empty" />}
      {!none && (
        <div className={GRID + ' px-3 pt-3'} data-testid="phone-list" aria-busy={list.loading || undefined}>
          {list.items?.map((design) => <Tile key={design.id} design={design} />)}
          {(list.items === null ? !list.failed : list.loading && list.total !== null && list.items.length < list.total) && <Placeholders count={list.items === null ? 6 : 2} />}
        </div>
      )}
      <div ref={list.sentinel} className="h-4" />
    </Frame>
  )
}

function FolderRow({ id, name, count, shared, look }: { id: string; name: string; count: number; shared?: boolean; look: FolderLook }) {
  return (
    <Link to={shared ? `/shared/folder/${id}` : `/folder/${id}`} className="nn-card flex min-h-12 min-w-0 items-center gap-2.5 px-3 py-2.5 hover:bg-ink-800" data-testid="phone-folder-row">
      <FolderMark folder={look} size={20} fallback="var(--color-accent-400)" />
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-mist-100" title={name}>
        {name}
      </span>
      <span className="text-xs text-mist-500 tabular-nums">{count}</span>
    </Link>
  )
}

function FolderPath({ id }: { id: string }) {
  const { t } = useTranslation()
  const { tree } = useDesignsState()
  const steps = pathOf(tree, id)
  const up = steps.length > 1 ? `/folder/${steps[steps.length - 2].id}` : '/folders'
  return (
    <div className="flex min-w-0 items-center gap-1 px-2 pt-2" data-testid="phone-folder-path">
      <Link to={up} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-mist-300 hover:bg-ink-800" aria-label={t('workbench.view.back')} title={t('workbench.view.back')}>
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </Link>
      {steps.length > 0 && <FolderMark folder={steps[steps.length - 1]} size={18} fallback="var(--color-accent-400)" />}
      <h1 className="m-0 min-w-0 truncate text-[17px] font-bold text-mist-100" title={steps.map((step) => step.name).join(' › ')}>
        {steps[steps.length - 1]?.name}
      </h1>
    </div>
  )
}

/** "Ordner": the own folders at the top, through which one goes as in "Meine Designs". */
export function PhoneFolders() {
  const { t } = useTranslation()
  const { tree } = useDesignsState()
  const phone = usePhone()
  useTitle(t('phone.folders'))
  if (!phone) return <Navigate to="/" replace />
  const top = children(tree, null)
  return (
    <Frame testId="phone-folders">
      {tree && !top.length && <Empty title={t('phone.foldersEmpty')} testId="phone-folders-empty" />}
      {!tree && (
        <div className="flex flex-col gap-2 px-3 pt-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-12 animate-pulse rounded-[12px] bg-ink-800" data-testid="skeleton" />
          ))}
        </div>
      )}
      {top.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 px-3 pt-3">
          {top.map((folder) => (
            <li key={folder.id}>
              <FolderRow id={folder.id} name={folder.name} count={folder.designs_total} look={folder} />
            </li>
          ))}
        </ul>
      )}
    </Frame>
  )
}

type SharedFolderRow = FolderLook & { id: string; name: string; designs_total: number }

/** "Mit mir geteilt" and a folder shared with the account. */
export function PhoneShared({ folderId }: { folderId?: string }) {
  const { t } = useTranslation()
  const { terms } = useShareTexts()
  const { version } = useDesignsState()
  const before = kept.get(`shared:${folderId ?? ''}`) as { items: SharedDesign[]; total: number; folders?: SharedFolderRow[] } | undefined
  const [designs, setDesigns] = useState<SharedDesign[] | null>(before?.items ?? null)
  const [folders, setFolders] = useState<SharedFolderRow[]>(before?.folders ?? [])
  const [head, setHead] = useState<(FolderLook & { name: string; up: string }) | null>(null)
  const [offline, setOffline] = useState(false)
  const [gone, setGone] = useState(false)
  useTitle(head?.name ?? terms.sharedWithMe)
  const load = useCallback(async () => {
    try {
      if (folderId) {
        const found = await sharedApi.folder(folderId)
        const before = found.path.slice(0, -1)
        setHead({ name: found.folder.name, icon: found.folder.icon, color: found.folder.color, up: before.length ? `/shared/folder/${before[before.length - 1].id}` : '/shared' })
        setFolders(found.folders)
        setDesigns(found.designs)
        kept.set(`shared:${folderId}`, { items: found.designs, total: found.designs.length, folders: found.folders } as { items: unknown[]; total: number })
      } else {
        const found = await sharedApi.list()
        setHead(null)
        setFolders(found.folders)
        setDesigns(found.designs)
        kept.set('shared:', { items: found.designs, total: found.designs.length, folders: found.folders } as { items: unknown[]; total: number })
      }
      setOffline(false)
    } catch {
      if (offlineNow()) setOffline(true)
      else setGone(true)
      setDesigns((before) => before ?? [])
    }
  }, [folderId])
  useEffect(() => {
    setGone(false)
    void load()
  }, [load, version])
  if (gone && folderId) return <Navigate to="/shared" replace />
  const empty = designs !== null && !designs.length && !folders.length
  return (
    <Frame testId="phone-shared">
      {head && (
        <div className="flex min-w-0 items-center gap-1 px-2 pt-2">
          <Link to={head.up} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-mist-300 hover:bg-ink-800" aria-label={t('workbench.view.back')} title={t('workbench.view.back')}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </Link>
          <FolderMark folder={head} size={18} fallback="var(--color-accent-400)" />
          <h1 className="m-0 min-w-0 truncate text-[17px] font-bold text-mist-100" title={head.name}>
            {head.name}
          </h1>
        </div>
      )}
      {offline && <Offline retry={() => void load()} />}
      {empty && !offline && !folderId && <Empty title={t('phone.sharedEmpty')} testId="phone-shared-empty" />}
      {empty && !offline && folderId && <Empty title={t('designs.emptyFolder.title')} testId="phone-folder-empty" />}
      {folders.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 px-3 pt-3">
          {folders.map((folder) => (
            <li key={folder.id}>
              <FolderRow id={folder.id} name={folder.name} count={folder.designs_total} shared look={folder} />
            </li>
          ))}
        </ul>
      )}
      {!empty && (
        <div className={GRID + ' px-3 pt-3'} data-testid="phone-list" aria-busy={designs === null || undefined}>
          {designs === null ? <Placeholders count={6} /> : designs.map((design) => <Tile key={design.id} design={design} />)}
        </div>
      )}
    </Frame>
  )
}

/**
 * Pages a phone does not have: own pictures, brand sets, the trash lead to the overview. The templates, which a link
 * from elsewhere may well open on a phone, say instead that they need a tablet, with the way back.
 */
export function NotOnPhone({ children: page, saying }: { children: ReactNode; saying?: 'templates' }) {
  const phone = usePhone()
  if (phone && saying) return <PhoneNotHere what={saying} />
  if (phone) return <Navigate to="/" replace />
  return <>{page}</>
}

function PhoneNotHere({ what }: { what: 'templates' }) {
  const { t } = useTranslation()
  useTitle(t('gallery.title'))
  return (
    <div className="flex flex-col items-center gap-3 px-6 pt-16 text-center" role="status" data-testid={`phone-no-${what}`}>
      <h2 className="m-0 text-lg font-semibold text-mist-100">{t('phone.templatesTitle')}</h2>
      <p className="m-0 max-w-xs text-sm text-mist-400">{t('phone.templatesText')}</p>
      <Link to="/" className="nn-btn nn-btn-ghost min-h-11" data-testid="phone-to-designs">
        {t('phone.toDesigns')}
      </Link>
    </div>
  )
}
