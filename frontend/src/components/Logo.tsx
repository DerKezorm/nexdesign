import { useId } from 'react'
import { useTheme } from '../lib/useTheme'

/** The two looks of the mark „Auswahlrahmen“ (Limette of the design system): the tile with its fine border, the
 * selection frame in a gradient, a circle and a square inside it, the four handles at the corners. */
// eslint-disable-next-line react-refresh/only-export-components
export const LOGO_COLORS = {
  light: {
    tile: '#ffffff', border: '#84cc16', borderOpacity: 0.45, from: '#bef264', mid: '#84cc16', to: '#4a7000',
    circle: '#84cc16', square: '#bef264', handle: '#ffffff', handleEdge: '#4a7000',
  },
  dark: {
    tile: '#0f1400', border: '#a3e635', borderOpacity: 0.45, from: '#d9f99d', mid: '#a3e635', to: '#84cc16',
    circle: '#a3e635', square: '#d9f99d', handle: '#0f1400', handleEdge: '#c2f070',
  },
} as const

const HANDLES = [
  [10.2, 10.2],
  [46.2, 10.2],
  [10.2, 46.2],
  [46.2, 46.2],
] as const

/** A selection frame around a circle and a square: the mark of nexdesign, in the look of the app (light or dark). */
export function LogoMark({ size = 32, title }: { size?: number; title?: string }) {
  const theme = useTheme()
  const look = LOGO_COLORS[theme]
  const gradient = 'nd-frame-' + useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} data-testid="logo-mark" data-look={theme}>
      <defs>
        <linearGradient id={gradient} x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={look.from} />
          <stop offset="0.5" stopColor={look.mid} />
          <stop offset="1" stopColor={look.to} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={look.tile} stroke={look.border} strokeOpacity={look.borderOpacity} strokeWidth="1.5" />
      <rect x="14" y="14" width="36" height="36" fill="none" stroke={`url(#${gradient})`} strokeWidth="2.4" />
      <circle cx="28" cy="36" r="8.5" fill={look.circle} />
      <rect x="30" y="21" width="13" height="13" rx="2.5" fill={look.square} fillOpacity="0.8" />
      {HANDLES.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="7.6" height="7.6" rx="1.8" fill={look.handle} stroke={look.handleEdge} strokeWidth="2.2" />
      ))}
    </svg>
  )
}

/** The mark with the name, written as the family writes it: NEX in the text's color, DESIGN in the accent. */
export function Logo({ size = 32, withWordmark = false }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} title={withWordmark ? undefined : 'nexdesign'} />
      {withWordmark && <Wordmark />}
    </span>
  )
}

export function Wordmark({ className = 'text-lg' }: { className?: string }) {
  return (
    <span className={className + ' font-black tracking-[-0.04em] text-mist-100'} data-testid="wordmark" aria-label="nexdesign">
      <span aria-hidden>NEX</span>
      <span aria-hidden className="nn-wordmark-accent">
        DESIGN
      </span>
    </span>
  )
}
