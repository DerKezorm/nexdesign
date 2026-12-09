/**
 * "Referentenansicht": a second window for the speaker with the page as the audience sees it, what
 * comes next, the page's notes and a timer (elapsed time, pause, reset). It is part of the presentation itself (drawn
 * into the other window through a portal), so both windows always show the same place; its buttons and keys move the
 * presentation. The pictures are drawn in this window, where the design's fonts are loaded, and copied over.
 */
import { ChevronLeft, ChevronRight, Pause, Play, Pointer, RotateCcw } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { pagePx, type DesignDocument, type Element, type Page } from '../model'
import { onAssets } from '../render/assets'
import { forward, lookAt, settledClock, type Place, type Timeline } from './animation'
import { drawAnimated } from './frames'
import type { Screen } from './screen'

type Source = CanvasImageSource & { width: number; height: number }

/** One page at one click step, everything of it already there. */
function PagePicture({
  page,
  size,
  elements,
  plan,
  step,
  images,
  width,
  ratio,
  label,
  testId,
  onPoint,
}: {
  page: Page
  size: { width: number; height: number }
  elements: Element[]
  plan: Timeline
  step: number
  images: Map<string, Source> | null
  width: number
  ratio: number
  label: string
  testId: string
  onPoint?: (at: { x: number; y: number } | null) => void
}) {
  const picture = useRef<HTMLCanvasElement>(null)
  const [stamp, setStamp] = useState(0)
  useEffect(() => onAssets(() => setStamp((n) => n + 1)), [])
  const height = Math.max(1, Math.round((width * size.height) / size.width))
  useLayoutEffect(() => {
    const out = picture.current
    if (!out) return
    const w = Math.max(1, Math.round(width * ratio))
    const h = Math.max(1, Math.round(height * ratio))
    // Drawn in this window (its fonts), then copied into the other one.
    const here = document.createElement('canvas')
    here.width = w
    here.height = h
    const ctx = here.getContext('2d')
    if (!ctx) return
    ctx.scale(w / size.width, h / size.height)
    const settled = settledClock(plan, step)
    drawAnimated(ctx, page, size, { quality: images ? 'full' : 'display', editing: false, ...(images ? { images } : {}) }, (id) => lookAt(plan, id, settled.t, settled.clock, size), elements)
    out.width = w
    out.height = h
    out.getContext('2d')?.drawImage(here, 0, 0)
  }, [page, elements, plan, step, images, width, height, ratio, size, stamp])
  return (
    <canvas
      ref={picture}
      role="img"
      aria-label={label}
      className="block rounded-[6px] bg-black shadow-lg"
      style={{ width, height, cursor: onPoint ? 'crosshair' : undefined }}
      onPointerMove={
        onPoint
          ? (event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              onPoint({ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height })
            }
          : undefined
      }
      onPointerLeave={onPoint ? () => onPoint(null) : undefined}
      data-testid={testId}
    />
  )
}

