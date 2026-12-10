/**
 * "Meine Designs" and an open folder: tiles or a list, search while typing, the order, the filter by group, grey tiles
 * while loading (more below as the page scrolls), and the menu of a tile (right click, "…", long press).
 */
import { FolderPlus, LayoutGrid, LayoutTemplate, List, MoreHorizontal, Plus, Share2, Star } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { NotFound } from '../components/NotFound'
import { usePhone } from '../lib/phone'
import { useTitle } from '../lib/title'
import { useShareTexts } from '../vendor/nexteilen'
import { SearchField } from '../vendor/nexui'
import { useDesignActions, useFolderActions } from './actions'
import { designsApi, isOwn, type DesignSummary, type Folder, type Prefs, type Sort, type View } from './api'
import { designFormatName, GROUPS, groupName, type Group } from './formats'
import { FolderMark } from './FolderMark'
import { FormatDialog } from './FormatDialog'
import { draggingFiles, requestOpen } from './gallery/OpenFiles'
import { isGone, ListProblem } from './ListProblem'
import { PhoneDesigns } from './phone/PhoneHome'
import { PagePreview } from './Preview'
import { ShareFor } from './sharing/Share'
import { FavoriteStar } from './FavoriteStar'
import { DRAG_DESIGN, DRAG_FOLDER } from './places'
import { children, countLabel, pathOf, useDesignsState } from './store'
import { changedWhen } from './when'

const PAGE = 60

let prefsCache: Prefs | null = null

function usePrefs(): [Prefs, (changes: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(prefsCache ?? { sort: 'updated', view: 'tiles', tool: '' })
  useEffect(() => {
    designsApi.prefs().then((found) => {
      prefsCache = found
      setPrefs(found)
    }, () => undefined)
  }, [])
  const change = (changes: Partial<Prefs>) => {
    setPrefs((before) => {
      const next = { ...before, ...changes }
      prefsCache = next
      return next
    })
    void designsApi.savePrefs(changes).catch(() => undefined)
  }
  return [prefs, change]
}

/** The menu by a long press of the finger (at the tablet). */
function useLongPress(open: (point: { x: number; y: number }) => void) {
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }
  return {
    fired,
    onPointerDown: (event: ReactPointerEvent) => {
      fired.current = false
      if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = window.setTimeout(() => {
        fired.current = true
        open(start.current!)
      }, 500)
    },
    onPointerMove: (event: ReactPointerEvent) => {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 8) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
  }
}

/** "Instagram-Post · vor 3 Stunden". */
function metaLine(design: DesignSummary, t: TFunction, language: string): string {
  const parts = design.owner ? [t('sharing.by', { name: design.owner }), designFormatName(design)] : [designFormatName(design)]
  if (design.pages > 1) parts.push(t('designs.count.pages', { count: design.pages }))
  parts.push(changedWhen(design.updated_at, language))
  return parts.join(' · ')
}

/** The line under the name: wraps onto a second line in the grid; where it is cut, the link's title holds it whole
 * (the link lies over the whole tile, a title of the line itself would never show). */
function Meta({ design, className }: { design: DesignSummary; className: string }) {
  const { t, i18n } = useTranslation()
  return (
    <div className={className} data-testid="tile-meta">
      {metaLine(design, t, i18n.language)}
    </div>
  )
}

function Badges({ design }: { design: DesignSummary }) {
  const { t } = useTranslation()
  const badges: string[] = []
  if (design.guest_link) badges.push(t('designs.badge.guestLink'))
  if (design.shared_with.length === 1) badges.push(t('designs.badge.sharedOne', { name: design.shared_with[0] }))
  if (design.shared_with.length > 1) badges.push(t('designs.badge.sharedMany', { name: design.shared_with[0], count: design.shared_with.length - 1 }))
  if (design.source === 'canva') badges.push(t('designs.badge.canva'))
  if (!badges.length) return null
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {badges.map((badge) => (
        <span key={badge} className="rounded-full bg-[#ecfccb] px-2 py-0.5 text-[11px] font-semibold text-[#3f6212]">
          {badge}
        </span>
      ))}
    </div>
  )
}

function Thumb({ design, className }: { design: DesignSummary; className: string }) {
  const preview = design.preview
  return (
    <div className={'flex items-center justify-center overflow-hidden bg-ink-800 ' + className}>
      {preview && <PagePreview {...preview} className="h-full max-h-full w-full max-w-full p-2 drop-shadow" />}
    </div>
  )
}

