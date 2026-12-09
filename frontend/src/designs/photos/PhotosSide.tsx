/**
 * The side part "Fotos" of the workbench: the chips "Stockfotos" and "Aus Immich". "Aus Immich" shows only while the
 * account's Immich is connected and opens the module's dialog, no side part of its own. "Stockfotos" searches
 * Openverse and the services the operator switched on, hits mixed in a grid with their source. "In Meine Bilder" on a
 * hit keeps it without placing it, and a photo the account already has comes from there (the services limit
 * requests).
 */
import { BookmarkPlus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { IMMICH_TEXTS, ImmichPicker, problemText, useImmichTexts, type ImmichAsset, type ImmichForm } from '../../vendor/neximmich'
import { SearchField } from '../../vendor/nexui'
import { stockApi, type ImageInfo, type StockHit, type StockService } from '../api'
import { showToast } from '../toastStore'
import { imagesChanged } from '../workbench/uploads'
import { immichRequest, useImmich } from './immich'
import { hitLine, SERVICE_NAMES } from './origin'
import { STOCK_DRAG, takeStock } from './stock'
import { dragImage, PICTURE_PREFIX } from '../workbench/dragged'

function codeOf(failure: unknown): string {
  const detail = (failure as { detail?: { code?: string } } | null)?.detail
  return typeof detail?.code === 'string' ? detail.code : ''
}

/** "Openverse und Pexels" in the page's language. */
function listOf(names: string[], language: string): string {
  try {
    return new Intl.ListFormat(language, { style: 'long', type: 'conjunction' }).format(names)
  } catch {
    return names.join(', ')
  }
}

type Props = {
  design: string
  onPlace: (info: ImageInfo) => void
}

export function PhotosSide({ design, onPlace }: Props) {
  const { t, i18n } = useTranslation()
  const immich = useImmich()
  const immichTexts = useImmichTexts(i18n.language)
  const [picking, setPicking] = useState(false)
  const connected = immich?.state === 'connected'
  // The workbench of now, not of the moment "Übernehmen" was pressed: each photo lands on the page as it is then.
  const place = useRef(onPlace)
  place.current = onPlace

  /** The chosen photos one after the other, in the order they were tapped; what did not come is said
   * once, what came stays. */
  const fromImmich = async (assets: ImmichAsset[], form: ImmichForm) => {
    const refused: { name: string; reason: string }[] = []
    for (const asset of assets) {
      try {
        const info = await immichRequest<ImageInfo>(`/api/immich/assets/${encodeURIComponent(asset.id)}/take`, { method: 'POST', body: { form, target: { design } } })
        place.current(info)
      } catch (failure) {
        const code = codeOf(failure)
        const reason = code && code in IMMICH_TEXTS.de.errors ? problemText(immichTexts.texts, failure, immichTexts.code) : t(`errors.${code}`, { defaultValue: problemText(immichTexts.texts, failure, immichTexts.code) })
        refused.push({ name: asset.name || 'Immich', reason })
      }
    }
    imagesChanged()
    if (refused.length) {
      const [first] = refused
      showToast(refused.length === 1 ? t('photos.refused', first) : t('photos.refusedMore', { count: refused.length, ...first }))
    }
  }

  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3 overflow-hidden border-r border-ink-700 bg-ink-900 p-4" data-testid="side-photos">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('photos.title')}</h2>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed="true" className="nn-chosen h-8 rounded-full px-3 text-[12.5px] font-semibold" data-testid="photos-chip-stock">
          {t('photos.stock')}
        </button>
        {connected && (
          <button type="button" aria-pressed={picking} className="h-8 rounded-full border border-ink-700 px-3 text-[12.5px] text-mist-200 hover:bg-ink-800" onClick={() => setPicking(true)} data-testid="photos-chip-immich">
            {t('photos.immich')}
          </button>
        )}
      </div>
      <StockPart design={design} onPlace={onPlace} />
      {picking && connected && immich && (
        <ImmichPicker
          request={immichRequest}
          info={immich.picker}
          app="nexdesign"
          language={i18n.language}
          copies={t('photos.copies')}
          onPick={fromImmich}
          onClose={() => setPicking(false)}
        />
      )}
    </aside>
  )
}

type Search = { query: string; items: StockHit[]; page: number; more: boolean; failed: StockService[]; busy: boolean; problem: string }
const NO_SEARCH: Search = { query: '', items: [], page: 0, more: false, failed: [], busy: false, problem: '' }

