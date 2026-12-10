/**
 * Text on the workbench: the side part "Text" with its three buttons, the properties of a text
 * field or of its marked part, and the side part "Schrift" with search, filters, "Zuletzt benutzt" and "Alle".
 */
import { ArrowLeft, Bold, CaseUpper, Italic, List, ListOrdered, Sparkles, Strikethrough, Underline } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Check } from '../../components/Check'
import { SearchField } from '../../vendor/nexui'
import type { Unit } from '../api'
import { fontsApi, type FontEntry, type FontListing } from '../api'
import { byUse, markUsed, useBrandSets } from '../brands/store'
import { fontListing, previewFace, previewFamily, uploaded } from './fontData'
import type { Element } from '../model'
import { fontName, fontsLoaded, loadFamily, onAssets } from '../render/assets'
import { drawElement } from '../render/draw'
import { firstColor, type Paint } from '../render/paint'
import { drawText, EFFECT_TYPES, effectDefaults, listKind, plainText, sameList, SIZE_MAX, SIZE_MIN, styleAt, textHeight, textOf, textReady, type Align, type EffectType, type TextEffect, type TextStyle } from '../render/text'
import { contrast } from './colors'
import { comboBounds, comboElements, comboFonts, COMBOS, type Combo } from './combos'
import { ColorInput, Group, NumberField, PaintField, Segment } from './controls'
import { layerOf, type TextKind } from './ops'
import type { TextSelection } from './TextEditor'

const SIDE = 'flex w-[272px] shrink-0 flex-col gap-3 overflow-y-auto [&>*]:shrink-0 border-r border-ink-700 bg-ink-900 p-4'

/** "Text": three sizes, the brand sets' samples (when there are any) and "Texte mit KI …", there
 * only when the AI works for the person or the person can switch it on. */
export function TextSide({
  onAdd,
  brand,
  onAi,
  onCombo,
  onPageNumber,
}: {
  onAdd: (kind: TextKind) => void
  brand?: ReactNode
  onAi?: () => void
  onCombo?: (combo: Combo, words: string[]) => void
  /** "Seitenzahl einfügen": on every page or on this one, with or without "von N". */
  onPageNumber?: (where: 'all' | 'this', withCount: boolean) => void
}) {
  const { t } = useTranslation()
  const [withCount, setWithCount] = useState(false)
  const button = (kind: TextKind, className: string) => (
    <button
      type="button"
      onClick={() => onAdd(kind)}
      className={'flex w-full items-center rounded-[10px] border border-ink-700 px-3 text-left text-mist-100 hover:bg-ink-800 ' + className}
      data-testid={`add-${kind}`}
    >
      {t(`workbench.text.${kind}`)}
    </button>
  )
  return (
    <aside className={SIDE} data-testid="side-text">
      <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.tools.text')}</h2>
      {button('heading', 'h-14 text-[22px] font-bold')}
      {button('subheading', 'h-12 text-[16px] font-semibold')}
      {button('body', 'h-11 text-[13.5px]')}
      {brand}
      {onAi && (
        <button type="button" className="nn-btn nn-btn-ghost mt-1 w-full" onMouseDown={(event) => event.preventDefault()} onClick={onAi} data-testid="text-ai">
          <Sparkles className="h-4 w-4" aria-hidden />
          {t('workbench.text.ai')}
        </button>
      )}
      {onPageNumber && (
        <div className="mt-1 flex flex-col gap-2" data-testid="page-number">
          <h3 className="m-0 text-[12px] font-semibold text-mist-400">{t('edit.pageNumber.title')}</h3>
          <p className="m-0 text-[12.5px] leading-[1.45] text-mist-400">{t('edit.pageNumber.hint')}</p>
          <label className="flex items-center gap-2 text-[13px] text-mist-200">
            <Check checked={withCount} onChange={setWithCount} data-testid="page-number-count" />
            {t('edit.pageNumber.withCount')}
          </label>
          <div className="grid grid-cols-1 gap-2">
            <button type="button" className="nn-btn nn-btn-ghost w-full" onMouseDown={(event) => event.preventDefault()} onClick={() => onPageNumber('all', withCount)} data-testid="page-number-all">
              {t('edit.pageNumber.all')}
            </button>
            <button type="button" className="nn-btn nn-btn-ghost w-full" onMouseDown={(event) => event.preventDefault()} onClick={() => onPageNumber('this', withCount)} data-testid="page-number-this">
              {t('edit.pageNumber.this')}
            </button>
          </div>
        </div>
      )}
      {onCombo && (
        <div className="mt-1 flex flex-col gap-2" data-testid="combos">
          <h3 className="m-0 text-[12px] font-semibold text-mist-400">{t('styling.combos.title')}</h3>
          <div className="grid grid-cols-2 gap-2">
            {COMBOS.map((combo) => {
              const words = combo.parts.map((_, index) => t(`combos.texts.${combo.id}.${index}`))
              return (
                <button
                  key={combo.id}
                  type="button"
                  className="flex h-[84px] items-center justify-center overflow-hidden rounded-[10px] border border-ink-700 bg-white p-1.5 hover:border-accent-500"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onCombo(combo, words)}
                  aria-label={t(`combos.names.${combo.id}`)}
                  title={t(`combos.names.${combo.id}`)}
                  data-testid={`combo-${combo.id}`}
                >
                  <ComboPicture combo={combo} words={words} />
                </button>
              )
            })}
          </div>
        </div>
      )}
    </aside>
  )
}