/** The tile shows the focus of its link (the link itself draws none: its area is the whole tile). */
const FOCUSED = 'has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus'

export function DesignItem({ design, view, onMenu, onFavorite }: {
  design: DesignSummary
  view: View
  onMenu: (design: DesignSummary, anchor: HTMLElement | { x: number; y: number }) => void
  /** The star changed (favourites); without it the tile shows no star. */
  onFavorite?: (design: DesignSummary, on: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const more = useRef<HTMLButtonElement>(null)
  const press = useLongPress((point) => onMenu(design, point))
  const common = {
    // Only the own designs go into the own folders (a shared one stays where its owner keeps it).
    draggable: isOwn(design.level),
    onDragStart: (event: React.DragEvent) => {
      if (isOwn(design.level)) event.dataTransfer.setData(DRAG_DESIGN, design.id)
    },
    onContextMenu: (event: React.MouseEvent) => {
      event.preventDefault()
      onMenu(design, { x: event.clientX, y: event.clientY })
    },
    onPointerDown: press.onPointerDown,
    onPointerMove: press.onPointerMove,
    onPointerUp: press.onPointerUp,
    onPointerCancel: press.onPointerCancel,
    'data-testid': 'design-tile',
  }
  // The name is the link; its area spreads over the whole tile (``after:inset-0``), so a click anywhere opens the
  // design, while the star and the menu lie above it as buttons of their own beside the link, not inside it.
  const name = (className: string) => (
    <Link
      to={`/design/${design.id}`}
      draggable={false}
      // A long press opens the tile's menu: Safari's own link preview and callout on iPhone and iPad stay away.
      className={className + " block outline-none [-webkit-touch-callout:none] select-none after:absolute after:inset-0 after:content-['']"}
      title={`${design.name}\n${metaLine(design, t, i18n.language)}`}
      onClick={(event) => press.fired.current && event.preventDefault()}
      data-testid="tile-link"
    >
      {design.name}
    </Link>
  )
  const menuButton = (
    <button
      ref={more}
      type="button"
      aria-label={t('designs.menu.label', { name: design.name })}
      title={t('designs.menu.label', { name: design.name })}
      className="rounded-md p-1 text-mist-500 hover:bg-ink-700 hover:text-mist-100"
      onClick={(event) => {
        event.stopPropagation()
        onMenu(design, more.current!)
      }}
      onPointerDown={(event) => event.stopPropagation()}
      data-testid="tile-more"
    >
      <MoreHorizontal className="h-4 w-4" aria-hidden />
    </button>
  )
  const star =
    onFavorite && design.favorite !== undefined ? <FavoriteStar kind="design" id={design.id} name={design.name} on={design.favorite} onChange={(on) => onFavorite(design, on)} /> : null
  if (view === 'list') {
    return (
      <div {...common} className={'relative flex cursor-pointer items-center gap-3 border-b border-ink-700 px-2 py-2 hover:bg-ink-850 ' + FOCUSED}>
        <Thumb design={design} className="h-11 w-16 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          {name('truncate text-[13.5px] font-semibold text-mist-100')}
          <Meta design={design} className="truncate text-xs text-mist-500" />
        </div>
        <Badges design={design} />
        <span className="relative z-10 flex items-center">
          {star}
          {menuButton}
        </span>
      </div>
    )
  }
  return (
    <div {...common} className={'nn-card group relative cursor-pointer overflow-hidden hover:bg-ink-800 ' + FOCUSED}>
      <Thumb design={design} className="h-[120px]" />
      <div className="flex items-start gap-1 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          {name('truncate text-[13.5px] font-bold text-mist-100')}
          <Meta design={design} className="line-clamp-2 text-xs leading-snug break-words text-mist-500" />
          <Badges design={design} />
        </div>
        <span className="relative z-10 flex items-start">
          {star}
          {menuButton}
        </span>
      </div>
    </div>
  )
}

export function Skeletons({ view, count = 8 }: { view: View; count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) =>
        view === 'list' ? (
          <div key={index} className="flex items-center gap-3 border-b border-ink-700 px-2 py-2" data-testid="skeleton">
            <div className="h-11 w-16 animate-pulse rounded-md bg-ink-800" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-1/3 animate-pulse rounded bg-ink-800" />
              <div className="h-2.5 w-1/4 animate-pulse rounded bg-ink-800" />
            </div>
          </div>
        ) : (
          <div key={index} className="nn-card overflow-hidden" data-testid="skeleton">
            <div className="h-[120px] animate-pulse bg-ink-800" />
            <div className="space-y-1.5 px-3 py-3">
              <div className="h-3 w-2/3 animate-pulse rounded bg-ink-800" />
              <div className="h-2.5 w-1/2 animate-pulse rounded bg-ink-800" />
            </div>
          </div>
        ),
      )}
    </>
  )
}