function StockPart({ design, onPlace }: Props) {
  const { t, i18n } = useTranslation()
  const place = useRef(onPlace)
  place.current = onPlace
  const [sources, setSources] = useState<StockService[] | null>(null)
  const [online, setOnline] = useState(true)
  const [chosen, setChosen] = useState<StockService[]>([])
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState<Search>(NO_SEARCH)
  const [notTaken, setNotTaken] = useState(false)
  const asked = useRef(0)
  // A word sent before the sources are known waits for them.
  const early = useRef('')
  const runRef = useRef<(query: string, wanted: StockService[], page: number) => void>(() => {})

  useEffect(() => {
    stockApi.sources().then(
      (found) => {
        setSources(found.sources)
        setChosen(found.sources)
        setOnline(found.online)
        // Without a word the part shows photos to browse at once.
        runRef.current(early.current, found.sources, 1)
        early.current = ''
      },
      () => setSources([]),
    )
  }, [])

  const run = useCallback(
    (query: string, wanted: StockService[], page: number) => {
      const word = query.trim()
      if (!wanted.length) return
      const mine = ++asked.current
      setSearch((old) => (page === 1 ? { ...NO_SEARCH, query: word, busy: true } : { ...old, busy: true }))
      stockApi.search(word, wanted, page).then(
        (found) => {
          if (mine !== asked.current) return
          setOnline(true)
          setSearch((old) => ({
            query: word,
            items: page === 1 ? found.items : [...old.items, ...found.items.filter((one) => !old.items.some((have) => have.source === one.source && have.id === one.id))],
            page,
            more: found.more,
            failed: found.failed,
            busy: false,
            problem: '',
          }))
          // A service that does not answer stands off; one whose key was taken away goes.
          if (found.failed.length) setChosen((old) => old.filter((name) => !found.failed.includes(name)))
          setSources((old) => (old && found.sources.length !== old.length ? found.sources : old))
        },
        (failure) => {
          if (mine !== asked.current) return
          const code = codeOf(failure)
          if (code === 'stock_offline') setOnline(false)
          setSearch((old) => ({ ...old, busy: false, problem: code || 'failed' }))
        },
      )
    },
    [],
  )

  runRef.current = run

  const toggle = (name: StockService) => {
    const next = chosen.includes(name) ? chosen.filter((one) => one !== name) : sources!.filter((one) => one === name || chosen.includes(one))
    setChosen(next)
    run(search.query, next, 1)
  }

  const take = (hit: StockHit) => {
    setNotTaken(false)
    const { first, done } = takeStock(hit, design)
    if (!first) return
    done.then(
      (info) => {
        place.current(info)
        imagesChanged()
      },
      () => setNotTaken(true),
    )
  }

  const keep = (hit: StockHit) => {
    setNotTaken(false)
    const { first, done } = takeStock(hit, design)
    if (!first) return
    done.then(
      (info) => {
        imagesChanged()
        showToast(t(info.kept ? 'photos.alreadyKept' : 'photos.kept'))
      },
      () => setNotTaken(true),
    )
  }

  if (!online) {
    return (
      <p className="m-0 text-[13px] leading-[1.45] text-mist-300" data-testid="stock-offline">
        {t('photos.offline')}
      </p>
    )
  }
  const failedNames = search.failed.map((name) => SERVICE_NAMES[name])
  const others = (sources ?? []).filter((name) => !search.failed.includes(name) && chosen.includes(name)).map((name) => SERVICE_NAMES[name])
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <form
        className="shrink-0"
        onSubmit={(event) => {
          event.preventDefault()
          if (sources === null) early.current = typed
          else run(typed, chosen, 1)
        }}
      >
        <SearchField
          size="sm"
          label={t('photos.search')}
          value={typed}
          onValue={setTyped}
          onKeyDown={(event) => event.stopPropagation()}
          testId="stock-search"
        />
      </form>
      {sources && sources.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5" role="group" aria-label={t('photos.sources')}>
          {sources.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={chosen.includes(name)}
              onClick={() => toggle(name)}
              className={'h-7 rounded-full px-2.5 text-[12px] ' + (chosen.includes(name) ? 'nn-chosen font-semibold' : 'border border-ink-700 text-mist-300 hover:bg-ink-800')}
              data-testid={`stock-source-${name}`}
            >
              {SERVICE_NAMES[name]}
            </button>
          ))}
        </div>
      )}
      {failedNames.length > 0 && (
        <p className="m-0 shrink-0 rounded-[9px] border border-warn-500/40 bg-warn-500/10 px-2.5 py-2 text-[12.5px] leading-[1.4] text-warn-500" role="status" data-testid="stock-failed">
          {others.length ? t('photos.failed', { service: listOf(failedNames, i18n.language), others: listOf(others, i18n.language) }) : t('photos.failedAll', { service: listOf(failedNames, i18n.language) })}
        </p>
      )}
      {notTaken && (
        <p className="m-0 shrink-0 text-[12.5px] leading-[1.4] text-bad-500" role="alert" data-testid="stock-not-taken">
          {t('photos.notTaken')}
        </p>
      )}
      {search.problem && search.problem !== 'stock_offline' && (
        <p className="m-0 shrink-0 text-[12.5px] leading-[1.4] text-bad-500" role="alert" data-testid="stock-problem">
          {t(`errors.${search.problem}`, { defaultValue: t('errors.stock_unreachable') })}
        </p>
      )}
      {!search.query && !search.busy && search.items.length === 0 && (
        <p className="m-0 text-[13px] text-mist-400" data-testid="stock-before">
          {t('photos.before')}
        </p>
      )}
      {search.query && !search.busy && !search.problem && search.items.length === 0 && (
        <p className="m-0 text-[13px] text-mist-400" data-testid="stock-none">
          {t('photos.none', { query: search.query })}
        </p>
      )}
      <div
        className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1"
        onScroll={(event) => {
          const box = event.currentTarget
          if (search.more && !search.busy && box.scrollTop + box.clientHeight > box.scrollHeight - 300) run(search.query, chosen, search.page + 1)
        }}
        data-testid="stock-grid"
      >
        <div className="grid grid-cols-2 gap-2">
          {search.items.map((hit) => (
            <StockTile key={`${hit.source}:${hit.id}`} hit={hit} onTake={() => take(hit)} onKeep={() => keep(hit)} />
          ))}
          {search.busy && Array.from({ length: search.items.length ? 2 : 6 }, (_, index) => <div key={`wait-${index}`} className="aspect-square animate-pulse rounded-[10px] bg-ink-800" />)}
        </div>
      </div>
    </div>
  )
}

