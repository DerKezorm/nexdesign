/**
 * "Herunterladen": four formats, "Größe" and "Durchsichtiger Hintergrund" for pictures,
 * "Beschnittzugabe 3 mm" and "Schnittmarken" for print, "Seiten" when there is more than one, the warning about photos
 * with too few dots for print, and the size at the foot. The first time a design's format decides (print formats: the
 * PDF, screen formats: PNG), after that the dialog remembers the last choice per design. MP4 and GIF bring their
 * choices from ``MotionOptions`` and are made by ``motion.ts``.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { Dialog } from '../../components/Dialog'
import { designsApi } from '../api'
import { designFormatName, sizeText } from '../formats'
import { isHiddenPage, withoutHidden } from '../hidden'
import { pagePx, type DesignDocument } from '../model'
import { deliver, remember, startChoice } from './choice'
import { BLEED_MM, canWriteWebp, isCancelled, isPicture, lowPhotos, makeFile, type Choice, type Kind } from './files'
import { makeGif, makeVideo, Stopped } from './motion'
import { gifScaleOf, isMotion, MOTION_KINDS, motionLength, qualityOf, useMotionCheck } from './motionChoice'
import { MotionOptions, MotionProgress } from './MotionOptions'
import { missingOf, pictureFits, pixelWidth, type Missing } from './render'

const KINDS: Kind[] = ['png', 'jpg', 'webp', 'pdf', 'pptx', ...MOTION_KINDS]
type Pages = 'all' | 'only' | 'pick'

const chip = (on: boolean) =>
  'h-8 rounded-full border px-3 text-[13px] whitespace-nowrap ' + (on ? 'border-accent-500 bg-accent-500/14 font-semibold text-accent-400' : 'border-ink-700 text-mist-200 hover:bg-ink-800')

export function DownloadDialog({ design, doc: given, page = 0, share = false, onClose }: {
  design: { id: string; name: string; format_key: string; width: number; height: number; unit: DesignDocument['format']['unit'] }
  /** The state the workbench shows; from the tiles the saved state is read. */
  doc?: DesignDocument
  page?: number
  /** On a phone: hand the file to the system's share menu where the browser can. */
  share?: boolean
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [doc, setDoc] = useState<DesignDocument | null>(given ?? null)
  const [choice, setChoice] = useState<Choice>(() => startChoice(design.id, design.unit))
  const [pages, setPages] = useState<Pages>('all')
  const [picked, setPicked] = useState<number[]>([page])
  // "Ausgeblendete Seiten mitnehmen": hidden pages go with "Alle Seiten" only when this is set.
  const [withHidden, setWithHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [part, setPart] = useState<number | null>(null)
  // Images or fonts that did not come: listed before anything is made, then "Trotzdem herunterladen".
  const [missing, setMissing] = useState<Missing[] | null>(null)
  const stop = useRef(false)

  useEffect(() => {
    if (given) return
    let alive = true
    designsApi.read(design.id).then(
      (found) => alive && setDoc(found.document),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [design.id, given])

  useEffect(
    () => () => {
      stop.current = true
    },
    [],
  )

  const count = doc?.pages.length ?? 1
  const indices = useMemo(() => {
    if (!doc) return []
    if (count === 1 || pages === 'all') return withoutHidden(doc.pages, doc.pages.map((_, index) => index), withHidden)
    if (pages === 'only') return [Math.min(page, count - 1)]
    return [...picked].filter((index) => index < count).sort((a, b) => a - b)
  }, [doc, count, pages, picked, page, withHidden])

  const change = (patch: Partial<Choice>) => {
    setMissing(null)
    setChoice((old) => ({ ...old, ...patch }))
  }
  const hiddenCount = doc ? doc.pages.filter(isHiddenPage).length : 0
  const allCount = withHidden || hiddenCount >= count ? count : count - hiddenCount
  const picture = isPicture(choice.kind)
  // Safari writes no WebP: the tile stays, greyed, and says why.
  const [webp] = useState(canWriteWebp)
  const size = doc ? pagePx(doc.format) : null
  const format = designFormatName(design)
  const extra = design.unit === 'mm' ? BLEED_MM * 2 : design.unit === 'in' ? (BLEED_MM * 2) / 25.4 : (BLEED_MM * 2 * 96) / 25.4
  const foot = choice.bleed
    ? t('workbench.export.withBleed', { format, size: sizeText(Math.round((design.width + extra) * 100) / 100, Math.round((design.height + extra) * 100) / 100, design.unit, i18n.language) })
    : t('workbench.export.plain', { format, size: sizeText(design.width, design.height, design.unit, i18n.language) })
  const warnings = doc && choice.kind === 'pdf' ? lowPhotos(doc, indices) : []
  const motion = isMotion(choice.kind)
  const motionCheck = useMotionCheck(doc, indices, choice)
  const motionBlocked = motion && (motionCheck.tooLong || motionCheck.container === null || motionCheck.container === 'unknown')
  // Pictures larger than a browser can draw (big posters in 2×): the size is closed and says what goes instead.
  const fits = (scale: 1 | 2) => !doc || !size || pictureFits(doc.format, size, scale)
  const tooBig = picture && !fits(choice.scale)
  const twoFits = fits(2)
  const oneFits = fits(1)
  useEffect(() => {
    // A remembered 2× that cannot be drawn here becomes 1×.
    if (picture && choice.scale === 2 && !twoFits && oneFits) setChoice((old) => ({ ...old, scale: 1 }))
  }, [picture, choice.scale, twoFits, oneFits])
  useEffect(() => setMissing(null), [indices])

  const go = async (anyway = false) => {
    if (!doc || busy || !indices.length || tooBig) return
    setBusy(true)
    setFailed(false)
    stop.current = false
    remember(design.id, choice)
    try {
      if (!anyway && size) {
        const lacking = await missingOf(
          indices.map((index) => doc.pages[index]),
          indices.map((index) => index + 1),
          size,
        )
        if (stop.current) return
        if (lacking.length) {
          setMissing(lacking)
          return
        }
      }
      setMissing(null)
      const stopped = () => stop.current
      if (motion) setPart(0)
      const made =
        choice.kind === 'mp4'
          ? await makeVideo(doc, design.name, indices, qualityOf(choice), setPart, stopped)
          : choice.kind === 'gif'
            ? await makeGif(doc, design.name, indices, gifScaleOf(choice), choice.gifTransparent === true, setPart, stopped)
            : await makeFile(doc, design.name, indices, choice, stopped, t('workbench.export.pageWord'))
      if (stop.current) return
      await deliver(made.blob, made.name, share)
      onClose()
    } catch (error) {
      if (!isCancelled(error) && !(error instanceof Stopped)) setFailed(true)
    } finally {
      setBusy(false)
      setPart(null)
    }
  }

  const cancel = () => {
    stop.current = true
    onClose()
  }

  return (
    <Dialog title={t('workbench.export.title')} onClose={cancel} medium testId="download-dialog">
      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((kind) => {
            const missing = kind === 'webp' && !webp
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={choice.kind === kind}
                disabled={missing}
                onClick={() => change({ kind })}
                className={
                  'flex flex-col gap-[3px] rounded-[12px] px-3.5 py-3 text-left disabled:cursor-not-allowed disabled:opacity-55 ' +
                  (choice.kind === kind ? 'border-2 border-accent-500 bg-accent-500/14' : 'border border-ink-700 not-disabled:hover:bg-ink-800') +
                  (kind === 'pptx' ? ' col-span-2' : '')
                }
                data-testid={`download-${kind}`}
              >
                <span className="text-sm font-semibold text-mist-100">{t(isMotion(kind) ? `motion.download.kinds.${kind}` : `workbench.export.kinds.${kind}`)}</span>
                <span className="text-xs text-mist-400">{t(missing ? 'workbench.export.hints.webpMissing' : isMotion(kind) ? `motion.download.hints.${kind}` : `workbench.export.hints.${kind}`)}</span>
              </button>
            )
          })}
        </div>
        {picture && size && doc && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-semibold text-mist-400">{t('workbench.export.size')}</span>
            <div className="flex flex-wrap gap-2">
              {([1, 2] as const).map((scale) => (
                <button
                  key={scale}
                  type="button"
                  className={chip(choice.scale === scale) + ' disabled:cursor-not-allowed disabled:opacity-55'}
                  aria-pressed={choice.scale === scale}
                  disabled={!fits(scale)}
                  onClick={() => change({ scale })}
                  data-testid={`download-scale-${scale}`}
                >
                  {t('workbench.export.scale', { n: scale, px: pixelWidth(doc.format, size, scale) })}
                </button>
              ))}
            </div>
            {!twoFits && (
              <p className="m-0 text-xs text-mist-400" data-testid="download-too-big">
                {t(oneFits ? 'workbench.export.tooBig2' : 'workbench.export.tooBigAll')}
              </p>
            )}
          </div>
        )}
        {(choice.kind === 'png' || choice.kind === 'webp') && (
          <label className="flex items-center gap-2.5 text-[13.5px] text-mist-100">
            <Check checked={choice.transparent} onChange={(transparent) => change({ transparent })} data-testid="download-transparent" />
            {t('workbench.export.transparent')}
          </label>
        )}
        {motion && doc && <MotionOptions doc={doc} indices={indices} choice={choice} change={change} check={motionCheck} chip={chip} />}
        {count > 1 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-semibold text-mist-400">{t('workbench.export.pages')}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(pages === 'all')} aria-pressed={pages === 'all'} onClick={() => setPages('all')} data-testid="download-all">
                {t('workbench.export.all', { count: allCount })}
              </button>
              <button type="button" className={chip(pages === 'only')} aria-pressed={pages === 'only'} onClick={() => setPages('only')} data-testid="download-only">
                {t('workbench.export.only', { n: Math.min(page, count - 1) + 1 })}
              </button>
              <button type="button" className={chip(pages === 'pick')} aria-pressed={pages === 'pick'} onClick={() => setPages('pick')} data-testid="download-pick">
                {t('workbench.export.pick')}
              </button>
            </div>
            {pages === 'pick' && doc && (
              <div className="mt-1 flex max-h-40 flex-wrap gap-x-4 gap-y-2 overflow-y-auto">
                {doc.pages.map((_, index) => (
                  <label key={index} className="flex items-center gap-2 text-[13px] text-mist-100">
                    <Check
                      checked={picked.includes(index)}
                      onChange={(on) => setPicked((old) => (on ? [...old, index] : old.filter((one) => one !== index)))}
                      data-testid={`download-page-${index + 1}`}
                    />
                    {t('workbench.export.page', { n: index + 1 })}
                  </label>
                ))}
              </div>
            )}
            {picture && indices.length > 1 && <p className="m-0 text-xs text-mist-400">{t('workbench.export.zip')}</p>}
          </div>
        )}
        {hiddenCount > 0 && hiddenCount < count && pages === 'all' && (
          <label className="flex items-start gap-2.5 text-[13.5px] text-mist-100">
            <Check checked={withHidden} onChange={setWithHidden} data-testid="download-hidden" />
            <span className="flex flex-col gap-0.5">
              <span>{t('rest.hide.download')}</span>
              <span className="text-xs text-mist-400">{t('rest.hide.downloadHint', { count: hiddenCount })}</span>
            </span>
          </label>
        )}
        {choice.kind === 'pdf' && (
          <>
            <label className="flex items-start gap-2.5 text-[13.5px] text-mist-100">
              <Check checked={choice.bleed} onChange={(bleed) => change({ bleed })} data-testid="download-bleed" />
              <span className="flex flex-col gap-0.5">
                <span>{t('workbench.export.bleed')}</span>
                <span className="text-xs text-mist-400">{t('workbench.export.bleedHint')}</span>
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-[13.5px] text-mist-100">
              <Check checked={choice.marks} onChange={(marks) => change({ marks })} data-testid="download-marks" />
              {t('workbench.export.marks')}
            </label>
            {warnings.map((one, index) => (
              <div key={index} className="rounded-[12px] bg-[rgba(234,88,12,0.10)] px-3.5 py-2.5 text-[13px] leading-[1.45] text-[#b45309]" data-testid="download-warning">
                {t('workbench.export.lowDpi', { page: one.page, format, dpi: one.dpi })}
              </div>
            ))}
          </>
        )}
        {missing && (
          <div className="rounded-[12px] bg-[rgba(234,88,12,0.10)] px-3.5 py-2.5 text-[13px] leading-[1.45] text-[#b45309]" role="alert" data-testid="download-missing">
            <p className="m-0 font-semibold">{t('workbench.export.missingTitle')}</p>
            <ul className="m-0 mt-1 max-h-32 list-disc overflow-y-auto pl-5">
              {missing.map((one) => (
                <li key={`${one.page}|${one.kind}|${one.name}`}>{t(one.kind === 'image' ? 'workbench.export.missingImage' : 'workbench.export.missingFont', { page: one.page, name: one.name })}</li>
              ))}
            </ul>
            <p className="m-0 mt-1">{t('workbench.export.missingNext')}</p>
            <button type="button" className="mt-2 h-[30px] rounded-[8px] border-[1.5px] border-current px-3 text-[12.5px] font-semibold" disabled={busy} onClick={() => void go(false)} data-testid="download-missing-retry">
              {t('workbench.retry')}
            </button>
          </div>
        )}
        {part !== null && <MotionProgress part={part} />}
        {failed && (
          <p className="m-0 text-[13px] text-bad-500" role="alert" data-testid="download-failed">
            {t('workbench.export.failed')}
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-ink-700/70 pt-3.5">
        {choice.kind === 'pdf' && (
          <span className="mr-auto text-[12.5px] text-mist-400" data-testid="download-size">
            {foot}
          </span>
        )}
        {motion && indices.length > 0 && (
          <span className="mr-auto text-[12.5px] text-mist-400" data-testid="download-length">
            {t('motion.download.length', { time: motionLength(motionCheck.total) })}
          </span>
        )}
        <button type="button" className="nn-btn nn-btn-ghost" onClick={cancel} data-testid="download-cancel">
          {t('workbench.export.cancel')}
        </button>
        <button type="button" className="nn-btn nn-btn-accent" disabled={!doc || busy || !indices.length || motionBlocked || tooBig} onClick={() => void go(!!missing)} data-testid="download-go">
          {busy ? t('workbench.export.making') : missing ? t('workbench.export.anyway') : t('workbench.export.go')}
        </button>
      </div>
    </Dialog>
  )
}
