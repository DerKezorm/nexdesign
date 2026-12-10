/**
 * "Vorlagen": the templates of the accounts, newest
 * first, then the built-in ones, as tiles drawn with the shared drawer, found by words, group of formats and
 * occasion; more load while the page scrolls. A tile opens the view.
 *
 * While the choice of the built-in templates is pending, the operator sees a tick box "Behalten" on each of them and
 * how many are ticked.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, Star } from 'lucide-react'

import { useTitle } from '../../lib/title'
import { SearchField } from '../../vendor/nexui'
import { designFormatName, GROUPS, groupName, type Group } from '../formats'
import { FavoriteStar } from '../FavoriteStar'
import { ListProblem } from '../ListProblem'
import { PagePreview } from '../Preview'
import { useTilePlay } from '../tilePlay'
import { OCCASIONS, templatesApi, type Occasion, type TemplateSummary } from './api'
import { PlayMark } from './PlayMark'
import { TemplateView } from './TemplateView'

const PAGE = 60

function Skeletons({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="nn-card overflow-hidden" aria-hidden>
          <div className="h-[150px] animate-pulse bg-ink-800" />
          <div className="space-y-2 p-3">
            <div className="h-3 w-2/3 animate-pulse rounded bg-ink-800" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-ink-800" />
          </div>
        </div>
      ))}
    </>
  )
}

function tileLine(template: TemplateSummary, t: (key: string, values?: Record<string, unknown>) => string): string {
  return t('gallery.tileLine', { format: designFormatName(template), occasion: t(`gallery.occasions.${template.occasion}`) })
}

function Tile({ template, onOpen, onPick, onFavorite }: {
  template: TemplateSummary
  onOpen: () => void
  onPick?: (picked: boolean) => void
  onFavorite?: (on: boolean) => void
}) {
  const { t } = useTranslation()
  const moving = template.animated === true
  const tile = useTilePlay(moving)
  return (
    <div ref={tile.ref} className="nn-card relative flex flex-col overflow-hidden" data-testid="template-tile" data-playing={tile.playing || undefined} {...tile.handlers}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col text-left hover:bg-ink-800" aria-label={template.name}>
        <div className="relative flex h-[150px] items-center justify-center bg-ink-800">
          {template.preview && <PagePreview {...template.preview} play={tile.playing} className="h-full w-full p-2.5 drop-shadow" />}
          {moving && <PlayMark className="absolute bottom-2 left-2" />}
        </div>
        <div className="min-w-0 px-3 pt-2.5 pb-3">
          <span className="block truncate text-[13.5px] font-semibold text-mist-100" title={template.name} data-testid="template-name">
            {template.name}
          </span>
          <span className="block truncate text-xs text-mist-500" data-testid="template-line">
            {tileLine(template, t)}
          </span>
          {template.owner_name && (
            <span className="mt-1.5 inline-block max-w-full truncate rounded-full bg-[#ecfccb] px-2 py-0.5 text-[11px] font-semibold text-[#3f6212]" data-testid="template-by">
              {t('gallery.by', { name: template.owner_name })}
            </span>
          )}
        </div>
      </button>
      {onFavorite && template.favorite !== undefined && (
        <div className="absolute top-2 right-2 rounded-[8px] bg-ink-900/85 shadow">
          <FavoriteStar kind="template" id={template.id} name={template.name} on={template.favorite} onChange={onFavorite} />
        </div>
      )}
      {onPick && (
        <label className="absolute top-2 left-2 flex cursor-pointer items-center gap-1.5 rounded-[8px] bg-ink-900/85 px-2 py-1 text-xs font-semibold text-mist-100 shadow">
          <input type="checkbox" checked={template.picked === true} onChange={(event) => onPick(event.target.checked)} data-testid="template-pick" />
          {t('gallery.selection.pick')}
        </label>
      )}
    </div>
  )
}

export function GalleryPage() {
  const { t } = useTranslation()
  useTitle(t('gallery.title'))
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Group | ''>('')
  const [occasion, setOccasion] = useState<Occasion | ''>('')
  // "Favoriten": only the templates with a star.
  const [starred, setStarred] = useState(false)
  // "Bewegt": only the templates that move.
  const [moving, setMoving] = useState(false)
  const [items, setItems] = useState<TemplateSummary[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [selection, setSelection] = useState<{ picked: number; of: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const sentinel = useRef<HTMLDivElement>(null)
  // Not loaded (the connection, the server): the offset to try again from.
  const [failedAt, setFailedAt] = useState<number | null>(null)
  // Every request has its number; an answer to an older one (a search typed on meanwhile) is thrown away.
  const ticket = useRef(0)
  // The offset being loaded: the next page is asked for once, however often the end of the list shows (no doubles).
  const asking = useRef<number | null>(null)

  const load = useCallback(
    async (offset: number) => {
      if (offset > 0 && asking.current === offset) return
      asking.current = offset
      const mine = ++ticket.current
      setLoading(true)
      setFailedAt(null)
      try {
        const found = await templatesApi.gallery({ q: query.trim() || undefined, group: group || undefined, occasion: occasion || undefined, offset, limit: PAGE, favorites: starred ? 'true' : undefined, animated: moving ? 'true' : undefined })
        if (mine !== ticket.current) return
        setItems((before) => {
          if (offset === 0) return found.items
          if (before.length !== offset) return before // a newer search came in between
          const known = new Set(before.map((item) => item.id))
          return [...before, ...found.items.filter((item) => !known.has(item.id))]
        })
        setTotal(found.total)
        setSelection(found.selection ?? null)
      } catch (error) {
        if (mine === ticket.current) setFailedAt(offset)
        throw error
      } finally {
        if (asking.current === offset) asking.current = null
        if (mine === ticket.current) setLoading(false)
      }
    },
    [query, group, occasion, starred, moving],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0).catch(() => undefined), query ? 150 : 0)
    return () => window.clearTimeout(timer)
  }, [load, query, version])

  useEffect(() => {
    const element = sentinel.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const watcher = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading && failedAt === null && total !== null && items.length < total) void load(items.length).catch(() => undefined)
    })
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [items.length, total, loading, load, failedAt])

  const pick = (template: TemplateSummary, picked: boolean) => {
    setItems((now) => now.map((item) => (item.id === template.id ? { ...item, picked } : item)))
    void templatesApi.pick(template.id, picked).then(
      (answer) => setSelection((now) => (now ? { ...now, picked: answer.count } : now)),
      () => setItems((now) => now.map((item) => (item.id === template.id ? { ...item, picked: !picked } : item))),
    )
  }

  /** A star set or taken off; with "Favoriten" chosen a template without a star leaves the list. */
  const favorite = (template: TemplateSummary, on: boolean) => {
    if (starred && !on) {
      setItems((now) => now.filter((item) => item.id !== template.id))
      setTotal((now) => (now === null ? now : Math.max(0, now - 1)))
      return
    }
    setItems((now) => now.map((item) => (item.id === template.id ? { ...item, favorite: on } : item)))
  }

  const chip = (chosen: boolean) =>
    'h-8 rounded-full border px-3 text-sm ' + (chosen ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')
  const firstLoad = total === null && failedAt === null
  const none = total === 0 && !loading

  return (
    <div className="flex min-h-full flex-col px-6 py-6 md:px-10" data-testid="gallery">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex min-w-0 items-baseline gap-2 text-2xl font-bold tracking-[-0.02em] text-mist-100">
          <span>{t('gallery.title')}</span>
          {total !== null && (
            <span className="text-base font-semibold text-mist-500 tabular-nums" data-testid="gallery-count">
              {total}
            </span>
          )}
        </h1>
        <button type="button" aria-pressed={moving} onClick={() => setMoving((now) => !now)} className={chip(moving) + ' ml-auto flex items-center gap-1.5'} data-testid="gallery-moving">
          <Play className="h-3 w-3" strokeWidth={2} fill={moving ? 'currentColor' : 'none'} aria-hidden />
          {t('movingTemplates.filter')}
        </button>
        <button type="button" aria-pressed={starred} onClick={() => setStarred((now) => !now)} className={chip(starred) + ' flex items-center gap-1.5'} data-testid="gallery-favorites">
          <Star className="h-3.5 w-3.5" strokeWidth={1.8} fill={starred ? 'currentColor' : 'none'} aria-hidden />
          {t('favorites.filter')}
        </button>
        <div className="w-[240px]">
          <SearchField value={query} onValue={setQuery} label={t('gallery.search')} size="sm" testId="gallery-search" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('gallery.format')}>
        <span className="mr-1 text-[11px] font-semibold tracking-[0.06em] text-mist-500 uppercase">{t('gallery.format')}</span>
        {(['', ...GROUPS] as (Group | '')[]).map((value) => (
          <button key={value || 'all'} type="button" role="radio" aria-checked={group === value} onClick={() => setGroup(value)} className={chip(group === value)} data-testid={`gallery-group-${value || 'all'}`}>
            {value ? groupName(value) : t('gallery.all')}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={t('gallery.occasion')}>
        <span className="mr-1 text-[11px] font-semibold tracking-[0.06em] text-mist-500 uppercase">{t('gallery.occasion')}</span>
        {OCCASIONS.map((value) => (
          <button key={value} type="button" aria-pressed={occasion === value} onClick={() => setOccasion((now) => (now === value ? '' : value))} className={chip(occasion === value)} data-testid={`gallery-occasion-${value}`}>
            {t(`gallery.occasions.${value}`)}
          </button>
        ))}
      </div>
      {selection && (
        <div className="mt-4 rounded-[12px] border border-accent-500/40 bg-accent-wash px-4 py-3" data-testid="gallery-selection">
          <p className="m-0 text-sm font-semibold text-mist-100">{t('gallery.selection.line', selection)}</p>
          <p className="m-0 mt-0.5 text-xs text-mist-400">{t('gallery.selection.hint')}</p>
        </div>
      )}
      {none ? (
        <div className="mt-12 flex flex-col items-center gap-2 text-center" data-testid="gallery-none">
          <h2 className="m-0 text-lg font-semibold text-mist-100">{starred && !query.trim() && !group && !occasion ? t('favorites.noneTitle') : t('gallery.none')}</h2>
          <p className="m-0 text-sm text-mist-400">{starred && !query.trim() && !group && !occasion ? t('favorites.noneTemplates') : t('gallery.noneHint')}</p>
          {(query.trim() || group || occasion || moving || starred) && (
            <button
              type="button"
              className="nn-btn nn-btn-ghost mt-2"
              onClick={() => {
                setQuery('')
                setGroup('')
                setOccasion('')
                setMoving(false)
                setStarred(false)
              }}
              data-testid="gallery-reset"
            >
              {t('gallery.reset')}
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4" data-testid="gallery-list" aria-busy={loading || undefined}>
          {items.map((template) => (
            <Tile key={template.id} template={template} onOpen={() => setOpen(template.id)} onPick={template.picked !== undefined ? (picked) => pick(template, picked) : undefined} onFavorite={(on) => favorite(template, on)} />
          ))}
          {(firstLoad || (loading && total !== null && items.length < total)) && <Skeletons count={firstLoad ? 8 : 4} />}
        </div>
      )}
      {failedAt !== null && <ListProblem kind="templates" busy={loading} onRetry={() => void load(failedAt).catch(() => undefined)} />}
      <div ref={sentinel} className="h-4" />
      {open && (
        <TemplateView
          id={open}
          onClose={() => setOpen(null)}
          onChanged={() => setVersion((now) => now + 1)}
          onFavorite={(id, on) => {
            const template = items.find((item) => item.id === id)
            if (template) favorite(template, on)
          }}
        />
      )}
    </div>
  )
}
