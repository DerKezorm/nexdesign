/**
 * The side part "Vorlagen" of the workbench: the templates of the gallery with
 * search and occasion, those in the design's format first. A tap brings the template into the open design: on an empty
 * page it takes the page's place, otherwise it comes as new pages after it (`ops.insertPages`). A template with more
 * pages opens its pages, each one alone or all at once. Another format is fitted to the page by the server, photos
 * are copied into the account with their origin (`POST /api/templates/{id}/pages`).
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'

import { problemText } from '../../lib/errors'
import { SearchField } from '../../vendor/nexui'
import { pagePx, type DesignFormat, type Page } from '../model'
import { PagePreview } from '../Preview'
import { useTilePlay } from '../tilePlay'
import { showToast } from '../toastStore'
import { imagesChanged } from '../workbench/uploads'
import { PlayMark } from './PlayMark'
import { OCCASIONS, sameFormat, templatesApi, type Occasion, type TemplateFull, type TemplateSummary } from './api'

type Props = {
  design: string
  format: DesignFormat
  /** Called with the pages as they came, in the workbench of the moment they arrived. */
  onPages: (pages: Page[]) => void
  readOnly?: boolean
}

export function TemplatesSide({ design, format, onPages, readOnly }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [occasion, setOccasion] = useState<Occasion | ''>('')
  const [moving, setMoving] = useState(false)
  const [items, setItems] = useState<TemplateSummary[] | null>(null)
  const [open, setOpen] = useState<TemplateFull | null>(null)
  const [busy, setBusy] = useState(false)
  const place = useRef(onPages)
  place.current = onPages

  useEffect(() => {
    let live = true
    const timer = window.setTimeout(
      () => {
        templatesApi.gallery({ q: query.trim() || undefined, occasion: occasion || undefined, animated: moving ? 'true' : undefined, limit: 200 }).then(
          (found) => live && setItems(found.items),
          (error) => live && (setItems([]), showToast(problemText(error))),
        )
      },
      query ? 250 : 0,
    )
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query, occasion, moving])

  const apply = async (template: string, pages?: number[]) => {
    if (busy || readOnly) return
    setBusy(true)
    try {
      const got = await templatesApi.pages(template, design, pages)
      imagesChanged()
      place.current(got.pages)
    } catch (error) {
      showToast(problemText(error))
    } finally {
      setBusy(false)
    }
  }

  const pick = (template: TemplateSummary) => {
    if (template.pages <= 1) return void apply(template.id)
    templatesApi.view(template.id).then(setOpen, (error) => showToast(problemText(error)))
  }

  const chip = (chosen: boolean) =>
    'h-7 rounded-full border px-2.5 text-[12px] ' + (chosen ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')
  const same = (items ?? []).filter((item) => sameFormat(item, format))
  const other = (items ?? []).filter((item) => !sameFormat(item, format))

  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3 overflow-hidden border-r border-ink-700 bg-ink-900 p-4" data-testid="side-templates" aria-busy={busy}>
      {open ? (
        <TemplatePages template={open} busy={busy || !!readOnly} onBack={() => setOpen(null)} onApply={(pages) => apply(open.id, pages)} />
      ) : (
        <>
          <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.templates')}</h2>
          <SearchField value={query} onValue={setQuery} label={t('gallery.search')} size="sm" testId="templates-search" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('gallery.occasion')}>
            <button type="button" aria-pressed={moving} onClick={() => setMoving((now) => !now)} className={chip(moving) + ' flex items-center gap-1'} data-testid="templates-moving">
              <Play className="h-2.5 w-2.5" strokeWidth={2} fill={moving ? 'currentColor' : 'none'} aria-hidden />
              {t('movingTemplates.filter')}
            </button>
            {OCCASIONS.map((value) => (
              <button key={value} type="button" aria-pressed={occasion === value} onClick={() => setOccasion((now) => (now === value ? '' : value))} className={chip(occasion === value)} data-testid={`templates-occasion-${value}`}>
                {t(`gallery.occasions.${value}`)}
              </button>
            ))}
          </div>
          <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-2" data-testid="templates-list">
            {items !== null && !items.length && (
              <div className="flex flex-col items-start gap-2" data-testid="templates-none">
                <p className="m-0 text-[13px] text-mist-400">
                  {t('templatesSide.none')} {(query.trim() || occasion || moving) && t('gallery.noneHint')}
                </p>
                {(query.trim() || occasion || moving) && (
                  <button
                    type="button"
                    className="nn-btn nn-btn-ghost h-8 px-3 text-[12.5px]"
                    onClick={() => {
                      setQuery('')
                      setOccasion('')
                      setMoving(false)
                    }}
                    data-testid="templates-reset"
                  >
                    {t('gallery.reset')}
                  </button>
                )}
              </div>
            )}
            {same.length > 0 && <Section title={t('templatesSide.thisFormat')} items={same} busy={busy || !!readOnly} onPick={pick} testId="templates-same" />}
            {other.length > 0 && <Section title={t('templatesSide.otherFormats')} items={other} busy={busy || !!readOnly} onPick={pick} testId="templates-other" />}
          </div>
        </>
      )}
    </aside>
  )
}