/** A combination's tile: its fields drawn by the page's own renderer, fitted into the tile, once its fonts are there. */
function ComboPicture({ combo, words }: { combo: Combo; words: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const key = words.join('|')
  useEffect(() => {
    let alive = true
    void fontsLoaded(comboFonts(combo, words)).then(() => alive && setReady(true))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combo, key])
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !ready) return
    const draw = () => {
      const elements = comboElements(combo, { width: 760, height: 620 }, words)
      const box = comboBounds(elements)
      const pad = 10
      const scale = Math.min((canvas.width - pad * 2) / Math.max(1, box.width), (canvas.height - pad * 2) / Math.max(1, box.height))
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.scale(scale, scale)
      ctx.translate(-(box.x + box.width / 2), -(box.y + box.height / 2))
      for (const element of elements) drawElement(ctx, element, { quality: 'thumb', editing: false })
    }
    draw()
    return onAssets(draw)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combo, key, ready])
  return ready ? <canvas ref={ref} width={232} height={144} className="h-full w-full" aria-hidden /> : <span className="block h-8 w-3/4 animate-pulse rounded bg-ink-800" aria-hidden />
}

/** "Ag" with an effect, drawn by the page's own renderer in the field's font and colour. */
function EffectPicture({ type, font, color }: { type: EffectType | 'none'; font: string; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    // A colour that would vanish on the white tile draws dark.
    const ink = contrast(color, '#ffffff') < 1.6 ? '#14141a' : color
    const size = 46
    const draw = () => {
      const element = {
        paragraphs: [{ runs: [{ text: 'Ag' }] }],
        style: { font, size, bold: true, italic: false, underline: false, strike: false, color: ink },
        align: 'center',
        lineHeight: 1,
        letterSpacing: 0,
        effect: type === 'none' ? null : type === 'arc' ? { type: 'arc', curve: 30 } : effectDefaults(type, size, ink),
      }
      const fields = textOf(element)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (!textReady(fields)) return
      const width = canvas.width - 20
      const height = textHeight(fields, width)
      ctx.translate(10, (canvas.height - height) / 2)
      drawText(ctx, fields, width, height)
    }
    draw()
    return onAssets(draw)
  }, [type, font, color])
  return <canvas ref={ref} width={120} height={72} className="h-auto w-[60px] max-w-full" aria-hidden />
}

/** Sizes show in px for a screen format, in pt for print (mm, in); the field keeps design pixels. */
// eslint-disable-next-line react-refresh/only-export-components
export function sizeFactor(unit: Unit): number {
  return unit === 'px' ? 1 : 96 / 72
}

function headline(marked: TextSelection, t: (key: string, values?: Record<string, unknown>) => string): string {
  const text = marked.text.replace(/\n/g, ' ')
  if (/^\S+$/.test(text)) return t('workbench.text.word', { word: text.length > 40 ? text.slice(0, 40) + '…' : text })
  return `„${text.length > 60 ? text.slice(0, 60).trimEnd() + '…' : text}“`
}

/**
 * The properties of a text field: above the formatting of the
 * marked part or the whole field, below "Für das ganze Feld" and "Effekt".
 */