function StockTile({ hit, onTake, onKeep }: { hit: StockHit; onTake: () => void; onKeep: () => void }) {
  const { t } = useTranslation()
  const [ready, setReady] = useState(false)
  const line = hitLine({ service: hit.source, author: hit.author, license: hit.license }, t)
  return (
    <div className="group relative flex min-w-0 flex-col gap-1" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 140px' }}>
      <button
        type="button"
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(STOCK_DRAG, JSON.stringify(hit))
          event.dataTransfer.effectAllowed = 'copy'
          dragImage({ image: PICTURE_PREFIX + hit.thumb, pixels: [hit.width, hit.height] })
        }}
        onDragEnd={() => dragImage(null)}
        onClick={onTake}
        title={hit.title || line}
        aria-label={hit.title || line}
        className={'block aspect-square w-full overflow-hidden rounded-[10px] border border-ink-700 ' + (ready ? 'bg-ink-800' : 'animate-pulse bg-ink-800')}
        data-testid="stock-hit"
      >
        {hit.thumb && <img src={hit.thumb} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" onLoad={() => setReady(true)} className={'h-full w-full object-cover ' + (ready ? '' : 'opacity-0')} />}
      </button>
      <button
        type="button"
        onClick={onKeep}
        title={t('photos.keep')}
        aria-label={t('photos.keep')}
        className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-ink-950/70 text-mist-100 opacity-0 transition-opacity hover:bg-ink-900 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        data-testid="stock-keep"
      >
        <BookmarkPlus size={15} aria-hidden="true" />
      </button>
      <span className="truncate text-[11px] text-mist-500" title={line} data-testid="stock-hit-line">
        {hit.source === 'openverse' ? (
          line
        ) : (
          // Pexels and Unsplash ask for links to themselves and the author.
          <>
            <OutLink href={hit.page_url}>{SERVICE_NAMES[hit.source]}</OutLink>
            {hit.author && ' · '}
            {hit.author && <OutLink href={hit.author_url}>{hit.author}</OutLink>}
          </>
        )}
      </span>
    </div>
  )
}

/** A link out, only for http(s); otherwise the plain words. */
export function OutLink({ href, children }: { href?: string; children: string }) {
  if (!href || !/^https?:\/\//i.test(href)) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-inherit underline decoration-mist-500/50 underline-offset-2 hover:text-mist-200">
      {children}
    </a>
  )
}
