/**
 * The small controls the properties share: numbers that take a
 * comma or a point, rows of buttons, and the colour field with the colours of the design, gradients and "Eigene Farbe"
 * (a colour picker with a field for the code). A gradient has its own settings under the swatches: "Linear" with a
 * direction, "Rund" with a centre, and its two colours.
 */
import { ChevronDown, Pipette, Plus } from 'lucide-react'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { byUse, markUsed, useBrandSets } from '../brands/store'
import { useSwatchName } from '../colorWords'
import { parseNumber, shown, type DesignDocument } from '../model'
import { cssPaint, isGradient, safeColor, samePaint, type Gradient, type Paint } from '../render/paint'
import { PALETTES, STANDARD } from './colors'
import { PhotoColorsContext } from './photoColors'

export const GROUP_LABEL = 'm-0 text-[11.5px] font-semibold text-mist-500'
export const CHIP =
  'inline-flex h-8 items-center rounded-full border border-edge px-3 text-[13px] text-mist-200 not-disabled:hover:bg-ink-800 disabled:cursor-not-allowed disabled:text-mist-600'

/** A number: comma or point, units and blanks passed over, nonsense puts the last value back, the bounds hold. */
export function NumberField({
  label,
  value,
  suffix,
  digits,
  onCommit,
  testId,
  min,
  max,
}: {
  label: string
  value: number
  suffix: string
  digits: number
  onCommit: (value: number) => void
  testId: string
  min?: number
  max?: number
}) {
  const { i18n } = useTranslation()
  const text = shown(value, i18n.language, digits).replace(/\s/g, ' ')
  const [draft, setDraft] = useState<string | null>(null)
  const done = () => {
    if (draft === null) return
    let parsed = parseNumber(draft.replace(/−/g, '-'))
    setDraft(null)
    if (parsed === null) return
    if (min !== undefined) parsed = Math.max(min, parsed)
    if (max !== undefined) parsed = Math.min(max, parsed)
    if (Math.abs(parsed - value) > 1e-9) onCommit(parsed)
  }
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-[11.5px] font-semibold text-mist-500">{label}</span>
      <span className="flex h-9 items-center rounded-[8px] border border-ink-700 bg-ink-850 pr-2 focus-within:border-focus focus-within:ring-3 focus-within:ring-focus-halo">
        <input
          className="h-full min-w-0 flex-1 bg-transparent pl-2.5 text-[13px] text-mist-100 tabular-nums outline-none"
          inputMode="decimal"
          value={draft ?? text.replace(/^-/, '−')}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => {
            setDraft(text)
            event.target.select()
          }}
          onBlur={done}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              done()
              ;(event.target as HTMLInputElement).blur()
            }
            if (event.key === 'Escape') {
              setDraft(null)
              ;(event.target as HTMLInputElement).blur()
            }
            event.stopPropagation()
          }}
          data-testid={testId}
        />
        <span className="shrink-0 text-xs text-mist-500">{suffix}</span>
      </span>
    </label>
  )
}

