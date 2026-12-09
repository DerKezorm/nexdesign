/**
 * The picture of a format in the dialog "Neues Design": a sheet in the format's true proportions on a
 * tinted ground, with a small drawn layout of what is usually made in it (a post with a photo, a flyer with a headline,
 * a voucher with its cut line …). Drawn here as SVG, in the colours of the format's group; nothing is loaded.
 */
import { useId, type ReactNode } from 'react'

import type { Group } from './formats'
import { GRAY, GROUP_COLORS, kindOf, sheetSize, type Kind } from './formatSketch'

export function FormatPicture({
  formatKey,
  group,
  width,
  height,
  box = { w: 132, h: 78 },
  className = '',
}: {
  formatKey: string | null
  group: Group | 'own'
  width: number
  height: number
  box?: { w: number; h: number }
  className?: string
}) {
  const [one, two] = GROUP_COLORS[group]
  const sheet = sheetSize(width, height, box)
  return (
    <div
      className={'relative grid place-items-center overflow-hidden rounded-[12px] ' + className}
      style={{ background: `linear-gradient(140deg, ${one}2e, ${two}14 60%, transparent)` }}
      aria-hidden
    >
      <div
        className="rounded-[3px] bg-white shadow-[0_6px_18px_-6px_rgb(0_0_0/0.45)] ring-1 ring-black/5 transition-transform duration-150 group-hover:-translate-y-0.5"
        style={{ width: sheet.w, height: sheet.h }}
      >
        <Sketch kind={kindOf(formatKey)} w={sheet.w} h={sheet.h} one={one} two={two} />
      </div>
    </div>
  )
}