export function TextProps({
  element,
  elements,
  unit,
  marked,
  typing,
  colors,
  onStyle,
  onField,
  onList,
  onFont,
  cell = false,
}: {
  /** Typing in a table cell: words and alignment, no spacing or effects of a field. */
  cell?: boolean
  element: Element
  elements: Element[]
  unit: Unit
  /** While typing: the marked part or the cursor. */
  marked: TextSelection | null
  typing: boolean
  colors: string[]
  onStyle: (change: TextStyle) => void
  onField: (change: { align?: Align; lineHeight?: number; letterSpacing?: number; effect?: TextEffect | null; caps?: boolean }) => void
  onList: () => void
  onFont: () => void
}) {
  const { t } = useTranslation()
  const fields = textOf(element)
  const partial = typing && !!marked && marked.end > marked.start
  const all = plainText(fields.paragraphs)
  const style: TextStyle = typing && marked ? marked.style : styleAt(fields.paragraphs, fields.style, 0, Math.max(1, all.length))
  const factor = sizeFactor(unit)
  const effect = fields.effect
  const listNow = sameList(fields.paragraphs.map(listKind))
  const toggle = (key: 'bold' | 'italic' | 'underline' | 'strike') => onStyle({ [key]: !style[key] })
  const mark = (on: boolean | undefined, icon: ReactNode, key: string) => (
    <button
      type="button"
      aria-pressed={!!on}
      aria-label={t(`workbench.text.${key}`)}
      title={t(`workbench.text.${key}`)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => (key === 'list' ? onList() : toggle(key as 'bold'))}
      className={'flex h-[30px] flex-1 items-center justify-center rounded-[7px] hover:bg-ink-900 ' + (on ? 'nn-chosen' : 'text-mist-200')}
      data-testid={`text-${key}`}
    >
      {icon}
    </button>
  )
  const size = style.size !== undefined ? Math.round((style.size / factor) * 10) / 10 : NaN
  const ink = firstColor((style.color as Paint | undefined) ?? fields.style.color)
  const effectLabel = (type: EffectType | 'none') => (['none', 'shadow', 'outline', 'box', 'arc'].includes(type) ? t(`workbench.text.effects.${type}`) : t(`styling.effects.${type}`))
  return (
    <div className="flex flex-col gap-[13px]" onMouseDown={(event) => (event.target as HTMLElement).tagName === 'BUTTON' && event.preventDefault()}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m-0 truncate text-[15px] font-bold text-mist-100" data-testid="text-head">
            {partial ? t('workbench.text.marked') : t('workbench.kinds.text')}
          </h2>
          {!partial && (
            <span className="shrink-0 text-xs text-mist-500" data-testid="layer-of">
              {t('workbench.layer', layerOf(elements, element.id))}
            </span>
          )}
        </div>
        {partial && marked && (
          <span className="truncate text-[12.5px] text-mist-400" data-testid="text-marked">
            {headline(marked, t)}
          </span>
        )}
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-2.5">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.text.font')}</span>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={onFont}
            className="flex h-9 min-w-0 items-center rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 text-left text-[13px] text-mist-100 hover:border-accent-500"
            data-testid="text-font"
          >
            <span className="min-w-0 truncate">{style.font ? fontName(style.font) : '—'}</span>
          </button>
        </label>
        <NumberField
          label={t('workbench.text.size')}
          value={Number.isNaN(size) ? 0 : size}
          suffix={unit === 'px' ? 'px' : 'pt'}
          digits={1}
          min={SIZE_MIN}
          max={SIZE_MAX}
          onCommit={(value) => onStyle({ size: value * factor })}
          testId="text-size"
        />
      </div>
      <div className="flex gap-0.5 rounded-[9px] bg-ink-800 p-[3px]">
        {mark(style.bold, <Bold className="h-4 w-4" aria-hidden />, 'bold')}
        {mark(style.italic, <Italic className="h-4 w-4" aria-hidden />, 'italic')}
        {mark(style.underline, <Underline className="h-4 w-4" aria-hidden />, 'underline')}
        {mark(style.strike, <Strikethrough className="h-4 w-4" aria-hidden />, 'strike')}
        {mark(!!listNow, listNow === 'number' ? <ListOrdered className="h-4 w-4" aria-hidden /> : <List className="h-4 w-4" aria-hidden />, 'list')}
        <button
          type="button"
          aria-pressed={fields.caps}
          aria-label={t('styling.caps')}
          title={t('styling.caps')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onField({ caps: !fields.caps })}
          className={'flex h-[30px] flex-1 items-center justify-center rounded-[7px] hover:bg-ink-900 ' + (fields.caps ? 'nn-chosen' : 'text-mist-200')}
          data-testid="text-caps"
        >
          <CaseUpper className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <PaintField
        label={t('workbench.paint.color')}
        value={(style.color as Paint | undefined) ?? fields.style.color}
        colors={colors}
        onChange={(paint) => paint !== 'none' && onStyle({ color: paint })}
        testId="text-color"
      />
      <Group title={t('workbench.text.whole')} testId="text-whole">
        <span className="text-[11.5px] font-semibold text-mist-500">{t('workbench.text.align')}</span>
        <Segment
          value={fields.align}
          testPrefix="text-align"
          onPick={(align) => onField({ align })}
          options={[
            { value: 'left', label: t('workbench.text.left') },
            { value: 'center', label: t('workbench.text.center') },
            { value: 'right', label: t('workbench.text.right') },
            { value: 'justify', label: t('workbench.text.justify') },
          ]}
        />
        {!cell && <div className="grid grid-cols-2 gap-2.5">
          <NumberField label={t('workbench.text.lineHeight')} value={fields.lineHeight} suffix="" digits={2} min={0.5} max={5} onCommit={(lineHeight) => onField({ lineHeight })} testId="text-line-height" />
          <NumberField label={t('workbench.text.letterSpacing')} value={fields.letterSpacing} suffix="%" digits={1} min={-50} max={200} onCommit={(letterSpacing) => onField({ letterSpacing })} testId="text-letter-spacing" />
        </div>}
      </Group>
      {!cell && <Group title={t('workbench.text.effect')} testId="text-effect">
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t('workbench.text.effect')}>
          {(['none', ...EFFECT_TYPES] as const).map((one) => {
            const on = one === 'none' ? !effect : effect?.type === one
            return (
              <button
                key={one}
                type="button"
                aria-pressed={on}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onField({ effect: one === 'none' ? null : effect?.type === one ? effect : effectDefaults(one, fields.style.size, ink) })}
                className={'flex min-w-0 flex-col items-center gap-0.5 rounded-[9px] border bg-white px-0.5 pt-1 pb-0.5 ' + (on ? 'border-accent-500 ring-2 ring-accent-500' : 'border-ink-700 hover:border-accent-500')}
                data-testid={`effect-${one}`}
                title={effectLabel(one)}
              >
                <EffectPicture type={one} font={fields.style.font} color={ink} />
                <span className={'w-full truncate text-center text-[11px] ' + (on ? 'font-semibold text-[#14141a]' : 'text-[#52525b]')}>{effectLabel(one)}</span>
              </button>
            )
          })}
        </div>
        {effect && <EffectSettings effect={effect} onChange={(next) => onField({ effect: next })} />}
      </Group>}
    </div>
  )
}

