/**
 * Tiles of "Elemente › Grafiken": a graphic as an SVG on a ground of its own, so it shows in the light and the dark
 * look alike. Dark and colourful graphics lie on a light ground, light ones (white tape, a white gradient) on a dark
 * one; the dark ones could not be made out on the dark side part.
 */
import { useEffect, useId, useState } from 'react'

import type { Gradient } from '../render/paint'
import { DARK_GROUND, groundFor, LIGHT_GROUND } from './ground'
import { loadData, onSets, setData, type SetDef } from './sets'
import type { GraphicData } from './types'

function Ground({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="flex h-full w-full items-center justify-center rounded-[8px] p-[12%]" style={{ background: color }} data-ground={color === DARK_GROUND ? 'dark' : 'light'}>
      {children}
    </span>
  )
}

export function PathsPicture({ data }: { data: GraphicData }) {
  const [w, h] = data.view
  const pad = Math.max(w, h) * 0.02
  return (
    <Ground color={groundFor(data.paths.map((one) => one.fill))}>
      <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} className="h-full w-full" aria-hidden>
        {data.paths.map((one, index) => (
          <path key={index} d={one.d} fill={one.fill} fillRule={one.rule === 'evenodd' ? 'evenodd' : undefined} />
        ))}
      </svg>
    </Ground>
  )
}

/** A gradient into transparency on its tile, the box in its proportions. */
export function GradientPicture({ shape, fill, ratio }: { shape: 'rect' | 'ellipse'; fill: Gradient; ratio: number }) {
  const id = useId().replace(/:/g, '')
  const w = ratio >= 1 ? 40 : 40 * ratio
  const h = ratio >= 1 ? 40 / ratio : 40
  let gradient
  if (fill.type === 'linear') {
    const rad = (fill.angle * Math.PI) / 180
    const dx = Math.sin(rad) / 2
    const dy = -Math.cos(rad) / 2
    gradient = (
      <linearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
        <stop offset="0" stopColor={fill.from} />
        <stop offset="1" stopColor={fill.to} />
      </linearGradient>
    )
  } else {
    const corners = [Math.hypot(fill.cx, fill.cy), Math.hypot(1 - fill.cx, fill.cy), Math.hypot(fill.cx, 1 - fill.cy), Math.hypot(1 - fill.cx, 1 - fill.cy)]
    const r = fill.reach === 'side' ? Math.min(fill.cx, 1 - fill.cx, fill.cy, 1 - fill.cy) : Math.max(...corners)
    gradient = (
      <radialGradient id={id} cx={fill.cx} cy={fill.cy} r={r}>
        <stop offset="0" stopColor={fill.from} />
        <stop offset="1" stopColor={fill.to} />
      </radialGradient>
    )
  }
  return (
    <Ground color={groundFor([fill.from, fill.to])}>
      <svg viewBox={`-1 -1 ${w + 2} ${h + 2}`} className="h-full w-full" aria-hidden>
        <defs>{gradient}</defs>
        <rect x={0} y={0} width={w} height={h} fill="none" stroke="#8b92a1" strokeOpacity={0.45} strokeDasharray="1.5 1.5" strokeWidth={0.4} />
        {shape === 'ellipse' ? <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} /> : <rect x={0} y={0} width={w} height={h} fill={`url(#${id})`} />}
      </svg>
    </Ground>
  )
}

/** A graphic of a freely licensed set: drawn once the set's paths are there, a quiet ground until then. */
export function SetPicture({ set, at }: { set: SetDef; at: number }) {
  const [, setTick] = useState(0)
  const data = setData(set.id)
  useEffect(() => {
    if (data) return
    const stop = onSets(() => setTick((n) => n + 1))
    void loadData(set).catch(() => undefined)
    return stop
  }, [data, set])
  const one = data?.[at]
  if (!one) return <span className="block h-full w-full animate-pulse rounded-[8px]" style={{ background: LIGHT_GROUND, opacity: 0.35 }} aria-hidden />
  return <PathsPicture data={one} />
}
