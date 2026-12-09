/**
 * "Eigene Bewegungsbahn" on the surface. While recording, the whole surface takes the pointer (mouse, pen or finger):
 * pressing and dragging moves a ghost of the element along, the trail shows dotted, Shift makes a straight line, Esc
 * stops. Letting go keeps the way (``present/motionPath.ts › recorded``). Otherwise, for an element with a way, the way
 * shows as a dotted line with its handles; dragging a handle changes the way (one step in the history on letting go).
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { movedHandle, pathHandles, pathLine, recorded, type MotionPath, type PathPoint, type Sample } from '../present/motionPath'
import { ACCENT, type View } from './view'

type Point = { x: number; y: number }

function dotted(points: Point[]): string {
  return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join('')
}

export function PathRecorder({
  element,
  view,
  page,
  onDone,
  onCancel,
}: {
  element: Element
  view: View
  page: { width: number; height: number }
  onDone: (way: { points: PathPoint[]; seconds: number }) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [samples, setSamples] = useState<Sample[] | null>(null)
  const [straight, setStraight] = useState(false)
  const [short, setShort] = useState(false)
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Shift') setStraight(event.type === 'keydown')
      if (event.type !== 'keydown' || event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancel.current()
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
    }
  }, [])

  const toPage = (event: ReactPointerEvent): Point => {
    const rect = box.current!.getBoundingClientRect()
    return { x: (event.clientX - rect.left - view.x) / view.scale, y: (event.clientY - rect.top - view.y) / view.scale }
  }
  const down = (event: ReactPointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const at = toPage(event)
    setShort(false)
    setStraight(event.shiftKey)
    setSamples([{ x: at.x, y: at.y, t: event.timeStamp }])
  }
  const move = (event: ReactPointerEvent) => {
    if (!samples) return
    const at = toPage(event)
    setStraight(event.shiftKey)
    const last = samples[samples.length - 1]
    if (Math.hypot(at.x - last.x, at.y - last.y) * view.scale >= 1.5) setSamples([...samples, { x: at.x, y: at.y, t: event.timeStamp }])
  }
  const up = (event: ReactPointerEvent) => {
    const done = samples
    setSamples(null)
    if (!done) return
    const at = toPage(event)
    const list = [...done, { x: at.x, y: at.y, t: event.timeStamp }]
    const way = recorded(list, Math.hypot(page.width, page.height), straight || event.shiftKey)
    if (!way) return setShort(true)
    onDone(way)
  }

  const first = samples?.[0]
  const last = samples?.[samples.length - 1]
  const dx = first && last ? last.x - first.x : 0
  const dy = first && last ? last.y - first.y : 0
  const screen = (point: Point): Point => ({ x: view.x + point.x * view.scale, y: view.y + point.y * view.scale })
  const centre = { x: element.x + element.width / 2, y: element.y + element.height / 2 }
  const trail = samples && first ? (straight ? [samples[0], samples[samples.length - 1]] : samples).map((one) => screen({ x: centre.x + one.x - first.x, y: centre.y + one.y - first.y })) : []
  const ghost = screen({ x: element.x + dx, y: element.y + dy })
  return (
    <div
      ref={box}
      className="absolute inset-0 touch-none"
      style={{ cursor: samples ? 'grabbing' : 'grab' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setSamples(null)}
      data-testid="path-recorder"
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <rect
          x={view.x + element.x * view.scale}
          y={view.y + element.y * view.scale}
          width={element.width * view.scale}
          height={element.height * view.scale}
          fill="none"
          stroke={ACCENT}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        {trail.length > 1 && <path d={dotted(trail)} fill="none" stroke={ACCENT} strokeWidth={2.5} strokeDasharray="1 7" strokeLinecap="round" />}
        {samples && (
          <rect
            x={ghost.x}
            y={ghost.y}
            width={element.width * view.scale}
            height={element.height * view.scale}
            transform={element.rotation ? `rotate(${element.rotation} ${ghost.x + (element.width * view.scale) / 2} ${ghost.y + (element.height * view.scale) / 2})` : undefined}
            fill="rgba(132, 204, 22, 0.18)"
            stroke={ACCENT}
            strokeWidth={2}
          />
        )}
      </svg>
      <div className="pointer-events-none absolute left-1/2 top-3 max-w-[90%] -translate-x-1/2 rounded-[10px] border border-ink-700 bg-ink-900/95 px-3 py-2 text-center text-[12.5px] leading-[1.4] text-mist-100 shadow-lg" role="status" data-testid="path-recorder-hint">
        {short ? t('motion.path.tooShort') : t('motion.path.recording')}
      </div>
      <button
        type="button"
        className="nn-btn nn-btn-ghost absolute bottom-3 left-1/2 -translate-x-1/2 bg-ink-900/95"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onCancel()}
        data-testid="path-recorder-cancel"
      >
        {t('motion.path.cancel')}
      </button>
    </div>
  )
}

/** The way of an element as a dotted line with handles to drag. */
export function PathHandles({ element, path, view, onChange }: { element: Element; path: MotionPath; view: View; onChange: (path: MotionPath) => void }) {
  const { t } = useTranslation()
  const [moving, setMoving] = useState<{ index: number; path: MotionPath; start: Point; from: Point } | null>(null)
  const shown = moving?.path ?? path
  const centre = { x: element.x + element.width / 2, y: element.y + element.height / 2 }
  const screen = (point: Point): Point => ({ x: view.x + (centre.x + point.x) * view.scale, y: view.y + (centre.y + point.y) * view.scale })
  const line = pathLine(shown).map(screen)
  const handles = pathHandles(shown)
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" data-testid="path-handles">
      <path d={dotted(line)} fill="none" stroke="#14141a" strokeOpacity={0.35} strokeWidth={4} strokeDasharray="1 7" strokeLinecap="round" />
      <path d={dotted(line)} fill="none" stroke={ACCENT} strokeWidth={2.5} strokeDasharray="1 7" strokeLinecap="round" />
      {handles.map((handle, index) => {
        const at = screen(handle)
        const end = index === handles.length - 1
        return (
          <g key={index}>
            {/* A larger, invisible ring to hit with a finger. */}
            <circle
              cx={at.x}
              cy={at.y}
              r={14}
              fill="transparent"
              className="pointer-events-auto touch-none"
              style={{ cursor: 'move' }}
              role="button"
              aria-label={t('motion.path.handle', { n: index + 1 })}
              data-testid="path-handle"
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.stopPropagation()
                event.currentTarget.setPointerCapture(event.pointerId)
                setMoving({ index, path, start: { x: event.clientX, y: event.clientY }, from: handle })
              }}
              onPointerMove={(event) => {
                if (!moving) return
                const to = { x: moving.from.x + (event.clientX - moving.start.x) / view.scale, y: moving.from.y + (event.clientY - moving.start.y) / view.scale }
                setMoving({ ...moving, path: movedHandle(path, moving.index, to) })
              }}
              onPointerUp={() => {
                const done = moving
                setMoving(null)
                if (done && done.path !== path) onChange(done.path)
              }}
              onPointerCancel={() => setMoving(null)}
            />
            <circle cx={at.x} cy={at.y} r={index === 0 || end ? 6 : 4.5} fill={index === 0 ? '#ffffff' : ACCENT} stroke={index === 0 ? ACCENT : '#14141a'} strokeWidth={index === 0 ? 2.5 : 1.5} className="pointer-events-none" />
          </g>
        )
      })}
    </svg>
  )
}