function Sketch({ kind, w, h, one, two }: { kind: Kind; w: number; h: number; one: string; two: string }) {
  const id = useId().replace(/:/g, '')
  const s = Math.min(w, h)
  const pad = Math.max(2, s * 0.1)
  const bar = (x: number, y: number, width: number, height: number, fill = GRAY, opacity = 1) => (
    <rect x={x} y={y} width={Math.max(1, width)} height={Math.max(1, height)} rx={Math.min(height / 2, 3)} fill={fill} opacity={opacity} />
  )
  const photo = (x: number, y: number, width: number, height: number, round = 1.5): ReactNode => (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={round} fill={`url(#g${id})`} />
      <path
        d={`M${x},${y + height} L${x + width * 0.32},${y + height * 0.48} L${x + width * 0.52},${y + height * 0.72} L${x + width * 0.74},${y + height * 0.42} L${x + width},${y + height * 0.8} L${x + width},${y + height} Z`}
        fill="#fff"
        opacity={0.5}
      />
      <circle cx={x + width * 0.78} cy={y + height * 0.26} r={Math.min(width, height) * 0.1} fill="#fff" opacity={0.85} />
    </g>
  )
  const line = s * 0.07
  let body: ReactNode
  switch (kind) {
    case 'photo': {
      const ph = h * 0.64
      body = (
        <>
          {photo(pad, pad, w - pad * 2, ph - pad)}
          {bar(pad, ph + pad * 0.6, (w - pad * 2) * 0.7, line, one)}
          {bar(pad, ph + pad * 0.6 + line * 1.8, (w - pad * 2) * 0.45, line * 0.8)}
        </>
      )
      break
    }
    case 'story':
      body = (
        <>
          {photo(0, 0, w, h, 2)}
          {bar(pad, pad * 0.7, w - pad * 2, Math.max(1, s * 0.03), '#fff', 0.9)}
          {bar(pad, h - pad - line * 3, w * 0.62, line * 1.2, '#fff')}
          {bar(pad, h - pad - line * 1.2, w * 0.4, line * 0.8, '#fff', 0.8)}
        </>
      )
      break
    case 'banner': {
      const r = h * 0.2
      body = (
        <>
          {photo(0, 0, w, h, 2)}
          <circle cx={pad + r} cy={h * 0.55} r={r} fill="#fff" stroke={one} strokeWidth={Math.max(1, r * 0.18)} />
          {bar(pad + r * 2.6, h * 0.45, w * 0.32, Math.max(2, h * 0.09), '#fff')}
          {bar(pad + r * 2.6, h * 0.62, w * 0.2, Math.max(1.5, h * 0.06), '#fff', 0.8)}
        </>
      )
      break
    }
    case 'video': {
      const r = s * 0.17
      body = (
        <>
          {photo(0, 0, w, h, 2)}
          {bar(pad, h - pad - line * 1.4, w * 0.55, line * 1.4, '#fff')}
          <circle cx={w / 2} cy={h * 0.42} r={r} fill="#fff" opacity={0.95} />
          <path d={`M${w / 2 - r * 0.35},${h * 0.42 - r * 0.45} L${w / 2 + r * 0.5},${h * 0.42} L${w / 2 - r * 0.35},${h * 0.42 + r * 0.45} Z`} fill={one} />
        </>
      )
      break
    }
    case 'poster': {
      const top = pad + line * 1.6
      const tall = h > w
      const ph = tall ? h * 0.45 : h * 0.5
      body = (
        <>
          {bar(pad, pad, (w - pad * 2) * 0.8, line * 1.3, one)}
          {photo(pad, top + line, w - pad * 2, ph)}
          {bar(pad, top + line * 2 + ph, (w - pad * 2) * 0.6, line * 0.8)}
          {bar(pad, top + line * 3.4 + ph, (w - pad * 2) * 0.4, line * 0.8)}
          {bar(w - pad - (w - pad * 2) * 0.3, h - pad - line * 1.4, (w - pad * 2) * 0.3, line * 1.4, two)}
        </>
      )
      break
    }
    case 'doc': {
      const rows = Math.max(3, Math.min(7, Math.floor((h - pad * 3) / (line * 1.9))))
      body = (
        <>
          {bar(pad, pad, (w - pad * 2) * 0.55, line * 1.2, one)}
          {Array.from({ length: rows }, (_, index) => (
            <g key={index}>{bar(pad, pad + line * 2.6 + index * line * 1.9, (w - pad * 2) * (index % 3 === 2 ? 0.6 : 0.95), line * 0.75)}</g>
          ))}
        </>
      )
      break
    }
    case 'card':
      body =
        w > h ? (
          <>
            {photo(0, 0, w * 0.5, h, 2)}
            {bar(w * 0.5 + pad, h * 0.3, w * 0.5 - pad * 2, line * 1.3, one)}
            {bar(w * 0.5 + pad, h * 0.3 + line * 2.4, (w * 0.5 - pad * 2) * 0.7, line * 0.8)}
            {bar(w * 0.5 + pad, h * 0.3 + line * 3.8, (w * 0.5 - pad * 2) * 0.5, line * 0.8)}
          </>
        ) : (
          <>
            {photo(0, 0, w, h * 0.56, 2)}
            {bar(w * 0.2, h * 0.56 + pad * 1.2, w * 0.6, line * 1.3, one)}
            {bar(w * 0.3, h * 0.56 + pad * 1.2 + line * 2.3, w * 0.4, line * 0.8)}
          </>
        )
      break
    case 'business': {
      const r = h * 0.2
      body = (
        <>
          <circle cx={pad + r} cy={h * 0.42} r={r} fill={one} />
          <circle cx={pad + r * 1.5} cy={h * 0.42 - r * 0.3} r={r * 0.55} fill={two} opacity={0.85} />
          {bar(pad + r * 2.8, h * 0.3, w * 0.42, line * 1.1, '#3a3a46')}
          {bar(pad + r * 2.8, h * 0.3 + line * 2, w * 0.3, line * 0.8)}
          <rect x={0} y={h - h * 0.12} width={w} height={h * 0.12} fill={`url(#g${id})`} />
        </>
      )
      break
    }
    case 'voucher': {
      const cut = w * 0.7
      body = (
        <>
          <rect x={0} y={0} width={cut} height={h} fill={`url(#g${id})`} opacity={0.25} />
          {bar(pad, h * 0.28, cut * 0.62, line * 2.2, one)}
          {bar(pad, h * 0.28 + line * 3.2, cut * 0.45, line * 0.8)}
          <line x1={cut} y1={pad * 0.5} x2={cut} y2={h - pad * 0.5} stroke={two} strokeWidth={1} strokeDasharray="2 2" />
          <circle cx={(cut + w) / 2} cy={h / 2} r={Math.min(h * 0.2, (w - cut) * 0.3)} fill="none" stroke={one} strokeWidth={1.5} />
        </>
      )
      break
    }
    case 'award':
      body = (
        <>
          <rect x={pad * 0.6} y={pad * 0.6} width={w - pad * 1.2} height={h - pad * 1.2} fill="none" stroke={one} strokeWidth={1.2} rx={1} />
          {bar(w * 0.25, h * 0.24, w * 0.5, line * 1.3, '#3a3a46')}
          {bar(w * 0.32, h * 0.24 + line * 2.4, w * 0.36, line * 0.8)}
          {bar(w * 0.36, h * 0.24 + line * 3.8, w * 0.28, line * 0.8)}
          <circle cx={w / 2} cy={h * 0.74} r={s * 0.11} fill={two} />
          <circle cx={w / 2} cy={h * 0.74} r={s * 0.07} fill="none" stroke="#fff" strokeWidth={1} />
        </>
      )
      break
    case 'slides': {
      const base = h - pad * 1.4
      const bw = w * 0.07
      body = (
        <>
          {bar(pad, pad, w * 0.42, line * 1.4, one)}
          {bar(pad, pad + line * 2.8, w * 0.36, line * 0.8)}
          {bar(pad, pad + line * 4.2, w * 0.3, line * 0.8)}
          {[0.35, 0.6, 0.85].map((part, index) => (
            <rect key={index} x={w * 0.6 + index * bw * 1.5} y={base - (h * 0.6) * part} width={bw} height={(h * 0.6) * part} rx={1} fill={index === 2 ? two : one} opacity={index === 0 ? 0.55 : 1} />
          ))}
        </>
      )
      break
    }
    case 'wallpaper':
      body = (
        <>
          {photo(0, 0, w, h, 2)}
          {bar(w * 0.3, h - h * 0.13, w * 0.4, h * 0.07, '#fff', 0.75)}
        </>
      )
      break
    case 'logo': {
      const r = s * 0.22
      body = (
        <>
          <circle cx={w / 2 - r * 0.35} cy={h / 2} r={r} fill={one} />
          <rect x={w / 2 - r * 0.1} y={h / 2 - r * 0.75} width={r * 1.5} height={r * 1.5} rx={r * 0.25} fill={two} opacity={0.85} transform={`rotate(45 ${w / 2 + r * 0.65} ${h / 2})`} />
        </>
      )
      break
    }
    case 'bookmark':
      body = (
        <>
          {photo(0, 0, w, h * 0.42, 2)}
          {bar(pad, h * 0.42 + pad, w - pad * 2, line * 1.2, one)}
          {bar(pad, h * 0.42 + pad + line * 2.2, (w - pad * 2) * 0.7, line * 0.8)}
          {bar(pad, h * 0.42 + pad + line * 3.6, (w - pad * 2) * 0.8, line * 0.8)}
          <circle cx={w / 2} cy={h - pad * 1.2} r={Math.max(1.5, w * 0.07)} fill="none" stroke={two} strokeWidth={1} />
        </>
      )
      break
    default:
      body = <rect x={pad * 0.6} y={pad * 0.6} width={w - pad * 1.2} height={h - pad * 1.2} fill="none" stroke={one} strokeWidth={1} strokeDasharray="3 2" rx={1} />
  }
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={one} />
          <stop offset="1" stopColor={two} />
        </linearGradient>
      </defs>
      {body}
    </svg>
  )
}