/** A row of buttons; the chosen one is marked when `value` is given. */
export function Segment<T extends string>({
  options,
  onPick,
  disabled = false,
  value,
  testPrefix = 'align',
  label,
}: {
  options: { value: T; label: ReactNode; title?: string }[]
  onPick: (value: T) => void
  disabled?: boolean
  value?: T | null
  testPrefix?: string
  label?: string
}) {
  return (
    <div className="flex flex-wrap gap-0.5 rounded-[9px] bg-ink-800 p-[3px]" role="group" aria-label={label}>
      {options.map((option) => {
        const on = value !== undefined && value === option.value
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={value !== undefined ? on : undefined}
            title={option.title}
            aria-label={option.title}
            onClick={() => onPick(option.value)}
            className={
              'h-[30px] min-w-fit flex-1 basis-0 rounded-[7px] px-1 text-[12.5px] whitespace-nowrap not-disabled:hover:bg-ink-900 disabled:cursor-not-allowed disabled:text-mist-600 ' +
              (on ? 'nn-chosen font-semibold' : 'text-mist-200')
            }
            data-testid={`${testPrefix}-${option.value}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Group({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex flex-col gap-1.5" data-testid={testId}>
      {title && <h3 className={GROUP_LABEL}>{title}</h3>}
      {children}
    </div>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const GRADIENTS: Gradient[] = [
  { type: 'linear', angle: 90, cx: 0.5, cy: 0.5, from: '#f97316', to: '#ec4899' },
  { type: 'linear', angle: 90, cx: 0.5, cy: 0.5, from: '#84cc16', to: '#06b6d4' },
  { type: 'linear', angle: 135, cx: 0.5, cy: 0.5, from: '#6366f1', to: '#a855f7' },
  { type: 'radial', angle: 0, cx: 0.5, cy: 0.5, from: '#fde68a', to: '#f59e0b' },
]

const BASE_COLORS = ['#14141a', '#ffffff']

/** The colours that already stand in the design, most used first. */
// eslint-disable-next-line react-refresh/only-export-components
export function designColors(doc: DesignDocument, limit = 10): string[] {
  const count = new Map<string, number>()
  const add = (value: unknown) => {
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) count.set(value.toLowerCase(), (count.get(value.toLowerCase()) ?? 0) + 1)
    else if (isGradient(value)) {
      add(value.from)
      add(value.to)
    }
  }
  const walk = (value: unknown, key = '') => {
    if (Array.isArray(value)) value.forEach((one) => walk(one))
    else if (value && typeof value === 'object') {
      if (isGradient(value)) return add(value)
      for (const [inner, child] of Object.entries(value)) walk(child, inner)
    } else if (['fill', 'color', 'background', 'ink'].includes(key)) add(value)
  }
  walk(doc.pages)
  const list = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([color]) => color)
  for (const base of BASE_COLORS) if (!list.includes(base)) list.push(base)
  return list.slice(0, limit)
}

/** A colour's name where it has a plain one ("Weiß"), else its code. */
// eslint-disable-next-line react-refresh/only-export-components
export function useColorName(): (color: string) => string {
  const { t, i18n } = useTranslation()
  return (color) => {
    const key = `workbench.paint.names.${color.toLowerCase()}`
    return i18n.exists(key) ? t(key) : color.toUpperCase()
  }
}

/** The browser's colour picker sends every colour it passes; the element takes the one it rests on. */
function useCalm(apply: (color: string) => void): (color: string) => void {
  const timer = useRef<number | undefined>(undefined)
  const latest = useRef(apply)
  latest.current = apply
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (color) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => latest.current(color), 120)
  }
}

type EyeDropperApi = { open: () => Promise<{ sRGBHex: string }> }

/** The browser's pipette (Chromium has it; Firefox and Safari not, there the button is not there). */
function eyeDropper(): (() => Promise<string | null>) | null {
  const Maker = typeof window !== 'undefined' ? (window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper : undefined
  if (!Maker) return null
  return async () => {
    try {
      const picked = await new Maker().open()
      const code = picked.sRGBHex.toLowerCase()
      if (/^#[0-9a-f]{6}$/.test(code)) return code
      // Some versions answer "rgb(r, g, b)".
      const parts = code.match(/\d+/g)
      return parts && parts.length >= 3 ? '#' + parts.slice(0, 3).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('') : null
    } catch {
      return null // Esc
    }
  }
}

/** "Farbe vom Bildschirm aufnehmen": the pipette, only where the browser has one. */
export function PipetteButton({ onPick, testId, size = 'md' }: { onPick: (color: string) => void; testId: string; size?: 'sm' | 'md' }) {
  const { t } = useTranslation()
  const [pick] = useState(eyeDropper)
  if (!pick) return null
  return (
    <button
      type="button"
      className={'flex shrink-0 items-center justify-center rounded-[8px] border border-ink-700 text-mist-300 hover:border-accent-500 hover:text-mist-100 ' + (size === 'sm' ? 'h-7 w-7' : 'h-8 w-8')}
      aria-label={t('styling.colors.pipette')}
      title={t('styling.colors.pipette')}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => void pick().then((color) => color && onPick(color))}
      data-testid={testId}
    >
      <Pipette className="h-3.5 w-3.5" aria-hidden />
    </button>
  )
}

/** One colour: a swatch that opens the picker, and the code beside it. */
export function ColorInput({ value, onChange, label, testId }: { value: string; onChange: (color: string) => void; label: string; testId: string }) {
  const [own, setOwn] = useState(value)
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => setOwn(value), [value])
  const calm = useCalm(onChange)
  const name = useColorName()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label className="relative h-8 w-8 shrink-0 cursor-pointer rounded-[8px] border border-[#dcdce4] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus" style={{ background: own }} title={label}>
        <input
          type="color"
          aria-label={label}
          className="absolute inset-0 cursor-pointer opacity-0"
          value={/^#[0-9a-f]{6}$/i.test(own) ? own : '#000000'}
          onChange={(event) => {
            setOwn(event.target.value)
            calm(event.target.value)
          }}
          data-testid={testId}
        />
      </label>
      <input
        className="h-8 min-w-0 flex-1 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[12.5px] text-mist-100 outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo"
        aria-label={label}
        value={code ?? name(own)}
        onFocus={(event) => {
          setCode(own.toUpperCase())
          event.target.select()
        }}
        onChange={(event) => setCode(event.target.value)}
        onBlur={() => {
          const typed = (code ?? '').trim().replace(/^#?/, '#').toLowerCase()
          setCode(null)
          const full = /^#[0-9a-f]{3}$/.test(typed) ? '#' + typed.slice(1).replace(/./g, (c) => c + c) : typed
          if (/^#[0-9a-f]{6}$/.test(full) && full !== own) {
            setOwn(full)
            onChange(full)
          }
        }}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        }}
        data-testid={`${testId}-code`}
      />
      <PipetteButton
        onPick={(color) => {
          setOwn(color)
          onChange(color)
        }}
        testId={`${testId}-pipette`}
      />
    </div>
  )
}

/** Whether "Paletten" stands open: the colour fields share it for the session. */
let palettesShown = false

const CENTERS: { key: string; cx: number; cy: number }[] = [
  { key: 'tl', cx: 0, cy: 0 },
  { key: 't', cx: 0.5, cy: 0 },
  { key: 'tr', cx: 1, cy: 0 },
  { key: 'l', cx: 0, cy: 0.5 },
  { key: 'c', cx: 0.5, cy: 0.5 },
  { key: 'r', cx: 1, cy: 0.5 },
  { key: 'bl', cx: 0, cy: 1 },
  { key: 'b', cx: 0.5, cy: 1 },
  { key: 'br', cx: 1, cy: 1 },
]

/**
 * "Farbe": the colours of the design, gradients, "Keine" where an element may
 * have none, and "Eigene Farbe". A gradient shows its settings below.
 */
export function PaintField({
  label,
  value,
  onChange,
  colors,
  allowNone = false,
  allowGradient = true,
  testId,
  before,
}: {
  label: string
  value: Paint | 'none'
  onChange: (paint: Paint | 'none') => void
  colors: string[]
  allowNone?: boolean
  allowGradient?: boolean
  testId: string
  /** Swatches that stand in front (the brand sets), each group with its name. */
  before?: ReactNode
}) {
  const { t } = useTranslation()
  const { sets } = useBrandSets()
  const photos = useContext(PhotoColorsContext)
  const [palettesOpen, setPalettesOpen] = useState(palettesShown)
  const brands = byUse(sets ?? []).filter((set) => set.colors.length)
  const gradient = isGradient(value) ? value : null
  const plain = typeof value === 'string' ? value.toLowerCase() : null
  const calm = useCalm((color) => onChange(color))
  const named = useSwatchName()
  const ownActive =
    !!plain &&
    plain !== 'none' &&
    !colors.includes(plain) &&
    !brands.some((set) => set.colors.some((color) => color.value === plain)) &&
    !photos.some((photo) => photo.colors.includes(plain)) &&
    !STANDARD.includes(plain) &&
    !(palettesOpen && PALETTES.some((palette) => palette.colors.includes(plain)))
  const swatch = (paint: Paint | 'none', key: string, title: string) => {
    const active = paint === 'none' ? plain === 'none' : samePaint(paint, value === 'none' ? undefined : value)
    return (
      <button
        key={key}
        type="button"
        aria-label={title}
        aria-pressed={active}
        title={title}
        onClick={() => onChange(paint)}
        className={'h-7 w-7 shrink-0 rounded-[8px] border border-[#dcdce4] ' + (active ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')}
        style={paint === 'none' ? { background: 'linear-gradient(135deg, transparent 45%, #e11d48 45%, #e11d48 55%, transparent 55%), #ffffff' } : { background: cssPaint(paint) }}
        data-testid={`${testId}-swatch`}
      />
    )
  }
  return (
    <Group title={label} testId={testId}>
      {before}
      {/* The colours of the brand sets first, a section per set, the one used last on top. */}
      {!before &&
        brands.map((set) => (
          <div key={set.id} className="flex min-w-0 flex-col gap-1.5" data-testid={`${testId}-brand`}>
            <span className="truncate text-[11.5px] font-semibold text-mist-500" title={set.name}>
              {t('brands.section', { name: set.name })}
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('brands.section', { name: set.name })} onClickCapture={() => markUsed(set.id)}>
              {set.colors.map((color) => swatch(color.value, `${set.id}-${color.id}`, named(color.value)))}
            </div>
          </div>
        ))}
      <div className="flex flex-wrap gap-2" aria-label={t('workbench.paint.inDesign')} role="group">
        {allowNone && swatch('none', 'none', t('workbench.paint.none'))}
        {colors.map((color) => swatch(color, color, named(color)))}
        <label
          className={
            'relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-dashed border-mist-500 text-mist-400 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus ' +
            (ownActive ? 'ring-2 ring-accent-500 ring-offset-2 ring-offset-ink-900' : '')
          }
          title={t('workbench.paint.own')}
          style={ownActive && plain ? { background: plain } : undefined}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          <input
            type="color"
            aria-label={t('workbench.paint.own')}
            className="absolute inset-0 cursor-pointer opacity-0"
            value={plain && /^#[0-9a-f]{6}$/.test(plain) ? plain : gradient ? gradient.from : '#14141a'}
            onChange={(event) => calm(event.target.value)}
            data-testid={`${testId}-own`}
          />
        </label>
        <PipetteButton size="sm" onPick={(color) => onChange(color)} testId={`${testId}-pipette`} />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5" data-testid={`${testId}-standard`}>
        <span className="text-[11.5px] font-semibold text-mist-500">{t('styling.colors.standard')}</span>
        <div className="grid grid-cols-[repeat(auto-fill,1.75rem)] gap-2" role="group" aria-label={t('styling.colors.standard')}>
          {STANDARD.filter((color) => !colors.includes(color)).map((color) => swatch(color, `s-${color}`, named(color)))}
        </div>
      </div>
      {photos.length > 0 && (
        <div className="flex min-w-0 flex-col gap-1.5" data-testid={`${testId}-photos`}>
          <span className="text-[11.5px] font-semibold text-mist-500">{t('styling.colors.photos')}</span>
          {photos.map((photo, index) => (
            <div key={photo.id} className="flex flex-wrap gap-2" role="group" aria-label={t('styling.colors.photo', { n: index + 1 })}>
              {photo.colors.map((color) => swatch(color, `p${photo.id}-${color}`, named(color)))}
            </div>
          ))}
        </div>
      )}
      {allowGradient && (
        <div className="flex flex-wrap gap-2" aria-label={t('workbench.paint.gradients')} role="group">
          {GRADIENTS.map((one, index) => swatch(one, `g${index}`, `${t('workbench.paint.gradient')} ${index + 1}`))}
        </div>
      )}
      <button
        type="button"
        aria-expanded={palettesOpen}
        className="flex h-6 items-center gap-1 self-start rounded-[6px] text-[11.5px] font-semibold text-mist-500 hover:text-mist-200"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          palettesShown = !palettesOpen
          setPalettesOpen(!palettesOpen)
        }}
        data-testid={`${testId}-palettes-toggle`}
      >
        <ChevronDown className={'h-3.5 w-3.5 transition-transform ' + (palettesOpen ? '' : '-rotate-90')} aria-hidden />
        {t('styling.colors.palettes')}
      </button>
      {palettesOpen && (
        <div className="flex flex-col gap-1.5" data-testid={`${testId}-palettes`}>
          {PALETTES.map((palette) => (
            <div key={palette.id} className="flex min-w-0 items-center gap-2" role="group" aria-label={t(`styling.palettes.${palette.id}`)}>
              <span className="w-[62px] shrink-0 truncate text-[11.5px] text-mist-400" title={t(`styling.palettes.${palette.id}`)}>
                {t(`styling.palettes.${palette.id}`)}
              </span>
              <div className="flex gap-1.5">{palette.colors.map((color) => swatch(color, `${palette.id}-${color}`, named(color)))}</div>
            </div>
          ))}
        </div>
      )}
      {!gradient && (
        <OwnCode value={plain && plain !== 'none' ? plain : ''} onChange={(color) => onChange(color)} testId={`${testId}-code`} />
      )}
      {gradient && <GradientEditor value={gradient} onChange={onChange} testId={`${testId}-gradient`} />}
    </Group>
  )
}

/** The field for a colour code under "Eigene Farbe". */
function OwnCode({ value, onChange, testId }: { value: string; onChange: (color: string) => void; testId: string }) {
  const { t } = useTranslation()
  const [code, setCode] = useState<string | null>(null)
  return (
    <label className="flex items-center gap-2">
      <span className="shrink-0 text-[12px] text-mist-400">{t('workbench.paint.code')}</span>
      <input
        className="h-8 min-w-0 flex-1 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[12.5px] text-mist-100 uppercase outline-none focus:border-focus focus:ring-3 focus:ring-focus-halo"
        value={code ?? value.toUpperCase()}
        placeholder="#RRGGBB"
        onFocus={(event) => {
          setCode(value.toUpperCase())
          event.target.select()
        }}
        onChange={(event) => setCode(event.target.value)}
        onBlur={() => {
          const typed = (code ?? '').trim().replace(/^#?/, '#').toLowerCase()
          setCode(null)
          const full = /^#[0-9a-f]{3}$/.test(typed) ? '#' + typed.slice(1).replace(/./g, (c) => c + c) : typed
          if (/^#[0-9a-f]{6}$/.test(full) && full !== value) onChange(full)
        }}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        }}
        data-testid={testId}
      />
    </label>
  )
}

/** "Verlauf": "Linear" with a direction like "90°", "Rund" with its centre, and the two colours. */
function GradientEditor({ value, onChange, testId }: { value: Gradient; onChange: (paint: Gradient) => void; testId: string }) {
  const { t } = useTranslation()
  const center = CENTERS.find((one) => Math.abs(one.cx - value.cx) < 0.01 && Math.abs(one.cy - value.cy) < 0.01)?.key ?? 'c'
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-ink-700 p-2.5" data-testid={testId}>
      <h4 className={GROUP_LABEL}>{t('workbench.paint.gradient')}</h4>
      <Segment
        value={value.type}
        testPrefix={`${testId}-type`}
        onPick={(type) => onChange({ ...value, type })}
        options={[
          { value: 'linear', label: t('workbench.paint.linear') },
          { value: 'radial', label: t('workbench.paint.radial') },
        ]}
      />
      {value.type === 'linear' ? (
        <NumberField label={t('workbench.paint.angle')} value={value.angle} suffix="°" digits={0} min={-360} max={360} onCommit={(angle) => onChange({ ...value, angle: ((angle % 360) + 360) % 360 })} testId={`${testId}-angle`} />
      ) : (
        <label className="flex flex-col gap-1">
          <span className={GROUP_LABEL}>{t('workbench.paint.center')}</span>
          <select
            className="h-9 rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[13px] text-mist-100"
            value={center}
            onChange={(event) => {
              const found = CENTERS.find((one) => one.key === event.target.value)
              if (found) onChange({ ...value, cx: found.cx, cy: found.cy })
            }}
            data-testid={`${testId}-center`}
          >
            {CENTERS.map((one) => (
              <option key={one.key} value={one.key}>
                {t(`workbench.paint.centers.${one.key}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className={GROUP_LABEL}>{t('workbench.paint.from')}</span>
          <ColorInput value={safeColor(value.from)} label={t('workbench.paint.from')} onChange={(from) => onChange({ ...value, from })} testId={`${testId}-from`} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className={GROUP_LABEL}>{t('workbench.paint.to')}</span>
          <ColorInput value={safeColor(value.to)} label={t('workbench.paint.to')} onChange={(to) => onChange({ ...value, to })} testId={`${testId}-to`} />
        </div>
      </div>
    </div>
  )
}
