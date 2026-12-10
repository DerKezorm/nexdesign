/**
 * Presenting: the pages one by one in full screen on black, each fitted as large as it goes
 * without being cut or stretched. Arrow keys, space, a click, a swipe or the bar's "Zurück" and
 * "Weiter" turn the pages; the first and last page stay where they are. Esc, or leaving full screen with
 * the browser, ends it. Without a keyboard the bar has "Beenden" and hides after 3 seconds without
 * a touch or a move. The pages are drawn like the export; fonts and images are fetched once at the start,
 * so turning pages needs no connection afterwards.
 *
 * Elements come in with their animation and click steps (``present/animation.ts``), pages follow with
 * their transition; B and W black or white the screen, a number and Enter jump to that page; the laser pointer shows
 * a red dot (button, or L held); elements with a link open it or jump to their page; "Referentenansicht" opens a
 * second window with the page, the next one, the notes and a timer (``present/PresenterView.tsx``), and this window
 * follows it.
 */
import { ChevronLeft, ChevronRight, Maximize, MonitorSpeaker, Pointer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { prepare, visible } from './download/render'
import { pagePx, type DesignDocument, type Element } from './model'
import { Check } from '../components/Check'
import { autoClock, backward, forward, lookAt, reducedMotion, settledClock, showOf, transitionAt, transitionMs, transitionOf, type Clock, type Direction, type Place, type TransitionKind } from './present/animation'
import { bandColor, drawAnimated, drawBand, drawGlide, drawLayer } from './present/frames'
import { PresenterView } from './present/PresenterView'
import { openPresenter, type Screen } from './present/screen'
import { onAssets } from './render/assets'
import { linkAt, linkOf, linkTarget } from './workbench/links'

type Source = CanvasImageSource & { width: number; height: number }
/** A transition under way; ``page`` is the page before ("Gleiten" draws it again element by element). */
type Going = { from: HTMLCanvasElement; page: number; kind: TransitionKind; direction: Direction | null; start: number; duration: number }
/** Where the page shown stands in its time: when its time 0 was (``performance.now``; Infinity until its pictures are
 * there), when each click step began (page ms), when it began to leave (its elements go out before the next page),
 * the transition from the page before, and the place to go to once the elements are out. */
type Timing = { pageStart: number; stepStarts: number[]; leaving: number | null; going: Going | null; pending: Place | null }

const AUTO_KEY = 'nexdesign.present.auto'

function autoStored(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) === '1'
  } catch {
    return false
  }
}

function freshSteps(count: number): number[] {
  return [0, ...Array.from({ length: count }, () => Number.POSITIVE_INFINITY)]
}

