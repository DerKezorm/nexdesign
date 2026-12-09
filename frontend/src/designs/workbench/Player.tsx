/**
 * "Abspielen": the design plays in the editor from the page shown to the end, with every animation and transition,
 * over the surface. It draws through ``drawMoment`` like the MP4 and the GIF, so it shows what a video will show.
 * Esc, space or "Anhalten" stop it; at the end it stops by itself on the page it reached.
 */
import { Square } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { visible } from '../download/render'
import type { DesignDocument } from '../model'
import { clockText, reducedMotion, showOf } from '../present/animation'
import { drawMoment, type Scratch } from '../present/frames'

export function Player({ doc, indices, start, size, onEnd }: { doc: DesignDocument; indices: number[]; start: number; size: { width: number; height: number }; onEnd: (page: number) => void }) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLCanvasElement>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const [now, setNow] = useState(0)
  const [reduced] = useState(reducedMotion)
  const pages = useMemo(() => doc.pages.slice(start), [doc, start])
  const lists = useMemo(() => pages.map((page) => visible(page, size)), [pages, size])
  const show = useMemo(() => showOf(pages.map((page, index) => ({ ...page, elements: lists[index] })), reduced), [pages, lists, reduced])
  const reached = useRef(0)
  const ended = useRef(false)
  const finish = useRef(onEnd)
  finish.current = onEnd
  const stopNow = useRef(() => undefined as void)

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => setRoom({ width: element.clientWidth, height: element.clientHeight - 56 }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const fit = Math.max(0.01, Math.min((room.width - 48) / size.width, (room.height - 32) / size.height))
  const width = Math.max(1, Math.floor(size.width * fit))
  const height = Math.max(1, Math.floor(size.height * fit))

  useEffect(() => {
    const out = picture.current
    if (!out || !room.width) return
    const ratio = window.devicePixelRatio || 1
    out.width = Math.round(width * ratio)
    out.height = Math.round(height * ratio)
    const ctx = out.getContext('2d')
    if (!ctx) return
    const scratch: Scratch = { a: null, b: null }
    const began = performance.now()
    let frame = 0
    let shownSecond = -1
    const stop = () => {
      if (ended.current) return
      ended.current = true
      finish.current(indices[start + reached.current] ?? 0)
    }
    stopNow.current = stop
    const tick = () => {
      const time = performance.now() - began
      if (time >= show.total) {
        stop()
        return
      }
      reached.current = drawMoment(ctx, show, { pages, lists, size }, time, out.width, out.height, { quality: 'display', editing: false }, scratch)
      const second = Math.floor(time / 1000)
      if (second !== shownSecond) {
        shownSecond = second
        setNow(time)
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === ' ') {
        event.preventDefault()
        event.stopPropagation()
        stop()
      }
    }
    window.addEventListener('keydown', keys, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', keys, true)
    }
  }, [show, pages, lists, size, width, height, room.width, indices, start])

  return (
    <div ref={box} className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-ink-950" data-testid="player">
      <canvas ref={picture} style={{ width, height }} className="block shadow-lg" role="img" aria-label={t('motion.play.label', { time: clockText(show.total) })} data-testid="player-picture" />
      <div className="flex items-center gap-3 rounded-[12px] border border-ink-700 bg-ink-900 px-2 py-1.5">
        <button type="button" className="nn-btn nn-btn-ghost h-8 px-2.5" onClick={() => stopNow.current()} data-testid="player-stop">
          <Square className="h-4 w-4" aria-hidden />
          {t('motion.play.stop')}
        </button>
        <span className="pr-2 text-[13px] text-mist-300 tabular-nums" data-testid="player-time">
          {clockText(now)} / {clockText(show.total)}
        </span>
      </div>
    </div>
  )
}
