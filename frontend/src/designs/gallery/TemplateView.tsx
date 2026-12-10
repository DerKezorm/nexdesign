/**
 * "Vorlage ansehen und verwenden": a large
 * preview of every page, name, "{Format} · {n} Seiten · {Anlass}", description, words, who offered it and when (or
 * "mitgeliefert mit nexdesign"), "Zurückziehen" for who offered it and the operator, "Schließen", "Als Datei sichern"
 * and "Verwenden", which makes a copy in "Meine Designs" and opens it.
 *
 * "Als Vorlage anbieten" is here as well.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Dialog } from '../../components/Dialog'
import { Problem } from '../../components/Field'
import { problemText } from '../../lib/errors'
import { requestId, type DesignSummary } from '../api'
import { save } from '../download/choice'
import { designFormatName } from '../formats'
import { pagePx } from '../model'
import { FavoriteStar } from '../FavoriteStar'
import { PagePreview } from '../Preview'
import { designsChanged } from '../store'
import { showToast } from '../toastStore'
import { filesApi, OCCASIONS, splitTags, templatesApi, type Occasion, type OfferFacts, type TemplateFull } from './api'
import { fileRefusal } from './fileRefusals'

/** "28. Nov." (and the year when it is another one): the calendar day in the person's time zone. */
function offeredDay(value: string, lang: string): string {
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return ''
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (at.getFullYear() !== new Date().getFullYear()) options.year = 'numeric'
  return at.toLocaleDateString(lang, options)
}