function FolderTile({ folder, onMenu }: { folder: Folder; onMenu: (folder: Folder, anchor: HTMLElement | { x: number; y: number }) => void }) {
  const { t } = useTranslation()
  return (
    <Link
      to={`/folder/${folder.id}`}
      draggable
      onDragStart={(event) => event.dataTransfer.setData(DRAG_FOLDER, folder.id)}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu(folder, { x: event.clientX, y: event.clientY })
      }}
      className="nn-card flex items-center gap-2.5 px-3 py-3 hover:bg-ink-800"
      title={folder.name}
      data-testid="folder-tile"
    >
      <FolderMark folder={folder} size={20} fallback="var(--color-accent-400)" />
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-mist-100">{folder.name}</span>
      <span
        className="text-xs text-mist-500 tabular-nums"
        title={folder.designs_total !== folder.designs ? t('designs.folders.countBoth', { here: folder.designs, all: folder.designs_total }) : undefined}
      >
        {countLabel(folder)}
      </span>
    </Link>
  )
}

/** "Meine Designs" and a folder; on a phone the phone overview instead. */
export function DesignsPage() {
  const phone = usePhone()
  const { id } = useParams()
  return phone ? <PhoneDesigns key={id ?? ''} folderId={id} /> : <DesktopDesigns />
}

