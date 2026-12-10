/**
 * The timeline of one element in "Animieren": a bar over the page's duration with two handles, "Beginn" ("ab … s") and
 * "Ende" ("bis … s"), dragged in steps of 0.1 s or moved with the arrow keys (Shift: whole seconds, Home and End to the
 * edges). It stands for the same two values as the number fields above it; the way in and out of the element's style
 * shows as a lighter part at each end. One bar, no tracks, no cutting.
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { BAR_STEP, barKey, barValues, tenth } from './barTimes'

type Handle = 'start' | 'end'

export function TimeBar({ duration, from, until, inSeconds, outSeconds, onChange }: {
  /** The page's duration in seconds. */
  duration: number
  from: number | null
  until: number | null
  inSeconds: number
  outSeconds: number
  onChange: (values: { from: number | null; until: number | null }) => void
}) {
  const { t, i18n } = useTranslation()
  const track = useRef<HTMLDivElement>(null)
  // While a handle is dragged the bar shows the new place; it is stored once, when the handle is let go.
  // ``grip``: how far beside the handle's middle it was taken hold of, so it does not jump there at the first move.
  const [dragging, setDragging] = useState<{ handle: Handle; start: number; end: number; grip: number } | null>(null)
  const page = Math.max(BAR_STEP, tenth(duration))
  const start = dragging ? dragging.start : Math.min(from ?? 0, page - BAR_STEP)
  const end = dragging ? dragging.end : Math.min(until ?? page, page)
  const at = (seconds: number) => `${(Math.min(page, Math.max(0, seconds)) / page) * 100}%`
  const number = (seconds: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(seconds)

  const secondsAt = (clientX: number) => {
    const box = track.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return 0
    return tenth(Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * page)
  }
  const moved = (handle: Handle, value: number, base = { start, end }) =>
    handle === 'start' ? { start: Math.min(value, tenth(base.end - BAR_STEP)), end: base.end } : { start: base.start, end: Math.max(value, tenth(base.start + BAR_STEP)) }

  const down = (handle: Handle) => (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.currentTarget.focus()
    const box = track.current?.getBoundingClientRect()
    const middle = box && box.width > 0 ? box.left + ((handle === 'start' ? start : end) / page) * box.width : event.clientX
    setDragging({ handle, start, end, grip: event.clientX - middle })
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging({ ...dragging, ...moved(dragging.handle, secondsAt(event.clientX - dragging.grip), dragging) })
  }
  const up = () => {
    if (!dragging) return
    onChange(barValues(dragging.start, dragging.end, page))
    setDragging(null)
  }
  const key = (handle: Handle) => (event: KeyboardEvent<HTMLDivElement>) => {
    const value = handle === 'start' ? start : end
    const low = handle === 'start' ? 0 : tenth(start + BAR_STEP)
    const high = handle === 'start' ? tenth(end - BAR_STEP) : page
    const next = barKey(event.key, event.shiftKey, value, low, high)
    if (next === null) return
    // The workbench's own arrow keys would move the element as well.
    event.preventDefault()
    event.stopPropagation()
    const both = moved(handle, next)
    onChange(barValues(both.start, both.end, page))
  }

  const inPart = Math.min(inSeconds, end - start)
  const outPart = Math.min(outSeconds, end - start - inPart)
  const handle = (which: Handle) => {
    const value = which === 'start' ? start : end
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={t(which === 'start' ? 'motion.barStart' : 'motion.barEnd')}
        aria-valuemin={which === 'start' ? 0 : tenth(start + BAR_STEP)}
        aria-valuemax={which === 'start' ? tenth(end - BAR_STEP) : page}
        aria-valuenow={value}
        aria-valuetext={`${number(value)} s`}
        className="group absolute top-1/2 z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center outline-none"
        style={{ left: at(value) }}
        onPointerDown={down(which)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key(which)}
        data-testid={`anim-bar-${which}`}
      >
        {/* The handle looks slim; the place to take hold of it is 24 px square. */}
        <span className="h-5 w-3 rounded-[4px] border-2 border-accent-500 bg-ink-900 group-focus-visible:ring-2 group-focus-visible:ring-focus" />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1" data-testid="anim-bar">
      <span className="text-[11.5px] font-semibold text-mist-400">{t('motion.bar')}</span>
      <div ref={track} className="relative mx-3 h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink-800" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent-500/35" style={{ left: at(start), width: `calc(${at(end)} - ${at(start)})` }} data-testid="anim-bar-range">
          {inPart > 0 && <div className="absolute inset-y-0 left-0 rounded-l-full bg-accent-500" style={{ width: `${(inPart / Math.max(BAR_STEP, end - start)) * 100}%` }} />}
          {outPart > 0 && <div className="absolute inset-y-0 right-0 rounded-r-full bg-accent-500" style={{ width: `${(outPart / Math.max(BAR_STEP, end - start)) * 100}%` }} />}
        </div>
        {handle('start')}
        {handle('end')}
      </div>
      <div className="mx-3 flex justify-between text-[11px] tabular-nums text-mist-500">
        <span>0 s</span>
        <span data-testid="anim-bar-times">
          {number(start)} – {number(end)} s
        </span>
        <span>{number(page)} s</span>
      </div>
    </div>
  )
}