/** The settings of the effect: colours, distance and direction of offsets, softness, strength, the curve. */
function EffectSettings({ effect, onChange }: { effect: TextEffect; onChange: (effect: TextEffect) => void }) {
  const { t } = useTranslation()
  const color = (key: 'color' | 'second', value: string, label = t('workbench.text.fx.color')) => (
    <div className="flex flex-col gap-1">
      <span className="text-[11.5px] font-semibold text-mist-500">{label}</span>
      <ColorInput value={value} label={label} onChange={(next) => onChange({ ...effect, [key]: next } as TextEffect)} testId={key === 'color' ? 'effect-color' : 'effect-second'} />
    </div>
  )
  const number = (key: string, value: number, min: number, max: number, suffix = 'px', label = t(`workbench.text.fx.${key}`)) => (
    <NumberField label={label} value={value} suffix={suffix} digits={key === 'width' ? 1 : 0} min={min} max={max} onCommit={(next) => onChange({ ...effect, [key]: key === 'angle' ? ((next % 360) + 360) % 360 : next } as TextEffect)} testId={`effect-${key}`} />
  )
  const angle = (value: number) => number('angle', value, -360, 360, '°', t('styling.fx.angle'))
  const strength = (value: number) => number('strength', value, 0, 100, '', t('styling.fx.strength'))
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-ink-700 p-2.5" data-testid="effect-settings">
      {effect.type === 'shadow' && (
        <>
          {color('color', effect.color)}
          <div className="grid grid-cols-3 gap-2">
            {number('distance', effect.distance, 0, 500)}
            {angle(effect.angle)}
            {number('blur', effect.blur, 0, 500)}
          </div>
        </>
      )}
      {effect.type === 'outline' && (
        <div className="grid grid-cols-[1fr_96px] items-end gap-2.5">
          {color('color', effect.color)}
          {number('width', effect.width, 0, 200)}
        </div>
      )}
      {effect.type === 'box' && (
        <>
          {color('color', effect.color)}
          <div className="grid grid-cols-2 gap-2.5">
            {number('radius', effect.radius, 0, 1000)}
            {number('padding', effect.padding, 0, 1000)}
          </div>
        </>
      )}
      {effect.type === 'arc' && number('curve', effect.curve, -100, 100, '')}
      {(effect.type === 'lift' || effect.type === 'neon') && strength(effect.strength)}
      {effect.type === 'hollow' && number('width', effect.width, 0.1, 200)}
      {effect.type === 'splice' && (
        <>
          {color('color', effect.color)}
          <div className="grid grid-cols-3 gap-2">
            {number('width', effect.width, 0.1, 200)}
            {number('distance', effect.distance, 0, 500)}
            {angle(effect.angle)}
          </div>
        </>
      )}
      {effect.type === 'echo' && (
        <>
          {color('color', effect.color)}
          <div className="grid grid-cols-2 gap-2.5">
            {number('distance', effect.distance, 0, 500)}
            {angle(effect.angle)}
          </div>
        </>
      )}
      {effect.type === 'glitch' && (
        <>
          {color('color', effect.color)}
          {color('second', effect.second, t('styling.fx.second'))}
          <div className="grid grid-cols-2 gap-2.5">
            {number('distance', effect.distance, 0, 500)}
            {angle(effect.angle)}
          </div>
        </>
      )}
    </div>
  )
}