function DesktopDesigns() {
  const { t } = useTranslation()
  const { id: folderId } = useParams()
  const location = useLocation()
  const { tree, version } = useDesignsState()
  const [prefs, setPrefs] = usePrefs()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Group | ''>('')
  // "Favoriten": only the designs with a star.
  const [starred, setStarred] = useState(false)
  const [items, setItems] = useState<DesignSummary[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  // The list could not be loaded (the connection, the server): the offset to try again from.
  const [failedAt, setFailedAt] = useState<number | null>(null)
  // Every request has its number; an answer to an older one (a search typed on meanwhile) is thrown away.
  const asked = useRef(0)
  const [newDesign, setNewDesign] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [sharing, setSharing] = useState(false)
  const { terms } = useShareTexts()
  const navigate = useNavigate()
  const searchRef = useRef<HTMLInputElement | null>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const actions = useDesignActions()
  const folders = useFolderActions()
  const folder = folderId ? tree?.folders.find((entry) => entry.id === folderId) : undefined
  const inFolder = Boolean(folderId)

  useTitle(folder?.name ?? t('home.myDesigns'))

  // "Suchen" in the sidebar leads into the field.
  const searchAsked = (location.state as { search?: number } | null)?.search
  useEffect(() => {
    if (searchAsked) searchRef.current?.focus()
  }, [searchAsked])

  // A new place starts without words and filter.
  useEffect(() => {
    setQuery('')
    setGroup('')
    setStarred(false)
  }, [folderId])

  const load = useCallback(
    async (offset: number) => {
      const ticket = ++asked.current
      setLoading(true)
      setFailedAt(null)
      try {
        const found = await designsApi.list({ folder: folderId, q: query.trim() || undefined, group: group || undefined, sort: prefs.sort, offset, limit: PAGE, favorites: starred ? 'true' : undefined })
        if (ticket !== asked.current) return
        setItems((before) => (offset === 0 ? found.items : [...before, ...found.items]))
        setTotal(found.total)
        setMissing(false)
      } catch (error) {
        if (ticket !== asked.current) return
        // Only a folder the server does not know is gone; anything else gets "Erneut versuchen".
        if (folderId && isGone(error)) setMissing(true)
        else setFailedAt(offset)
      } finally {
        if (ticket === asked.current) setLoading(false)
      }
    },
    [folderId, query, group, prefs.sort, starred],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0), query ? 150 : 0)
    return () => window.clearTimeout(timer)
  }, [load, version, query])

  // More as the page scrolls down.
  useEffect(() => {
    const element = sentinel.current
    if (!element) return
    const watcher = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading && failedAt === null && total !== null && items.length < total) void load(items.length)
    })
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [items.length, total, loading, load, failedAt])

  if (inFolder && tree && !folder) {
    return <NotFound text={t('designs.folderGone')} to="/" back={t('designs.toMyDesigns')} />
  }
  if (missing) return <NotFound text={t('designs.folderGone')} to="/" back={t('designs.toMyDesigns')} />

  const subfolders = folderId ? children(tree, folderId) : []
  const filtered = Boolean(query.trim() || group || starred)
  const firstLoad = total === null && failedAt === null
  const nothingAtAll = !inFolder && !filtered && total === 0 && !loading
  const emptyFolder = inFolder && !filtered && total === 0 && subfolders.length === 0 && !loading
  const noHits = filtered && total === 0 && !loading
  const count = inFolder ? folder?.designs : tree?.designs

  const reset = () => {
    setQuery('')
    setGroup('')
    setStarred(false)
  }
  /** A star set or taken off: the tile follows; with "Favoriten" chosen a design without a star leaves the list. */
  const favorite = (design: DesignSummary, on: boolean) => {
    if (starred && !on) {
      setItems((now) => now.filter((item) => item.id !== design.id))
      setTotal((now) => (now === null ? now : Math.max(0, now - 1)))
      return
    }
    if (!items.some((item) => item.id === design.id)) return void load(0)
    setItems((now) => now.map((item) => (item.id === design.id ? { ...item, favorite: on } : item)))
  }

  return (
    <div
      className={'flex min-h-full flex-col px-6 py-6 md:px-10 ' + (dropping ? 'outline-2 -outline-offset-4 outline-accent-500 outline-dashed' : '')}
      data-testid={inFolder ? 'folder-page' : 'my-designs'}
      onDragOver={(event) => {
        if (!draggingFiles(event)) return
        event.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false)
      }}
      onDrop={(event) => {
        if (!draggingFiles(event)) return
        event.preventDefault()
        setDropping(false)
        // .nexdesign files dropped on "Meine Designs" or a folder open there.
        requestOpen(Array.from(event.dataTransfer.files), folderId ?? null)
      }}
    >
      {inFolder && folder && (
        <nav aria-label={t('designs.path')} className="mb-1 flex flex-wrap items-center gap-1 text-sm text-mist-500" data-testid="folder-path">
          {pathOf(tree, folder.id).map((step, index, all) => (
            <span key={step.id} className="flex min-w-0 items-center gap-1">
              {index > 0 && <span aria-hidden>›</span>}
              {index === all.length - 1 ? (
                <span className="truncate text-mist-300" title={step.name}>
                  {step.name}
                </span>
              ) : (
                <Link to={`/folder/${step.id}`} className="truncate hover:text-mist-100 hover:underline" title={step.name}>
                  {step.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex min-w-0 items-baseline gap-2 text-2xl font-bold tracking-[-0.02em] text-mist-100">
          {folder && (
            <span className="self-center" data-testid="folder-head-mark">
              <FolderMark folder={folder} size={22} fallback="var(--color-accent-400)" />
            </span>
          )}
          <span className="truncate" title={folder?.name}>
            {folder?.name ?? t('home.myDesigns')}
          </span>
          {count !== undefined && <span className="text-base font-semibold text-mist-500 tabular-nums">{count}</span>}
        </h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {inFolder && folder && (
            <>
              <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={() => folders.newFolder(folder.id)} data-testid="new-subfolder">
                <FolderPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                {t('designs.folders.newSubfolder')}
              </button>
              <button type="button" className="nn-btn nn-btn-ghost h-9" onClick={() => setSharing(true)} data-testid="folder-share">
                <Share2 className="h-4 w-4" strokeWidth={1.8} aria-hidden />
                {terms.shareMenu}
              </button>
            </>
          )}
          {!inFolder && (
            <div className="w-[220px]">
              <SearchField value={query} onValue={setQuery} label={t('designs.searchField')} size="sm" shortcut inputRef={searchRef} testId="designs-search" />
            </div>
          )}
          <select
            className="nn-field h-9 w-auto pr-8"
            value={prefs.sort}
            aria-label={t('designs.sort.label')}
            onChange={(event) => setPrefs({ sort: event.target.value as Sort })}
            data-testid="designs-sort"
          >
            <option value="updated">{t('designs.sort.updated')}</option>
            <option value="created">{t('designs.sort.created')}</option>
            <option value="name">{t('designs.sort.name')}</option>
          </select>
          <div className="flex rounded-[9px] border border-ink-700 p-0.5" role="radiogroup" aria-label={t('designs.view.label')}>
            {(['tiles', 'list'] as View[]).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={prefs.view === value}
                onClick={() => setPrefs({ view: value })}
                className={'flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-sm ' + (prefs.view === value ? 'nn-chosen' : 'text-mist-400 hover:text-mist-100')}
                data-testid={`view-${value}`}
              >
                {value === 'tiles' ? <LayoutGrid className="h-4 w-4" aria-hidden /> : <List className="h-4 w-4" aria-hidden />}
                {t(`designs.view.${value}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
      {!inFolder && !nothingAtAll && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('designs.filter.label')}>
          {(['', ...GROUPS] as (Group | '')[]).map((value) => (
            <button
              key={value || 'all'}
              type="button"
              role="radio"
              aria-checked={group === value}
              onClick={() => setGroup(value)}
              className={'h-8 rounded-full border px-3 text-sm ' + (group === value ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')}
              data-testid={`filter-${value || 'all'}`}
            >
              {value ? groupName(value) : t('designs.filter.all')}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-ink-700" aria-hidden />
        <button
          type="button"
          aria-pressed={starred}
          onClick={() => setStarred((now) => !now)}
          className={'flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm ' + (starred ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')}
          data-testid="filter-favorites"
        >
          <Star className="h-3.5 w-3.5" strokeWidth={1.8} fill={starred ? 'currentColor' : 'none'} aria-hidden />
          {t('favorites.filter')}
        </button>
        </div>
      )}

      {nothingAtAll && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 pb-24 text-center" data-testid="design-home-empty">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('home.empty')}</h2>
          <p className="m-0 max-w-md text-sm text-mist-400">{t('home.emptyText')}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" className="nn-btn nn-btn-accent" onClick={() => setNewDesign(true)} data-testid="home-new-design">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
              {t('home.newDesign')}
            </button>
            <button type="button" className="nn-btn nn-btn-ghost" onClick={() => navigate('/templates')} data-testid="home-to-gallery">
              <LayoutTemplate className="h-4 w-4" strokeWidth={1.8} aria-hidden />
              {t('home.toGallery')}
            </button>
          </div>
        </div>
      )}

      {emptyFolder && (
        <div className="mt-10 flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-ink-600 px-6 py-12 text-center" data-testid="folder-empty">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{t('designs.emptyFolder.title')}</h2>
          <p className="m-0 max-w-md text-sm text-mist-400">{t('designs.emptyFolder.text')}</p>
          <button type="button" className="nn-btn nn-btn-accent mt-1" onClick={() => setNewDesign(true)}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            {t('home.newDesign')}
          </button>
        </div>
      )}

      {noHits && (
        <div className="mt-10 flex flex-col items-center gap-3 text-center" data-testid="no-hits">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{starred && !query.trim() && !group ? t('favorites.noneTitle') : t('designs.noHits.title')}</h2>
          <p className="m-0 text-sm text-mist-400">{starred && !query.trim() && !group ? t('favorites.noneDesigns') : t('designs.noHits.text')}</p>
          <button type="button" className="nn-btn nn-btn-ghost" onClick={reset}>
            {t('designs.noHits.reset')}
          </button>
        </div>
      )}

      {subfolders.length > 0 && !filtered && (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3" data-testid="subfolders">
          {subfolders.map((sub) => (
            <FolderTile key={sub.id} folder={sub} onMenu={(f, anchor) => folders.openFolder(f, anchor)} />
          ))}
        </div>
      )}

      {!nothingAtAll && !emptyFolder && !noHits && (
        <div
          className={prefs.view === 'list' ? 'mt-5 flex flex-col' : 'mt-5 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4'}
          data-testid="designs-list"
          aria-busy={loading || undefined}
        >
          {items.map((design) => (
            <DesignItem key={design.id} design={design} view={prefs.view} onMenu={actions.openDesign} onFavorite={favorite} />
          ))}
          {(firstLoad || (loading && total !== null && items.length < total)) && <Skeletons view={prefs.view} count={firstLoad ? 8 : 4} />}
        </div>
      )}
      {failedAt !== null && <ListProblem busy={loading} onRetry={() => void load(failedAt)} />}
      <div ref={sentinel} className="h-4" />
      {newDesign && <FormatDialog mode="new" folderId={folderId ?? null} onClose={() => setNewDesign(false)} />}
      {sharing && folder && <ShareFor kind="folder" id={folder.id} name={folder.name} onClose={() => setSharing(false)} />}
      {actions.node}
      {folders.node}
    </div>
  )
}
