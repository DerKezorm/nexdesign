/**
 * A page, small (a tile, a row of the list, the trash, the page strip, the versions, the gallery): drawn with the
 * shared drawer (`render/draw.ts`) like the workbench and the export, fitted into its box without being cut or
 * stretched. Fonts and images that arrive later draw it again (`onAssets`), at most once a frame and only while the
 * preview is on the screen or near it: a gallery of a hundred photo templates would otherwise draw every tile again
 * for every photo that arrives. Small previews draw the images' thumbnails (320 px), not their 2048 px.
 *
 * ``play``: a moving page plays its animations on the tile, round after round (`tilePlay.ts` says which tile, one at a
 * time); otherwise, and between rounds, it stands still as it is drawn everywhere else.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { Element, Page } from './model'
import { autoClock, lookAt, timeline } from './present/animation'
import { drawAnimated } from './present/frames'
import { onAssets } from './render/assets'
import { drawPage } from './render/draw'
import { tileTime } from './tilePlay'

/** Up to this many device pixels on its longer side a preview draws the thumbnails of images (320 px). */
const THUMB_UP_TO = 480
/** How far off the screen a preview still draws, in CSS pixels. */
const NEAR = 400

type Drawable = { id: string; type: string; x: number; y: number; width: number; height: number; [key: string]: unknown }

export function PagePreview({
  width,
  height,
  background,
  fill,
  elements,
  animation,
  duration,
  play = false,
  className = '',
  label,
}: {
  width: number
  height: number
  background: string
  fill?: unknown
  elements: Drawable[]
  /** The page's own animation and duration, for ``play``. */
  animation?: unknown
  duration?: number
  play?: boolean
  className?: string
  label?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLCanvasElement>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setRoom({ width: element.clientWidth, height: element.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const fit = room.width > 0 && room.height > 0 ? Math.min(room.width / width, room.height / height) : 0
  const shownWidth = Math.max(1, Math.floor(width * fit))
  const shownHeight = Math.max(1, Math.floor(height * fit))

  const ratio = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)
  const quality = Math.max(shownWidth, shownHeight) * ratio <= THUMB_UP_TO ? 'thumb' : 'display'
  // Whether the preview is on the screen or near it; drawing waits for that (`dirty`).
  const seen = useRef(true)
  const dirty = useRef(false)

  const page = useMemo<Page>(
    () => ({ id: 'preview', name: '', background, fill, elements: (elements as Element[]).filter((element) => !element.hidden), animation, duration }),
    [background, fill, elements, animation, duration],
  )
  const line = useMemo(() => (play ? timeline(page) : null), [play, page])
  // The page time of the frame drawn while playing (null: still).
  const at = useRef<number | null>(null)

  const draw = useCallback(() => {
    const out = picture.current
    if (!out || !fit) return
    if (!seen.current) {
      dirty.current = true
      return
    }
    dirty.current = false
    const pixelWidth = Math.round(shownWidth * ratio)
    const pixelHeight = Math.round(shownHeight * ratio)
    if (out.width !== pixelWidth) out.width = pixelWidth
    if (out.height !== pixelHeight) out.height = pixelHeight
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, out.width, out.height)
    ctx.scale(out.width / width, out.height / height)
    const size = { width, height }
    const t = at.current
    if (line && t !== null) {
      const clock = autoClock(line)
      drawAnimated(ctx, page, size, { quality, editing: false, time: t }, (id) => lookAt(line, id, t, clock, size))
    } else drawPage(ctx, page, size, { quality, editing: false })
  }, [fit, ratio, quality, shownWidth, shownHeight, width, height, page, line])
  const latest = useRef(draw)
  useLayoutEffect(() => {
    latest.current = draw
  })

  useLayoutEffect(() => {
    const element = box.current
    if (element && typeof IntersectionObserver !== 'undefined') {
      const rect = element.getBoundingClientRect()
      seen.current = rect.bottom >= -NEAR && rect.top <= window.innerHeight + NEAR
    }
    draw()
  }, [draw])

  useEffect(() => {
    const element = box.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const watcher = new IntersectionObserver(
      (entries) => {
        seen.current = entries.some((entry) => entry.isIntersecting)
        if (seen.current && dirty.current) latest.current()
      },
      { rootMargin: `${NEAR}px 0px` },
    )
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])

  // Playing: a frame for every frame of the screen, from the start of the page to its end, then a still moment.
  useEffect(() => {
    if (!line) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      at.current = tileTime(now - start, line.duration)
      latest.current()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      at.current = null
      latest.current()
    }
  }, [line])

  useEffect(() => {
    let frame = 0
    const off = onAssets(() => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        latest.current()
      })
    })
    return () => {
      off()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div ref={box} className="flex h-full w-full items-center justify-center overflow-hidden">
        {fit > 0 && <canvas ref={picture} style={{ width: shownWidth, height: shownHeight }} />}
      </div>
    </div>
  )
}
