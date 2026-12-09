/**
 * Cutting an image and placing it in a picture frame: the whole original shows
 * faintly around the part that is kept. For an image the handles change the kept part and dragging moves the picture
 * under it; for a frame the frame stays, dragging moves the picture and the corners make it larger or smaller. Nothing
 * of the original is lost: a later cut can take more of it again. Enter or a click beside it keeps the cut, Esc leaves
 * it as it was.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { Element } from '../model'
import { imageUrl } from '../render/assets'
import { cropOf, type Crop } from '../render/draw'
import type { View } from './view'

type Box = { x: number; y: number; w: number; h: number }
type Grip = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
type Drag = { kind: 'pan' | Grip; x: number; y: number; full: Box; win: Box }

const GRIPS: Grip[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export type CropResult = { x: number; y: number; width: number; height: number; crop: Crop }

/** The crop a frame starts with: the image fills it, centred, in its own proportions. */
// eslint-disable-next-line react-refresh/only-export-components
export function coverCrop(frame: { width: number; height: number }, pixels: [number, number]): Crop {
  const image = pixels[0] / Math.max(1, pixels[1])
  const box = frame.width / Math.max(1, frame.height)
  if (image > box) {
    const w = box / image
    return { x: (1 - w) / 2, y: 0, w, h: 1 }
  }
  const h = image / box
  return { x: 0, y: (1 - h) / 2, w: 1, h }
}