function keyboardless(): boolean {
  if (typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches
}

const FORWARD = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N']
const BACK = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P']

export function Present({ doc, start, onEnd }: { doc: DesignDocument; start: number; onEnd: (last: number) => void }) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLCanvasElement>(null)
  const [reduced] = useState(reducedMotion)
  const size = useMemo(() => pagePx(doc.format), [doc.format])
  const count = doc.pages.length
  const lists = useMemo(() => doc.pages.map((page) => visible(page, size)), [doc, size])
  // Through the show, so what glides in ("Gleiten") does not also play its own way in.
  const plans = useMemo(() => showOf(doc.pages.map((page, index) => ({ ...page, elements: lists[index] })), reduced).lines, [doc, lists, reduced])
  const steps = useMemo(() => plans.map((plan) => plan.steps), [plans])
  // "Selbst weiterschalten": every page goes on after its duration, click steps come on their own, the end starts over.
  const [auto, setAuto] = useState(autoStored)
  const autoRef = useRef(auto)
  autoRef.current = auto
  const [place, setPlace] = useState<Place>(() => ({ page: Math.min(Math.max(0, start), count - 1), step: 0 }))
  const placeRef = useRef(place)
  placeRef.current = place
  const [images, setImages] = useState<Map<string, Source> | null>(null)
  const imagesRef = useRef(images)
  imagesRef.current = images
  const [box, setBox] = useState({ width: window.innerWidth, height: window.innerHeight })
  const [touch] = useState(keyboardless)
  const [bar, setBar] = useState(true)
  const [blank, setBlank] = useState<'black' | 'white' | null>(null)
  const blankRef = useRef(blank)
  blankRef.current = blank
  const [typed, setTyped] = useState('')
  const [laserOn, setLaserOn] = useState(false)
  const [laserKey, setLaserKey] = useState(false)
  const [laserAt, setLaserAt] = useState<{ x: number; y: number } | null>(null)
  const [overLink, setOverLink] = useState(false)
  const [full, setFull] = useState(false)
  const [screen, setScreen] = useState<Screen | null>(null)
  const screenRef = useRef(screen)
  screenRef.current = screen
  const hideTimer = useRef<number | undefined>(undefined)
  const typedTimer = useRef<number | undefined>(undefined)
  const swipe = useRef<{ x: number; y: number; pointer: string } | null>(null)
  const ended = useRef(false)
  const timing = useRef<Timing>({ pageStart: Number.POSITIVE_INFINITY, stepStarts: freshSteps(plans[place.page]?.steps ?? 0), leaving: null, going: null, pending: null })
  const dirty = useRef(true)

  const end = useCallback(() => {
    if (ended.current) return
    ended.current = true
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    screenRef.current?.win.close()
    onEnd(placeRef.current.page)
  }, [onEnd])

  /** Goes to a place: forward plays its step (a new page after its elements went out and with its transition), back
   * shows it whole, a jump plays the page from its start without a transition. */
  const moveTo = useCallback(
    (next: Place, how: 'forward' | 'back' | 'jump') => {
      const now = performance.now()
      const was = placeRef.current
      const time = timing.current
      if (next.page === was.page && next.step === was.step) return
      const line = plans[next.page]
      const pageTime = now - time.pageStart
      if (how === 'forward' && next.page === was.page) {
        time.stepStarts = time.stepStarts.map((start, index) => (index === next.step ? pageTime : start))
      } else if (how === 'forward') {
        // The elements that go out do so first; a second click does not wait for them.
        const leaving = plans[was.page]?.exits ?? 0
        if (leaving > 0 && time.leaving === null && Number.isFinite(pageTime)) {
          time.leaving = pageTime
          time.pending = next
          dirty.current = true
          return
        }
        const out = picture.current
        const transition = transitionOf(doc.pages[next.page])
        const duration = transitionMs(transition, reduced)
        let going: Going | null = null
        if (duration > 0 && out) {
          const from = document.createElement('canvas')
          from.width = out.width
          from.height = out.height
          from.getContext('2d')?.drawImage(out, 0, 0)
          going = { from, page: was.page, kind: transition.kind, direction: transition.direction, start: now, duration }
        }
        timing.current = { pageStart: now, stepStarts: freshSteps(line.steps), leaving: null, going, pending: null }
      } else if (how === 'back') {
        const settled = settledClock(line, next.step)
        timing.current = { pageStart: now - settled.t, stepStarts: settled.clock.starts, leaving: null, going: null, pending: null }
      } else timing.current = { pageStart: now, stepStarts: freshSteps(line.steps), leaving: null, going: null, pending: null }
      dirty.current = true
      placeRef.current = next
      setPlace(next)
    },
    [doc.pages, plans, reduced],
  )

  const go = useCallback(
    (by: 1 | -1) => {
      setBlank(null)
      const at = placeRef.current
      moveTo(by > 0 ? forward(at, steps) : backward(at, steps), by > 0 ? 'forward' : 'back')
    },
    [moveTo, steps],
  )
  const jump = useCallback((index: number) => moveTo({ page: Math.min(count - 1, Math.max(0, index)), step: 0 }, 'jump'), [count, moveTo])

  // The bar hides after 3 seconds without a touch or a move, where there is no keyboard.
  const wake = useCallback(() => {
    setBar(true)
    window.clearTimeout(hideTimer.current)
    if (touch) hideTimer.current = window.setTimeout(() => setBar(false), 3000)
  }, [touch])

  useEffect(() => {
    wake()
    return () => window.clearTimeout(hideTimer.current)
  }, [wake])

  // The presentation takes the focus as a dialog does, and gives it back to where it was when it ends.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    root.current?.focus({ preventScroll: true })
    return () => before?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    let alive = true
    void prepare(doc.pages).then(
      (found) => {
        if (!alive) return
        setImages(found)
        // The first page comes in once its pictures are there.
        if (!timing.current.going) timing.current.pageStart = performance.now()
        dirty.current = true
      },
      () => alive && setImages(new Map()),
    )
    return () => {
      alive = false
    }
  }, [doc])

  useEffect(() => {
    // Full screen where the browser allows it; else the presentation fills the window.
    const element = root.current
    let entered = false
    if (element?.requestFullscreen) {
      element.requestFullscreen().then(
        () => {
          entered = true
        },
        () => undefined,
      )
    }
    const change = () => {
      setFull(!!document.fullscreenElement)
      // With the presenter view open, opening it may take the full screen: the presentation goes on in the window.
      if (entered && !document.fullscreenElement && !screenRef.current) end()
    }
    const resize = () => {
      setBox({ width: window.innerWidth, height: window.innerHeight })
      dirty.current = true
    }
    document.addEventListener('fullscreenchange', change)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      window.removeEventListener('resize', resize)
    }
  }, [end])

  // ---- Keys, in this window and in the presenter view ----------------------------------------------------------------

  const typedRef = useRef(typed)
  typedRef.current = typed
  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const key = event.key
      // A focused button keeps its own Enter and space.
      if ((key === ' ' || key === 'Enter') && (event.target as HTMLElement | null)?.tagName === 'BUTTON') return
      const number = typedRef.current
      if (key === 'Escape') end()
      else if (/^[0-9]$/.test(key)) {
        // A number and Enter jump to that page.
        setTyped((now) => (now + key).slice(-3))
        window.clearTimeout(typedTimer.current)
        typedTimer.current = window.setTimeout(() => setTyped(''), 4000)
      } else if (key === 'Enter' && number) {
        setTyped('')
        setBlank(null)
        jump(Number(number) - 1)
      } else if (key === 'Backspace' && number) setTyped(number.slice(0, -1))
      else if (key === 'b' || key === 'B' || key === '.') setBlank((now) => (now === 'black' ? null : 'black'))
      else if (key === 'w' || key === 'W' || key === ',') setBlank((now) => (now === 'white' ? null : 'white'))
      else if (key === 'l' || key === 'L') setLaserKey(true)
      else if (FORWARD.includes(key)) go(1)
      else if (BACK.includes(key)) go(-1)
      else return
      if (!/^[0-9]$/.test(key) && key !== 'Backspace') setTyped('')
      event.preventDefault()
      event.stopPropagation()
    },
    [end, go, jump],
  )
  const keyUp = useCallback((event: KeyboardEvent) => {
    if (event.key === 'l' || event.key === 'L') {
      setLaserKey(false)
      setLaserAt(null)
    }
  }, [])

  useEffect(() => {
    const targets: Window[] = [window, ...(screen ? [screen.win] : [])]
    for (const target of targets) {
      target.addEventListener('keydown', keyDown, true)
      target.addEventListener('keyup', keyUp, true)
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener('keydown', keyDown, true)
        target.removeEventListener('keyup', keyUp, true)
      }
    }
  }, [keyDown, keyUp, screen])

  // ---- Drawing ---------------------------------------------------------------------------------------------------

  const fit = Math.min(box.width / size.width, box.height / size.height)
  const shownWidth = Math.max(1, Math.floor(size.width * fit))
  const shownHeight = Math.max(1, Math.floor(size.height * fit))
  const scratch = useRef<HTMLCanvasElement | null>(null)

  /** Draws the moment ``now``; answers whether something still moves. */
  const paint = useCallback(
    (now: number): boolean => {
      const out = picture.current
      const at = placeRef.current
      const shown = doc.pages[at.page]
      if (!out || !shown) return false
      const ratio = window.devicePixelRatio || 1
      const width = Math.round(shownWidth * ratio)
      const height = Math.round(shownHeight * ratio)
      if (out.width !== width || out.height !== height) {
        out.width = width
        out.height = height
      }
      const ctx = out.getContext('2d')
      if (!ctx) return false
      const found = imagesRef.current
      const options = { quality: found ? ('full' as const) : ('display' as const), editing: false, ...(found ? { images: found } : {}) }
      const plan = plans[at.page]
      const time = timing.current
      const { going } = time
      const pageTime = now - time.pageStart
      const clock: Clock = { starts: time.stepStarts, end: time.leaving !== null ? time.leaving + plan.exits : Number.POSITIVE_INFINITY, span: plan.duration }
      const drawPageTo = (target: CanvasRenderingContext2D) => {
        target.setTransform(1, 0, 0, 1, 0, 0)
        target.clearRect(0, 0, width, height)
        target.scale(width / size.width, height / size.height)
        // Moving stickers play with the page's time, unless less motion is wished.
        drawAnimated(target, shown, size, reduced ? options : { ...options, time: pageTime }, (id) => lookAt(plan, id, pageTime, clock, size), lists[at.page])
      }
      if (going && now < going.start + going.duration && going.kind === 'glide' && !reduced) {
        const was = plans[going.page]
        const before = doc.pages[going.page]
        if (was && before) {
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.fillStyle = '#000000'
          ctx.fillRect(0, 0, width, height)
          ctx.scale(width / size.width, height / size.height)
          drawGlide(
            ctx,
            { page: before, elements: lists[going.page], look: (id) => lookAt(was, id, was.duration, autoClock(was), size) },
            { page: shown, elements: lists[at.page], look: (id) => lookAt(plan, id, pageTime, clock, size) },
            (now - going.start) / going.duration,
            size,
            options,
          )
          return true
        }
      }
      if (going && now < going.start + going.duration) {
        if (!scratch.current) scratch.current = document.createElement('canvas')
        const layer = scratch.current
        if (layer.width !== width || layer.height !== height) {
          layer.width = width
          layer.height = height
        }
        const lctx = layer.getContext('2d')
        if (!lctx) return false
        drawPageTo(lctx)
        const layers = transitionAt(going.kind, (now - going.start) / going.duration, reduced, going.direction)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, width, height)
        drawLayer(ctx, going.from, width, height, layers.from)
        drawLayer(ctx, layer, width, height, layers.to)
        if (layers.band) drawBand(ctx, width, height, layers.band, bandColor(shown))
        return true
      }
      if (going) time.going = null
      drawPageTo(ctx)
      const stepBegan = time.stepStarts[at.step] ?? 0
      return Number.isFinite(pageTime) && (time.leaving !== null || plan.moving || pageTime < plan.settle || pageTime < stepBegan + (plan.lengths[at.step] ?? 0) + 500)
    },
    [doc.pages, lists, plans, reduced, shownWidth, shownHeight, size],
  )

  useEffect(() => {
    dirty.current = true
    let frame = 0
    const tick = () => {
      const time = timing.current
      const pageTime = performance.now() - time.pageStart
      const at = placeRef.current
      const line = plans[at.page]
      if (line && Number.isFinite(pageTime) && !time.going) {
        if (time.leaving !== null && time.pending && pageTime >= time.leaving + line.exits) moveTo(time.pending, 'forward')
        else if (autoRef.current && time.leaving === null && !blankRef.current) {
          if (at.step < line.steps && pageTime >= line.starts[at.step + 1]) moveTo({ page: at.page, step: at.step + 1 }, 'forward')
          else if (at.step >= line.steps && pageTime >= line.duration - line.exits) moveTo(at.page < count - 1 ? { page: at.page + 1, step: 0 } : { page: 0, step: 0 }, 'forward')
        }
      }
      if (dirty.current) {
        dirty.current = false
        if (paint(performance.now())) dirty.current = true
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [paint, plans, moveTo, count])

  useEffect(
    () =>
      onAssets(() => {
        dirty.current = true
      }),
    [],
  )

  // ---- Pointer: turning, links, the laser -------------------------------------------------------------------------

  /** The point of the page under the pointer, or null beside it. */
  const pagePoint = (event: { clientX: number; clientY: number }): { x: number; y: number } | null => {
    const rect = picture.current?.getBoundingClientRect()
    if (!rect || !rect.width) return null
    const x = ((event.clientX - rect.left) / rect.width) * size.width
    const y = ((event.clientY - rect.top) / rect.height) * size.height
    return x < 0 || y < 0 || x > size.width || y > size.height ? null : { x, y }
  }

  /** The front element with a link under the point that is already there (not waiting for its click). */
  const linkUnder = (at: { x: number; y: number } | null): Element | null => {
    if (!at || blank) return null
    const now = placeRef.current
    const plan = plans[now.page]
    const time = timing.current
    const clock: Clock = { starts: time.stepStarts, end: time.leaving !== null ? time.leaving + plan.exits : Number.POSITIVE_INFINITY, span: plan.duration }
    const there = lists[now.page].filter((element) => linkOf(element) && lookAt(plan, element.id, performance.now() - time.pageStart, clock, size).alpha > 0)
    return linkAt(there, at)
  }

  const follow = (element: Element) => {
    const target = linkTarget(linkOf(element), doc.pages)
    if (!target) return
    if (target.kind === 'page') {
      setBlank(null)
      jump(target.index)
    } else window.open(target.url, '_blank', 'noopener,noreferrer')
  }

  const laser = laserOn || laserKey
  const laserFromPresenter = useCallback((at: { x: number; y: number } | null) => setLaserAt(at), [])

  const step = place.step
  const first = place.page === 0 && step === 0
  const last = place.page === count - 1 && step >= (steps[place.page] ?? 0)
  const barButton = 'flex h-9 items-center gap-1 rounded-[8px] px-3 text-[13px] font-semibold text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent'
  return (
    <div
      ref={root}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black outline-none select-none"
      style={{ cursor: laser ? 'none' : overLink ? 'pointer' : bar || !touch ? undefined : 'none' }}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse') wake()
        const at = pagePoint(event)
        if (laser) setLaserAt(at ? { x: at.x / size.width, y: at.y / size.height } : null)
        if (event.pointerType === 'mouse') setOverLink(!!linkUnder(at))
      }}
      onPointerDown={(event) => {
        // Only the main button (a finger, a pen, the left mouse button) turns the page; the others do nothing here.
        swipe.current = event.button === 0 ? { x: event.clientX, y: event.clientY, pointer: event.pointerType } : null
      }}
      onPointerUp={(event) => {
        const from = swipe.current
        swipe.current = null
        if (!from || (event.target as HTMLElement).closest('button')) return
        const dx = event.clientX - from.x
        const dy = event.clientY - from.y
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
          go(dx < 0 ? 1 : -1)
          return
        }
        const linked = linkUnder(pagePoint(event))
        if (linked) follow(linked)
        else if (from.pointer === 'mouse') go(1)
        else wake()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('workbench.present')}
      tabIndex={-1}
      data-testid="present"
    >
      <div className="relative" style={{ width: shownWidth, height: shownHeight }}>
        <canvas ref={picture} style={{ width: shownWidth, height: shownHeight }} aria-label={t('workbench.presenting.count', { n: place.page + 1, m: count })} role="img" data-testid="present-page" data-page={place.page} data-step={step} />
        {laser && laserAt && (
          <div
            className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff2d2d]"
            style={{ left: `${laserAt.x * 100}%`, top: `${laserAt.y * 100}%`, boxShadow: '0 0 10px 4px rgba(255, 45, 45, 0.55)' }}
            data-testid="present-laser"
          />
        )}
      </div>
      {blank && <div className={'absolute inset-0 ' + (blank === 'black' ? 'bg-black' : 'bg-white')} data-testid={`present-${blank}`} />}
      {typed && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 rounded-[10px] bg-[rgba(20,20,26,0.85)] px-3 py-1.5 text-[13px] font-semibold text-white tabular-nums" role="status" data-testid="present-typed">
          {t('present.keys.jump', { n: typed })}
        </div>
      )}
      <div
        className={'absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[12px] bg-[rgba(20,20,26,0.82)] px-2 py-1.5 transition-opacity ' + (bar ? 'opacity-100' : 'pointer-events-none opacity-0')}
        data-testid="present-bar"
      >
        <button type="button" className={barButton} disabled={first} onClick={() => go(-1)} data-testid="present-back">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t('workbench.presenting.back')}
        </button>
        <span className="min-w-[56px] text-center text-[13px] text-white tabular-nums" aria-live="polite" data-testid="present-count">
          {t('workbench.presenting.count', { n: place.page + 1, m: count })}
        </span>
        <button type="button" className={barButton} disabled={last} onClick={() => go(1)} data-testid="present-next">
          {t('workbench.presenting.next')}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <span className="h-5 w-px bg-white/20" aria-hidden />
        <button
          type="button"
          className={barButton + (laserOn ? ' bg-white/15' : '')}
          aria-pressed={laserOn}
          title={t('present.laser.hint')}
          onClick={() => {
            setLaserOn((on) => !on)
            setLaserAt(null)
          }}
          data-testid="present-laser-button"
        >
          <Pointer className="h-4 w-4" aria-hidden />
          {t('present.laser.button')}
        </button>
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-[8px] px-3 text-[13px] font-semibold text-white hover:bg-white/10" title={t('motion.present.autoHint')}>
          <Check
            checked={auto}
            onChange={(on) => {
              setAuto(on)
              try {
                localStorage.setItem(AUTO_KEY, on ? '1' : '0')
              } catch {
                // Only the memory of the choice is lost.
              }
            }}
            data-testid="present-auto"
          />
          {t('motion.present.auto')}
        </label>
        {!touch && (
          <button
            type="button"
            className={barButton + (screen ? ' bg-white/15' : '')}
            aria-pressed={!!screen}
            onClick={() => {
              if (screen) {
                screen.win.focus()
                return
              }
              const opened = openPresenter(t('present.presenter.title'))
              if (opened) setScreen(opened)
            }}
            data-testid="present-presenter"
          >
            <MonitorSpeaker className="h-4 w-4" aria-hidden />
            {t('present.presenter.button')}
          </button>
        )}
        {!touch && !full && screen && (
          <button type="button" className={barButton} onClick={() => void root.current?.requestFullscreen?.().catch(() => undefined)} data-testid="present-full">
            <Maximize className="h-4 w-4" aria-hidden />
            {t('present.presenter.full')}
          </button>
        )}
        {touch ? (
          <button type="button" className={barButton + ' border border-white/25'} onClick={end} data-testid="present-end">
            {t('workbench.presenting.stop')}
          </button>
        ) : (
          <span className="pr-2 text-[12.5px] text-white/60" data-testid="present-esc">
            {t('workbench.presenting.end')}
          </span>
        )}
      </div>
      {screen &&
        createPortal(
          <PresenterView
            screen={screen}
            doc={doc}
            lists={lists}
            plans={plans}
            place={place}
            images={images}
            laser={laser}
            onLaser={laserFromPresenter}
            onLaserToggle={() => setLaserOn((on) => !on)}
            onBack={() => go(-1)}
            onNext={() => go(1)}
            onEnd={end}
            onClosed={() => setScreen(null)}
          />,
          screen.root,
        )}
    </div>
  )
}