function clock(ms: number): string {
  const total = Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`
}

export function PresenterView({
  screen,
  doc,
  lists,
  plans,
  place,
  images,
  laser,
  onLaser,
  onLaserToggle,
  onBack,
  onNext,
  onEnd,
  onClosed,
}: {
  screen: Screen
  doc: DesignDocument
  lists: Element[][]
  plans: Timeline[]
  place: Place
  images: Map<string, Source> | null
  laser: boolean
  onLaser: (at: { x: number; y: number } | null) => void
  onLaserToggle: () => void
  onBack: () => void
  onNext: () => void
  onEnd: () => void
  onClosed: () => void
}) {
  const { t } = useTranslation()
  const size = useMemo(() => pagePx(doc.format), [doc.format])
  const [room, setRoom] = useState({ width: screen.win.innerWidth, height: screen.win.innerHeight })
  const [timer, setTimer] = useState<{ base: number; since: number | null }>(() => ({ base: 0, since: Date.now() }))
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const win = screen.win
    const resize = () => setRoom({ width: win.innerWidth, height: win.innerHeight })
    win.addEventListener('resize', resize)
    // Closing the window ends the presenter view, not the presentation.
    const watch = window.setInterval(() => {
      if (win.closed) onClosed()
    }, 500)
    const tick = window.setInterval(() => setNow(Date.now()), 500)
    return () => {
      win.removeEventListener('resize', resize)
      window.clearInterval(watch)
      window.clearInterval(tick)
    }
  }, [screen, onClosed])

  const steps = plans.map((plan) => plan.steps)
  const next = forward(place, steps)
  const atEnd = next.page === place.page && next.step === place.step
  const page = doc.pages[place.page]
  const nextPage = doc.pages[next.page]
  const elapsed = timer.base + (timer.since !== null ? now - timer.since : 0)
  const running = timer.since !== null
  const ratio = screen.win.devicePixelRatio || 1
  const big = Math.max(240, Math.min(room.width * 0.6 - 48, ((room.height - 200) * size.width) / size.height))
  const small = Math.max(160, Math.min(room.width - big - 96, 420))
  const notes = page?.notes?.trim() ?? ''
  const button = 'nn-btn nn-btn-ghost h-9'
  const stepsHere = steps[place.page] ?? 0

  return (
    <div className="flex min-h-screen flex-col gap-4 bg-ink-950 p-5 text-mist-100" data-testid="presenter">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 mr-auto text-[17px] font-bold">{t('present.presenter.title')}</h1>
        <span className="text-[13px] text-mist-400 tabular-nums" data-testid="presenter-place">
          {t('workbench.presenting.count', { n: place.page + 1, m: doc.pages.length })}
          {stepsHere > 0 && ' · ' + t('present.presenter.step', { n: place.step, m: stepsHere })}
        </span>
        <span className="min-w-[72px] text-right text-[22px] font-bold tabular-nums" aria-live="off" data-testid="presenter-timer">
          {clock(elapsed)}
        </span>
        <button
          type="button"
          className={button}
          onClick={() => setTimer((now2) => (now2.since !== null ? { base: now2.base + Date.now() - now2.since, since: null } : { base: now2.base, since: Date.now() }))}
          data-testid="presenter-pause"
        >
          {running ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {running ? t('present.presenter.pause') : t('present.presenter.resume')}
        </button>
        <button type="button" className={button} onClick={() => setTimer((now2) => ({ base: 0, since: now2.since !== null ? Date.now() : null }))} data-testid="presenter-reset">
          <RotateCcw className="h-4 w-4" aria-hidden />
          {t('present.presenter.reset')}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-wrap items-start gap-6">
        <section className="flex flex-col gap-2">
          <h2 className="m-0 text-[12px] font-semibold tracking-wide text-mist-500 uppercase">{t('present.presenter.now')}</h2>
          {page && <PagePicture page={page} size={size} elements={lists[place.page]} plan={plans[place.page]} step={place.step} images={images} width={big} ratio={ratio} label={t('present.presenter.now')} testId="presenter-current" onPoint={laser ? onLaser : undefined} />}
          {laser && <p className="m-0 text-[12px] text-mist-500">{t('present.laser.presenter')}</p>}
        </section>
        <section className="flex min-w-[200px] flex-1 flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="m-0 text-[12px] font-semibold tracking-wide text-mist-500 uppercase">{t('present.presenter.next')}</h2>
            {atEnd || !nextPage ? (
              <div className="flex items-center justify-center rounded-[6px] border border-dashed border-ink-700 text-[13px] text-mist-500" style={{ width: small, height: Math.round((small * size.height) / size.width) }} data-testid="presenter-end">
                {t('present.presenter.last')}
              </div>
            ) : (
              <PagePicture page={nextPage} size={size} elements={lists[next.page]} plan={plans[next.page]} step={next.step} images={images} width={small} ratio={ratio} label={t('present.presenter.next')} testId="presenter-next-page" />
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <h2 className="m-0 text-[12px] font-semibold tracking-wide text-mist-500 uppercase">{t('edit.notes.title')}</h2>
            <div className="max-h-[40vh] overflow-y-auto rounded-[8px] border border-ink-700 bg-ink-900 p-3 text-[15px] leading-[1.55] whitespace-pre-wrap" data-testid="presenter-notes">
              {notes || <span className="text-mist-500">{t('present.presenter.noNotes')}</span>}
            </div>
          </div>
        </section>
      </div>
      <footer className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} disabled={place.page === 0 && place.step === 0} onClick={onBack} data-testid="presenter-back">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t('workbench.presenting.back')}
        </button>
        <button type="button" className="nn-btn nn-btn-accent h-9" disabled={atEnd} onClick={onNext} data-testid="presenter-forward">
          {t('workbench.presenting.next')}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className={button + (laser ? ' nn-chosen' : '')} aria-pressed={laser} onClick={onLaserToggle} data-testid="presenter-laser">
          <Pointer className="h-4 w-4" aria-hidden />
          {t('present.laser.button')}
        </button>
        <span className="mr-auto text-[12px] text-mist-500">{t('present.presenter.keys')}</span>
        <button type="button" className="nn-btn h-9 border border-bad-500 text-bad-500" onClick={onEnd} data-testid="presenter-stop">
          {t('workbench.presenting.stop')}
        </button>
      </footer>
    </div>
  )
}
