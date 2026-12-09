/**
 * Pictures of the tiles of "Formen" and "Rahmen". A shape shows its outline filled clearly in the colour of the tile's
 * text (light on the dark look, dark on the light one). A frame shows a small sample picture inside its outline: a sky,
 * a sun and two hills, drawn here, in their own colours, so it reads in both looks. Parts of frames in dark colours
 * (phones, film) get a faint edge, so they stand out from a dark tile.
 */
import { useId, type ReactNode } from 'react'

import { roundedOutline } from '../../render/corners'
import type { FrameSpec } from '../../render/frames'
import { shapePath, type ShapeKind } from '../../shapes/library/geometry'
import type { Outline } from '../../render/shapeGen'
import type { Cell, FrameSet, Part } from './frameData'

function useSafeId(): string {
  return 'g' + useId().replace(/[^a-zA-Z0-9]/g, '')
}

/** The sample picture in a box of 100 × 100, stretched to cover ``x, y, w, h``. */
function Sample({ id, x, y, w, h }: { id: string; x: number; y: number; w: number; h: number }) {
  return (
    <svg x={x} y={y} width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" overflow="hidden">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc3f0" />
          <stop offset="1" stopColor="#dff2ff" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" fill={`url(#${id}sky)`} />
      <circle cx="70" cy="30" r="11" fill="#ffd166" />
      <path d="M18 34C18 29 24 27 27 30C29 25 37 25 38 31C42 30 45 33 43 36H19C17 36 17 35 18 34Z" fill="#ffffff" fillOpacity="0.9" />
      <path d="M0 68C18 54 38 56 58 66C74 74 88 62 100 58V100H0Z" fill="#86c97e" />
      <path d="M0 84C22 70 50 76 70 86C84 93 94 88 100 85V100H0Z" fill="#3f9a5a" />
    </svg>
  )
}

/** A shape's outline, filled in the tile's colour, with the corners it gets on the page (``radius`` of the shorter side). */
export function OutlinePicture({ outline, radius = 0 }: { outline: Outline; radius?: number }) {
  const [w, h] = outline.view
  const pad = Math.max(w, h) * 0.04
  const d = (radius && roundedOutline('path', w, h, radius * Math.min(w, h), outline)) || outline.d
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} className="h-full w-full" aria-hidden>
      <path d={d} fill="currentColor" />
    </svg>
  )
}

/** A basic shape of before, filled in the tile's colour. */
export function BasicPicture({ kind }: { kind: ShapeKind }) {
  const h = kind === 'rect' ? 30 : kind === 'arrow' ? 24 : kind === 'speech' ? 32 : 40
  return (
    <svg viewBox={`-2 -2 44 ${h + 4}`} className="h-full w-full" aria-hidden>
      <path d={shapePath(kind, 40, h)} fill="currentColor" />
    </svg>
  )
}

function PartPath({ part }: { part: Part }) {
  return <path d={part.d} fill={part.fill} stroke="currentColor" strokeOpacity={0.28} strokeWidth={1} vectorEffect="non-scaling-stroke" />
}

/** The outline of a frame of before that is a basic shape, in a box ``w`` × ``h``. */
function kindPath(kind: string, w: number, h: number): string {
  if (kind === 'round') return shapePath('round', w, h)
  return shapePath((['rect', 'ellipse', 'triangle', 'diamond', 'hexagon', 'star', 'arrow', 'speech'].includes(kind) ? kind : 'ellipse') as ShapeKind, w, h)
}