export function TemplateView({ id, onClose, onChanged, onFavorite }: {
  id: string
  onClose: () => void
  onChanged: () => void
  /** The star changed here; the gallery's tile follows. */
  onFavorite?: (id: string, on: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [template, setTemplate] = useState<TemplateFull | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [request] = useState(requestId)

  useEffect(() => {
    let alive = true
    templatesApi.view(id).then(
      (found) => alive && setTemplate(found),
      (error) => alive && setProblem(problemText(error)),
    )
    return () => {
      alive = false
    }
  }, [id])

  const use = async () => {
    if (!template || busy) return
    setBusy(true)
    setProblem('')
    try {
      const made = await templatesApi.use(template.id, request)
      designsChanged()
      onClose()
      navigate(`/design/${made.id}`)
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }

  const asFile = async () => {
    if (!template) return
    setProblem('')
    try {
      const { blob, name } = await filesApi.fetch(`/api/templates/${template.id}/file`)
      save(blob, name)
    } catch (error) {
      setProblem(fileRefusal(error, 'saveTemplate') ?? problemText(error))
    }
  }

  const withdraw = async () => {
    if (!template) return
    try {
      await templatesApi.withdraw(template.id)
      onChanged()
      onClose()
      showToast(t('gallery.withdrawn'), () => {
        void templatesApi.restore(template.id).then(onChanged, (error) => showToast(problemText(error)))
      })
    } catch (error) {
      setProblem(problemText(error))
    }
  }

  const line = template
    ? template.pages > 1
      ? t('gallery.viewLinePages', { format: designFormatName(template), n: template.pages, occasion: t(`gallery.occasions.${template.occasion}`) })
      : t('gallery.viewLine', { format: designFormatName(template), occasion: t(`gallery.occasions.${template.occasion}`) })
    : ''
  const size = template ? pagePx(template.document.format) : null

  return (
    <Dialog title={template?.name ?? t('gallery.title')} onClose={onClose} broad testId="template-view">
      {template && size ? (
        <div className="space-y-4">
          <div className="flex max-h-[46vh] gap-3 overflow-x-auto rounded-[12px] bg-ink-800 p-3" data-testid="template-pages">
            {template.document.pages.map((page) => (
              <PagePreview
                key={page.id}
                width={size.width}
                height={size.height}
                background={page.background}
                fill={page.fill}
                elements={page.elements}
                className={'h-[40vh] shrink-0 drop-shadow ' + (template.document.pages.length > 1 ? 'w-[min(46%,420px)]' : 'w-full')}
              />
            ))}
          </div>
          <div className="min-w-0">
            <p className="m-0 truncate text-sm text-mist-300" data-testid="template-view-line">{line}</p>
            {template.description && <p className="m-0 mt-2 text-sm whitespace-pre-line text-mist-100" data-testid="template-view-description">{template.description}</p>}
            {template.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" data-testid="template-view-tags">
                {template.tags.map((tag) => (
                  <span key={tag} className="max-w-full truncate rounded-full border border-ink-700 px-2 py-0.5 text-xs text-mist-300">
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <p className="m-0 mt-2 text-xs text-mist-500" data-testid="template-view-by">
              {template.builtin
                ? t('gallery.shipped')
                : t('gallery.offeredBy', { name: template.owner_name ?? '', date: template.created_at ? offeredDay(template.created_at, i18n.language) : '' })}
            </p>
            <p className="m-0 mt-3 text-[12.5px] text-mist-400">{t('gallery.useHint')}</p>
          </div>
          <Problem text={problem} />
          <div className="flex flex-wrap items-center gap-2">
            {template.may_withdraw && (
              <button type="button" className="nn-btn nn-btn-ghost text-bad-500" onClick={() => void withdraw()} data-testid="template-withdraw">
                {t('gallery.withdraw')}
              </button>
            )}
            {template.favorite !== undefined && (
              <FavoriteStar
                kind="template"
                id={template.id}
                name={template.name}
                on={template.favorite}
                size="md"
                onChange={(on) => {
                  setTemplate((now) => (now ? { ...now, favorite: on } : now))
                  onFavorite?.(template.id, on)
                }}
              />
            )}
            <span className="flex-1" />
            <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
              {t('gallery.close')}
            </button>
            <button type="button" className="nn-btn nn-btn-ghost" onClick={() => void asFile()} data-testid="template-as-file">
              {t('gallery.asFile')}
            </button>
            <button type="button" className="nn-btn nn-btn-accent" disabled={busy} onClick={() => void use()} data-testid="template-use">
              {t('gallery.use')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <Problem text={problem} />
          {!problem && <div className="h-[40vh] animate-pulse rounded-[12px] bg-ink-800" />}
        </>
      )}
    </Dialog>
  )
}

export function OfferDialog({ design, onClose }: { design: DesignSummary; onClose: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(design.name)
  const [occasion, setOccasion] = useState<Occasion | ''>('')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [facts, setFacts] = useState<OfferFacts | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [request] = useState(requestId)

  useEffect(() => {
    let alive = true
    templatesApi.offerFacts(design.id).then(
      (found) => alive && setFacts(found),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [design.id])

  const ready = Boolean(name.trim() && occasion)
  const go = async () => {
    if (!ready || busy || !occasion) return
    setBusy(true)
    setProblem('')
    try {
      const made = await templatesApi.offer({ design_id: design.id, name: name.trim(), occasion, tags: splitTags(tags), description: description.trim(), request_id: request })
      onClose()
      showToast(t('gallery.offer.done', { name: made.name }))
    } catch (error) {
      setProblem(problemText(error))
      setBusy(false)
    }
  }

  const label = 'block text-xs font-semibold text-mist-500'
  return (
    <Dialog title={t('gallery.offer.title')} onClose={onClose} medium testId="offer-dialog">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void go()
        }}
      >
        <label className={label}>
          {t('gallery.offer.name')}
          <input className="nn-field mt-1" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} data-testid="offer-name" />
        </label>
        <fieldset className="border-0 p-0">
          <legend className={label}>{t('gallery.offer.occasion')}</legend>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label={t('gallery.offer.occasion')}>
            {OCCASIONS.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={occasion === value}
                onClick={() => setOccasion(value)}
                className={'h-8 rounded-full border px-3 text-sm ' + (occasion === value ? 'border-accent-500 nn-chosen' : 'border-ink-700 text-mist-300 hover:bg-ink-800')}
                data-testid={`offer-occasion-${value}`}
              >
                {t(`gallery.occasions.${value}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <label className={label}>
          {t('gallery.offer.tags')} <span className="font-normal">({t('gallery.offer.tagsHint')})</span>
          <input className="nn-field mt-1" value={tags} onChange={(event) => setTags(event.target.value)} data-testid="offer-tags" />
        </label>
        <label className={label}>
          {t('gallery.offer.description')}
          <textarea className="nn-field mt-1 min-h-[72px] py-2" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} data-testid="offer-description" />
        </label>
        <div className="space-y-1 text-[12.5px] text-mist-400" data-testid="offer-notes">
          <p className="m-0">{t('gallery.offer.visible')}</p>
          {facts && facts.own_photos > 0 && <p className="m-0" data-testid="offer-own-photos">{t('gallery.offer.ownPhotos', { count: facts.own_photos })}</p>}
          {(facts?.source ?? design.source) === 'canva' && <p className="m-0" data-testid="offer-canva">{t('gallery.offer.canva')}</p>}
        </div>
        <Problem text={problem} />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="nn-btn nn-btn-ghost" onClick={onClose}>
            {t('gallery.offer.cancel')}
          </button>
          <button type="submit" className="nn-btn nn-btn-accent" disabled={!ready || busy} data-testid="offer-go">
            {t('gallery.offer.go')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