export function CropEditor({ element, view, onDone, onCancel }: { element: Element; view: View; onDone: (result: CropResult) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const frame = element.type === 'frame'
  const id = typeof element.image === 'string' ? element.image : ''
  const W = element.width
  const H = element.height
  const start = cropOf(element)
  const [full, setFull] = useState<Box>({ x: (-start.x * W) / start.w, y: (-start.y * H) / start.h, w: W / start.w, h: H / start.h })
  const [win, setWin] = useState<Box>({ x: 0, y: 0, w: W, h: H })
  const drag = useRef<Drag | null>(null)
  const s = view.scale
  const fx = element.flipX ? -1 : 1
  const fy = element.flipY ? -1 : 1

  const finish = () => {
    const crop: Crop = { x: (win.x - full.x) / full.w, y: (win.y - full.y) / full.h, w: win.w / full.w, h: win.h / full.h }
    // The middle of the kept part moves with the element's turn (and its mirroring).
    const dx = (win.x + win.w / 2 - W / 2) * fx
    const dy = (win.y + win.h / 2 - H / 2) * fy
    const angle = ((element.rotation || 0) * Math.PI) / 180
    const cx = element.x + W / 2 + dx * Math.cos(angle) - dy * Math.sin(angle)
    const cy = element.y + H / 2 + dx * Math.sin(angle) + dy * Math.cos(angle)
    onDone({ x: cx - win.w / 2, y: cy - win.h / 2, width: win.w, height: win.h, crop })
  }
  const done = useRef(finish)
  done.current = finish
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        done.current()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancel.current()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  const down = (event: ReactPointerEvent, kind: Drag['kind']) => {
    event.stopPropagation()
    event.preventDefault()
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    drag.current = { kind, x: event.clientX, y: event.clientY, full, win }
  }

  const move = (event: ReactPointerEvent) => {
    const now = drag.current
    if (!now) return
    // Pointer movement in the element's own turned (and mirrored) frame, in design pixels.
    const angle = ((element.rotation || 0) * Math.PI) / 180
    const sx = (event.clientX - now.x) / s
    const sy = (event.clientY - now.y) / s
    const dx = (sx * Math.cos(angle) + sy * Math.sin(angle)) * fx
    const dy = (-sx * Math.sin(angle) + sy * Math.cos(angle)) * fy
    const { full: f, win: w } = now
    if (now.kind === 'pan') {
      const x = Math.min(w.x, Math.max(w.x + w.w - f.w, f.x + dx))
      const y = Math.min(w.y, Math.max(w.y + w.h - f.h, f.y + dy))
      setFull({ ...f, x, y })
      return
    }
    const grip = now.kind
    if (frame) {
      // The picture grows or shrinks from the opposite corner, in its proportions, never smaller than the frame.
      const growX = grip.includes('e') ? dx : grip.includes('w') ? -dx : 0
      const growY = grip.includes('s') ? dy : grip.includes('n') ? -dy : 0
      const factor = Math.max(f.w + growX, ((f.h + growY) * f.w) / f.h) / f.w
      const least = Math.max(w.w / f.w, w.h / f.h)
      const k = Math.max(least, factor)
      const nw = f.w * k
      const nh = f.h * k
      let x = grip.includes('w') ? f.x + f.w - nw : f.x
      let y = grip.includes('n') ? f.y + f.h - nh : f.y
      x = Math.min(w.x, Math.max(w.x + w.w - nw, x))
      y = Math.min(w.y, Math.max(w.y + w.h - nh, y))
      setFull({ x, y, w: nw, h: nh })
      return
    }
    const least = 8
    let { x, y, w: ww, h: wh } = w
    if (grip.includes('w')) {
      const left = Math.min(x + ww - least, Math.max(f.x, x + dx))
      ww += x - left
      x = left
    }
    if (grip.includes('e')) ww = Math.max(least, Math.min(f.x + f.w - x, ww + dx))
    if (grip.includes('n')) {
      const top = Math.min(y + wh - least, Math.max(f.y, y + dy))
      wh += y - top
      y = top
    }
    if (grip.includes('s')) wh = Math.max(least, Math.min(f.y + f.h - y, wh + dy))
    setWin({ x, y, w: ww, h: wh })
  }

  const up = () => {
    drag.current = null
  }

  const handle = 10 / s
  const box = frame ? full : win
  const place = (grip: Grip) => {
    const left = grip.includes('w') ? box.x : grip.includes('e') ? box.x + box.w : box.x + box.w / 2
    const top = grip.includes('n') ? box.y : grip.includes('s') ? box.y + box.h : box.y + box.h / 2
    return { left: left - handle / 2, top: top - handle / 2 }
  }
  const grips = frame ? (['nw', 'ne', 'se', 'sw'] as Grip[]) : GRIPS
  const src = id ? imageUrl(id, 'display') : ''
  const picture = (opacity: number, offset: { x: number; y: number }) => (
    <img src={src} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ left: offset.x, top: offset.y, width: full.w, height: full.h, opacity }} />
  )
  return (
    <>
      <div className="absolute inset-0" onPointerDown={(event) => {
        event.stopPropagation()
        finish()
      }} data-testid="crop-backdrop" />
      <div
        className="absolute top-0 left-0"
        style={{
          width: W,
          height: H,
          transformOrigin: '0 0',
          transform: `translate(${view.x + element.x * s}px, ${view.y + element.y * s}px) scale(${s}) translate(${W / 2}px, ${H / 2}px) rotate(${element.rotation || 0}deg) scale(${fx}, ${fy}) translate(${-W / 2}px, ${-H / 2}px)`,
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        data-testid="crop-editor"
      >
        <div className="absolute cursor-move" style={{ left: full.x, top: full.y, width: full.w, height: full.h }} onPointerDown={(event) => down(event, 'pan')}>
          {picture(0.35, { x: 0, y: 0 })}
        </div>
        <div className="pointer-events-none absolute overflow-hidden" style={{ left: win.x, top: win.y, width: win.w, height: win.h, outline: `${2 / s}px solid #84cc16`, borderRadius: frame && element.shape === 'ellipse' ? '50%' : undefined }}>
          {picture(1, { x: full.x - win.x, y: full.y - win.y })}
        </div>
        {grips.map((grip) => (
          <div
            key={grip}
            className="absolute rounded-[2px] border-[#84cc16] bg-white"
            style={{ ...place(grip), width: handle, height: handle, borderWidth: 2 / s, cursor: `${grip}-resize` }}
            onPointerDown={(event) => down(event, grip)}
            data-testid={`crop-${grip}`}
          />
        ))}
      </div>
      <button
        type="button"
        className="nn-btn nn-btn-accent absolute top-3 left-1/2 -translate-x-1/2 shadow-lg"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={finish}
        data-testid="crop-done"
      >
        {t('workbench.image.cropDone')}
      </button>
    </>
  )
}