/** A single frame: its parts, and the sample picture inside its outline. */
export function FramePicture({ spec, radius = 0 }: { spec: FrameSpec; radius?: number }) {
  const id = useSafeId()
  const fields = spec.fields
  if (fields.shape === 'letters') {
    const letters = String(fields.letters ?? 'ABC')
    const font = String(fields.font ?? 'Anton')
    const wide = letters.length > 1
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <defs>
          <clipPath id={`${id}clip`}>
            <text x="50" y="54" textAnchor="middle" dominantBaseline="central" fontSize={wide ? Math.min(80, 170 / letters.length) : 88} fontWeight={900} fontFamily={`'${font}', Anton, Impact, sans-serif`} {...(wide ? { textLength: 94, lengthAdjust: 'spacingAndGlyphs' } : {})}>
              {letters}
            </text>
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}clip)`}>
          <Sample id={id} x={0} y={0} w={100} h={100} />
        </g>
      </svg>
    )
  }
  let view: [number, number]
  let slot: string
  let before: Part[] = []
  let after: Part[] = []
  if (fields.shape === 'path') {
    view = fields.view as [number, number]
    slot = String(fields.path)
    const all = Array.isArray(fields.paths) ? (fields.paths as { d: string; fill?: string; slot?: boolean }[]) : []
    const at = all.findIndex((one) => one.slot)
    if (at >= 0) {
      before = all.slice(0, at).map((one) => ({ d: one.d, fill: one.fill ?? '#000000' }))
      after = all.slice(at + 1).map((one) => ({ d: one.d, fill: one.fill ?? '#000000' }))
    }
  } else {
    view = [100, 100 / spec.ratio]
    slot = kindPath(String(fields.shape), view[0], view[1])
  }
  const [w, h] = view
  const pad = Math.max(w, h) * 0.04
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} className="h-full w-full" aria-hidden>
      <defs>
        <clipPath id={`${id}clip`}>{radius > 0 ? <rect x={0} y={0} width={w} height={h} rx={radius * Math.min(w, h)} /> : <path d={slot} />}</clipPath>
      </defs>
      {before.map((part, index) => (
        <PartPath key={index} part={part} />
      ))}
      <g clipPath={`url(#${id}clip)`}>
        <Sample id={id} x={0} y={0} w={w} h={h} />
      </g>
      {after.map((part, index) => (
        <PartPath key={index} part={part} />
      ))}
    </svg>
  )
}

function cellShape(cell: Cell): ReactNode {
  const turn = cell.turn ? `rotate(${cell.turn} ${cell.x + cell.w / 2} ${cell.y + cell.h / 2})` : undefined
  if (cell.shape === 'ellipse') return <ellipse cx={cell.x + cell.w / 2} cy={cell.y + cell.h / 2} rx={cell.w / 2} ry={cell.h / 2} transform={turn} />
  if (cell.shape === 'path' && cell.d && cell.view) {
    const move = `translate(${cell.x} ${cell.y}) scale(${cell.w / cell.view[0]} ${cell.h / cell.view[1]})`
    return <path d={cell.d} transform={turn ? `${turn} ${move}` : move} />
  }
  return <rect x={cell.x} y={cell.y} width={cell.w} height={cell.h} rx={(cell.round ?? 0) * Math.min(cell.w, cell.h)} transform={turn} />
}

/** A frame with several images: its parts, and the sample picture in every cell. */
export function FrameSetPicture({ frameSet }: { frameSet: FrameSet }) {
  const id = useSafeId()
  const [w, h] = frameSet.view
  const pad = Math.max(w, h) * 0.04
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} className="h-full w-full" aria-hidden>
      <defs>
        {frameSet.cells.map((cell, index) => (
          <clipPath key={index} id={`${id}c${index}`}>
            {cellShape(cell)}
          </clipPath>
        ))}
      </defs>
      {frameSet.before.map((part, index) => (
        <PartPath key={index} part={part} />
      ))}
      {frameSet.cells.map((cell, index) => (
        <g key={index} clipPath={`url(#${id}c${index})`}>
          <Sample id={`${id}s${index}`} x={cell.x - cell.w * 0.1} y={cell.y - cell.h * 0.1} w={cell.w * 1.2} h={cell.h * 1.2} />
        </g>
      ))}
      {frameSet.after.map((part, index) => (
        <PartPath key={index} part={part} />
      ))}
    </svg>
  )
}
