/**
 * The eraser of photos on the surface ("Radierer" in "Foto bearbeiten"): wiping over the chosen image draws a stroke
 * (shown while wiping), letting go keeps it on the image in the picture's own coordinates (``render/erase.ts``), one
 * step in the history per stroke. The ring under the pointer shows the brush; Esc ends the eraser.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import type { Element } from '../model'
import { strokeOnImage, type EraseMode, type EraseStroke } from '../render/erase'
import type { View } from './view'

export function EraseOverlay({ element, view, mode, size, onStroke, onEnd }: { element: Element; view: View; mode: EraseMode; size: number; onStroke: (stroke: EraseStroke) => void; onEnd: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [points, setPoints] = useState<{ x: number; y: number }[] | null>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const end = useRef(onEnd)
  end.current = onEnd

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      end.current()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  /** A point of the pointer in the box of the surface. */
  const at = (event: ReactPointerEvent) => {
    const rect = box.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const toPage = (point: { x: number; y: number }) => ({ x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale })

  const down = (event: ReactPointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setPoints([at(event)])
  }
  const move = (event: ReactPointerEvent) => {
    const point = at(event)
    setHover(point)
    if (!points) return
    const last = points[points.length - 1]
    if (Math.hypot(point.x - last.x, point.y - last.y) >= 2) setPoints([...points, point])
  }
  const up = () => {
    const done = points
    setPoints(null)
    if (!done) return
    const stroke = strokeOnImage(element, mode, size / view.scale, done.map(toPage))
    if (stroke) onStroke(stroke)
  }

  const path = points ? points.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join('') : ''
  const color = mode === 'erase' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(132, 204, 22, 0.5)'
  return (
    <div
      ref={box}
      className="absolute inset-0 touch-none"
      style={{ cursor: 'none' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setPoints(null)}
      onPointerLeave={() => setHover(null)}
      data-testid="erase-overlay"
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {points && points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r={size / 2} fill={color} />}
        {points && points.length > 1 && <path d={path} fill="none" stroke={color} strokeWidth={size} strokeLinecap="round" strokeLinejoin="round" />}
        {hover && <circle cx={hover.x} cy={hover.y} r={size / 2} fill="rgba(255, 255, 255, 0.25)" stroke="#14141a" strokeWidth={1.5} strokeDasharray="3 3" />}
      </svg>
    </div>
  )
}