function Section({ title, items, busy, onPick, testId }: { title: string; items: TemplateSummary[]; busy: boolean; onPick: (template: TemplateSummary) => void; testId: string }) {
  return (
    <section className="flex flex-col gap-2" data-testid={testId}>
      <h3 className="m-0 text-[11px] font-semibold tracking-[0.06em] text-mist-500 uppercase">{title}</h3>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <SideTile key={item.id} item={item} busy={busy} onPick={onPick} />
        ))}
      </div>
    </section>
  )
}

function SideTile({ item, busy, onPick }: { item: TemplateSummary; busy: boolean; onPick: (template: TemplateSummary) => void }) {
  const { t } = useTranslation()
  const moving = item.animated === true
  const tile = useTilePlay(moving)
  return (
    <button
      ref={tile.ref}
      type="button"
      disabled={busy}
      onClick={() => onPick(item)}
      className="group flex min-w-0 flex-col gap-1 rounded-lg p-1 text-left hover:bg-ink-800 disabled:opacity-60"
      title={item.name}
      aria-label={item.name}
      data-testid="templates-tile"
      data-playing={tile.playing || undefined}
      {...tile.handlers}
    >
      <span className="relative flex h-[104px] items-center justify-center rounded-md bg-ink-800 group-hover:bg-ink-700">
        {item.preview && <PagePreview {...item.preview} play={tile.playing} className="h-full w-full p-1.5 drop-shadow" />}
        {moving && <PlayMark className="absolute bottom-1 left-1" />}
        {item.pages > 1 && (
          <span className="absolute right-1 bottom-1 rounded-full bg-ink-950/80 px-1.5 py-px text-[10.5px] font-semibold text-mist-100" data-testid="templates-pages">
            {t('templatesSide.pages', { count: item.pages })}
          </span>
        )}
      </span>
      <span className="block truncate px-0.5 text-[12px] text-mist-300">{item.name}</span>
    </button>
  )
}

/** The pages of a template with more than one: each one alone, or all at once. */
function TemplatePages({ template, busy, onBack, onApply }: { template: TemplateFull; busy: boolean; onBack: () => void; onApply: (pages?: number[]) => void }) {
  const { t } = useTranslation()
  const size = pagePx(template.document.format)
  const count = template.document.pages.length
  return (
    <>
      <button type="button" onClick={onBack} className="-ml-1 flex h-8 items-center gap-1 self-start rounded-md px-1.5 text-[13px] text-mist-300 hover:bg-ink-800" data-testid="templates-back">
        <span aria-hidden="true">←</span>
        {t('templatesSide.back')}
      </button>
      <h2 className="m-0 truncate text-[15px] font-bold text-mist-100" title={template.name}>
        {template.name}
      </h2>
      <button type="button" disabled={busy} onClick={() => onApply()} className="nn-btn nn-btn-accent h-9 justify-center text-[13px]" data-testid="templates-all">
        {t('templatesSide.all', { count })}
      </button>
      <div className="-mx-1 grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto px-1 pb-2" data-testid="templates-page-list">
        {template.document.pages.map((page, index) => (
          <button
            key={page.id}
            type="button"
            disabled={busy}
            onClick={() => onApply([index])}
            className="flex min-w-0 flex-col gap-1 rounded-lg p-1 text-left hover:bg-ink-800 disabled:opacity-60"
            aria-label={t('templatesSide.page', { number: index + 1 })}
            data-testid="templates-page"
          >
            <span className="flex h-[104px] items-center justify-center rounded-md bg-ink-800">
              <PagePreview width={size.width} height={size.height} background={page.background} fill={page.fill} elements={page.elements} className="h-full w-full p-1.5 drop-shadow" />
            </span>
            <span className="block truncate px-0.5 text-[12px] text-mist-400">{page.name ? `${index + 1} · ${page.name}` : String(index + 1)}</span>
          </button>
        ))}
      </div>
    </>
  )
}