// ---- "Schrift" ---------------------------------------------------------------------------------------------

type Filter = 'all' | 'serif' | 'sans' | 'hand' | 'display'
const ROW = 40
const HEAD = 34

type Row = { kind: 'head'; text: string } | { kind: 'font'; family: string; key: string; label?: string; set?: string }

/** "Schrift": a long list drawn only where it is seen. */
export function FontSide({ current, onPick, onBack }: { current: string; onPick: (family: string) => void; onBack: () => void }) {
  const { t, i18n } = useTranslation()
  const [data, setData] = useState<FontListing | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [top, setTop] = useState(0)
  const [height, setHeight] = useState(600)
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    fontListing(true).then(
      (answer) => alive && setData(answer),
      () => alive && setData({ fonts: [], online: false, recent: [] }),
    )
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => setHeight(element.clientHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { sets } = useBrandSets()
  const kinds = useMemo(() => new Map((data?.fonts ?? []).map((entry: FontEntry) => [entry[0], entry[1]])), [data])
  const rows = useMemo<Row[]>(() => {
    if (!data) return []
    const needle = query.trim().toLocaleLowerCase()
    const keep = (family: string, label = family) => (!needle || label.toLocaleLowerCase().includes(needle)) && (filter === 'all' || kinds.get(family) === filter)
    const out: Row[] = []
    // The brand sets first, the one used last on top; an uploaded font in itself.
    const offered = new Set<string>()
    for (const set of byUse(sets ?? [])) {
      const fonts = set.fonts.filter((font) => keep(font.family, font.name))
      for (const font of set.fonts) offered.add(font.family)
      if (!fonts.length) continue
      out.push({ kind: 'head', text: t('brands.section', { name: set.name }) })
      for (const font of fonts) out.push({ kind: 'font', family: font.family, label: font.name, set: set.id, key: `b:${set.id}:${font.family}` })
    }
    // An uploaded font of no set the account sees any more is not offered.
    const recent = data.recent.filter((family) => !uploaded(family) || offered.has(family)).filter((family) => keep(family, fontName(family)))
    if (recent.length) {
      out.push({ kind: 'head', text: t('workbench.fonts.recent') })
      for (const family of recent) out.push({ kind: 'font', family, label: fontName(family), key: `r:${family}` })
    }
    const all = data.fonts.filter((entry) => keep(entry[0]))
    if (all.length) {
      out.push({ kind: 'head', text: t('workbench.fonts.all') })
      for (const entry of all) out.push({ kind: 'font', family: entry[0], key: `a:${entry[0]}` })
    }
    return out
  }, [data, query, filter, kinds, t, sets])

  // Where each row starts, for the part that is seen.
  const offsets = useMemo(() => {
    const list: number[] = []
    let y = 0
    for (const row of rows) {
      list.push(y)
      y += row.kind === 'head' ? HEAD : ROW
    }
    return { list, total: y }
  }, [rows])
  let first = 0
  while (first < rows.length - 1 && offsets.list[first + 1] <= top) first++
  let last = first
  while (last < rows.length && offsets.list[last] < top + height + ROW * 4) last++
  const visible = rows.slice(Math.max(0, first - 4), last)
  const start = Math.max(0, first - 4)

  useEffect(() => {
    for (const row of visible) {
      if (row.kind !== 'font' || shown[row.family] !== undefined) continue
      void previewFace(row.family).then((ok) => setShown((old) => (old[row.family] !== undefined ? old : { ...old, [row.family]: ok })))
    }
  })

  const total = data?.fonts.length ?? 0
  const number = new Intl.NumberFormat(i18n.language).format(total)
  const pick = async (family: string, set?: string) => {
    // Without internet a font the server has not fetched cannot come; the text keeps its font.
    if (!(await loadFamily(family))) return
    onPick(family)
    if (set) markUsed(set)
    void fontsApi.use(family).then(
      (answer) => setData((old) => (old ? { ...old, recent: answer.recent } : old)),
      () => undefined,
    )
  }

  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3 border-r border-ink-700 bg-ink-900 p-4" data-testid="side-fonts">
      <div className="flex items-center gap-1.5">
        <button type="button" className="-ml-1.5 inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-mist-300 hover:bg-ink-800" aria-label={t('workbench.fonts.back')} title={t('workbench.fonts.back')} onClick={onBack} data-testid="fonts-back">
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </button>
        <h2 className="m-0 text-[15px] font-bold text-mist-100">{t('workbench.fonts.title')}</h2>
      </div>
      <div className="shrink-0">
        <SearchField
          size="sm"
          label={t('workbench.fonts.search', { number })}
          value={query}
          onValue={(value) => {
            setQuery(value)
            setTop(0)
            if (box.current) box.current.scrollTop = 0
          }}
          onKeyDown={(event) => event.stopPropagation()}
          testId="fonts-search"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group">
        {(['all', 'serif', 'sans', 'hand', 'display'] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={filter === one}
            onClick={() => {
              setFilter(one)
              setTop(0)
              if (box.current) box.current.scrollTop = 0
            }}
            className={'inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] ' + (filter === one ? 'nn-chosen border-transparent font-semibold' : 'border-edge text-mist-200 hover:bg-ink-800')}
            data-testid={`fonts-filter-${one}`}
          >
            {t(`workbench.fonts.filters.${one}`)}
          </button>
        ))}
      </div>
      {data && !data.online && (
        <p className="m-0 rounded-[8px] bg-[#fdf1e6] px-2.5 py-2 text-[12.5px] leading-[1.45] text-[#b45309]" role="status" data-testid="fonts-offline">
          {t('workbench.fonts.offline')}
        </p>
      )}
      <div ref={box} className="relative -mx-2 min-h-0 flex-1 overflow-y-auto" onScroll={(event) => setTop(event.currentTarget.scrollTop)} data-testid="fonts-list">
        {data && !rows.length && <p className="m-0 px-2 text-[13px] text-mist-400" data-testid="fonts-none">{t('workbench.fonts.none')}</p>}
        {!data && (
          <div className="flex flex-col gap-2 px-2">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-6 w-3/4 animate-pulse rounded bg-ink-800" />
            ))}
          </div>
        )}
        <div style={{ height: offsets.total }} className="relative">
          {visible.map((row, index) => {
            const y = offsets.list[start + index]
            if (row.kind === 'head')
              return (
                <h3 key={`h${y}`} className="absolute right-0 left-0 m-0 flex items-end px-2 pb-1.5 text-[11.5px] font-semibold text-mist-500" style={{ top: y, height: HEAD }}>
                  {row.text}
                </h3>
              )
            const ready = shown[row.family]
            const chosen = row.family === current
            return (
              <button
                key={row.key}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void pick(row.family, row.set)}
                aria-pressed={chosen}
                aria-label={row.label ?? row.family}
                title={row.label ?? row.family}
                className={'absolute right-0 left-0 flex items-center rounded-[8px] px-2 text-left ' + (chosen ? 'nn-chosen' : 'text-mist-100 hover:bg-ink-800')}
                style={{ top: y, height: ROW }}
                data-testid="font-row"
              >
                {ready === undefined ? (
                  <span className="block h-4 w-2/3 animate-pulse rounded bg-ink-800" aria-hidden />
                ) : (
                  <span className="min-w-0 truncate text-[17px]" style={ready ? { fontFamily: previewFamily(row.family) } : undefined}>
                    {row.label ?? row.family}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
